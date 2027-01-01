// e2e-367-folha-corrigida-depois-do-recibo.js — FASE 10, Financeiro (módulo 2), issue #367 (01/01/2027; o M1 do portão da #354), contra o SQL Server de
// verdade, pelas rotas. Base: cenario-200, com as migrações 207 a 219, a 235, a 236, a 237 e a 239 aplicadas aqui (a #367 não tem migração):
//   E2E_INSTANCIA=psc7 E2E_BANCO=ieadespa_x E2E_CS='Server=(localdb)\psc7;Database=ieadespa_x;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-367-folha-corrigida-depois-do-recibo.js
// O Conselho Fiscal fecha janeiro, reabre, a Tesouraria Geral corrige as folhas que já tinham recibo e o Conselho fecha de novo: tudo pela porta da frente,
// nenhum UPDATE na tabela. A cada correção, "ficou na congregação" (no extrato) e "a entregar" batem com as folhas novas, em todas as telas.
// Janeiro de Vila Nova: o 1º repasse, R$ 1.000,00 em espécie, tudo guardado com ela; o 2º, R$ 800,00 em espécie, tudo entregue, e um Pix de R$ 1.500,00.
//   caixa dela na Geral: 1.500,00 + 800,00 − 60% de 3.300,00 = 320,00.
// A Central trouxe a mais no 2º repasse (a folha de 100,00 digitada como 80,00, com os 100,00 trazidos): corrigida, não "ficou" nada nele. Dados de mentira.
const RELOGIO = require("./relogio");
RELOGIO.fixar("2026-12-30T15:00:00Z");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, hojeBr } = L;
const rota = (nome) => require(path.join(API, nome, "index.js"));
const HB = rota("FinBlocos"), HL = rota("FinLancamentos"), HR = rota("FinRepasses"), HS = rota("FinSaldoCongregacoes"), HF = rota("FinFechamento");
const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003, CENTRAL = 1, VILA_NOVA = 2;
const CONSELHO = [7900911, 7900912, 7900913];

let geral, local, central, area, ana, paulo, sergio;
function irPara(iso, rotulo) {
  RELOGIO.fixar(iso);
  geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
  local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
  central = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E"]);
  area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
  [ana, paulo, sergio] = CONSELHO.map((m) => LIDER(m, ["conselho_fiscal"], ["Central E2E"]));
  console.log(`== ${rotulo} (hoje em Belém: ${hojeBr()}) ==`);
}
const c = (reais) => Math.round(reais * 100);
const certo = (r, status = 200) => { if (r.status !== status) throw new Error(`esperava ${status}: ${JSON.stringify(r)}`); return r.body; };
const folhaNova = (folha, valor, forma = "ESPECIE") => ({ folha, referente: "ESTE_MES", tipo: "OFERTA_CULTO", forma, valor });
async function repasse(quem, congregacaoId, dia, linhas, { leva, ultimo }) {
  certo(await POST(HL, "salvar", quem, { congregacaoId, dia, linhas }));
  const { id } = certo(await POST(HR, "mandar", quem, { vaiLevar: leva, ultimo }));
  certo(await POST(HR, "aceitar", geral, { id, entregue: leva }));
}
const corrigir = async (folha, valor, forma = "ESPECIE", extra = {}) => certo(await POST(HL, "corrigir", geral,
  { folha, tipo: "OFERTA_CULTO", forma, valor, motivo: "o valor digitado não confere com a folha", ...extra }));
async function fecharJaneiro(conferir) {
  if (conferir) {
    for (const { RepasseId } of await q("SELECT RepasseId FROM FinRepasses WHERE Mes = '2027-01-01' AND Situacao = 'ACEITO'")) {
      for (const eu of [ana, paulo]) certo(await POST(HF, "conferir", eu, { nota: `R${RepasseId}`, voto: "CONFERE" }), 201);
    }
    certo(await POST(HF, "prestacao", ana, { mes: "2027-01", prestacao: hojeBr().split("-").reverse().join("/") }));
  }
  certo(await POST(HF, "votar", ana, { mes: "2027-01", voto: "FECHAR" }), 201);
  return certo(await POST(HF, "votar", paulo, { mes: "2027-01", voto: "FECHAR" }), 201);
}
async function reabrirJaneiro(motivo) {
  const { id } = certo(await POST(HF, "pedir-reabertura", ana, { mes: "2027-01", motivo }), 201);
  for (const eu of [ana, sergio]) certo(await POST(HF, "votar-reabertura", eu, { id, voto: "REABRIR" }), 201);
  return certo(await POST(HF, "ministerio", paulo, { id, data: hojeBr().split("-").reverse().join("/") }), 201);
}
const ficouDaLinha = (l) => { const m = /ficou na congregação R\$\s([\d.]+),(\d\d)/.exec(l.detalhe); return m ? Number(m[1].replace(/\./g, "")) * 100 + Number(m[2]) : 0; };
/** os números da congregação (Vila Nova, se não disser) em todas as telas, quanto ficou em cada recibo (o extrato) e a conta inteira direto do banco: o que as folhas dizem em espécie é
 *  o que foi entregue, mais o que ficou, mais o que falta entregar (menos o que ela trouxe a mais) */
async function numeros(onde, { caixa, aEntregar, ficou, aMais = 0 }, [id, quem] = [VILA_NOVA, local]) {
  const e = certo(await GET(HS, "", quem, {})).congregacao, g = certo(await GET(HS, "", geral, { congregacao: id })).congregacao;
  const daArea = certo(await GET(HS, "", area, {})).lista.find((x) => x.id === id), p = certo(await GET(HR, "", quem));
  const r = certo(await GET(HR, "area", area)).congregacoes.find((x) => x.id === id);
  const vistos = { caixa: [e.naGeral, g.naGeral, daArea.naGeral, p.naGeral], aEntregar: [e.comEla, g.comEla, daArea.comEla, p.comEla, r.comEla],
    ficou: [e, g].map((x) => x.linhas.filter((l) => l.tipo === "especie").map(ficouDaLinha)) };
  const esperado = ficou.map(c).join();
  ok(vistos.caixa.every((x) => x === c(caixa)) && vistos.aEntregar.every((x) => x === c(aEntregar)) && vistos.ficou.every((x) => x.join() === esperado),
    `${onde}: caixa ${caixa.toFixed(2)}, a entregar ${aEntregar.toFixed(2)}, ficou ${ficou.map((x) => x.toFixed(2)).join(" e ")}`, vistos);
  const banco = await um(`SELECT (SELECT SUM(Valor + ISNULL(Voluntaria, 0)) FROM FinLancamentos WHERE CongregacaoId = ${id} AND Forma = 'ESPECIE') AS Folhas,
    (SELECT SUM(Entregue) FROM FinRepasses WHERE CongregacaoId = ${id} AND Situacao = 'ACEITO') AS Entregue`);
  const somaFicou = vistos.ficou[0].reduce((t, x) => t + x, 0);
  ok(c(banco.Folhas) === c(banco.Entregue) + somaFicou + e.comEla - c(aMais), `   e a conta fecha com as folhas: ${Number(banco.Folhas).toFixed(2)} em espécie`, { banco, somaFicou, aEntregar: e.comEla });
}
const recibos = async () => JSON.stringify(await q("SELECT * FROM FinRepasses ORDER BY RepasseId"));

(async () => {
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236, 237, 239]) await L.aplicarMigracao(n);
  await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");   // como no Azure SQL

  irPara("2026-12-30T15:00:00Z", "30/12/2026: o Conselho Fiscal e os blocos");
  const orgao = Number(await escalar("SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'"));
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  for (const [i, m] of CONSELHO.entries()) {
    await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${m}, N'Conselheiro ${i + 1} E2E', ${CENTRAL}, 'ATIVO');
      INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${m}, 'FUNCAO', 'TITULAR_${i + 1}', '2025-01-01')`);
  }
  const { loteId } = certo(await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 70001, totalFolhas: 10000 }), 201);
  certo(await POST(HB, "chegada", geral, { loteId, ateFolha: 75000, data: "2026-12-28" }));
  for (const [primeiraFolha, congregacaoId] of [[70051, VILA_NOVA], [70101, CENTRAL]]) {
    await L.naLiderancaDe(TESOUREIRA_LOCAL, congregacaoId);
    certo(await POST(HB, "entregar", geral, { primeiraFolha, congregacaoId, pessoa: { membroId: TESOUREIRA_LOCAL }, data: "2026-12-30" }));
  }

  irPara("2027-01-10T15:00:00Z", "10/01: o 1º repasse de Vila Nova, tudo guardado com ela");
  await repasse(local, VILA_NOVA, "2027-01-10", [folhaNova(70051, "1.000,00")], { leva: "0,00", ultimo: false });
  irPara("2027-01-31T15:00:00Z", "31/01: o 2º, tudo entregue, e a Central");
  await repasse(local, VILA_NOVA, "2027-01-31", [folhaNova(70052, "800,00"), folhaNova(70053, "1.500,00", "PIX")], { leva: "800,00", ultimo: true });
  await repasse(central, CENTRAL, "2027-01-31", [folhaNova(70101, "300,00")], { leva: "200,00", ultimo: false });
  await repasse(central, CENTRAL, "2027-01-31", [folhaNova(70102, "80,00")], { leva: "100,00", ultimo: true });
  const antes = { caixa: 320, aEntregar: 0, ficou: [1000, 0] };
  await numeros("janeiro com os dois recibos", antes);
  // 200,00 + 100,00 − 60% de 380,00
  await numeros("a Central, que trouxe 20,00 a mais no 2º", { caixa: 72, aEntregar: 0, ficou: [100, 0], aMais: 20 }, [CENTRAL, central]);

  irPara("2027-02-17T15:00:00Z", "17/02: o Conselho confere e fecha janeiro");
  const fechou = await fecharJaneiro(true);
  ok(fechou.fechou === true, "janeiro fechado pela maioria", fechou);
  const r = await POST(HL, "corrigir", geral, { folha: 70051, tipo: "OFERTA_CULTO", forma: "ESPECIE", valor: "1.200,00", motivo: "x" });
  ok(r.status === 422 && /só se corrige com o mês reaberto/.test(r.body.mensagem), "com o mês fechado, a folha do recibo não se corrige", r.body);

  irPara("2027-03-12T15:00:00Z", "12/03: o Conselho reabre janeiro");
  const reabriu = await reabrirJaneiro("As folhas de Vila Nova foram digitadas com o valor errado.");
  ok(reabriu.situacao === "REABERTA", "janeiro reaberto pela maioria e pelo Ministério", reabriu);
  const dados = await recibos();
  await numeros("reaberto, sem nenhuma correção ainda", antes);

  console.log("== para mais ==");
  await corrigir(70051, "1.200,00");
  await numeros("a folha de 1.000,00 era de 1.200,00: os 200,00 a mais ficaram com ela", { caixa: 320, aEntregar: 0, ficou: [1200, 0] });
  await corrigir(70052, "850,00");
  await numeros("a de 800,00, toda entregue, era de 850,00", { caixa: 320, aEntregar: 0, ficou: [1200, 50] });
  await corrigir(70052, "800,00");
  await numeros("e volta a 800,00: tudo como estava", { caixa: 320, aEntregar: 0, ficou: [1200, 0] });

  console.log("== de Pix para espécie, e de volta ==");
  await corrigir(70053, "1.500,00", "ESPECIE");
  await numeros("o Pix de 1.500,00 era espécie: sai do caixa e ficou com ela", { caixa: -1180, aEntregar: 0, ficou: [1200, 1500] });
  await corrigir(70053, "1.500,00", "PIX");
  await numeros("era Pix mesmo", { caixa: 320, aEntregar: 0, ficou: [1200, 0] });

  console.log("== para menos ==");
  await corrigir(70052, "700,00");
  await numeros("a de 800,00, toda entregue, era de 700,00: falta acertar 100,00, mesmo com 1.200,00 guardados do outro repasse", { caixa: 320, aEntregar: -100, ficou: [1200, 0] });
  await corrigir(70051, "900,00");
  await numeros("a guardada era de 900,00: sai só do que ficou", { caixa: 320, aEntregar: -100, ficou: [900, 0] });
  await corrigir(70052, "700,00", "ESPECIE", { tipo: "DIZIMO", pessoa: { nome: "Fulano Teste" } });
  await numeros("trocar o tipo e o nome, sem mexer no dinheiro: nada muda", { caixa: 320, aEntregar: -100, ficou: [900, 0] });
  await corrigir(70052, "650,00", "ESPECIE", { tipo: "DIZIMO", voluntaria: "50,00", pessoa: { nome: "Fulano Teste" } });
  await numeros("650,00 do dízimo e 50,00 da voluntária são os mesmos 700,00", { caixa: 320, aEntregar: -100, ficou: [900, 0] });

  console.log("== para mais, no repasse em que ela trouxe a mais ==");
  await corrigir(70102, "90,00");
  await numeros("a Central: a folha de 80,00 era de 90,00, e ela trouxe 100,00: não ficou nada", { caixa: 72, aEntregar: 0, ficou: [100, 0], aMais: 10 }, [CENTRAL, central]);
  await corrigir(70102, "130,00");
  await numeros("a Central: era de 130,00, ficaram 30,00", { caixa: 72, aEntregar: 0, ficou: [100, 30] }, [CENTRAL, central]);
  await corrigir(70102, "100,00");
  await numeros("a Central: era de 100,00, o que ela trouxe", { caixa: 72, aEntregar: 0, ficou: [100, 0] }, [CENTRAL, central]);
  ok((await recibos()) === dados, "nenhum recibo dado mudou");

  console.log("== o novo fechamento: a parte da Geral se acerta, os dois números não mudam ==");
  ok((await fecharJaneiro(false)).fechou === true, "janeiro fechado de novo");
  // 900,00 + 700,00 + 1.500,00 = 3.100,00; 60% = 1.860,00; voltam 120,00
  const refeito = { caixa: 440, aEntregar: -100, ficou: [900, 0] };
  await numeros("o relatório refeito devolve 120,00 dos 60%", refeito);

  irPara("2027-03-14T15:00:00Z", "14/03: o repasse seguinte acerta a falta");
  certo(await POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia: "2027-03-14", linhas: [folhaNova(70054, "300,00")] }));
  await numeros("300,00 lançados, menos os 100,00 que a Geral já tem", { ...refeito, aEntregar: 200 });
  // fevereiro, sem movimento, fecha antes de março
  const fevereiro = certo(await POST(HR, "mandar", local, { vaiLevar: "0,00", ultimo: true }));
  certo(await POST(HR, "aceitar", geral, { id: fevereiro.id, entregue: "0,00" }));
  const marco = certo(await POST(HR, "mandar", local, { vaiLevar: "200,00", ultimo: false }));
  certo(await POST(HR, "aceitar", geral, { id: marco.id, entregue: "200,00" }));
  // + 200,00 − 60% de 300,00
  await numeros("entregou os 200,00: acertado, e nada \"ficou\" nesse recibo", { caixa: 460, aEntregar: 0, ficou: [900, 0, 0] });

  irPara("2027-03-20T15:00:00Z", "20/03: janeiro reaberto pela 2ª vez");
  await reabrirJaneiro("Faltou uma folha de Vila Nova.");
  await corrigir(70051, "900,00", "ESPECIE", { tipo: "DIZIMO", pessoa: { nome: "Beltrana Teste" } });
  await numeros("o que já foi acertado não volta", { caixa: 460, aEntregar: 0, ficou: [900, 0, 0] });
  await corrigir(70052, "640,00");
  await numeros("a folha de 700,00 era de 640,00: só os 60,00 novos faltam", { caixa: 460, aEntregar: -60, ficou: [900, 0, 0] });
  await corrigir(70052, "800,00");
  await numeros("era de 800,00 mesmo: a falta some, e os 100,00 acertados em março ficaram com ela", { caixa: 460, aEntregar: 0, ficou: [900, 100, 0] });
  ok((await fecharJaneiro(false)).fechou === true, "janeiro fechado pela 3ª vez");
  // 900,00 + 800,00 + 1.500,00 = 3.200,00; 60% = 1.920,00: saem 60,00
  await numeros("no fim", { caixa: 400, aEntregar: 0, ficou: [900, 100, 0] });

  await numeros("a Central no fim: 300,00 − 60% de 400,00, com os 100,00 do 1º repasse", { caixa: 60, aEntregar: 0, ficou: [100, 0] }, [CENTRAL, central]);
  fim("e2e-367 (a folha corrigida depois do recibo)");
})().catch((erro) => { console.error("ERRO", erro); ok(false, "o roteiro parou no meio", erro.message); fim("e2e-367 (a folha corrigida depois do recibo)"); });
