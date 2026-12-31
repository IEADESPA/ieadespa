// e2e-207b-financeiro-meses.js — FASE 10, Financeiro (módulo 2): OS MESES DO LANÇAMENTO E DO REPASSE, as correções do portão das partes 3 a 7
// (03/12/2026), contra o SQL Server de verdade. Base: cenario-200 (a 200 a 209 aplicadas duas vezes), no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-207b-financeiro-meses.js
// Cobre:
// - I1: a folha marcada "mês posterior" não fica presa. O mês seguinte começa nela (o nome e o valor obrigatórios, a regra de 20/11): a planilha
//   do mês não se salva sem ela, e o último repasse do mês não sai com ela sem o nome e o valor;
// - I2: a corrida "salvar" × "mandar o último" (processos separados, várias rodadas): a folha nunca entra num mês já fechado, fora do repasse;
// - I3: "todo mês tem de vir": o mês de dois meses atrás, ainda sem o relatório, recebe lançamento e repasse (o mais antigo primeiro); o mês sem
//   movimento depois do começo também vem (o relatório zerado); resolvido, a área deixa de ver o relatório atrasado.
// Os nomes são de mentira.
// O relógio é fixo (relogio.js, a issue #152): o roteiro anda em 15/03/2027, na produção (o mês de agora é março; o anterior, fevereiro; dois meses
// atrás, janeiro). Com o relógio de verdade, em janeiro de 2027 o anterior seria dezembro de 2026, que a virada recusa.
const RELOGIO = require("./relogio");
RELOGIO.fixar(RELOGIO.DEPOIS_DA_VIRADA);
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, hojeBr } = L;
const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));
const H = require(path.join(API, "FinRepasses/index.js"));
const HS = require(path.join(API, "FinSaldoCongregacoes/index.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CENTRAL = 1, VILA_NOVA = 2;
const ANA = 7900221, BRUNO = 7900222;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const central = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E"]);
const area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");

const hoje = hojeBr(), agora = R.mesDe(hoje), anterior = R.mesAnterior(agora), doisAntes = R.mesAnterior(anterior);
const diaAnt = (d) => `${anterior.slice(0, 8)}${d}`;
const diaDoisAntes = (d) => `${doisAntes.slice(0, 8)}${d}`;
const nome = (m) => R.nomeDoMes(m);

const salvar = (token, congregacaoId, dia, linhas) => POST(HL, "salvar", token, { congregacaoId, dia, linhas });
const linha = (folha, tipo, forma, valor, membroId) => ({ folha, referente: "ESTE_MES", tipo, forma, valor, ...(membroId ? { pessoa: { membroId } } : {}) });
const mandar = (token, corpo) => POST(H, "mandar", token, corpo);
const aceitar = (token, corpo) => POST(H, "aceitar", token, corpo);
const painel = (token, congregacaoId) => GET(H, "", token, congregacaoId ? { congregacaoId } : {});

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

(async () => {
  console.log(`== hoje (Belém): ${hoje}; agora: ${nome(agora)}; o anterior: ${nome(anterior)}; dois meses atrás: ${nome(doisAntes)} ==`);
  // o I3 do portão da #159: o código de hoje lê as tabelas da 207 à 218 (o saldo das congregações lê a FinMesesAcertos); o deploy roda todas as
  // migrações antes do código, então o roteiro também
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236, 237]) await L.aplicarMigracao(n);   // a 219: o caixa (único e das congregações) lê as despesas pagas (#137); a 235: a fixa sai antes de dividir (#217)

  // o F1 do portão de 10/12/2026: o roteiro roda na PRODUÇÃO, com o relógio em março de 2027 (a issue #152), onde o mês de agora e o anterior já
  // são depois da virada (a recusa do que é de 2026 está provada no e2e-204, 206, 207 e 212)
  console.log("== o cenário: o lote, as entregas e os dizimistas ==");
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 70.001 a 80.000", r.body);
  ok((await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: diaAnt("01") })).status === 200, "chegaram os blocos");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: diaAnt("02") })).status === 200, "o 1.401 entregue a Vila Nova");
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70101, congregacaoId: CENTRAL, pessoa: { nome: "Rute Santos" }, data: diaAnt("02") })).status === 200, "o 1.402 entregue à Central");
  const outras = (await q(`SELECT TOP 4 CongregacaoId FROM Congregacoes WHERE Ativa = 1 AND CongregacaoId NOT IN (${CENTRAL}, ${VILA_NOVA}) ORDER BY CongregacaoId`)).map((x) => Number(x.CongregacaoId));
  for (const [i, id] of outras.entries()) {
    ok((await POST(HB, "entregar", geral, { primeiraFolha: 70151 + 50 * i, congregacaoId: id, pessoa: { nome: "Hilda Paiva" }, data: diaAnt("02") })).status === 200, `um bloco entregue à congregação ${id}`);
  }
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${ANA}, N'Ana Teste Meses', ${VILA_NOVA}, 'ATIVO'), (${BRUNO}, N'Bruno Teste Meses', ${VILA_NOVA}, 'ATIVO')`);

  console.log(`== I1: a folha marcada "mês posterior" em ${nome(anterior)} não fica presa ==`);
  r = await salvar(local, VILA_NOVA, diaAnt("10"), [linha(70051, "DIZIMO", "ESPECIE", "30,00", ANA), { folha: 70052, referente: "MES_POSTERIOR" }]);
  ok(r.status === 200, `Vila Nova lança a 70.051 e marca a 70.052 "mês posterior" em ${diaAnt("10")}`, r.body);
  r = await mandar(local, { vaiLevar: "30,00", ultimo: true });
  ok(r.status === 200, `e manda o último de ${nome(anterior)}`, r.body);
  ok((await aceitar(geral, { id: r.body.id, entregue: "30,00" })).status === 200, `a Geral aceita: ${nome(anterior)} fechou`);
  r = await salvar(local, VILA_NOVA, hoje, [linha(70053, "OFERTA_CULTO", "ESPECIE", "10,00")]);
  ok(r.status === 422 && r.body.folha === 70052 && r.body.mensagem === `A 70.052, marcada “mês posterior” em ${nome(anterior)}, vem primeiro: o nome e o valor são obrigatórios.`,
    `${nome(agora)} começa na 70.052: sem ela, a planilha não se salva`, r.body);
  r = await mandar(local, { vaiLevar: "0,00", ultimo: true });
  ok(r.status === 422 && r.body.mensagem === `Antes do último repasse de ${nome(agora)}, preencha o nome e o valor da 70.052 (marcada “mês posterior” em ${nome(anterior)}).`,
    "o último repasse não sai com a marcada sem o nome e o valor", r.body);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinRelatoriosMes WHERE CongregacaoId = ${VILA_NOVA} AND Mes = '${agora}'`)) === 0, `o relatório de ${nome(agora)} não foi mandado`);
  r = await salvar(local, VILA_NOVA, hoje, [{ folha: 70052, referente: "MES_POSTERIOR", tipo: "DIZIMO", forma: "ESPECIE", valor: "50,00", pessoa: { membroId: BRUNO } },
    linha(70053, "OFERTA_CULTO", "ESPECIE", "10,00")]);
  ok(r.status === 200 && r.body.mensagem === "2 folhas salvas (70.052 a 70.053).", "a 70.052 preenchida e a 70.053, de uma vez", r.body);
  r = await mandar(local, { vaiLevar: "60,00", ultimo: true });
  ok(r.status === 200, `agora o último de ${nome(agora)} sai`, r.body);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinLancamentos WHERE Folha IN (70052, 70053) AND RepasseId = ${Number(r.body.id) || 0}`)) === 2, "as duas folhas foram no repasse");

  console.log(`== I2: "salvar" × "mandar o último" ao mesmo tempo (${outras.length} rodadas, processos separados) ==`);
  const rodadas = [];
  for (const [i, id] of outras.entries()) {
    const f = 70151 + 50 * i;
    ok((await salvar(geral, id, hoje, [linha(f, "OFERTA_CULTO", "ESPECIE", "10,00")])).status === 200, `a congregação ${id} tem uma folha em ${nome(agora)}`);
    const [s, m] = await disparar([
      { handler: "finLancamentos", acao: "salvar", token: TOK_GERAL, corpo: { congregacaoId: id, dia: hoje, linhas: [linha(f + 1, "OFERTA_CULTO", "ESPECIE", "20,00")] } },
      { handler: "finRepasses", acao: "mandar", token: TOK_GERAL, corpo: { congregacaoId: id, vaiLevar: "0,00", ultimo: true } }]);
    const furo = Number(await escalar(`SELECT COUNT(*) FROM FinLancamentos l WHERE l.CongregacaoId = ${id} AND l.MesSoma = '${agora}' AND l.Valor IS NOT NULL AND l.RepasseId IS NULL
      AND EXISTS (SELECT 1 FROM FinRelatoriosMes x WHERE x.CongregacaoId = ${id} AND x.Mes = '${agora}')`));
    rodadas.push({ id, salvar: s.status, mandar: m.status, msgSalvar: s.mensagem, furo });
  }
  ok(rodadas.every((x) => x.mandar === 200 && (x.salvar === 200 || x.salvar === 422) && x.furo === 0),
    "em toda rodada: o último sai, a folha vai nele ou é recusada; nenhuma folha fica no mês fechado fora do repasse", rodadas);

  console.log(`== I3: ${nome(doisAntes)} sem o relatório ("todo mês tem de vir") ==`);
  r = await salvar(central, CENTRAL, diaAnt("10"), [linha(70101, "OFERTA_CULTO", "ESPECIE", "60,00")]);
  ok(r.status === 200, `a Central lança R$ 60,00 em espécie em ${diaAnt("10")}`, r.body);
  // o tempo passa: a folha vira de dois meses atrás, sem o relatório (como a sonda G do revisor)
  await q(`UPDATE FinLancamentos SET Dia = DATEADD(MONTH, -1, Dia), MesSoma = DATEADD(MONTH, -1, MesSoma) WHERE CongregacaoId = ${CENTRAL}`);
  r = await painel(central);
  ok(r.status === 200 && r.body.mes === doisAntes && r.body.proximo && r.body.proximo.nFolhas === 1 && r.body.proximo.lancado === 6000 && r.body.comEla === 6000,
    `o repasse da Central é de ${nome(doisAntes)} (o mês mais antigo sem o relatório)`, { mes: r.body.mes, proximo: r.body.proximo });
  r = await GET(HS, "", area, {});
  let ce = r.body.lista && r.body.lista.find((x) => x.id === CENTRAL);
  ok(ce && ce.obs === "relatório atrasado em aberto", "a área vê o relatório atrasado da Central", ce);
  r = await salvar(central, CENTRAL, diaDoisAntes("20"), [linha(70102, "OFERTA_CULTO", "ESPECIE", "15,00")]);
  ok(r.status === 200, `${nome(doisAntes)}, ainda aberto, recebe o lançamento que faltava`, r.body);
  r = await GET(HL, "", central, { mes: doisAntes.slice(0, 7) });
  ok(r.status === 200 && r.body.lancavel === true && r.body.lancaDesde === doisAntes, `a planilha de ${nome(doisAntes)} se lança (desde ${nome(doisAntes)})`, { lancavel: r.body.lancavel, lancaDesde: r.body.lancaDesde });
  r = await mandar(central, { vaiLevar: "75,00", ultimo: true });
  ok(r.status === 200 && r.body.mensagem === `1º repasse de ${nome(doisAntes)} mandado: a Tesouraria Geral confere e dá o recibo.`, `o último de ${nome(doisAntes)} sai`, r.body);
  r = await aceitar(geral, { id: r.body.id, entregue: "75,00" });
  ok(r.status === 200 && r.body.mensagem.includes(`O relatório de ${nome(doisAntes)} fechou`), `a Geral aceita: ${nome(doisAntes)} fechou`, r.body);
  r = await painel(central);
  ok(r.body.mes === anterior && r.body.proximo && r.body.proximo.nFolhas === 0, `depois, ${nome(anterior)} (sem movimento, mas todo mês tem de vir)`, { mes: r.body.mes, proximo: r.body.proximo });
  r = await mandar(central, { vaiLevar: "0,00", ultimo: true });
  ok(r.status === 200 && r.body.mensagem === `1º repasse de ${nome(anterior)} mandado: a Tesouraria Geral confere e dá o recibo.`, `o relatório de ${nome(anterior)}, zerado`, r.body);
  ok((await aceitar(geral, { id: r.body.id, entregue: "0,00" })).status === 200, `a Geral aceita: ${nome(anterior)} fechou`);
  r = await painel(central);
  ok(r.body.mes === agora, `a Central chegou a ${nome(agora)}`, r.body.mes);
  r = await GET(HS, "", area, {});
  ce = r.body.lista.find((x) => x.id === CENTRAL);
  ok(ce && ce.obs === "" && ce.comEla === 0, "resolvido: a área não vê mais o relatório atrasado", ce);
  r = await salvar(central, CENTRAL, diaDoisAntes("21"), [linha(70103, "OFERTA_CULTO", "ESPECIE", "5,00")]);
  ok(r.status === 422, `${nome(doisAntes)} fechado não recebe mais lançamento`, r.body);

  fim("e2e-207b (os meses do lançamento e do repasse)");
})().catch((e) => { console.error("ERRO", e); process.exit(1); });
