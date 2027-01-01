// e2e-218b-financeiro-despesa-conselho.js — FASE 10, Financeiro (módulo 2), a 2ª leva, issue #218: A DESPESA DA CONGREGAÇÃO NA FILA DO CONSELHO FISCAL
// (a migração 236; a regra em shared/finFechamentoMes.js; as consultas em shared/finFechamentoMesDb.js) contra o SQL Server de verdade. O desenho é a
// rodada 38 ("depois", o Conselho Fiscal). Base: cenario-200, numa instância própria (dados de mentira):
//   E2E_INSTANCIA=psc8 E2E_BANCO=ieadespa_d218 E2E_CS='Server=(localdb)\psc8;Database=ieadespa_d218;Integrated Security=true' BASE=cenario-200 \
//     bash rodar.sh roteiro e2e-218b-financeiro-despesa-conselho.js
// Cobre, pelas rotas, em fevereiro de 2027:
// - a migração 236: três vezes, a trava "uma nota é uma coisa só", a âncora única, a volta livre e a volta parada (THROW 50236) depois do 1º voto;
// - a despesa entra na fila só depois de paga (ou reposta), no mês em que foi paga, com o caixa antes e depois; só o Conselho Fiscal e a Geral veem;
// - a nota e o comprovante pela rota do fechamento, com o mesmo 404 para o que não existe, o que não foi pago e o lixo;
// - 2 dos 3 conferem e a despesa trava; duas conferências ao mesmo tempo; quem aceitou ou pagou não confere; o problema, a resposta da Geral e a volta;
// - sem a nota, ninguém confere (409) até a nota chegar; a que não chega não segura o mês, que fecha com a advertência.
const RELOGIO = require("./relogio");
const L = require("./lib");
const { q, um, escalar, ok, fim, GET, POST, GERAL, LIDER, API, path, LIXO } = L;
const fs = require("fs");
const { spawn } = require("child_process");

RELOGIO.fixar("2027-02-12T15:00:00Z");
// o Blob não existe no LocalDB: o armazém de mentira dos outros roteiros do Financeiro
const st = require(path.join(API, "shared/storage.js"));
let guardadas = 0;
st.salvarNotaDespesa = async () => `dsn-${Date.now()}-e2e${++guardadas}`;
st.salvarComprovanteDespesa = async () => `dsc-${Date.now()}-e2e${++guardadas}`;
st.excluirDocumento = async () => true;
st.urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas=teste`;
const HD = require(path.join(API, "FinDespesas/index.js"));
const HF = require(path.join(API, "FinFechamento/index.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003;
const CENTRAL = 1, VILA_NOVA = 2;
const CF_ANA = 7902181, CF_PAULO = 7902182, CF_SERGIO = 7902183;
let S = {};
const irPara = (iso) => {
  RELOGIO.fixar(iso);
  S = {
    geral: GERAL(TESOUREIRO_GERAL, ["financeiro"]),
    // o Sérgio é titular do Conselho Fiscal e também lança pela Geral: o que ele aceita ou paga, não confere
    sergioGeral: GERAL(CF_SERGIO, ["financeiro"]),
    vila: LIDER(TESOUREIRA_LOCAL, ["financeiro", "despesas"], ["Vila Nova E2E"]),
    area: LIDER(TESOUREIRA_LOCAL, ["financeiro", "despesas"], ["Central E2E", "Vila Nova E2E"], "AREA"),
    ana: LIDER(CF_ANA, ["conselho_fiscal"], ["Central E2E"]), paulo: LIDER(CF_PAULO, ["conselho_fiscal"], ["Central E2E"]),
    sergio: LIDER(CF_SERGIO, ["conselho_fiscal"], ["Central E2E"]),
    // a Ana também ajuda na tesouraria de Vila Nova: a nota que ela anexa, ela não confere (o portão do #239)
    anaVila: LIDER(CF_ANA, ["financeiro", "despesas"], ["Vila Nova E2E"])
  };
};
const igual = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);
const PNG = { tipo: "image/png", nome: "boleto-luz-janeiro.png", base64: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]).toString("base64") };
const PDF = { tipo: "application/pdf", nome: "nota-mercado.pdf", base64: Buffer.from("%PDF-1.4 nota de mentira").toString("base64") };

async function aplicarMigracao(numero) {
  const pasta = path.join(API, "..", "sql", "migrations");
  const nome = fs.readdirSync(pasta).find((n) => n.startsWith(`${numero}_`) && n.endsWith(".sql"));
  for (const lote of fs.readFileSync(path.join(pasta, nome), "utf8").split(/^\s*GO\s*$/gim).map((t) => t.trim()).filter(Boolean)) await q(lote);
}
function blocoDaVolta() {
  const texto = fs.readFileSync(path.join(API, "..", "sql", "migrations", "236_financeiro_despesa_conselho.sql"), "utf8");
  return texto.slice(texto.indexOf("/* VOLTA-236") + "/* VOLTA-236".length, texto.indexOf("VOLTA-236 */")).trim();
}
async function recusaNoBanco(texto) {
  try { await q(texto); return false; } catch (e) { return /CHECK|FOREIGN KEY|conflicted|duplicate key|UNIQUE/i.test(String(e.message)); }
}
const pecas = async () => (await q(`SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('dbo.FinNotas') AND name = 'DespesaId'
  UNION ALL SELECT name FROM sys.check_constraints WHERE parent_object_id = OBJECT_ID('dbo.FinNotas') AND name LIKE 'CK_FinNotas_Uma%'
  UNION ALL SELECT name FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.FinNotas') AND name = 'UX_FinNotas_Despesa' ORDER BY name`)).map((x) => x.name).join(",");
async function retrato() {
  const partes = [];
  for (const t of ["FinNotas", "FinNotasVotos", "FinNotasRespostas", "FinDespesas", "FinMesesFechamento", "AuditLog"]) partes.push(JSON.stringify(await um(`SELECT COUNT(*) n, CHECKSUM_AGG(CHECKSUM(*)) c FROM ${t}`)));
  return partes.join("|");
}
const painel = (token, query = {}) => GET(HF, "", token, { mes: "2027-02", ...query });
const conferir = (token, id, voto = "CONFERE", motivo) => POST(HF, "conferir", token, { nota: `D${id}`, voto, motivo });
const anexo = (token, id, qual) => GET(HF, "comprovante", token, { id, qual });
/** a despesa de Vila Nova, cadastrada pela tesoureira, aceita e paga (ou reposta) por quem é da Geral: a comum com a nota; sem ela, só a fixa se paga (#354) */
async function paga({ tipo, detalhe, valor, quemPaga = "GERAL", nota, quem = "geral", pagar = true }) {
  let r = await POST(HD, "cadastrar", S.vila, { tipoId: tipo, detalhe, valor, dia: "2027-02-08", quemPaga, nota });
  if (r.status !== 201) throw new Error(`cadastrar: ${JSON.stringify(r.body)}`);
  const id = r.body.id;
  r = await POST(HD, "aceitar", S[quem], { id, jeito: nota ? "COMUM" : "FIXA" });
  if (r.status !== 200) throw new Error(`aceitar: ${JSON.stringify(r.body)}`);
  if (!pagar) return id;
  r = await POST(HD, "pagar", S[quem], { id, de: "CONTA_GERAL", dia: "2027-02-12", comprovante: PDF });
  if (r.status !== 200) throw new Error(`pagar: ${JSON.stringify(r.body)}`);
  return id;
}
const operario = (spec) => new Promise((resolve) => {
  const p = spawn(process.execPath, ["-r", path.join(__dirname, "shim-mssql.js"), path.join(__dirname, "worker.js"), JSON.stringify(spec)], { env: process.env });
  let saida = ""; p.stdout.on("data", (d) => { saida += d; }); p.stderr.on("data", (d) => { saida += d; });
  p.on("exit", () => { const m = saida.split("\n").find((l) => l.startsWith("@@RESULTADO@@")); resolve(m ? JSON.parse(m.slice(13)).resultado : { sucesso: null, saida: saida.slice(-400) }); });
});
const corrida = (args) => { const t0 = Date.now() + 6000; return Promise.all(args.map((a) => operario({ funcao: { modulo: "finFechamentoMesDb", nome: "conferir", args: [a] }, t0 }))); };

(async () => {
  irPara("2027-02-12T15:00:00Z");
  console.log("== a migração 236 (sobre a 207 a 219 e a 235), três vezes; a volta livre ==");
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235]) await aplicarMigracao(n);
  for (let i = 0; i < 3; i++) await aplicarMigracao(236);
  ok((await pecas()) === "CK_FinNotas_UmaSo,DespesaId,UX_FinNotas_Despesa", "a coluna, a trava nova (a velha saiu) e o índice, uma vez cada", await pecas());
  await q(blocoDaVolta());
  ok((await pecas()) === "CK_FinNotas_Uma", "a volta, sem despesa conferida, deixa a trava de antes", await pecas());
  await aplicarMigracao(236);
  ok((await pecas()) === "CK_FinNotas_UmaSo,DespesaId,UX_FinNotas_Despesa", "a 236 voltou");
  await aplicarMigracao(237);   // o saldo de abertura vale direto (#313)

  console.log("== o Conselho Fiscal e o caixa de Vila Nova (dados de mentira) ==");
  const orgao = Number(await escalar(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'`));
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${CF_ANA}, N'Ana Lúcia Ramos E2E', ${CENTRAL}, 'ATIVO'),
    (${CF_PAULO}, N'Paulo Mendes E2E', ${CENTRAL}, 'ATIVO'), (${CF_SERGIO}, N'Sérgio Lopes E2E', ${CENTRAL}, 'ATIVO')`);
  await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${CF_ANA}, 'FUNCAO', 'TITULAR_1', '2025-01-01'),
    (${orgao}, ${CF_PAULO}, 'FUNCAO', 'TITULAR_2', '2025-01-01'), (${orgao}, ${CF_SERGIO}, 'FUNCAO', 'TITULAR_3', '2025-01-01')`);
  // um repasse de janeiro de R$ 1.000,00, aceito em fevereiro: ficam R$ 400,00 no caixa de Vila Nova
  await q(`INSERT INTO FinRepasses (CongregacaoId, Mes, Numero, De, Ate, Dizimos, OfertaCulto, OfertaVoluntaria, Pix, NPix, Especie, NFolhas, VaiLevar, Ultimo, MandadoPor, Situacao,
      Entregue, AceitoPor, AceitoEm, ReciboAno, ReciboNumero, Codigo)
    VALUES (${VILA_NOVA}, '2027-01-01', 1, '2027-01-01', '2027-01-10', 1000, 0, 0, 0, 0, 1000, 0, 0, 0, ${TESOUREIRA_LOCAL}, N'ACEITO', 1000, ${TESOUREIRO_GERAL}, '2027-02-02T12:00:00', 2027, 1501, N'C1501')`);
  const T = Object.fromEntries((await GET(HD, "tipos", S.geral)).body.tipos.map((t) => [t.nome, t.id]));

  console.log("== a despesa entra na fila quando é paga ==");
  const esperando = await paga({ tipo: T["Água"], detalhe: "conta de janeiro", valor: "64,20", nota: PNG, pagar: false });
  let r = await painel(S.ana, { nivel: "conselho" });
  ok(r.status === 200 && !r.body.notas.some((n) => n.tipo === "DESPESA"), "a aceita, ainda não paga, não está na fila", r.body.notas && r.body.notas.map((n) => n.id));
  ok((await conferir(S.ana, esperando)).status === 404, "e não se confere: 404");
  const LUZ = await paga({ tipo: T["Luz"], detalhe: "conta de janeiro", valor: "180,00", nota: PNG });
  const LIMPEZA = await paga({ tipo: T["Limpeza"], detalhe: "produtos de limpeza", valor: "50,00", quemPaga: "CONGREGACAO" });
  const GAS = await paga({ tipo: T["Gás"], detalhe: "botijão da cozinha", valor: "120,00", nota: PNG, quem: "sergioGeral" });
  const antesDeLer = await retrato();
  r = await painel(S.ana, { nivel: "conselho" });
  const nota = (id) => r.body.notas.find((n) => n.id === `D${id}`);
  ok(r.body.notas.filter((n) => n.tipo === "DESPESA").length === 3 && nota(LUZ).titulo === "Vila Nova E2E · Luz, conta de janeiro" && nota(LUZ).valor === 18000 && nota(LUZ).natureza === "despesa"
    && nota(LUZ).dia === "2027-02-12", "as 3 pagas em fevereiro, com o título, o valor e o dia do pagamento", r.body.notas);
  ok(JSON.stringify(nota(LUZ).despesa.caixa) === JSON.stringify({ antes: 40000, depois: 22000 }) && nota(LUZ).despesa.jeito === "COMUM" && nota(LUZ).despesa.nota === "boleto-luz-janeiro.png"
    && nota(LUZ).despesa.aceita.por && nota(LUZ).possoConferir === true && nota(LUZ).esperaNota === false, "a luz: o caixa tinha R$ 400,00 e ficou em R$ 220,00, a nota, quem aceitou, e a Ana confere", nota(LUZ));
  ok(nota(LIMPEZA).possoConferir === false && nota(LIMPEZA).esperaNota === true && nota(LIMPEZA).despesa.nota === null, "a limpeza, sem a nota: na fila, esperando a nota", nota(LIMPEZA));
  ok((await painel(S.sergio, { nivel: "conselho" })).body.notas.find((n) => n.id === `D${GAS}`).possoConferir === false, "o gás, que o Sérgio aceitou e pagou: não é a vez dele");
  ok((await painel(S.geral)).body.notas.filter((n) => n.tipo === "DESPESA").length === 3, "a Geral vê as 3");
  for (const quem of ["vila", "area"]) ok(!(await painel(S[quem])).body.notas.some((n) => n.tipo === "DESPESA"), `${quem === "vila" ? "a congregação" : "a área"} não vê as despesas na auditoria (acompanha em Saídas)`);

  console.log("== a nota e o comprovante, pela rota do fechamento ==");
  for (const quem of ["ana", "geral"]) for (const qual of ["nota", "comprovante"]) {
    r = await anexo(S[quem], `D${LUZ}`, qual);
    ok(r.status === 200 && new RegExp(`^https://blob\\.e2e/documentos/${qual === "nota" ? "dsn" : "dsc"}-`).test(r.body.url), `${quem} abre ${qual === "nota" ? "a nota" : "o comprovante"} da luz`, r.body);
  }
  const naoHa = await anexo(S.ana, "D999999", "nota");
  ok(naoHa.status === 404 && igual(naoHa, await anexo(S.ana, `D${esperando}`, "nota")) && igual(naoHa, await anexo(S.ana, `D${LIMPEZA}`, "nota")),
    "a que não existe, a que não foi paga e a sem a nota: o mesmo 404", naoHa);
  ok((await anexo(S.vila, `D${LUZ}`, "nota")).status === 403 && (await anexo(S.area, "D999999", "nota")).status === 403, "a congregação e a área: o mesmo 403, exista ou não");
  let ruim = null;
  for (const lixo of LIXO) for (const [id, qual] of [[`D${LUZ}`, lixo], [lixo, "nota"]]) { const x = await anexo(S.ana, id, qual); if (x.status !== 404) ruim = { id, qual, x }; }
  ok(!ruim, "o lixo no id e no qual: sempre 404", ruim);
  ok((await retrato()) === antesDeLer, "ler não grava nada");

  console.log("== conferir: 2 dos 3, sem quem aceitou ou pagou ==");
  for (const quem of ["geral", "vila", "area"]) ok((await conferir(S[quem], LUZ)).status === 403, `${quem} não confere (403)`);
  const antes = await retrato();
  r = await conferir(S.ana, LIMPEZA);
  ok(r.status === 409 && r.body.mensagem === "Falta a nota desta despesa: ela só é conferida quando a nota chegar.", "a limpeza sem a nota: 409, com o porquê", r.body);
  ok((await conferir(S.ana, LIMPEZA, "PROBLEMA", "falta a nota")).status === 409, "nem com um problema: 409");
  r = await conferir(S.sergio, GAS);
  ok(r.status === 422 && /Quem lançou a nota não confere/.test(r.body.mensagem), "o Sérgio não confere o gás que aceitou e pagou: 422", r.body);
  ok((await retrato()) === antes, "nada gravado");
  const [a, b] = await corrida([{ ref: `D${LUZ}`, dados: { voto: "CONFERE" }, eu: CF_ANA }, { ref: `D${LUZ}`, dados: { voto: "CONFERE" }, eu: CF_PAULO }]);
  ok(a.sucesso && b.sucesso && [a.estado, b.estado].sort().join() === "conferencia,travada", "Ana e Paulo ao mesmo tempo: uma âncora só, e a 2ª conferência trava", [a, b]);
  ok(Number(await escalar(`SELECT COUNT(*) FROM FinNotas WHERE DespesaId = ${LUZ}`)) === 1, "uma nota só no banco");
  ok(await recusaNoBanco(`INSERT INTO FinNotas (DespesaId) VALUES (${LUZ})`), "o banco recusa a 2ª nota da mesma despesa");
  ok(await recusaNoBanco(`INSERT INTO FinNotas (RepasseId, DespesaId) SELECT TOP 1 RepasseId, ${GAS} FROM FinRepasses`), "o banco recusa a nota que é repasse e despesa");
  ok(await recusaNoBanco(`INSERT INTO FinNotas (RepasseId, MovimentoId, DespesaId) VALUES (NULL, NULL, NULL)`), "o banco recusa a nota sem nada");
  ok(await recusaNoBanco(`INSERT INTO FinNotas (DespesaId) VALUES (99999999)`), "o banco recusa a despesa que não existe");
  ok((await conferir(S.sergio, LUZ)).status === 409, "a travada não se confere mais: 409");
  ok((await POST(HF, "pedir-correcao", S.geral, { nota: `D${LUZ}`, campo: "VALOR", valor: "190,00", justificativa: "x" })).status === 422, "a despesa travada não se corrige por pedido: 422");
  r = await GET(HF, "nota", S.ana, { id: `D${LUZ}` });
  ok(r.status === 200 && r.body.trilha.filter((t) => /conferiu/.test(t.texto)).length === 2, "a trilha com as 2 conferências", r.body.trilha);

  console.log("== o problema: a Geral responde, e a conferência recomeça ==");
  ok((await conferir(S.ana, GAS, "PROBLEMA")).status === 422, "o problema sem o motivo: 422");
  ok((await conferir(S.ana, GAS, "PROBLEMA", "O valor do boleto é outro.")).body.estado === "problema", "a Ana vê um problema no gás");
  ok((await POST(HF, "responder", S.vila, { nota: `D${GAS}`, texto: "x" })).status === 404, "a congregação não responde por aqui: 404");
  ok((await POST(HF, "responder", S.geral, { nota: `D${GAS}`, texto: "Conferi com o fornecedor: é este o valor." })).status === 201, "a Geral responde");
  await conferir(S.ana, GAS);
  ok((await conferir(S.paulo, GAS)).body.estado === "travada", "Ana e Paulo conferem de novo: travada");

  console.log("== a nota que chega ==");
  ok((await POST(HD, "anexar-nota", S.vila, { id: LIMPEZA, nota: PDF })).status === 200, "Vila Nova manda a nota da limpeza");
  ok((await conferir(S.ana, LIMPEZA)).status === 201 && (await conferir(S.sergio, LIMPEZA)).body.estado === "travada", "com a nota, a Ana e o Sérgio conferem: travada");

  console.log("== quem anexou a nota e quem autorizou também não conferem ==");
  const VASSOURA = await paga({ tipo: T["Limpeza"], detalhe: "vassouras", valor: "8,00", quemPaga: "CONGREGACAO" });
  ok((await POST(HD, "anexar-nota", S.anaVila, { id: VASSOURA, nota: PDF })).status === 200, "a Ana anexa a nota das vassouras, pela congregação");
  const possoConferir = async (quem, id) => (await painel(S[quem], { nivel: "conselho" })).body.notas.find((n) => n.id === `D${id}`).possoConferir;
  ok((await possoConferir("ana", VASSOURA)) === false && (await possoConferir("paulo", VASSOURA)) === true, "a tela não oferece à Ana conferir a nota que ela anexou; ao Paulo, sim");
  r = await conferir(S.ana, VASSOURA);
  ok(r.status === 422 && /Quem lançou a nota não confere/.test(r.body.mensagem), "a Ana não confere a nota que ela anexou: 422", r.body);
  await conferir(S.paulo, VASSOURA);
  ok((await conferir(S.sergio, VASSOURA)).body.estado === "travada", "o Paulo e o Sérgio conferem: travada");
  // o Sérgio ocupa por um momento o assento de Presidente (dados de mentira), só para autorizar a que passa do valor
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE CargoOuFuncao = 'PRESIDENTE' AND DataFim IS NULL AND OrgaoId = (SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'DIRETORIA_EXECUTIVA');
    INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) SELECT TOP 1 OrgaoId, ${CF_SERGIO}, 'FUNCAO', 'PRESIDENTE', '2025-01-01' FROM Orgaos WHERE Sigla = 'DIRETORIA_EXECUTIVA'`);
  r = await POST(HD, "cadastrar", S.vila, { tipoId: T["Aluguel"], detalhe: "salão", valor: "6.000,00", dia: "2027-02-08", quemPaga: "GERAL", nota: PDF });
  const SALAO = r.body.id;
  await POST(HD, "aceitar", S.geral, { id: SALAO, jeito: "FIXA" });
  ok((await POST(HD, "autorizar", S.sergioGeral, { id: SALAO })).status === 200, "o Sérgio, Presidente, autoriza os R$ 6.000,00", r.body);
  r = await POST(HD, "pagar", S.geral, { id: SALAO, de: "CONTA_GERAL", dia: "2027-02-12", comprovante: PDF });
  ok(r.status === 200, "a Tesouraria Geral paga", r.body);
  ok((await conferir(S.sergio, SALAO)).status === 422 && (await possoConferir("sergio", SALAO)) === false, "o Sérgio não confere a que ele autorizou: 422");
  await conferir(S.ana, SALAO);
  ok((await conferir(S.paulo, SALAO)).body.estado === "travada", "a Ana e o Paulo conferem: travada");

  console.log("== o fechamento de fevereiro com uma despesa sem a nota ==");
  const SABAO = await paga({ tipo: T["Limpeza"], detalhe: "sabão", valor: "12,00", quemPaga: "CONGREGACAO" });
  const fechar = async (mes, dia) => {
    irPara(`${dia}T15:00:00Z`);
    r = await POST(HF, "prestacao", S.ana, { mes, prestacao: dia.split("-").reverse().join("/") });
    if (r.status !== 201 && r.status !== 200) throw new Error(`prestação: ${JSON.stringify(r)}`);
    r = await POST(HF, "votar", S.ana, { mes, voto: "FECHAR" });
    ok(r.status === 201 || r.status === 200, `a Ana vota pelo fechamento de ${mes}`, r.body);
    return POST(HF, "votar", S.paulo, { mes, voto: "FECHAR" });
  };
  ok((await fechar("2027-01", "2027-03-10")).body.fechou === true, "janeiro fechado", r.body);
  r = await GET(HF, "", S.ana, { nivel: "conselho", mes: "2027-02" });
  ok(r.body.final.lista.pronto === true && r.body.final.lista.itens.some((x) => x.alerta && x.titulo === "1 despesa sem a nota" && x.detalhe === "o mês fecha assim mesmo, com advertência"),
    "fevereiro está pronto, com a advertência da despesa sem a nota", r.body.final.lista);
  ok((await fechar("2027-02", "2027-03-10")).body.fechou === true, "fevereiro fechou assim mesmo");
  await POST(HD, "anexar-nota", S.vila, { id: SABAO, nota: PDF });
  ok((await conferir(S.ana, SABAO)).status === 409, "a nota que chega depois do fechamento não reabre a conferência: 409");

  console.log("== a volta da 236 com despesa conferida: para sem mexer em nada ==");
  const fimDeTudo = await retrato();
  let parou = false;
  try { await q(blocoDaVolta()); } catch (e) { parou = /50236|A volta da 236 parou/.test(String(e.message)); }
  ok(parou && (await retrato()) === fimDeTudo && (await pecas()) === "CK_FinNotas_UmaSo,DespesaId,UX_FinNotas_Despesa", "a volta parou (THROW 50236) e não mexeu em nada");
  await aplicarMigracao(236);
  ok((await retrato()) === fimDeTudo, "a 236 de novo, com tudo gravado, não muda nada");
  await fim("e2e-218b (a despesa da congregação no Conselho Fiscal)");
})().catch((e) => { console.error(e); process.exit(1); });
