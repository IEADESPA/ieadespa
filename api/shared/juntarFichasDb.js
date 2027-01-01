// shared/juntarFichasDb.js (FASE 10, v10.1b passo 6, 18/11/2026) — JUNTAR FICHAS REPETIDAS no banco: a lista das fichas possivelmente repetidas, a comparação
// (só o que é diferente) com a PRÉVIA do que vai mudar, a junção numa transação só, desfazer, "não são a mesma pessoa", marcar como repetida e as
// pendências de cadastro (a carteirinha física e a assembleia geral leem daqui). As regras puras estão em shared/juntarFichas.js.
//
// A junção mexe em TUDO o que aponta para a pessoa: as ~420 colunas (em ~250 tabelas) com chave estrangeira para MembroReferencia, lidas do catálogo do
// próprio banco (uma tabela nova entra sozinha), mais as chaves de acesso do aparelho (sem chave estrangeira). Como dinheiro de banco:
//  - UMA transação, com as DUAS fichas travadas (XLOCK, na ordem da matrícula: duas junções cruzadas — A→B e B→A — fazem fila e a segunda acha "não existe");
//  - a prévia é refeita DENTRO da transação e a tela manda a "versão" que leu: se as fichas mudaram no meio, 409 e nada muda;
//  - o que não cabe na ficha que fica (índice único) é resolvido sem perder a história: dado de acesso/aviso apagado, o mesmo fato registrado duas vezes
//    guardado inteiro em JuncoesFichasArquivo, e o resto BLOQUEIA (a tela diz o que encerrar antes);
//  - os gatilhos que protegem o histórico (os "imutáveis") são desligados SÓ durante o UPDATE da coluna da pessoa, DENTRO da transação (desligar gatilho é
//    transacional no SQL Server: se algo falhar, volta como estava, e enquanto isso a tabela fica travada para os outros);
//  - a ficha que sai é apagada no fim: a chave estrangeira confere que NADA ficou apontando para ela (senão a transação inteira volta); o número vai para
//    MatriculasLivres (o próximo cadastro novo recebe esse número);
//  - a trilha (AuditLog) nas duas fichas, com quem juntou; o registro JuncoesFichas guarda as linhas movidas e a ficha que saiu, para conferir e desfazer
//    (30 dias; depois a ficha que saiu, os retratos da que ficou e o arquivo são apagados do registro — fica só o resumo). O que ele guarda segue a regra de
//    guarda do cadastro (04/12/2026): o CPF da ficha que fica não fica em texto (paraGuardar); a limpeza dos 30 dias roda ao juntar, ao listar e na rotina
//    diária (aplicarRetencao, chamada pelo NotificacoesAgendador); desfazer limpa o que a junção guardou; a exclusão LGPD alcança as junções em cadeia.
const crypto = require("crypto");
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const auth = require("./auth");
const R = require("./juntarFichas");
const { registrarAuditoria, registrarAuditoriaNaTransacao } = require("./auditoria");
const { noEscopoDaPessoa, ehGeral, condicaoSqlEscopoPessoa } = require("./escopoRotas");
const { mascararCpf } = require("./fichaMembro");
const { paraTrilha } = require("./edicaoFicha");
const { diaBrasiliaSql, hojeBrasilia } = require("./dataBrasilia");
const { fecharSaidas } = require("./voltaRol");
const { cargosSoDaCongregacao } = require("./transferenciasDb");

const DIAS_DESFAZER = 30;
const NAO_ENCONTRADA = "Ficha não encontrada.";
// #111 (09/12/2026): fora da Geral, só se compara e se junta uma dupla de "Parecem a mesma pessoa" (achada pelo nome e nascimento, ou marcada por alguém,
// com o rastro de quem marcou). Comparar qualquer par do escopo contava, pessoa por pessoa e sem rastro, quem tem registro reservado.
// as saídas que o apagamento segue: [o rótulo na junção, a tabela, a chave]
const SAIDAS_COM_ETAPA = [["ETAPA_SAIDA", "SaidasDoRol", "SaidaId"], ["ETAPA_ABANDONO", "ProcedimentosAbandono", "ProcedimentoId"]];
const FORA_DA_LISTA = "Estas duas fichas não estão em “Parecem a mesma pessoa”: marque as duas em “Marcar duas fichas” antes de comparar.";
const q = (nome) => `[${String(nome).replace(/]/g, "]]")}]`;
// A regra de "parecem a mesma pessoa" (a lista e a trava da comparação usam a mesma): o mesmo nascimento e o nome igual (sem acento, sem maiúscula, sem
// espaço dobrado) ou o mesmo primeiro e último nome. `nome` e `chave` são expressões SQL; `x` e `y`, os apelidos de duas linhas com Chave, Primeiro e Ultimo.
const sqlChaveDoNome = (nome) => `LTRIM(RTRIM(REPLACE(REPLACE(${nome}, N'  ', N' '), N'  ', N' '))) COLLATE Latin1_General_CI_AI`;
const sqlPrimeiroEUltimo = (chave) => `LEFT(${chave}, CHARINDEX(N' ', ${chave} + N' ') - 1) AS Primeiro, RIGHT(${chave}, CHARINDEX(N' ', REVERSE(${chave}) + N' ') - 1) AS Ultimo`;
const sqlNomesParecidos = (x, y) => `(${x}.Chave = ${y}.Chave OR (${x}.Primeiro = ${y}.Primeiro AND ${x}.Ultimo = ${y}.Ultimo AND ${x}.Primeiro <> ${x}.Ultimo))`;
const erroNumero = (e) => e && (e.number || (e.originalError && e.originalError.info && e.originalError.info.number));

// ================================================================ o mapa do banco (o catálogo), uma vez por processo (10 minutos)
let mapaCache = null, mapaEm = 0;
async function lerMapa(rq) {
  if (mapaCache && Date.now() - mapaEm < 10 * 60 * 1000) return mapaCache;
  const r = await rq().query(`
    SELECT OBJECT_NAME(fk.parent_object_id) AS t, c.name AS c
    FROM sys.foreign_keys fk
    JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
    JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
    WHERE fk.referenced_object_id = OBJECT_ID(N'dbo.MembroReferencia') AND OBJECT_SCHEMA_NAME(fk.parent_object_id) = N'dbo';
    SELECT OBJECT_NAME(i.object_id) AS t, c.name AS c, ic.key_ordinal AS o, CAST(c.is_identity AS INT) AS ident
    FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
    JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    WHERE i.is_primary_key = 1 AND OBJECT_SCHEMA_NAME(i.object_id) = N'dbo';
    SELECT OBJECT_NAME(i.object_id) AS t, i.name AS i, i.filter_definition AS f, c.name AS c, ic.key_ordinal AS o
    FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
    JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
    WHERE i.is_unique = 1 AND ic.is_included_column = 0 AND OBJECT_SCHEMA_NAME(i.object_id) = N'dbo';
    SELECT OBJECT_NAME(tg.parent_id) AS t, tg.name AS g
    FROM sys.triggers tg WHERE tg.parent_class = 1 AND tg.is_disabled = 0 AND OBJECT_SCHEMA_NAME(tg.parent_id) = N'dbo';
    SELECT OBJECT_NAME(parent_object_id) AS t, definition AS d FROM sys.check_constraints WHERE OBJECT_SCHEMA_NAME(parent_object_id) = N'dbo';
    SELECT OBJECT_NAME(object_id) AS t, name AS c FROM sys.columns WHERE object_id IN (OBJECT_ID(N'dbo.ChavesAcesso'), OBJECT_ID(N'dbo.DesafiosWebAuthn')) AND name = N'MembroId';`);
  const [fks, pks, unicos, gatilhos, checks, semFk] = r.recordsets;
  const colunas = fks.map((l) => ({ t: l.t, c: l.c }));
  for (const s of R.COLUNAS_SEM_FK) if (semFk.some((l) => l.t === s.t && l.c === s.c)) colunas.push(s);
  const tabelas = new Map();
  const tab = (t) => { if (!tabelas.has(t)) tabelas.set(t, { membro: [], pk: [], ident: null, unicos: new Map(), gatilhos: [], pares: [], juntas: new Set() }); return tabelas.get(t); };
  for (const { t, c } of colunas) tab(t).membro.push(c);
  for (const l of pks.sort((a, b) => a.o - b.o)) if (tabelas.has(l.t)) { tab(l.t).pk.push(l.c); if (l.ident) tab(l.t).ident = l.c; }
  for (const l of unicos.sort((a, b) => a.o - b.o)) {
    if (!tabelas.has(l.t)) continue;
    const u = tab(l.t).unicos;
    if (!u.has(l.i)) u.set(l.i, { nome: l.i, cols: [], filtro: l.f || null });
    u.get(l.i).cols.push(l.c);
  }
  for (const l of gatilhos) if (tabelas.has(l.t)) tab(l.t).gatilhos.push(l.g);
  // os CHECK "[A]<>[B]" entre duas colunas da pessoa: a linha que liga uma ficha à outra viraria "a pessoa com ela mesma"
  for (const l of checks) {
    if (!tabelas.has(l.t)) continue;
    const m = tab(l.t).membro;
    const re = /\[(\w+)\]\s*<>\s*\[(\w+)\]/g;
    let x;
    // e os "[A]=[B]" (a saída que a própria pessoa pediu): as duas colunas da linha mudam no mesmo UPDATE, senão o CHECK recusa no meio
    for (const [, a, b] of String(l.d).matchAll(/\[(\w+)\]\s*=\s*\[(\w+)\]/g)) if (m.includes(a) && m.includes(b)) tab(l.t).juntas.add(a).add(b);
    while ((x = re.exec(l.d))) if (m.includes(x[1]) && m.includes(x[2])) tab(l.t).pares.push([x[1], x[2]]);
  }
  for (const [t, pares] of Object.entries(R.PARES_PROIBIDOS)) if (tabelas.has(t)) for (const p of pares) if (p.every((c) => tab(t).membro.includes(c))) tab(t).pares.push(p);
  for (const t of tabelas.values()) {
    t.unicos = [...t.unicos.values()].filter((u) => u.cols.some((c) => t.membro.includes(c)));
    if (!t.pk.length) t.pk = t.membro.slice(0, 1);   // (toda tabela daqui tem chave primária; a reserva nunca deve ser usada)
  }
  mapaCache = { colunas, tabelas };
  mapaEm = Date.now();
  return mapaCache;
}

// ================================================================ as duas fichas
const COLS_FICHA_SQL = R.COLUNAS_FICHA.map((c) => `m.${q(c)}`).join(", ");
async function lerFicha(rq, id) {
  const r = await rq().input("id", sql.Int, id).query(`
    SELECT m.MembroId, m.Nome AS NomeAtual, m.CriadoEm, ${COLS_FICHA_SQL}, c.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome,
      -- (#342: depois da importação, a pessoa nova recebe a menor matrícula vaga, e o número deixa de dizer quem é mais antigo)
      CASE WHEN EXISTS (SELECT 1 FROM JuncoesFichas j WHERE j.MatriculaSai = m.MembroId AND j.Situacao = N'FEITA')
        OR m.CriadoEm > (SELECT MIN(i.ConcluidaEm) FROM ImportacoesMembros i WHERE i.Situacao = N'CONCLUIDA') THEN 1 ELSE 0 END AS Reaproveitada,
      CASE WHEN EXISTS (SELECT 1 FROM Consagracoes cs LEFT JOIN TiposConsagracao tc ON tc.Nome = cs.Assunto
                        WHERE cs.MembroId = m.MembroId AND ISNULL(cs.CargoAlvo, tc.CargoMinisterialResultante) IS NOT NULL
                        AND cs.Status IN (N'PROTOCOLADO', N'EM_ANALISE_CONSELHO', N'AGUARDANDO_PLENARIO', N'HOMOLOGADO')) THEN 1 ELSE 0 END AS EmProcessoDeCargo,
      CASE WHEN EXISTS (SELECT 1 FROM ProcessosDisciplinares pdx WHERE pdx.MembroId = m.MembroId AND pdx.Resultado = N'EXCLUSAO' AND pdx.CEIRecusouEm IS NULL
                        AND pdx.Status IN (N'JULGADO', N'EM_RECURSO')) THEN 1 ELSE 0 END AS TemExclusao,
      CASE WHEN ${[...R.RESERVADAS].map((t) => `EXISTS (SELECT 1 FROM ${t} x WHERE x.MembroId = m.MembroId)`).join(" OR ")} THEN 1 ELSE 0 END AS TemReservado,
      CASE WHEN EXISTS (SELECT 1 FROM TransferenciasCongregacao x WHERE x.MembroId = m.MembroId AND x.Situacao = N'PENDENTE') THEN 1 ELSE 0 END AS TransferenciaPendente,
      CASE WHEN EXISTS (SELECT 1 FROM SolicitacoesEdicaoPessoa x WHERE x.MembroId = m.MembroId AND x.Status = N'PENDENTE') THEN 1 ELSE 0 END AS SugestaoPendente
    FROM MembroReferencia m
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
    WHERE m.MembroId = @id`);
  return r.recordset[0] || null;
}
// Trava as duas fichas (XLOCK, a de número menor primeiro) e devolve as linhas. Só dentro de uma transação.
async function travarDupla(rq, a, b) {
  for (const id of [Math.min(a, b), Math.max(a, b)]) {
    await rq().input("id", sql.Int, id).query(`SELECT MembroId FROM MembroReferencia WITH (XLOCK, ROWLOCK, HOLDLOCK) WHERE MembroId = @id`);
  }
}
// As chaves da junção, tiradas da chave do servidor (como a sessão e o segundo fator): uma para a versão, outra para a marca do CPF.
let chavesDaJuncao = null;
function chaveDaJuncao(uso) {
  if (!chavesDaJuncao) {
    const segredo = require("./segredoSessao").resolverSegredo();
    const tirar = (info) => Buffer.from(crypto.hkdfSync("sha256", segredo, "ieadespa-juntar-fichas", info, 32));
    chavesDaJuncao = { versao: tirar("versao-v1"), cpf: tirar("cpf-marca-v1") };
  }
  return chavesDaJuncao[uso];
}
// A "versão" das duas fichas que a tela leu: se qualquer campo comparado mudar, muda a versão. Leva a chave do servidor (04/12/2026): a tela só a devolve.
function versaoDaDupla(fica, sai) {
  const v = [fica.MembroId, sai.MembroId, ...[fica, sai].map((l) => R.COLUNAS_FICHA.map((c) => R.textoDaColuna(l[c])))];
  return crypto.createHmac("sha256", chaveDaJuncao("versao")).update(JSON.stringify(v)).digest("hex").slice(0, 20);
}
// O que a junção guarda da ficha que fica (04/12/2026), na regra de guarda do cadastro: o CPF não fica em texto. O retrato de ANTES (para desfazer) leva o
// CPF só quando a junção o troca (sem ele não dá para devolver); o de DEPOIS (para ver, ao desfazer, o que mudou na ficha depois) leva só uma marca dele,
// que confere se mudou e não devolve o número. As datas em AAAA-MM-DD.
function marcaDoCpf(cpf) {
  const t = R.textoDaColuna(cpf);
  return t === null ? null : crypto.createHmac("sha256", chaveDaJuncao("cpf")).update(t).digest("hex");
}
function paraGuardar(linha, { cpfMudou = false, retrato } = {}) {
  const g = {};
  for (const col of R.COLUNAS_FICHA) {
    if (col === "Cpf") continue;
    const v = linha[col];
    g[col] = v instanceof Date ? v.toISOString().slice(0, 10) : v === undefined ? null : v;
  }
  if (retrato === "DEPOIS") g.CpfMarca = marcaDoCpf(linha.Cpf);
  else if (cpfMudou) g.Cpf = linha.Cpf === undefined ? null : linha.Cpf;
  return g;
}
// Os retratos gravados antes de 04/12/2026 levavam o CPF nos dois (sem a marca): a conferência e a volta leem os dois jeitos.
const temChave = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
// As colunas da ficha que ficou que mudaram depois da junção (o retrato de DEPOIS × a ficha agora)
const emLista = (itens) => new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" }).format(itens);
// O CPF, o e-mail e o celular como o índice único os compara (o e-mail sem espaço e em minúsculas; o CPF e o celular, só os dígitos)
function chaveUnica(col, v) {
  const t = R.textoDaColuna(v);
  if (!t) return null;
  const k = col === "Email" ? t.replace(/\s+/g, "").toLowerCase() : t.replace(/\D/g, "");
  return k || null;
}
// As colunas mexidas depois da junção, em duas partes: as que FICAM como estão e as que VOLTAM para a ficha que sai — o CPF, o e-mail ou o celular que a
// ficha que ficou recebeu depois e que era da que sai (o índice único não deixa os dois; a reconferência do #141, R-2). `saiLinha` = a ficha que saiu.
function separarMexidas(atual, depois, saiLinha) {
  const mexidas = colunasMexidas(atual, depois);
  const voltam = mexidas.filter((col) => UNICAS_DA_FICHA.includes(col) && chaveUnica(col, atual[col]) !== null && chaveUnica(col, atual[col]) === chaveUnica(col, (saiLinha || {})[col]));
  return { ficam: mexidas.filter((col) => !voltam.includes(col)), voltam };
}
// O que a ficha que ficou perde de vez ao desfazer: o que volta para a que sai e cujo valor de antes da junção não ficou guardado — o CPF que a junção não
// trocou (a regra de guarda de 04/12/2026: não se guarda o CPF em texto), se ela tinha um. Ela fica sem, e a resposta, a tela e a trilha dizem (a
// reconferência 2 do #141, R2-1). `temAntes(col)` = o retrato de antes tem a coluna.
function ficaSemAoDesfazer(voltam, temAntes, depois) {
  return voltam.filter((col) => !temAntes(col) && !(col === "Cpf" && temChave(depois, "CpfMarca") && depois.CpfMarca == null));
}
function colunasMexidas(atual, depois) {
  const comMarca = temChave(depois, "CpfMarca");
  return R.COLUNAS_FICHA.filter((col) => (col === "Cpf" && comMarca
    ? marcaDoCpf(atual.Cpf) !== depois.CpfMarca
    : R.textoDaColuna(atual[col]) !== R.textoDaColuna(depois[col] === undefined ? null : depois[col])));
}
function colunasDeVolta(antes, depois) {
  const comMarca = temChave(depois, "CpfMarca");
  return R.COLUNAS_FICHA.filter((col) => (col === "Cpf" && comMarca ? temChave(antes, "Cpf") : R.textoDaColuna(antes[col]) !== R.textoDaColuna(depois[col])));
}
// O CPF, o e-mail e o celular não repetem entre as fichas (índices únicos: o do CPF desde a 174; o do e-mail e o do celular, a 190): quando passam de uma ficha
// para a outra, saem de uma antes de entrar na outra.
const UNICAS_DA_FICHA = ["Cpf", "Email", "Telefone"];

// ================================================================ a prévia: quantas linhas de cada tabela, os conflitos e as ligações entre as duas
async function contarLinhas(rq, mapa, sai) {
  // uma ida só: um COUNT por coluna da pessoa (as que deram zero não voltam)
  const partes = mapa.colunas.map(({ t, c }) => `SELECT N'${t.replace(/'/g, "''")}' AS t, N'${c.replace(/'/g, "''")}' AS c, COUNT_BIG(*) AS n FROM dbo.${q(t)} WHERE ${q(c)} = @sai`);
  const r = await rq().input("sai", sql.Int, sai).query(`SELECT t, c, n FROM (${partes.join("\nUNION ALL ")}) x WHERE n > 0`);
  return r.recordset.map((l) => ({ t: l.t, c: l.c, n: Number(l.n) }));
}
const condFiltro = (u) => (u.filtro ? ` AND (${u.filtro})` : "");
// As linhas da ficha que SAI que colidem num índice único com uma linha da que FICA (depois de trocar sai -> fica em todas as colunas da pessoa do índice).
// Devolve a lista das chaves primárias dessas linhas (JSON).
async function linhasEmConflito(rq, mapa, t, fica, sai) {
  const tb = mapa.tabelas.get(t);
  const achadas = new Map();
  for (const u of tb.unicos) {
    const mcols = u.cols.filter((c) => tb.membro.includes(c));
    const pk = tb.pk.map((c, i) => `${q(c)} AS p${i}`).join(", ");
    const chaves = u.cols.map((c, i) => (mcols.includes(c) ? `CASE WHEN ${q(c)} = @sai THEN @fica ELSE ${q(c)} END` : q(c)) + ` AS k${i}`).join(", ");
    const lado = mcols.map((c) => `${q(c)} = @sai`).join(" OR ");
    const alcance = mcols.map((c) => `${q(c)} IN (@sai, @fica)`).join(" OR ");
    const igualPk = tb.pk.map((_, i) => `b.p${i} = a.p${i}`).join(" AND ");
    const igualK = u.cols.map((_, i) => `(b.k${i} = a.k${i} OR (b.k${i} IS NULL AND a.k${i} IS NULL))`).join(" AND ");
    const saida = tb.pk.map((c, i) => `a.p${i} AS ${q(c)}`).join(", ");
    const r = await rq().input("sai", sql.Int, sai).input("fica", sql.Int, fica).query(`
      WITH x AS (SELECT ${pk}, CASE WHEN ${lado} THEN 1 ELSE 0 END AS s__, ${chaves} FROM dbo.${q(t)} WHERE (${alcance})${condFiltro(u)})
      SELECT DISTINCT ${saida} FROM x a WHERE a.s__ = 1 AND EXISTS (SELECT 1 FROM x b WHERE NOT (${igualPk}) AND ${igualK})`);
    for (const l of r.recordset) achadas.set(JSON.stringify(tb.pk.map((c) => l[c])), l);
  }
  return [...achadas.values()];
}
// As linhas que ligam as duas fichas uma à outra (as duas colunas de um par proibido batem nas duas fichas): viram "a pessoa com ela mesma".
async function linhasDeLigacao(rq, mapa, t, fica, sai) {
  const tb = mapa.tabelas.get(t);
  const achadas = new Map();
  for (const [a, b] of tb.pares) {
    const sel = tb.pk.map((c) => q(c)).join(", ");
    const r = await rq().input("sai", sql.Int, sai).input("fica", sql.Int, fica).query(`
      SELECT ${sel} FROM dbo.${q(t)} WHERE ${q(a)} IN (@sai, @fica) AND ${q(b)} IN (@sai, @fica) AND (${q(a)} = @sai OR ${q(b)} = @sai)`);
    for (const l of r.recordset) achadas.set(JSON.stringify(tb.pk.map((c) => l[c])), l);
  }
  return [...achadas.values()];
}

// Tudo o que a tela e a gravação precisam saber da dupla. `rq` = pool.request ou o da transação. Devolve { erro } ou a avaliação inteira.
// A dupla está em "Parecem a mesma pessoa"? A mesma regra da lista (listarCandidatos): o mesmo nascimento e o nome parecido, ou uma pendência REPETIDA
// aberta entre as duas (marcada por alguém ou aberta pela importação); e ninguém disse que não são a mesma pessoa.
async function ehDuplaDaLista(rq, a, b) {
  const r = await rq().input("a", sql.Int, a).input("b", sql.Int, b).query(`
    WITH f AS (
      SELECT m.MembroId, m.DataNascimento, k.Chave, ${sqlPrimeiroEUltimo("k.Chave")}
      FROM MembroReferencia m CROSS APPLY (SELECT ${sqlChaveDoNome("m.Nome")} AS Chave) k WHERE m.MembroId IN (@a, @b)
    )
    SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM FichasPendencias n WHERE n.Tipo = N'REPETIDA' AND n.Situacao = N'RESOLVIDA' AND n.Resolucao = N'NAO_E_A_MESMA'
                                 AND ((n.MembroId = @a AND n.OutroMembroId = @b) OR (n.MembroId = @b AND n.OutroMembroId = @a)))
                 AND (EXISTS (SELECT 1 FROM FichasPendencias p WHERE p.Tipo = N'REPETIDA' AND p.Situacao = N'ABERTA'
                              AND ((p.MembroId = @a AND p.OutroMembroId = @b) OR (p.MembroId = @b AND p.OutroMembroId = @a)))
                   OR EXISTS (SELECT 1 FROM f x JOIN f y ON x.MembroId = @a AND y.MembroId = @b AND x.DataNascimento = y.DataNascimento
                              WHERE ${sqlNomesParecidos("x", "y")}))
           THEN 1 ELSE 0 END AS NaLista`);
  return Number(r.recordset[0] && r.recordset[0].NaLista) === 1;
}

async function avaliar(rq, usuario, idA, idB) {
  const a = auth.idDeRota(idA), b = auth.idDeRota(idB);
  if (!a || !b) return { erro: { status: 400, mensagem: "Informe as duas matrículas." } };
  if (a === b) return { erro: { status: 400, mensagem: "Escolha duas fichas diferentes." } };
  const la = await lerFicha(rq, a), lb = await lerFicha(rq, b);
  // fora do escopo e inexistente respondem igual (a regra do CPF repetido: as duas fichas no escopo de quem junta)
  if (!la || !lb || !noEscopoDaPessoa(usuario, la.CongregacaoNome, la.ExtensaoNome) || !noEscopoDaPessoa(usuario, lb.CongregacaoNome, lb.ExtensaoNome)) {
    return { erro: { status: 404, mensagem: NAO_ENCONTRADA } };
  }
  // fora da Geral, só a dupla da lista (#111); a recusa é a mesma com ou sem registro reservado, e vem antes de olhar o que impede
  if (!ehGeral(usuario) && !(await ehDuplaDaLista(rq, a, b))) return { erro: { status: 409, mensagem: FORA_DA_LISTA } };
  const { fica: f, sai: s } = R.quemFica({ membroId: la.MembroId, criadoEm: la.CriadoEm, reaproveitada: !!la.Reaproveitada, linha: la },
    { membroId: lb.MembroId, criadoEm: lb.CriadoEm, reaproveitada: !!lb.Reaproveitada, linha: lb });
  const fica = f.linha, sai = s.linha;
  const geral = ehGeral(usuario);
  const papel = geral ? "GERAL" : "SECRETARIA";
  const ehProprio = [fica.MembroId, sai.MembroId].includes(Number(usuario.membroId));
  const vDisc = auth.visaoDaPermissao(usuario, "disciplina");
  const podeDisciplina = !!vDisc && noEscopoDaPessoa(vDisc, fica.CongregacaoNome, fica.ExtensaoNome) && noEscopoDaPessoa(vDisc, sai.CongregacaoNome, sai.ExtensaoNome);
  const emProcessoDeCargo = !!(fica.EmProcessoDeCargo || sai.EmProcessoDeCargo);
  const temExclusao = !!(fica.TemExclusao || sai.TemExclusao);

  // o que impede de juntar AGORA (antes das tabelas)
  const bloqueios = [];
  if (ehProprio) bloqueios.push("Ninguém junta a própria ficha: peça a outra pessoa da Secretaria.");
  if (fica.TransferenciaPendente || sai.TransferenciaPendente) bloqueios.push("Há um pedido de transferência em andamento numa das fichas: conclua ou cancele antes de juntar.");
  if (fica.SugestaoPendente || sai.SugestaoPendente) bloqueios.push("Há sugestões de alteração esperando na caixa de sugestões: decida-as antes de juntar.");
  // o registro reservado não impede (#141, a decisão A): fora da Geral, a resposta é a mesma com e sem ele (shared/juntarFichas.js, RESERVADAS)
  if (!geral && emProcessoDeCargo) bloqueios.push("Uma das fichas tem um processo de cargo em andamento: só a Secretaria Geral junta.");

  const situacaoDaCompletada = R.situacaoDaCompletada(fica, sai);
  const hoje = hojeBrasilia();
  const cargosFica = await cargosSoDaCongregacao(rq, fica.MembroId, hoje), cargosSai = await cargosSoDaCongregacao(rq, sai.MembroId, hoje);
  const sugeridoDaQueSai = { situacaoMembro: situacaoDaCompletada, congregacao: R.congregacaoDoCargoDaQueSai(fica, sai, cargosFica, cargosSai) };

  // os campos: só os diferentes vão para a tela (os iguais só contados)
  const nomes = await nomesDosCampos(rq, [fica, sai]);
  const campos = [];
  let iguais = 0;
  for (const chave of Object.keys(R.CAMPOS)) {
    if (R.iguais(chave, fica, sai)) { iguais++; continue; }
    const p = R.podeEscolher(chave, { papel, ehProprio, valorFica: R.valorDoCampo(chave, fica), valorSai: R.valorDoCampo(chave, sai), emProcessoDeCargo, temExclusao, situacaoDaCompletada });
    // o CPF: os dois preenchidos e diferentes = um deles está errado; quem escolhe é a Geral (o vazio, qualquer secretaria preenche — a regra do passo 5)
    campos.push({ campo: chave, rotulo: R.CAMPOS[chave].rotulo, grupo: R.CAMPOS[chave].grupo,
      fica: R.valorParaTela(chave, fica, { podeDisciplina, nomes }), sai: R.valorParaTela(chave, sai, { podeDisciplina, nomes }),
      sugerido: (R.valorDoCampo(chave, fica) === null && R.valorDoCampo(chave, sai) !== null) || sugeridoDaQueSai[chave] ? "SAI" : "FICA",
      pode: p.pode, motivo: p.motivo, ...(p.automatico ? { automatico: true } : {}), ...(p.soDaGeral ? { soDaGeral: true } : {}) });
  }
  // as duas datas de admissão diferentes, fora da Geral: a dupla é da Geral, e a tela diz antes do clique (a decisão do responsável de 17/12/2026)
  if (campos.some(R.admissaoSoDaGeral)) bloqueios.push("As duas fichas têm datas de admissão diferentes: só a Secretaria Geral junta (é ela que escolhe a data).");

  // as tabelas
  const mapa = await lerMapa(rq);
  const contagens = await contarLinhas(rq, mapa, sai.MembroId);
  const porTabela = new Map();
  for (const l of contagens) porTabela.set(l.t, (porTabela.get(l.t) || 0) + l.n);
  const conflitos = [];
  const bloqueiosTabelas = new Set();
  for (const t of porTabela.keys()) {
    if (R.ESPECIAIS.has(t)) continue;
    const tb = mapa.tabelas.get(t);
    if (!tb) continue;
    if (tb.unicos.length) {
      const linhas = await linhasEmConflito(rq, mapa, t, fica.MembroId, sai.MembroId);
      if (linhas.length) {
        const politica = R.politicaDoConflito(t);
        conflitos.push({ t, politica, linhas });
        if (politica === "BLOQUEAR") bloqueiosTabelas.add(R.motivoDoBloqueio(t));
      }
    }
    if (tb.pares.length) {
      const ligacoes = await linhasDeLigacao(rq, mapa, t, fica.MembroId, sai.MembroId);
      if (ligacoes.length) {
        if (R.LIGACAO_ARQUIVAR.has(t)) conflitos.push({ t, politica: "ARQUIVAR", linhas: ligacoes, ligacao: true });
        else bloqueiosTabelas.add(`As duas fichas estão ligadas uma à outra num registro de ${R.rotuloDaTabela(t) || "outra parte do sistema"}: a Secretaria Geral corrige antes.`);
      }
    }
  }
  // também as linhas da ficha que FICA que ligam à que sai (ex.: o vínculo de família gravado do lado dela)
  bloqueios.push(...[...bloqueiosTabelas].map((m) => (/^[A-Z]/.test(m) ? m : m.charAt(0).toUpperCase() + m.slice(1) + ".")));
  const arquivadas = conflitos.filter((c) => c.politica === "ARQUIVAR").reduce((s, c) => s + c.linhas.length, 0);
  const descartadas = conflitos.filter((c) => c.politica === "DESCARTAR").reduce((s, c) => s + c.linhas.length, 0);
  return {
    fica, sai, papel, geral, podeDisciplina, emProcessoDeCargo, temExclusao, cargosLocais: [...cargosFica, ...cargosSai], campos, iguais, bloqueios, mapa, contagens, conflitos,
    // fora da Geral, só a conta do que tem nome: o reservado e o sensível vão junto sem entrar nela (#141; shared/juntarFichas.js, soComNome)
    previa: R.previaParaTela((geral ? (x) => x : R.soComNome)([...porTabela.entries()].map(([t, n]) => ({ t, n })))), arquivadas, descartadas,
    versao: versaoDaDupla(fica, sai)
  };
}
async function nomesDosCampos(rq, linhas) {
  const ids = (col) => [...new Set(linhas.map((l) => l[col]).filter((v) => v != null).map(Number))];
  const cong = ids("CongregacaoId"), ext = ids("ExtensaoId"), dep = ids("DepartamentoId");
  const cargos = [...new Set(linhas.map((l) => l.CargoMinisterial).filter(Boolean))];
  const r = await rq().input("c", sql.NVarChar(sql.MAX), JSON.stringify(cong)).input("e", sql.NVarChar(sql.MAX), JSON.stringify(ext))
    .input("d", sql.NVarChar(sql.MAX), JSON.stringify(dep)).input("g", sql.NVarChar(sql.MAX), JSON.stringify(cargos)).query(`
    SELECT CongregacaoId AS id, Nome FROM Congregacoes WHERE CongregacaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@c));
    SELECT ExtensaoId AS id, Nome FROM ExtensoesTenda WHERE ExtensaoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@e));
    SELECT DepartamentoId AS id, Nome FROM Departamentos WHERE DepartamentoId IN (SELECT CAST(value AS INT) FROM OPENJSON(@d));
    SELECT Sigla AS id, Nome FROM CargosMinisteriais WHERE Sigla IN (SELECT value FROM OPENJSON(@g));`);
  const mapa = (rs, num = true) => new Map(rs.map((l) => [num ? Number(l.id) : String(l.id), l.Nome]));
  return { congregacoes: mapa(r.recordsets[0]), extensoes: mapa(r.recordsets[1]), departamentos: mapa(r.recordsets[2]), cargos: mapa(r.recordsets[3], false) };
}

// A comparação para a tela (GET): só o que é diferente, quem fica, o que impede, a prévia. Nunca o CPF inteiro nem o motivo disciplinar a quem não pode.
async function comparar(pool, usuario, a, b) {
  const av = await avaliar(() => pool.request(), usuario, a, b);
  if (av.erro) return { sucesso: false, status: av.erro.status, mensagem: av.erro.mensagem };
  return { sucesso: true, status: 200, ...paraTela(av) };
}
function paraTela(av) {
  const resumo = (l) => ({ matricula: l.MembroId, nome: l.NomeAtual, congregacao: l.CongregacaoNome || null, criadaEm: l.CriadoEm ? new Date(l.CriadoEm).toISOString().slice(0, 10) : null });
  return {
    fica: resumo(av.fica), sai: resumo(av.sai), campos: av.campos, iguais: av.iguais, bloqueios: av.bloqueios, podeJuntar: av.bloqueios.length === 0,
    previa: av.previa, arquivadas: av.arquivadas, descartadas: av.descartadas, versao: av.versao, papel: av.papel
  };
}

// ================================================================ juntar (a transação)
async function comGatilhosDesligados(rq, mapa, t, fazer) {
  const g = (mapa.tabelas.get(t) || { gatilhos: [] }).gatilhos;
  for (const nome of g) await rq().query(`DISABLE TRIGGER dbo.${q(nome)} ON dbo.${q(t)}`);
  const r = await fazer();
  for (const nome of g) await rq().query(`ENABLE TRIGGER dbo.${q(nome)} ON dbo.${q(t)}`);
  return r;
}
// A condição SQL que acha as linhas pelas chaves primárias guardadas em JSON (@k). `trocar` = { coluna: "@param" } — a coluna da pessoa já trocada.
function condicaoPorChaves(tb, alias = "t", param = "k") {
  const tipos = tb.pk.map((c) => `${q(c)} NVARCHAR(400) '$.${c.replace(/'/g, "''")}'`).join(", ");
  const igual = tb.pk.map((c) => `CAST(${alias}.${q(c)} AS NVARCHAR(400)) = j.${q(c)}`).join(" AND ");
  return `EXISTS (SELECT 1 FROM OPENJSON(@${param}) WITH (${tipos}) j WHERE ${igual})`;
}
// Os passos do movimento: as colunas que um CHECK mantém iguais (juntas), num passo só por tabela; as outras, uma a uma. `itens`: [{ t, c }]
function passosDoMovimento(mapa, itens) {
  const passos = [], daTabela = new Map();
  for (const i of itens) {
    const tb = mapa.tabelas.get(i.t);
    if (!tb || !tb.juntas || !tb.juntas.has(i.c)) { passos.push([i]); continue; }
    if (!daTabela.has(i.t)) { daTabela.set(i.t, []); passos.push(daTabela.get(i.t)); }
    daTabela.get(i.t).push(i);
  }
  return passos;
}
async function arquivarEApagar(rq, mapa, juncaoId, t, linhas, { arquivar }) {
  const tb = mapa.tabelas.get(t);
  const k = JSON.stringify(linhas);
  if (arquivar) {
    await rq().input("k", sql.NVarChar(sql.MAX), k).input("j", sql.Int, juncaoId).input("t", sql.NVarChar(128), t).query(`
      INSERT INTO JuncoesFichasArquivo (JuncaoId, Tabela, Linha)
      SELECT @j, @t, (SELECT x.* FOR JSON PATH, INCLUDE_NULL_VALUES, WITHOUT_ARRAY_WRAPPER)
      FROM dbo.${q(t)} x WHERE ${condicaoPorChaves(tb, "x")}`);
  }
  await comGatilhosDesligados(rq, mapa, t, () => rq().input("k", sql.NVarChar(sql.MAX), k).query(`DELETE t FROM dbo.${q(t)} t WHERE ${condicaoPorChaves(tb)}`));
}

// Junta as duas fichas. corpo: { a, b, escolhas, versao }. Devolve { sucesso, status, mensagem, juncaoId?, fica?, sai? }.
async function juntar(pool, usuario, corpo) {
  await purgarVencidas(pool);
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await juntarUmaVez(pool, usuario, corpo);
    } catch (e) {
      // vítima de impasse (outro trabalho mexendo nas mesmas tabelas): uma tentativa a mais; depois, "tente de novo"
      if (erroNumero(e) === 1205 && tentativa < 2) continue;
      if ([547, 2601, 2627, 1205].includes(erroNumero(e))) {
        return { sucesso: false, status: 409, mensagem: "Não deu para juntar agora: um registro mudou no meio ou não cabe na ficha que fica. Nada foi alterado; confira de novo." };
      }
      if (erroNumero(e) === 1088 || /permission|permiss/i.test(String(e && e.message))) {
        return { sucesso: false, status: 500, mensagem: "O banco não deixou desligar a proteção do histórico para mover os registros. Nada foi alterado; avise o suporte." };
      }
      throw e;
    }
  }
}
async function juntarUmaVez(pool, usuario, corpo) {
  const c = corpo && typeof corpo === "object" ? corpo : {};
  const t = new sql.Transaction(pool);
  await t.begin();
  const rq = () => new sql.Request(t);
  let sids = [];
  try {
    const a = auth.idDeRota(c.a), b = auth.idDeRota(c.b);
    if (!a || !b || a === b) { await desfazerTransacao(t); return { sucesso: false, status: 400, mensagem: "Informe as duas matrículas (diferentes)." }; }
    // existem? (sem existir não trava nada; a avaliação abaixo diz "não encontrada")
    await travarDupla(rq, a, b);
    const av = await avaliar(rq, usuario, a, b);
    if (av.erro) { await desfazerTransacao(t); return { sucesso: false, status: av.erro.status, mensagem: av.erro.mensagem }; }
    if (typeof c.versao !== "string" || c.versao !== av.versao) {
      await desfazerTransacao(t);
      return { sucesso: false, status: 409, mensagem: "As fichas mudaram enquanto você conferia. Abra a comparação de novo." };
    }
    if (av.bloqueios.length) { await desfazerTransacao(t); return { sucesso: false, status: 422, mensagem: av.bloqueios[0], bloqueios: av.bloqueios }; }
    const fica = av.fica.MembroId, sai = av.sai.MembroId;
    const lidas = R.lerEscolhas(c.escolhas, { fica, sai });
    if (!lidas.ok) { await desfazerTransacao(t); return { sucesso: false, status: 400, mensagem: lidas.mensagem }; }
    // só valem as escolhas dos campos DIFERENTES que quem junta PODE escolher; escolher o travado é recusado (não passa calado). O campo automático (a data
    // de admissão que só uma das fichas tem) vai pelo sugerido, sem escolha.
    const escolhas = {};
    for (const campo of av.campos) {
      const lado = campo.automatico ? campo.sugerido : lidas.escolhas[campo.campo] || "FICA";
      if (lado === "SAI" && !campo.pode && !campo.automatico) { await desfazerTransacao(t); return { sucesso: false, status: 403, mensagem: campo.motivo || "Você não pode escolher este campo." }; }
      escolhas[campo.campo] = lado;
    }
    // o cargo que é só da congregação fica na congregação dele: a ficha que resulta não muda de congregação com o cargo aberto (a regra da transferência)
    const congregacaoFinal = Number((escolhas.congregacao === "SAI" ? av.sai : av.fica).CongregacaoId || 0);
    const deFora = av.cargosLocais.filter((x) => x.congregacaoId !== congregacaoFinal);
    if (deFora.length) {
      await desfazerTransacao(t);
      return { sucesso: false, status: 422, mensagem: `Esta pessoa tem cargo em ${deFora[0].congregacaoNome}: ${deFora[0].rotulo}. Ao juntar, escolha a congregação ${deFora[0].congregacaoNome}, ou tire do cargo primeiro, na Estrutura.` };
    }
    const mapa = av.mapa;
    const fichaSai = (await rq().input("s", sql.Int, sai).query(`SELECT (SELECT * FROM MembroReferencia WHERE MembroId = @s FOR JSON PATH, INCLUDE_NULL_VALUES, WITHOUT_ARRAY_WRAPPER) AS j`)).recordset[0].j;
    const antes = paraGuardar(av.fica, { cpfMudou: escolhas.cpf === "SAI", retrato: "ANTES" });
    const escopo = av.geral ? "GERAL" : String(usuario.nivel || "").toUpperCase() === "AREA" ? "AREA" : "LOCAL";
    const reg = await rq().input("f", sql.Int, fica).input("s", sql.Int, sai).input("por", sql.Int, usuario.membroId).input("esc", sql.NVarChar(10), escopo)
      .input("escolhas", sql.NVarChar(sql.MAX), JSON.stringify(escolhas)).input("antes", sql.NVarChar(sql.MAX), JSON.stringify(antes)).input("fs", sql.NVarChar(sql.MAX), fichaSai)
      .query(`INSERT INTO JuncoesFichas (MatriculaFica, MatriculaSai, JuntadaPor, Escopo, Escolhas, FichaFicaAntes, FichaSai) OUTPUT INSERTED.JuncaoId
              VALUES (@f, @s, @por, @esc, @escolhas, @antes, @fs)`);
    const juncaoId = reg.recordset[0].JuncaoId;
    const especiais = [];
    const p = () => rq().input("f", sql.Int, fica).input("s", sql.Int, sai).input("por", sql.Int, usuario.membroId);

    // ---- 1) as tabelas tratadas à parte
    // as pendências da dupla (as duas direções) e as repetidas (o mesmo tipo e a mesma outra ficha nas duas) — resolvidas pela junção
    const pend = await p().query(`
      UPDATE x SET Situacao = N'RESOLVIDA', Resolucao = N'JUNTADA', ResolvidaEm = SYSUTCDATETIME(), ResolvidaPor = @por, Nota = N'Fichas juntadas'
      OUTPUT INSERTED.PendenciaId
      FROM FichasPendencias x
      WHERE x.Situacao = N'ABERTA' AND (
        (x.MembroId = @s AND x.OutroMembroId = @f) OR (x.MembroId = @f AND x.OutroMembroId = @s)
        OR (x.MembroId = @s AND EXISTS (SELECT 1 FROM FichasPendencias y WHERE y.Situacao = N'ABERTA' AND y.MembroId = @f AND y.Tipo = x.Tipo
                                        AND ISNULL(y.OutroMembroId, -1) = ISNULL(x.OutroMembroId, -1)))
        OR (x.OutroMembroId = @s AND EXISTS (SELECT 1 FROM FichasPendencias y WHERE y.Situacao = N'ABERTA' AND y.OutroMembroId = @f AND y.MembroId = x.MembroId AND y.Tipo = x.Tipo)))`);
    for (const l of pend.recordset) especiais.push({ e: "PENDENCIA", id: l.PendenciaId });
    // a situação da ficha já completada passou para a que esperava completar: a pendência do arrolamento dela acaba junto (o desfazer a reabre)
    if (escolhas.situacaoMembro === "SAI" && av.fica.SituacaoMembro === "ARROLAMENTO") {
      const arr = await p().query(`UPDATE FichasPendencias SET Situacao = N'RESOLVIDA', Resolucao = N'JUNTADA', ResolvidaEm = SYSUTCDATETIME(), ResolvidaPor = @por, Nota = N'Fichas juntadas'
        OUTPUT INSERTED.PendenciaId WHERE MembroId = @f AND Tipo = N'ARROLAMENTO' AND Situacao = N'ABERTA'`);
      for (const l of arr.recordset) especiais.push({ e: "PENDENCIA", id: l.PendenciaId });
    }
    // os casos abertos da Geral que ficariam repetidos (a mesma congregação que pediu, o mesmo tipo)
    const casos = await p().query(`
      UPDATE x SET Situacao = N'RESOLVIDO', ResolvidoEm = SYSUTCDATETIME(), ResolvidoPor = @por, Nota = LEFT(ISNULL(Nota + N' · ', N'') + N'Fichas juntadas', 500)
      OUTPUT INSERTED.CasoId
      FROM CasosCadastroGeral x WHERE x.Situacao = N'ABERTO' AND x.MembroIdExistente = @s
        AND EXISTS (SELECT 1 FROM CasosCadastroGeral y WHERE y.Situacao = N'ABERTO' AND y.MembroIdExistente = @f AND y.Tipo = x.Tipo
                    AND ISNULL(y.CongregacaoQuePediuId, -1) = ISNULL(x.CongregacaoQuePediuId, -1))`);
    for (const l of casos.recordset) especiais.push({ e: "CASO", id: l.CasoId });
    // a credencial da ficha que sai leva o número que sai: a válida é cancelada (a pessoa pede uma nova via na ficha que fica) e as vias são renumeradas
    // depois das da ficha que fica (o índice único MembroId + Via)
    await p().query(`UPDATE CredenciaisEclesiasticas SET Situacao = N'CANCELADA', EncerradaEm = SYSUTCDATETIME(), EncerradaPor = @por,
                       MotivoEncerramento = N'Fichas juntadas: a credencial levava a matrícula da ficha que deixou de existir'
                     WHERE MembroId = @s AND Situacao = N'VALIDA'`);
    const vias = await p().query(`
      DECLARE @base INT = ISNULL((SELECT MAX(Via) FROM CredenciaisEclesiasticas WHERE MembroId = @f), 0);
      UPDATE c SET Via = @base + v.n OUTPUT INSERTED.CredencialId, DELETED.Via AS ViaAntes
      FROM CredenciaisEclesiasticas c JOIN (SELECT CredencialId, ROW_NUMBER() OVER (ORDER BY Via) AS n FROM CredenciaisEclesiasticas WHERE MembroId = @s) v ON v.CredencialId = c.CredencialId
      WHERE @base > 0`);
    for (const l of vias.recordset) especiais.push({ e: "VIA", id: l.CredencialId, via: l.ViaAntes });
    // as sessões abertas da ficha que sai caem (o token dela levava o número que sai; o número pode ser dado a outra pessoa)
    const sess = await p().query(`UPDATE SessoesAtivas SET Encerrada = 1, EncerradaEm = SYSUTCDATETIME() OUTPUT INSERTED.SessaoId WHERE MembroId = @s AND Encerrada = 0`);
    sids = sess.recordset.map((l) => l.SessaoId);
    // os desafios da chave de acesso em andamento (passageiros) da ficha que sai
    if (mapa.colunas.some((x) => x.t === "DesafiosWebAuthn")) await p().query(`DELETE FROM DesafiosWebAuthn WHERE MembroId = @s`);
    // a senha e o PIN da ficha que sai (presos à matrícula dela: na que fica não confeririam): apagados, nunca movidos (shared/juntarFichas.js)
    for (const tab of R.APAGAR_DA_QUE_SAI) {
      if (mapa.colunas.some((x) => x.t === tab && x.c === "MembroId")) await p().query(`DELETE FROM dbo.${q(tab)} WHERE MembroId = @s`);
    }
    // Só a ficha que SAI tem cargo: o cargo passa para a que fica. A senha da que fica CONTINUA (a senha nunca cai por causa de cargo: decisão final do
    // Presidente de 08/12/2026, que substitui a de 03/12, quando a senha dela era apagada); as sessões dela caem (o aparelho lembrado junto), porque o crachá
    // de agora é o de membro: ela entra de novo com a MESMA senha e a sessão já nasce com o cargo. (Com cargo nas duas, a junção nem chega aqui: o conflito de
    // Lideranca a bloqueia, shared/juntarFichas.js.)
    const cargos = (await p().query(`SELECT (SELECT COUNT(*) FROM Lideranca WHERE MembroId = @s) AS Sai, (SELECT COUNT(*) FROM Lideranca WHERE MembroId = @f) AS Fica`)).recordset[0];
    const cargoVeioDaQueSai = Number(cargos.Sai) > 0 && Number(cargos.Fica) === 0;
    if (cargoVeioDaQueSai) {
      const sf = await p().query(`UPDATE SessoesAtivas SET Encerrada = 1, EncerradaEm = SYSUTCDATETIME() OUTPUT INSERTED.SessaoId WHERE MembroId = @f AND Encerrada = 0`);
      sids = sids.concat(sf.recordset.map((l) => l.SessaoId));
    }

    // ---- 2) os conflitos: descartar ou arquivar (os que bloqueiam já pararam acima)
    for (const cf of av.conflitos) {
      if (cf.politica === "BLOQUEAR") continue;
      await arquivarEApagar(rq, mapa, juncaoId, cf.t, cf.linhas, { arquivar: cf.politica === "ARQUIVAR" });
    }

    // ---- 3) o movimento: cada coluna que aponta para a ficha que sai passa a apontar para a que fica (com as chaves guardadas para desfazer)
    const movimentos = [];
    const contagens = await contarLinhas(rq, mapa, sai);   // de novo, depois dos descartes
    for (const passo of passosDoMovimento(mapa, contagens)) {
      const tab = passo[0].t, tb = mapa.tabelas.get(tab), cols = passo.map((i) => i.c);
      const sel = tb.pk.map((x) => q(x)).join(", ");
      const guardadas = [];
      for (const col of cols) {
        const chaves = (await rq().input("s", sql.Int, sai).query(`SELECT ${sel} FROM dbo.${q(tab)} WHERE ${q(col)} = @s`)).recordset;
        // a chave já com a coluna trocada (quando a coluna da pessoa faz parte da chave primária)
        guardadas.push({ t: tab, c: col, k: chaves.map((l) => { const o = {}; for (const x of tb.pk) o[x] = x === col ? fica : l[x]; return o; }) });
      }
      const troca = cols.length === 1 ? `${q(cols[0])} = @f` : cols.map((c) => `${q(c)} = CASE WHEN ${q(c)} = @s THEN @f ELSE ${q(c)} END`).join(", ");
      await comGatilhosDesligados(rq, mapa, tab, () => p().query(`UPDATE dbo.${q(tab)} SET ${troca} WHERE ${cols.map((c) => `${q(c)} = @s`).join(" OR ")}`));
      movimentos.push(...guardadas);
    }

    // ---- 4) a ficha que fica recebe o que foi escolhido da que sai
    const colsSai = Object.entries(escolhas).filter(([, lado]) => lado === "SAI").flatMap(([campo]) => R.CAMPOS[campo].colunas);
    if (colsSai.length) {
      // os valores escolhidos são copiados à parte; o CPF, o e-mail e o celular saem da que sai (apagada logo abaixo) antes de entrar na que fica
      const unicas = colsSai.filter((x) => UNICAS_DA_FICHA.includes(x));
      await p().query(`SELECT ${colsSai.map((x) => q(x)).join(", ")} INTO #escolhidas FROM MembroReferencia WHERE MembroId = @s;
        ${unicas.length ? `UPDATE MembroReferencia SET ${unicas.map((x) => `${q(x)} = NULL`).join(", ")} WHERE MembroId = @s;` : ""}
        UPDATE f SET ${colsSai.map((x) => `f.${q(x)} = e.${q(x)}`).join(", ")} FROM MembroReferencia f CROSS JOIN #escolhidas e WHERE f.MembroId = @f;
        DROP TABLE #escolhidas;`);
    }
    // a congregação mudou (escolheram a da ficha que sai): o dízimo ativo da ficha que fica vai junto, como na transferência
    if (escolhas.congregacao === "SAI" && Number(av.fica.CongregacaoId || 0) !== Number(av.sai.CongregacaoId || 0) && av.fica.CongregacaoId != null) {
      const dz = await p().input("o", sql.Int, av.fica.CongregacaoId).input("d", sql.Int, av.sai.CongregacaoId)
        .query(`UPDATE Dizimistas SET CongregacaoId = @d OUTPUT INSERTED.DizimistaId WHERE MembroId = @f AND CongregacaoId = @o AND Ativo = 1`);
      for (const l of dz.recordset) especiais.push({ e: "DIZIMO_CONG", id: l.DizimistaId, cong: av.fica.CongregacaoId });
    }
    // dois cadastros de dizimista ativos na mesma congregação (um de cada ficha): fica o mais antigo
    const dup = await p().query(`
      UPDATE d SET Ativo = 0 OUTPUT INSERTED.DizimistaId FROM Dizimistas d
      WHERE d.MembroId = @f AND d.Ativo = 1 AND EXISTS (SELECT 1 FROM Dizimistas o WHERE o.MembroId = @f AND o.Ativo = 1 AND o.CongregacaoId = d.CongregacaoId AND o.DizimistaId < d.DizimistaId)`);
    for (const l of dup.recordset) especiais.push({ e: "DIZIMO_ATIVO", id: l.DizimistaId });

    // a saída do rol que veio aberta para uma ficha que está no rol se fecha: a pessoa não saiu (sem isso, não sairia de novo e os dados seriam apagados)
    const reabrir = (await p().query(`
      SELECT SaidaId AS id, N'SAIDA' AS e FROM SaidasDoRol s JOIN MembroReferencia m ON m.MembroId = s.MembroId AND m.Status NOT IN (N'DESLIGADO', N'FALECIDO') WHERE s.MembroId = @f AND s.VoltouEm IS NULL
      UNION ALL SELECT a.ProcedimentoId, N'ABANDONO' FROM ProcedimentosAbandono a JOIN MembroReferencia m ON m.MembroId = a.MembroId AND m.Status NOT IN (N'DESLIGADO', N'FALECIDO')
       WHERE a.MembroId = @f AND a.Status = N'HOMOLOGADO' AND a.VoltouEm IS NULL`)).recordset;
    if (reabrir.length) {
      await fecharSaidas({ request: rq }, fica, hojeBrasilia());
      for (const l of reabrir) especiais.push({ e: l.e, id: l.id });
    }
    // a ficha que já tinha só o nome e recebeu os dados da outra volta a contar: a marca sai, e a rotina diária a vê de novo (shared/apagamentoSaida.js)
    await p().query("DELETE FROM ApagamentoDoRol WHERE MembroId = @f AND ApagadoEm IS NOT NULL");
    // a saída que continua aberta com o apagamento já feito: a outra ficha trouxe de volta o que ele tinha tirado, então ele passa de novo (shared/apagamentoSaida.js)
    for (const [e, tabela, chave] of SAIDAS_COM_ETAPA) {
      const r = await p().query(`UPDATE ${tabela} SET EtapaApagamento = 0 OUTPUT INSERTED.${chave} AS id, DELETED.EtapaApagamento AS etapa WHERE MembroId = @f AND VoltouEm IS NULL AND EtapaApagamento > 0`);
      for (const l of r.recordset) especiais.push({ e, id: l.id, etapa: l.etapa });
    }

    // ---- 5) a ficha que sai deixa de existir e o número vai para o próximo cadastro novo
    await p().query(`DELETE FROM MembroReferencia WHERE MembroId = @s;
                     IF NOT EXISTS (SELECT 1 FROM MatriculasLivres WHERE MembroId = @s) INSERT INTO MatriculasLivres (MembroId, JuntadaCom) VALUES (@s, @f);
                     ELSE UPDATE MatriculasLivres SET JuntadaCom = @f, LiberadaEm = SYSUTCDATETIME() WHERE MembroId = @s;`);

    // ---- 6) o registro e a trilha
    const depois = (await rq().input("f", sql.Int, fica).query(`SELECT ${COLS_FICHA_SQL} FROM MembroReferencia m WHERE m.MembroId = @f`)).recordset[0];
    const fichaDepois = paraGuardar(depois, { retrato: "DEPOIS" });
    const resumo = {
      movidas: movimentos.map((m) => ({ t: m.t, c: m.c, n: m.k.length })),
      arquivadas: av.conflitos.filter((x) => x.politica === "ARQUIVAR").map((x) => ({ t: x.t, n: x.linhas.length })),
      descartadas: av.conflitos.filter((x) => x.politica === "DESCARTAR").map((x) => ({ t: x.t, n: x.linhas.length })),
      sessoesEncerradas: sids.length
    };
    await rq().input("j", sql.Int, juncaoId).input("mov", sql.NVarChar(sql.MAX), JSON.stringify({ mov: movimentos, esp: especiais }))
      .input("res", sql.NVarChar(sql.MAX), JSON.stringify(resumo)).input("dep", sql.NVarChar(sql.MAX), JSON.stringify(fichaDepois))
      .query(`UPDATE JuncoesFichas SET Movimentos = @mov, Resumo = @res, FichaFicaDepois = @dep WHERE JuncaoId = @j`);
    const mascaraTrilha = (campo, linha) => (campo === "cpf" ? mascararCpf(linha.Cpf) : campo === "email" || campo === "telefone" ? "(contato)" : campo === "endereco" ? paraTrilha(campo, av.fica.Endereco, av.sai.Endereco)[linha === av.sai ? 1 : 0] : R.valorParaTela(campo, linha, { podeDisciplina: false }));
    const mudou = Object.entries(escolhas).filter(([, lado]) => lado === "SAI").map(([campo]) => campo);
    await registrarAuditoriaNaTransacao(t, { tabela: "MembroReferencia", registroId: fica, acao: `Juntou a ficha ${sai} nesta (fichas repetidas)`.slice(0, 100), usuarioId: usuario.membroId,
      dadosAntes: Object.fromEntries(mudou.map((campo) => [campo, mascaraTrilha(campo, av.fica)])),
      // a conta do histórico da ficha (que a secretaria também abre): só o que tem nome (#141); a conta inteira fica no registro da junção, abaixo
      dadosDepois: { juncaoId, matriculaQueSaiu: sai, ...Object.fromEntries(mudou.map((campo) => [campo, mascaraTrilha(campo, av.sai)])),
        registrosMovidos: R.soComNome(resumo.movidas).reduce((s, m) => s + m.n, 0),
        ...(cargoVeioDaQueSai ? { cargoVeioDaQueSai: true } : {}) } });
    await registrarAuditoriaNaTransacao(t, { tabela: "JuncoesFichas", registroId: juncaoId, acao: "Juntou fichas repetidas", usuarioId: usuario.membroId,
      dadosDepois: { fica, sai, escopo, resumo, ...(cargoVeioDaQueSai ? { cargoVeioDaQueSai: true } : {}) } });
    await t.commit();
    auth.marcarRevogadas(sids);
    if (!av.geral && (av.fica.TemReservado || av.sai.TemReservado)) await avisarGeralParaConferir(pool, usuario, { juncaoId, fica, sai });
    const aviso = cargoVeioDaQueSai ? ` O cargo veio da ${sai} e passou para a ${fica}.` : "";
    return { sucesso: true, status: 200, mensagem: `Fichas juntadas: a ${sai} deixou de existir e o histórico das duas está na ${fica}.${aviso}`, juncaoId, fica, sai };
  } catch (e) {
    await desfazerTransacao(t);
    throw e;
  }
}

// #141 (a decisão A do responsável, 17/12/2026): a junção feita fora da Geral que levou registro reservado avisa a Secretaria Geral no sino, para conferir e,
// se for o caso, desfazer (migração 192). Quem recebe: a Secretaria Geral de verdade, o cargo com "pessoas" no nível GLOBAL e com escopo de todas (o mesmo
// papel concedido com escopo de uma congregação não é a Geral: o portão de 17/12/2026). Depois da junção gravada, e nunca a derruba nem muda a resposta de
// quem juntou. O aviso que não sai (ou sem ninguém para receber) fica na trilha da junção, que a Geral lê na auditoria.
const REGRA_PARA_CONFERIR = "JUNCAO_PARA_CONFERIR";
async function avisarGeralParaConferir(pool, usuario, { juncaoId, fica, sai }) {
  let falha = null;
  try {
    const notificacoes = require("./notificacoes");
    const aviso = R.avisoDaJuncaoParaConferir({ quem: usuario.nome, matricula: usuario.membroId, fica, sai });
    const quem = (await notificacoes.resolverDestinatariosPorPermissao(pool, { permissao: "pessoas", nivel: "GLOBAL", soEscopoGeral: true }))
      .filter((d) => Number(d.membroId) !== Number(usuario.membroId));
    if (!quem.length) falha = "ninguém na Secretaria Geral para receber";
    for (const d of quem) {
      await notificacoes.criarNotificacao(pool, { regraChave: REGRA_PARA_CONFERIR, destinatarioMembroId: d.membroId, categoria: "ADMINISTRACAO", ...aviso,
        referenciaTabela: "JuncoesFichas", referenciaId: juncaoId });
    }
  } catch (e) {
    falha = String((e && e.message) || e).slice(0, 300);
    console.error(`[FICHAS REPETIDAS] o aviso da junção ${juncaoId} à Secretaria Geral não saiu:`, falha);
  }
  if (falha) {
    await registrarAuditoria({ tabela: "JuncoesFichas", registroId: juncaoId, acao: "Aviso à Secretaria Geral não enviado", usuarioId: usuario.membroId,
      dadosDepois: { regra: REGRA_PARA_CONFERIR, fica, sai, motivo: falha } });
  }
}

// ================================================================ desfazer (só a Secretaria Geral, em até 30 dias, se nada mudou depois)
// Os tipos das colunas de uma tabela, para o OPENJSON ... WITH (a linha guardada em JSON volta como era).
async function colunasParaVoltar(rq, t) {
  const r = await rq().input("t", sql.NVarChar(128), `dbo.${t}`).query(`
    SELECT c.name, TYPE_NAME(c.user_type_id) AS tipo, c.max_length, c.precision, c.scale, CAST(c.is_identity AS INT) AS ident, CAST(c.is_computed AS INT) AS calc
    FROM sys.columns c WHERE c.object_id = OBJECT_ID(@t) ORDER BY c.column_id`);
  return r.recordset.filter((c) => !c.calc && c.tipo !== "timestamp").map((c) => {
    const tam = (n) => (c.max_length === -1 ? "MAX" : String(n));
    let tipo = c.tipo;
    if (["nvarchar", "nchar"].includes(tipo)) tipo += `(${tam(c.max_length / 2)})`;
    else if (["varchar", "char", "varbinary", "binary"].includes(tipo)) tipo += `(${tam(c.max_length)})`;
    else if (["decimal", "numeric"].includes(tipo)) tipo += `(${c.precision}, ${c.scale})`;
    else if (["datetime2", "time", "datetimeoffset"].includes(tipo)) tipo += `(${c.scale})`;
    return { nome: c.name, tipo, ident: !!c.ident };
  });
}
// A coluna NOT NULL que chegou depois de a linha ser guardada (a junção feita antes da migração): a linha guardada não a tem, e o NULL do OPENJSON
// derrubava o desfazer (o B-1 do portão da #144, 15/12/2026). Ela volta preenchida pelo que a própria linha diz. A marca do autoatendimento
// (migração 191) segue a regra da 191: só é do autoatendimento o vínculo que uma das pontas ligou (CriadoPor); o resto, não.
const SE_FALTAR = { VinculosFamiliares: { PeloAutoatendimento: "CASE WHEN CriadoPor IN (MembroId, MembroParenteId) THEN 1 ELSE 0 END" } };
async function reinserirLinha(rq, mapa, t, json) {
  const cols = await colunasParaVoltar(rq, t);
  const temIdent = cols.some((c) => c.ident);
  const lista = cols.map((c) => q(c.nome)).join(", ");
  const falta = SE_FALTAR[t] || {};
  const valores = cols.map((c) => (falta[c.nome] ? `COALESCE(${q(c.nome)}, ${falta[c.nome]})` : q(c.nome))).join(", ");
  const com = cols.map((c) => `${q(c.nome)} ${c.tipo} '$.${c.nome.replace(/'/g, "''")}'`).join(", ");
  const inserir = () => rq().input("j", sql.NVarChar(sql.MAX), json).query(`
    ${temIdent ? `SET IDENTITY_INSERT dbo.${q(t)} ON;` : ""}
    INSERT INTO dbo.${q(t)} (${lista}) SELECT ${valores} FROM OPENJSON(@j) WITH (${com});
    ${temIdent ? `SET IDENTITY_INSERT dbo.${q(t)} OFF;` : ""}`);
  if (mapa && mapa.tabelas.has(t)) return comGatilhosDesligados(rq, mapa, t, inserir);
  return inserir();
}
async function desfazer(pool, usuario, { juncaoId, motivo }) {
  const id = auth.idDeRota(juncaoId);
  if (!ehGeral(usuario)) return { sucesso: false, status: 403, mensagem: "Só a Secretaria Geral desfaz uma junção." };
  if (!id) return { sucesso: false, status: 400, mensagem: "Informe a junção." };
  const mot = typeof motivo === "string" ? motivo.replace(/\s+/g, " ").trim() : "";
  if (mot.length < 5 || mot.length > 300 || /[<>]/.test(mot)) return { sucesso: false, status: 400, mensagem: "Escreva o motivo (de 5 a 300 letras)." };
  const t = new sql.Transaction(pool);
  await t.begin();
  const rq = () => new sql.Request(t);
  const recusar = async (status, mensagem) => { await desfazerTransacao(t); return { sucesso: false, status, mensagem }; };
  try {
    const j = (await rq().input("j", sql.Int, id).query(`SELECT * FROM JuncoesFichas WITH (UPDLOCK, HOLDLOCK) WHERE JuncaoId = @j`)).recordset[0];
    if (!j) return await recusar(404, "Junção não encontrada.");
    if (j.Situacao !== "FEITA") return await recusar(409, "Esta junção já foi desfeita.");
    if (!j.FichaSai || !j.Movimentos || Date.now() - new Date(j.JuntadaEm).getTime() > DIAS_DESFAZER * 86400000) {
      return await recusar(409, `Passou do prazo de ${DIAS_DESFAZER} dias: a junção não se desfaz mais pelo sistema.`);
    }
    const fica = j.MatriculaFica, sai = j.MatriculaSai;
    await travarDupla(rq, fica, sai);
    const atual = (await rq().input("f", sql.Int, fica).query(`SELECT ${COLS_FICHA_SQL} FROM MembroReferencia m WHERE m.MembroId = @f`)).recordset[0];
    if (!atual) return await recusar(409, "A ficha que ficou não existe mais.");
    const ocupado = (await rq().input("s", sql.Int, sai).query(`SELECT COUNT(*) AS n FROM MembroReferencia WITH (UPDLOCK, HOLDLOCK) WHERE MembroId = @s`)).recordset[0].n;
    if (ocupado) return await recusar(409, `O número ${sai} já foi dado a outra pessoa: a junção não se desfaz mais pelo sistema.`);
    const depois = JSON.parse(j.FichaFicaDepois || "{}");
    // a ficha que ficou foi alterada depois da junção: desfaz assim mesmo, e o que mudou depois fica como está, campo inteiro (a decisão do responsável de
    // 17/12/2026, o portão do #141: a Geral confere e ajusta à mão, se precisar; antes, recusava)
    // o CPF, o e-mail ou o celular que a ficha que ficou recebeu depois e que era da que sai voltam para ela; na que ficou, o de antes da junção (o CPF
    // que a junção não trocou não fica guardado: a ficha fica sem, e a Geral confere)
    const separadas = separarMexidas(atual, depois, JSON.parse(j.FichaSai));
    const ficam = new Set(R.camposDasColunas(separadas.ficam).flatMap((c) => c.colunas));
    const editados = R.rotulosDasColunas(separadas.ficam), voltaram = R.rotulosDasColunas(separadas.voltam);
    const mapa = await lerMapa(rq);
    const antes = JSON.parse(j.FichaFicaAntes || "{}");
    const perdidas = ficaSemAoDesfazer(separadas.voltam, (col) => temChave(antes, col), depois);
    const comoFica = R.comoFicaAoDesfazer(separadas.voltam, antes, perdidas);
    const ficouSem = R.rotulosDasColunas(perdidas), aoDeAntes = R.rotulosDasColunas(comoFica.aoDeAntes), semComoAntes = R.rotulosDasColunas(comoFica.semComoAntes);
    // a ficha que ficou volta a ser como era (o CPF, o e-mail e o celular primeiro: não repetem entre as fichas e podem voltar para a outra)
    const colsVoltar = [...new Set([...colunasDeVolta(antes, depois).filter((col) => !ficam.has(col)), ...separadas.voltam.filter((col) => temChave(antes, col))])];
    const unicasDeVolta = [...new Set([...colsVoltar.filter((col) => UNICAS_DA_FICHA.includes(col)), ...separadas.voltam])];
    if (unicasDeVolta.length) await rq().input("f", sql.Int, fica).query(`UPDATE MembroReferencia SET ${unicasDeVolta.map((col) => `${q(col)} = NULL`).join(", ")} WHERE MembroId = @f`);
    await reinserirLinha(rq, null, "MembroReferencia", j.FichaSai);
    if (colsVoltar.length) {
      const voltar = rq().input("f", sql.Int, fica).input("a", sql.NVarChar(sql.MAX), JSON.stringify(antes));
      const cols = await colunasParaVoltar(rq, "MembroReferencia");
      const tipos = new Map(cols.map((c) => [c.nome, c.tipo]));
      await voltar.query(`UPDATE m SET ${colsVoltar.map((col) => `m.${q(col)} = j.${q(col)}`).join(", ")} FROM MembroReferencia m CROSS JOIN OPENJSON(@a)
        WITH (${colsVoltar.map((col) => `${q(col)} ${tipos.get(col)} '$.${col}'`).join(", ")}) j WHERE m.MembroId = @f`);
    }
    await rq().input("s", sql.Int, sai).query(`DELETE FROM MatriculasLivres WHERE MembroId = @s`);
    // as linhas voltam para a ficha que saiu (na ordem contrária)
    const mov = JSON.parse(j.Movimentos);
    for (const passo of passosDoMovimento(mapa, (mov.mov || []).filter((m) => m.k.length)).reverse()) {
      const tb = mapa.tabelas.get(passo[0].t);
      if (!tb) continue;
      const pedido = rq().input("f", sql.Int, fica).input("s", sql.Int, sai);
      passo.forEach((m, i) => pedido.input(`k${i}`, sql.NVarChar(sql.MAX), JSON.stringify(m.k)));
      const era = passo.map((m, i) => `(t.${q(m.c)} = @f AND ${condicaoPorChaves(tb, "t", `k${i}`)})`);
      const troca = passo.length === 1 ? `${q(passo[0].c)} = @s` : passo.map((m, i) => `${q(m.c)} = CASE WHEN ${era[i]} THEN @s ELSE t.${q(m.c)} END`).join(", ");
      await comGatilhosDesligados(rq, mapa, passo[0].t, () => pedido.query(`UPDATE t SET ${troca} FROM dbo.${q(passo[0].t)} t WHERE ${era.join(" OR ")}`));
    }
    for (const e of mov.esp || []) {
      const r = () => rq().input("id", sql.Int, e.id).input("s", sql.Int, sai);
      if (e.e === "PENDENCIA") await r().query(`UPDATE FichasPendencias SET Situacao = N'ABERTA', Resolucao = NULL, ResolvidaEm = NULL, ResolvidaPor = NULL WHERE PendenciaId = @id`);
      else if (e.e === "CASO") await r().query(`UPDATE CasosCadastroGeral SET Situacao = N'ABERTO', ResolvidoEm = NULL, ResolvidoPor = NULL WHERE CasoId = @id`);
      else if (e.e === "VIA") await r().input("v", sql.Int, e.via).query(`UPDATE CredenciaisEclesiasticas SET Via = @v WHERE CredencialId = @id`);
      else if (e.e === "SAIDA") await r().query(`UPDATE SaidasDoRol SET VoltouEm = NULL WHERE SaidaId = @id`);
      else if (e.e === "ABANDONO") await r().query(`UPDATE ProcedimentosAbandono SET VoltouEm = NULL WHERE ProcedimentoId = @id`);
      else if (e.e === "ETAPA_SAIDA" || e.e === "ETAPA_ABANDONO") {
        const [, tabela, chave] = SAIDAS_COM_ETAPA.find((x) => x[0] === e.e);
        await r().input("etapa", sql.TinyInt, e.etapa).query(`UPDATE ${tabela} SET EtapaApagamento = @etapa WHERE ${chave} = @id AND EtapaApagamento < @etapa`);
      } else if (e.e === "DIZIMO_ATIVO") await r().query(`UPDATE Dizimistas SET Ativo = 1 WHERE DizimistaId = @id`);
      else if (e.e === "DIZIMO_CONG") await r().input("c", sql.Int, e.cong).query(`UPDATE Dizimistas SET CongregacaoId = @c WHERE DizimistaId = @id`);
    }
    // as linhas arquivadas voltam inteiras
    const arq = (await rq().input("j", sql.Int, id).query(`SELECT ArquivoId, Tabela, Linha FROM JuncoesFichasArquivo WHERE JuncaoId = @j ORDER BY ArquivoId`)).recordset;
    for (const l of arq) await reinserirLinha(rq, mapa, l.Tabela, l.Linha);
    await rq().input("j", sql.Int, id).query(`DELETE FROM JuncoesFichasArquivo WHERE JuncaoId = @j`);
    // desfeita, a junção não guarda mais nada das duas fichas (os retratos e as chaves movidas): fica só o resumo
    await rq().input("j", sql.Int, id).input("por", sql.Int, usuario.membroId).input("m", sql.NVarChar(300), mot).query(`
      UPDATE JuncoesFichas SET Situacao = N'DESFEITA', DesfeitaEm = SYSUTCDATETIME(), DesfeitaPor = @por, MotivoDesfazer = @m,
        FichaSai = NULL, FichaFicaAntes = NULL, FichaFicaDepois = NULL, Movimentos = NULL WHERE JuncaoId = @j`);
    await registrarAuditoriaNaTransacao(t, { tabela: "MembroReferencia", registroId: fica, acao: `Desfez a junção com a ficha ${sai}`.slice(0, 100), usuarioId: usuario.membroId, dadosDepois: { juncaoId: id, motivo: mot } });
    // #141 (17/12/2026): a ficha que voltou também conta no histórico dela
    await registrarAuditoriaNaTransacao(t, { tabela: "MembroReferencia", registroId: sai, acao: `Voltou a ser uma ficha própria: desfeita a junção com a ficha ${fica}`.slice(0, 100),
      usuarioId: usuario.membroId, dadosDepois: { juncaoId: id, motivo: mot } });
    await registrarAuditoriaNaTransacao(t, { tabela: "JuncoesFichas", registroId: id, acao: "Desfez a junção de fichas", usuarioId: usuario.membroId,
      dadosDepois: { fica, sai, motivo: mot, ...(editados.length ? { ficaramComoEstavam: editados } : {}), ...(voltaram.length ? { voltaramParaASai: voltaram } : {}), ...(ficouSem.length ? { ficouSemNaFica: ficouSem } : {}) } });
    await t.commit();
    const conferir = editados.length ? ` A ficha ${fica} foi alterada depois da junção (${emLista(editados)}): isso ficou como está; confira as duas fichas e ajuste à mão, se precisar.` : "";
    const devolveu = (voltaram.length ? ` O que a ${fica} tinha recebido depois da junção e era da ${sai} (${emLista(voltaram)}) voltou para a ${sai}.` : "")
      + (aoDeAntes.length ? ` Na ${fica}, ${emLista(aoDeAntes)} ${aoDeAntes.length === 1 ? "voltou" : "voltaram"} ao de antes da junção.` : "")
      + (semComoAntes.length ? ` A ficha ${fica} ficou sem ${emLista(semComoAntes)}, como era antes da junção.` : "")
      + (ficouSem.length ? ` A ficha ${fica} ficou sem ${emLista(ficouSem)} (o de antes da junção não fica guardado): cadastre de novo.` : "");
    return { sucesso: true, status: 200, mensagem: `Junção desfeita: a ficha ${sai} voltou com o que era dela.${devolveu}${conferir} A credencial cancelada na junção continua cancelada (peça uma nova via, se precisar).` };
  } catch (e) {
    await desfazerTransacao(t);
    if ([547, 2601, 2627, 1205].includes(erroNumero(e))) return { sucesso: false, status: 409, mensagem: "Não deu para desfazer: algum registro mudou depois da junção. Nada foi alterado." };
    // sem o ALTER (#110): o banco recusa devolver a linha com o número de antes (SET IDENTITY_INSERT) ou desligar a proteção do histórico; a mensagem serve
    // aos dois (portão de 10/12/2026, M-3: antes falava só da proteção, e no ensaio quem recusou foi o SET IDENTITY_INSERT)
    if (erroNumero(e) === 1088 || /permission|permiss/i.test(String(e && e.message))) {
      return { sucesso: false, status: 500, mensagem: "O banco não deu a permissão (ALTER) para devolver os registros: o SET IDENTITY_INSERT, que devolve cada um com o número de antes, ou o desligar da proteção do histórico. Nada foi alterado; avise o suporte." };
    }
    throw e;
  }
}

// ================================================================ a lista: as fichas possivelmente repetidas (no escopo de quem vê)
// A aba "Parecem a mesma pessoa" da tela aprovada na rodada 37 (r37-repetidas, 08/12/2026). Entram: o mesmo nome (sem acento e sem diferença de maiúscula) e a
// mesma data de nascimento; o nome PARECIDO (o mesmo primeiro e o mesmo último nome) com a mesma data de nascimento; e as marcadas por alguém como repetidas —
// menos as duplas que alguém já disse "não são a mesma pessoa".
// Quem vê o quê (o desenho aprovado): a congregação, só as duplas que estão inteiras nela; a ÁREA vê também a dupla em que uma ficha é dela e a outra de outra
// área, para saber que existe (com "vai para a Secretaria Geral", sem juntar); a Geral, todas, primeiro as de áreas diferentes. Juntar continua exigindo as duas
// fichas no escopo (avaliar). `total` = quantas duplas há, mesmo além do corte.
async function listarCandidatos(pool, usuario, { limite = 200 } = {}) {
  const pedido = pool.request();
  const cond = await condicaoSqlEscopoPessoa(pool, usuario, pedido, "m.CongregacaoId", "e.Nome", "esa");
  if (cond === "") return { itens: [], total: 0 };
  const geral = ehGeral(usuario);
  const parcial = !geral && String(usuario.nivel || "").toUpperCase() === "AREA" && !!cond;
  // a área precisa da tabela inteira (o par de fora dela); a congregação, só do escopo
  const filtro = cond && !parcial ? `WHERE ${cond}` : "";
  const noEscopo = cond ? `CASE WHEN ${cond} THEN 1 ELSE 0 END` : "1";
  const ordem = geral ? "CASE WHEN a.AreaId IS NOT NULL AND a.AreaId = b.AreaId THEN 1 ELSE 0 END" : "CASE WHEN a.NoEscopo = 1 AND b.NoEscopo = 1 THEN 0 ELSE 1 END";
  pedido.input("lim", sql.Int, Math.max(1, Math.min(500, Number.isInteger(limite) ? limite : 200)));
  const r = await pedido.query(`
    WITH base AS (
      SELECT m.MembroId, m.Nome, m.DataNascimento, m.CongregacaoId, c.AreaId, c.Nome AS CongregacaoNome, ar.Nome AS AreaNome, e.Nome AS ExtensaoNome, k.Chave,
             ${sqlPrimeiroEUltimo("k.Chave")},
             ${noEscopo} AS NoEscopo
      FROM MembroReferencia m LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId LEFT JOIN Areas ar ON ar.AreaId = c.AreaId
      LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
      CROSS APPLY (SELECT ${sqlChaveDoNome("m.Nome")} AS Chave) k
      ${filtro}
    ), pares AS (
      SELECT a.MembroId AS A, b.MembroId AS B, CASE WHEN a.Chave = b.Chave THEN 1 ELSE 3 END AS Peso
      FROM base a JOIN base b ON a.MembroId < b.MembroId AND a.DataNascimento = b.DataNascimento
      WHERE (a.NoEscopo = 1 OR b.NoEscopo = 1)
        AND ${sqlNomesParecidos("a", "b")}
      UNION ALL
      SELECT CASE WHEN p.MembroId < p.OutroMembroId THEN p.MembroId ELSE p.OutroMembroId END, CASE WHEN p.MembroId < p.OutroMembroId THEN p.OutroMembroId ELSE p.MembroId END, 2
      FROM FichasPendencias p JOIN base pa ON pa.MembroId = p.MembroId JOIN base pb ON pb.MembroId = p.OutroMembroId
      WHERE p.Situacao = N'ABERTA' AND p.Tipo = N'REPETIDA'
        -- a mesma regra das achadas pelo nome: ao menos uma das fichas no escopo (a área tem a tabela inteira em base; sem isto, o total contava as duplas
        -- marcadas inteiras em outra área, que a lista não mostra)
        AND (pa.NoEscopo = 1 OR pb.NoEscopo = 1)
    ), duplas AS (
      SELECT x.A, x.B, MIN(x.Peso) AS Peso FROM pares x
      WHERE NOT EXISTS (SELECT 1 FROM FichasPendencias n WHERE n.Tipo = N'REPETIDA' AND n.Situacao = N'RESOLVIDA' AND n.Resolucao = N'NAO_E_A_MESMA'
                        AND ((n.MembroId = x.A AND n.OutroMembroId = x.B) OR (n.MembroId = x.B AND n.OutroMembroId = x.A)))
      GROUP BY x.A, x.B
    )
    SELECT TOP (@lim) d.A, d.B, d.Peso, COUNT(*) OVER () AS Total,
           a.Nome AS NomeA, b.Nome AS NomeB, a.CongregacaoId AS CongIdA, b.CongregacaoId AS CongIdB, a.CongregacaoNome AS CongA, b.CongregacaoNome AS CongB,
           a.AreaId AS AreaIdA, b.AreaId AS AreaIdB, a.AreaNome AS AreaA, b.AreaNome AS AreaB, a.ExtensaoNome AS ExtA, b.ExtensaoNome AS ExtB, a.NoEscopo AS EscA, b.NoEscopo AS EscB,
           CONVERT(varchar(10), a.DataNascimento, 120) AS NascA, CONVERT(varchar(10), b.DataNascimento, 120) AS NascB,
           mk.MarcadaPor, ${diaBrasiliaSql("mk.AbertaEm")} AS MarcadaEm
    FROM duplas d JOIN base a ON a.MembroId = d.A JOIN base b ON b.MembroId = d.B
    OUTER APPLY (SELECT TOP 1 u.Nome AS MarcadaPor, p.AbertaEm FROM FichasPendencias p
                 LEFT JOIN MembroReferencia u ON u.MembroId = p.AbertaPor AND u.CriadoEm <= p.AbertaEm
                 WHERE d.Peso = 2 AND p.Situacao = N'ABERTA' AND p.Tipo = N'REPETIDA' AND p.Origem = N'MARCADA'
                   AND ((p.MembroId = d.A AND p.OutroMembroId = d.B) OR (p.MembroId = d.B AND p.OutroMembroId = d.A)) ORDER BY p.PendenciaId) mk
    ORDER BY ${ordem}, a.Nome, d.A, d.B`);
  const total = r.recordset.length ? Number(r.recordset[0].Total) : 0;
  const itens = r.recordset
    // a dupla aparece se as duas estão no escopo (a área: ao menos uma; a outra é de outra área, porque o escopo da área são as congregações dela)
    .map((l) => ({ l, ea: noEscopoDaPessoa(usuario, l.CongA, l.ExtA), eb: noEscopoDaPessoa(usuario, l.CongB, l.ExtB) }))
    .filter(({ ea, eb }) => (ea && eb) || (parcial && (ea || eb)))
    .map(({ l, ea, eb }) => {
      const onde = R.ondeEstaDupla({ congA: l.CongIdA, congB: l.CongIdB, areaA: l.AreaIdA, areaB: l.AreaIdB });
      const tipo = Number(l.Peso) === 1 ? "NOME_NASCIMENTO" : Number(l.Peso) === 2 ? "MARCADA" : "NOME_PARECIDO";
      // nas duplas de áreas diferentes a congregação leva a área entre parênteses ("Monte Sião (Área 2)")
      const cong = (c, a) => (c ? (onde === "AREAS" && a ? `${c} (${a})` : c) : null);
      return {
        a: l.A, b: l.B, tipo, onde, quemJunta: R.QUEM_JUNTA[onde], podeJuntar: ea && eb, marcada: tipo === "MARCADA",
        motivo: R.motivoDaDupla({ motivo: tipo, onde, areaNome: l.AreaA, marcadaPor: l.MarcadaPor, marcadaEm: l.MarcadaEm }),
        pessoas: [{ matricula: l.A, nome: l.NomeA, congregacao: cong(l.CongA, l.AreaA), nascimento: l.NascA },
          { matricula: l.B, nome: l.NomeB, congregacao: cong(l.CongB, l.AreaB), nascimento: l.NascB }]
      };
    });
  return { itens: R.ordenarDuplas(itens, { geral }), total: Math.max(total, itens.length) };
}

// O escopo de quem vê, para o alto da tela e para a regra embaixo da lista ("Área 2 · 12 congregações", "Congregação Vila Nova", "Secretaria Geral").
async function descreverEscopo(pool, usuario) {
  if (ehGeral(usuario)) return { nivel: "GERAL", area: null, congregacao: null, congregacoes: null };
  const nomes = [...new Set(auth.concessoesDaVisao(usuario).flatMap((c) => (Array.isArray(c && c.escopoCongregacoes) ? c.escopoCongregacoes : [])))];
  const nivel = String(usuario.nivel || "").toUpperCase() === "AREA" ? "AREA" : "LOCAL";
  if (!nomes.length) return { nivel, area: null, congregacao: null, congregacoes: 0 };
  const r = await pool.request().input("n", sql.NVarChar(sql.MAX), JSON.stringify(nomes)).query(`
    SELECT c.Nome, a.Nome AS Area FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.Nome IN (SELECT value FROM OPENJSON(@n))`);
  const areas = [...new Set(r.recordset.map((l) => l.Area).filter(Boolean))];
  return { nivel, area: areas.length === 1 ? areas[0] : null, congregacao: r.recordset.length === 1 ? r.recordset[0].Nome : null, congregacoes: r.recordset.length };
}

// "Não são a mesma pessoa" e "marcar como repetida": uma pendência REPETIDA (aberta ou resolvida) na ficha mais nova, apontando para a outra.
async function decidirDupla(pool, usuario, { a, b, nota }, acao) {
  const ia = auth.idDeRota(a), ib = auth.idDeRota(b);
  if (!ia || !ib || ia === ib) return { sucesso: false, status: 400, mensagem: "Informe as duas matrículas (diferentes)." };
  const txt = typeof nota === "string" ? nota.replace(/\s+/g, " ").trim() : "";
  if (txt.length > 300 || /[<>]/.test(txt)) return { sucesso: false, status: 400, mensagem: "A observação tem até 300 letras, sem < nem >." };
  const la = await lerFicha(() => pool.request(), ia), lb = await lerFicha(() => pool.request(), ib);
  if (!la || !lb || !noEscopoDaPessoa(usuario, la.CongregacaoNome, la.ExtensaoNome) || !noEscopoDaPessoa(usuario, lb.CongregacaoNome, lb.ExtensaoNome)) {
    return { sucesso: false, status: 404, mensagem: NAO_ENCONTRADA };
  }
  const { fica, sai } = R.quemFica({ membroId: ia, criadoEm: la.CriadoEm, reaproveitada: !!la.Reaproveitada }, { membroId: ib, criadoEm: lb.CriadoEm, reaproveitada: !!lb.Reaproveitada });
  const t = new sql.Transaction(pool);
  await t.begin();
  try {
    const rq = () => new sql.Request(t);
    const base = () => rq().input("s", sql.Int, sai.membroId).input("f", sql.Int, fica.membroId).input("por", sql.Int, usuario.membroId).input("nota", sql.NVarChar(300), txt || null);
    let mensagem;
    if (acao === "NAO_E_A_MESMA") {
      // resolve a aberta da dupla (se houver) e grava a decisão (uma linha resolvida basta para tirar a dupla da lista)
      await base().query(`
        UPDATE FichasPendencias WITH (UPDLOCK, HOLDLOCK) SET Situacao = N'RESOLVIDA', Resolucao = N'NAO_E_A_MESMA', ResolvidaEm = SYSUTCDATETIME(), ResolvidaPor = @por, Nota = @nota
        WHERE Situacao = N'ABERTA' AND Tipo = N'REPETIDA' AND ((MembroId = @s AND OutroMembroId = @f) OR (MembroId = @f AND OutroMembroId = @s));
        IF NOT EXISTS (SELECT 1 FROM FichasPendencias WITH (UPDLOCK, HOLDLOCK) WHERE Tipo = N'REPETIDA' AND Resolucao = N'NAO_E_A_MESMA'
                       AND ((MembroId = @s AND OutroMembroId = @f) OR (MembroId = @f AND OutroMembroId = @s)))
          INSERT INTO FichasPendencias (MembroId, Tipo, OutroMembroId, Origem, Situacao, AbertaPor, ResolvidaEm, ResolvidaPor, Resolucao, Nota)
          VALUES (@s, N'REPETIDA', @f, N'MARCADA', N'RESOLVIDA', @por, SYSUTCDATETIME(), @por, N'NAO_E_A_MESMA', @nota);`);
      mensagem = "Anotado: não são a mesma pessoa. A dupla sai da lista de fichas repetidas.";
    } else {
      // marcar: abre a pendência (a carteirinha física das duas fica bloqueada até alguém juntar ou dizer que não são a mesma pessoa)
      await base().query(`
        IF NOT EXISTS (SELECT 1 FROM FichasPendencias WITH (UPDLOCK, HOLDLOCK) WHERE Situacao = N'ABERTA' AND Tipo = N'REPETIDA'
                       AND ((MembroId = @s AND OutroMembroId = @f) OR (MembroId = @f AND OutroMembroId = @s)))
          INSERT INTO FichasPendencias (MembroId, Tipo, OutroMembroId, Origem, AbertaPor, Nota) VALUES (@s, N'REPETIDA', @f, N'MARCADA', @por, @nota);`);
      mensagem = "Marcada como possível repetida: as duas fichas ficam com a pendência (a carteirinha física não é impressa) até alguém juntar ou dizer que não são a mesma pessoa.";
    }
    await registrarAuditoriaNaTransacao(t, { tabela: "FichasPendencias", registroId: sai.membroId, acao: acao === "NAO_E_A_MESMA" ? "Disse que não são a mesma pessoa" : "Marcou fichas como repetidas",
      usuarioId: usuario.membroId, dadosDepois: { fica: fica.membroId, sai: sai.membroId } });
    // #141 (17/12/2026): também no histórico de CADA ficha (a trilha da própria ficha, que a ficha mostra): antes, quem olhava uma das duas não via nada
    for (const [id, outra] of [[fica.membroId, sai.membroId], [sai.membroId, fica.membroId]]) {
      await registrarAuditoriaNaTransacao(t, { tabela: "MembroReferencia", registroId: id, usuarioId: usuario.membroId,
        acao: acao === "NAO_E_A_MESMA" ? `Anotado: não é a mesma pessoa que a ficha ${outra}` : `Marcada como possível repetida com a ficha ${outra}`,
        dadosDepois: { outraFicha: outra, ...(txt ? { nota: txt } : {}) } });
    }
    await t.commit();
    return { sucesso: true, status: 200, mensagem };
  } catch (e) {
    await desfazerTransacao(t);
    if ([2601, 2627].includes(erroNumero(e))) return { sucesso: true, status: 200, mensagem: "Já estava anotado." };
    throw e;
  }
}

// ================================================================ as pendências de cadastro
// As pendências ABERTAS de uma ficha (para a ficha 360 e a carteirinha). A outra ficha da dupla só aparece se estiver no escopo de quem vê.
async function pendenciasDaFicha(pool, usuario, membroId) {
  const r = await pool.request().input("id", sql.Int, membroId).query(`
    SELECT p.PendenciaId, p.Tipo, p.Detalhe, p.Origem, CONVERT(varchar(10), p.AbertaEm, 120) AS AbertaEm,
           CASE WHEN p.MembroId = @id THEN p.OutroMembroId ELSE p.MembroId END AS Outro, o.Nome AS OutroNome, oc.Nome AS OutroCong, oe.Nome AS OutroExt
    FROM FichasPendencias p
    LEFT JOIN MembroReferencia o ON o.MembroId = CASE WHEN p.MembroId = @id THEN p.OutroMembroId ELSE p.MembroId END
    LEFT JOIN Congregacoes oc ON oc.CongregacaoId = o.CongregacaoId LEFT JOIN ExtensoesTenda oe ON oe.ExtensaoId = o.ExtensaoId
    WHERE p.Situacao = N'ABERTA' AND (p.MembroId = @id OR p.OutroMembroId = @id)
    ORDER BY p.AbertaEm`);
  return r.recordset.map((l) => {
    const outra = l.Outro && noEscopoDaPessoa(usuario, l.OutroCong, l.OutroExt) ? { matricula: l.Outro, nome: l.OutroNome } : l.Outro ? { foraDoEscopo: true } : null;
    return { id: l.PendenciaId, tipo: l.Tipo, detalhe: l.Detalhe || null, origem: l.Origem, abertaEm: l.AbertaEm, outra,
      rotulo: R.textoDaPendencia({ tipo: l.Tipo, detalhe: l.Detalhe, outra }) };
  });
}
// Os números a conferir (pendência NUMERO aberta) das fichas do escopo de quem vê, para a tela de Fichas repetidas (04/12/2026): a importação abre um em
// cada pessoa que recebeu número novo, e a carteirinha física fica bloqueada até alguém conferir. Sem CPF nem contato: o nome, a congregação e o detalhe.
// Para o cartão "Conferindo o número" (r37-repetidas, 08/12/2026): o que a importação gravou na linha do arquivo (a matrícula de lá e o motivo do número novo),
// as outras linhas com a mesma matrícula e a ficha que já tinha o número (o nome só quando está no escopo de quem vê: shared/juntarFichas.js, fatosDoNumero).
// `total` = quantos números há, mesmo além do corte.
async function listarNumeros(pool, usuario, { limite = 200 } = {}) {
  const pedido = pool.request();
  const cond = await condicaoSqlEscopoPessoa(pool, usuario, pedido, "m.CongregacaoId", "e.Nome", "esn");
  if (cond === "") return { itens: [], total: 0, ondeEstao: [] };
  pedido.input("lim", sql.Int, Math.max(1, Math.min(500, Number.isInteger(limite) ? limite : 200)));
  pedido.input("eu", sql.Int, Number.isInteger(Number(usuario.membroId)) ? Number(usuario.membroId) : 0);
  // a própria ficha de quem vê vai para o fim (ninguém confere a própria: r37-repetidas, 09/12/2026)
  const r = await pedido.query(`
    SELECT TOP (@lim) p.PendenciaId, p.MembroId, p.Detalhe, CONVERT(varchar(10), p.AbertaEm, 120) AS AbertaEm, m.Nome, c.Nome AS CongregacaoNome, ar.Nome AS AreaNome,
           e.Nome AS ExtensaoNome, li.ImportacaoId, li.MatriculaArquivo, li.MotivoNumero, li.Matricula AS MatriculaDoArquivo, COUNT(*) OVER () AS Total
    FROM FichasPendencias p JOIN MembroReferencia m ON m.MembroId = p.MembroId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId LEFT JOIN Areas ar ON ar.AreaId = c.AreaId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
    LEFT JOIN (SELECT l.MatriculaFinal, l.ImportacaoId, l.MatriculaArquivo, l.MotivoNumero, l.Matricula,
                      ROW_NUMBER() OVER (PARTITION BY l.MatriculaFinal ORDER BY l.ImportacaoId DESC) AS n
               FROM ImportacoesMembrosLinhas l WHERE l.Estado = N'IMPORTADA' AND l.NumeroNovo = 1) li ON li.MatriculaFinal = p.MembroId AND li.n = 1
    WHERE p.Situacao = N'ABERTA' AND p.Tipo = N'NUMERO'${cond ? ` AND ${cond}` : ""}
    ORDER BY CASE WHEN p.MembroId = @eu THEN 1 ELSE 0 END, p.AbertaEm, m.Nome, p.PendenciaId;
    SELECT ar.Nome AS Area, c.Nome AS Congregacao, COUNT(*) AS N
    FROM FichasPendencias p JOIN MembroReferencia m ON m.MembroId = p.MembroId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId LEFT JOIN Areas ar ON ar.AreaId = c.AreaId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
    WHERE p.Situacao = N'ABERTA' AND p.Tipo = N'NUMERO'${cond ? ` AND ${cond}` : ""}
    GROUP BY ar.Nome, c.Nome`);
  // o cartão "Onde estão os N" (a área e a Geral): a contagem do banco, no escopo, mesmo além do corte
  const ondeEstao = R.ondeEstaoOsNumeros((r.recordsets[1] || []).map((g) => ({ area: g.Area, congregacao: g.Congregacao, n: g.N })), { geral: ehGeral(usuario) });
  const linhas = r.recordset.filter((l) => noEscopoDaPessoa(usuario, l.CongregacaoNome, l.ExtensaoNome));
  // as outras linhas do mesmo arquivo com a mesma matrícula (a que veio repetida) e as fichas que já tinham o número (a de outra ficha): uma ida só
  const chaves = linhas.filter((l) => l.MotivoNumero === "REPETIDA_NO_ARQUIVO" && l.MatriculaArquivo).map((l) => ({ i: l.ImportacaoId, a: l.MatriculaArquivo }));
  const donos = [...new Set(linhas.filter((l) => l.MotivoNumero === "DE_OUTRA_FICHA" && l.MatriculaDoArquivo).map((l) => Number(l.MatriculaDoArquivo)))];
  let outras = [], fichasDonas = [];
  if (chaves.length || donos.length) {
    const r2 = await pool.request().input("k", sql.NVarChar(sql.MAX), JSON.stringify(chaves)).input("d", sql.NVarChar(sql.MAX), JSON.stringify(donos)).query(`
      SELECT l.ImportacaoId, l.MatriculaArquivo, l.MatriculaFinal, m.Nome, c.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome
      FROM ImportacoesMembrosLinhas l JOIN OPENJSON(@k) WITH (i INT '$.i', a NVARCHAR(20) '$.a') k ON k.i = l.ImportacaoId AND k.a = l.MatriculaArquivo
      LEFT JOIN MembroReferencia m ON m.MembroId = l.MatriculaFinal LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
      WHERE l.Estado = N'IMPORTADA';
      SELECT m.MembroId, m.Nome, c.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome FROM MembroReferencia m
      LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
      WHERE m.MembroId IN (SELECT CAST(value AS INT) FROM OPENJSON(@d));`);
    [outras, fichasDonas] = r2.recordsets;
  }
  const itens = linhas.map((l) => {
    const propria = Number(l.MembroId) === Number(usuario.membroId);
    const mesmas = outras.filter((o) => o.ImportacaoId === l.ImportacaoId && o.MatriculaArquivo === l.MatriculaArquivo);
    const dono = fichasDonas.find((f) => Number(f.MembroId) === Number(l.MatriculaDoArquivo));
    return {
      pendenciaId: l.PendenciaId, matricula: l.MembroId, nome: l.Nome, congregacao: l.CongregacaoNome || null, area: l.AreaNome || null, abertaEm: l.AbertaEm,
      detalhe: l.Detalhe || null, nota: R.notaDoNumero(l.Detalhe, propria), podeConferir: !propria,
      fatos: R.fatosDoNumero({ matricula: l.MembroId, motivo: l.MotivoNumero || null, matriculaArquivo: l.MatriculaArquivo, vezes: mesmas.length,
        outras: mesmas.filter((o) => Number(o.MatriculaFinal) !== Number(l.MembroId) && o.Nome)
          .map((o) => ({ matricula: o.MatriculaFinal, nome: o.Nome, noEscopo: noEscopoDaPessoa(usuario, o.CongregacaoNome, o.ExtensaoNome) })),
        dono: dono ? { matricula: dono.MembroId, nome: dono.Nome, noEscopo: noEscopoDaPessoa(usuario, dono.CongregacaoNome, dono.ExtensaoNome) } : null })
    };
  });
  return { itens, total: Math.max(r.recordset.length ? Number(r.recordset[0].Total) : 0, itens.length), ondeEstao };
}
// A ficha tem pendência que BLOQUEIA a carteirinha física (REPETIDA ou NUMERO, aberta)? Decisão dele: nunca sai carteirinha física com o número de duas pessoas.
async function bloqueiaImpressaoFisica(rq, membroId) {
  const r = await rq().input("id", sql.Int, membroId).query(`
    SELECT COUNT(*) AS n FROM FichasPendencias WHERE Situacao = N'ABERTA' AND Tipo IN (N'REPETIDA', N'NUMERO') AND (MembroId = @id OR OutroMembroId = @id)`);
  return Number(r.recordset[0].n) > 0;
}
// "Número conferido" (NUMERO) — quem tem a ficha no escopo dá por resolvida, com uma nota. A REPETIDA se resolve juntando ou com "não são a mesma pessoa"; a
// ARROLAMENTO, completando o arrolamento.
async function resolverNumero(pool, usuario, { pendenciaId, nota }) {
  const id = auth.idDeRota(pendenciaId);
  if (!id) return { sucesso: false, status: 400, mensagem: "Informe a pendência." };
  const txt = typeof nota === "string" ? nota.replace(/\s+/g, " ").trim() : "";
  if (txt.length < 3 || txt.length > 300 || /[<>]/.test(txt)) return { sucesso: false, status: 400, mensagem: "Escreva o que foi conferido (de 3 a 300 letras)." };
  const r = await pool.request().input("id", sql.Int, id).query(`
    SELECT p.MembroId, p.Tipo, p.Situacao, c.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome FROM FichasPendencias p JOIN MembroReferencia m ON m.MembroId = p.MembroId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId WHERE p.PendenciaId = @id`);
  const l = r.recordset[0];
  if (!l || !noEscopoDaPessoa(usuario, l.CongregacaoNome, l.ExtensaoNome)) return { sucesso: false, status: 404, mensagem: "Pendência não encontrada." };
  if (l.Tipo !== "NUMERO") return { sucesso: false, status: 422, mensagem: l.Tipo === "REPETIDA" ? "A ficha repetida se resolve juntando as fichas ou dizendo que não são a mesma pessoa." : "O arrolamento se resolve completando o arrolamento na ficha." };
  if (l.MembroId === Number(usuario.membroId)) return { sucesso: false, status: 403, mensagem: "Ninguém confere a própria ficha: peça a outra pessoa da Secretaria." };
  const u = await pool.request().input("id", sql.Int, id).input("por", sql.Int, usuario.membroId).input("nota", sql.NVarChar(300), txt).query(`
    UPDATE FichasPendencias SET Situacao = N'RESOLVIDA', Resolucao = N'CORRIGIDA', ResolvidaEm = SYSUTCDATETIME(), ResolvidaPor = @por, Nota = @nota
    WHERE PendenciaId = @id AND Situacao = N'ABERTA'`);
  if (!u.rowsAffected[0]) return { sucesso: false, status: 409, mensagem: "Esta pendência já foi resolvida." };
  await require("./auditoria").registrarAuditoria({ tabela: "FichasPendencias", registroId: id, acao: "Conferiu o número da ficha", usuarioId: usuario.membroId, dadosDepois: { membroId: l.MembroId } });
  return { sucesso: true, status: 200, mensagem: "Pendência resolvida: o número foi conferido." };
}

// O alerta da assembleia geral (e da votação geral): quantos cadastros repetidos ou com número a acertar estão abertos no campo inteiro, quantas fichas
// parecem repetidas (mesmo nome e nascimento, sem decisão) e quantas ainda esperam o arrolamento (não votam). Sem nome de ninguém.
async function contarPendenciasGerais(rq) {
  const r = await rq().query(`
    SELECT
      (SELECT COUNT(*) FROM FichasPendencias WHERE Situacao = N'ABERTA' AND Tipo = N'REPETIDA') AS repetidas,
      (SELECT COUNT(*) FROM FichasPendencias WHERE Situacao = N'ABERTA' AND Tipo = N'NUMERO') AS numero,
      (SELECT COUNT(*) FROM FichasPendencias WHERE Situacao = N'ABERTA' AND Tipo = N'ARROLAMENTO') AS arrolamento,
      (SELECT COUNT(*) FROM (
         SELECT a.MembroId FROM MembroReferencia a JOIN MembroReferencia b ON a.MembroId < b.MembroId AND a.DataNascimento = b.DataNascimento
           AND LTRIM(RTRIM(a.Nome)) COLLATE Latin1_General_CI_AI = LTRIM(RTRIM(b.Nome)) COLLATE Latin1_General_CI_AI
         WHERE ISNULL(a.Status, N'ATIVO') NOT IN (N'DESLIGADO', N'FALECIDO') AND ISNULL(b.Status, N'ATIVO') NOT IN (N'DESLIGADO', N'FALECIDO')
           AND NOT EXISTS (SELECT 1 FROM FichasPendencias n WHERE n.Tipo = N'REPETIDA' AND (n.Situacao = N'ABERTA' OR n.Resolucao = N'NAO_E_A_MESMA')
                           AND ((n.MembroId = a.MembroId AND n.OutroMembroId = b.MembroId) OR (n.MembroId = b.MembroId AND n.OutroMembroId = a.MembroId)))) x) AS possiveis`);
  const l = r.recordset[0];
  return { repetidas: Number(l.repetidas), numero: Number(l.numero), arrolamento: Number(l.arrolamento), possiveis: Number(l.possiveis) };
}
// A mensagem do alerta e se ele precisa da confirmação da Geral (há repetida, número a acertar ou possível repetida).
function textoDoAlerta(c) {
  const partes = [];
  if (c.repetidas) partes.push(`${c.repetidas} ${c.repetidas === 1 ? "ficha marcada como repetida" : "fichas marcadas como repetidas"}`);
  if (c.possiveis) partes.push(`${c.possiveis} ${c.possiveis === 1 ? "dupla de fichas com o mesmo nome e nascimento" : "duplas de fichas com o mesmo nome e nascimento"} sem conferir`);
  if (c.numero) partes.push(`${c.numero} ${c.numero === 1 ? "ficha com o número a acertar" : "fichas com o número a acertar"}`);
  const precisa = partes.length > 0;
  const arrol = c.arrolamento ? ` Além disso, ${c.arrolamento} ${c.arrolamento === 1 ? "pessoa ainda espera" : "pessoas ainda esperam"} o arrolamento e não ${c.arrolamento === 1 ? "vota" : "votam"}.` : "";
  return { precisaConfirmar: precisa, mensagem: precisa ? `Há cadastros a acertar antes da assembleia: ${partes.join(", ")}. A mesma pessoa pode estar com duas fichas (e votar duas vezes).${arrol} Confirme para continuar mesmo assim.` : arrol.trim() || null };
}

// ================================================================ as junções feitas (para conferir) e a purga dos arquivos vencidos
// A aba "Junções feitas" (r37-repetidas, 08/12/2026): as do escopo de quem vê, as mais novas primeiro. O escopo é filtrado NO BANCO, antes do corte (antes,
// o corte pegava as 50 mais novas do campo inteiro e só depois filtrava: a local podia ficar sem nenhuma). A ficha que ficou só vale se já existia no dia da
// junção (um número reaproveitado depois mostraria outra pessoa). Para cada uma, o estado de desfazer (shared/juntarFichas.js, estadoDaJuncao): até quando,
// se mexeram na ficha que ficou depois (quando, pela trilha da ficha, e, para a Geral, o quê) e se o número que saiu já foi dado a outra pessoa. `total` = quantas há.
async function listarJuncoes(pool, usuario, { limite = 50 } = {}) {
  await purgarVencidas(pool);
  const pedido = pool.request();
  const cond = await condicaoSqlEscopoPessoa(pool, usuario, pedido, "m.CongregacaoId", "e.Nome", "esj");
  if (cond === "") return { itens: [], total: 0 };
  pedido.input("lim", sql.Int, Math.max(1, Math.min(200, Number.isInteger(limite) ? limite : 50)));
  const r = await pedido.query(`
    SELECT TOP (@lim) j.JuncaoId, j.MatriculaFica, j.MatriculaSai, CONVERT(varchar(33), j.JuntadaEm, 126) AS JuntadaEm, j.JuntadaPor, u.Nome AS JuntadaPorNome, j.Escopo,
           ${diaBrasiliaSql("j.JuntadaEm")} AS JuntadaDia, ${diaBrasiliaSql("j.DesfeitaEm")} AS DesfeitaDia,
           j.Situacao, CONVERT(varchar(33), j.DesfeitaEm, 126) AS DesfeitaEm, j.MotivoDesfazer, j.Resumo, CASE WHEN j.FichaSai IS NULL THEN 0 ELSE 1 END AS TemArquivo,
           j.FichaFicaDepois, CASE WHEN EXISTS (SELECT 1 FROM OPENJSON(j.FichaFicaAntes) a WHERE a.[key] = N'Cpf') THEN 1 ELSE 0 END AS AntesTemCpf,
           JSON_VALUE(j.FichaFicaAntes, '$.Cpf') AS AntesCpf, JSON_VALUE(j.FichaFicaAntes, '$.Email') AS AntesEmail, JSON_VALUE(j.FichaFicaAntes, '$.Telefone') AS AntesTelefone,
           JSON_VALUE(j.FichaSai, '$.Cpf') AS SaiCpf, JSON_VALUE(j.FichaSai, '$.Email') AS SaiEmail, JSON_VALUE(j.FichaSai, '$.Telefone') AS SaiTelefone,
           CASE WHEN EXISTS (SELECT 1 FROM MembroReferencia o WHERE o.MembroId = j.MatriculaSai) THEN 1 ELSE 0 END AS SaiOcupado,
           m.Nome AS NomeFica, c.Nome AS CongregacaoNome, e.Nome AS ExtensaoNome, ${COLS_FICHA_SQL}, COUNT(*) OVER () AS Total
    FROM JuncoesFichas j JOIN MembroReferencia m ON m.MembroId = j.MatriculaFica AND m.CriadoEm <= j.JuntadaEm
    LEFT JOIN MembroReferencia u ON u.MembroId = j.JuntadaPor AND u.CriadoEm <= j.JuntadaEm
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
    ${cond ? `WHERE ${cond}` : ""}
    ORDER BY j.JuncaoId DESC`);
  const geral = ehGeral(usuario);
  const hoje = new Date();
  const linhas = r.recordset.filter((l) => noEscopoDaPessoa(usuario, l.CongregacaoNome, l.ExtensaoNome)).map((l) => {
    let depois = null;
    try { depois = l.FichaFicaDepois ? JSON.parse(l.FichaFicaDepois) : null; } catch (_) { depois = null; }
    const sep = { depois, ...(l.Situacao === "FEITA" && depois ? separarMexidas(l, depois, { Cpf: l.SaiCpf, Email: l.SaiEmail, Telefone: l.SaiTelefone }) : { ficam: [], voltam: [] }) };
    const mexeu = sep.ficam.length + sep.voltam.length > 0;
    return { l, sep, ...R.estadoDaJuncao({ situacao: l.Situacao, juntadaEm: l.JuntadaEm, temArquivo: !!l.TemArquivo, mexeu, numeroOcupado: l.Situacao === "FEITA" && !!l.SaiOcupado, hoje, dias: DIAS_DESFAZER }) };
  });
  // quando mexeram: a última linha da trilha da ficha depois da junção (o índice filtrado da trilha da ficha, migração 178)
  const mexidas = linhas.filter((x) => x.estado === "MEXEU").map((x) => ({ id: x.l.MatriculaFica, desde: x.l.JuntadaEm }));
  const quando = new Map();
  if (mexidas.length) {
    const t = await pool.request().input("k", sql.NVarChar(sql.MAX), JSON.stringify(mexidas)).query(`
      SELECT a.RegistroId, ${diaBrasiliaSql("MAX(a.DataHora)")} AS Em
      FROM AuditLog a JOIN OPENJSON(@k) WITH (id INT '$.id', desde DATETIME2 '$.desde') k ON a.RegistroId = k.id AND a.DataHora > DATEADD(second, 5, k.desde)
      WHERE a.Tabela = N'MembroReferencia' GROUP BY a.RegistroId`);
    for (const x of t.recordset) quando.set(Number(x.RegistroId), x.Em);
  }
  const itens = linhas.map(({ l, sep, estado, prazoAte, faltamDias }) => {
    let resumo = {};
    try { resumo = JSON.parse(l.Resumo || "{}") || {}; } catch (_) { resumo = {}; }
    // fora da Geral, só a conta do que tem nome (#141; shared/juntarFichas.js, soComNome)
    const foram = (geral ? (x) => x : R.soComNome)((resumo.movidas || []).map((x) => ({ t: x.t, n: Number(x.n || 0) })));
    const movidas = foram.reduce((s, x) => s + x.n, 0);
    const perdidas = ficaSemAoDesfazer(sep.voltam, (col) => col !== "Cpf" || !!l.AntesTemCpf, sep.depois);
    const { semComoAntes } = R.comoFicaAoDesfazer(sep.voltam, { Cpf: l.AntesCpf, Email: l.AntesEmail, Telefone: l.AntesTelefone }, perdidas);
    // juntadaDia e desfeitaDia: o dia no calendário de Brasília (as colunas são UTC), para a tela escrever "juntadas em 12/01", "desfeita em 27/01"
    return { juncaoId: l.JuncaoId, fica: l.MatriculaFica, sai: l.MatriculaSai, nome: l.NomeFica, congregacao: l.CongregacaoNome || null, juntadaEm: l.JuntadaEm,
      juntadaDia: l.JuntadaDia || null, desfeitaDia: l.DesfeitaDia || null,
      juntadaPor: l.JuntadaPorNome || null, escopo: l.Escopo, situacao: l.Situacao, desfeitaEm: l.DesfeitaEm || null, registrosMovidos: movidas,
      motivoDesfazer: l.Situacao === "DESFEITA" ? l.MotivoDesfazer || null : null, estado, prazoAte, faltamDias,
      mexeuEm: estado === "MEXEU" ? quando.get(Number(l.MatriculaFica)) || null : null,
      previa: R.previaParaTela(foram),
      // só para a Geral: o que mudou depois na ficha que ficou e fica como está, e o que volta para a ficha que sai (ela desfaz assim mesmo e confere; a
      // decisão do responsável de 17/12/2026)
      editadosDepois: geral && estado === "MEXEU" ? R.rotulosDasColunas(sep.ficam) : [],
      voltamParaASai: geral && estado === "MEXEU" ? R.rotulosDasColunas(sep.voltam) : [],
      ficaSemAoDesfazer: geral && estado === "MEXEU" ? R.rotulosDasColunas(perdidas) : [],
      semComoAntes: geral && estado === "MEXEU" ? R.rotulosDasColunas(semComoAntes) : [],
      podeDesfazer: geral && (estado === "PODE" || estado === "MEXEU") };
  });
  return { itens, total: Math.max(r.recordset.length ? Number(r.recordset[0].Total) : 0, itens.length) };
}
// Passados 30 dias, a ficha que saiu, os retratos da que ficou, as chaves movidas e as linhas arquivadas saem do registro (fica só o resumo, sem dado pessoal).
// Roda na rotina diária (NotificacoesAgendador: a falha entra na lista das falhas e a próxima rodada repete), ao juntar e ao listar.
async function aplicarRetencao(pool) {
  // a base de antes da migração 179 (as bases antigas dos roteiros e2e): não há junção para limpar
  const tabela = (await pool.request().query("SELECT OBJECT_ID(N'dbo.JuncoesFichas', N'U') AS id")).recordset[0];
  if (!tabela || tabela.id == null) return { juncoesLimpas: 0, linhasArquivadasApagadas: 0, dias: DIAS_DESFAZER };
  const r = await pool.request().input("dias", sql.Int, DIAS_DESFAZER).query(`
    DECLARE @vencidas TABLE (JuncaoId INT PRIMARY KEY);
    DECLARE @arquivadas INT;
    INSERT INTO @vencidas (JuncaoId)
      SELECT j.JuncaoId FROM JuncoesFichas j
      WHERE j.JuntadaEm < DATEADD(day, -@dias, SYSUTCDATETIME())
        AND (j.FichaSai IS NOT NULL OR j.FichaFicaAntes IS NOT NULL OR j.FichaFicaDepois IS NOT NULL OR j.Movimentos IS NOT NULL
             OR EXISTS (SELECT 1 FROM JuncoesFichasArquivo a WHERE a.JuncaoId = j.JuncaoId));
    DELETE a FROM JuncoesFichasArquivo a JOIN @vencidas v ON v.JuncaoId = a.JuncaoId;
    SET @arquivadas = @@ROWCOUNT;
    UPDATE j SET FichaSai = NULL, FichaFicaAntes = NULL, FichaFicaDepois = NULL, Movimentos = NULL, ArquivoApagadoEm = ISNULL(j.ArquivoApagadoEm, SYSUTCDATETIME())
      FROM JuncoesFichas j JOIN @vencidas v ON v.JuncaoId = j.JuncaoId;
    SELECT (SELECT COUNT(*) FROM @vencidas) AS juncoes, @arquivadas AS arquivadas;`);
  const l = r.recordset[0] || {};
  return { juncoesLimpas: Number(l.juncoes || 0), linhasArquivadasApagadas: Number(l.arquivadas || 0), dias: DIAS_DESFAZER };
}
// Ao juntar e ao listar, a mesma limpeza sem derrubar o pedido (a rotina diária repete).
async function purgarVencidas(pool) {
  try { return await aplicarRetencao(pool); } catch (e) { console.error("[juntarFichas] purga dos arquivos vencidos falhou:", e.message); return null; }
}
// A exclusão LGPD de uma pessoa apaga também o que as junções guardaram dela (a ficha que saiu, os retratos, as chaves movidas e as linhas arquivadas). Dentro
// da transação. Alcança:
//  - as junções em que ela ficou (só as de depois do cadastro dela: o número de quem saiu numa junção pode ter sido dado a outra pessoa);
//  - a cadeia: a ficha que entrou nela pode ter recebido outra antes (a Q entrou na P, depois a P entrou na R: a exclusão da R limpa as duas junções);
//  - a junção desfeita em que ela era a ficha que saía (o registro de antes de 04/12/2026 ainda guardava o retrato de depois, com o que veio dela).
async function apagarArquivosDaPessoa(rq, membroId) {
  await rq().input("m", sql.Int, membroId).query(`
    DECLARE @juncoes TABLE (JuncaoId INT PRIMARY KEY);
    DECLARE @desde DATETIME2 = ISNULL((SELECT CONVERT(DATETIME2, CriadoEm) FROM MembroReferencia WHERE MembroId = @m), CONVERT(DATETIME2, '19000101'));
    WITH cadeia AS (
      SELECT j.JuncaoId, j.MatriculaSai, j.Situacao FROM JuncoesFichas j
      WHERE (j.MatriculaFica = @m AND j.JuntadaEm >= @desde) OR (j.MatriculaSai = @m AND j.Situacao = N'DESFEITA')
      UNION ALL
      SELECT j.JuncaoId, j.MatriculaSai, j.Situacao FROM JuncoesFichas j
      JOIN cadeia c ON c.Situacao = N'FEITA' AND c.MatriculaSai <> @m AND j.MatriculaFica = c.MatriculaSai AND j.JuncaoId < c.JuncaoId
    )
    INSERT INTO @juncoes (JuncaoId) SELECT DISTINCT JuncaoId FROM cadeia OPTION (MAXRECURSION 200);
    DELETE a FROM JuncoesFichasArquivo a JOIN @juncoes x ON x.JuncaoId = a.JuncaoId;
    UPDATE j SET FichaSai = NULL, FichaFicaAntes = NULL, FichaFicaDepois = NULL, Movimentos = NULL, ArquivoApagadoEm = ISNULL(j.ArquivoApagadoEm, SYSUTCDATETIME())
      FROM JuncoesFichas j JOIN @juncoes x ON x.JuncaoId = j.JuncaoId;`);
}

module.exports = { lerMapa, avaliar, comparar, juntar, desfazer, listarCandidatos, descreverEscopo, decidirDupla, pendenciasDaFicha, bloqueiaImpressaoFisica, resolverNumero,
  contarPendenciasGerais, textoDoAlerta, listarJuncoes, listarNumeros, aplicarRetencao, purgarVencidas, apagarArquivosDaPessoa, versaoDaDupla, paraGuardar, DIAS_DESFAZER };
