// e2e-213-financeiro-rateio.js — FASE 10, Financeiro (módulo 2), parte 8 (issue #125): O RATEIO dos 60% da Geral, contra o SQL Server de verdade.
// Tela aprovada: rodada 21, "r21-rateio", opção 1. Base: cenario-200, com a 207 a 212 aplicadas aqui de novo (idempotentes) e a 213 três vezes, no
// LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-213-financeiro-rateio.js
// Cobre:
// - a migração 213: as tabelas, as colunas, os CHECKs e os índices; o banco recusa a divisão que não fecha, o estorno pela metade, o mesmo
//   relatório em dois rateios que valem, a linha de outra congregação, o movimento RATEIO sem a linha (ou negativo) e o percentual que não soma 100;
// - a página 1: cada repasse conferido no período e ainda não rateado, com os 60% DELE (ele, 10/12/2026: "O rateio é por repasse, não do mês"; o
//   1º de Delta, que não fecha o mês, também entra, e os dois somam a parte da Geral do relatório, ao centavo); o "Não aparecem" (o repasse a
//   conferir, as congregações que ainda não mandaram repasse no mês); o período errado;
// - ratear: a divisão do desenho (Presidente 30% menos o dízimo do pastor, Tesouro Geral 60%, Convenção 10% mais o dízimo do pastor), o número
//   do ano, cada parte no livro de cada centro de custo da Geral (com o período do repasse), a auditoria; o mesmo repasse duas vezes (409); o
//   repasse que não trouxe nada (409);
// - a página 2, a congregação (o que foi rateado no mês de agora, sem as setas, como o desenho; uma linha por repasse, o mais novo primeiro) e a
//   área (só o escopo; o rateio de HOJE, como o desenho; a que escolhe uma); o mês pedido não muda nada (11/12/2026);
// - estornar com o motivo: a linha sai, os movimentos ganham o estorno, o relatório volta à lista e se rateia de novo; o "Último estorno";
// - a bateria de segurança: só a Geral vê a página 2, rateia e estorna (a área e a congregação recebem o MESMO 403, exista o rateio ou não); sem a
//   permissão, 403; sem sessão, 401; a confirmação recente (428); o 404 igual; lixo em cada campo (nada gravado); as corridas (dois rateios do mesmo
//   relatório juntos; dois estornos da mesma linha juntos);
// - o plano de volta B da 213: para sem mexer em nada com rateio feito; sem rateio, desfaz tudo, e a 213 volta de novo.
// Dados de mentira.
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, chamar, GERAL, LIDER, API, path, LIXO, hojeBr, sessao } = L;

const H = require(path.join(API, "FinRateio/index.js"));
const HB = require(path.join(API, "FinBlocos/index.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));
const RR = require(path.join(API, "shared/finRateio.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const geralSemFinanceiro = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const geralSemFator = sessao(TESOUREIRO_GERAL, { via: "SENHA", nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["financeiro"] });
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
const conselho = LIDER(TESOUREIRA_LOCAL, ["conselho_fiscal"], ["Central E2E"]);
const deDelta = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Delta E2E"]);

const hoje = hojeBr(), agora = R.mesDe(hoje), anterior = R.mesAnterior(agora), antes = R.mesAnterior(anterior);
const ontem = new Date(Date.parse(`${hoje}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
const ano = Number(hoje.slice(0, 4));
const centavos = (v) => Math.round(Number(v) * 100);
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);

async function aplicarMigracao(numero) {
  const fs = require("fs");
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
function blocoDaVolta() {
  const fs = require("fs");
  const texto = fs.readFileSync(path.join(API, "..", "sql", "migrations", "213_financeiro_rateio.sql"), "utf8");
  return texto.slice(texto.indexOf("/* VOLTA-213") + "/* VOLTA-213".length, texto.indexOf("VOLTA-213 */")).trim();
}
async function recusaNoBanco(texto) {
  try { await q(texto); return false; } catch (e) { return /CHECK|FOREIGN KEY|conflicted|duplicate key/i.test(String(e.message)); }
}
const TABELAS = ["FinRateios", "FinRateioRepasses", "FinMovimentosCentro", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
const pagina1 = (token, query = {}) => GET(H, "", token, query);
const ver = (token, id) => GET(H, "ver", token, { id: String(id) });
const ratear = (token, repasses) => POST(H, "ratear", token, { repasses });
const estornar = (token, corpo) => POST(H, "estornar", token, corpo);

const { spawn } = require("child_process");
async function disparar(chamadas) {
  const t0 = Date.now() + 6000 + chamadas.length * 600;
  return Promise.all(chamadas.map((spec) => new Promise((resolve) => {
    const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify({ ...spec, t0 })], { env: process.env });
    let saida = ""; p.stdout.on("data", (d) => { saida += d; });
    p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: -1 }); });
  })));
}
const TOK_GERAL = { tipo: "GERAL", membroId: TESOUREIRO_GERAL, permissoes: ["financeiro"] };

// um repasse de mentira (aceito: o último fecha o relatório, e a parte da Geral é 60% do que o mês trouxe, sem despesas: provisório). `de` e
// `ate`: o período (sem eles, o mês inteiro); `doMes`: o que o mês trouxe, com os anteriores (sem ele, só o deste)
let recibo = 9000;
async function fechamento(congregacaoId, mes, arrecadadoReais, { aceitoEm = "SYSUTCDATETIME()", ultimo = 1, situacao = "ACEITO", numero = 1, de = mes, ate = R.ultimoDia(mes),
  doMes = arrecadadoReais } = {}) {
  const arr = centavos(arrecadadoReais), mesTodo = centavos(doMes), pg = Math.floor((mesTodo * 60 + 50) / 100);
  const d = (cent) => (cent / 100).toFixed(2);
  const aceito = situacao === "ACEITO";
  recibo += 1;
  const cols = ["CongregacaoId", "Mes", "Numero", "De", "Ate", "Dizimos", "OfertaCulto", "OfertaVoluntaria", "Pix", "NPix", "Especie", "NFolhas", "VaiLevar", "Ultimo",
    "MandadoPor", "Situacao"];
  const vals = [congregacaoId, `'${mes}'`, numero, `'${de}'`, `'${ate}'`, d(arr), "0", "0", d(arr), 1, "0", 0, "0", ultimo, TESOUREIRA_LOCAL, `N'${situacao}'`];
  if (aceito) {
    cols.push("Entregue", "AceitoPor", "AceitoEm", "ReciboAno", "ReciboNumero", "Codigo");
    vals.push("0", TESOUREIRO_GERAL, aceitoEm, ano, recibo, `N'E2E${recibo}'`);
  }
  if (aceito && ultimo) {
    cols.push("Arrecadado", "Despesas", "Liquido", "ParteGeral", "FechamentoProvisorio");
    vals.push(d(mesTodo), "0", d(mesTodo), d(pg), 1);
  }
  return Number(await escalar(`INSERT INTO FinRepasses (${cols.join(", ")}) OUTPUT INSERTED.RepasseId VALUES (${vals.join(", ")})`));
}
const somaDoCentro = async (codigo) => centavos(await escalar(`SELECT ISNULL(SUM(m.Valor), 0) FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId
  WHERE cc.Codigo = N'${codigo}' AND (m.Tipo = 'RATEIO' OR m.EstornoDeId IN (SELECT MovimentoId FROM FinMovimentosCentro WHERE Tipo = 'RATEIO'))`));

(async () => {
  console.log(`== hoje (Belém): ${hoje} ==`);

  console.log("== a migração 213 (sobre a 207 a 212), três vezes ==");
  for (const n of [207, 208, 209, 210, 211, 212]) await aplicarMigracao(n);
  for (let i = 0; i < 3; i++) await aplicarMigracao(213);
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name IN (N'FinRateios', N'FinRateioRepasses')`)) === 2, "as 2 tabelas novas");
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.FinMovimentosCentro') AND name IN (N'RateioRepasseId', N'ParteRateio')`)) === 2,
    "as 2 colunas novas no livro dos centros");
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.check_constraints WHERE name IN (N'CK_FinRateios_Numero', N'CK_FinRateios_Percentuais', N'CK_FinRateioRepasses_Divisao',
    N'CK_FinRateioRepasses_Estorno', N'CK_FinMovimentosCentro_Rateio')`)) === 5, "os 5 CHECKs novos");
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name IN (N'IX_FinRateios_Dia', N'UX_FinRateioRepasses_Ativo', N'IX_FinRateioRepasses_Repasse',
    N'IX_FinRateioRepasses_Rateio', N'IX_FinRateioRepasses_Congregacao', N'IX_FinRateioRepasses_Estornado', N'IX_FinMovimentosCentro_RateioRepasse',
    N'UX_FinMovimentosCentro_ParteDaLinha', N'IX_FinRepasses_Conferidos')`)) === 9, "os 9 índices novos (uma vez só: a 213 rodou três vezes)");
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name = N'IX_FinRepasses_Fechados'`)) === 0,
    "o índice da 1ª versão (só o último repasse do mês) sai: a página 1 lê todo repasse aceito");

  for (const n of [214, 215, 216, 217, 218, 219, 235, 236, 237]) await aplicarMigracao(n);   // o deploy roda todas antes do código: a 235 (a fixa sai antes de dividir, #217)

  const CENTRAL = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Central E2E'`));
  const VILA = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Vila Nova E2E'`));
  const BETA = Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'Beta E2E'`));
  const areaBeta = Number(await escalar(`SELECT AreaId FROM Congregacoes WHERE CongregacaoId = ${BETA}`));
  const DELTA = Number(await escalar(`INSERT INTO Congregacoes (Nome, AreaId) OUTPUT INSERTED.CongregacaoId VALUES (N'Delta E2E', ${areaBeta})`));
  ok(CENTRAL > 0 && VILA > 0 && BETA > 0 && DELTA > 0, "as congregações do cenário");
  // os números do desenho: Cidade Jardim 2.160,00, Sede 5.916,00 e Canaã 588,00 (os 60%); aqui Central, Vila Nova e Beta
  const F_CENTRAL = await fechamento(CENTRAL, anterior, 3600);
  const F_VILA = await fechamento(VILA, anterior, 9860);
  const F_BETA = await fechamento(BETA, anterior, 980, { aceitoEm: "DATEADD(DAY, -1, SYSUTCDATETIME())" });
  const F_ZERO = await fechamento(VILA, antes, 0);                                          // o mês sem arrecadação: os 60% zero, não entra
  await fechamento(CENTRAL, agora, 500, { situacao: "MANDADO" });                           // o último de agora esperando a Geral: "a conferir"
  // Delta manda 2 repasses no mês anterior, R$ 1.000,01 cada: os 60% do 1º são R$ 600,01; os do 2º (o que fecha), R$ 600,00, e os dois somam a
  // parte da Geral do relatório, R$ 1.200,01 (cada um com os seus 60% arredondados daria R$ 1.200,02)
  const dd = (n) => `${anterior.slice(0, 8)}${String(n).padStart(2, "0")}`, ULT = R.ultimoDia(anterior);
  const D1 = await fechamento(DELTA, anterior, 1000.01, { ultimo: 0, numero: 1, ate: dd(10) });
  const D2 = await fechamento(DELTA, anterior, 1000.01, { numero: 2, de: dd(11), doMes: 2000.02 });
  const PER = `01 a ${ULT.slice(8, 10)}/${anterior.slice(5, 7)}`, PER_D1 = `01 a 10/${anterior.slice(5, 7)}`, PER_D2 = `11 a ${ULT.slice(8, 10)}/${anterior.slice(5, 7)}`;
  ok(F_CENTRAL > 0 && F_VILA > 0 && F_BETA > 0 && D1 > 0 && D2 > 0, "os repasses de mentira");
  // Vila Nova já lançou um dízimo neste mês e ainda não mandou repasse dele: é "a 1 que ainda não mandou repasse" do "Não aparecem"
  let rb = await POST(HB, "lote", geral, { serie: ano, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(rb.status === 201, "o lote 70.001 a 80.000", rb.body);
  ok((await POST(HB, "chegada", geral, { loteId: rb.body.loteId, ateFolha: 75000, data: `${anterior.slice(0, 8)}01` })).status === 200, "chegaram os blocos");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA);
  rb = await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: `${anterior.slice(0, 8)}02` });
  ok(rb.status === 200, "o bloco 1.401 entregue a Vila Nova", rb.body);
  const blocoVila = Number(await escalar(`SELECT BlocoId FROM FinBlocos WHERE Numero = 1401`));
  const saidaVila = Number(await escalar(`SELECT RegistroId FROM FinLivroBlocos WHERE Tipo = 'SAIDA' AND BlocoId = ${blocoVila}`));
  await q(`INSERT INTO FinFolhas (BlocoId, Folha, Destino, RegistradoPor, SaidaId) VALUES (${blocoVila}, 70051, 'LANCADA', ${TESOUREIRA_LOCAL}, ${saidaVila});
    INSERT INTO FinLancamentos (CongregacaoId, BlocoId, Folha, SaidaId, Dia, Referente, MesSoma, Tipo, Forma, Valor, NomeDigitado, RegistradoPor)
    VALUES (${VILA}, ${blocoVila}, 70051, ${saidaVila}, '${hoje}', 'ESTE_MES', '${agora}', N'DIZIMO', N'ESPECIE', 150.00, N'Fulano Teste', ${TESOUREIRA_LOCAL})`);

  console.log("== o banco recusa ==");
  ok(await recusaNoBanco(`INSERT INTO FinRateios (Ano, Numero, Dia, FeitoPor, PctPresidente, PctTesouro, PctConvencao, PctDizimoPastor)
    VALUES (${ano}, 1, '${hoje}', ${TESOUREIRO_GERAL}, 30, 60, 20, 10)`), "os percentuais que não somam 100");
  ok(await recusaNoBanco(`INSERT INTO FinRateios (Ano, Numero, Dia, FeitoPor, PctPresidente, PctTesouro, PctConvencao, PctDizimoPastor)
    VALUES (${ano + 1}, 1, '${hoje}', ${TESOUREIRO_GERAL}, 30, 60, 10, 10)`), "o ano que não é o do dia");
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinRateios`)) === 0, "nada gravado");

  console.log("== a página 1 ==");
  let r = await pagina1(geral);
  ok(r.status === 200 && r.body.de === hoje && r.body.ate === hoje && r.body.repasses.map((x) => x.id).join() === `${F_CENTRAL},${F_VILA},${D1},${D2}`
    && r.body.repasses[0].parteGeral === 216000 && r.body.repasses[1].parteGeral === 591600 && r.body.repasses.every((x) => !("provisorio" in x))
    && r.body.repasses[0].congregacao === "Central E2E" && r.body.repasses[0].periodo === PER
    && r.body.repasses[0].recibo.startsWith(`${ano}-`) && r.body.repasses[0].conferidoEm.slice(0, 10) === hoje && r.body.ultimo === null && r.body.alem === 0,
  "hoje: os 4 conferidos hoje, com os 60%, o período, o recibo e a hora (Beta, de ontem, e o mês sem arrecadação ficam fora)", r.body);
  ok(r.body.repasses[2].periodo === PER_D1 && r.body.repasses[2].parteGeral === 60001 && r.body.repasses[3].periodo === PER_D2 && r.body.repasses[3].parteGeral === 60000
    && 60001 + 60000 === centavos(await escalar(`SELECT ParteGeral FROM FinRepasses WHERE RepasseId = ${D2}`)),
  "uma linha por repasse: o 1º de Delta (que não fecha o mês) e o 2º, cada um com o período e os 60% dele; os dois somam a parte da Geral do relatório", r.body.repasses.slice(2));
  const semRepasse = Number(await escalar(`SELECT COUNT(*) FROM Congregacoes cg WHERE cg.Ativa = 1
    AND EXISTS (SELECT 1 FROM FinLancamentos l WHERE l.CongregacaoId = cg.CongregacaoId AND l.MesSoma = '${agora}' AND l.Valor IS NOT NULL)
    AND NOT EXISTS (SELECT 1 FROM FinRepasses x WHERE x.CongregacaoId = cg.CongregacaoId AND x.Mes = '${agora}')`));
  ok(semRepasse === 1 && r.body.naoAparecem === RR.naoAparecem({ aConferir: ["Central E2E"], semRepasse, mes: agora })
    && r.body.naoAparecem === `Central E2E (repasse a conferir), a 1 que ainda não mandou repasse de ${R.nomeDoMes(agora)} e os departamentos e secretarias (caixas próprios).`,
  `o "Não aparecem": o repasse esperando a Geral e as ${semRepasse} que ainda não mandaram repasse do mês`, r.body.naoAparecem);
  r = await pagina1(geral, { de: ontem, ate: hoje });
  ok(r.status === 200 && r.body.repasses.map((x) => x.id).join() === `${F_BETA},${F_CENTRAL},${F_VILA},${D1},${D2}`, "de ontem até hoje: os 5, na ordem da conferência", r.body.repasses);
  for (const [query, msg] of [[{ de: hoje, ate: ontem }, "O começo vem depois do fim: confira o período."], [{ de: "2027-02-30" }, "Confira o período."],
    [{ ate: "2999-01-01" }, "Depois de hoje: confira o período."], [{ de: "2020-01-01", ate: hoje }, "No máximo um ano de cada vez."]]) {
    r = await pagina1(geral, query);
    ok(r.status === 422 && r.body.mensagem === msg, `o período errado: ${JSON.stringify(query)}`, r.body);
  }

  console.log("== a segurança antes de ratear ==");
  const antesDaPorta = await retrato();
  r = await chamar(H, { acao: "", metodo: "GET", query: {} });
  ok(r.status === 401, "sem sessão: 401", r);
  for (const [rot, tok] of [["sem a permissão do Financeiro", geralSemFinanceiro], ["só o Conselho Fiscal", conselho]]) {
    for (const [acao, metodo] of [["", "GET"], ["ver", "GET"], ["ratear", "POST"], ["estornar", "POST"], ["nada", "GET"]]) {
      r = await chamar(H, { acao, metodo, token: tok, query: { id: "1" }, corpo: { repasses: [F_CENTRAL] } });
      ok(r.status === 403, `${rot}: ${metodo} ${acao || "(a página)"} é 403`, r.body);
    }
  }
  for (const [rot, tok] of [["a congregação", local], ["a área", area]]) {
    const a = await ver(tok, 1), b = await ver(tok, 999999);
    ok(a.status === 403 && igual(a, b), `${rot}: a página 2 é o mesmo 403, exista o rateio ou não`, [a, b]);
    const c1 = await ratear(tok, [F_CENTRAL]), c2 = await ratear(tok, [999999]);
    ok(c1.status === 403 && igual(c1, c2) && c1.body.mensagem === "O rateio é da Tesouraria Geral.", `${rot}: ratear é o mesmo 403, exista o relatório ou não`, [c1, c2]);
    const e1 = await estornar(tok, { rateio: 1, linhas: [1], motivo: "x" }), e2 = await estornar(tok, { rateio: 999999, linhas: [1], motivo: "x" });
    ok(e1.status === 403 && igual(e1, e2), `${rot}: estornar é o mesmo 403`, [e1, e2]);
  }
  ok((await retrato()) === antesDaPorta, "nada gravado pelas recusas da porta");

  console.log("== lixo no ratear (nada gravado) ==");
  let quebras = [];
  const antesDoLixo = await retrato();
  const candidatos = new Set([F_CENTRAL, F_VILA, F_BETA, D1, D2]);
  for (const v of LIXO.concat([[F_CENTRAL, F_CENTRAL], [F_CENTRAL, "x"], [0], [-5], [2 ** 40], Array.from({ length: 501 }, (_, i) => i + 1)])) {
    if (Array.isArray(v) && v.length && v.length <= 500 && v.every((id) => candidatos.has(id)) && new Set(v).size === v.length) continue;   // é um pedido de verdade
    const corpo = v === undefined ? {} : { repasses: v };
    const x = await POST(H, "ratear", geral, corpo);
    if (![409, 422].includes(x.status) || /SELECT |INSERT |mssql|at Object/i.test(JSON.stringify(x.body))) quebras.push(`${JSON.stringify(v).slice(0, 40)} -> ${x.status} ${JSON.stringify(x.body).slice(0, 100)}`);
  }
  ok(quebras.length === 0, "ratear com lixo: sempre 409 ou 422, sem vazamento", quebras.slice(0, 5));
  ok((await retrato()) === antesDoLixo, "ratear com lixo não grava nada");
  r = await ratear(geral, Array.from({ length: 501 }, (_, i) => i + 1));
  ok(r.status === 422 && r.body.mensagem === "No máximo 500 repasses num rateio.", "mais de 500 de uma vez: 422", r.body);
  r = await ratear(geral, [F_CENTRAL, 999999]);
  ok(r.status === 409 && r.body.mensagem === "Um dos repasses marcados já foi rateado ou mudou. Confira a lista de novo.", "um relatório que não existe na lista: 409, nada rateado", r.body);
  r = await ratear(geral, [F_ZERO]);
  ok(r.status === 409, "o repasse que não trouxe nada não se rateia", r.body);

  console.log("== ratear ==");
  r = await ratear(geral, [F_BETA, F_CENTRAL, F_VILA]);
  const NUM1 = RR.numeroDoRateio(ano, 1);
  ok(r.status === 201 && r.body.numero === NUM1
    && r.body.mensagem === `Rateio ${NUM1} feito: os 60% de 3 repasses, R$ 8.664,00, foram para o Presidente, o Tesouro Geral e a Convenção.`, "rateou os 3: o número do ano e a mensagem", r.body);
  const RAT1 = r.body.id;
  const linhas1 = await q(`SELECT RateioRepasseId, RepasseId, CongregacaoId, CONVERT(char(10), Mes, 23) AS Mes, ParteGeral, Presidente, DizimoPastor, Tesouro, Fundo
    FROM FinRateioRepasses WHERE RateioId = ${RAT1} ORDER BY RateioRepasseId`);
  const div = (l) => [l.ParteGeral, l.Presidente, l.DizimoPastor, l.Tesouro, l.Fundo].map(centavos).join();
  ok(linhas1.length === 3 && linhas1.map((x) => Number(x.RepasseId)).join() === `${F_BETA},${F_CENTRAL},${F_VILA}`
    && div(linhas1[0]) === "58800,15876,1764,35280,5880" && div(linhas1[1]) === "216000,58320,6480,129600,21600" && div(linhas1[2]) === "591600,159732,17748,354960,59160"
    && linhas1.every((x) => x.Mes === anterior), "as 3 linhas com a divisão do desenho (Canaã 588,00; Cidade Jardim 2.160,00; Sede 5.916,00)", linhas1);
  const movs1 = await q(`SELECT m.ParteRateio, cc.Codigo, m.Valor, CONVERT(char(10), m.DataMovimento, 23) AS Dia, m.Descricao, m.CriadoPor
    FROM FinMovimentosCentro m JOIN FinCentrosCusto cc ON cc.CentroCustoId = m.CentroCustoId WHERE m.RateioRepasseId IN (${linhas1.map((x) => x.RateioRepasseId).join()})`);
  ok(movs1.length === 12 && movs1.every((x) => x.Dia === hoje && Number(x.CriadoPor) === TESOUREIRO_GERAL)
    && movs1.filter((x) => x.ParteRateio === "PRESIDENTE").every((x) => x.Codigo === "GERAL_PRESIDENTE")
    && movs1.filter((x) => x.ParteRateio === "TESOURO").every((x) => x.Codigo === "GERAL_TESOURO")
    && movs1.filter((x) => ["FUNDO", "DIZIMO_PASTOR"].includes(x.ParteRateio)).every((x) => x.Codigo === "GERAL_CONVENCAO")
    && movs1.some((x) => x.Descricao === `Dízimo do pastor · rateio ${NUM1} · Vila Nova E2E, ${PER}`)
    && movs1.some((x) => x.Descricao === `Rateio ${NUM1} · Central E2E, ${PER}`), "12 movimentos: cada parte no livro do centro dela, hoje, com a descrição (o período do repasse)", movs1);
  ok(await somaDoCentro("GERAL_PRESIDENTE") === 233928 && await somaDoCentro("GERAL_TESOURO") === 519840 && await somaDoCentro("GERAL_CONVENCAO") === 112632,
    "os livros: Presidente 2.339,28, Tesouro Geral 5.198,40, Convenção 1.126,32 (somam 8.664,00)");
  ok(Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinRateios' AND RegistroId = ${RAT1} AND Acao = N'FIN_RATEIO'`)) === 1, "a auditoria do rateio");
  r = await ratear(geral, [F_CENTRAL]);
  ok(r.status === 409, "o mesmo relatório de novo: 409", r.body);
  r = await pagina1(geral, { de: ontem, ate: hoje });
  ok(r.status === 200 && r.body.repasses.map((x) => x.id).join() === `${D1},${D2}` && r.body.ultimo === RAT1, "a página 1 fica só com os de Delta e aponta o último rateio", r.body);

  console.log("== o banco recusa (com o rateio feito) ==");
  const L1 = Number(linhas1[1].RateioRepasseId);
  ok(await recusaNoBanco(`INSERT INTO FinRateioRepasses (RateioId, RepasseId, CongregacaoId, Mes, ParteGeral, Presidente, DizimoPastor, Tesouro, Fundo)
    VALUES (${RAT1}, ${F_CENTRAL}, ${CENTRAL}, '${anterior}', 2160, 583.20, 64.80, 1296, 216)`), "o mesmo relatório em dois rateios que valem");
  ok(await recusaNoBanco(`INSERT INTO FinRateioRepasses (RateioId, RepasseId, CongregacaoId, Mes, ParteGeral, Presidente, DizimoPastor, Tesouro, Fundo, EstornadoEm, EstornadoPor, MotivoEstorno)
    VALUES (${RAT1}, ${F_CENTRAL}, ${VILA}, '${anterior}', 2160, 583.20, 64.80, 1296, 216, SYSUTCDATETIME(), ${TESOUREIRO_GERAL}, N'x')`), "a linha com a congregação errada (a chave composta)");
  ok(await recusaNoBanco(`INSERT INTO FinRateioRepasses (RateioId, RepasseId, CongregacaoId, Mes, ParteGeral, Presidente, DizimoPastor, Tesouro, Fundo, EstornadoEm, EstornadoPor, MotivoEstorno)
    VALUES (${RAT1}, ${F_CENTRAL}, ${CENTRAL}, '${anterior}', 2160, 583.20, 64.80, 1296, 215, SYSUTCDATETIME(), ${TESOUREIRO_GERAL}, N'x')`), "a divisão que não fecha");
  ok(await recusaNoBanco(`UPDATE FinRateioRepasses SET EstornadoEm = SYSUTCDATETIME() WHERE RateioRepasseId = ${L1}`), "o estorno pela metade (sem quem e o motivo)");
  const PRES = Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE Codigo = N'GERAL_PRESIDENTE'`));
  ok(await recusaNoBanco(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor) VALUES (${PRES}, 'RATEIO', 10, '${hoje}', N'x', ${TESOUREIRO_GERAL})`),
    "o movimento RATEIO sem a linha");
  ok(await recusaNoBanco(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor, RateioRepasseId, ParteRateio)
    VALUES (${PRES}, 'RATEIO', -10, '${hoje}', N'x', ${TESOUREIRO_GERAL}, ${L1}, N'FUNDO')`), "o movimento RATEIO negativo");
  ok(await recusaNoBanco(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor, RateioRepasseId, ParteRateio)
    VALUES (${PRES}, 'RATEIO', 10, '${hoje}', N'x', ${TESOUREIRO_GERAL}, ${L1}, N'PRESIDENTE')`), "a mesma parte da mesma linha duas vezes");
  ok(await recusaNoBanco(`INSERT INTO FinMovimentosCentro (CentroCustoId, Tipo, Valor, DataMovimento, Descricao, CriadoPor, RateioRepasseId, ParteRateio)
    VALUES (${PRES}, 'ABERTURA', 10, '${hoje}', N'x', ${TESOUREIRO_GERAL}, ${L1}, N'PRESIDENTE')`), "outro tipo de movimento com a linha do rateio");

  console.log("== a página 2 ==");
  r = await ver(geral, RAT1);
  ok(r.status === 200 && r.body.rateio.numero === NUM1 && r.body.rateio.dia === hoje && r.body.rateio.feitoEm.slice(0, 10) === hoje
    && r.body.total.parteGeral === 866400 && r.body.total.presidente === 233928 && r.body.total.tesouro === 519840 && r.body.total.convencao === 112632
    && r.body.total.dizimoPastor === 25992 && r.body.ativas === 3 && r.body.linhas.length === 3 && r.body.linhas[2].congregacao === "Vila Nova E2E"
    && r.body.linhas[2].presidente === 159732 && r.body.linhas[2].convencao === 76908 && r.body.ultimoEstorno === null
    && JSON.stringify(r.body.rateio.percentuais) === JSON.stringify({ presidente: 30, tesouro: 60, convencao: 10, dizimoPastor: 10 }), "o rateio feito: o total, cada linha e os percentuais da hora", r.body);
  const n1 = await ver(geral, 999999), n2 = await GET(H, "ver", geral, { id: "abc" });
  ok(n1.status === 404 && igual(n1, n2), "o rateio que não existe e o id de lixo: o mesmo 404", [n1, n2]);

  console.log("== a congregação e a área ==");
  r = await pagina1(local);
  // a congregação vê o que foi rateado no mês de agora, sem as setas, como o desenho (11/12/2026): o repasse do mês anterior, rateado hoje, aparece
  ok(r.status === 200 && r.body.nivel === "local" && r.body.congregacao === "Vila Nova E2E" && r.body.mes === agora && r.body.linhas.length === 1
    && r.body.linhas[0].parteGeral === 591600 && r.body.linhas[0].rateio === NUM1 && r.body.linhas[0].conferido === hoje && r.body.total.presidente === 159732
    && r.body.linhas[0].periodo === PER && !("meses" in r.body) && !("repasses" in r.body),
  "a congregação: os 60% dela rateados no mês de agora, para onde foram (sem os meses das setas e nada da página 1)", r.body);
  // a área vê o rateio de HOJE, como o desenho (a resposta dele de 11/12/2026: sem o mês a mês), na ordem em que a Geral conferiu
  r = await pagina1(area);
  ok(r.status === 200 && r.body.nivel === "area" && r.body.linhas.map((x) => x.congregacao).join() === "Central E2E,Vila Nova E2E" && r.body.total.parteGeral === 216000 + 591600
    && r.body.congregacoes.length === 2 && r.body.linhas.every((x) => x.rateioDia === hoje) && r.body.mes === agora && !("meses" in r.body),
  "a área: o rateio de hoje das 2 congregações dela (Beta, de outra área, fica fora), sem os meses para as setas", r.body);
  const areaComMes = await pagina1(area, { mes: agora });
  ok(areaComMes.status === 200 && igual(areaComMes, r), "a área que pede um mês: continua o de hoje", areaComMes.body);
  r = await pagina1(area, { congregacao: String(CENTRAL) });
  ok(r.status === 200 && r.body.linhas.map((x) => x.congregacao).join() === "Central E2E", "a área escolhe uma: só a Central", r.body);
  // o rateio que não é de hoje sai da área; o deste mês fica na congregação; o de um mês que passou sai das duas
  if (hoje !== agora) {   // no dia 1 não há dia de antes no mesmo mês
    await q(`UPDATE FinRateios SET Dia = '${agora}' WHERE RateioId = ${RAT1}`);
    const areaDia1 = await pagina1(area), localDia1 = await pagina1(local);
    await q(`UPDATE FinRateios SET Dia = '${hoje}' WHERE RateioId = ${RAT1}`);
    ok(areaDia1.status === 200 && areaDia1.body.linhas.length === 0 && areaDia1.body.total.parteGeral === 0
      && localDia1.status === 200 && localDia1.body.linhas.length === 1 && localDia1.body.linhas[0].rateioDia === agora,
    "o rateio do dia 1: a área não o vê hoje; a congregação, sim (é deste mês)", { area: areaDia1.body, local: localDia1.body.linhas });
  }
  await q(`UPDATE FinRateios SET Dia = '${R.ultimoDia(anterior)}', Ano = YEAR('${R.ultimoDia(anterior)}') WHERE RateioId = ${RAT1}`);
  const areaPassado = await pagina1(area), localPassado = await pagina1(local);
  await q(`UPDATE FinRateios SET Dia = '${hoje}', Ano = YEAR('${hoje}') WHERE RateioId = ${RAT1}`);
  ok(areaPassado.status === 200 && areaPassado.body.linhas.length === 0 && localPassado.status === 200 && localPassado.body.linhas.length === 0
    && localPassado.body.mes === agora && localPassado.body.total.parteGeral === 0,
  "o rateio do fim do mês que passou: nem a área (não é de hoje) nem a congregação (não é deste mês)", { area: areaPassado.body, local: localPassado.body });
  const fora = await pagina1(area, { congregacao: String(BETA) }), naoHa = await pagina1(area, { congregacao: "999999" }), lixo = await pagina1(area, { congregacao: "abc" });
  ok(fora.status === 404 && igual(fora, naoHa) && igual(fora, lixo), "a congregação de outra área, a que não existe e o lixo: o mesmo 404", [fora, naoHa, lixo]);
  // sem as setas, o mês pedido não muda nada: nem o de antes, nem o de lixo (a congregação vê sempre o mês de agora)
  const localAgora = await pagina1(local);
  for (const m of [anterior, antes, "2027-01-15", "abc", "2027-13-01", "' OR 1=1 --"]) {
    r = await pagina1(local, { mes: m });
    ok(r.status === 200 && igual(r, localAgora), `a congregação que pede o mês ${m}: continua o de agora`, r.body);
  }

  console.log("== estornar ==");
  const LV = Number(linhas1[2].RateioRepasseId), LC = Number(linhas1[1].RateioRepasseId);
  r = await estornar(geralSemFator, { rateio: RAT1, linhas: [LV], motivo: "o relatório de Vila Nova vai ser refeito" });
  ok(r.status === 428, "sem a confirmação recente: 428", r.body);
  quebras = [];
  const antesDoLixoE = await retrato();
  const BASE = { rateio: RAT1, linhas: [LV], motivo: "o relatório de Vila Nova vai ser refeito" };
  for (const campo of ["rateio", "linhas", "motivo"]) for (const v of LIXO) {
    if (campo === "motivo" && typeof v === "string" && v.trim() && v.length <= 300) continue;   // um texto que cabe é um motivo de verdade
    if (campo === "linhas" && Array.isArray(v) && v.length && v.every(Number.isInteger)) continue;   // uma lista de ids pode ser uma linha de verdade
    const corpo = { ...BASE };
    if (v === undefined) delete corpo[campo]; else corpo[campo] = v;
    const x = await estornar(geral, corpo);
    if (![404, 409, 422].includes(x.status) || /SELECT |INSERT |mssql|at Object/i.test(JSON.stringify(x.body))) quebras.push(`${campo}=${JSON.stringify(v).slice(0, 40)} -> ${x.status} ${JSON.stringify(x.body).slice(0, 100)}`);
  }
  ok(quebras.length === 0, "estornar com lixo: sempre 404, 409 ou 422, sem vazamento", quebras.slice(0, 5));
  ok((await retrato()) === antesDoLixoE, "estornar com lixo não grava nada");
  r = await estornar(geral, { rateio: RAT1, linhas: [LV], motivo: "  " });
  ok(r.status === 422 && r.body.mensagem === "Diga o motivo do estorno.", "sem o motivo: 422", r.body);
  r = await estornar(geral, { rateio: 999999, linhas: [LV], motivo: "x" });
  const r2 = await estornar(geral, { rateio: RAT1, linhas: [999999], motivo: "x" });
  ok(r.status === 404 && igual(r, r2), "o rateio que não existe e a linha de outro rateio: o mesmo 404", [r, r2]);
  r = await estornar(geral, BASE);
  ok(r.status === 201 && r.body.mensagem === `Estornada 1 linha do rateio ${NUM1}, com o motivo. O repasse volta para a lista do que ratear.`, "estornou a linha de Vila Nova", r.body);
  const lv = await um(`SELECT EstornadoEm, EstornadoPor, MotivoEstorno FROM FinRateioRepasses WHERE RateioRepasseId = ${LV}`);
  const estornos = await q(`SELECT e.Valor, m.Valor AS Original, e.Descricao, CONVERT(char(10), e.DataMovimento, 23) AS Dia, e.RateioRepasseId FROM FinMovimentosCentro e
    JOIN FinMovimentosCentro m ON m.MovimentoId = e.EstornoDeId WHERE m.RateioRepasseId = ${LV}`);
  ok(lv.EstornadoEm && Number(lv.EstornadoPor) === TESOUREIRO_GERAL && lv.MotivoEstorno === BASE.motivo && estornos.length === 4
    && estornos.every((x) => centavos(x.Valor) === -centavos(x.Original) && x.Descricao === BASE.motivo && x.Dia === hoje && x.RateioRepasseId === null),
  "a linha estornada (quem, quando, o motivo) e os 4 movimentos dela com o estorno contrário, hoje", { lv, estornos });
  ok(await somaDoCentro("GERAL_PRESIDENTE") === 233928 - 159732 && await somaDoCentro("GERAL_TESOURO") === 519840 - 354960 && await somaDoCentro("GERAL_CONVENCAO") === 112632 - 76908,
    "os livros voltaram a parte de Vila Nova");
  ok(Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinRateioRepasses' AND RegistroId = ${RAT1} AND Acao = N'FIN_RATEIO_ESTORNO'`)) === 1, "a auditoria do estorno");
  r = await estornar(geral, BASE);
  ok(r.status === 409 && r.body.mensagem === "Uma das linhas já foi estornada. Confira o rateio de novo.", "estornar de novo: 409", r.body);
  r = await pagina1(geral, { de: ontem, ate: hoje });
  ok(r.status === 200 && r.body.repasses.map((x) => x.id).join() === `${F_VILA},${D1},${D2}`, "Vila Nova volta para a lista do que ratear", r.body.repasses);
  r = await pagina1(local);
  ok(r.status === 200 && r.body.linhas.length === 0 && r.body.total.parteGeral === 0, "a congregação não vê mais o rateio estornado", r.body);
  r = await ver(geral, RAT1);
  ok(r.status === 200 && r.body.ativas === 2 && r.body.total.parteGeral === 216000 + 58800 && r.body.linhas.find((x) => x.id === LV).estornado === true
    && r.body.linhas.find((x) => x.id === LV).motivo === BASE.motivo && r.body.ultimoEstorno.rateio === RAT1
    && r.body.ultimoEstorno.texto === `${hoje.slice(8, 10)}/${hoje.slice(5, 7)}, Vila Nova E2E · ${BASE.motivo} · ${await escalar(`SELECT Nome FROM MembroReferencia WHERE MembroId = ${TESOUREIRO_GERAL}`)}, com o motivo`,
  "a página 2: a linha riscada com o motivo, o total sem ela e o último estorno", r.body);

  console.log("== ratear de novo e as corridas ==");
  r = await ratear(geral, [F_VILA]);
  ok(r.status === 201 && r.body.numero === RR.numeroDoRateio(ano, 2), "Vila Nova rateada de novo: o rateio 2", r.body);
  const RAT2 = r.body.id;
  const F_NOVO = await fechamento(DELTA, antes, 1000);
  const [c1, c2] = await disparar([{ handler: "finRateio", acao: "ratear", token: TOK_GERAL, corpo: { repasses: [F_NOVO] } },
    { handler: "finRateio", acao: "ratear", token: TOK_GERAL, corpo: { repasses: [F_NOVO] } }]);
  ok([c1.status, c2.status].sort().join() === "201,409" && Number(await escalar(`SELECT COUNT(*) FROM FinRateioRepasses WHERE RepasseId = ${F_NOVO}`)) === 1,
    "dois rateios do mesmo relatório juntos: um vence, o outro 409", [c1, c2]);
  const RAT3 = Number(await escalar(`SELECT RateioId FROM FinRateioRepasses WHERE RepasseId = ${F_NOVO}`));
  const LN = Number(await escalar(`SELECT RateioRepasseId FROM FinRateioRepasses WHERE RepasseId = ${F_NOVO}`));
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinRateios WHERE Ano = ${ano}`)) === 3, "nenhum número de rateio perdido nem repetido");
  const [e1, e2] = await disparar([{ handler: "finRateio", acao: "estornar", token: TOK_GERAL, corpo: { rateio: RAT3, linhas: [LN], motivo: "lançado no mês errado" } },
    { handler: "finRateio", acao: "estornar", token: TOK_GERAL, corpo: { rateio: RAT3, linhas: [LN], motivo: "lançado no mês errado" } }]);
  ok([e1.status, e2.status].sort().join() === "201,409" && Number(await escalar(`SELECT COUNT(*) FROM FinMovimentosCentro e JOIN FinMovimentosCentro m ON m.MovimentoId = e.EstornoDeId
    WHERE m.RateioRepasseId = ${LN}`)) === 4, "dois estornos da mesma linha juntos: um vence, o outro 409 (4 estornos, não 8)", [e1, e2]);
  ok(RAT2 > RAT1, "os rateios em ordem");

  console.log("== os 2 repasses de Delta, cada um com os seus 60% ==");
  r = await ratear(geral, [D1, D2]);
  const NUM4 = RR.numeroDoRateio(ano, 4);
  ok(r.status === 201 && r.body.numero === NUM4 && r.body.mensagem === `Rateio ${NUM4} feito: os 60% de 2 repasses, R$ 1.200,01, foram para o Presidente, o Tesouro Geral e a Convenção.`,
    "o rateio dos 2 repasses de Delta: R$ 1.200,01, a parte da Geral do relatório", r.body);
  const linhas4 = await q(`SELECT RepasseId, ParteGeral FROM FinRateioRepasses WHERE RateioId = ${r.body.id} ORDER BY RateioRepasseId`);
  const movs4 = await q(`SELECT m.Descricao FROM FinMovimentosCentro m JOIN FinRateioRepasses x ON x.RateioRepasseId = m.RateioRepasseId WHERE x.RateioId = ${r.body.id}`);
  ok(linhas4.map((x) => `${x.RepasseId}:${centavos(x.ParteGeral)}`).join() === `${D1}:60001,${D2}:60000`
    && movs4.some((x) => x.Descricao === `Rateio ${NUM4} · Delta E2E, ${PER_D1}`) && movs4.some((x) => x.Descricao === `Rateio ${NUM4} · Delta E2E, ${PER_D2}`),
  "uma linha por repasse, e o livro diz o período de cada um", { linhas4, movs4 });
  r = await pagina1(deDelta);
  ok(r.status === 200 && r.body.mes === agora && r.body.linhas.map((x) => `${x.periodo}:${x.parteGeral}`).join() === `${PER_D2}:60000,${PER_D1}:60001`
    && r.body.total.parteGeral === 120001, "a congregação: uma linha por repasse, o mais novo primeiro, e os 60% do mês", r.body);

  console.log("== o plano de volta B da 213 ==");
  const antesDaVolta = await retrato();
  let parou = false;
  try { await q(blocoDaVolta()); } catch (e) { parou = /50213|já há rateio feito/.test(String(e.message)); }
  ok(parou && (await retrato()) === antesDaVolta && Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name = N'FinRateios'`)) === 1,
    "com rateio feito, a volta para sem mexer em nada");
  // sem rateio (só neste banco de teste): a volta desfaz tudo, e a 213 volta de novo
  await q(`DELETE e FROM FinMovimentosCentro e JOIN FinMovimentosCentro m ON m.MovimentoId = e.EstornoDeId WHERE m.Tipo = 'RATEIO';
    DELETE FROM FinMovimentosCentro WHERE Tipo = 'RATEIO'; DELETE FROM FinRateioRepasses; DELETE FROM FinRateios;`);
  await q(blocoDaVolta());
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name IN (N'FinRateios', N'FinRateioRepasses')`)) === 0
    && Number(await escalar(`SELECT COUNT(*) FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.FinMovimentosCentro') AND name IN (N'RateioRepasseId', N'ParteRateio')`)) === 0
    && Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name = N'IX_FinRepasses_Conferidos'`)) === 0, "sem rateio, a volta desfaz as tabelas, as colunas e o índice");
  await aplicarMigracao(213);
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.tables WHERE name IN (N'FinRateios', N'FinRateioRepasses')`)) === 2
    && Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name = N'IX_FinRepasses_Conferidos'`)) === 1, "e a 213 volta inteira depois da volta");

  fim("e2e-213 (o rateio dos 60% da Geral)");
})().catch((e) => { console.error(e); process.exit(1); });
