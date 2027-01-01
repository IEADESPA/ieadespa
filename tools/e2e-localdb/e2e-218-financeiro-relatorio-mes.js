// e2e-218-financeiro-relatorio-mes.js — FASE 10, Financeiro (módulo 2), parte 11b (issue #135): O RELATÓRIO DO MÊS FECHADO (a rota FinRelatorioMes,
// financeiro/relatorio-mes; a aba "Relatório do sistema") contra o SQL Server de verdade. Tela aprovada: rodada 37, "r37-relatorio".
// Base: cenario-200 (a 200 a 206), no LocalDB próprio do Financeiro:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-218-financeiro-relatorio-mes.js
// Cobre:
// - o relatório de Vila Nova em janeiro de 2027: os dízimos, a oferta de culto e a voluntária (com quantas folhas), o arrecadado nos repasses, as
//   despesas (provisório: zero), o líquido, a parte da Geral, as folhas e as marcadas "mês posterior", os repasses, como fechou, o Conselho Fiscal
//   (as notas travadas, o dia do fechamento, os votos, a prestação de contas);
// - a lista (a área, a Geral, o Conselho Fiscal): a congregação que não fechou vai com fevereiro, só depois que janeiro acaba (#328);
// - o Conselho Fiscal vê todas as congregações e o caminho para pedir a reabertura do último mês fechado;
// - a bateria de segurança: sem sessão 401; sem as permissões 403; a congregação só vê a dela (a de fora é o mesmo 404 da que não existe); o mês
//   malformado 422; o método errado 405; o lixo (nunca 200 nem 500); a leitura não grava.
// Dados de mentira.
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO, chamar } = L;
const fs = require("fs");

const H = require(path.join(API, "FinRelatorioMes/index.js"));
const HB = require(path.join(API, "FinBlocos/index.js"));
const FDB = require(path.join(API, "shared/finFechamentoMesDb.js"));
const R = require(path.join(API, "shared/finLancamentos.js"));
const { getPool } = require(path.join(API, "shared/db.js"));
const relogio = require("./relogio");

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CENTRAL = 1, VILA_NOVA = 2;
const CF_ANA = 7900911, CF_PAULO = 7900912, CF_SERGIO = 7900913;
const geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
const geralSemNada = GERAL(TESOUREIRO_GERAL, ["pessoas"]);
const local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
const daArea = () => LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");   // no dia do relógio (a sessão vence)
const area = daArea();
const ana = LIDER(CF_ANA, ["conselho_fiscal"], ["Central E2E"]);
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const ver = (token, query = {}) => GET(H, "", token, query);

async function aplicarMigracao(numero) {
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
const TABELAS = ["FinRepasses", "FinLancamentos", "FinNotas", "FinMesesFechamento", "AuditLog"];
async function retrato() {
  const partes = [];
  for (const t of TABELAS) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
const idDo = (numero) => escalar(`SELECT BlocoId FROM FinBlocos WHERE Numero = ${numero}`);
const saidaDo = (blocoId) => escalar(`SELECT RegistroId FROM FinLivroBlocos WHERE Tipo = 'SAIDA' AND BlocoId = ${blocoId}`);
async function lancar({ folha, bloco, saida, congregacao, dia, referente = "ESTE_MES", tipo, valor, voluntaria = null }) {
  const soma = referente === "ESTE_MES" ? `${dia.slice(0, 8)}01` : R.mesSeguinte(`${dia.slice(0, 8)}01`);
  await q(`INSERT INTO FinFolhas (BlocoId, Folha, Destino, RegistradoPor, SaidaId) VALUES (${bloco}, ${folha}, 'LANCADA', ${TESOUREIRA_LOCAL}, ${saida});
    INSERT INTO FinLancamentos (CongregacaoId, BlocoId, Folha, SaidaId, Dia, Referente, MesSoma, Tipo, Forma, Valor, Voluntaria, NomeDigitado, RegistradoPor)
    VALUES (${congregacao}, ${bloco}, ${folha}, ${saida}, '${dia}', '${referente}', '${soma}', N'${tipo}', N'ESPECIE', ${valor}, ${voluntaria === null ? "NULL" : voluntaria}, N'Fulano Teste', ${TESOUREIRA_LOCAL})`);
  return Number(await escalar(`SELECT LancamentoId FROM FinLancamentos WHERE Folha = ${folha}`));
}
let recibo = 570;
async function repasse(congregacaoId, numero, { dizimos, culto = 0, voluntaria = 0, primeira = null, ultima = null, ultimo = 0, nFolhas = 0 }) {
  const total = dizimos + culto + voluntaria, pg = Math.floor((Math.round(total * 100) * 60 + 50) / 100) / 100;
  recibo += 1;
  const fecha = ultimo ? ", Arrecadado, Despesas, Liquido, ParteGeral, FechamentoProvisorio" : "";
  const vals = ultimo ? `, ${total.toFixed(2)}, 0, ${total.toFixed(2)}, ${pg.toFixed(2)}, 1` : "";
  const de = String(numero * 10 - 9).padStart(2, "0"), ate = ultimo ? "31" : String(numero * 10).padStart(2, "0");
  return Number(await escalar(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, PrimeiraFolha, UltimaFolha,
      VaiLevar, Ultimo, MandadoPor, Situacao, Entregue, AceitoPor, AceitoEm, ReciboAno, ReciboNumero, Codigo${fecha})
    OUTPUT INSERTED.RepasseId VALUES (${congregacaoId}, '2027-01-01', ${numero}, '2027-01-${de}', '2027-01-${ate}', ${dizimos.toFixed(2)}, ${culto.toFixed(2)}, ${voluntaria.toFixed(2)},
      0, 0, ${total.toFixed(2)}, ${nFolhas}, ${primeira === null ? "NULL" : primeira}, ${ultima === null ? "NULL" : ultima}, 0, ${ultimo}, ${TESOUREIRA_LOCAL}, N'ACEITO', ${total.toFixed(2)},
      ${TESOUREIRO_GERAL}, '2027-02-01T13:00:00', 2027, ${recibo}, N'G${recibo}'${vals})`));
}

(async () => {
  // até a 218 (o I3 do portão da #159): o relatório de hoje lê o mês refeito na reabertura
  console.log("== as migrações 207 a 219 e a 235 ==");
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236, 237]) await aplicarMigracao(n);

  console.log("== o Conselho Fiscal e os blocos (dados de mentira) ==");
  const orgao = Number(await escalar(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'`));
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${CF_ANA}, N'Ana Lúcia Ramos E2E', ${CENTRAL}, 'ATIVO'),
    (${CF_PAULO}, N'Paulo Mendes E2E', ${CENTRAL}, 'ATIVO'), (${CF_SERGIO}, N'Sérgio Lopes E2E', ${CENTRAL}, 'ATIVO')`);
  await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${CF_ANA}, 'FUNCAO', 'TITULAR_1', '2025-01-01'),
    (${orgao}, ${CF_PAULO}, 'FUNCAO', 'TITULAR_2', '2025-01-01'), (${orgao}, ${CF_SERGIO}, 'FUNCAO', 'TITULAR_3', '2025-01-01')`);
  let r = await POST(HB, "lote", geral, { serie: 2026, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 70.001 a 80.000", r.body);
  const hoje = L.hojeBr(), anterior = R.mesAnterior(R.mesDe(hoje));
  ok((await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: `${anterior.slice(0, 8)}01` })).status === 200, "chegaram os blocos");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  ok((await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: `${anterior.slice(0, 8)}02` })).status === 200,
    "o 1.401 entregue a Vila Nova");
  const b = await idDo(1401), s = await saidaDo(b);
  const vn = { bloco: b, saida: s, congregacao: VILA_NOVA };

  console.log("== janeiro de 2027 em Vila Nova: 2 repasses (o 2º fecha), 4 folhas, 1 marcada mês posterior; Central não fechou ==");
  const r1 = await repasse(VILA_NOVA, 1, { dizimos: 300, culto: 50, primeira: 70051, ultima: 70052, nFolhas: 2 });
  const r2 = await repasse(VILA_NOVA, 2, { dizimos: 160, voluntaria: 20, primeira: 70053, ultima: 70054, nFolhas: 2, ultimo: 1 });
  await repasse(CENTRAL, 1, { dizimos: 999 });
  const l1 = await lancar({ ...vn, folha: 70051, dia: "2027-01-05", tipo: "DIZIMO", valor: 300 });
  const l2 = await lancar({ ...vn, folha: 70052, dia: "2027-01-09", tipo: "OFERTA_CULTO", valor: 50 });
  const l3 = await lancar({ ...vn, folha: 70053, dia: "2027-01-15", tipo: "DIZIMO", valor: 160, voluntaria: 20 });
  const l4 = await lancar({ ...vn, folha: 70054, dia: "2027-01-28", tipo: "DIZIMO", valor: 0.01 });
  await lancar({ ...vn, folha: 70055, dia: "2027-01-30", referente: "MES_POSTERIOR", tipo: "DIZIMO", valor: 300 });
  await q(`UPDATE FinLancamentos SET RepasseId = ${r1} WHERE LancamentoId IN (${l1}, ${l2}); UPDATE FinLancamentos SET RepasseId = ${r2} WHERE LancamentoId IN (${l3}, ${l4})`);

  console.log("== a porta e o escopo ==");
  ok((await ver(null)).status === 401, "sem sessão: 401");
  ok((await ver(geralSemNada)).status === 403, "sem o financeiro nem o conselho fiscal: 403");
  ok((await chamar(H, { metodo: "POST", token: geral })).status === 405, "o método errado: 405");
  ok((await ver(geral, { mes: "2027-13" })).status === 422 && (await ver(geral, { mes: "2019-01" })).status === 422, "o mês malformado ou fora: 422");
  const antes = await retrato();
  const vl = await ver(local, { mes: "2027-01" });
  ok(vl.status === 200 && vl.body.nivel === "local" && vl.body.congregacao.id === VILA_NOVA && vl.body.lista === false, "a congregação vê o relatório dela", vl.body && vl.body.congregacao);
  const d = vl.body.dinheiro;
  ok(d && d.dizimos === 46000 && d.ofertaCulto === 5000 && d.ofertaVoluntaria === 2000 && d.nDizimos === 3 && d.nCulto === 1 && d.nVoluntaria === 1 && d.nRepasses === 2,
    "o que entrou: os dízimos, a oferta de culto, a voluntária, com quantas folhas, nos 2 repasses", d);
  ok(d.arrecadado === 18000 && d.despesas === 0 && d.liquido === 18000 && d.parteGeral === 10800 && d.provisorio === true,
    "o arrecadado do relatório, as despesas (provisório: zero), o líquido e a parte da Geral (60%)", d);
  ok(vl.body.folhas && vl.body.folhas.primeira === 70051 && vl.body.folhas.ultima === 70054 && vl.body.folhas.posterior === 1, "as folhas: da 70.051 à 70.054, 1 marcada mês posterior", vl.body.folhas);
  ok(vl.body.repasses.length === 2 && vl.body.fechou && vl.body.fechou.numero === 2 && vl.body.fechou.dia === "2027-02-01", "os 2 repasses; o relatório fechou em 01/02, no 2º", vl.body.fechou);
  ok(vl.body.conselho.estado === "aberto" && vl.body.conselho.notas === 2 && vl.body.conselho.travadas === 0, "o Conselho Fiscal ainda não fechou janeiro (2 notas, nenhuma travada)", vl.body.conselho);
  const outra = await ver(local, { mes: "2027-01", congregacao: String(CENTRAL) });
  ok(outra.status === 404 && igual(outra, await ver(local, { mes: "2027-01", congregacao: "999999" })), "a congregação não vê a de outra (o mesmo 404 da que não existe)");
  // #328: com janeiro em curso, ninguém está atrasado; o roteiro escolhe o dia, para dar o mesmo em qualquer data
  const emCurso = await relogio.em("2027-01-20T15:00:00Z", () => ver(daArea(), { mes: "2027-01" }));
  ok(emCurso.status === 200 && emCurso.body.itens.every((x) => x.vaiCom === null) && !emCurso.body.numeros.vaiCom.length, "em 20/01, com janeiro em curso: ninguém vai com fevereiro", emCurso.body);
  const va = await relogio.em("2027-02-17T15:00:00Z", () => ver(daArea(), { mes: "2027-01" }));
  ok(va.status === 200 && va.body.nivel === "area" && va.body.itens.length === 2, "a área vê a lista das 2 congregações dela", va.body && va.body.itens);
  const ce = va.body.itens.find((x) => x.id === CENTRAL), vni = va.body.itens.find((x) => x.id === VILA_NOVA);
  ok(ce.fechouEm === null && ce.vaiCom === "2027-02" && vni.fechouEm === "2027-02-01" && vni.parteGeral === 10800, "Central vai com fevereiro; Vila Nova fechou em 01/02", va.body.itens);
  ok(va.body.numeros.fechados === 1 && va.body.numeros.total === 2 && va.body.numeros.vaiCom.length === 1, "os números: 1 de 2 fechados, 1 vai com fevereiro", va.body.numeros);
  ok((await ver(area, { mes: "2027-01", congregacao: String(VILA_NOVA) })).body.congregacao.id === VILA_NOVA, "a área abre o relatório de uma congregação dela");
  const vg = await ver(geral, { mes: "2027-01" });
  ok(vg.status === 200 && vg.body.nivel === "geral" && vg.body.itens.length >= 2, "a Geral vê a lista de todas");
  const vc = await ver(ana, { mes: "2027-01" });
  ok(vc.status === 200 && vc.body.nivel === "conselho" && vc.body.itens.some((x) => x.id === VILA_NOVA), "o Conselho Fiscal (escopo da Central) vê todas as congregações");
  ok((await retrato()) === antes, "a leitura não grava nada");
  for (const lixo of LIXO) {
    const x = await ver(geral, { mes: lixo, congregacao: lixo });
    if (![200, 404, 422].includes(x.status)) { ok(false, "o lixo nunca dá 500", { lixo, x }); break; }
  }
  ok(true, "o lixo: só 404/422 (ou a lista, sem filtro)");

  console.log("== o Conselho fecha janeiro (a consulta de verdade com o dia de 2027) ==");
  const pool = await getPool();
  for (const ref of [`R${r1}`, `R${r2}`]) for (const eu of [CF_ANA, CF_PAULO]) await FDB.conferir(pool, { ref, dados: { voto: "CONFERE" }, eu });
  await FDB.prestacao(pool, { mes: "2027-01", dados: { prestacao: "18/02/2027" }, eu: CF_ANA, hoje: "2027-02-17" });
  await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_ANA, hoje: "2027-02-17" });
  const f = await FDB.votarFechamento(pool, { mes: "2027-01", dados: { voto: "FECHAR" }, eu: CF_PAULO, hoje: "2027-02-17" });
  ok(f.sucesso && f.fechou, "janeiro fechado pelo Conselho Fiscal");
  const depois = await ver(local);
  ok(depois.status === 200 && depois.body.mes === "2027-01", "sem pedir o mês: o último fechado pelo Conselho Fiscal (janeiro)", depois.body && depois.body.mes);
  ok(depois.body.conselho.estado === "fechado" && depois.body.conselho.fechadoEm === L.hojeBr() && depois.body.conselho.votos.join() === "Ana Lúcia Ramos E2E,Paulo Mendes E2E"
    && depois.body.conselho.prestacaoEm === "2027-02-18" && depois.body.conselho.travadas === 2, "como fechou: o dia, os votos, a prestação de contas e as notas travadas", depois.body.conselho);
  const cc = await ver(ana, { congregacao: String(VILA_NOVA) });
  ok(cc.status === 200 && cc.body.nivel === "conselho" && cc.body.reabrir && cc.body.reabrir.podePedir === true, "o Conselho Fiscal abre Vila Nova com o caminho para pedir a reabertura", cc.body.reabrir);
  const cl = await ver(ana, { congregacao: String(CENTRAL) });
  ok(cl.body.vaiCom === "2027-02" && cl.body.fechou === null, "Central: não fechou janeiro, vai com fevereiro", cl.body.vaiCom);
  fim("e2e-218 financeiro: o relatório do mês fechado");
})().catch((e) => { console.error(e); process.exit(1); });
