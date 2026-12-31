// e2e-341-excluir-ficha.js — EXCLUIR A FICHA QUE NÃO DEVIA TER ENTRADO (#341) e A MENOR MATRÍCULA VAGA (#342), migração 514 (30/12/2026), contra o SQL
// Server de verdade: quem pode (só a Geral com "pessoas" de verdade, com a senha, até a data), uma e várias, o que segura a ficha (o dinheiro, o cargo, o
// termo, a saída do rol, o que a pessoa fez e qualquer outro registro, varrendo TODAS as colunas do banco que apontam para a pessoa), o que sai junto, a trilha
// (que não se apaga: na Auditoria, a linha de antes vem como ficha excluída, sem o nome), a matrícula reaproveitada sem herdar nada (a senha, a sessão, a
// chave, o bloqueio, o QR, a trilha, o link do e-mail, o bilhete da senha), o número que o cadastro e a fila dão (a menor vaga, com as travas da importação) e as corridas com vários processos (quatro cadastros ao mesmo tempo, dois
// pedidos iguais, a exclusão com o dízimo e com o cargo no mesmo instante).
// Roda sobre a base cenario-509 (`bash rodar.sh preparar-509` e depois `BASE=cenario-509 bash rodar.sh roteiro e2e-341-excluir-ficha.js`). E2E_RCSI=1 liga
// o READ_COMMITTED_SNAPSHOT (como no Azure SQL).
process.env.AUTH_SECRET = "segredo-do-excluir-ficha-" + "x".repeat(24);
const { spawn } = require("child_process");
const L = require("./lib");
const { ok, fim, q, um, escalar, obterPool, path, API, sql, auth, LIXO } = L;
const X = require(path.join(API, "shared/excluirFicha"));
const senhas = require(path.join(API, "shared/senhaPessoa"));
const matriculaNova = require(path.join(API, "shared/matriculaNova"));

// a data da máquina de quem roda não importa: o prazo é posto dentro da validade (e fora dela, na prova da data)
const datas = require(path.join(API, "shared/dataBrasilia"));
let hojeFalso = "2027-01-10";
const hojeDeVerdade = datas.hojeBrasilia;
datas.hojeBrasilia = (...a) => (a.length ? hojeDeVerdade(...a) : hojeFalso);

const GERAL = 934100, SENHA = "Farol-de-teste-341";
const CONG = "Vila Nova E2E341";
const fator = () => ({ via: "SENHA", em: Date.now() });
const tok = {
  geral: () => L.sessao(GERAL, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas", "auditoria"] }),
  geralSoVe: () => L.sessao(GERAL, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas_ver"] }),
  geralSemPessoas: () => L.sessao(GERAL, { via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] }),
  area: () => L.sessao(GERAL, { via: "SENHA", fator: fator(), nivel: "AREA", escopoCongregacoes: [CONG], permissoes: ["pessoas"] }),
  local: () => L.sessao(GERAL, { via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: [CONG], permissoes: ["pessoas"] }),
  membro: () => L.sessao(GERAL, { via: "PIN" }),
  nada: () => undefined
};
const ROTA = "ExcluirFichas/index.js";
const { chamarRota } = require("./lib-afm");
// (o freio de 20 pedidos por minuto é da rota: o roteiro espera a vez, como a pessoa esperaria)
async function excluir(quem, matriculas, extra = {}) {
  const r = await chamarRota(ROTA, { metodo: "POST", token: tok[quem](), corpo: { matriculas, motivo: "SAIU_ANTES", senha: SENHA, ...extra } });
  if (r.status !== 429 || r.body.motivo) return r;   // com motivo, é o bloqueio da senha
  await new Promise((ok) => setTimeout(ok, 61000));
  return excluir(quem, matriculas, extra);
}
const ver = (quem, query) => chamarRota(ROTA, { token: tok[quem](), query: query || {} });
const cadastrar = (nome, cong) => chamarRota("GestaoPessoas/index.js", { metodo: "POST", token: tok.local(), corpo: { gerarMatricula: true, nome, congregacaoId: cong, status: "ATIVO",
  situacaoMembro: "CONGREGADO", dataNascimento: "2000-05-05" } });

async function filho() {
  const spec = JSON.parse(process.argv[3]);
  await obterPool();
  const espera = spec.t0 - Date.now();
  if (espera > 0) await new Promise((r) => setTimeout(r, espera));
  let res;
  try {
    if (spec.tipo === "cadastrar") { const r = await cadastrar(spec.nome, spec.cong); res = { status: r.status, matricula: r.body && r.body.membro && r.body.membro.membroId, mensagem: r.body && r.body.mensagem }; }
    else if (spec.tipo === "excluir") { const r = await excluir("geral", spec.ids); res = { status: r.status, excluidas: r.body.excluidas, mensagem: r.body.mensagem }; }
    else { await q(spec.sql, spec.params); res = { status: 200 }; }
  } catch (e) { res = { status: 500, mensagem: String(e.message).slice(0, 160) }; }
  process.stdout.write("@@RESULTADO@@" + JSON.stringify(res) + "\n");
  L.shimEncerrar();
}
const disparar = (specs) => {
  const t0 = Date.now() + 7000 + specs.length * 800;
  return Promise.all(specs.map((s) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), __filename, "filho", JSON.stringify({ t0, ...s })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: 0, mensagem: "sem resultado" }); });
  })));
};

async function principal() {
  const pool = await obterPool();
  if (process.env.E2E_RCSI === "1") {
    await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");
    ok((await escalar("SELECT CAST(is_read_committed_snapshot_on AS INT) FROM sys.databases WHERE name = DB_NAME()")) === 1, "READ_COMMITTED_SNAPSHOT ligado (como o Azure SQL)");
  }
  await L.aplicarMigracao(514);
  ok(await escalar("SELECT COUNT(*) FROM sys.tables WHERE name IN ('FichasExcluidas', 'SessoesRevogadas')") === 2, "a 514 roda de novo sem erro (idempotente)");
  const cong = Number(await escalar(`INSERT INTO Congregacoes (Nome) VALUES (N'${CONG}'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`));
  const ficha = (id, nome, extra = {}) => q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro, DataNascimento, Email, CriadoEm)
    VALUES (@id, @nome, @c, @st, N'ARROLAMENTO', '1980-02-03', @e, @em)`, { id, nome, c: cong, st: extra.status || "ATIVO", e: extra.email || null, em: extra.em || new Date(Date.now() - 86400000) });
  const existe = async (id) => Number(await escalar("SELECT COUNT(*) FROM MembroReferencia WHERE MembroId = @id", { id })) === 1;
  await ficha(GERAL, "Secretário Geral E2E341");
  await senhas.gravarSenha(pool, GERAL, SENHA);
  const concluida = async (sim) => { if (sim) await L.importacaoConcluida(); else await q("UPDATE ImportacoesMembros SET Situacao = N'DESCARTADA', ConcluidaEm = NULL, DescartadaEm = SYSUTCDATETIME() WHERE Situacao = N'CONCLUIDA'"); };
  const proxima = () => matriculaNova.proximaMatricula(() => pool.request());
  const menorVaga = async (fora = []) => {
    const usadas = new Set([...(await q("SELECT MembroId FROM MembroReferencia")).map((l) => l.MembroId), ...fora]);
    let n = 1; while (usadas.has(n)) n++;
    return n;
  };

  console.log("== quem pode ==");
  const M1 = 934101;
  await ficha(M1, "Saiu Antes E2E341");
  for (const [quem, status] of [["nada", 401], ["membro", 403], ["local", 403], ["area", 403], ["geralSoVe", 403], ["geralSemPessoas", 403]]) {
    const r = await excluir(quem, [M1]), v = await ver(quem, { ids: String(M1) }), inexistente = await excluir(quem, [939999]);
    ok(r.status === status && v.status === status, `${quem}: ${status} para excluir e para ler`, [r.status, v.status]);
    ok(JSON.stringify(inexistente.body) === JSON.stringify(r.body), `${quem}: a mesma resposta para a ficha que existe e a que não existe`);
  }
  ok(await existe(M1), "e a ficha continua");
  ok((await excluir("geral", [M1], { senha: "errada-de-proposito" })).status === 422 && await existe(M1), "a senha errada: 422 e nada muda");
  ok((await excluir("geral", [M1], { senha: undefined })).status === 422, "sem a senha: 422");
  ok((await excluir("geral", [M1], { motivo: "OUTRO" })).status === 400, "motivo fora da lista: 400");
  ok((await excluir("geral", [939999])).status === 404, "a Geral com uma matrícula que não existe: 404");
  ok((await excluir("geral", [GERAL])).status === 409 && await existe(GERAL), "ninguém exclui a própria ficha");
  ok((await excluir("geral", Array.from({ length: X.MAXIMO + 1 }, (_, i) => 940000 + i))).status === 400, `mais de ${X.MAXIMO} de uma vez: 400`);
  await q("DELETE FROM AcessoTentativas WHERE MembroId = @g", { g: GERAL });
  const quebras = [];
  // (o freio de 20 por minuto é por pessoa e por processo: o lixo entra direto na camada, com a senha certa)
  const camada = require(path.join(API, "shared/excluirFichaDb"));
  for (const lixo of LIXO) for (const campo of ["matriculas", "motivo", "senha"]) {
    const r = await camada.excluir(pool, { membroId: GERAL }, { matriculas: [M1], motivo: "SAIU_ANTES", senha: SENHA, [campo]: lixo }, "2027-01-10").catch((e) => ({ erro: { status: 500, body: { mensagem: e.message } } }));
    if (!r.erro || r.erro.status >= 500) quebras.push([campo, lixo, r.erro ? r.erro.body.mensagem : "passou"]);
    if (campo === "senha") await q("DELETE FROM AcessoTentativas WHERE MembroId = @g", { g: GERAL });
  }
  ok(!quebras.length && await existe(M1), `${LIXO.length * 3} pedidos com lixo: nenhum passa e nenhum quebra`, quebras.slice(0, 4));

  console.log("== a data ==");
  hojeFalso = "2027-01-31";
  ok((await ver("geral")).body.pode === true, "em 31/01/2027 ainda vale");
  hojeFalso = "2027-02-01";
  const depois = await ver("geral", { ids: String(M1) }), tarde = await excluir("geral", [M1]);
  ok(depois.body.pode === false && !depois.body.fichas && tarde.status === 409 && /31\/01\/2027/.test(tarde.body.mensagem) && await existe(M1), "em 01/02/2027 a função some e a rota recusa", tarde.body);
  hojeFalso = "2027-01-10";

  console.log("== o que segura a ficha ==");
  const seg = async (id, preparar, texto, rotulo) => {
    await ficha(id, `Segura ${id} E2E341`, preparar && preparar.status ? { status: preparar.status } : {});
    if (preparar && preparar.sql) await q(preparar.sql, { id, g: GERAL, c: cong });
    const v = await ver("geral", { ids: String(id) }), r = await excluir("geral", [id]);
    const dito = r.body.ficam && r.body.ficam[0] && r.body.ficam[0].impede.join("; ");
    ok(r.status === 409 && texto.test(dito || "") && v.body.fichas[0].impede.join("; ") === dito && await existe(id), rotulo, [r.status, dito]);
  };
  await seg(934111, { sql: `INSERT INTO FinDizimosDigitais (MembroId, CongregacaoId, Valor, PixEm) VALUES (@id, @c, 10, '2027-01-03')`, tolera: true }, /^dízimo ou oferta lançado$/, "o dízimo digital segura").catch(async (e) => ok(false, "o dízimo digital segura", e.message));
  await seg(934112, { sql: `INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) SELECT TOP 1 @id, PapelId, 'CONGREGACAO', @c FROM Papeis WHERE Nome = 'Tesoureiro'` }, /^cargo ou acesso no sistema$/, "o cargo segura");
  await seg(934114, { status: "FALECIDO" }, /saída do rol registrada/, "quem já está fora do rol fica no registro");
  await seg(934115, { sql: `INSERT INTO AuditLog (Tabela, RegistroId, Acao, UsuarioId) VALUES (N'MembroReferencia', @g, N'Atualizou pessoa', @id)` }, /lançou ou registrou/, "quem já gravou algo no sistema fica");
  await seg(934116, { sql: `INSERT INTO TransferenciasCongregacao (MembroId, CongregacaoOrigemId, CongregacaoDestinoId, Regra, PedidoComo, PedidoPor) SELECT TOP 1 @id, @c, CongregacaoId, N'MESMA_AREA', N'ORIGEM', @g FROM Congregacoes WHERE CongregacaoId <> @c` }, /^transferências$/, "a transferência segura, pelo nome");
  // a varredura: TODA coluna de gente do banco, com uma linha de mentira apontando para a ficha, segura (ou sai junto, se está na lista). Sem as chaves e
  // sem os gatilhos (só nesta base): o que se prova é a conferência, coluna por coluna.
  // Uma ficha para cada coluna, todas conferidas de uma vez (a consulta é grande: uma vez por coluna, o banco a montava 300 vezes, em 15 minutos). A linha
  // que esbarra na de outra coluna da mesma tabela (um índice único) fica para a rodada seguinte.
  const V = 936000;
  const colunas = (await q(`SELECT OBJECT_NAME(k.parent_object_id) AS t, c.name AS c FROM sys.foreign_key_columns k JOIN sys.columns c ON c.object_id = k.parent_object_id AND c.column_id = k.parent_column_id
    WHERE k.referenced_object_id = OBJECT_ID('dbo.MembroReferencia') ORDER BY 1, 2`)).filter(({ t, c }) => !X.saiJunto(t, c)).map((x, i) => ({ ...x, id: V + i }));
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro) SELECT value, CONCAT(N'Varredura E2E341 ', value), ${cong}, N'ATIVO', N'ARROLAMENTO'
    FROM OPENJSON(@ids) WITH (value INT '$')`, { ids: JSON.stringify(colunas.map((x) => x.id)) });
  // o conteúdo das outras colunas obrigatórias: qualquer valor do tipo dela
  const valor = ({ ty, tam }) => (/char|text/.test(ty) ? `N'${"x".repeat(Math.min(3, Math.max(1, /^n/.test(ty) ? tam / 2 : tam === -1 ? 3 : tam)))}'` : /date|time/.test(ty) ? "'2027-01-02'" : ty === "uniqueidentifier" ? "NEWID()" : /binary/.test(ty) ? "0x01" : "1");
  for (const x of colunas) {
    x.cols = await q(`SELECT c.name AS n, ty.name AS ty, c.max_length AS tam FROM sys.columns c JOIN sys.types ty ON ty.user_type_id = c.user_type_id
      WHERE c.object_id = OBJECT_ID(@t) AND c.is_nullable = 0 AND c.is_identity = 0 AND c.is_computed = 0 AND c.default_object_id = 0 AND ty.name <> 'timestamp' AND c.name <> @c`, { t: "dbo." + x.t, c: x.c });
  }
  const naoSegurou = []; let provadas = 0, semLinha = [], faltam = colunas, rodadas = 0;
  while (faltam.length) {
    rodadas++;
    // (cada rodada na sua transação, desfeita no fim: as chaves, os CHECK e os gatilhos voltam como estavam)
    const tr = new sql.Transaction(pool); await tr.begin();
    const rt = () => new sql.Request(tr), nesta = [];
    semLinha = [];
    // (a tabela de uma linha só, que a base já tem, prova com a linha dela)
    if (faltam.some((x) => x.t === "PscParametros")) await rt().query("DELETE FROM dbo.PscParametros");
    for (const t of new Set(faltam.map((x) => x.t))) await rt().query(`ALTER TABLE dbo.[${t}] NOCHECK CONSTRAINT ALL; IF EXISTS (SELECT 1 FROM sys.triggers WHERE parent_id = OBJECT_ID('dbo.${t}')) DISABLE TRIGGER ALL ON dbo.[${t}];`);
    for (const x of faltam) {
      // (a recusa de uma linha não desfaz as outras da rodada)
      const [e] = (await rt().query(`SET XACT_ABORT OFF; BEGIN TRY INSERT INTO dbo.[${x.t}] ([${x.c}]${x.cols.map((y) => `, [${y.n}]`).join("")}) VALUES (${x.id}${x.cols.map((y) => ", " + valor(y)).join("")});
        SELECT NULL AS erro END TRY BEGIN CATCH SELECT ERROR_MESSAGE() AS erro END CATCH`)).recordset;
      if (e.erro === null) nesta.push(x); else semLinha.push(`${x.t}.${x.c}: ${e.erro.slice(0, 90)}`);
    }
    const fichas = nesta.length ? await camada.conferir(rt, nesta.map((x) => x.id), GERAL) : [];
    await tr.rollback().catch(() => { });
    for (const x of nesta) { provadas++; const f = fichas.find((y) => y.membroId === x.id); if (!f || !f.impede.length) naoSegurou.push(`${x.t}.${x.c}`); }
    if (!nesta.length) break;
    faltam = faltam.filter((x) => !nesta.includes(x));
  }
  console.log(`   (${rodadas} rodadas)`);
  ok(naoSegurou.length === 0, `${provadas} colunas do banco que apontam para a pessoa, uma por uma: todas seguram a ficha`, naoSegurou);
  ok(semLinha.length === 0, "nenhuma coluna ficou sem prova", semLinha.slice(0, 8));

  console.log("== o que sai junto, e a trilha sem nome ==");
  await concluida(true);
  const parente = 934120, S = await menorVaga();   // a ficha a excluir ocupa a menor vaga: a próxima pessoa recebe o número dela
  await ficha(parente, "Parente E2E341");
  await ficha(S, "Sai Com Tudo E2E341", { email: "sai.com.tudo@exemplo.org" });
  await senhas.gravarSenha(pool, S, "Barco-de-teste-341");
  const tokenVelho = await auth.criarSessao(pool, sql, { membroId: S, nome: "Sai Com Tudo", permissoes: [], escopoCongregacoes: [], via: "PIN", tipo: "membro" }, "teste");
  await q(`INSERT INTO MembroPins (MembroId, PinHash) VALUES (@s, N'x'); INSERT INTO AcessoTentativas (MembroId, Canal, Falhas, BloqueadoAte, UltimaFalhaEm) VALUES (@s, N'SENHA', 5, DATEADD(hour, 1, SYSUTCDATETIME()), SYSUTCDATETIME());
    INSERT INTO CodigosAcessoMembro (MembroId, CodigoHash, ExpiraEm) VALUES (@s, N'x', DATEADD(hour, 1, SYSUTCDATETIME()));
    INSERT INTO ChavesAcesso (MembroId, CredencialId, ChavePublica) VALUES (@s, N'chave-341', N'x');
    INSERT INTO DesafiosWebAuthn (MembroId, Tipo, Desafio, ExpiraEm) VALUES (@s, N'REGISTRO', N'x', DATEADD(hour, 1, SYSUTCDATETIME()));
    INSERT INTO Notificacoes (RegraChave, DestinatarioMembroId, Titulo, Mensagem, Categoria) SELECT TOP 1 Chave, @s, N'Aviso', N'Do dono antigo', N'GERAL' FROM NotificacaoRegras;
    INSERT INTO NotificacaoPreferencias (MembroId, Categoria, EmailAtivo) VALUES (@s, N'GERAL', 0);
    INSERT INTO PushInscricoesMembro (MembroId, Endpoint, P256dh, Auth) VALUES (@s, N'https://exemplo.org/341', N'x', N'x');
    INSERT INTO FichasPendencias (MembroId, Tipo, Origem) VALUES (@s, N'ARROLAMENTO', N'IMPORTACAO');
    INSERT INTO FichasPendencias (MembroId, Tipo, OutroMembroId, Origem) VALUES (@p, N'REPETIDA', @s, N'MARCADA');
    INSERT INTO VinculosFamiliares (MembroId, MembroParenteId, TipoVinculoId) SELECT TOP 1 @p, @s, TipoVinculoId FROM TiposVinculoFamiliar;
    INSERT INTO CarteirinhasQr (Codigo, MembroId) VALUES (N'QR341DONOANTIGO', @s);
    INSERT INTO CpfLeituras (MembroId, LidoPor, Onde) VALUES (@s, @g, N'FICHA');
    INSERT INTO AuditLog (Tabela, RegistroId, Acao, UsuarioId, DadosDepois) VALUES (N'MembroReferencia', @s, N'Mudou celular (campo a campo)', @g, N'{"telefone":"2"}');
    INSERT INTO AuditLog (Tabela, RegistroId, Acao, UsuarioId, DadosDepois) VALUES (N'MembroReferencia', @s, N'Atualizou pessoa', @g, N'{"nome":"Sai Com Tudo E2E341","nomeMae":"Mãe De Quem Saiu"}');
    INSERT INTO AuditLog (Tabela, RegistroId, Acao, UsuarioId) VALUES (N'SenhasPessoa', @s, N'SENHA_CRIADA', @s)`, { s: S, p: parente, g: GERAL });
  const tela = (await ver("geral", { ids: `${S},${parente},939999` })).body;
  ok(tela.fichas.length === 2 && tela.fichas.find((f) => f.membroId === S).naTrilha === true && tela.fichas.find((f) => f.membroId === parente).naTrilha === false,
    "a tela sabe em qual ficha alguém já tinha mexido (a mudança antiga continua na trilha)", tela);
  ok(JSON.stringify(tela.naoAchadas) === "[939999]", "e diz a matrícula que não existe", tela.naoAchadas);
  const doDono = () => q("SELECT AuditId, Tabela, RegistroId, Acao, UsuarioId, DataHora, DadosAntes, DadosDepois, HashRegistro FROM AuditLog WHERE RegistroId = @s AND Tabela IN (N'MembroReferencia', N'SenhasPessoa') ORDER BY AuditId", { s: S });
  const cadeia = async () => { const r = await chamarRota("GestaoAuditoria/index.js", { token: tok.geral(), binding: { recurso: "cadeia" } }); return JSON.stringify([r.body.integra, r.body.quebrados]); };
  const trilhaAntes = JSON.stringify(await doDono()), cadeiaAntes = await cadeia();
  const antes = await excluir("geral", [S, 934112, 939999]);
  ok(antes.status === 200 && antes.body.excluidas.join() === String(S) && antes.body.ficam.length === 1 && antes.body.ficam[0].membroId === 934112 && await existe(934112), "em lote: sai a que pode, fica a que não pode (com o porquê)", antes.body);
  ok(JSON.stringify(antes.body.naoAchadas) === "[939999]", "a matrícula que não existe, no meio do lote, é dita", antes.body);
  ok(!(await existe(S)) && await existe(parente), "a ficha saiu; a do parente continua");
  ok(JSON.stringify(await doDono()) === trilhaAntes && await cadeia() === cadeiaAntes, "a trilha não muda uma vírgula, e a verificação da cadeia dá o mesmo de antes", cadeiaAntes);
  const sobrou = [];
  for (const [t, donos] of X.SAI_JUNTO) for (const d of donos) if (Number(await escalar(`SELECT COUNT(*) FROM ${t} WHERE ${d} = @s`, { s: S }))) sobrou.push(`${t}.${d}`);
  ok(!sobrou.length, "senha, PIN, bloqueio, códigos, chave, sessões, avisos, pendências, família e carteirinha saíram", sobrou);
  const tri = await q("SELECT * FROM AuditLog WHERE Tabela = N'FichasExcluidas' AND RegistroId = @s", { s: S });
  ok(tri.length === 1 && tri[0].UsuarioId === GERAL && /SAIU_ANTES/.test(tri[0].DadosDepois) && !/Sai Com Tudo|exemplo\.org/.test(JSON.stringify(tri)), "o registro da exclusão na trilha: o número, quem, quando e o motivo, sem nome", tri);
  const reg = await q("SELECT * FROM FichasExcluidas WHERE MembroId = @s", { s: S });
  ok(reg.length === 1 && reg[0].Motivo === "SAIU_ANTES" && reg[0].ExcluidaPor === GERAL && !!reg[0].ExcluidaEm, "o registro do número", reg);
  ok(auth.getSessao(tokenVelho) === null, "a sessão aberta caiu na hora");
  auth._reiniciarRevogacoes(); await auth.sincronizarRevogacoes({ obterPool: async () => pool });
  ok(auth.getSessao(tokenVelho) === null && auth.tokenRevogado(tokenVelho), "e cai também nos outros servidores (a lista relida do banco)");

  console.log("== a matrícula reaproveitada não herda nada ==");
  const entrada = require(path.join(API, "shared/entradaPessoa"));
  const cm = require(path.join(API, "shared/comunicacao"));
  const bilheteVelho = entrada.bilheteDeCriarSenha(S, null, "ESQUECI");
  const segredo = "segredo-da-saida-341";
  const linkVelho = cm.assinarSaida(segredo, { membroId: S, categoria: "EVENTOS", envioId: 1 });
  await new Promise((r) => setTimeout(r, 1200));
  ok(await proxima() === S, "a próxima matrícula é a que ficou vaga", [await proxima(), S]);
  const novo = await cadastrar("Pessoa Nova E2E341", cong);
  ok(novo.body && novo.body.sucesso && novo.body.membro.membroId === S, "o cadastro novo recebeu a menor vaga", novo.body && novo.body.mensagem);
  ok(Number(await escalar("SELECT COUNT(*) FROM MatriculasLivres WHERE MembroId = @s", { s: S })) === 0, "e ela saiu da lista de livres");
  ok(auth.getSessao(tokenVelho) === null, "a sessão do dono antigo não abre a ficha nova");
  ok((await senhas.conferir(pool, S, "Barco-de-teste-341")).ok === false, "a senha antiga não abre a ficha nova");
  ok(Number(await escalar("SELECT COUNT(*) FROM AcessoTentativas WHERE MembroId = @s AND BloqueadoAte IS NOT NULL", { s: S })) === 0, "o bloqueio por tentativas não passou para a pessoa nova");
  const criar = await chamarRota("AuthCriarSenha/index.js", { metodo: "POST", corpo: { bilhete: bilheteVelho, senha: "Roubada-de-teste-341" } });
  ok(criar.status === 401 && !(await senhas.lerSenha(pool, S)), "o bilhete de criar a senha, do dono antigo, não cria a senha da pessoa nova", criar.body);
  const criarNovo = await chamarRota("AuthCriarSenha/index.js", { metodo: "POST", corpo: { bilhete: (await new Promise((r) => setTimeout(r, 1200)), entrada.bilheteDeCriarSenha(S, null, "ESQUECI")), senha: "Jangada-azul-341" } });
  ok(criarNovo.status === 200, "e o bilhete da pessoa nova cria a dela", criarNovo.body && criarNovo.body.mensagem);
  const comDb = require(path.join(API, "shared/comunicacaoDb"));
  ok((await comDb.consultarSaida(pool, { token: linkVelho, segredo })).valido === false && (await comDb.confirmarSaida(pool, { token: linkVelho, segredo })).invalido === true, "o link do e-mail do dono antigo não mexe na pessoa nova");
  ok((await comDb.consultarSaida(pool, { token: cm.assinarSaida(segredo, { membroId: S, categoria: "EVENTOS", envioId: 1 }), segredo })).valido === true, "e o link da pessoa nova vale");
  const alt = await chamarRota("EdicaoFicha/index.js", { token: tok.geral(), binding: { membroId: String(S), acao: "alteracoes" } });
  ok(alt.body && alt.body.itens.length === 1 && /Cadastrou/.test(alt.body.itens[0].acao) && alt.body.total === 1, "as alterações da ficha nova: só as dela", alt.body && alt.body.itens.map((i) => i.acao));
  const aud = await chamarRota("ListarAuditoria/index.js", { token: tok.geral(), query: { usuarioId: String(S) } });
  const criada = (aud.body || []).filter((x) => x.acao === "SENHA_CRIADA");
  ok(criada.length === 2 && criada[0].usuarioNome === "Pessoa Nova E2E341" && criada[1].usuarioNome === null, "a auditoria geral não põe o nome novo no que o dono antigo fez", criada.map((x) => x.usuarioNome));
  ok(criada[0].fichaExcluida === false && criada[1].fichaExcluida === true, "e marca como ficha excluída só a senha que o dono antigo criou", criada.map((x) => x.fichaExcluida));
  const daMatricula = ((await chamarRota("ListarAuditoria/index.js", { token: tok.geral(), query: { tabela: "MembroReferencia" } })).body || []).filter((x) => x.registroId === S);
  const velhas = daMatricula.filter((x) => x.fichaExcluida), novas = daMatricula.filter((x) => !x.fichaExcluida);
  ok(velhas.length === 2 && velhas.every((x) => x.dadosAntes === null && x.dadosDepois === null && x.usuarioNome === "Secretário Geral E2E341") && !/Sai Com Tudo|Quem Saiu/.test(JSON.stringify(daMatricula)),
    "na Auditoria, as mudanças do dono antigo vêm como ficha excluída, sem o nome e sem os dados", daMatricula);
  ok(novas.length === 1 && /Cadastrou/.test(novas[0].acao) && /Pessoa Nova E2E341/.test(novas[0].dadosDepois), "e a linha da pessoa nova continua inteira", novas);
  const qr = await chamarRota("ConferirCarteirinha/index.js", { query: { c: "QR341DONOANTIGO" }, binding: { codigo: "QR341DONOANTIGO" } });
  ok(!JSON.stringify(qr.body || {}).includes("Pessoa Nova"), "a carteirinha antiga não mostra a pessoa nova", qr.body);
  const herdou = [];
  for (const [t, donos] of X.SAI_JUNTO) for (const d of donos) {
    // (o aviso que a própria pessoa nova acabou de receber não é herança: conta só o do dono antigo)
    const n = Number(await escalar(`SELECT COUNT(*) FROM ${t} WHERE ${d} = @s${t === "Notificacoes" ? " AND Mensagem = N'Do dono antigo'" : ""}`, { s: S }));
    if (n && !["SenhasPessoa", "SessoesAtivas"].includes(t)) herdou.push(`${t}: ${n}`);   // a senha e a sessão que a pessoa nova acabou de criar
  }
  ok(!herdou.length, "nenhuma linha do dono antigo na ficha nova", herdou);
  const avisos = await q("SELECT Titulo, CriadaEm FROM Notificacoes WHERE DestinatarioMembroId = @s", { s: S });
  const nasceu = (await um("SELECT CriadoEm FROM MembroReferencia WHERE MembroId = @s", { s: S })).CriadoEm;
  ok(avisos.every((a) => a.CriadaEm >= nasceu), "e os avisos dela são de depois do cadastro", avisos);
  ok((await excluir("geral", [S])).status === 200 && await proxima() === S, "a ficha nova também pode ser excluída, e o número volta a ficar vago");

  console.log("== quem é a mais antiga ao juntar, agora que a pessoa nova recebe um número baixo ==");
  const r2 = await cadastrar("Dupla Antiga E2E341", cong);
  await q("UPDATE MembroReferencia SET Nome = N'Dupla Antiga Um E2E341' WHERE MembroId = @m", { m: r2.body.membro.membroId });
  await ficha(934130, "Dupla Antiga Um E2E341", { em: new Date("2026-12-30T12:00:00Z") });
  await q("UPDATE MembroReferencia SET DataNascimento = '2000-05-05' WHERE MembroId = 934130; UPDATE ImportacoesMembros SET ConcluidaEm = DATEADD(second, -30, SYSUTCDATETIME()) WHERE Situacao = N'CONCLUIDA'");
  const comp = await chamarRota("FichasRepetidas/index.js", { token: tok.geral(), binding: { acao: "comparar" }, query: { a: r2.body.membro.membroId, b: 934130 } });
  ok(comp.body && comp.body.fica && comp.body.fica.matricula === 934130, "fica a que veio da planilha, não a de número menor cadastrada depois", comp.body && (comp.body.fica || comp.body.mensagem));

  console.log("== a menor vaga e as travas da importação ==");
  const m1 = await menorVaga();
  ok(await proxima() === m1, "depois da importação concluída: a menor vaga", [await proxima(), m1]);
  await concluida(false);
  await q("DELETE FROM MatriculasLivres");
  const maior = Number(await escalar("SELECT MAX(MembroId) FROM MembroReferencia"));
  ok(await proxima() === maior + 1, "sem importação concluída: a maior mais 1, como antes", [await proxima(), maior]);
  ok(!(await cadastrar("Antes da Importação E2E341", cong)).body.sucesso, "e o cadastro novo continua fechado");
  await concluida(true);
  const imp = Number(await escalar(`INSERT INTO ImportacoesMembros (Situacao, NomeArquivo, HashArquivo, CriadaPor, Resumo) VALUES (N'PREVIA', N'e2e341.csv', REPLICATE('1', 64), ${GERAL}, N'{}'); SELECT CAST(SCOPE_IDENTITY() AS INT) AS id`));
  await q("INSERT INTO ImportacoesMembrosLinhas (ImportacaoId, Linha, Acao, Matricula) VALUES (@i, 2, N'NOVA', @a), (@i, 3, N'NOVA', @b)", { i: imp, a: m1, b: maior + 1 });
  const m2 = await menorVaga([m1]);
  ok(await proxima() === m2, "um número que está numa planilha em prévia nunca é dado", [await proxima(), m2]);
  await q("UPDATE ImportacoesMembros SET Situacao = N'IMPORTANDO', ConfirmadaEm = SYSUTCDATETIME(), ConfirmadaPor = @g WHERE ImportacaoId = @i", { i: imp, g: GERAL });
  ok(await proxima() === maior + 2, "com uma importação andando: a do fim, pulando a que ainda vai entrar", [await proxima(), maior]);
  ok((await excluir("geral", [M1])).status === 409 && await existe(M1), "e nenhuma ficha sai no meio de uma importação");
  await q("DELETE FROM ImportacoesMembrosLinhas WHERE ImportacaoId = @i; DELETE FROM ImportacoesMembros WHERE ImportacaoId = @i", { i: imp });
  const saiu = await menorVaga();
  await ficha(saiu, "Saiu Pelo Rol E2E341", { status: "DESLIGADO" });
  ok(await proxima() !== saiu && (await excluir("geral", [saiu])).status === 409, "a matrícula de quem saiu pelo rol não fica vaga");

  console.log("== as corridas ==");
  const vagas = await L.vagas(4);
  const quatro = await disparar([1, 2, 3, 4].map((i) => ({ tipo: "cadastrar", nome: `Corrida ${"ABCD"[i - 1]}${i} Vaga E2E341`, cong })));
  ok(quatro.every((r) => r.status === 200) && quatro.map((r) => r.matricula).sort((a, b) => a - b).join() === vagas.join(), "quatro cadastros ao mesmo tempo: quatro números diferentes, os quatro menores vagos", quatro);
  for (const id of [934140, 934141, 934142, 934143, 934144, 934145]) await ficha(id, `Corrida ${id} E2E341`);
  const dois = await disparar([{ tipo: "excluir", ids: [934140, 934141] }, { tipo: "excluir", ids: [934141, 934140] }]);
  ok(dois.map((r) => r.status).sort().join() === "200,404" && Number(await escalar("SELECT COUNT(*) FROM FichasExcluidas WHERE MembroId IN (934140, 934141)")) === 2, "dois pedidos iguais: um exclui, o outro diz que não existe", dois);
  const papel = Number(await escalar("SELECT TOP 1 PapelId FROM Papeis WHERE Nome = 'Tesoureiro'"));
  for (const id of [934142, 934143, 934144]) {
    const [a, b] = await disparar([{ tipo: "excluir", ids: [id] }, { tipo: "sql", sql: "INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (@id, @p, 'CONGREGACAO', @c)", params: { id, p: papel, c: cong } }]);
    const ha = await existe(id), cargos = Number(await escalar("SELECT COUNT(*) FROM Lideranca WHERE MembroId = @id", { id }));
    ok((ha && cargos === 1 && a.status === 409 && b.status === 200) || (!ha && cargos === 0 && a.status === 200 && b.status === 500), "a exclusão e o cargo no mesmo instante: um dos dois vale, nunca os dois", [a, b]);
  }
  // a exclusão no meio de quem está gravando (a transação aberta): espera, vê e recusa; nada fica pela metade
  const tr = new sql.Transaction(pool); await tr.begin();
  await new sql.Request(tr).query(`INSERT INTO Lideranca (MembroId, PapelId, EscopoTipo, EscopoId) VALUES (934145, ${papel}, 'CONGREGACAO', ${cong})`);
  const pendente = disparar([{ tipo: "excluir", ids: [934145] }]);
  await new Promise((r) => setTimeout(r, 11000)); await tr.commit();
  const [esperou] = await pendente;
  ok(esperou.status === 409 && await existe(934145), "o cargo sendo gravado naquele instante: a exclusão espera e recusa", esperou);

  console.log("== quem veio completo na planilha, com o endereço (#340, migração 513), e a importação que parou no meio ==");
  const imp340 = require(path.join(API, "shared/importacaoMembrosDb"));
  const quemImporta = { membroId: GERAL };
  await concluida(false);
  const nums = await L.vagas(4), RUA = "Travessa da Prova E2E341";
  const planilha = ["MATRÍCULA;NOME;IGREJA;NASCIMENTO;SITUAÇÃO;DATA DE ENTRADA;FORMA DE ENTRADA;RUA;NÚMERO;BAIRRO;CIDADE;UF;CEP",
    ...["Amós Completo", "Bento Completo", "Celso Faltou", "Davi Faltou"].map((n, i) =>
      `${nums[i]};${n} E2E341;${CONG};01/01/198${i};EM COMUNHÃO;10/05/2010;BATISMO;${RUA};12;Centro;Cidade Exemplo;PA;68515000`)].join("\r\n");
  const importar = async (extra, tamanho) => {
    const pv = await imp340.criarPrevia(pool, quemImporta, { nomeArquivo: "e2e341.csv", texto: planilha, ...extra });
    const naPrevia = await proxima();
    const cf = await imp340.confirmar(pool, quemImporta, pv.importacaoId);
    const noMeio = await proxima();
    const lote = cf.sucesso ? await imp340.importarLote(pool, quemImporta, pv.importacaoId, { tamanho }) : cf;
    return { id: pv.importacaoId, naPrevia, noMeio, lote, mensagem: pv.mensagem || lote.mensagem };
  };
  const primeira = await importar({}, 2);
  ok(primeira.lote.sucesso && primeira.lote.importadas === 2 && await existe(nums[0]) && !(await existe(nums[2])), "a importação parou no meio: dois entraram, dois faltam", primeira);
  await q("UPDATE ImportacoesMembros SET UltimoLoteEm = DATEADD(day, -60, SYSUTCDATETIME()) WHERE ImportacaoId = @i", { i: primeira.id });
  await imp340.aplicarRetencao(pool);
  ok(await escalar("SELECT Situacao FROM ImportacoesMembros WHERE ImportacaoId = @i", { i: primeira.id }) === "CONCLUIDA", "e a rotina a encerrou, com a lista de quem faltou");
  const comResto = await proxima();
  const resto = await importar({ resto: true }, 200);
  ok(![primeira.naPrevia, primeira.noMeio, comResto, resto.naPrevia, resto.noMeio].some((n) => nums.includes(n)), "da prévia ao fim da importação de quem faltou, nenhum número da planilha é dado a outra pessoa",
    { nums, dados: [primeira.naPrevia, primeira.noMeio, comResto, resto.naPrevia, resto.noMeio] });
  ok(resto.lote.concluida === true && await existe(nums[2]) && await existe(nums[3]), "quem faltou entrou com o número dele", resto);
  ok(await proxima() === await menorVaga(), "e daí em diante vale a menor vaga");
  const A = nums[0];
  const veio = await um("SELECT SituacaoMembro, Endereco, EnderecoLogradouro FROM MembroReferencia WHERE MembroId = @a", { a: A });
  ok(veio.SituacaoMembro === "EM_COMUNHAO" && veio.EnderecoLogradouro === RUA && Number(await escalar("SELECT COUNT(*) FROM FichasPendencias WHERE MembroId = @a AND Situacao = N'RESOLVIDA'", { a: A })) === 1,
    "a ficha entrou completa, com o endereço", veio);
  const linhaA = Number(await escalar("SELECT Linha FROM ImportacoesMembrosLinhas WHERE MatriculaFinal = @a AND ImportacaoId = @i", { a: A, i: primeira.id }));
  await q("UPDATE ImportacoesMembrosLinhas SET RepetidaLinha = @l, RepetidaMembro = @a WHERE MatriculaFinal = @b", { l: linhaA, a: A, b: nums[1] });   // a outra, dada como possível repetida desta
  // onde o texto aparece no banco inteiro: todas as colunas de texto de todas as tabelas
  const textos = await q("SELECT o.name AS t, c.name AS c FROM sys.tables o JOIN sys.columns c ON c.object_id = o.object_id JOIN sys.types y ON y.user_type_id = c.user_type_id WHERE y.name IN ('nvarchar', 'varchar') AND (c.max_length = -1 OR c.max_length >= 20)");
  const onde = async (texto) => (await q(textos.map(({ t, c }) => `SELECT N'${t}.${c}' AS o WHERE EXISTS (SELECT 1 FROM dbo.[${t}] WHERE [${c}] LIKE @x)`).join(" UNION ALL "), { x: `%${texto}%` })).map((l) => l.o).sort();
  const antesA = await onde("Amós Completo");
  ok(antesA.includes("MembroReferencia.Nome") && antesA.includes("ImportacoesMembrosLinhas.Nome"), `o nome dela está na ficha e na linha da importação (${textos.length} colunas olhadas)`, antesA);
  ok((await ver("geral", { ids: String(A) })).body.fichas[0].naTrilha === false, "a ficha que só veio da planilha não diz que alguém mexeu nela");
  const saiA = await excluir("geral", [A]);
  ok(saiA.status === 200 && !(await existe(A)), "a ficha completa da importação sai", saiA.body);
  ok((await onde("Amós Completo")).length === 0, "ninguém tinha mexido nela: o nome não fica em lugar nenhum do banco, nem na trilha, nem na lista da importação", await onde("Amós Completo"));
  const oBento = await um("SELECT RepetidaLinha, RepetidaMembro FROM ImportacoesMembrosLinhas WHERE MatriculaFinal = @b", { b: nums[1] });
  ok(oBento.RepetidaLinha === null && oBento.RepetidaMembro === null, "quem era a possível repetida dela deixa de ser", oBento);
  const rel = await imp340.estado(pool), listaImp = await imp340.listar(pool, primeira.id);
  ok(rel.sucesso && listaImp.sucesso && !JSON.stringify(listaImp).includes("Amós"), "o resultado e a lista da importação continuam abrindo, sem ela");
  hojeFalso = "2027-01-10";
  const herdeira = await cadastrar("Herdeira do Número E2E341", cong);
  const dela = await um("SELECT * FROM MembroReferencia WHERE MembroId = @a", { a: A });
  ok(herdeira.body.membro && herdeira.body.membro.membroId === A && !JSON.stringify(dela).includes(RUA) && dela.EnderecoCep == null, "a pessoa nova recebe o número, sem o endereço da outra", [herdeira.body.mensagem, dela && dela.Endereco]);
  const depoisRel = await imp340.estado(pool);
  ok(JSON.stringify(depoisRel.retrato.porArea) === JSON.stringify(rel.retrato.porArea), "e não conta como pessoa que veio na importação", [rel.retrato.porArea, depoisRel.retrato.porArea]);

  console.log("== o tempo de um lote cheio ==");
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status, SituacaoMembro) SELECT TOP (${X.MAXIMO}) 935000 + ROW_NUMBER() OVER (ORDER BY (SELECT 1)), CONCAT(N'Lote E2E341 ', ROW_NUMBER() OVER (ORDER BY (SELECT 1))), ${cong}, N'ATIVO', N'ARROLAMENTO' FROM sys.objects`);
  const ids = Array.from({ length: X.MAXIMO }, (_, i) => 935001 + i);
  let t = Date.now(); const lv = await ver("geral", { ids: ids.join() }); const tv = Date.now() - t;
  t = Date.now(); const lote = await excluir("geral", ids); const te = Date.now() - t;
  ok(lv.body.fichas.length === X.MAXIMO && lote.status === 200 && lote.body.excluidas.length === X.MAXIMO && te < 20000, `${X.MAXIMO} fichas de uma vez`, lote.body.mensagem);
  console.log(`   (conferir: ${tv} ms; excluir: ${te} ms)`);
  fim("e2e-341 excluir a ficha e a menor matrícula vaga");
}
(process.argv[2] === "filho" ? filho() : principal()).catch((e) => { console.error(e); L.shimEncerrar(); process.exit(1); });
