// e2e-217b-financeiro-despesa-fixa.js — FASE 10, Financeiro (módulo 2), a 2ª leva, issue #217: A DESPESA FIXA SAI ANTES DE DIVIDIR OS 60% E 40% (a
// migração 235; a regra em shared/finRepasses.js e shared/finSaldos.js; o aceite em shared/finRepassesDb.js) contra o SQL Server de verdade. O sim dele
// em 22/12/2026, com a Conta 1: 3.000,00 − 900,00 = 2.100,00; a Geral 1.260,00 e a congregação 840,00.
// Base: cenario-200, numa instância própria (dados de mentira):
//   E2E_INSTANCIA=psc8 E2E_BANCO=ieadespa_d217 E2E_CS='Server=(localdb)\psc8;Database=ieadespa_d217;Integrated Security=true' BASE=cenario-200 \
//     bash rodar.sh roteiro e2e-217b-financeiro-despesa-fixa.js
// Cobre, pelas rotas, as 3 contas do plano aprovado em fevereiro de 2027, uma em cada congregação:
// - Vila Nova (Conta 1): o aluguel de 900,00, pago antes do 1º repasse; Central (Conta 2): o de janeiro, com janeiro fechado, entra em fevereiro
//   junto com o de fevereiro (1.800,00); Beta (Conta 3): a obra de 4.000,00, que consome fevereiro inteiro e acaba no 1º repasse de março;
// - em cada passo, todas as telas: o repasse (o mandar, o receber, o recibo), o rateio, o caixa da congregação, os 3 números, o tesouro, o relatório
//   do mês, a folha do mural, os gráficos e o contador; e a conta que nunca muda: o total = o que é das congregações + o que é da Geral;
// - o mês reaberto: o que saiu antes de dividir continua (a diferença volta pelo acerto); o mês que fica menor que as fixas devolve a sobra, que sai do
//   próximo repasse; a 2ª reabertura devolve de novo, sem passar do que está coberto;
// - as corridas de verdade (processos com a conexão própria): o aceite × o pagamento da fixa, e o mesmo aceite duas vezes: a fixa nunca sai duas vezes;
// - as quatro condições do dinheiro, cada uma com um valor próprio (o portão de 22/12: desfeitas, nada acusava): só a PAGA sai do repasse (a aceita
//   de 70,00, não), só a FIXA (a comum de 60,00 sai do caixa), só no mês dela (a de abril, de 80,00, paga em março, espera abril), e o rateio que conta
//   os repasses de antes já sem a fixa (R$ 0,02, e não R$ 0,01);
// - a fixa cadastrada até o dia 5 com o mês dela já fechado pela congregação: ao ser paga, passa para o mês do repasse de onde sai;
// - a migração 235: três vezes, os CHECKs e os índices, a volta livre sem fixa coberta e parada (THROW 50235) depois da primeira;
//   na primeira vez, com um mês fechado provisório, ela para sem mudar nada; com a coluna já criada, não confere mais (o portão de 22/12, I-1).
// O relógio (relogio.js) anda em 2027: 02/02, 05/02, 10/02, 01/03, 10/03, 20/03, 25/03, 29/03 e 02/04.
const RELOGIO = require("./relogio");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path } = L;
const fs = require("fs");
const { spawn } = require("child_process");

RELOGIO.fixar("2027-02-02T15:00:00Z");
// a nota da despesa comum: no LocalDB o Blob não existe (o armazém de mentira dos outros roteiros)
const st = require(path.join(API, "shared/storage.js"));
st.salvarNotaDespesa = async () => `dsn-${Date.now()}-e2e`;
st.excluirDocumento = async () => true;
const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));
const HP = require(path.join(API, "FinRepasses/index.js"));
const HD = require(path.join(API, "FinDespesas/index.js"));
const HRT = require(path.join(API, "FinRateio/index.js"));
const HS = require(path.join(API, "FinSaldoCongregacoes/index.js"));
const HT = require(path.join(API, "FinTesouro/index.js"));
const HR = require(path.join(API, "FinRelatorioMes/index.js"));
const HM = require(path.join(API, "FinMural/index.js"));
const HG = require(path.join(API, "FinGraficos/index.js"));
const HK = require(path.join(API, "FinContador/index.js"));
const HF = require(path.join(API, "FinFechamento/index.js"));
const FDB = require(path.join(API, "shared/finFechamentoMesDb.js"));
const { getPool } = require(path.join(API, "shared/db.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CF_ANA = 7902171, CF_PAULO = 7902172, CF_SERGIO = 7902173;
let CENTRAL, VILA, BETA;
// as sessões nascem com o relógio de agora: refeitas a cada salto
let S = {};
const irPara = (iso) => {
  RELOGIO.fixar(iso);
  S = {
    geral: GERAL(TESOUREIRO_GERAL, ["financeiro"]),
    vila: LIDER(TESOUREIRA_LOCAL, ["financeiro", "despesas"], ["Vila Nova E2E"]),
    // quem cadastra a despesa é a congregação ou a área (a Geral só aceita e paga)
    area: LIDER(TESOUREIRA_LOCAL, ["financeiro", "despesas"], ["Central E2E", "Vila Nova E2E", "Beta E2E"], "AREA"),
    ana: LIDER(CF_ANA, ["conselho_fiscal"], ["Central E2E"]), paulo: LIDER(CF_PAULO, ["conselho_fiscal"], ["Central E2E"]), sergio: LIDER(CF_SERGIO, ["conselho_fiscal"], ["Central E2E"])
  };
};
const c = (reais) => Math.round(reais * 100);
const txt = (reais) => reais.toFixed(2).replace(".", ",");
const cent = (v) => Math.round(Number(v) * 100);

async function aplicarMigracao(numero) {
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
function blocoDaVolta() {
  const texto = fs.readFileSync(path.join(API, "..", "sql", "migrations", "235_financeiro_despesa_fixa.sql"), "utf8");
  return texto.slice(texto.indexOf("/* VOLTA-235") + "/* VOLTA-235".length, texto.indexOf("VOLTA-235 */")).trim();
}
async function recusaNoBanco(texto) {
  try { await q(texto); return false; } catch (e) { return /CHECK|FOREIGN KEY|conflicted|duplicate key|UNIQUE/i.test(String(e.message)); }
}
const existe235 = async () => [await escalar(`SELECT COL_LENGTH('dbo.FinRepasses', 'Fixas')`), await escalar(`SELECT OBJECT_ID('dbo.FinDespesasCobertas', 'U')`),
  await escalar(`SELECT COL_LENGTH('dbo.FinMesesAcertos', 'DespesasVolta')`)].map((x) => x !== null);

// ---- os atos, pelas rotas ----
let folha = {};
const lancar = async (cong, dia, valor) => {
  const n = folha[cong]++;
  const r = await POST(HL, "salvar", S.geral, { congregacaoId: cong, dia, linhas: [{ folha: n, referente: "ESTE_MES", tipo: "DIZIMO", forma: "ESPECIE", valor: txt(valor), pessoa: { nome: "Fulano Teste" } }] });
  if (r.status !== 200) throw new Error(`lançar ${n}: ${JSON.stringify(r.body)}`);
  return n;
};
const mandar = async (cong, valor, ultimo) => {
  const r = await POST(HP, "mandar", S.geral, { congregacaoId: cong, vaiLevar: txt(valor), ultimo });
  if (!r.body.id) throw new Error(`mandar: ${JSON.stringify(r.body)}`);
  return r.body.id;
};
const painel = async (cong) => (await GET(HP, "", S.geral, { congregacaoId: String(cong) })).body;
// a folha em espécie corrigida para menos já tinha ido à Geral: a congregação só leva o que passa disso
const levar = async (cong) => Math.max((await painel(cong)).comEla, 0) / 100;
const aceitar = (id, valor) => POST(HP, "aceitar", S.geral, { id, entregue: txt(valor) });
// a comum leva a nota: sem ela a Geral não paga (#354); a fixa, não
const PNG = { tipo: "image/png", nome: "nota.png", base64: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]).toString("base64") };
async function fixaAceita(cong, tipo, detalhe, valor, dia, jeito = "FIXA") {
  let r = await POST(HD, "cadastrar", S.area, { congregacaoId: cong, tipoId: tipo, detalhe, valor: txt(valor), dia, quemPaga: "GERAL", ...(jeito === "COMUM" ? { nota: PNG } : {}) });
  if (r.status !== 201) throw new Error(`cadastrar: ${JSON.stringify(r.body)}`);
  const id = r.body.id;
  r = await POST(HD, "aceitar", S.geral, { id, jeito });
  if (r.status !== 200) throw new Error(`aceitar a despesa: ${JSON.stringify(r.body)}`);
  return id;
}
const pagar = (id, dia) => POST(HD, "pagar", S.geral, { id, de: "CONTA_GERAL", dia });

// ---- o que cada tela mostra ----
const numeros = async () => (await GET(HS, "", S.geral)).body.numeros.map((x) => x.valor);
const caixa = async (cong) => (await GET(HS, "", S.geral, { congregacao: String(cong) })).body.congregacao;
const linhas = (cx) => cx.linhas.map((l) => `${l.dia} ${l.tipo} ${l.valor / 100}`).join(" | ");
const rateio = async () => (await GET(HRT, "", S.geral, { de: "2027-02-01", ate: L.hojeBr() })).body.repasses;
const centros = async () => (await GET(HT, "", S.geral)).body.numeros[0].valor;
const relatorio = async (cong, mes) => (await GET(HR, "", S.geral, { mes, congregacao: String(cong) })).body.dinheiro;
const mural = async (cong, mes) => (await GET(HM, "", S.geral, { mes, congregacaoId: String(cong) })).body.mural;
const grafico = async (cong, mes) => (await GET(HG, "", S.geral)).body.linhas.find((l) => l.congregacaoId === cong && l.mes === `${mes}-01`);
const contador = async () => (await GET(HK, "resumo", S.geral, { ano: "2027" })).body;
const falta = async (id) => cent(await escalar(`SELECT d.Valor - ISNULL((SELECT SUM(Valor) FROM FinDespesasCobertas WHERE DespesaId = d.DespesaId), 0) FROM FinDespesas d WHERE d.DespesaId = ${id}`));

/** a conta que nunca muda, em qualquer ponto: o que cada repasse cobriu é o que está gravado nele; nenhuma despesa coberta além do valor dela nem abaixo
 *  de zero; o total = das congregações + da Geral; o que é da Geral = os centros, com o que ainda não foi rateado, menos o que ela adiantou */
async function confere(onde, { total, congregacoes, geral }) {
  const nums = await numeros();
  ok(nums[0] === c(total) && nums[1] === c(congregacoes) && nums[2] === c(geral) && nums[0] === nums[1] + nums[2],
    `${onde}: o total ${txt(total)} = das congregações ${txt(congregacoes)} + da Geral ${txt(geral)}`, nums.map((x) => x / 100));
  const furos = await q(`SELECT N'repasse' AS Onde, r.RepasseId AS Id FROM FinRepasses r WHERE r.Fixas <> ISNULL((SELECT SUM(k.Valor) FROM FinDespesasCobertas k WHERE k.RepasseId = r.RepasseId), 0)
    UNION ALL SELECT N'acerto', a.AcertoId FROM FinMesesAcertos a WHERE a.DespesasVolta <> -ISNULL((SELECT SUM(k.Valor) FROM FinDespesasCobertas k WHERE k.AcertoId = a.AcertoId), 0)
    UNION ALL SELECT N'despesa', d.DespesaId FROM FinDespesas d CROSS APPLY (SELECT ISNULL(SUM(k.Valor), 0) AS Coberto FROM FinDespesasCobertas k WHERE k.DespesaId = d.DespesaId) x
      WHERE x.Coberto < 0 OR x.Coberto > d.Valor OR (x.Coberto <> 0 AND NOT (d.Situacao = N'PAGA' AND d.Jeito = N'FIXA'))`);
  ok(furos.length === 0, `${onde}: o que cada repasse cobriu bate com as despesas, sem sobra nem falta`, furos);
}
const operario = (spec) => new Promise((resolve) => {
  const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify(spec)], { env: process.env });
  let saida = ""; p.stdout.on("data", (d) => { saida += d; }); p.stderr.on("data", (d) => { saida += d; });
  p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)).resultado : { sucesso: null, saida: saida.slice(-400) }); });
});
const corrida = (chamadas) => { const t0 = Date.now() + 6000; return Promise.all(chamadas.map(([modulo, nome, args]) => operario({ funcao: { modulo, nome, args }, t0 }))); };

(async () => {
  irPara("2027-02-02T15:00:00Z");
  console.log("== a migração 235 (sobre a 207 a 219), três vezes; a volta livre ==");
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219]) await aplicarMigracao(n);
  for (let i = 0; i < 3; i++) await aplicarMigracao(235);
  ok((await existe235()).every(Boolean), "a coluna Fixas, a tabela FinDespesasCobertas e a coluna DespesasVolta existem", await existe235());
  ok(Number(await escalar(`SELECT COUNT(*) FROM sys.indexes WHERE name IN ('UX_FinDespesasCobertas_Repasse', 'UX_FinDespesasCobertas_Acerto', 'IX_FinDespesasCobertas_Despesa')`)) === 3,
    "os 3 índices, uma vez cada (a 235 rodou 3 vezes)");
  await q(blocoDaVolta());
  ok(!(await existe235()).some(Boolean), "a volta, sem fixa coberta, desfaz as três", await existe235());

  console.log("== a 235 na primeira vez, com um mês fechado provisório: para sem mudar nada (o portão, I-1) ==");
  await q(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, VaiLevar, Ultimo, Situacao,
      MandadoPor, Entregue, AceitoPor, AceitoEm, ReciboAno, ReciboNumero, Codigo, Arrecadado, Despesas, Liquido, ParteGeral, FechamentoProvisorio)
    SELECT CongregacaoId, '2026-01-01', 1, '2026-01-01', '2026-01-31', 1000, 0, 0, 0, 0, 1000, 0, 1000, 1, N'ACEITO',
      ${TESOUREIRO_GERAL}, 1000, ${TESOUREIRO_GERAL}, '2026-02-01', 2026, 990001, N'E2E7-PR1A', 1000, 0, 1000, 600, 1
    FROM Congregacoes WHERE Nome = N'Vila Nova E2E'`);
  const DO_PROVISORIO = "WHERE ReciboAno = 2026 AND ReciboNumero = 990001";
  const tudo = async () => JSON.stringify(await um(`SELECT (SELECT CHECKSUM_AGG(CHECKSUM(*)) FROM FinRepasses) AS repasses, (SELECT COUNT(*) FROM FinRepasses WHERE FechamentoProvisorio = 1) AS provisorios,
    (SELECT COUNT(*) FROM sys.objects) AS objetos, (SELECT COUNT(*) FROM sys.columns) AS colunas`));
  const tentar235 = async () => { try { await aplicarMigracao(235); return ""; } catch (e) { return String(e.message); } };
  const semA235 = await tudo();
  const recado = await tentar235();
  ok(/A migração 235 parou sem mudar nada: há mês fechado como provisório/.test(recado), "a 235 parou, e a mensagem diz por quê", recado);
  ok(!(await existe235()).some(Boolean) && (await tudo()) === semA235 && JSON.parse(semA235).provisorios === 1, "nada nasceu e nenhum repasse mudou", { antes: semA235, depois: await tudo() });
  await q(`UPDATE FinRepasses SET FechamentoProvisorio = 0 ${DO_PROVISORIO}`);
  ok((await tentar235()) === "" && (await existe235()).every(Boolean), "sem mês provisório, a 235 passa", await existe235());
  await q(`UPDATE FinRepasses SET FechamentoProvisorio = 1 ${DO_PROVISORIO}`);
  const comA235 = await tudo();
  const deNovo = [await tentar235(), await tentar235()];
  ok(deNovo.join("") === "" && (await tudo()) === comA235 && JSON.parse(comA235).provisorios === 1, "já com a coluna, um provisório depois não trava: passa mais duas vezes e não muda nada", deNovo);
  await q(`DELETE FROM FinRepasses ${DO_PROVISORIO}`);
  await aplicarMigracao(236);   // a despesa no Conselho Fiscal (#218): o fechamento de hoje lê a coluna dela
  await aplicarMigracao(237);   // o saldo de abertura vale direto (#313)

  console.log("== as congregações, os blocos e o Conselho Fiscal (dados de mentira) ==");
  const idDe = async (nome) => Number(await escalar(`SELECT CongregacaoId FROM Congregacoes WHERE Nome = N'${nome}'`));
  CENTRAL = await idDe("Central E2E"); VILA = await idDe("Vila Nova E2E"); BETA = await idDe("Beta E2E");
  const orgao = Number(await escalar(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'`));
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${CF_ANA}, N'Ana Lúcia Ramos E2E', ${CENTRAL}, 'ATIVO'),
    (${CF_PAULO}, N'Paulo Mendes E2E', ${CENTRAL}, 'ATIVO'), (${CF_SERGIO}, N'Sérgio Lopes E2E', ${CENTRAL}, 'ATIVO')`);
  await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${CF_ANA}, 'FUNCAO', 'TITULAR_1', '2025-01-01'),
    (${orgao}, ${CF_PAULO}, 'FUNCAO', 'TITULAR_2', '2025-01-01'), (${orgao}, ${CF_SERGIO}, 'FUNCAO', 'TITULAR_3', '2025-01-01')`);
  let r = await POST(HB, "lote", S.geral, { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 });
  await POST(HB, "chegada", S.geral, { loteId: r.body.loteId, ateFolha: 75000, data: "2027-01-02" });
  for (const [cong, f] of [[VILA, 70051], [CENTRAL, 70101], [BETA, 70151]]) {
    await L.naLiderancaDe(TESOUREIRA_LOCAL, cong);
    r = await POST(HB, "entregar", S.geral, { primeiraFolha: f, congregacaoId: cong, pessoa: { membroId: TESOUREIRA_LOCAL }, data: "2027-01-03" });
    ok(r.status === 200, `o bloco da folha ${f} entregue`, r.body);
    folha[cong] = f;
  }
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA);
  const tipos = Object.fromEntries((await GET(HD, "tipos", S.geral)).body.tipos.map((t) => [t.nome, t.id]));

  console.log("== 02/02: Central fecha janeiro (R$ 1.000,00), sem fixa: a conta de sempre ==");
  await lancar(CENTRAL, "2027-01-10", 1000);
  r = await aceitar(await mandar(CENTRAL, 1000, true), 1000);
  ok(r.status === 200 && /fechou: a parte da Geral do mês é R\$ 600,00\./.test(r.body.mensagem) && !/Antes de dividir/.test(r.body.mensagem), "janeiro de Central fechou: a Geral R$ 600,00, sem despesa", r.body);
  await confere("sem fixa", { total: 1000, congregacoes: 400, geral: 600 });

  console.log("== 05/02: a Geral paga o aluguel de Vila Nova (900,00) e a obra de Beta (4.000,00): ela adiantou ==");
  irPara("2027-02-05T15:00:00Z");
  const ALUGUEL = await fixaAceita(VILA, tipos["Aluguel"], "salão de fevereiro", 900, "2027-02-05");
  const OBRA = await fixaAceita(BETA, tipos["Manutenção"], "obra do telhado", 4000, "2027-02-05");
  await confere("aceitas e ainda não pagas: nada muda", { total: 1000, congregacoes: 400, geral: 600 });
  r = await pagar(ALUGUEL, "2027-02-05");
  ok(r.status === 200 && r.body.mensagem.endsWith(" A fixa sai do próximo repasse da congregação, antes de dividir."), "a mensagem do pagamento diz de onde ela sai", r.body);
  ok((await pagar(OBRA, "2027-02-05")).status === 200, "a obra paga");
  await confere("pagas e ainda não cobertas", { total: -3900, congregacoes: 400, geral: -4300 });
  ok((await caixa(VILA)).naGeral === 0 && (await caixa(VILA)).linhas.length === 0, "o caixa de Vila Nova não muda no dia do pagamento");

  console.log("== 10/02: o 1º repasse de fevereiro (R$ 2.000,00 em cada uma) ==");
  irPara("2027-02-10T15:00:00Z");
  const JANEIRO = await fixaAceita(CENTRAL, tipos["Aluguel"], "salão de janeiro", 900, "2027-01-10");
  const FEVEREIRO = await fixaAceita(CENTRAL, tipos["Aluguel"], "salão de fevereiro", 900, "2027-02-10");
  ok((await um(`SELECT CONVERT(char(10), Mes, 126) AS Mes FROM FinDespesas WHERE DespesaId = ${JANEIRO}`)).Mes === "2027-02-01", "Conta 2: o aluguel de janeiro, com janeiro fechado, entra em fevereiro");
  await pagar(JANEIRO, "2027-02-10"); await pagar(FEVEREIRO, "2027-02-10");
  const fv1 = await lancar(VILA, "2027-02-08", 2000), fc1 = await lancar(CENTRAL, "2027-02-08", 2000); await lancar(BETA, "2027-02-08", 2000);
  const p1 = await GET(HP, "", S.vila);
  ok(JSON.stringify(p1.body.proximo.seUltimo) === JSON.stringify({ arrecadado: c(2000), despesas: c(900), liquido: c(1100), parteGeral: c(660), provisorio: false }),
    "Vila Nova, ao mandar: se fosse o último, 2.000,00 − 900,00 = 1.100,00; a Geral 660,00", p1.body.proximo.seUltimo);
  const v1 = await mandar(VILA, 2000, false), c1 = await mandar(CENTRAL, 2000, false), b1 = await mandar(BETA, 2000, false);
  for (const [cong, fixas, parte] of [[VILA, 900, 660], [CENTRAL, 1800, 120], [BETA, 2000, 0]]) {
    const e = (await painel(cong)).esperando;
    ok(e.fixas === c(fixas) && e.parteGeral === c(parte) && e.fechamento === null, `a Geral, ao receber: saem ${txt(fixas)} antes de dividir, e a parte dela é ${txt(parte)}`, e);
  }
  r = await aceitar(v1, 2000);
  ok(r.status === 200 && r.body.mensagem.endsWith("a parte da Geral deste repasse, R$ 660,00. Antes de dividir, saíram deste repasse R$ 900,00 de despesas congregacionais."), "a mensagem do aceite", r.body);
  ok((await aceitar(c1, 2000)).status === 200 && (await aceitar(b1, 2000)).status === 200, "Central e Beta aceitos");
  await confere("depois do 1º repasse", { total: 300, congregacoes: 920, geral: -620 });
  ok(linhas(await caixa(VILA)) === "10/02 especie 2000 | 10/02 fixa -900 | 10/02 parte -660", "Vila Nova: a espécie, a fixa e a parte da Geral, no dia do repasse", linhas(await caixa(VILA)));
  ok(linhas(await caixa(BETA)) === "10/02 especie 2000 | 10/02 fixa -2000" && (await caixa(BETA)).naGeral === 0, "Beta: a obra consumiu o repasse inteiro, sem parte da Geral", linhas(await caixa(BETA)));
  let rt = await rateio();
  ok(rt.map((x) => `${x.congregacao} ${x.parteGeral / 100}`).sort().join(" | ") === "Central E2E 120 | Central E2E 600 | Vila Nova E2E 660", "o rateio: o repasse consumido inteiro não aparece", rt);
  r = await POST(HRT, "ratear", S.geral, { repasses: rt.map((x) => x.id) });
  ok(r.status === 201 || r.status === 200, "rateado", r.body);
  ok((await centros()) === c(1380), "os 3 centros da Geral: 1.380,00 (e o que é da Geral desce os 2.000,00 da obra que ela ainda adianta)", await centros());

  console.log("== 01/03: o último repasse de fevereiro (R$ 1.000,00 em cada uma) ==");
  irPara("2027-03-01T15:00:00Z");
  const fv2 = await lancar(VILA, "2027-02-20", 1000); await lancar(CENTRAL, "2027-02-20", 1000); await lancar(BETA, "2027-02-20", 1000);
  const v2 = await mandar(VILA, 1000, true), c2 = await mandar(CENTRAL, 1000, true), b2 = await mandar(BETA, 1000, true);
  const FEV = [[VILA, v2, 900, 1260, 0], [CENTRAL, c2, 1800, 720, 0], [BETA, b2, 3000, 0, 1000]];
  for (const [cong, id, desp, pg, fx] of FEV) {
    const conta = { arrecadado: c(3000), despesas: c(desp), liquido: c(3000 - desp), parteGeral: c(pg), provisorio: false };
    const e = (await painel(cong)).esperando;
    ok(e.fixas === c(fx) && JSON.stringify(e.fechamento) === JSON.stringify(conta), `ao receber o último: 3.000,00 − ${txt(desp)} = ${txt(3000 - desp)}; a Geral ${txt(pg)}`, e);
    ok((await aceitar(id, 1000)).status === 200, "aceito");
    const rec = (await GET(HP, "recibo", S.geral, { id: String(id) })).body.repasse;
    ok(JSON.stringify(rec.fechamento) === JSON.stringify(conta) && rec.fixas === c(fx), "o recibo mostra a mesma conta", rec);
    const d = await relatorio(cong, "2027-02");
    ok(d.arrecadado === c(3000) && d.despesas === c(desp) && d.liquido === c(3000 - desp) && d.parteGeral === c(pg) && d.provisorio === false, "o relatório do mês mostra a mesma conta", d);
    const m = (await mural(cong, "2027-02")).contas.linhas.map((l) => l.valor / 100);
    ok(m.join() === [3000, desp, 3000 - desp, pg, 3000 - desp - pg].join(), `a folha do mural: ${m.join(", ")}`, m);
    const g = await grafico(cong, "2027-02");
    ok(g && g.arrecadado === c(3000) && g.despesas === c(desp), "os gráficos: o arrecadado e as despesas do mês", g);
  }
  await confere("fevereiro fechado nas três", { total: 3300, congregacoes: 1720, geral: 1580 });
  ok((await caixa(VILA)).naGeral === c(840) && (await caixa(CENTRAL)).naGeral === c(880) && (await caixa(BETA)).naGeral === 0, "no caixa: Vila Nova 840,00; Central 480,00 e os 400,00 de janeiro; Beta zero");
  rt = await rateio();
  ok(rt.map((x) => `${x.congregacao} ${x.parteGeral / 100}`).sort().join(" | ") === "Central E2E 600 | Vila Nova E2E 600", "o rateio do último: 600,00 de cada; Beta não aparece", rt);

  console.log("== 10/03: a obra de Beta acaba no 1º repasse de março (R$ 2.500,00) ==");
  irPara("2027-03-10T15:00:00Z");
  await lancar(BETA, "2027-03-05", 2500);
  r = await aceitar(await mandar(BETA, 2500, false), 2500);
  ok(r.status === 200 && (await falta(OBRA)) === 0, "a obra foi coberta por três repasses", r.body);
  ok(linhas(await caixa(BETA)).endsWith("10/03 fixa -1000 | 10/03 parte -900") && (await caixa(BETA)).naGeral === c(600), "Beta: 1.000,00 da obra, a Geral 900,00 e a congregação 600,00", linhas(await caixa(BETA)));
  await confere("tudo coberto", { total: 5800, congregacoes: 2320, geral: 3480 });
  rt = await rateio();
  await POST(HRT, "ratear", S.geral, { repasses: rt.map((x) => x.id) });
  ok((await centros()) === c(3480), "com tudo coberto e rateado, os 3 centros são o que é da Geral: 3.480,00", await centros());

  console.log("== 10/03: o Conselho Fiscal fecha janeiro e fevereiro ==");
  const pool = await getPool();
  const fecharMes = async (mes, hoje, eus = [CF_ANA, CF_PAULO]) => {
    let v;
    for (const eu of eus) v = await FDB.votarFechamento(pool, { mes, dados: { voto: "FECHAR" }, eu, hoje });
    return v;
  };
  for (const x of await q(`SELECT RepasseId FROM FinRepasses WHERE Mes <= '2027-02-01'`)) for (const eu of [CF_ANA, CF_PAULO]) await FDB.conferir(pool, { ref: `R${x.RepasseId}`, dados: { voto: "CONFERE" }, eu });
  for (const mes of ["2027-01", "2027-02"]) {
    const p = await FDB.prestacao(pool, { mes, dados: { prestacao: "10/03/2027" }, eu: CF_ANA, hoje: "2027-03-10" });
    const v = await fecharMes(mes, "2027-03-10");
    ok(v.sucesso && v.fechou, `${mes} fechado`, { p, v });
  }
  const despesasNoContador = async () => { const x = (await contador()).resultado.despesas.find((d) => d.rotulo === "Despesas das congregações"); return x ? x.valor / 100 : 0; };
  ok((await despesasNoContador()) === 5700, "o contador: 900,00 + 1.800,00 + 3.000,00 de despesas das congregações", (await contador()).resultado);

  console.log("== 20/03: fevereiro reaberto: uma folha de Vila Nova cai 100,00 e uma de Central, 1.500,00 ==");
  const reabrir = async (motivo, dia) => {
    let x = await POST(HF, "pedir-reabertura", S.ana, { mes: "2027-02", motivo });
    const id = Number(x.body.id);
    await POST(HF, "votar-reabertura", S.ana, { id, voto: "REABRIR" }); await POST(HF, "votar-reabertura", S.sergio, { id, voto: "REABRIR" });
    x = await POST(HF, "ministerio", S.paulo, { id, data: dia });
    ok(x.body.situacao === "REABERTA", "fevereiro reaberto", x.body);
  };
  const corrigir = async (n, valor) => {
    const x = await POST(HL, "corrigir", S.geral, { folha: n, motivo: "o valor digitado não confere com a folha", tipo: "DIZIMO", forma: "ESPECIE", valor: txt(valor), pessoa: { nome: "Fulano Teste" } });
    ok(x.status === 200, `a folha ${n} corrigida para ${txt(valor)}`, x.body);
  };
  irPara("2027-03-20T15:00:00Z");
  await reabrir("duas folhas com o valor errado", "20/03/2027");
  await corrigir(fv2, 900); await corrigir(fc1, 500);
  let v = await fecharMes("2027-02", "2027-03-20");
  ok(v.sucesso && v.fechou, "fevereiro fechado de novo", v);
  let d = await relatorio(VILA, "2027-02");
  ok(d.arrecadado === c(2900) && d.despesas === c(900) && d.liquido === c(2000) && d.parteGeral === c(1200) && d.refeitoEm === "2027-03-20", "Vila Nova: 2.900,00 − 900,00 = 2.000,00; a Geral 1.200,00", d);
  ok(linhas(await caixa(VILA)).endsWith("20/03 acerto 60") && (await caixa(VILA)).naGeral === c(900), "os 60,00 voltam a Vila Nova pelo acerto", linhas(await caixa(VILA)));
  d = await relatorio(CENTRAL, "2027-02");
  ok(d.arrecadado === c(1500) && d.despesas === c(1500) && d.liquido === 0 && d.parteGeral === 0, "Central: o mês ficou menor que as fixas (1.800,00): elas vão só até 1.500,00", d);
  ok((await falta(FEVEREIRO)) === c(300) && (await falta(JANEIRO)) === 0, "a sobra de 300,00 volta a esperar, na última coberta (o aluguel de fevereiro)");
  ok(linhas(await caixa(CENTRAL)).endsWith("20/03 fixa 300 | 20/03 acerto 720") && (await caixa(CENTRAL)).naGeral === c(1900), "Central: a parte da Geral e a sobra da fixa voltam ao caixa", linhas(await caixa(CENTRAL)));
  await confere("fevereiro refeito", { total: 5800, congregacoes: 3400, geral: 2400 });
  ok((await centros()) === c(2700), "os 3 centros: 3.480,00 menos os 780,00 do acerto", await centros());
  ok((await despesasNoContador()) === 5400, "o contador: as despesas de fevereiro caem 300,00", (await contador()).resultado);
  const g2 = await grafico(CENTRAL, "2027-02");
  ok(g2.arrecadado === c(1500) && g2.despesas === c(1500), "os gráficos com o mês refeito", g2);
  ok((await mural(CENTRAL, "2027-02")).contas.linhas.map((l) => l.valor / 100).join() === "1500,1500,0,0,0", "a folha do mural de Central refeita");

  console.log("== o próximo repasse de Central cobre a sobra ==");
  await lancar(CENTRAL, "2027-03-12", 1000);
  ok((await levar(CENTRAL)) === 0, "Central não leva espécie: os 1.500,00 da folha corrigida já estão na Geral");
  r = await aceitar(await mandar(CENTRAL, 0, false), 0);
  ok(r.status === 200 && (await falta(FEVEREIRO)) === 0 && linhas(await caixa(CENTRAL)).endsWith("20/03 fixa -300 | 20/03 parte -420 | 20/03 acerto 720"), "1.000,00 − 300,00 = 700,00: a Geral 420,00 e Central 280,00", linhas(await caixa(CENTRAL)));
  await confere("a sobra coberta em março", { total: 5800, congregacoes: 2680, geral: 3120 });

  console.log("== 25/03: a 2ª reabertura: a folha de Central cai mais 200,00 ==");
  irPara("2027-03-25T15:00:00Z");
  await reabrir("a mesma folha, de novo", "25/03/2027");
  await corrigir(fc1, 300);
  v = await fecharMes("2027-02", "2027-03-25");
  ok(v.sucesso && v.fechou, "fevereiro fechado pela 3ª vez", v);
  d = await relatorio(CENTRAL, "2027-02");
  ok(d.arrecadado === c(1300) && d.despesas === c(1300) && d.parteGeral === 0 && (await falta(FEVEREIRO)) === c(200) && (await falta(JANEIRO)) === 0, "as fixas vão até 1.300,00 e mais 200,00 voltam a esperar", d);
  await confere("a 2ª reabertura", { total: 5800, congregacoes: 2880, geral: 2920 });
  ok(await recusaNoBanco(`UPDATE FinRepasses SET Fixas = Dizimos + 1 WHERE RepasseId = ${v1}`), "o banco recusa a fixa maior que o repasse");
  ok(await recusaNoBanco(`INSERT INTO FinDespesasCobertas (DespesaId, RepasseId, Valor) VALUES (${ALUGUEL}, ${v1}, 1)`), "e a mesma fixa duas vezes no mesmo repasse");
  ok(await recusaNoBanco(`INSERT INTO FinDespesasCobertas (DespesaId, RepasseId, Valor) VALUES (${ALUGUEL}, ${v2}, -1)`), "e o valor negativo sem o acerto");

  console.log("== as corridas: a fixa nunca sai duas vezes ==");
  for (let i = 0; i < 2; i++) {
    await lancar(VILA, `2027-03-0${i + 6}`, 500);
    const leva = await levar(VILA), id = await mandar(VILA, leva, false), fixa = await fixaAceita(VILA, tipos["Aluguel"], `sala ${i + 1}`, 200, "2027-03-25");
    const [a, p] = await corrida([["finRepassesDb", "aceitar", [{ dados: { id, entregue: txt(leva) }, por: TESOUREIRO_GERAL }]],
      ["finDespesasDb", "pagar", [{ id: fixa, dados: { de: "CONTA_GERAL", dia: "2027-03-25" }, por: TESOUREIRO_GERAL }]]]);
    const fixas = cent(await escalar(`SELECT Fixas FROM FinRepasses WHERE RepasseId = ${id}`)), resta = await falta(fixa);
    ok(a.sucesso === true && p.sucesso === true && fixas % c(200) === 0 && resta % c(200) === 0 && fixas <= c(400), "o aceite × o pagamento: a fixa inteira neste repasse ou inteira no próximo", { a, p, fixas, resta });
  }
  await lancar(VILA, "2027-03-09", 500);
  const dobrado = await mandar(VILA, 500, false);
  const extra = await fixaAceita(VILA, tipos["Aluguel"], "sala 3", 100, "2027-03-25");
  await pagar(extra, "2027-03-25");
  const duas = await corrida([0, 1].map(() => ["finRepassesDb", "aceitar", [{ dados: { id: dobrado, entregue: "500,00" }, por: TESOUREIRO_GERAL }]]));
  ok(duas.filter((x) => x.sucesso === true).length === 1, "o mesmo aceite duas vezes: um só vale", duas);
  ok((await falta(extra)) === 0 && Number(await escalar(`SELECT COUNT(*) FROM FinDespesasCobertas WHERE DespesaId = ${extra}`)) === 1, "a fixa saiu uma vez só");
  // 1.500,00 lançados a mais em Vila Nova (1.400,00 entregues: 100,00 já estavam lá), 500,00 de fixas, todas cobertas: 1.000,00 para dividir
  await confere("depois das corridas", { total: 5800 + 1400 - 500, congregacoes: 2880 + 300, geral: 2920 + 600 });
  void fv1;

  console.log("== 29/03: só a fixa, só a paga e só a do mês saem do repasse ==");
  irPara("2027-03-29T15:00:00Z");
  const mesDa = async (id) => (await um(`SELECT CONVERT(char(7), Mes, 126) AS Mes FROM FinDespesas WHERE DespesaId = ${id}`)).Mes;
  const COMUM = await fixaAceita(VILA, tipos["Limpeza"], "produtos de março", 60, "2027-03-29", "COMUM");
  const SO_ACEITA = await fixaAceita(VILA, tipos["Aluguel"], "garagem de março", 70, "2027-03-29");
  const ABRIL = await fixaAceita(VILA, tipos["Aluguel"], "salão de abril", 80, "2027-04-10");
  ok((await pagar(COMUM, "2027-03-29")).status === 200 && (await pagar(ABRIL, "2027-03-29")).status === 200 && (await mesDa(ABRIL)) === "2027-04", "pagas em março: a comum e a fixa de abril, adiantada");
  await confere("a comum sai do caixa; a de abril, a Geral adiantou", { total: 6560, congregacoes: 3120, geral: 3440 });
  await lancar(VILA, "2027-03-28", 1000);
  const leva = await levar(VILA), limpo = await mandar(VILA, leva, false);
  const el = (await painel(VILA)).esperando;
  ok(el.fixas === 0 && el.parteGeral === c(600), "ao receber: nada sai antes de dividir (nem a comum paga, nem a fixa só aceita, nem a de abril)", el);
  r = await aceitar(limpo, leva);
  ok(r.status === 200 && !/Antes de dividir/.test(r.body.mensagem) && cent(await escalar(`SELECT Fixas FROM FinRepasses WHERE RepasseId = ${limpo}`)) === 0
    && Number(await escalar(`SELECT COUNT(*) FROM FinDespesasCobertas WHERE DespesaId IN (${COMUM}, ${SO_ACEITA}, ${ABRIL})`)) === 0, "aceito: nenhuma das três foi tirada do repasse", r.body);
  ok(linhas(await caixa(VILA)).endsWith("29/03 especie 1000 | 29/03 parte -600 | 29/03 despesa -60"), "o caixa de Vila Nova: a parte da Geral, 600,00, e a comum, 60,00", linhas(await caixa(VILA)));
  await confere("o repasse de 1.000,00 inteiro para dividir", { total: 7560, congregacoes: 3520, geral: 4040 });

  console.log("== o centavo: o rateio conta os repasses de antes já sem a fixa ==");
  const CENTAVO = await fixaAceita(BETA, tipos["Manutenção"], "um parafuso", 0.01, "2027-03-29");
  await pagar(CENTAVO, "2027-03-29");
  await lancar(BETA, "2027-03-20", 1000.01);
  await aceitar(await mandar(BETA, 1000.01, false), 1000.01);
  await lancar(BETA, "2027-03-21", 0.03);
  const tres = await mandar(BETA, 0.03, false);
  await aceitar(tres, 0.03);
  // sobrou dos de antes: 1.500,00 + 1.000,00 = 2.500,00; 60% de 2.500,03 − 60% de 2.500,00 = 0,02 (com os 1.000,01 cheios e os 2.500,00, daria 0,01)
  ok(linhas(await caixa(BETA)).endsWith("29/03 fixa -0.01 | 29/03 parte -600 | 29/03 parte -0.02"),
    "no caixa de Beta, a parte da Geral do repasse de R$ 0,03 é R$ 0,02", linhas(await caixa(BETA)));
  rt = await rateio();
  ok(rt.find((x) => x.id === tres) && rt.find((x) => x.id === tres).parteGeral === 2, "e no rateio, a mesma: R$ 0,02", rt.find((x) => x.id === tres));
  await confere("os centavos", { total: 8560.03, congregacoes: 3920.01, geral: 4640.02 });

  console.log("== 02/04: março fecha em Vila Nova; a fixa de março cadastrada até o dia 5 ==");
  irPara("2027-04-02T15:00:00Z");
  await lancar(VILA, "2027-03-30", 500);
  const leva2 = await levar(VILA), ultimo = await mandar(VILA, leva2, true);
  ok((await pagar(SO_ACEITA, "2027-04-02")).status === 200 && (await mesDa(SO_ACEITA)) === "2027-03", "paga com o último repasse de março ainda esperando a Geral: continua em março");
  const eu = (await painel(VILA)).esperando;
  ok(eu.fixas === c(70) && eu.fechamento.despesas === c(570) && eu.parteGeral === c(258), "agora paga, os 70,00 saem do último de março; os 80,00 de abril, não", eu);
  ok((await aceitar(ultimo, leva2)).status === 200, "o último de março aceito");
  d = await relatorio(VILA, "2027-03");
  ok(d.arrecadado === c(3000) && d.despesas === c(570) && d.liquido === c(2430) && d.parteGeral === c(1458), "março de Vila Nova: 3.000,00 − 570,00 = 2.430,00; a Geral 1.458,00", d);
  const CEDO = await fixaAceita(VILA, tipos["Aluguel"], "garagem, cadastrada no dia 2", 90, "2027-03-30");
  ok((await mesDa(CEDO)) === "2027-03", "cadastrada em 02/04 (até o dia 5): entra em março");
  r = await pagar(CEDO, "2027-04-02");
  ok(r.status === 200 && (await mesDa(CEDO)) === "2027-04" && / O relatório de março já fechou: ela entra no de abril\. A fixa sai do próximo repasse da congregação, antes de dividir\.$/.test(r.body.mensagem),
    "paga com março já fechado pela congregação: passa para abril, de onde ela sai, e a mensagem diz", r.body);
  const naTela = (await GET(HD, "", S.vila, { congregacaoId: String(VILA), mes: "2027-04-01" })).body.despesas;
  const mesNaTela = (id) => (naTela.find((x) => x.id === id) || {}).mes;
  ok(mesNaTela(CEDO) === "2027-04-01" && mesNaTela(SO_ACEITA) === "2027-03-01", "a tela das despesas a põe em abril, e a outra em março, como o relatório", naTela.map((x) => [x.id, x.mes]));
  await lancar(VILA, "2027-04-01", 1000);
  const leva3 = await levar(VILA), abr = await mandar(VILA, leva3, false);
  ok((await aceitar(abr, leva3)).status === 200 && cent(await escalar(`SELECT Fixas FROM FinRepasses WHERE RepasseId = ${abr}`)) === c(170) && (await falta(ABRIL)) === 0 && (await falta(CEDO)) === 0,
    "o 1º repasse de abril cobre as duas: 80,00 + 90,00");
  await confere("abril começou", { total: 9900.03, congregacoes: 4424.01, geral: 5476.02 });
  r = await POST(HRT, "ratear", S.geral, { repasses: (await rateio()).map((x) => x.id) });
  // o que é da Geral desce os 200,00 do aluguel de Central, que ainda esperam o próximo repasse dele (a 2ª reabertura)
  ok((await centros()) === c(5476.02 + 200), "tudo rateado: os 3 centros são o que é da Geral, no centavo", { rateio: r.body, centros: await centros() });

  console.log("== a volta da 235 com fixa coberta: para sem mexer em nada ==");
  const retrato = () => um(`SELECT (SELECT CHECKSUM_AGG(CHECKSUM(*)) FROM FinRepasses) AS r, (SELECT CHECKSUM_AGG(CHECKSUM(*)) FROM FinDespesasCobertas) AS k, (SELECT CHECKSUM_AGG(CHECKSUM(*)) FROM FinMesesAcertos) AS a`);
  const antes = JSON.stringify(await retrato());
  let parou = false;
  try { await q(blocoDaVolta()); } catch (e) { parou = /50235|A volta da 235 parou/.test(String(e.message)); }
  ok(parou && JSON.stringify(await retrato()) === antes, "a volta parou (THROW 50235) e não mexeu em nada");
  await aplicarMigracao(235);
  ok(JSON.stringify(await retrato()) === antes, "a 235 de novo, com tudo gravado, não muda nada");
  fim("e2e-217b financeiro: a despesa fixa sai antes de dividir");
})().catch((e) => { console.error("ERRO:", e); process.exit(1); });
