// shared/finBlocosDb.js (FASE 10, Financeiro, incremento 1a, 21/11/2026) — as CONSULTAS dos blocos de recibo (migração 200). A regra pura está em
// shared/finBlocos.js; a rota é FinBlocos (financeiro/blocos).
//
// Quem vê o quê: a Tesouraria Geral vê todos os blocos, inclusive os que estão com ela (na Geral); a congregação e a área veem só os blocos
// entregues às congregações do seu escopo. O bloco nunca fica com a área: ela só leva (o livro registra "levado pela área").
// Gravações em transação com trava de aplicação: dois lotes ao mesmo tempo nunca cruzam a numeração, e o mesmo bloco não sai duas vezes.
// Revisão de 23/11/2026: SET XACT_ABORT ON em toda transação (regra 7 do banco; desde a revisão m1 de 24/11, dentro de cada consulta e nunca na
// conexão: ver abrirTransacao); a exceção da folha se desfaz com o motivo, só pela Tesouraria Geral (a regra dele); os números das mensagens com
// o ponto do milhar.
// Regra dele de 24/11/2026 (no lugar da "devolução só de bloco cheio" de 23/11), com o detalhe da r30: a devolução é completa ou parcial, e nada
// se recusa por folha livre. Na parcial, a tesouraria informa a primeira folha em branco: dela ao fim do bloco, as folhas voltam livres e o bloco
// fica na Geral, para sair de novo só com elas (a saída guarda a faixa entregue); a folha sem destino antes dela continua com a congregação.
// Cada folha guarda a entrega que a usou (FinFolhas.SaidaId); a entrada guarda a saída que fecha e, na parcial, a faixa que voltou livre (201).
const { sql } = require("./db");
const { fecharTransacao } = require("./transacao");
const auth = require("./auth");
const { registrarAuditoriaNaTransacao, registrarAuditoriaEmLoteNaTransacao } = require("./auditoria");
const { obterTrava } = require("./financeiroSeguro");
const { condicaoSqlEscopoCongregacao } = require("./escopoRotas");
const regra = require("./finBlocos");
const { hojeBrasilia } = require("./dataBrasilia");
const { quemTemOCargo } = require("./quemTemOCargo");
const { ordemPorNumero } = require("./ordemCongregacoes");

const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const dataBr = (d) => iso(d).split("-").reverse().join("/");
const DATA = /^\d{4}-\d{2}-\d{2}$/;
// o dia em Belém de uma coluna gravada em UTC ("2026-01-10"), como em finLancamentosDb.js
const DIA_BRASILIA = (col) => `CONVERT(char(10), DATEADD(HOUR, -3, ${col}), 23)`;
// o JavaScript aceita 30/02 e o vira em 02/03: a data só vale se voltar igual (senão o banco a recusaria e a rota daria 500)
const dataValida = (v) => {
  if (typeof v !== "string" || !DATA.test(v) || v < "2000-01-01") return false;
  const d = new Date(v + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
// número de folha ou id vindo da tela: inteiro positivo que cabe no INT do banco (nada de 1e1, 1.5 nem 2^40)
const inteiroPositivo = (v) => auth.idDeRota(v);
const MUDOU = (mensagem) => ({ sucesso: false, conflito: true, mensagem });
// o número como a tela mostra (bloco 1.401, folha 70.090)
const milhar = (n) => Number(n).toLocaleString("pt-BR");

// Regra 7 do banco (api/CLAUDE.md): transação curta com SET XACT_ABORT ON — um erro do banco desfaz a transação inteira, e o tempo esgotado do
// cliente não deixa transação aberta segurando a trava. O SET vai DENTRO de cada consulta da transação (pedidoNaTransacao): o .query() do mssql
// roda em sp_executesql, e o SET feito ali vale para aquela consulta e se desfaz quando ela volta. Nada de SET na conexão (revisão de 24/11/2026,
// m1): quando o banco desfaz a transação, o mssql 12.7.2 devolve a conexão ao pool na hora (lib/tedious/transaction.js, _abort), e um "desligar"
// no fim já não chegaria a ela; a próxima rota que a pegasse rodaria com o XACT_ABORT ligado sem saber.
// As duas consultas da auditoria (shared/auditoria.js, comum a todos os módulos) vão sem o SET: um erro nelas cai no catch, e o rollback desfaz.
async function abrirTransacao(pool) {
  const t = new sql.Transaction(pool);
  await t.begin();
  return t;
}

// o pedido ao banco dentro da transação: toda consulta dele leva o SET XACT_ABORT ON no próprio lote
function pedidoNaTransacao(t) {
  const pedido = new sql.Request(t);
  const consultar = pedido.query.bind(pedido);
  pedido.query = (texto, ...resto) => consultar(`SET XACT_ABORT ON;\n${texto}`, ...resto);
  return pedido;
}

// A última saída do bloco no livro (regra de 24/11/2026: o bloco pode sair mais de uma vez): a entrega em curso, quando ele está entregue. Lida
// com a linha do bloco já travada, na mesma transação. null = o bloco nunca saiu.
async function ultimaSaida(t, blocoId) {
  const s = (await pedidoNaTransacao(t).input("b", sql.Int, blocoId).query(`
    SELECT TOP 1 RegistroId, PrimeiraFolha, PessoaMembroId FROM FinLivroBlocos WHERE Tipo = 'SAIDA' AND BlocoId = @b ORDER BY RegistroId DESC`)).recordset[0];
  return s ? { id: Number(s.RegistroId), primeiraFolha: Number(s.PrimeiraFolha), pessoaMembroId: s.PessoaMembroId == null ? null : Number(s.PessoaMembroId) } : null;
}

// A faixa do bloco agora, para as leituras (o bloco é "b"): entregue ou devolvido, a da última saída; na Geral depois de uma devolução parcial, a
// que voltou livre (da primeira em branco ao fim); na Geral sem nunca ter saído, o bloco inteiro. Usadas = as folhas com destino dessa faixa: as de
// antes dela são de entregas anteriores (usadas, ou sem destino com a congregação que devolveu) e não contam aqui nem como usadas nem como livres.
// Herdadas = as da faixa marcadas numa entrega anterior (só a inexistente pode estar lá: resposta dele de 24/11/2026, a parcial passa com ela);
// contam como usadas (não estão livres), mas não tiram o "esperando" de quem recebeu o bloco de novo: a situação vem de UsadasDaEntrega.
const FAIXA_ATUAL = `
  OUTER APPLY (SELECT TOP 1 s.RegistroId, s.PrimeiraFolha FROM FinLivroBlocos s WHERE s.Tipo = 'SAIDA' AND s.BlocoId = b.BlocoId ORDER BY s.RegistroId DESC) sa
  OUTER APPLY (SELECT TOP 1 e.Parcial, e.PrimeiraFolha FROM FinLivroBlocos e WHERE e.Tipo = 'ENTRADA' AND e.BlocoId = b.BlocoId ORDER BY e.RegistroId DESC) en
  CROSS APPLY (SELECT CASE WHEN b.Situacao = 'NA_GERAL' AND en.Parcial = 1 THEN 1 ELSE 0 END AS VoltouParcial) vp
  CROSS APPLY (SELECT CASE WHEN vp.VoltouParcial = 1 THEN en.PrimeiraFolha WHEN b.Situacao = 'NA_GERAL' THEN b.PrimeiraFolha
                           ELSE ISNULL(sa.PrimeiraFolha, b.PrimeiraFolha) END AS Inicio) fx
  CROSS APPLY (SELECT COUNT(*) AS Usadas FROM FinFolhas f WHERE f.BlocoId = b.BlocoId AND f.Folha >= fx.Inicio) u
  CROSS APPLY (SELECT COUNT(*) AS Herdadas FROM FinFolhas f WHERE f.BlocoId = b.BlocoId AND f.Folha >= fx.Inicio
                 AND (vp.VoltouParcial = 1 OR f.SaidaId < sa.RegistroId)) h
  CROSS APPLY (SELECT u.Usadas - h.Herdadas AS UsadasDaEntrega) ue`;
const faixaDaLinha = (l) => ({ primeiraFolha: Number(l.Inicio), ultimaFolha: Number(l.UltimaFolha) });

// A contagem de uma lista em páginas quando a página pedida passou do fim (nenhuma linha veio para trazer o total): o mesmo pedido (as mesmas
// entradas, o escopo inclusive) e o mesmo FROM ... WHERE da lista.
async function contarAParte(pedido, deOnde) {
  const r = await pedido.query(`SELECT COUNT(*) AS Total ${deOnde}`);
  return Number((r.recordset[0] || {}).Total || 0);
}
const livresDaLinha = (l) => Number(l.UltimaFolha) - Number(l.Inicio) + 1 - Number(l.Usadas);

// Quem está vendo (o título da página e o cabeçalho do módulo): a Geral, ou quantas congregações ativas a pessoa alcança, a área delas (quando é
// uma só) e a congregação (quando é uma só). Desenho: "Sede administrativa · as 45 congregações", "Área 2 · 12 congregações", "Congregação Vila Nova".
async function escopoDaTela(pool, usuario, geral) {
  const todas = (await pool.request().query(`
    SELECT c.Nome, a.Nome AS Area FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId WHERE c.Ativa = 1`)).recordset;
  const alcance = usuario && usuario.escopoCongregacoes;
  const minhas = geral || alcance === "TODAS" ? todas : todas.filter((c) => Array.isArray(alcance) && c.Nome && alcance.includes(c.Nome));
  const areas = [...new Set(minhas.map((c) => c.Area).filter(Boolean))];
  return {
    geral: !!geral, congregacoes: minhas.length,
    area: !geral && areas.length === 1 ? areas[0] : null,
    congregacao: !geral && minhas.length === 1 ? minhas[0].Nome : null
  };
}

// A lista dos blocos (páginas de 40), com o uso das folhas, o quadro do alto à direita e quem está vendo. O uso é o da faixa de agora: o bloco que
// voltou em parte aparece na Geral como "parcial", com as folhas livres que voltaram (a r30: "parcial · 15 livres").
// `geral`: a sessão é do nível geral; `congregacaoId`: a congregação escolhida no seletor (já conferida no escopo pela rota), ou null = todas.
async function listar(pool, usuario, { geral, congregacaoId, filtro, procura, pagina }) {
  const escopo = await escopoDaTela(pool, usuario, geral);
  const quadro = () => resumo(pool, usuario, { geral, congregacaoId, variasCongregacoes: escopo.congregacoes > 1 });
  const pedido = pool.request();
  const onde = [];
  if (!geral) {
    onde.push("b.CongregacaoId IS NOT NULL");
    const cond = await condicaoSqlEscopoCongregacao(pool, usuario, pedido, "b.CongregacaoId");
    if (cond === "") return { blocos: [], total: 0, pagina: 1, porPagina: regra.POR_PAGINA, resumo: await quadro(), escopo };
    if (cond) onde.push(cond);
  }
  if (congregacaoId) { pedido.input("cong", sql.Int, congregacaoId); onde.push("b.CongregacaoId = @cong"); }
  if (procura === undefined) onde.push("1 = 0");
  else if (procura !== null) { pedido.input("n", sql.Int, procura); onde.push("@n BETWEEN b.PrimeiraFolha AND b.UltimaFolha"); }
  if (filtro === "na-geral") onde.push(geral ? "b.Situacao = 'NA_GERAL'" : "1 = 0");
  else if (filtro === "fechado") onde.push("b.Situacao = 'DEVOLVIDO'");
  else if (filtro === "esperando") onde.push("b.Situacao = 'ENTREGUE' AND ue.UsadasDaEntrega = 0");
  else if (filtro === "em-uso") onde.push("b.Situacao = 'ENTREGUE' AND ue.UsadasDaEntrega > 0");
  pedido.input("pular", sql.Int, (pagina - 1) * regra.POR_PAGINA).input("porPagina", sql.Int, regra.POR_PAGINA);
  const deOnde = `
    FROM FinBlocos b
    LEFT JOIN Congregacoes c ON c.CongregacaoId = b.CongregacaoId
    ${FAIXA_ATUAL}
    ${onde.length ? "WHERE " + onde.join(" AND ") : ""}`;
  const r = await pedido.query(`
    SELECT b.BlocoId, b.Numero, b.PrimeiraFolha, b.UltimaFolha, b.Situacao, b.ChegouEm, b.EntregueEm, b.DevolvidoEm, b.CongregacaoId, c.Nome AS Congregacao,
           fx.Inicio, vp.VoltouParcial, u.Usadas, ue.UsadasDaEntrega, COUNT(*) OVER () AS Total
    ${deOnde}
    ORDER BY CASE b.Situacao WHEN 'ENTREGUE' THEN 0 WHEN 'DEVOLVIDO' THEN 1 ELSE 2 END, b.EntregueEm DESC, b.Numero
    OFFSET @pular ROWS FETCH NEXT @porPagina ROWS ONLY`);
  const linhas = r.recordset;
  // a página além do fim (a lista encolheu entre duas leituras) não traz linha para contar: a contagem vem à parte, com as mesmas condições (a
  // tela volta para a última página, em vez de dizer que não há bloco)
  const total = linhas.length ? Number(linhas[0].Total) : pagina > 1 ? await contarAParte(pedido, deOnde) : 0;
  return {
    blocos: linhas.map((l) => {
      const usadas = Number(l.Usadas);
      return {
        id: Number(l.BlocoId), numero: Number(l.Numero), primeiraFolha: Number(l.PrimeiraFolha), ultimaFolha: Number(l.UltimaFolha),
        congregacao: l.CongregacaoId ? { id: Number(l.CongregacaoId), nome: l.Congregacao } : null,
        situacao: regra.situacaoDoBloco(l.Situacao, Number(l.UsadasDaEntrega)), usadas, livres: livresDaLinha(l),
        parcial: Number(l.VoltouParcial) === 1, faixa: faixaDaLinha(l),
        chegouEm: iso(l.ChegouEm), entregueEm: iso(l.EntregueEm), devolvidoEm: iso(l.DevolvidoEm)
      };
    }),
    total, pagina, porPagina: regra.POR_PAGINA,
    resumo: await quadro(), escopo
  };
}

// #316: os blocos que já estavam com as congregações (sem lote) dentro do pedido do lote "l": existem e nunca são "pulados"
const JA_ESTAVAM = "(SELECT COUNT(*) FROM FinBlocos j WHERE j.LoteId IS NULL AND j.PrimeiraFolha >= l.PrimeiraFolha AND j.UltimaFolha <= l.UltimaFolha)";

// O quadro da direita: na Geral e na área (o desenho mostra o mesmo quadro às duas), o lote da gráfica mais novo (quantos blocos e folhas, quantas
// chegaram e quantas faltam); na congregação (o alcance é uma congregação, ou a Geral escolheu uma), "Seus blocos" (em uso ou esperando, e as
// folhas livres deles). Com a chegada por faixas (#155, m1 do portão): os blocos e as folhas são os do pedido; chegaram são os blocos que chegaram
// (dentro e fora do pedido); faltam são os que ainda esperam a gráfica; pulados são os do pedido que não existem.
async function resumo(pool, usuario, { geral, congregacaoId, variasCongregacoes = false }) {
  if (!congregacaoId && (geral || variasCongregacoes)) {
    const l = (await pool.request().query(`
      SELECT TOP 1 l.LoteId, l.Serie, l.PrimeiraFolha, l.UltimaFolha, l.FolhasPorBloco,
             (SELECT COUNT(*) FROM FinBlocos b WHERE b.LoteId = l.LoteId AND b.ChegouEm IS NOT NULL) AS BlocosChegaram,
             (SELECT COUNT(*) FROM FinBlocos b WHERE b.LoteId = l.LoteId AND b.ChegouEm IS NULL) AS Esperando,
             (SELECT COUNT(*) FROM FinBlocos b WHERE b.LoteId = l.LoteId AND b.PrimeiraFolha >= l.PrimeiraFolha AND b.UltimaFolha <= l.UltimaFolha) AS NoPedido,
             ${JA_ESTAVAM} AS JaEstavam
      FROM FinLotesGrafica l ORDER BY l.LoteId DESC`)).recordset[0];
    if (!l) return { tipo: "lote", lote: null };
    const porBloco = Number(l.FolhasPorBloco);
    const folhas = Number(l.UltimaFolha) - Number(l.PrimeiraFolha) + 1;
    const pedidos = folhas / porBloco;
    const faltam = regra.faltaNoPedido({ pedidos, chegaram: l.BlocosChegaram, esperando: l.Esperando, noPedido: l.NoPedido, jaEstavam: l.JaEstavam });
    return {
      tipo: "lote",
      lote: { id: Number(l.LoteId), serie: Number(l.Serie), primeiraFolha: Number(l.PrimeiraFolha), ultimaFolha: Number(l.UltimaFolha), folhasPorBloco: porBloco,
        blocos: pedidos, folhas, folhasChegaram: Number(l.BlocosChegaram || 0) * porBloco, blocosChegaram: Number(l.BlocosChegaram || 0),
        folhasFaltam: faltam.esperando * porBloco, pulados: faltam.pulados, jaEstavam: Number(l.JaEstavam || 0) }
    };
  }
  const pedido = pool.request();
  const onde = ["b.Situacao = 'ENTREGUE'"];
  if (congregacaoId) { pedido.input("cong", sql.Int, congregacaoId); onde.push("b.CongregacaoId = @cong"); }
  else if (!geral) {
    const cond = await condicaoSqlEscopoCongregacao(pool, usuario, pedido, "b.CongregacaoId");
    if (cond === "") return { tipo: "seus", emUsoOuEsperando: 0, folhasLivres: 0 };
    if (cond) onde.push(cond);
  }
  const r = (await pedido.query(`
    SELECT COUNT(*) AS Blocos, ISNULL(SUM(b.UltimaFolha - fx.Inicio + 1 - u.Usadas), 0) AS Livres
    FROM FinBlocos b ${FAIXA_ATUAL}
    WHERE ${onde.join(" AND ")}`)).recordset[0] || {};
  return { tipo: "seus", emUsoOuEsperando: Number(r.Blocos || 0), folhasLivres: Number(r.Livres || 0) };
}

// Cadastrar o lote da gráfica (só a Tesouraria Geral): cria os blocos numerados e a linha "Cadastro" do livro. A faixa de folhas não pode cruzar
// a de nenhum lote já cadastrado (a numeração da série nunca se repete): a faixa de verdade de cada lote, do pedido e do que veio fora dele, da
// menor à maior folha (a mesma conta da tela, lotes.ts; m2 do portão de 11/12/2026). O MIN e o MAX ficam no OUTER APPLY e a comparação com o
// pedido fica fora dele (a soma com a coluna de fora e a de dentro juntas é o erro 8124).
// #316: os blocos que já estavam com as congregações (sem lote) não impedem o lote que cerca os recibos deles: ficam como estão e não se repetem.
async function cadastrarLote(pool, { dados, por }) {
  const v = regra.blocosDoLote(dados);
  if (v.erro) return { sucesso: false, mensagem: v.erro };
  const { lote, blocos } = v;
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    if (!(await obterTrava(() => pedidoNaTransacao(t), "fin_lotes_grafica", 10000))) return MUDOU("Outro lote está sendo cadastrado agora. Tente de novo.");
    const cruza = (await pedidoNaTransacao(t).input("p", sql.Int, lote.primeiraFolha).input("u", sql.Int, lote.ultimaFolha).query(`
      SELECT TOP 1 v.Serie, v.Menor, v.Maior FROM (
        SELECT l.LoteId, l.Serie,
               CASE WHEN x.Menor IS NOT NULL AND x.Menor < l.PrimeiraFolha THEN x.Menor ELSE l.PrimeiraFolha END AS Menor,
               CASE WHEN x.Maior IS NOT NULL AND x.Maior > l.UltimaFolha THEN x.Maior ELSE l.UltimaFolha END AS Maior
        FROM FinLotesGrafica l
        OUTER APPLY (SELECT MIN(b.PrimeiraFolha) AS Menor, MAX(b.UltimaFolha) AS Maior FROM FinBlocos b WHERE b.LoteId = l.LoteId) x
      ) v WHERE v.Menor <= @u AND v.Maior >= @p ORDER BY v.LoteId`)).recordset[0];
    if (cruza) return { sucesso: false, mensagem: `As folhas ${milhar(lote.primeiraFolha)} a ${milhar(lote.ultimaFolha)} cruzam o lote da série ${cruza.Serie} (${milhar(cruza.Menor)} a ${milhar(cruza.Maior)}).` };
    const numeros = (await pedidoNaTransacao(t).input("a", sql.Int, blocos[0].numero).input("b", sql.Int, blocos[blocos.length - 1].numero)
      .query(`SELECT MIN(CASE WHEN LoteId IS NOT NULL THEN Numero END) AS DeLote, COUNT(*) AS Existem FROM FinBlocos WHERE Numero BETWEEN @a AND @b`)).recordset[0];
    if (numeros.DeLote !== null) return { sucesso: false, mensagem: `O bloco ${milhar(numeros.DeLote)} já existe: confira a primeira folha do lote.` };
    const jaEstavam = Number(numeros.Existem), novos = blocos.length - jaEstavam;
    if (!novos) return { sucesso: false, mensagem: `Os recibos ${milhar(lote.primeiraFolha)} a ${milhar(lote.ultimaFolha)} já estão registrados com as congregações: não há bloco novo neste lote.` };
    const loteId = (await pedidoNaTransacao(t).input("s", sql.SmallInt, lote.serie).input("p", sql.Int, lote.primeiraFolha).input("u", sql.Int, lote.ultimaFolha)
      .input("f", sql.SmallInt, lote.folhasPorBloco).input("por", sql.Int, por)
      .query(`INSERT INTO FinLotesGrafica (Serie, PrimeiraFolha, UltimaFolha, FolhasPorBloco, CriadoPor) OUTPUT INSERTED.LoteId VALUES (@s, @p, @u, @f, @por)`)).recordset[0].LoteId;
    // os blocos de uma vez (uma ida ao banco por 200 blocos, não 200 idas)
    await pedidoNaTransacao(t).input("lote", sql.Int, loteId).input("blocos", sql.NVarChar(sql.MAX), JSON.stringify(blocos))
      .query(`INSERT INTO FinBlocos (LoteId, Numero, PrimeiraFolha, UltimaFolha)
              SELECT @lote, j.numero, j.primeiraFolha, j.ultimaFolha
              FROM ${BLOCOS_JSON} WHERE NOT EXISTS (SELECT 1 FROM FinBlocos b WHERE b.Numero = j.numero)`);
    // a Quantidade do livro conta BLOCOS, no cadastro e na chegada (revisão M7)
    await pedidoNaTransacao(t).input("lote", sql.Int, loteId).input("q", sql.Int, novos).input("d", sql.Date, hojeBrasilia()).input("por", sql.Int, por)
      .query(`INSERT INTO FinLivroBlocos (Tipo, LoteId, Quantidade, DataRegistro, RegistradoPor) VALUES ('CADASTRO', @lote, @q, @d, @por)`);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinLotesGrafica", registroId: loteId, acao: "FIN_LOTE_CADASTRADO", usuarioId: por,
      dadosDepois: { serie: lote.serie, primeiraFolha: lote.primeiraFolha, ultimaFolha: lote.ultimaFolha, blocos: novos, ...(jaEstavam ? { jaEstavam } : {}) } });
    ok = true;
    return { sucesso: true, loteId, blocos: novos, mensagem: `Lote da série ${lote.serie} cadastrado: ${novos === 1 ? "1 bloco" : `${milhar(novos)} blocos`}, folhas ${milhar(lote.primeiraFolha)} a ${milhar(lote.ultimaFolha)}.${regra.textoJaEstavam(jaEstavam)}` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

// A chegada da gráfica (só a Tesouraria Geral). Com `faixas` (#155, a r28): as folhas que vieram de verdade (chegadaPorFaixas). Sem elas, a chegada
// em ordem da r27, "até a folha" (fica para os roteiros que já a usam): os blocos do lote até a folha informada passam a estar na Geral.
async function registrarChegada(pool, { loteId, ateFolha, faixas, data, por }) {
  if (faixas !== undefined) return chegadaPorFaixas(pool, { loteId, faixas, data, por });
  const id = inteiroPositivo(loteId), ate = inteiroPositivo(ateFolha);
  if (!id) return { sucesso: false, naoExiste: true };
  if (!ate) return { sucesso: false, mensagem: "Informe até que folha chegou." };
  const dia = data == null || data === "" ? hojeBrasilia() : data;
  if (!dataValida(dia) || dia > hojeBrasilia()) return { sucesso: false, mensagem: "A data da chegada não confere." };
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    if (!(await obterTrava(() => pedidoNaTransacao(t), "fin_lotes_grafica", 10000))) return MUDOU("Outro registro do lote está em andamento. Tente de novo.");
    const lote = (await pedidoNaTransacao(t).input("id", sql.Int, id).query(`SELECT LoteId, PrimeiraFolha, UltimaFolha FROM FinLotesGrafica WHERE LoteId = @id`)).recordset[0];
    if (!lote) return { sucesso: false, naoExiste: true };
    if (ate < lote.PrimeiraFolha || ate > lote.UltimaFolha) return { sucesso: false, mensagem: `A folha ${milhar(ate)} não é deste lote (${milhar(lote.PrimeiraFolha)} a ${milhar(lote.UltimaFolha)}).` };
    const r = await pedidoNaTransacao(t).input("id", sql.Int, id).input("ate", sql.Int, ate).input("d", sql.Date, dia)
      .query(`UPDATE FinBlocos SET ChegouEm = @d OUTPUT INSERTED.BlocoId WHERE LoteId = @id AND UltimaFolha <= @ate AND ChegouEm IS NULL`);
    const n = r.recordset.length;
    if (!n) {
      // nenhum bloco mudou: ou já tinham chegado, ou a folha fica no meio do primeiro bloco que ainda falta (seja ele o primeiro do lote ou não:
      // os de antes dele já tinham chegado e nenhum novo chegou inteiro)
      const falta = (await pedidoNaTransacao(t).input("id", sql.Int, id).query(`
        SELECT TOP 1 Numero, PrimeiraFolha, UltimaFolha FROM FinBlocos WHERE LoteId = @id AND ChegouEm IS NULL ORDER BY PrimeiraFolha`)).recordset[0];
      if (falta && Number(falta.PrimeiraFolha) <= ate) {
        return { sucesso: false, mensagem: `Até a folha ${milhar(ate)} nenhum bloco chegou inteiro: o bloco ${milhar(falta.Numero)} vai até a folha ${milhar(falta.UltimaFolha)}.` };
      }
      ok = true;
      return { sucesso: true, blocos: 0, mensagem: "Esses blocos já estavam registrados como chegados." };
    }
    await pedidoNaTransacao(t).input("lote", sql.Int, id).input("q", sql.Int, n).input("d", sql.Date, dia).input("por", sql.Int, por)
      .query(`INSERT INTO FinLivroBlocos (Tipo, LoteId, Quantidade, DataRegistro, RegistradoPor) VALUES ('CHEGADA', @lote, @q, @d, @por)`);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinLotesGrafica", registroId: id, acao: "FIN_LOTE_CHEGADA", usuarioId: por, dadosDepois: { ateFolha: ate, blocos: n } });
    ok = true;
    return { sucesso: true, blocos: n, mensagem: n === 1 ? "Chegou 1 bloco da gráfica." : `Chegaram ${milhar(n)} blocos da gráfica.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

// ---- #155 (10/12/2026): a chegada com os números pulados (rodada 28, "r28-lote-chegada", aprovada sem mudança) ----
// O que a faixa traz: os blocos do pedido que esperavam a gráfica chegam; os de fora do pedido são criados já chegados. Os que esperavam e não
// vieram são os números pulados: "não são criados" (a r28), então saem da tabela, só se nada os usa (um bloco que não chegou não sai para
// congregação; a conferência é a defesa). Uma folha nunca repete de um lote para outro. Se a gráfica mandar depois os números que pulou, a chegada é
// marcada de novo no mesmo lote e os blocos são criados (a nota (2) da r28; o I3 da reconferência de 11/12/2026).
// A trava (decisão dele de 11/12/2026, "travar e ter o desfazer"; o I2 do portão), antes de gravar: a data não vem antes do cadastro do lote; nada
// antes do pedido, nada acima da quantidade pedida (contando o que já chegou) e nada longe dele (regra.travaDoPedido). A chegada errada se desfaz
// enquanto nenhum bloco do lote saiu (desfazerChegada).
// #316: o bloco que já estava com a congregação (sem lote) e cai nas faixas não chega de novo: fica como está, e no pedido conta como chegado.
const FAIXAS_JSON = "OPENJSON(@faixas) WITH (de INT '$.primeiraFolha', ate INT '$.ultimaFolha') j";
const BLOCOS_JSON = "OPENJSON(@blocos) WITH (numero INT '$.numero', primeiraFolha INT '$.primeiraFolha', ultimaFolha INT '$.ultimaFolha') j";
async function chegadaPorFaixas(pool, { loteId, faixas, data, por }) {
  const id = inteiroPositivo(loteId);
  if (!id) return { sucesso: false, naoExiste: true };
  const v = regra.faixasDaChegada(faixas);
  if (v.erro) return { sucesso: false, mensagem: v.erro };
  const dia = data == null || data === "" ? hojeBrasilia() : data;
  if (!dataValida(dia) || dia > hojeBrasilia()) return { sucesso: false, mensagem: "A data da chegada não confere." };
  const jsonFaixas = JSON.stringify(v.faixas), jsonTodos = JSON.stringify(v.blocos);
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    if (!(await obterTrava(() => pedidoNaTransacao(t), "fin_lotes_grafica", 10000))) return MUDOU("Outro registro do lote está em andamento. Tente de novo.");
    const lote = (await pedidoNaTransacao(t).input("id", sql.Int, id)
      .query(`SELECT LoteId, Serie, PrimeiraFolha, UltimaFolha, ${DIA_BRASILIA("CriadoEm")} AS Cadastro FROM FinLotesGrafica WHERE LoteId = @id`)).recordset[0];
    if (!lote) return { sucesso: false, naoExiste: true };
    if (dia < String(lote.Cadastro)) return { sucesso: false, mensagem: `A chegada não pode ser antes do cadastro do lote (${dataBr(lote.Cadastro)}).` };
    const semLote = new Set((await pedidoNaTransacao(t).input("blocos", sql.NVarChar(sql.MAX), jsonTodos)
      .query(`SELECT b.Numero FROM ${BLOCOS_JSON} JOIN FinBlocos b ON b.Numero = j.numero WHERE b.LoteId IS NULL`)).recordset.map((x) => Number(x.Numero)));
    const blocos = v.blocos.filter((b) => !semLote.has(b.numero)), jsonBlocos = JSON.stringify(blocos);
    if (!blocos.length) return { sucesso: false, mensagem: "Os blocos destas faixas já estavam com as congregações: não há bloco novo para marcar." };
    // a folha de outro lote: o pedido dele (mesmo o que a gráfica pulou) ou um bloco dele (mesmo o que veio fora do pedido). No empate, a faixa
    // inteira vem antes do bloco (o mesmo texto da tela, que cita a faixa)
    const outro = (await pedidoNaTransacao(t).input("id", sql.Int, id).input("faixas", sql.NVarChar(sql.MAX), jsonFaixas).input("blocos", sql.NVarChar(sql.MAX), jsonBlocos)
      .query(`SELECT TOP 1 x.Serie, x.De, x.Ate FROM (
                SELECT l.Serie, j.de AS De, j.ate AS Ate FROM ${FAIXAS_JSON} JOIN FinLotesGrafica l ON l.LoteId <> @id AND l.PrimeiraFolha <= j.ate AND l.UltimaFolha >= j.de
                UNION ALL
                SELECT l.Serie, j.primeiraFolha, j.ultimaFolha FROM ${BLOCOS_JSON} JOIN FinBlocos b ON b.Numero = j.numero JOIN FinLotesGrafica l ON l.LoteId = b.LoteId WHERE b.LoteId <> @id
              ) x ORDER BY x.De, x.Ate DESC`)).recordset[0];
    if (outro) return { sucesso: false, mensagem: `As folhas ${milhar(outro.De)} a ${milhar(outro.Ate)} cruzam o lote da série ${outro.Serie}: uma folha nunca repete de um lote para outro.` };
    const jaChegou = (await pedidoNaTransacao(t).input("id", sql.Int, id).input("blocos", sql.NVarChar(sql.MAX), jsonBlocos)
      .query(`SELECT TOP 1 b.Numero, b.ChegouEm FROM ${BLOCOS_JSON} JOIN FinBlocos b ON b.Numero = j.numero WHERE b.LoteId = @id AND b.ChegouEm IS NOT NULL ORDER BY b.Numero`)).recordset[0];
    if (jaChegou) return { sucesso: false, mensagem: `O bloco ${milhar(jaChegou.Numero)} já tinha chegado em ${dataBr(jaChegou.ChegouEm)}: confira as faixas.` };
    // os números do pedido que a gráfica pulou numa chegada anterior (não existem) entram de novo, como os outros (a nota (2) da r28): a trava do
    // pedido abaixo é que impede o lote de passar do tanto pedido
    const p = Number(lote.PrimeiraFolha), u = Number(lote.UltimaFolha);
    const antes = (await pedidoNaTransacao(t).input("id", sql.Int, id).input("p", sql.Int, p).input("u", sql.Int, u).query(`
      SELECT ISNULL(SUM(CASE WHEN b.ChegouEm IS NOT NULL THEN 1 ELSE 0 END), 0) AS Chegaram,
             ISNULL(SUM(CASE WHEN b.ChegouEm IS NOT NULL AND b.PrimeiraFolha >= @p AND b.UltimaFolha <= @u THEN 1 ELSE 0 END), 0) AS ChegaramNoPedido
             , (SELECT ${JA_ESTAVAM} FROM FinLotesGrafica l WHERE l.LoteId = @id) AS JaEstavam
      FROM FinBlocos b WHERE b.LoteId = @id`)).recordset[0] || {};
    const jaEstavam = Number(antes.JaEstavam || 0);
    const trava = regra.travaDoPedido({ pedido: { primeiraFolha: p, ultimaFolha: u }, faixas: v.faixas, blocos,
      chegaram: Number(antes.Chegaram || 0) + jaEstavam, chegaramNoPedido: Number(antes.ChegaramNoPedido || 0) + jaEstavam });
    if (trava) return { sucesso: false, mensagem: trava };
    const r = await pedidoNaTransacao(t).input("id", sql.Int, id).input("blocos", sql.NVarChar(sql.MAX), jsonBlocos).input("d", sql.Date, dia)
      .input("p", sql.Int, p).input("u", sql.Int, u)
      .query(`UPDATE b SET b.ChegouEm = @d FROM FinBlocos b JOIN ${BLOCOS_JSON} ON j.numero = b.Numero WHERE b.LoteId = @id AND b.ChegouEm IS NULL;
              INSERT INTO FinBlocos (LoteId, Numero, PrimeiraFolha, UltimaFolha, ChegouEm)
              SELECT @id, j.numero, j.primeiraFolha, j.ultimaFolha, @d FROM ${BLOCOS_JSON} WHERE NOT EXISTS (SELECT 1 FROM FinBlocos b WHERE b.Numero = j.numero);
              DELETE b FROM FinBlocos b
              WHERE b.LoteId = @id AND b.ChegouEm IS NULL AND b.Situacao = 'NA_GERAL'
                AND NOT EXISTS (SELECT 1 FROM FinFolhas f WHERE f.BlocoId = b.BlocoId) AND NOT EXISTS (SELECT 1 FROM FinFolhasDesfeitas d WHERE d.BlocoId = b.BlocoId)
                AND NOT EXISTS (SELECT 1 FROM FinLivroBlocos x WHERE x.BlocoId = b.BlocoId) AND NOT EXISTS (SELECT 1 FROM FinLancamentos n WHERE n.BlocoId = b.BlocoId)
                AND NOT EXISTS (SELECT 1 FROM FinDizimosDigitais z WHERE z.BlocoId = b.BlocoId);
              SELECT (SELECT COUNT(*) FROM FinBlocos b WHERE b.LoteId = @id AND b.PrimeiraFolha >= @p AND b.UltimaFolha <= @u) AS NoPedido`);
    const pulados = (u - p + 1) / regra.FOLHAS_POR_BLOCO - Number(r.recordset[0].NoPedido) - jaEstavam;
    const n = blocos.length, texto = regra.textoDasFaixas(v.faixas);
    await pedidoNaTransacao(t).input("lote", sql.Int, id).input("q", sql.Int, n).input("d", sql.Date, dia).input("obs", sql.NVarChar(300), texto).input("por", sql.Int, por)
      .query(`INSERT INTO FinLivroBlocos (Tipo, LoteId, Quantidade, DataRegistro, Observacao, RegistradoPor) VALUES ('CHEGADA', @lote, @q, @d, @obs, @por)`);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinLotesGrafica", registroId: id, acao: "FIN_LOTE_CHEGADA", usuarioId: por, dadosDepois: { faixas: v.faixas, blocos: n, pulados } });
    ok = true;
    const veio = (n === 1 ? "Chegou 1 bloco da gráfica." : `Chegaram ${milhar(n)} blocos da gráfica.`) + regra.textoJaEstavam(semLote.size);
    return { sucesso: true, blocos: n, pulados, mensagem: pulados ? `${veio} ${pulados === 1 ? "1 bloco do pedido foi pulado: não foi criado." : `${milhar(pulados)} blocos do pedido foram pulados: não foram criados.`}` : veio };
  } finally {
    await fecharTransacao(t, ok);
  }
}

// Desfazer a chegada (#155, decisão dele de 11/12/2026, "travar e ter o desfazer"; fora do desenho): o lote volta a "esperando a gráfica", como
// no cadastro. O que veio fora do pedido sai, o que chegou volta a esperar e os pulados voltam a existir; as linhas da chegada saem do livro (a
// auditoria guarda o que foi desfeito: as faixas, quantos blocos e o dia de cada chegada). Só enquanto nenhum bloco do lote saiu da Tesouraria Geral
// nem tem folha registrada; senão, recusa com o porquê. Os blocos do lote ficam presos (UPDLOCK, HOLDLOCK) até o fim: a entrega que chegar no
// meio espera e depois acha o bloco esperando a gráfica (recusa); a que veio antes faz o desfazer recusar.
const USADO = "a chegada só se desfaz enquanto nenhum bloco do lote saiu da Tesouraria Geral nem tem folha registrada.";
async function desfazerChegada(pool, { loteId, por }) {
  const id = inteiroPositivo(loteId);
  if (!id) return { sucesso: false, naoExiste: true };
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    if (!(await obterTrava(() => pedidoNaTransacao(t), "fin_lotes_grafica", 10000))) return MUDOU("Outro registro do lote está em andamento. Tente de novo.");
    const lote = (await pedidoNaTransacao(t).input("id", sql.Int, id).query(`SELECT l.LoteId, l.Serie, l.PrimeiraFolha, l.UltimaFolha, ${JA_ESTAVAM} AS JaEstavam FROM FinLotesGrafica l WHERE l.LoteId = @id`)).recordset[0];
    if (!lote) return { sucesso: false, naoExiste: true };
    // a trava tem de cair na linha de cada bloco, a chave que a entrega trava: só com as colunas do índice do lote (IX_FinBlocos_Lote) ela ficava
    // nele, a entrega passava no meio e o UPDATE abaixo batia no CK_FinBlocos_Chegou (erro 500, visto no e2e-155). A Situacao só está na linha:
    // lida aqui, obriga a ir a cada linha do lote, buscadas pelo índice (FORCESEEK: só as do lote, nunca a tabela inteira)
    const presos = (await pedidoNaTransacao(t).input("id", sql.Int, id).query(`
      SELECT COUNT(*) AS Blocos, ISNULL(SUM(CASE WHEN b.ChegouEm IS NOT NULL THEN 1 ELSE 0 END), 0) AS Chegaram,
             ISNULL(SUM(CASE WHEN b.Situacao <> 'NA_GERAL' THEN 1 ELSE 0 END), 0) AS Sairam
      FROM FinBlocos b WITH (UPDLOCK, HOLDLOCK, FORCESEEK) WHERE b.LoteId = @id`)).recordset[0] || {};
    const chegadas = (await pedidoNaTransacao(t).input("id", sql.Int, id)
      .query(`SELECT Observacao, Quantidade, DataRegistro FROM FinLivroBlocos WHERE LoteId = @id AND Tipo = 'CHEGADA' ORDER BY RegistroId`)).recordset;
    if (!Number(presos.Chegaram || 0) && !chegadas.length) return { sucesso: false, mensagem: "A chegada deste lote ainda não foi marcada: não há o que desfazer." };
    // o que já foi usado: o bloco que saiu (entregue ou devolvido) primeiro; depois, o que tem folha, lançamento, dízimo digital ou linha no livro
    const usado = (await pedidoNaTransacao(t).input("id", sql.Int, id).query(`
      SELECT TOP 1 b.Numero, CASE WHEN b.Situacao <> 'NA_GERAL' THEN 1 ELSE 0 END AS Saiu, c.Nome AS Congregacao
      FROM FinBlocos b LEFT JOIN Congregacoes c ON c.CongregacaoId = b.CongregacaoId
      WHERE b.LoteId = @id AND (b.Situacao <> 'NA_GERAL'
        OR EXISTS (SELECT 1 FROM FinFolhas f WHERE f.BlocoId = b.BlocoId) OR EXISTS (SELECT 1 FROM FinFolhasDesfeitas d WHERE d.BlocoId = b.BlocoId)
        OR EXISTS (SELECT 1 FROM FinLivroBlocos x WHERE x.BlocoId = b.BlocoId) OR EXISTS (SELECT 1 FROM FinLancamentos n WHERE n.BlocoId = b.BlocoId)
        OR EXISTS (SELECT 1 FROM FinDizimosDigitais z WHERE z.BlocoId = b.BlocoId))
      ORDER BY CASE WHEN b.Situacao <> 'NA_GERAL' THEN 0 ELSE 1 END, b.Numero`)).recordset[0];
    if (usado) {
      const porque = Number(usado.Saiu) === 1 ? `já foi entregue a ${usado.Congregacao || "uma congregação"}` : "já tem folha registrada";
      return { sucesso: false, mensagem: `O bloco ${milhar(usado.Numero)} ${porque}: ${USADO}` };
    }
    // os blocos do pedido, como no cadastro (a folha 1 de um lote antigo também volta)
    const p = Number(lote.PrimeiraFolha), u = Number(lote.UltimaFolha);
    const pedido = [];
    for (let f = p; f < u; f += regra.FOLHAS_POR_BLOCO) pedido.push({ numero: regra.numeroDoBloco(f), primeiraFolha: f, ultimaFolha: f + regra.FOLHAS_POR_BLOCO - 1 });
    const n = pedido.length - Number(lote.JaEstavam || 0);   // os que já estavam com as congregações não são do lote (#316)
    await pedidoNaTransacao(t).input("id", sql.Int, id).input("p", sql.Int, p).input("u", sql.Int, u).input("blocos", sql.NVarChar(sql.MAX), JSON.stringify(pedido))
      .query(`DELETE FROM FinLivroBlocos WHERE LoteId = @id AND Tipo = 'CHEGADA';
              DELETE FROM FinBlocos WHERE LoteId = @id AND (PrimeiraFolha < @p OR UltimaFolha > @u);
              UPDATE FinBlocos SET ChegouEm = NULL WHERE LoteId = @id AND ChegouEm IS NOT NULL;
              INSERT INTO FinBlocos (LoteId, Numero, PrimeiraFolha, UltimaFolha)
              SELECT @id, j.numero, j.primeiraFolha, j.ultimaFolha FROM ${BLOCOS_JSON} WHERE NOT EXISTS (SELECT 1 FROM FinBlocos b WHERE b.Numero = j.numero);`);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinLotesGrafica", registroId: id, acao: "FIN_LOTE_CHEGADA_DESFEITA", usuarioId: por,
      dadosAntes: { chegadas: chegadas.map((c) => ({ faixas: c.Observacao || null, blocos: Number(c.Quantidade || 0), data: iso(c.DataRegistro) })), blocosQueChegaram: Number(presos.Chegaram || 0) },
      dadosDepois: { esperando: n } });
    ok = true;
    return { sucesso: true, blocos: n, mensagem: `Chegada desfeita: os ${milhar(n)} blocos do lote ${lote.Serie} voltaram a esperar a gráfica.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

// Os lotes da gráfica (só a Tesouraria Geral, a r27 "Os lotes"): de cada um, o pedido, os blocos criados (chegaram), os que esperam a gráfica, os
// pulados (o pedido menos os blocos que existem dentro dele), os entregues e a faixa de verdade (o que veio fora do pedido entra nela). O próximo lote
// começa depois da maior folha de todas (o pedido ou o que veio). Com `id`, o lote (o desenho "depois de confirmar" da r28): os trechos seguidos de
// blocos (as ilhas), os dois primeiros e os dois últimos blocos de cada trecho, com onde estão, e a trilha (o cadastro, as chegadas e as chegadas desfeitas).
const LINHA_DO_LOTE = `
  SELECT l.LoteId, l.Serie, l.PrimeiraFolha, l.UltimaFolha, l.FolhasPorBloco, x.Criados, x.Esperando, x.Entregues, x.Menor, x.Maior,
         (SELECT COUNT(*) FROM FinBlocos p WHERE p.LoteId = l.LoteId AND p.PrimeiraFolha >= l.PrimeiraFolha AND p.UltimaFolha <= l.UltimaFolha) AS NoPedido, ${JA_ESTAVAM} AS JaEstavam,
         (SELECT COUNT(*) FROM FinLivroBlocos c WHERE c.LoteId = l.LoteId AND c.Tipo = 'CHEGADA') AS Chegadas,
         ${DIA_BRASILIA("l.CriadoEm")} AS Cadastro
  FROM FinLotesGrafica l
  -- Criados: os blocos que chegaram (os que vieram de verdade, r28); Esperando: os que existem e ainda não chegaram. O NoPedido fica fora do
  -- OUTER APPLY: uma soma com a coluna de fora (l) e a de dentro (b) juntas é recusada pelo SQL Server (erro 8124, visto no e2e-155)
  OUTER APPLY (SELECT SUM(CASE WHEN b.ChegouEm IS NOT NULL THEN 1 ELSE 0 END) AS Criados, SUM(CASE WHEN b.ChegouEm IS NULL THEN 1 ELSE 0 END) AS Esperando,
                      SUM(CASE WHEN b.Situacao <> 'NA_GERAL' THEN 1 ELSE 0 END) AS Entregues, MIN(b.PrimeiraFolha) AS Menor, MAX(b.UltimaFolha) AS Maior
               FROM FinBlocos b WHERE b.LoteId = l.LoteId) x`;
const loteDaLinha = (l) => {
  const pedidos = (Number(l.UltimaFolha) - Number(l.PrimeiraFolha) + 1) / Number(l.FolhasPorBloco);
  return { id: Number(l.LoteId), serie: Number(l.Serie), primeiraFolha: Number(l.PrimeiraFolha), ultimaFolha: Number(l.UltimaFolha), pedidos,
    criados: Number(l.Criados || 0), ...regra.faltaNoPedido({ pedidos, chegaram: l.Criados, esperando: l.Esperando, noPedido: l.NoPedido, jaEstavam: l.JaEstavam }), jaEstavam: Number(l.JaEstavam || 0), entregues: Number(l.Entregues || 0),
    menorFolha: Math.min(Number(l.PrimeiraFolha), Number(l.Menor || l.PrimeiraFolha)), maiorFolha: Math.max(Number(l.UltimaFolha), Number(l.Maior || 0)), chegadas: Number(l.Chegadas || 0),
    cadastro: l.Cadastro ? String(l.Cadastro) : null };
};
async function lotesDaGrafica(pool, { loteId }) {
  const proxima = async () => Number((await pool.request().query(`
    SELECT ISNULL((SELECT MAX(v) FROM (VALUES ((SELECT MAX(UltimaFolha) FROM FinLotesGrafica)), ((SELECT MAX(UltimaFolha) FROM FinBlocos))) m(v)), 0) + 1 AS ProximaFolha`)).recordset[0].ProximaFolha);
  if (loteId === undefined) {
    const lotes = (await pool.request().query(`${LINHA_DO_LOTE} ORDER BY l.LoteId DESC OFFSET 0 ROWS FETCH NEXT 50 ROWS ONLY`)).recordset.map(loteDaLinha);
    return { sucesso: true, lotes, proximaFolha: await proxima() };
  }
  const id = inteiroPositivo(loteId);
  if (!id) return { sucesso: false, naoExiste: true };
  const l = (await pool.request().input("id", sql.Int, id).query(`${LINHA_DO_LOTE} WHERE l.LoteId = @id`)).recordset[0];
  if (!l) return { sucesso: false, naoExiste: true };
  // as ilhas: os blocos seguidos, separados pelo que chegou e pelo que espera (o número menos a posição é igual dentro de um trecho seguido)
  const ILHA = `WITH b AS (
      SELECT b.Numero, b.PrimeiraFolha, b.UltimaFolha, b.Situacao, b.CongregacaoId, CASE WHEN b.ChegouEm IS NULL THEN 0 ELSE 1 END AS Chegou,
             b.Numero - ROW_NUMBER() OVER (PARTITION BY CASE WHEN b.ChegouEm IS NULL THEN 0 ELSE 1 END ORDER BY b.Numero) AS Ilha
      FROM FinBlocos b WHERE b.LoteId = @id)`;
  const r = await pool.request().input("id", sql.Int, id).query(`
    ${ILHA}
    SELECT MIN(b.PrimeiraFolha) AS De, MAX(b.UltimaFolha) AS Ate, MAX(b.Chegou) AS Chegou FROM b GROUP BY b.Chegou, b.Ilha ORDER BY MIN(b.Numero);
    ${ILHA},
    p AS (SELECT b.*, ROW_NUMBER() OVER (PARTITION BY b.Chegou, b.Ilha ORDER BY b.Numero) AS DoComeco,
                 ROW_NUMBER() OVER (PARTITION BY b.Chegou, b.Ilha ORDER BY b.Numero DESC) AS DoFim FROM b)
    SELECT p.Numero, p.PrimeiraFolha, p.UltimaFolha, p.Situacao, c.Nome AS Congregacao FROM p LEFT JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId
    WHERE p.DoComeco <= 2 OR p.DoFim <= 2 ORDER BY p.Numero;
    SELECT lb.Tipo, lb.Quantidade, lb.RegistradoEm, lb.Observacao, rp.Nome AS Por FROM FinLivroBlocos lb LEFT JOIN MembroReferencia rp ON rp.MembroId = lb.RegistradoPor
    WHERE lb.LoteId = @id AND lb.Tipo IN ('CADASTRO', 'CHEGADA') ORDER BY lb.RegistroId;
    SELECT a.DataHora, a.DadosAntes, rp.Nome AS Por FROM AuditLog a LEFT JOIN MembroReferencia rp ON rp.MembroId = a.UsuarioId
    WHERE a.Tabela = N'FinLotesGrafica' AND a.RegistroId = @id AND a.Acao = N'FIN_LOTE_CHEGADA_DESFEITA' ORDER BY a.AuditId;
    SELECT b.Numero, b.PrimeiraFolha, b.UltimaFolha, b.Situacao, c.Nome AS Congregacao
    FROM FinBlocos b JOIN FinLotesGrafica l ON b.PrimeiraFolha BETWEEN l.PrimeiraFolha AND l.UltimaFolha + l.UltimaFolha - l.PrimeiraFolha LEFT JOIN Congregacoes c ON c.CongregacaoId = b.CongregacaoId
    WHERE l.LoteId = @id AND b.LoteId IS NULL ORDER BY b.Numero`);
  const [ilhas, borda, livro, desfeitas, semLote] = r.recordsets;
  const SITUACAO = { NA_GERAL: "na-geral", ENTREGUE: "entregue", DEVOLVIDO: "devolvido" };
  const blocoComLugar = (b) => ({ numero: Number(b.Numero), primeiraFolha: Number(b.PrimeiraFolha), ultimaFolha: Number(b.UltimaFolha),
    situacao: SITUACAO[b.Situacao] || "na-geral", congregacao: b.Congregacao || null });
  const quando = (d) => (d ? new Date(d).toISOString() : null);
  // a trilha: o cadastro e as chegadas do livro e, na hora em que aconteceu, cada chegada desfeita (o m8 da reconferência: o desfazer tira a linha
  // da chegada do livro; a auditoria guarda quem desfez e as faixas que saíram)
  const trilha = [
    ...livro.map((x) => ({ tipo: String(x.Tipo).toLowerCase(), quantidade: x.Quantidade == null ? null : Number(x.Quantidade), quando: quando(x.RegistradoEm),
      por: x.Por || "", faixas: x.Observacao || null })),
    ...desfeitas.map((a) => {
      let antes = {};
      try { antes = JSON.parse(a.DadosAntes || "{}") || {}; } catch { antes = {}; }
      const faixas = (Array.isArray(antes.chegadas) ? antes.chegadas : []).map((c) => c && c.faixas).filter((f) => typeof f === "string" && f);
      return { tipo: "desfeita", quantidade: Number(antes.blocosQueChegaram || 0), quando: quando(a.DataHora), por: a.Por || "", faixas: faixas.length ? faixas.join("; ") : null };
    })
  ].sort((a, b) => String(a.quando).localeCompare(String(b.quando)));
  return {
    sucesso: true, lote: loteDaLinha(l), proximaFolha: await proxima(),
    ilhas: ilhas.map((i) => ({ primeiraFolha: Number(i.De), ultimaFolha: Number(i.Ate), chegou: Number(i.Chegou) === 1 })),
    borda: borda.map(blocoComLugar),
    // #316: os que já estavam com as congregações, no pedido e logo depois dele (até onde a chegada pode ir: regra.travaDoPedido)
    jaEstavam: semLote.map(blocoComLugar),
    trilha
  };
}

// A liderança da congregação hoje (quem pode receber ou devolver o bloco), pela Estrutura e pelo cadastro antigo (shared/quemTemOCargo.js, a #238): a
// mesma lista no rastreio da entrada e no "Entregue a" da saída, e a mesma conferência quando a saída ou a entrada se grava (pessoaNaLista).
async function liderancaDaCongregacao(pool, congregacaoId) {
  return (await quemTemOCargo(pool.request(), { lugarId: congregacaoId })).map(({ membroId, nome, papel }) => ({ membroId, nome, papel }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

// A pessoa escolhida na saída ou na entrada é uma das que a tela oferece: o nome escrito, sempre; a matrícula, só se é da liderança ativa da
// congregação (na entrada também quem levou o bloco). Conferida dentro da transação (a linha do bloco está travada: nada de outra conexão) e só
// depois de achar o bloco, com a mesma recusa para a matrícula de fora da lista e para a que não existe (nada diz se a pessoa existe).
async function pessoaNaLista(t, { membroId, congregacaoId, quemLevou = null }) {
  if (membroId === null || (quemLevou !== null && membroId === quemLevou)) return true;
  return (await quemTemOCargo(pedidoNaTransacao(t), { lugarId: congregacaoId, membroId })).length > 0;
}
const PESSOA_NAO_CONFERE = "A pessoa escolhida não confere.";

// Para o "Registrar saída" da r30 (só a Tesouraria Geral): sem congregação, as congregações ATIVAS em ordem de nome, com a área de cada uma (a
// frase do "Levado pela área"); com ela, a congregação e a liderança dela (a lista do "Entregue a"). A inativa e a que não existe: a mesma resposta.
async function paraSaida(pool, { congregacaoId }) {
  const pedido = pool.request();
  if (congregacaoId) pedido.input("c", sql.Int, congregacaoId);
  const congregacoes = (await pedido.query(`
    SELECT c.CongregacaoId, c.Nome, a.Nome AS Area FROM Congregacoes c LEFT JOIN Areas a ON a.AreaId = c.AreaId
    WHERE c.Ativa = 1 ${congregacaoId ? "AND c.CongregacaoId = @c" : ""} ORDER BY ${ordemPorNumero("c")}, c.CongregacaoId`)).recordset
    .map((c) => ({ id: Number(c.CongregacaoId), nome: c.Nome, area: c.Area || null }));
  if (!congregacaoId) return { sucesso: true, congregacoes };
  if (!congregacoes.length) return { naoExiste: true };
  return { sucesso: true, congregacao: congregacoes[0], pessoas: await liderancaDaCongregacao(pool, congregacaoId) };
}

// A saída (só a Tesouraria Geral): o bloco que chegou e está na Geral é entregue a alguém de uma congregação. A área pode levar, mas o bloco nunca
// fica com ela: fica registrado como "levado pela área" e passa a ser da congregação. Regra de 24/11/2026 com o detalhe da r30: o bloco que voltou
// em parte sai de novo SÓ com as folhas livres, pela primeira em branco da devolução, e a data não vem antes da volta; a saída guarda a faixa.
async function entregar(pool, { primeiraFolha, folha, congregacaoId, pessoa, levadoPelaArea, data, por }) {
  const pf = inteiroPositivo(primeiraFolha), cong = inteiroPositivo(congregacaoId);
  if (!pf) return { sucesso: false, mensagem: "Informe a primeira folha do bloco." };
  const digitada = regra.folhaDigitada(folha);
  if (digitada.erro) return { sucesso: false, mensagem: digitada.erro };
  if (!cong) return { sucesso: false, mensagem: "Escolha a congregação." };
  const p = regra.pessoaDoLivro(pessoa, "Escolha quem recebeu o bloco.");
  if (p.erro) return { sucesso: false, mensagem: p.erro };
  const { membroId, nome } = p;
  // "levado pela área": sim ou não; o texto "true" ou outro valor não vira "não" calado (revisão M5)
  const area = regra.levadoPelaArea(levadoPelaArea);
  if (area === null) return { sucesso: false, mensagem: "Diga se o bloco foi levado pela área (sim ou não)." };
  const dia = data == null || data === "" ? hojeBrasilia() : data;
  if (!dataValida(dia)) return { sucesso: false, mensagem: "A data da entrega não confere." };
  if (dia > hojeBrasilia()) return { sucesso: false, mensagem: "Depois de hoje: confira a data." };
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const c = (await pedidoNaTransacao(t).input("c", sql.Int, cong).query(`SELECT Nome, Ativa FROM Congregacoes WHERE CongregacaoId = @c`)).recordset[0];
    if (!c) return { sucesso: false, mensagem: "Escolha a congregação." };
    if (!c.Ativa) return { sucesso: false, mensagem: `A congregação ${c.Nome} não está ativa: o bloco só sai para congregação ativa.` };   // revisão M3
    // como na exceção da folha: acha o bloco sem trava e trava só a linha dele, pela chave (travar a faixa do índice dava impasse; a exceção, o
    // desfazer e a devolução travam a mesma linha antes de mexer nas folhas; a última volta do bloco só se lê depois da trava)
    const achado = (await pedidoNaTransacao(t).input("pf", sql.Int, pf)
      .query(`SELECT TOP 1 BlocoId FROM FinBlocos WHERE PrimeiraFolha <= @pf AND UltimaFolha >= @pf ORDER BY PrimeiraFolha DESC`)).recordset[0];
    const b = achado && (await pedidoNaTransacao(t).input("id", sql.Int, achado.BlocoId).query(`
      SELECT BlocoId, Numero, PrimeiraFolha, UltimaFolha, Situacao, ChegouEm, EntregueEm, DevolvidoEm FROM FinBlocos WITH (UPDLOCK, ROWLOCK) WHERE BlocoId = @id`)).recordset[0];
    const naoComeca = { sucesso: false, mensagem: `Não há bloco que comece na folha ${milhar(pf)}.` };
    if (!b) return naoComeca;
    // a folha digitada tem de ser deste bloco (a tela com a resposta de um número anterior gravaria o bloco errado: portão da parte 2, I1)
    const fora = regra.folhaForaDoBloco(digitada.folha, { numero: b.Numero, primeiraFolha: b.PrimeiraFolha, ultimaFolha: b.UltimaFolha });
    if (fora) return { sucesso: false, mensagem: fora };
    const volta = (await pedidoNaTransacao(t).input("id", sql.Int, b.BlocoId).query(`
      SELECT TOP 1 Parcial, PrimeiraFolha, DataRegistro FROM FinLivroBlocos WHERE Tipo = 'ENTRADA' AND BlocoId = @id ORDER BY RegistroId DESC`)).recordset[0];
    // por onde o bloco sai: o que voltou em parte, só pela primeira em branco da devolução (as folhas antes dela são da entrega anterior); o que
    // nunca saiu, pela primeira folha; o entregue ou devolvido, pela primeira folha ou por onde saiu da última vez (para a recusa certa)
    const voltouParcial = b.Situacao === "NA_GERAL" && !!volta && volta.Parcial === true;
    if (voltouParcial) {
      if (pf !== Number(volta.PrimeiraFolha)) return { sucesso: false, mensagem: `O bloco ${regra.faixaDoBloco(b.Numero)} volta a sair pela folha ${milhar(volta.PrimeiraFolha)}, a primeira livre.` };
    } else {
      const saiuPor = b.Situacao === "NA_GERAL" ? null : ((await ultimaSaida(t, b.BlocoId)) || {}).primeiraFolha;
      if (pf !== Number(b.PrimeiraFolha) && pf !== saiuPor) return naoComeca;
    }
    // os textos da r30: o devolvido voltou completo (o parcial fica na Geral); o entregue há pouco é a corrida de duas pessoas registrando a mesma
    // saída (409); o entregue há mais tempo diz com quem está e desde quando (portão da parte 2, M3)
    if (b.Situacao === "DEVOLVIDO") return { sucesso: false, mensagem: `O bloco ${regra.faixaDoBloco(b.Numero)} voltou completo em ${dataBr(b.DevolvidoEm)}: não tem folha livre para sair.` };
    if (b.Situacao !== "NA_GERAL") {
      const s = (await pedidoNaTransacao(t).input("id", sql.Int, b.BlocoId).query(`
        SELECT TOP 1 c.Nome AS Congregacao, DATEDIFF(MINUTE, s.RegistradoEm, SYSUTCDATETIME()) AS Minutos
        FROM FinLivroBlocos s LEFT JOIN Congregacoes c ON c.CongregacaoId = s.CongregacaoId
        WHERE s.Tipo = 'SAIDA' AND s.BlocoId = @id ORDER BY s.RegistroId DESC`)).recordset[0];
      const recusa = regra.recusaDaSaidaEntregue({ numero: b.Numero, congregacao: s ? s.Congregacao : "uma congregação", entregueEm: iso(b.EntregueEm),
        minutosDesdeASaida: s ? Number(s.Minutos) : null });
      return recusa.conflito ? MUDOU(recusa.mensagem) : { sucesso: false, mensagem: recusa.mensagem };
    }
    if (!b.ChegouEm) return { sucesso: false, mensagem: `O bloco ${regra.faixaDoBloco(b.Numero)} ainda não chegou da gráfica.` };
    // a entrega não vem antes da chegada da gráfica (revisão M2; a devolução já confere a data contra a entrega) nem antes da volta do bloco (r30)
    if (dia < iso(b.ChegouEm)) return { sucesso: false, mensagem: `Antes da chegada do bloco (${dataBr(b.ChegouEm)}).` };
    if (voltouParcial && dia < iso(volta.DataRegistro)) return { sucesso: false, mensagem: `Antes da volta do bloco (${dataBr(volta.DataRegistro)}).` };
    // quem recebeu: o nome escrito ou alguém da liderança da congregação (a lista do "Entregue a"), por último (revisão de fora, S1)
    if (!(await pessoaNaLista(t, { membroId, congregacaoId: cong }))) return { sucesso: false, mensagem: PESSOA_NAO_CONFERE };
    await pedidoNaTransacao(t).input("id", sql.Int, b.BlocoId).input("c", sql.Int, cong).input("d", sql.Date, dia)
      .query(`UPDATE FinBlocos SET Situacao = 'ENTREGUE', CongregacaoId = @c, EntregueEm = @d WHERE BlocoId = @id AND Situacao = 'NA_GERAL'`);
    const inicio = voltouParcial ? Number(volta.PrimeiraFolha) : Number(b.PrimeiraFolha);
    const ultima = Number(b.UltimaFolha);
    const reg = (await pedidoNaTransacao(t).input("id", sql.Int, b.BlocoId).input("c", sql.Int, cong).input("m", sql.Int, membroId).input("n", sql.NVarChar(200), nome)
      .input("area", sql.Bit, area).input("d", sql.Date, dia).input("por", sql.Int, por).input("de", sql.Int, inicio).input("ate", sql.Int, ultima)
      .input("bp", sql.Int, Number(b.PrimeiraFolha))
      .query(`INSERT INTO FinLivroBlocos (Tipo, BlocoId, CongregacaoId, PessoaMembroId, PessoaNome, LevadoPelaArea, DataRegistro, RegistradoPor, PrimeiraFolha, UltimaFolha, BlocoPrimeiraFolha)
              OUTPUT INSERTED.RegistroId VALUES ('SAIDA', @id, @c, @m, @n, @area, @d, @por, @de, @ate, @bp)`)).recordset[0].RegistroId;
    await registrarAuditoriaNaTransacao(t, { tabela: "FinBlocos", registroId: b.BlocoId, acao: "FIN_BLOCO_ENTREGUE", usuarioId: por,
      dadosDepois: { congregacaoId: cong, livro: reg, levadoPelaArea: area, primeiraFolha: inicio, ultimaFolha: ultima } });
    ok = true;
    const faixa = inicio === Number(b.PrimeiraFolha) ? "" : ` (folhas ${milhar(inicio)} a ${milhar(ultima)})`;
    return { sucesso: true, mensagem: `Bloco ${regra.faixaDoBloco(b.Numero)}${faixa} entregue a ${c.Nome}. Está no livro.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

// ---- #316 (29/12/2026): os blocos que já estavam com as congregações ----
// A Tesouraria Geral registra vários de uma vez, na ordem que quiser, por um recibo de cada um, sem lote nem chegada. Cada bloco nasce entregue (ou
// sai da Geral, se é de um lote que já chegou e nunca saiu), com uma saída no livro marcada JaEstava, que começa no próximo recibo em branco: tudo o
// que lê as entregas (o lançamento, a devolução, as contas) já parte dela. Os recibos de antes foram usados antes do sistema e não ganham linha em
// FinFolhas. Tudo ou nada: a recusa diz a posição da linha errada (`linha`). A trava dos lotes: nenhum lote cria o mesmo bloco ao mesmo tempo.
async function registrarJaEntregues(pool, { congregacaoId, pessoa, linhas, por }) {
  const cong = inteiroPositivo(congregacaoId);
  if (!cong) return { sucesso: false, mensagem: "Escolha a congregação." };
  const p = regra.pessoaDoLivro(pessoa, "Escolha quem está com os blocos.");
  if (p.erro) return { sucesso: false, mensagem: p.erro };
  const v = regra.blocosJaEntregues(linhas);
  if (v.erro) return { sucesso: false, linha: v.linha, mensagem: v.erro };
  const { blocos } = v, dia = hojeBrasilia(), json = JSON.stringify(blocos);
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    if (!(await obterTrava(() => pedidoNaTransacao(t), "fin_lotes_grafica", 10000))) return MUDOU("Outro registro de blocos está em andamento. Tente de novo.");
    const c = (await pedidoNaTransacao(t).input("c", sql.Int, cong).query(`SELECT Nome, Ativa FROM Congregacoes WHERE CongregacaoId = @c`)).recordset[0];
    if (!c) return { sucesso: false, mensagem: "Escolha a congregação." };
    if (!c.Ativa) return { sucesso: false, mensagem: `A congregação ${c.Nome} não está ativa.` };
    if (!(await pessoaNaLista(t, { membroId: p.membroId, congregacaoId: cong }))) return { sucesso: false, mensagem: PESSOA_NAO_CONFERE };
    // os que já existem, travados um a um pela chave (como a entrega e a devolução), na ordem
    const existem = (await pedidoNaTransacao(t).input("blocos", sql.NVarChar(sql.MAX), json)
      .query(`SELECT b.BlocoId, b.Numero FROM ${BLOCOS_JSON} JOIN FinBlocos b ON b.Numero = j.numero ORDER BY b.BlocoId`)).recordset;
    const recusas = [];
    for (const { BlocoId, Numero } of existem) {
      const b = (await pedidoNaTransacao(t).input("id", sql.Int, BlocoId).query(`
        SELECT b.PrimeiraFolha, b.UltimaFolha, b.Situacao, b.ChegouEm, b.EntregueEm, c.Nome AS Congregacao,
               CASE WHEN EXISTS (SELECT 1 FROM FinLivroBlocos s WHERE s.Tipo = 'SAIDA' AND s.BlocoId = b.BlocoId) THEN 1 ELSE 0 END AS JaSaiu
        FROM FinBlocos b WITH (UPDLOCK, ROWLOCK) LEFT JOIN Congregacoes c ON c.CongregacaoId = b.CongregacaoId WHERE b.BlocoId = @id`)).recordset[0];
      const mensagem = regra.recusaDoJaEntregue({ primeiraFolha: Number(b.PrimeiraFolha), ultimaFolha: Number(b.UltimaFolha), situacao: b.Situacao, congregacao: b.Congregacao,
        entregueEm: iso(b.EntregueEm), chegou: !!b.ChegouEm, jaSaiu: Number(b.JaSaiu) === 1 });
      if (mensagem) recusas.push({ sucesso: false, linha: blocos.find((x) => x.numero === Number(Numero)).linha, mensagem });
    }
    if (recusas.length) return recusas.sort((a, b) => a.linha - b.linha)[0];
    const livro = (await pedidoNaTransacao(t).input("blocos", sql.NVarChar(sql.MAX), json).input("c", sql.Int, cong).input("m", sql.Int, p.membroId)
      .input("n", sql.NVarChar(200), p.nome).input("d", sql.Date, dia).input("por", sql.Int, por).query(`
      UPDATE b SET b.Situacao = 'ENTREGUE', b.CongregacaoId = @c, b.EntregueEm = @d FROM FinBlocos b JOIN ${BLOCOS_JSON} ON j.numero = b.Numero;
      INSERT INTO FinBlocos (Numero, PrimeiraFolha, UltimaFolha, Situacao, CongregacaoId, ChegouEm, EntregueEm)
      SELECT j.numero, j.primeiraFolha, j.ultimaFolha, 'ENTREGUE', @c, @d, @d FROM ${BLOCOS_JSON} WHERE NOT EXISTS (SELECT 1 FROM FinBlocos b WHERE b.Numero = j.numero);
      INSERT INTO FinLivroBlocos (Tipo, BlocoId, CongregacaoId, PessoaMembroId, PessoaNome, DataRegistro, RegistradoPor, PrimeiraFolha, UltimaFolha, BlocoPrimeiraFolha, JaEstava)
      OUTPUT INSERTED.RegistroId, INSERTED.BlocoId, INSERTED.PrimeiraFolha, INSERTED.UltimaFolha
      SELECT 'SAIDA', b.BlocoId, @c, @m, @n, @d, @por, i.inicio, b.UltimaFolha, b.PrimeiraFolha, 1
      FROM OPENJSON(@blocos) WITH (numero INT '$.numero', inicio INT '$.inicio', linha INT '$.linha') i JOIN FinBlocos b ON b.Numero = i.numero ORDER BY i.linha`)).recordset;
    await registrarAuditoriaEmLoteNaTransacao(t, "FinBlocos", livro.map((l) => ({ registroId: Number(l.BlocoId), acao: "FIN_BLOCO_JA_ENTREGUE", usuarioId: por,
      dadosDepois: { congregacaoId: cong, livro: Number(l.RegistroId), primeiraFolha: Number(l.PrimeiraFolha), ultimaFolha: Number(l.UltimaFolha) } })));
    ok = true;
    return { sucesso: true, blocos: livro.length, mensagem: `${livro.length === 1 ? "1 bloco registrado" : `${livro.length} blocos registrados`} com ${c.Nome}. Está no livro.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

// O registro errado se corrige enquanto nada foi lançado: o bloco está com a congregação, na entrega do registro, sem folha, lançamento nem Pix
const SEM_USO = `NOT EXISTS (SELECT 1 FROM FinFolhas f WHERE f.BlocoId = b.BlocoId) AND NOT EXISTS (SELECT 1 FROM FinFolhasDesfeitas d WHERE d.BlocoId = b.BlocoId)
  AND NOT EXISTS (SELECT 1 FROM FinLancamentos n WHERE n.BlocoId = b.BlocoId) AND NOT EXISTS (SELECT 1 FROM FinDizimosDigitais z WHERE z.BlocoId = b.BlocoId)`;
const ENTREGA_ATUAL = "OUTER APPLY (SELECT TOP 1 s.RegistroId, s.PrimeiraFolha, s.JaEstava, s.PessoaMembroId, s.PessoaNome FROM FinLivroBlocos s WHERE s.Tipo = 'SAIDA' AND s.BlocoId = b.BlocoId ORDER BY s.RegistroId DESC) s";

// Os blocos que a congregação tem agora no sistema (a conferência com o papel, ao lado do registro)
async function blocosDaCongregacao(pool, { congregacaoId }) {
  const r = await pool.request().input("c", sql.Int, congregacaoId).query(`
    SELECT CongregacaoId, Nome FROM Congregacoes WHERE CongregacaoId = @c;
    SELECT b.BlocoId, b.PrimeiraFolha, b.UltimaFolha, b.EntregueEm, s.PrimeiraFolha AS Inicio, s.JaEstava, COALESCE(m.Nome, s.PessoaNome) AS Pessoa,
           CASE WHEN s.JaEstava = 1 AND ${SEM_USO} THEN 1 ELSE 0 END AS Corrigivel
    FROM FinBlocos b ${ENTREGA_ATUAL} LEFT JOIN MembroReferencia m ON m.MembroId = s.PessoaMembroId
    WHERE b.CongregacaoId = @c AND b.Situacao = 'ENTREGUE' ORDER BY b.PrimeiraFolha`);
  const [[c], blocos] = r.recordsets;
  if (!c) return { naoExiste: true };
  return {
    sucesso: true, congregacao: { id: Number(c.CongregacaoId), nome: c.Nome },
    blocos: blocos.map((b) => ({ id: Number(b.BlocoId), primeiraFolha: Number(b.PrimeiraFolha), ultimaFolha: Number(b.UltimaFolha), inicio: Number(b.Inicio),
      jaEstava: b.JaEstava === true, pessoa: b.Pessoa || "", entregueEm: iso(b.EntregueEm), corrigivel: Number(b.Corrigivel) === 1 }))
  };
}

// Corrigir: o registro sai com o motivo (a auditoria guarda o que ele dizia) e se faz de novo com os números certos. O bloco sem lote deixa de
// existir; o de um lote volta para a Tesouraria Geral.
async function corrigirJaEntregue(pool, { blocoId, motivo, por }) {
  const m = regra.lerMotivo(motivo, "Escreva o motivo da correção.");
  if (m.erro) return { sucesso: false, mensagem: m.erro };
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    if (!(await obterTrava(() => pedidoNaTransacao(t), "fin_lotes_grafica", 10000))) return MUDOU("Outro registro de blocos está em andamento. Tente de novo.");
    const preso = (await pedidoNaTransacao(t).input("id", sql.Int, blocoId).query(`SELECT BlocoId FROM FinBlocos WITH (UPDLOCK, ROWLOCK) WHERE BlocoId = @id`)).recordset[0];
    if (!preso) return { sucesso: false, naoExiste: true };
    const b = (await pedidoNaTransacao(t).input("id", sql.Int, blocoId).query(`
      SELECT b.LoteId, b.PrimeiraFolha, b.UltimaFolha, b.Situacao, b.CongregacaoId, s.RegistroId, s.PrimeiraFolha AS Inicio, s.JaEstava, s.PessoaMembroId, s.PessoaNome,
             CASE WHEN ${SEM_USO} THEN 1 ELSE 0 END AS SemUso
      FROM FinBlocos b ${ENTREGA_ATUAL} WHERE b.BlocoId = @id`)).recordset[0];
    const bloco = `O bloco ${milhar(b.PrimeiraFolha)} a ${milhar(b.UltimaFolha)}`;
    if (b.Situacao !== "ENTREGUE" || b.JaEstava !== true) return { sucesso: false, mensagem: `${bloco} não está registrado como “já estava na congregação”: aqui não há o que corrigir.` };
    if (Number(b.SemUso) !== 1) return { sucesso: false, mensagem: `${bloco} já tem recibo lançado, marcado ou ligado a um Pix no sistema: o registro não se corrige mais.` };
    await pedidoNaTransacao(t).input("id", sql.Int, blocoId).input("s", sql.Int, b.RegistroId).query(`DELETE FROM FinLivroBlocos WHERE RegistroId = @s; ${b.LoteId === null
      ? "DELETE FROM FinBlocos WHERE BlocoId = @id" : "UPDATE FinBlocos SET Situacao = 'NA_GERAL', CongregacaoId = NULL, EntregueEm = NULL WHERE BlocoId = @id"}`);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinBlocos", registroId: blocoId, acao: "FIN_BLOCO_JA_ENTREGUE_CORRIGIDO", usuarioId: por,
      dadosAntes: { congregacaoId: Number(b.CongregacaoId), livro: Number(b.RegistroId), primeiraFolha: Number(b.Inicio), ultimaFolha: Number(b.UltimaFolha), pessoaMembroId: b.PessoaMembroId, comNomeDigitado: !!b.PessoaNome },
      dadosDepois: { motivo: m.motivo } });
    ok = true;
    return { sucesso: true, mensagem: `O registro do bloco ${milhar(b.PrimeiraFolha)} a ${milhar(b.UltimaFolha)} saiu. Registre de novo com os números certos.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

// A recusa da folha usada antes do sistema (ou ""): a do bloco que já estava com a congregação `congregacaoId`, antes do recibo em que o sistema começou
async function recusaUsadaAntes(pedido, { folha, congregacaoId }) {
  const s = (await pedido.input("uaf", sql.Int, folha).input("uac", sql.Int, congregacaoId).query(`
    SELECT TOP 1 s.PrimeiraFolha FROM FinBlocos b JOIN FinLivroBlocos s ON s.BlocoId = b.BlocoId AND s.JaEstava = 1
    WHERE s.CongregacaoId = @uac AND b.PrimeiraFolha <= @uaf AND s.PrimeiraFolha > @uaf ORDER BY b.PrimeiraFolha DESC`)).recordset[0];
  return s ? regra.mensagemUsadaAntes(folha, Number(s.PrimeiraFolha)) : "";
}

// ---- incremento 2 (22/11/2026): as folhas de um bloco, a exceção da folha, o livro, o rastreio e a devolução ----

// A última volta do bloco à Tesouraria Geral (a r30): de que congregação, em que dia e quantas folhas a entrega usou. "Usadas" é a faixa da entrega
// até a folha antes da primeira em branco (as 35 do 1.288: as com destino e as que ficaram sem destino com a congregação), nunca só as com destino.
async function ultimaVolta(pool, blocoId) {
  const v = (await pool.request().input("b", sql.Int, blocoId).query(`
    SELECT TOP 1 c.Nome AS Congregacao, e.DataRegistro, e.Parcial, e.PrimeiraFolha AS Branco, s.PrimeiraFolha AS EntregaDe, b.UltimaFolha
    FROM FinLivroBlocos e
    JOIN FinLivroBlocos s ON s.RegistroId = e.SaidaId
    JOIN FinBlocos b ON b.BlocoId = e.BlocoId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = e.CongregacaoId
    WHERE e.Tipo = 'ENTRADA' AND e.BlocoId = @b ORDER BY e.RegistroId DESC`)).recordset[0];
  if (!v) return null;
  const ate = v.Parcial === true ? Number(v.Branco) - 1 : Number(v.UltimaFolha);
  return { congregacao: v.Congregacao || "", data: iso(v.DataRegistro), usadas: ate - Number(v.EntregaDe) + 1 };
}

const blocoDaLinha = (l) => ({
  id: Number(l.BlocoId), numero: Number(l.Numero), primeiraFolha: Number(l.PrimeiraFolha), ultimaFolha: Number(l.UltimaFolha),
  congregacao: l.CongregacaoId ? { id: Number(l.CongregacaoId), nome: l.Congregacao } : null,
  situacao: regra.situacaoDoBloco(l.Situacao, Number(l.UsadasDaEntrega ?? l.Usadas ?? 0)), entregueEm: iso(l.EntregueEm), devolvidoEm: iso(l.DevolvidoEm)
});

// As folhas de um bloco (a grade das 50 e o formulário da exceção). A Geral vê o bloco como está agora: os que já saíram (entregues ou devolvidos)
// e, pedido pelo número, o que voltou em parte e está com ela. A área e a congregação veem as ENTREGAS às congregações do seu escopo (regra de
// 24/11/2026, com o detalhe da r30): de cada bloco, a última entrega que alcançam. Na entrega em curso (ou fechada pela devolução completa), as
// folhas até o fim do bloco; na que voltou em parte, só até a folha antes da primeira em branco: quem devolveu continua vendo as suas folhas, sem
// ver o que acontece com as livres depois. O cabeçalho e o seletor vêm da entrega vista (a congregação, a data da entrega e a da volta), nunca do
// bloco de agora. As folhas de uma entrega anterior aparecem só para consulta; a observação, só a de folha usada numa entrega a uma congregação que
// a pessoa alcança (a Geral vê todas). A entrega que voltou sem uso nenhum não tem folha para ver.
// `blocoId` vazio = a entrega em uso mais recente (senão a esperando, senão a última fechada). As opções do seletor "Bloco 1.401 · Vila Nova ▾":
// as em curso e as 50 fechadas mais novas. Fora do escopo e "não existe": a mesma resposta.
async function folhasDoBloco(pool, usuario, { geral, blocoId }) {
  const escopo = await escopoDaTela(pool, usuario, geral);
  const pedido = pool.request();
  if (blocoId) pedido.input("id", sql.Int, blocoId);
  let vistas;
  if (geral) {
    vistas = `
      SELECT b.BlocoId, b.Numero, b.PrimeiraFolha, b.UltimaFolha, b.Situacao, b.EntregueEm, b.DevolvidoEm, b.CongregacaoId, c.Nome AS Congregacao,
             fx.Inicio AS De, b.UltimaFolha AS Ate, vp.VoltouParcial AS Parcial, u.Usadas, ue.UsadasDaEntrega, CASE WHEN b.Situacao = 'DEVOLVIDO' THEN 1 ELSE 0 END AS Fechada
      FROM FinBlocos b
      LEFT JOIN Congregacoes c ON c.CongregacaoId = b.CongregacaoId
      ${FAIXA_ATUAL}
      WHERE b.Situacao IN ('ENTREGUE', 'DEVOLVIDO') OR vp.VoltouParcial = 1`;
  } else {
    const cond = await condicaoSqlEscopoCongregacao(pool, usuario, pedido, "s.CongregacaoId");
    if (cond === "") return blocoId ? { naoExiste: true } : { sucesso: true, bloco: null, folhas: [], comHistorico: [], opcoes: [], escopo };
    // a entrega fechada pela parcial vai até a folha antes da primeira em branco (a que voltou sem uso, com a primeira em branco na primeira
    // folha da entrega, fica de fora); a em curso e a fechada pela completa, até o fim do bloco
    vistas = `
      SELECT v.BlocoId, b.Numero, b.PrimeiraFolha, b.UltimaFolha, b.Situacao, v.EntregueEm, v.DevolvidoEm, v.CongregacaoId, v.Congregacao,
             v.De, x.Ate, v.Parcial, u.Usadas, u.Usadas - h.Herdadas AS UsadasDaEntrega, CASE WHEN v.EntradaId IS NULL THEN 0 ELSE 1 END AS Fechada
      FROM (
        SELECT s.BlocoId, s.RegistroId AS SaidaId, s.CongregacaoId, c.Nome AS Congregacao, s.PrimeiraFolha AS De, s.DataRegistro AS EntregueEm,
               e.RegistroId AS EntradaId, e.DataRegistro AS DevolvidoEm, e.Parcial, e.PrimeiraFolha AS Branco,
               ROW_NUMBER() OVER (PARTITION BY s.BlocoId ORDER BY s.RegistroId DESC) AS DaVez
        FROM FinLivroBlocos s
        JOIN Congregacoes c ON c.CongregacaoId = s.CongregacaoId
        LEFT JOIN FinLivroBlocos e ON e.Tipo = 'ENTRADA' AND e.SaidaId = s.RegistroId
        WHERE s.Tipo = 'SAIDA' AND (e.RegistroId IS NULL OR e.Parcial = 0 OR e.PrimeiraFolha > s.PrimeiraFolha) ${cond ? "AND " + cond : ""}
      ) v
      JOIN FinBlocos b ON b.BlocoId = v.BlocoId
      CROSS APPLY (SELECT CASE WHEN v.Parcial = 1 THEN v.Branco - 1 ELSE b.UltimaFolha END AS Ate) x
      CROSS APPLY (SELECT COUNT(*) AS Usadas FROM FinFolhas f WHERE f.BlocoId = v.BlocoId AND f.Folha BETWEEN v.De AND x.Ate) u
      CROSS APPLY (SELECT COUNT(*) AS Herdadas FROM FinFolhas f WHERE f.BlocoId = v.BlocoId AND f.Folha BETWEEN v.De AND x.Ate AND f.SaidaId < v.SaidaId) h
      WHERE v.DaVez = 1`;
  }
  const linhas = (await pedido.query(`
    WITH vistas AS (${vistas}),
    ordenadas AS (SELECT *, ROW_NUMBER() OVER (PARTITION BY Fechada ORDER BY DevolvidoEm DESC, Numero DESC) AS OrdemFechada FROM vistas)
    SELECT *, CASE WHEN ${blocoId ? "BlocoId = @id" : "1 = 0"} THEN 1 ELSE 0 END AS Pedido FROM ordenadas
    WHERE Fechada = 0 OR OrdemFechada <= 50 ${blocoId ? "OR BlocoId = @id" : ""}
    ORDER BY Fechada, CASE WHEN Fechada = 0 THEN Numero END, DevolvidoEm DESC, Numero DESC`)).recordset;
  const situacao = (l) => (Number(l.Fechada) ? "fechado" : regra.situacaoDoBloco(l.Situacao, Number(l.UsadasDaEntrega)));
  let escolhido;
  if (blocoId) {
    escolhido = linhas.find((l) => Number(l.Pedido) === 1);
    if (!escolhido) return { naoExiste: true };
  } else {
    const emCurso = linhas.filter((l) => !Number(l.Fechada) && l.Situacao === "ENTREGUE");
    const recente = (a, b) => String(iso(b.EntregueEm)).localeCompare(String(iso(a.EntregueEm))) || Number(b.Numero) - Number(a.Numero);
    escolhido = emCurso.filter((l) => Number(l.UsadasDaEntrega) > 0).sort(recente)[0] || emCurso.sort(recente)[0] || linhas.find((l) => Number(l.Fechada));
  }
  // o seletor da r30 (em todos os níveis): de cada bloco, a congregação (null = está com a Geral, depois de voltar em parte), a situação, a data da
  // entrega e a da volta, se a devolução foi parcial, a faixa vista e quantas folhas dela têm destino. Os textos ("38 com destino · 12 livres",
  // "recebido em 25/11 · 50 livres", "parcial: as 35 usadas, só consulta") a tela escreve.
  const opcoes = linhas.map((l) => ({
    id: Number(l.BlocoId), numero: Number(l.Numero), congregacao: l.Congregacao || null, situacao: situacao(l),
    entregueEm: iso(l.EntregueEm), devolvidoEm: iso(l.DevolvidoEm), parcial: Number(l.Parcial) === 1,
    faixa: { primeiraFolha: Number(l.De), ultimaFolha: Number(l.Ate) }, usadas: Number(l.Usadas)
  }));
  if (!escolhido) return { sucesso: true, bloco: null, folhas: [], comHistorico: [], opcoes, escopo };
  const f = await pool.request().input("b", sql.Int, escolhido.BlocoId).input("ate", sql.Int, Number(escolhido.Ate)).query(`
    SELECT f.Folha, f.Destino, f.Observacao, c.Nome AS CongregacaoDaEntrega
    FROM FinFolhas f
    LEFT JOIN FinLivroBlocos s ON s.RegistroId = f.SaidaId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = s.CongregacaoId
    WHERE f.BlocoId = @b AND f.Folha <= @ate ORDER BY f.Folha`);
  const de = Number(escolhido.De), ate = Number(escolhido.Ate), usadas = Number(escolhido.Usadas);
  const alcanca = (congregacao) => geral || (!!congregacao && auth.estaNoEscopo(usuario, congregacao));
  const verObservacao = (x) => x.Destino !== "LANCADA" && alcanca(x.CongregacaoDaEntrega);
  // as folhas com histórico que a pessoa pode abrir (a r30: clicar na folha marcada, ou na que já foi marcada e desfeita): a exceção de agora e as
  // desfeitas, das entregas às congregações que ela alcança (a lançada sem exceção antes dela não tem histórico)
  const h = await pool.request().input("b", sql.Int, escolhido.BlocoId).input("ate", sql.Int, ate).query(`
    SELECT x.Folha, c.Nome AS Congregacao FROM (
      SELECT Folha, SaidaId FROM FinFolhas WHERE BlocoId = @b AND Folha <= @ate AND Destino <> 'LANCADA'
      UNION ALL SELECT Folha, SaidaId FROM FinFolhasDesfeitas WHERE BlocoId = @b AND Folha <= @ate) x
    LEFT JOIN FinLivroBlocos s ON s.RegistroId = x.SaidaId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = s.CongregacaoId`);
  const comHistorico = [...new Set(h.recordset.filter((x) => alcanca(x.Congregacao)).map((x) => Number(x.Folha)))].sort((a, b) => a - b);
  // o bloco que voltou em parte e está com a Geral: de onde voltou, quando e quantas a entrega usou (o cartão "O bloco 1.288 voltou parcial em 03/11")
  const volta = geral && escolhido.Situacao === "NA_GERAL" ? await ultimaVolta(pool, escolhido.BlocoId) : null;
  // #316: os recibos usados antes do sistema, no bloco que já estava com a congregação
  const ja = (await pool.request().input("b", sql.Int, escolhido.BlocoId)
    .query("SELECT PrimeiraFolha FROM FinLivroBlocos WHERE BlocoId = @b AND JaEstava = 1 AND PrimeiraFolha > BlocoPrimeiraFolha")).recordset[0];
  return {
    sucesso: true,
    bloco: {
      id: Number(escolhido.BlocoId), numero: Number(escolhido.Numero), primeiraFolha: Number(escolhido.PrimeiraFolha), ultimaFolha: Number(escolhido.UltimaFolha),
      congregacao: escolhido.CongregacaoId ? { id: Number(escolhido.CongregacaoId), nome: escolhido.Congregacao } : null,
      situacao: situacao(escolhido), entregueEm: iso(escolhido.EntregueEm), devolvidoEm: iso(escolhido.DevolvidoEm),
      // a entrega já fechada (devolvida): as sem destino que ficaram com a congregação são pendentes, não livres (portão da parte 2, M2)
      parcial: Number(escolhido.Parcial) === 1, faixa: { primeiraFolha: de, ultimaFolha: ate }, usadas,
      livres: situacao(escolhido) === "fechado" ? 0 : ate - de + 1 - usadas, pendentes: situacao(escolhido) === "fechado" ? ate - de + 1 - usadas : 0, volta,
      usadosAntes: ja ? { primeiraFolha: Number(escolhido.PrimeiraFolha), ultimaFolha: Number(ja.PrimeiraFolha) - 1 } : null
    },
    folhas: f.recordset.map((x) => ({ folha: Number(x.Folha), destino: regra.destinoDaTela(x.Destino), observacao: verObservacao(x) ? x.Observacao : null })),
    comHistorico, opcoes, escopo
  };
}

// A exceção de uma folha (cancelada, arrancada, extraviada ou inexistente, com a observação): só numa folha livre de um bloco que está com a
// congregação. Quem registra: quem tem a permissão financeiro e alcança a congregação do bloco (a Geral, a área, a congregação). A folha lançada vem
// do lançamento.
// O bloco fica travado na transação: a devolução e a exceção da mesma folha nunca se cruzam. Regra de 24/11/2026 com o detalhe da r30: só as folhas
// da entrega em curso (da primeira folha da saída ao fim); quem recebe o bloco que voltou em parte não marca as folhas de quem devolveu.
// O papel de quem age, NA HORA do ato, para o histórico da folha (portão da parte 2, I2; migração 205): a sessão da Tesouraria Geral é a
// "Tesouraria Geral"; a da congregação ou da área, o cargo da pessoa lá hoje (shared/quemTemOCargo.js; com mais de um, o da congregação do bloco,
// depois o da área dela). Sem cargo na congregação nem na área, nenhum papel: o histórico mostra só o nome.
async function papelNaHora(t, { geral, membroId, congregacaoId }) {
  if (geral) return regra.papelNoHistorico({ geral: true });
  const cargos = await quemTemOCargo(pedidoNaTransacao(t), { tipo: null, membroId });
  if (!cargos.length) return null;
  const area = (await pedidoNaTransacao(t).input("c", sql.Int, congregacaoId || null).query("SELECT AreaId FROM Congregacoes WHERE CongregacaoId = @c")).recordset[0];
  const daCongregacao = (x) => x.tipo === "CONGREGACAO";
  const x = cargos.find((y) => daCongregacao(y) && y.lugarId === Number(congregacaoId)) || cargos.find((y) => !daCongregacao(y) && area && y.lugarId === Number(area.AreaId))
    || cargos.find(daCongregacao) || cargos[0];
  return regra.papelNoHistorico({ escopoTipo: x.tipo, papel: x.papel, congregacao: x.lugar, area: x.lugar });
}

// A exceção da folha dentro de uma transação já aberta: a aba Folhas (registrarFolha) e a planilha de lançamentos (finLancamentosDb.salvar)
// gravam por aqui, com a mesma regra, o mesmo histórico e o mesmo desfazer da r30 (a decisão 4 corrigida de 26/11/2026). `v` já conferido
// ({ folha, destino, observacao }). Devolve { sucesso: false, ... } (quem chamou desfaz a transação) ou { sucesso: true, mensagem }.
async function marcarExcecaoNaTransacao(t, usuario, { geral, v, por }) {
  // as folhas de um bloco nunca mudam depois do cadastro: acha o bloco sem trava e trava só a linha dele, pela chave (travar a faixa do índice
  // prendia todos os blocos de folha menor e a corrida com a devolução dava impasse; o e2e-201 pegou)
  const achado = (await pedidoNaTransacao(t).input("f", sql.Int, v.folha)
    .query(`SELECT TOP 1 BlocoId FROM FinBlocos WHERE PrimeiraFolha <= @f AND UltimaFolha >= @f ORDER BY PrimeiraFolha DESC`)).recordset[0];
  // o nome da congregação vem na mesma leitura que trava o bloco: a conferência do escopo não pede outra conexão ao pool com a trava presa (revisão I4)
  const b = achado && (await pedidoNaTransacao(t).input("id", sql.Int, achado.BlocoId).query(`
    SELECT b.BlocoId, b.Numero, b.PrimeiraFolha, b.Situacao, b.CongregacaoId, c.Nome AS Congregacao,
           (SELECT TOP 1 s.PrimeiraFolha FROM FinLivroBlocos s WHERE s.Tipo = 'SAIDA' AND s.BlocoId = b.BlocoId ORDER BY s.RegistroId DESC) AS SaidaDe
    FROM FinBlocos b WITH (UPDLOCK, ROWLOCK) LEFT JOIN Congregacoes c ON c.CongregacaoId = b.CongregacaoId WHERE b.BlocoId = @id`)).recordset[0];
  // fora do escopo e "não existe" dão a mesma resposta; o bloco que ainda está na Geral só a Geral sabe que existe (a regra do escopo é a de
  // escopoRotas.congregacaoNoEscopo: auth.estaNoEscopo pelo nome da congregação)
  if (!b || (!geral && (!b.CongregacaoId || !auth.estaNoEscopo(usuario, b.Congregacao)))) return { sucesso: false, naoExiste: true };
  if (b.Situacao === "NA_GERAL") return { sucesso: false, mensagem: `O bloco ${regra.faixaDoBloco(b.Numero)} ainda está na Tesouraria Geral: a folha só tem destino depois da entrega.` };
  if (b.Situacao === "DEVOLVIDO") return { sucesso: false, mensagem: `O bloco ${regra.faixaDoBloco(b.Numero)} já foi devolvido: as folhas dele não mudam mais.` };
  if (v.folha < Number(b.SaidaDe)) {
    const antes = await recusaUsadaAntes(pedidoNaTransacao(t), { folha: v.folha, congregacaoId: b.CongregacaoId });
    if (antes) return { sucesso: false, mensagem: antes };
    return { sucesso: false, mensagem: `A folha ${milhar(v.folha)} é de uma entrega anterior do bloco ${regra.faixaDoBloco(b.Numero)}: aqui só se marcam as folhas desta entrega (a partir da ${milhar(b.SaidaDe)}).` };
  }
  const ja = (await pedidoNaTransacao(t).input("f", sql.Int, v.folha).query(`SELECT Destino FROM FinFolhas WHERE Folha = @f`)).recordset[0];
  if (ja) return MUDOU(`A folha ${milhar(v.folha)} já tem destino (${regra.destinoDaTela(ja.Destino)}).`);
  // a folha ligada a um dízimo por Pix (incremento 4) está reservada: o recibo foi escrito nela e ela se lança na planilha, preenchida com o Pix
  const ligada = (await pedidoNaTransacao(t).input("f", sql.Int, v.folha).query(`SELECT 1 AS x FROM FinDizimosDigitais WHERE Folha = @f AND Situacao = 'LIGADO'`)).recordset[0];
  if (ligada) return { sucesso: false, mensagem: `A folha ${milhar(v.folha)} está ligada a um dízimo por Pix: ela se lança na planilha, preenchida com o Pix.` };
  // a folha guarda a entrega em que foi usada (a última saída do bloco, que está entregue: regra de 24/11/2026) e o papel de quem marcou, na hora
  const papel = await papelNaHora(t, { geral, membroId: por, congregacaoId: b.CongregacaoId });
  const id = (await pedidoNaTransacao(t).input("b", sql.Int, b.BlocoId).input("f", sql.Int, v.folha).input("d", sql.NVarChar(12), v.destino)
    .input("o", sql.NVarChar(300), v.observacao).input("por", sql.Int, por).input("papel", sql.NVarChar(260), papel)
    .query(`INSERT INTO FinFolhas (BlocoId, Folha, Destino, Observacao, RegistradoPor, SaidaId, PapelNaHora) OUTPUT INSERTED.FolhaId
            SELECT @b, @f, @d, @o, @por, (SELECT TOP 1 RegistroId FROM FinLivroBlocos WHERE Tipo = 'SAIDA' AND BlocoId = @b ORDER BY RegistroId DESC), @papel`)).recordset[0].FolhaId;
  await registrarAuditoriaNaTransacao(t, { tabela: "FinFolhas", registroId: id, acao: "FIN_FOLHA_EXCECAO", usuarioId: por,
    dadosDepois: { bloco: Number(b.Numero), folha: v.folha, destino: v.destino } });
  const posicao = v.folha - Number(b.PrimeiraFolha) + 1;
  return { sucesso: true, mensagem: `Folha ${milhar(v.folha)} (${posicao}ª do bloco ${regra.faixaDoBloco(b.Numero)}) registrada como ${regra.destinoDaTela(v.destino)}.` };
}

async function registrarFolha(pool, usuario, { geral, dados, por }) {
  const v = regra.excecaoDaFolha(dados);
  if (v.erro) return { sucesso: false, mensagem: v.erro };
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const r = await marcarExcecaoNaTransacao(t, usuario, { geral, v, por });
    ok = r.sucesso === true;
    return r;
  } finally {
    await fecharTransacao(t, ok);
  }
}

// O livro de entrada e saída em páginas (5 no notebook, 3 no celular), do mais novo ao mais antigo. A Geral vê tudo (o cadastro e a chegada do
// lote também); a área e a congregação, as saídas e as entradas das congregações do seu escopo, e os blocos delas agora. Regra de 24/11/2026, com
// o detalhe da r30: a saída traz a faixa entregue; a entrada traz se foi parcial, a faixa que voltou livre e a contagem só das folhas da entrega
// que ela fecha (as livres que voltaram e as que ficaram sem destino com a congregação, os "pendentes"): a contagem não muda quando o bloco sai
// de novo.
async function livroDosBlocos(pool, usuario, { geral, pagina, porPagina }) {
  const escopo = await escopoDaTela(pool, usuario, geral);
  const pedido = pool.request();
  const onde = [];
  let agoraOnde = "b.Situacao = 'ENTREGUE'";
  const pedidoAgora = pool.request();
  if (!geral) {
    onde.push("l.Tipo IN ('SAIDA', 'ENTRADA')");
    const cond = await condicaoSqlEscopoCongregacao(pool, usuario, pedido, "l.CongregacaoId");
    if (cond === "") return { sucesso: true, registros: [], total: 0, pagina: 1, porPagina, agora: { emUso: 0, esperando: 0, aDevolver: 0 }, escopo };
    if (cond) onde.push(cond);
    const condAgora = await condicaoSqlEscopoCongregacao(pool, usuario, pedidoAgora, "b.CongregacaoId");
    if (condAgora) agoraOnde += " AND " + condAgora;
  }
  pedido.input("pular", sql.Int, (pagina - 1) * porPagina).input("porPagina", sql.Int, porPagina);
  const ondeSql = onde.length ? "WHERE " + onde.join(" AND ") : "";
  const r = await pedido.query(`
    SELECT l.RegistroId, l.Tipo, l.DataRegistro, l.LevadoPelaArea, l.JaEstava, l.Quantidade, l.PessoaNome, pm.Nome AS PessoaMembro, rp.Nome AS RegistradoPor,
           l.PrimeiraFolha AS FaixaPrimeira, l.UltimaFolha AS FaixaUltima, l.Parcial, sx.PrimeiraFolha AS EntregaDe, b.UltimaFolha AS BlocoUltima,
           l.BlocoPrimeiraFolha,
           b.Numero, c.Nome AS Congregacao, lg.Serie, lg.PrimeiraFolha AS LotePrimeira, lg.UltimaFolha AS LoteUltima,
           fa.ComDestinoNaEntrega, fa.ComDestinoNaFaixaLivre,
           (SELECT COUNT(*) FROM FinBlocos x WHERE x.LoteId = lg.LoteId) AS LoteBlocos, k.Lancadas, k.Canceladas, k.Arrancadas, k.Extraviadas, k.Inexistentes,
           COUNT(*) OVER () AS Total
    FROM FinLivroBlocos l
    LEFT JOIN FinBlocos b ON b.BlocoId = l.BlocoId
    LEFT JOIN FinLivroBlocos sx ON sx.RegistroId = l.SaidaId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = l.CongregacaoId
    LEFT JOIN FinLotesGrafica lg ON lg.LoteId = l.LoteId
    LEFT JOIN MembroReferencia pm ON pm.MembroId = l.PessoaMembroId
    LEFT JOIN MembroReferencia rp ON rp.MembroId = l.RegistradoPor
    OUTER APPLY (SELECT SUM(CASE WHEN f.Destino = 'LANCADA' THEN 1 ELSE 0 END) AS Lancadas, SUM(CASE WHEN f.Destino = 'CANCELADA' THEN 1 ELSE 0 END) AS Canceladas,
                        SUM(CASE WHEN f.Destino = 'ARRANCADA' THEN 1 ELSE 0 END) AS Arrancadas, SUM(CASE WHEN f.Destino = 'EXTRAVIADA' THEN 1 ELSE 0 END) AS Extraviadas,
                        SUM(CASE WHEN f.Destino = 'INEXISTENTE' THEN 1 ELSE 0 END) AS Inexistentes
                 FROM FinFolhas f WHERE l.Tipo = 'ENTRADA' AND f.SaidaId = l.SaidaId) k
    OUTER APPLY (SELECT (SELECT COUNT(*) FROM FinFolhas f WHERE l.Tipo = 'ENTRADA' AND f.BlocoId = l.BlocoId AND (f.SaidaId IS NULL OR f.SaidaId <= l.SaidaId)
                           AND f.Folha BETWEEN sx.PrimeiraFolha AND CASE WHEN l.Parcial = 1 THEN l.PrimeiraFolha - 1 ELSE b.UltimaFolha END) AS ComDestinoNaEntrega,
                        (SELECT COUNT(*) FROM FinFolhas f WHERE l.Tipo = 'ENTRADA' AND l.Parcial = 1 AND f.BlocoId = l.BlocoId AND (f.SaidaId IS NULL OR f.SaidaId <= l.SaidaId)
                           AND f.Folha BETWEEN l.PrimeiraFolha AND l.UltimaFolha) AS ComDestinoNaFaixaLivre) fa
    ${ondeSql}
    ORDER BY l.DataRegistro DESC, l.RegistroId DESC
    OFFSET @pular ROWS FETCH NEXT @porPagina ROWS ONLY`);
  const linhas = r.recordset;
  // a página além do fim (no celular que virou, as páginas passam de 3 para 5): a contagem à parte, com as mesmas condições (o WHERE só olha a
  // linha do livro, "l")
  const total = linhas.length ? Number(linhas[0].Total) : pagina > 1 ? await contarAParte(pedido, `FROM FinLivroBlocos l ${ondeSql}`) : 0;
  const agora = geral ? null : regra.blocosAgora((await pedidoAgora.query(`
    SELECT b.UltimaFolha - fx.Inicio + 1 AS Total, CASE WHEN ue.UsadasDaEntrega = 0 THEN 0 ELSE u.Usadas END AS Usadas FROM FinBlocos b ${FAIXA_ATUAL} WHERE ${agoraOnde}`)).recordset);
  return {
    sucesso: true,
    registros: linhas.map((l) => {
      const reg = { id: Number(l.RegistroId), tipo: String(l.Tipo).toLowerCase(), data: iso(l.DataRegistro), registradoPor: l.RegistradoPor || "" };
      if (l.Tipo === "CADASTRO" || l.Tipo === "CHEGADA") {
        return { ...reg, quantidade: l.Quantidade == null ? null : Number(l.Quantidade),
          lote: { serie: Number(l.Serie), primeiraFolha: Number(l.LotePrimeira), ultimaFolha: Number(l.LoteUltima), blocos: Number(l.LoteBlocos) } };
      }
      const base = { ...reg, bloco: Number(l.Numero), congregacao: l.Congregacao || "", pessoa: l.PessoaMembro || l.PessoaNome || "", levadoPelaArea: l.LevadoPelaArea === true };
      if (l.Tipo === "SAIDA") {
        return { ...base, contagem: null, folhas: { primeiraFolha: Number(l.FaixaPrimeira), ultimaFolha: Number(l.FaixaUltima) }, blocoPrimeiraFolha: Number(l.BlocoPrimeiraFolha), jaEstava: l.JaEstava === true };
      }
      // a entrega que a entrada fecha vai da primeira folha da saída até o fim do bloco (a completa) ou até a folha antes da primeira em branco (a
      // parcial); dela, as folhas sem destino são os pendentes (recibos ainda não lançados, que continuam com a congregação). A contagem é a das
      // folhas que esta entrega marcou; as pendentes e as livres se contam pela faixa, com o que esta entrega ou uma anterior marcou (a
      // inexistente continua inexistente: nunca vira pendente nem livre; o que a entrega seguinte marca não muda esta linha)
      const parcial = l.Parcial === true;
      const usadas = [l.Lancadas, l.Canceladas, l.Arrancadas, l.Extraviadas, l.Inexistentes].reduce((a, n) => a + (Number(n) || 0), 0);
      const livres = parcial ? Number(l.FaixaUltima) - Number(l.FaixaPrimeira) + 1 - Number(l.ComDestinoNaFaixaLivre || 0) : 0;
      const ate = parcial ? Number(l.FaixaPrimeira) - 1 : Number(l.BlocoUltima);
      const contagem = regra.contagemDasFolhas([
        { Destino: "LANCADA", N: l.Lancadas }, { Destino: "CANCELADA", N: l.Canceladas }, { Destino: "ARRANCADA", N: l.Arrancadas }, { Destino: "EXTRAVIADA", N: l.Extraviadas },
        { Destino: "INEXISTENTE", N: l.Inexistentes }
      ], usadas + livres);
      // as usadas da entrega (a r30: "35 usadas"): a faixa da entrega até a folha antes da primeira em branco (a completa, até o fim do bloco)
      return { ...base, contagem, parcial, usadas: ate - Number(l.EntregaDe) + 1, pendentes: Math.max(0, ate - Number(l.EntregaDe) + 1 - Number(l.ComDestinoNaEntrega || 0)),
        faixaLivre: parcial ? { primeiraFolha: Number(l.FaixaPrimeira), ultimaFolha: Number(l.FaixaUltima) } : null };
    }),
    total, pagina, porPagina, agora, escopo
  };
}

// O rastreio do bloco (só a Tesouraria Geral, no "Registrar entrada"): pela primeira folha (ou qualquer folha dele), o bloco, com quem está, quando
// saiu, quantas folhas têm cada destino e as pessoas que podem devolver (quem o levou e a liderança da congregação; ou outra pessoa, escrita).
// A contagem é a da faixa de agora (a entrega em curso, quando entregue: o bloco pode ter saído antes e voltado em parte). Entregue, o rastreio
// sugere a primeira folha em branco da devolução parcial (a r30): a seguinte à última folha com destino da entrega, ignorando as inexistentes
// (null = não sobra nenhuma).
// Para o "Registrar saída" da r30: a chegada da gráfica e, no bloco que voltou em parte, de onde voltou, quando e quantas folhas ficaram usadas.
async function rastreio(pool, { folha }) {
  const f = inteiroPositivo(folha);
  if (!f) return { sucesso: false, mensagem: "Informe o número da primeira folha do bloco." };
  const b = (await pool.request().input("f", sql.Int, f).query(`
    SELECT b.BlocoId, b.Numero, b.PrimeiraFolha, b.UltimaFolha, b.Situacao, b.ChegouEm, b.EntregueEm, b.DevolvidoEm, b.CongregacaoId, c.Nome AS Congregacao,
           fx.Inicio, vp.VoltouParcial, u.Usadas, ue.UsadasDaEntrega,
           (SELECT MAX(x.Folha) FROM FinFolhas x WHERE x.BlocoId = b.BlocoId AND x.Folha >= fx.Inicio AND x.Destino <> 'INEXISTENTE') AS UltimaComDestino
    FROM FinBlocos b LEFT JOIN Congregacoes c ON c.CongregacaoId = b.CongregacaoId
    ${FAIXA_ATUAL}
    WHERE @f BETWEEN b.PrimeiraFolha AND b.UltimaFolha`)).recordset[0];
  if (!b) return { sucesso: false, mensagem: `Nenhum bloco tem a folha ${milhar(f)}.` };
  const inicio = Number(b.Inicio), ultima = Number(b.UltimaFolha);
  const saida = b.Situacao !== "ENTREGUE" ? null : (await pool.request().input("b", sql.Int, b.BlocoId).query(`
      SELECT TOP 1 l.RegistroId, l.PessoaMembroId, COALESCE(m.Nome, l.PessoaNome) AS Nome FROM FinLivroBlocos l LEFT JOIN MembroReferencia m ON m.MembroId = l.PessoaMembroId
      WHERE l.Tipo = 'SAIDA' AND l.BlocoId = @b ORDER BY l.RegistroId DESC`)).recordset[0];
  const destinos = (await pool.request().input("b", sql.Int, b.BlocoId).input("de", sql.Int, inicio)
    .query(`SELECT Destino, COUNT(*) AS N FROM FinFolhas WHERE BlocoId = @b AND Folha >= @de GROUP BY Destino`)).recordset;
  const contagem = regra.contagemDasFolhas(destinos, ultima - inicio + 1);
  const volta = Number(b.VoltouParcial) !== 1 ? null : await ultimaVolta(pool, b.BlocoId);
  let primeiraEmBranco = null;
  // as inexistentes da entrega (só no bloco entregue): a tela da devolução parcial corta as do fim e diz as do meio, como a confirmação
  let inexistentes = [];
  if (b.Situacao === "ENTREGUE") {
    // resposta dele (24/11/2026): a primeira em branco é procurada ignorando as inexistentes (a seguinte à última com outro destino, pulando as
    // inexistentes que vierem logo depois)
    inexistentes = (await pool.request().input("b", sql.Int, b.BlocoId).input("de", sql.Int, inicio)
      .query(`SELECT Folha FROM FinFolhas WHERE BlocoId = @b AND Folha >= @de AND Destino = 'INEXISTENTE' ORDER BY Folha`)).recordset.map((x) => Number(x.Folha));
    const fora = new Set(inexistentes);
    let seguinte = b.UltimaComDestino == null ? inicio : Number(b.UltimaComDestino) + 1;
    while (fora.has(seguinte)) seguinte++;
    primeiraEmBranco = seguinte <= ultima ? seguinte : null;
  }
  let pessoas = [];
  if (b.Situacao === "ENTREGUE") {
    const lideres = await liderancaDaCongregacao(pool, b.CongregacaoId);
    if (saida && saida.Nome) pessoas.push({ membroId: saida.PessoaMembroId ? Number(saida.PessoaMembroId) : null, nome: saida.Nome, papel: "quem levou o bloco" });
    for (const l of lideres) if (!pessoas.some((p) => p.membroId === l.membroId)) pessoas.push(l);
  }
  return {
    sucesso: true,
    bloco: { ...blocoDaLinha(b), usadas: Number(b.Usadas), livres: livresDaLinha(b), parcial: Number(b.VoltouParcial) === 1, faixa: faixaDaLinha(b), chegouEm: iso(b.ChegouEm) },
    contagem, primeiraEmBranco, inexistentes, pessoas,
    volta
  };
}

// A entrada (a devolução; só a Tesouraria Geral): o bloco que está com a congregação volta para a Geral. Quem recebe é quem está registrando (o nome
// de quem está logado entra sozinho); quem devolveu é alguém do cadastro ou o nome escrito. A data não pode ser antes da entrega nem depois de hoje.
// Regra dele (24/11/2026, no lugar da "só bloco cheio" de 23/11), com o detalhe da r30: a tesouraria diz se a devolução é COMPLETA ou PARCIAL, e
// nada se recusa por folha livre. Completa: o bloco fecha (o recibo ainda não lançado passa normalmente). Parcial: com a primeira folha em branco
// (o rastreio sugere), que tem de ser da entrega e vir depois da última folha com destino (a inexistente não conta: resposta dele de 24/11/2026);
// dela ao fim do bloco, as folhas voltam livres (a inexistente continua inexistente) e o bloco fica na Geral, para sair de novo só com elas; a folha
// sem destino antes dela continua com a congregação (nada se anula). A entrada guarda a saída
// que fecha e, na parcial, a faixa que voltou livre. A exceção e o desfazer travam a mesma linha do bloco antes de mexer nas folhas: o que se
// confere aqui não muda até o fim da transação.
async function devolver(pool, { primeiraFolha, folha, pessoa, parcial, primeiraEmBranco, data, por }) {
  const pf = inteiroPositivo(primeiraFolha);
  if (!pf) return { sucesso: false, mensagem: "Informe a primeira folha do bloco." };
  const digitada = regra.folhaDigitada(folha);
  if (digitada.erro) return { sucesso: false, mensagem: digitada.erro };
  const p = regra.pessoaDoLivro(pessoa, "Escolha quem trouxe o bloco.");
  if (p.erro) return { sucesso: false, mensagem: p.erro };
  const emParte = regra.devolucaoParcial(parcial);
  if (emParte === null) return { sucesso: false, mensagem: "Diga se a devolução é completa ou parcial." };
  const branco = emParte ? inteiroPositivo(primeiraEmBranco) : null;
  if (emParte && !branco) return { sucesso: false, mensagem: "Informe a primeira folha em branco do bloco." };
  // a completa com a primeira em branco é um "parcial" que se perdeu no caminho: nunca fecha o bloco calada
  if (!emParte && !(primeiraEmBranco === undefined || primeiraEmBranco === null || primeiraEmBranco === "")) {
    return { sucesso: false, mensagem: "A primeira folha em branco só vale na devolução parcial." };
  }
  const dia = data == null || data === "" ? hojeBrasilia() : data;
  if (!dataValida(dia) || dia > hojeBrasilia()) return { sucesso: false, mensagem: "A data da devolução não confere." };
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    // como na exceção da folha: acha sem trava e trava a linha pela chave (as gravações do bloco travam o mesmo recurso, na mesma ordem)
    const achado = (await pedidoNaTransacao(t).input("pf", sql.Int, pf)
      .query(`SELECT TOP 1 BlocoId FROM FinBlocos WHERE PrimeiraFolha <= @pf AND UltimaFolha >= @pf ORDER BY PrimeiraFolha DESC`)).recordset[0];
    const b = achado && (await pedidoNaTransacao(t).input("id", sql.Int, achado.BlocoId)
      .query(`SELECT BlocoId, Numero, PrimeiraFolha, UltimaFolha, Situacao, CongregacaoId, EntregueEm, DevolvidoEm FROM FinBlocos WITH (UPDLOCK, ROWLOCK) WHERE BlocoId = @id`)).recordset[0];
    const saida = b ? await ultimaSaida(t, b.BlocoId) : null;
    // pela primeira folha do bloco ou pela primeira da última saída (o bloco que saiu de novo com as folhas que voltaram livres)
    if (!b || (pf !== Number(b.PrimeiraFolha) && !(saida && pf === saida.primeiraFolha))) return { sucesso: false, mensagem: `Não há bloco que comece na folha ${milhar(pf)}.` };
    // a folha digitada tem de ser deste bloco (portão da parte 2, I1)
    const fora = regra.folhaForaDoBloco(digitada.folha, { numero: b.Numero, primeiraFolha: b.PrimeiraFolha, ultimaFolha: b.UltimaFolha });
    if (fora) return { sucesso: false, mensagem: fora };
    if (b.Situacao === "NA_GERAL" && !saida) return { sucesso: false, mensagem: `O bloco ${regra.faixaDoBloco(b.Numero)} ainda está na Tesouraria Geral: não saiu para voltar.` };
    if (b.Situacao === "NA_GERAL") {
      // na Geral depois de sair: voltou em parte (revisão m3); só volta de novo depois de sair outra vez
      const volta = (await pedidoNaTransacao(t).input("b", sql.Int, b.BlocoId).query(`
        SELECT TOP 1 DataRegistro, PrimeiraFolha, UltimaFolha FROM FinLivroBlocos WHERE Tipo = 'ENTRADA' AND BlocoId = @b ORDER BY RegistroId DESC`)).recordset[0];
      const inexistentes = (await pedidoNaTransacao(t).input("b", sql.Int, b.BlocoId).input("de", sql.Int, volta.PrimeiraFolha).query(`
        SELECT Folha FROM FinFolhas WHERE BlocoId = @b AND Folha >= @de AND Destino = 'INEXISTENTE'`)).recordset.map((x) => Number(x.Folha));
      const livres = regra.faixaLivre(volta.PrimeiraFolha, volta.UltimaFolha, inexistentes);
      return { sucesso: false, mensagem: regra.mensagemJaVoltouParcial(b.Numero, iso(volta.DataRegistro), livres.de, livres.ate, livres.menos) };
    }
    if (b.Situacao === "DEVOLVIDO") return { sucesso: false, mensagem: `O bloco ${regra.faixaDoBloco(b.Numero)} já foi devolvido em ${dataBr(b.DevolvidoEm)}.` };
    if (dia < iso(b.EntregueEm)) return { sucesso: false, mensagem: "A data da devolução é antes da entrega do bloco." };
    const ultima = Number(b.UltimaFolha);
    let livresDaParcial = null;
    if (emParte) {
      if (branco < saida.primeiraFolha || branco > ultima) {
        return { sucesso: false, mensagem: `A folha ${milhar(branco)} não é desta entrega do bloco ${regra.faixaDoBloco(b.Numero)} (${milhar(saida.primeiraFolha)} a ${milhar(ultima)}).` };
      }
      // resposta dele (24/11/2026): a primeira em branco é procurada ignorando as inexistentes; elas continuam inexistentes (a faixa guardada vai
      // até o fim do bloco, como sempre; a mensagem diz as livres sem elas)
      const depois = (await pedidoNaTransacao(t).input("id", sql.Int, b.BlocoId).input("x", sql.Int, branco)
        .query(`SELECT Folha, Destino FROM FinFolhas WHERE BlocoId = @id AND Folha >= @x`)).recordset;
      // a própria folha digitada já tem destino: o texto da r30 diz qual e que a primeira em branco vem depois dela
      const propria = depois.find((x) => Number(x.Folha) === branco && x.Destino !== "INEXISTENTE");
      if (propria) return { sucesso: false, mensagem: `A folha ${milhar(branco)} já está ${regra.nomeDoDestino(propria.Destino)}: a primeira em branco vem depois dela.` };
      const outra = depois.filter((x) => x.Destino !== "INEXISTENTE").reduce((m, x) => Math.max(m, Number(x.Folha)), 0);
      if (outra) return { sucesso: false, mensagem: `A folha ${milhar(branco)} não pode ser a primeira em branco: a ${milhar(outra)} já tem destino.` };
      if (depois.some((x) => Number(x.Folha) === branco)) return { sucesso: false, mensagem: `A folha ${milhar(branco)} não pode ser a primeira em branco: ela é inexistente.` };
      // a folha ligada a um dízimo por Pix (incremento 4) tem o recibo escrito: não volta em branco
      const ligada = (await pedidoNaTransacao(t).input("id", sql.Int, b.BlocoId).input("x", sql.Int, branco).query(`
        SELECT TOP 1 d.Folha FROM FinDizimosDigitais d
        WHERE d.BlocoId = @id AND d.Situacao = 'LIGADO' AND d.Folha >= @x AND NOT EXISTS (SELECT 1 FROM FinFolhas f WHERE f.Folha = d.Folha)
        ORDER BY d.Folha`)).recordset[0];
      if (ligada) {
        return { sucesso: false, mensagem: `A folha ${milhar(ligada.Folha)} está ligada a um dízimo por Pix e ainda não foi lançada: lance-a antes; a primeira em branco vem depois dela.` };
      }
      livresDaParcial = regra.faixaLivre(branco, ultima, depois.map((x) => Number(x.Folha)));
    }
    // quem devolveu: o nome escrito, quem levou o bloco ou alguém da liderança da congregação (a lista do rastreio), por último (revisão de fora, S1)
    if (!(await pessoaNaLista(t, { membroId: p.membroId, congregacaoId: b.CongregacaoId, quemLevou: saida.pessoaMembroId }))) {
      return { sucesso: false, mensagem: PESSOA_NAO_CONFERE };
    }
    // completa: o bloco fecha; parcial: volta para a Geral (sem congregação), com as folhas da primeira em branco ao fim livres para outra saída
    const u = await pedidoNaTransacao(t).input("id", sql.Int, b.BlocoId).input("d", sql.Date, dia).query(emParte
      ? `UPDATE FinBlocos SET Situacao = 'NA_GERAL', CongregacaoId = NULL, EntregueEm = NULL WHERE BlocoId = @id AND Situacao = 'ENTREGUE'`
      : `UPDATE FinBlocos SET Situacao = 'DEVOLVIDO', DevolvidoEm = @d WHERE BlocoId = @id AND Situacao = 'ENTREGUE'`);
    if (!u.rowsAffected || !u.rowsAffected[0]) return MUDOU(`O bloco ${regra.faixaDoBloco(b.Numero)} acabou de mudar. Confira e tente de novo.`);
    const reg = (await pedidoNaTransacao(t).input("id", sql.Int, b.BlocoId).input("c", sql.Int, b.CongregacaoId).input("m", sql.Int, p.membroId)
      .input("n", sql.NVarChar(200), p.nome).input("d", sql.Date, dia).input("por", sql.Int, por)
      .input("saida", sql.Int, saida.id).input("parcial", sql.Bit, emParte).input("de", sql.Int, emParte ? branco : null).input("ate", sql.Int, emParte ? ultima : null)
      .input("bp", sql.Int, emParte ? Number(b.PrimeiraFolha) : null)
      .query(`INSERT INTO FinLivroBlocos (Tipo, BlocoId, CongregacaoId, PessoaMembroId, PessoaNome, DataRegistro, RegistradoPor, SaidaId, Parcial, PrimeiraFolha, UltimaFolha, BlocoPrimeiraFolha)
              OUTPUT INSERTED.RegistroId VALUES ('ENTRADA', @id, @c, @m, @n, @d, @por, @saida, @parcial, @de, @ate, @bp)`)).recordset[0].RegistroId;
    await registrarAuditoriaNaTransacao(t, { tabela: "FinBlocos", registroId: b.BlocoId, acao: "FIN_BLOCO_DEVOLVIDO", usuarioId: por,
      dadosDepois: { livro: reg, parcial: emParte, primeiraEmBranco: emParte ? branco : null } });
    ok = true;
    return { sucesso: true, mensagem: emParte ? regra.mensagemDaParcial(b.Numero, livresDaParcial.de, livresDaParcial.ate, livresDaParcial.menos)
      : `Bloco ${regra.faixaDoBloco(b.Numero)} devolvido: está de novo com a Tesouraria Geral.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

// O histórico de uma folha (r30-blocos-desfazer): quem marcou e quem desfez, quando e por quê, na ordem (nada se apaga: a exceção de agora em
// FinFolhas e as desfeitas em FinFolhasDesfeitas). A folha lançada não é marcação (vem do lançamento): só as exceções de antes dela aparecem. Cada
// marcação é de uma entrega (a SaidaId): a Geral vê todas; a área e a congregação, só as das entregas às congregações que alcançam. A folha sem
// histórico à vista, a que não existe e o número que não é folha têm a mesma resposta ("não existe"). Quem marcou leva o papel da liderança dele
// (na congregação ou na área; fora delas, a Tesouraria Geral); quem desfez é sempre a Tesouraria Geral (só ela desfaz).
async function historicoDaFolha(pool, usuario, { geral, folha }) {
  const n = inteiroPositivo(folha);
  if (!n) return { naoExiste: true };
  const linhas = (await pool.request().input("f", sql.Int, n).query(`
    WITH marcas AS (
      SELECT 'marcou' AS Tipo, f.RegistradoEm AS Em, f.RegistradoPor AS Quem, f.PapelNaHora AS Papel, f.Destino, f.Observacao AS Texto, f.SaidaId, f.BlocoId
      FROM FinFolhas f WHERE f.Folha = @f AND f.Destino <> 'LANCADA'
      UNION ALL
      SELECT 'marcou', d.RegistradoEm, d.RegistradoPor, d.PapelNaHora, d.Destino, d.Observacao, d.SaidaId, d.BlocoId FROM FinFolhasDesfeitas d WHERE d.Folha = @f
      UNION ALL
      SELECT 'desfez', d.DesfeitaEm, d.DesfeitaPor, d.DesfeitaPapel, NULL, d.Motivo, d.SaidaId, d.BlocoId FROM FinFolhasDesfeitas d WHERE d.Folha = @f
    )
    SELECT m.Tipo, m.Em, m.Papel, m.Destino, m.Texto, b.Numero, b.PrimeiraFolha, c.Nome AS Congregacao, mr.Nome
    FROM marcas m
    JOIN FinBlocos b ON b.BlocoId = m.BlocoId
    LEFT JOIN FinLivroBlocos s ON s.RegistroId = m.SaidaId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = s.CongregacaoId
    LEFT JOIN MembroReferencia mr ON mr.MembroId = m.Quem
    ORDER BY m.Em, CASE m.Tipo WHEN 'marcou' THEN 0 ELSE 1 END`)).recordset
    .filter((x) => geral || (!!x.Congregacao && auth.estaNoEscopo(usuario, x.Congregacao)));
  if (!linhas.length) return { naoExiste: true };
  return {
    sucesso: true, folha: n, bloco: Number(linhas[0].Numero), posicao: n - Number(linhas[0].PrimeiraFolha) + 1,
    itens: linhas.map((x) => ({
      // o papel gravado na hora (migração 205); a linha de antes dela não tem: só o nome, nunca um papel suposto
      tipo: x.Tipo, quando: regra.horaBrasilia(x.Em), nome: x.Nome || "", papel: x.Papel || null,
      destino: x.Destino ? regra.destinoDaTela(x.Destino) : null, texto: x.Texto || ""
    }))
  };
}

// Desfazer a exceção de uma folha (regra dele, 23/11/2026): só a Tesouraria Geral, com o motivo; nunca em bloco já devolvido; a folha lançada se
// corrige pelo lançamento. A linha sai de FinFolhas e vai INTEIRA para FinFolhasDesfeitas (quem marcou e quando, o que era, quem desfez, quando
// e por quê), na mesma transação: nada se perde, e a folha volta a poder ter destino. Trava a linha do bloco primeiro, como a exceção e a
// devolução (a mesma ordem: nunca impasse, e a devolução nunca conta uma folha que está sendo desfeita). Regra de 24/11/2026: só a exceção da
// entrega em curso; a folha de uma entrega que já voltou (em parte) não muda mais, como a do bloco devolvido.
async function desfazerFolha(pool, { dados, por }) {
  const v = regra.desfazimentoDaFolha(dados);
  if (v.erro) return { sucesso: false, mensagem: v.erro };
  const t = await abrirTransacao(pool);
  let ok = false;
  try {
    const achado = (await pedidoNaTransacao(t).input("f", sql.Int, v.folha)
      .query(`SELECT TOP 1 BlocoId FROM FinBlocos WHERE PrimeiraFolha <= @f AND UltimaFolha >= @f ORDER BY PrimeiraFolha DESC`)).recordset[0];
    const b = achado && (await pedidoNaTransacao(t).input("id", sql.Int, achado.BlocoId)
      .query(`SELECT BlocoId, Numero, PrimeiraFolha, Situacao FROM FinBlocos WITH (UPDLOCK, ROWLOCK) WHERE BlocoId = @id`)).recordset[0];
    if (!b) return { sucesso: false, mensagem: `Nenhum bloco tem a folha ${milhar(v.folha)}.` };
    if (b.Situacao === "DEVOLVIDO") return { sucesso: false, mensagem: `O bloco ${regra.faixaDoBloco(b.Numero)} já foi devolvido: as folhas dele não mudam mais.` };
    const f = (await pedidoNaTransacao(t).input("f", sql.Int, v.folha)
      .query(`SELECT FolhaId, Destino, SaidaId FROM FinFolhas WITH (UPDLOCK, ROWLOCK) WHERE Folha = @f`)).recordset[0];
    if (!f) return { sucesso: false, mensagem: `A folha ${milhar(v.folha)} não tem exceção para desfazer: ela está livre.` };
    if (f.Destino === "LANCADA") return { sucesso: false, mensagem: `A folha ${milhar(v.folha)} foi lançada: aqui só se desfaz a exceção (cancelada, arrancada, extraviada ou inexistente).` };
    const emCurso = b.Situacao === "ENTREGUE" ? await ultimaSaida(t, b.BlocoId) : null;
    if (!emCurso || Number(f.SaidaId) !== emCurso.id) {
      return { sucesso: false, mensagem: `A folha ${milhar(v.folha)} voltou com o bloco ${regra.faixaDoBloco(b.Numero)} numa devolução: as folhas que já voltaram não mudam mais.` };
    }
    // vai inteira, com o papel de quem marcou; o de quem desfez é a Tesouraria Geral (só ela desfaz: a rota confere a sessão)
    const desfeita = (await pedidoNaTransacao(t).input("id", sql.Int, f.FolhaId).input("por", sql.Int, por).input("motivo", sql.NVarChar(300), v.motivo)
      .input("papel", sql.NVarChar(260), regra.papelNoHistorico({ geral: true })).query(`
      INSERT INTO FinFolhasDesfeitas (FolhaId, BlocoId, Folha, Destino, Observacao, RegistradoPor, RegistradoEm, DesfeitaPor, Motivo, SaidaId, PapelNaHora, DesfeitaPapel)
      OUTPUT INSERTED.DesfeitaId
      SELECT FolhaId, BlocoId, Folha, Destino, Observacao, RegistradoPor, RegistradoEm, @por, @motivo, SaidaId, PapelNaHora, @papel FROM FinFolhas WHERE FolhaId = @id`)).recordset[0].DesfeitaId;
    await pedidoNaTransacao(t).input("id", sql.Int, f.FolhaId).query(`DELETE FROM FinFolhas WHERE FolhaId = @id`);
    await registrarAuditoriaNaTransacao(t, { tabela: "FinFolhas", registroId: Number(f.FolhaId), acao: "FIN_FOLHA_DESFEITA", usuarioId: por,
      dadosAntes: { bloco: Number(b.Numero), folha: v.folha, destino: f.Destino }, dadosDepois: { desfeita: Number(desfeita) } });
    ok = true;
    return { sucesso: true, mensagem: `A folha ${milhar(v.folha)} voltou a ficar livre. O histórico guarda quem marcou, quem desfez e por quê.` };
  } finally {
    await fecharTransacao(t, ok);
  }
}

module.exports = {
  listar, resumo, escopoDaTela, cadastrarLote, registrarChegada, paraSaida, entregar, folhasDoBloco, registrarFolha, livroDosBlocos, rastreio, devolver, desfazerFolha,
  historicoDaFolha, lotesDaGrafica, desfazerChegada, registrarJaEntregues, blocosDaCongregacao, corrigirJaEntregue, recusaUsadaAntes,
  // a transação com o XACT_ABORT em cada consulta: o lançamento (shared/finLancamentosDb.js) usa as mesmas
  abrirTransacao, pedidoNaTransacao, fecharTransacao,
  // a exceção da folha com a mesma regra na aba Folhas e na planilha (a decisão 4 corrigida de 26/11/2026)
  marcarExcecaoNaTransacao
};
