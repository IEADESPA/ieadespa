// e2e-354-fica-com-a-congregacao.js — FASE 10, Financeiro (módulo 2), issue #354 (a regra dele de 31/12/2026), contra o SQL Server de verdade, pelas rotas.
// Base: cenario-200, com as migrações 207 a 219, a 235, a 236, a 237 e a 239 aplicadas aqui (o #354 não tem migração):
//   E2E_INSTANCIA=psc7 E2E_BANCO=ieadespa_x E2E_CS='Server=(localdb)\psc7;Database=ieadespa_x;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-354-fica-com-a-congregacao.js
// A regra: o que a congregação guarda em mãos fica fora das contas da igreja; o que sobra do que ela entregou fica avulso no caixa dela na Geral; e para
// gastar esse dinheiro é preciso a nota. Os números são os do desenho aprovado, em Vila Nova:
//   janeiro   lançou 10.000,00 em espécie, entregou 8.000,00 (ficaram 2.000,00): 8.000,00 − 60% de 10.000,00 = 2.000,00 no caixa dela na Geral
//   fevereiro lançou  9.000,00, entregou 6.300,00 (ficaram 2.700,00): + 6.300,00 − 5.400,00 = 2.900,00
//   março     lançou  1.200,00, ainda sem recibo: a entregar 1.200,00 (e não 5.900,00, o acumulado de antes)
//   o conserto, 650,00: 2.250,00; a luz, 480,00: 1.770,00
// Cobre também: o repasse do mês anterior aceito com folhas do mês novo já lançadas; o saldo anterior e o estorno dele, que não mexem no a entregar; trazer do
// que tinha ficado antes; a recusa que não mostra o acumulado; a área; e as corridas, cada lado num processo (dois aceites do mesmo repasse, dois pagamentos
// com a nota, a congregação anexando × a Geral pagando com a nota). Dados de mentira.
const RELOGIO = require("./relogio");
RELOGIO.fixar("2026-12-30T15:00:00Z");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, hojeBr } = L;
const { spawn } = require("child_process");

// o armazém de mentira (no LocalDB o Blob não existe)
const st = require(path.join(API, "shared/storage.js"));
const subidas = [], apagadas = [];
const guardar = (prefixo) => async () => { const nome = `${prefixo}-${Date.now()}-e2e${subidas.length}`; subidas.push(nome); return nome; };
Object.assign(st, { salvarComprovanteCentro: guardar("ccm"), salvarNotaDespesa: guardar("dsn"), salvarComprovanteDespesa: guardar("dsc"), excluirDocumento: async (n) => { apagadas.push(n); return true; },
  urlDocumentoComSas: (nome) => `https://blob.e2e/documentos/${nome}?sas=teste` });

const rota = (nome) => require(path.join(API, nome, "index.js"));
const HB = rota("FinBlocos"), HL = rota("FinLancamentos"), HR = rota("FinRepasses"), HS = rota("FinSaldoCongregacoes"), HD = rota("FinDespesas");
const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003, CENTRAL = 1, VILA_NOVA = 2;
const PNG = { tipo: "image/png", nome: "nota.png", base64: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]).toString("base64") };
const PDF = { tipo: "application/pdf", nome: "recibo-do-pedreiro.pdf", base64: Buffer.from("%PDF-1.4 nota de mentira").toString("base64") };

let geral, local, central, area;
function irPara(iso, rotulo) {
  RELOGIO.fixar(iso);
  geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
  local = LIDER(TESOUREIRA_LOCAL, ["financeiro", "despesas"], ["Vila Nova E2E"]);
  central = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E"]);
  area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
  console.log(`== ${rotulo} (hoje em Belém: ${hojeBr()}) ==`);
}
const c = (reais) => Math.round(reais * 100);
const semEspaco = (t) => String(t).replace(/\u00a0/g, " ");
const oferta = (folha, valor, forma = "ESPECIE") => ({ folha, referente: "ESTE_MES", tipo: "OFERTA_CULTO", forma, valor });
const lancar = async (dia, ...linhas) => { const r = await POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia, linhas }); if (r.status !== 200) throw new Error(`lançar: ${JSON.stringify(r.body)}`); };
const mandar = (vaiLevar, ultimo) => POST(HR, "mandar", local, { vaiLevar, ultimo });
const aceitar = (id, entregue) => POST(HR, "aceitar", geral, { id, entregue });
const extrato = async () => (await GET(HS, "", local, {})).body.congregacao;
const naArea = async (id = VILA_NOVA) => (await GET(HR, "area", area)).body.congregacoes.find((x) => x.id === id);
const retrato = async () => (await Promise.all(["FinDespesas", "FinRepasses", "FinLancamentos", "FinMovimentosCentro", "AuditLog"]
  .map(async (t) => JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`))))).join("|");
/** os dois números da congregação, iguais em toda tela: o extrato dela, a tela do repasse, a visão da Geral e a lista da área */
async function numeros(onde, naGeral, aEntregar) {
  const e = await extrato(), p = (await GET(HR, "", local)).body, g = (await GET(HS, "", geral, { congregacao: VILA_NOVA })).body.congregacao;
  const a = (await GET(HS, "", area, {})).body.lista.find((x) => x.id === VILA_NOVA), r = await naArea();
  const vistos = { naGeral: [e.naGeral, g.naGeral, a.naGeral], aEntregar: [e.comEla, g.comEla, a.comEla, p.comEla, r.comEla] };
  ok(vistos.naGeral.every((x) => x === c(naGeral)) && vistos.aEntregar.every((x) => x === c(aEntregar)),
    `${onde}: R$ ${naGeral.toFixed(2)} no caixa dela na Geral e R$ ${aEntregar.toFixed(2)} a entregar, em todas as telas`, vistos);
}
const despesa = (id) => um(`SELECT * FROM FinDespesas WHERE DespesaId = ${Number(id)}`);
const trilha = async (acao, id) => Number(await escalar(`SELECT COUNT(*) FROM AuditLog WHERE Tabela = 'FinDespesas' AND Acao = N'${acao}' AND RegistroId = ${Number(id)}`));
async function aceita(tipo, detalhe, valor, { jeito = "COMUM", quemPaga = "GERAL", dia, nota } = {}) {
  const tipoId = Number(await escalar(`SELECT TipoId FROM FinDespesaTipos WHERE Nome = N'${tipo}'`));
  const x = await POST(HD, "cadastrar", local, { tipoId, detalhe, valor, dia, quemPaga, ...(nota ? { nota } : {}) });
  if (x.status !== 201) throw new Error(`cadastrar: ${JSON.stringify(x.body)}`);
  const y = await POST(HD, "aceitar", geral, { id: x.body.id, jeito });
  if (y.status !== 200) throw new Error(`aceitar: ${JSON.stringify(y.body)}`);
  return x.body.id;
}
const pagar = (id, extra = {}) => POST(HD, "pagar", geral, { id, de: "CONTA_GERAL", ...extra });
const operario = (spec) => new Promise((resolve) => {
  const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify(spec)], { env: process.env });
  let saida = ""; p.stdout.on("data", (d) => { saida += d; }); p.stderr.on("data", (d) => { saida += d; });
  p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)) : { status: 0, saida: saida.slice(-400) }); });
});
const juntos = (specs) => { const t0 = Date.now() + 6000; return Promise.all(specs.map((s) => operario({ ...s, t0 }))); };
const TOK_GERAL = { tipo: "GERAL", membroId: TESOUREIRO_GERAL, permissoes: ["financeiro"] };
const TOK_LOCAL = { tipo: "LIDER", membroId: TESOUREIRA_LOCAL, permissoes: ["financeiro", "despesas"], escopo: ["Vila Nova E2E"] };

(async () => {
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235, 236, 237, 239]) await L.aplicarMigracao(n);
  // as corridas como no Azure SQL
  await q("ALTER DATABASE CURRENT SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE");

  irPara("2026-12-30T15:00:00Z", "30/12/2026: o bloco");
  let r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 70001, totalFolhas: 10000 });
  await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: "2026-12-28" });
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: "2026-12-30" });
  ok(r.status === 200, "o bloco de Vila Nova", r.body);
  await L.naLiderancaDe(TESOUREIRA_LOCAL, CENTRAL);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 70101, congregacaoId: CENTRAL, pessoa: { membroId: TESOUREIRA_LOCAL }, data: "2026-12-30" });
  ok(r.status === 200, "o bloco da Central", r.body);

  irPara("2027-01-31T15:00:00Z", "31/01: janeiro, R$ 10.000,00 em espécie");
  await lancar("2027-01-31", oferta(70051, "6.000,00"), oferta(70052, "4.000,00"));
  await numeros("janeiro lançado, sem recibo", 0, 10000);

  irPara("2027-02-07T15:00:00Z", "07/02: o repasse de janeiro, com fevereiro já começado");
  await lancar("2027-02-07", oferta(70053, "4.000,00"));
  await numeros("janeiro e o começo de fevereiro, sem recibo", 0, 14000);
  r = await mandar("8.000,00", true);
  ok(r.status === 200 && (await um(`SELECT Mes FROM FinRepasses WHERE RepasseId = ${r.body.id}`)).Mes.toISOString().slice(0, 7) === "2027-01", "manda o repasse de janeiro, com R$ 8.000,00", r.body);
  const JANEIRO = r.body.id;
  await numeros("mandado, mas a Geral ainda não recebeu: nada mudou", 0, 14000);
  console.log("== duas pessoas aceitam o mesmo repasse ao mesmo tempo ==");
  const dois = await juntos([0, 1].map(() => ({ handler: "finRepasses", acao: "aceitar", token: TOK_GERAL, corpo: { id: JANEIRO, entregue: "8.000,00" } })));
  ok(dois.map((x) => x.status).sort().join() === "200,409", "um aceite vale, o outro é recusado", dois);
  await numeros("janeiro com recibo: 8.000,00 − 6.000,00 da Geral; a entregar, só o de fevereiro", 2000, 4000);
  let e = await extrato();
  let linha = e.linhas.find((l) => l.tipo === "especie");
  ok(semEspaco(JSON.stringify(linha)).includes("recibo 2027-0001 · ficou na congregação R$ 2.000,00") && linha.valor === c(8000), "a linha da espécie diz quanto ficou, sem somar nas contas", linha);

  console.log("== a outra congregação da área ==");
  r = await POST(HL, "salvar", central, { congregacaoId: CENTRAL, dia: "2027-02-07", linhas: [oferta(70101, "300,00")] });
  ok(r.status === 200, "a Central lança R$ 300,00", r.body);
  r = await POST(HR, "mandar", central, { vaiLevar: "200,00", ultimo: false });
  r = await aceitar(r.body.id, "200,00");
  ok(r.status === 200, "e entrega R$ 200,00, sem fechar o mês", r.body);
  let a = await naArea(CENTRAL);
  ok(a.ficouNoMes === c(100) && a.comEla === 0, "a área: R$ 100,00 ficaram com a Central em fevereiro, e nada a entregar", a);

  irPara("2027-02-28T15:00:00Z", "28/02: o resto de fevereiro (9.000,00 no mês)");
  await lancar("2027-02-28", oferta(70054, "5.000,00"));
  await numeros("fevereiro inteiro sem recibo, sem os R$ 2.000,00 que ficaram em janeiro", 2000, 9000);

  irPara("2027-03-02T15:00:00Z", "02/03: o repasse de fevereiro");
  let antes = await retrato();
  r = await mandar("11.000,01", true);
  ok(r.status === 422 && /tem R\$ 9\.000,00 para levar/.test(r.body.mensagem) && !/11\.000,00|2\.000,00/.test(r.body.mensagem), "levar mais do que há: recusado, dizendo só o a entregar, nunca o acumulado", r.body);
  ok((await retrato()) === antes, "nada gravado");
  r = await mandar("6.300,00", true);
  const FEVEREIRO = r.body.id;
  antes = await retrato();
  r = await aceitar(FEVEREIRO, "11.000,01");
  ok(r.status === 422 && /tem R\$ 9\.000,00 em espécie para entregar/.test(r.body.mensagem) && (await retrato()) === antes, "aceitar mais do que há: recusado, e nada gravado", r.body);
  r = await aceitar(FEVEREIRO, "6.300,00");
  ok(r.status === 200, "a Geral recebe R$ 6.300,00", r.body);
  await numeros("fevereiro com recibo: + 6.300,00 − 5.400,00; nada a entregar", 2900, 0);
  a = await naArea();
  ok(a.ficouNoMes === c(2700) && (await naArea(CENTRAL)).ficouNoMes === c(100), "a área, em fevereiro: R$ 2.700,00 ficaram com Vila Nova (e não R$ 4.700,00, os dois meses)", a);

  irPara("2027-03-07T15:00:00Z", "07/03: março, R$ 1.200,00");
  await lancar("2027-03-07", oferta(70055, "1.200,00"));
  await numeros("a entregar só o de março, e não os R$ 5.900,00 acumulados", 2900, 1200);

  console.log("== o saldo anterior e o estorno dele não mexem no a entregar ==");
  const CENTRO = Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE Tipo = 'CONGREGACAO' AND CongregacaoId = ${VILA_NOVA}`));
  r = await POST(HS, "entrada", geral, { centro: CENTRO, dia: "2027-03-01", categoria: "SALDO_ANTERIOR", valor: "300,00", descricao: "o que já havia" });
  ok(r.status === 201, "a Geral lança R$ 300,00 de saldo anterior", r.body);
  await numeros("com o saldo anterior", 3200, 1200);
  const mov = Number(await escalar(`SELECT MAX(MovimentoId) FROM FinMovimentosCentro WHERE CentroCustoId = ${CENTRO}`));
  r = await POST(HS, "estornar", geral, { movimento: mov, motivo: "era de outra congregação" });
  ok(r.status === 201, "e estorna", r.body);
  await numeros("depois do estorno, como antes", 2900, 1200);

  console.log("== a nota antes de o dinheiro sair ==");
  const CONSERTO = await aceita("Manutenção", "conserto do telhado", "650,00", { dia: "2027-03-07" });
  antes = await retrato();
  let sobe = subidas.length;
  r = await pagar(CONSERTO, { comprovante: PNG });
  ok(r.status === 422 && r.body.mensagem === "Falta a nota: o dinheiro sai do caixa da igreja, e sem ela a Geral não paga. Anexe a nota aqui ou espere a congregação anexar.", "pagar o conserto sem a nota: recusado", r.body);
  ok((await retrato()) === antes && subidas.length === sobe, "nada gravado, e o comprovante nem sobe");
  ok((await POST(HD, "pagar", local, { id: CONSERTO, de: "CONTA_GERAL", nota: PNG })).status === 403, "a congregação não paga, nem com a nota (403)");
  ok((await pagar(CONSERTO, { nota: { ...PNG, tipo: "text/html" } })).status === 422 && (await retrato()) === antes, "a nota que não é foto nem PDF: recusada, nada gravado");
  r = await POST(HD, "anexar-nota", local, { id: CONSERTO, nota: PDF });
  ok(r.status === 200, "a congregação anexa a nota", r.body);
  sobe = subidas.length;
  r = await pagar(CONSERTO, { nota: PNG });
  ok(r.status === 409 && /acabou de anexar a nota/.test(r.body.mensagem) && subidas.length === sobe && (await despesa(CONSERTO)).NotaArquivo === PDF.nome, "a nota da Geral não troca a da congregação: 409", r.body);
  r = await pagar(CONSERTO);
  ok(r.status === 200 && r.body.caixa === c(2250), "com a nota da congregação, a Geral paga: 2.900,00 − 650,00 = 2.250,00", r.body);
  const LUZ = await aceita("Luz", "conta de fevereiro", "480,00", { dia: "2027-03-07" });
  r = await pagar(LUZ, { nota: PNG, comprovante: PDF });
  let d = await despesa(LUZ);
  ok(r.status === 200 && r.body.caixa === c(1770), "a luz, com a nota que a Geral recebeu: 2.250,00 − 480,00 = 1.770,00", r.body);
  ok(d.Situacao === "PAGA" && /^dsn-/.test(d.NotaNome) && d.NotaPor === TESOUREIRO_GERAL && /^dsc-/.test(d.ComprovanteNome) && await trilha("FIN_DESPESA_NOTA", LUZ) === 1 && await trilha("FIN_DESPESA_PAGAR", LUZ) === 1,
    "no banco: a nota com quem anexou, o comprovante e a trilha dos dois", d);
  await numeros("pagar não mexe no a entregar", 1770, 1200);

  const SABAO = await aceita("Limpeza", "sabão", "70,00", { dia: "2027-03-07", quemPaga: "CONGREGACAO" });
  r = await pagar(SABAO);
  ok(r.status === 422 && /a Geral não repõe\./.test(r.body.mensagem), "repor sem a nota: recusado", r.body);
  r = await pagar(SABAO, { nota: PNG });
  ok(r.status === 200 && r.body.caixa === c(1700), "com a nota: 1.770,00 − 70,00 = 1.700,00", r.body);
  const LOTE = await aceita("Aluguel", "o lote ao lado", "200,00", { dia: "2027-03-07", jeito: "FIXA" });
  r = await pagar(LOTE);
  ok(r.status === 200 && !(await despesa(LOTE)).NotaNome, "a fixa segue como era: paga, e a nota vem até o fechamento", r.body);
  await numeros("a fixa paga não mexe no caixa (sai do próximo repasse, antes de dividir)", 1700, 1200);

  console.log("== a congregação traz também do que tinha ficado ==");
  r = await mandar("1.500,00", false);
  ok(r.status === 200, "de R$ 1.200,00 lançados, leva R$ 1.500,00", r.body);
  r = await aceitar(r.body.id, "1.500,00");
  ok(r.status === 200, "a Geral recebe os R$ 1.500,00", r.body);
  // 1.200,00 − 200,00 da fixa = 1.000,00 para dividir, 600,00 da Geral
  await numeros("1.700,00 + 1.500,00 − 200,00 da fixa − 600,00 da Geral", 2400, 0);
  e = await extrato();
  ok(e.linhas.filter((l) => semEspaco(JSON.stringify(l)).includes("ficou na congregação")).length === 2, "só janeiro e fevereiro dizem \"ficou na congregação\"", e.linhas);
  await lancar("2027-03-07", oferta(70056, "100,00"));
  await numeros("a folha nova: a entregar só ela", 2400, 100);

  console.log("== a nota de duas pessoas ao mesmo tempo ==");
  const GAS = await aceita("Gás", "botijão", "120,00", { dia: "2027-03-07" });
  const pagos = await juntos([0, 1].map(() => ({ handler: "finDespesas", acao: "pagar", token: TOK_GERAL, corpo: { id: GAS, de: "CONTA_GERAL", nota: PNG } })));
  ok(pagos.map((x) => x.status).sort().join() === "200,409" && await trilha("FIN_DESPESA_NOTA", GAS) === 1 && await trilha("FIN_DESPESA_PAGAR", GAS) === 1, "dois pagamentos com a nota: um só, com uma nota", pagos);
  await numeros("o gás saiu uma vez: 2.400,00 − 120,00", 2280, 100);
  const AGUA = await aceita("Água", "conta de março", "80,00", { dia: "2027-03-07" });
  const [anexou, pagou] = await juntos([{ handler: "finDespesas", acao: "anexar-nota", token: TOK_LOCAL, corpo: { id: AGUA, nota: PDF } },
    { handler: "finDespesas", acao: "pagar", token: TOK_GERAL, corpo: { id: AGUA, de: "CONTA_GERAL", nota: PNG } }]);
  d = await despesa(AGUA);
  const daCongregacao = anexou.status === 200;
  ok([anexou.status, pagou.status].sort().join() === "200,409" && d.NotaPor === (daCongregacao ? TESOUREIRA_LOCAL : TESOUREIRO_GERAL) && d.Situacao === (daCongregacao ? "ACEITA" : "PAGA")
    && await trilha("FIN_DESPESA_NOTA", AGUA) === 1, `a congregação anexa e a Geral paga com outra nota: vale uma só (a ${daCongregacao ? "da congregação" : "da Geral"})`, [anexou, pagou, d.Situacao, d.NotaPor]);
  if (daCongregacao) ok((await pagar(AGUA)).status === 200, "a Geral confere a da congregação e paga");
  await numeros("no fim: 2.280,00 − 80,00", 2200, 100);

  // a conta inteira, direto do banco: o que entrou menos a parte da Geral, a fixa e as comuns
  const t = await um(`SELECT (SELECT SUM(Entregue) FROM FinRepasses WHERE CongregacaoId = ${VILA_NOVA} AND Situacao = 'ACEITO') AS Entregue,
    (SELECT SUM(Valor) FROM FinLancamentos WHERE CongregacaoId = ${VILA_NOVA} AND Forma = 'ESPECIE') AS Lancado,
    (SELECT SUM(Valor) FROM FinDespesas WHERE CongregacaoId = ${VILA_NOVA} AND Situacao = 'PAGA' AND Jeito = 'COMUM') AS Comuns`);
  ok(Number(t.Lancado) === 20300 && Number(t.Entregue) === 15800 && Number(t.Comuns) === 1400 && 15800 - 6000 - 5400 - 200 - 600 - 1400 === 2200,
    "15.800,00 entregues − 12.000,00 da Geral − 200,00 da fixa − 1.400,00 das comuns = 2.200,00", t);
  const outra = (await GET(HS, "", geral, { congregacao: CENTRAL })).body.congregacao;
  ok(outra.naGeral === c(20) && outra.comEla === 0, "a Central não mudou: 200,00 − 180,00 = 20,00", [outra.naGeral, outra.comEla]);
  fim("e2e-354 (o dinheiro que fica com a congregação)");
})().catch((erro) => { console.error("ERRO", erro); ok(false, "o roteiro parou no meio", erro.message); fim("e2e-354 (o dinheiro que fica com a congregação)"); });
