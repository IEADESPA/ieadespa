// e2e-230-financeiro-janeiro.js — FASE 10, Financeiro (módulo 2): O PRIMEIRO MÊS DO SISTEMA (a issue #230). Os roteiros 204, 207, 208 e 209 andam em
// março de 2027, porque precisam de um mês anterior já aberto (issue #152): eles não provam janeiro, quando o mês anterior é dezembro de 2026, que já
// está no saldo de abertura. Este anda pela linha do tempo, na PRODUÇÃO (o banco sem "homolog" no nome):
//   30/12/2026, 31/12 às 22h30 (já 01/01 em UTC), 01/01/2027 às 00h10 e às 9h, 15/01, 31/01 às 22h30 (já 01/02 em UTC) e 03/02.
// Base: cenario-200, com as migrações 207 a 219 e a 235 aplicadas aqui:
//   E2E_INSTANCIA=psc7 E2E_BANCO=ieadespa_x E2E_CS='Server=(localdb)\psc7;Database=ieadespa_x;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-230-financeiro-janeiro.js
// Cobre: os blocos entregues em dezembro; nada de 2026 entra; a planilha, o Pix do membro, o lançar, o repasse, o recibo, o caixa, a virada em Pix, o
// saldo de abertura e os votos, o extrato, a área e "Minhas contribuições" em janeiro; a folha "mês posterior"; o fechamento de janeiro em fevereiro.
const RELOGIO = require("./relogio");
RELOGIO.fixar("2026-12-30T15:00:00Z");
const L = require("./lib");
const { q, escalar, ok, fim, GET, POST, GERAL, LIDER, PIN, API, path, hojeBr } = L;

// o armazém de mentira (no LocalDB o Blob não existe)
const st = require(path.join(API, "shared/storage.js"));
let subidas = 0;
st.salvarComprovanteAbertura = async () => `abr-${Date.now()}-e2e${subidas++}`;
st.salvarComprovanteCaixa = async () => `cxa-${Date.now()}-e2e${subidas++}`;
st.excluirDocumento = async () => true;
st.urlDocumentoComSas = (nome) => `https://blob.e2e/documentos/${nome}?sas=teste`;

const HB = require(path.join(API, "FinBlocos/index.js"));
const HL = require(path.join(API, "FinLancamentos/index.js"));
const HR = require(path.join(API, "FinRepasses/index.js"));
const HX = require(path.join(API, "FinCaixa/index.js"));
const HS = require(path.join(API, "FinSaldoCongregacoes/index.js"));
const HC = require(path.join(API, "FinCentrosCusto/index.js"));
const HD = require(path.join(API, "FinDizimoDigital/index.js"));
const HM = require(path.join(API, "MeuDizimoDigital/index.js"));
const HV = require(path.join(API, "MinhasContribuicoes/index.js"));

const TESOUREIRO_GERAL = 1002, TESOUREIRA_LOCAL = 1003, CENTRAL = 1, VILA_NOVA = 2;
const ANA = 7900201, BRUNO = 7900202, CF_ANA = 7900911, CF_PAULO = 7900912, CF_SERGIO = 7900913;
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const FOTO = { tipo: "image/png", base64: PNG };
const PDF = { tipo: "application/pdf", base64: Buffer.from("%PDF-1.4\n% planilha de mentira do fechamento de 2026\n%%EOF").toString("base64"), nome: "planilha-2026.pdf" };
const DE_2026 = "O que é de 2026 já está no saldo de abertura: lance a partir de 01/01/2027.";

// as sessões vencem em horas, e o relógio pula dias: uma sessão nova a cada data
let geral, local, area, conselheiro;
function irPara(iso, rotulo) {
  RELOGIO.fixar(iso);
  geral = GERAL(TESOUREIRO_GERAL, ["financeiro"]);
  local = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Vila Nova E2E"]);
  area = LIDER(TESOUREIRA_LOCAL, ["financeiro"], ["Central E2E", "Vila Nova E2E"], "AREA");
  conselheiro = (id) => LIDER(id, ["conselho_fiscal"], ["Central E2E"]);
  console.log(`== ${rotulo} (hoje em Belém: ${hojeBr()}) ==`);
}
const linha = (folha, tipo, forma, valor, membroId, extra = {}) => ({ folha, referente: "ESTE_MES", tipo, forma, valor, ...(membroId ? { pessoa: { membroId } } : {}), ...extra });
const salvar = (dia, linhas) => POST(HL, "salvar", local, { congregacaoId: VILA_NOVA, dia, linhas });
const mandar = (corpo) => POST(HR, "mandar", local, corpo);
const aceitar = (id, entregue) => POST(HR, "aceitar", geral, { id, entregue });
const comMatricula = async (handler, membroId, metodo, corpo) => {
  const ctx = { bindingData: { matricula: String(membroId) }, log: { error() { }, info() { }, warn() { }, verbose() { } } };
  await handler(ctx, { method: metodo, query: {}, body: corpo, headers: { "x-auth-token": PIN(membroId) } });
  return ctx.res || { status: 0, body: null };
};
const informar = (membroId, valor, pixEm) => comMatricula(HM, membroId, "POST", { valor, pixEm });
const contribuicoes = (membroId) => comMatricula(HV, membroId, "GET");
const centro = async (filtro) => Number(await escalar(`SELECT CentroCustoId FROM FinCentrosCusto WHERE ${filtro}`));
const financeiroVazio = async () => Number(await escalar("SELECT (SELECT COUNT(*) FROM FinLancamentos) + (SELECT COUNT(*) FROM FinRepasses) + (SELECT COUNT(*) FROM FinDizimosDigitais) + (SELECT COUNT(*) FROM FinRelatoriosMes)")) === 0;

(async () => {
  for (const n of [207, 208, 209, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 235]) await L.aplicarMigracao(n);   // a 219: o caixa (único e das congregações) lê as despesas pagas (#137)

  irPara("2026-12-30T15:00:00Z", "30/12/2026: os blocos chegam e são entregues antes da virada");
  let r = await POST(HB, "lote", geral, { serie: 2027, primeiraFolha: 70001, totalFolhas: 10000 });
  ok(r.status === 201, "o lote 70.001 a 80.000, série 2027", r.body);
  ok((await POST(HB, "chegada", geral, { loteId: r.body.loteId, ateFolha: 75000, data: "2026-12-28" })).status === 200, "chegaram os blocos em 28/12");
  await L.naLiderancaDe(TESOUREIRA_LOCAL, VILA_NOVA);
  r = await POST(HB, "entregar", geral, { primeiraFolha: 70051, congregacaoId: VILA_NOVA, pessoa: { membroId: TESOUREIRA_LOCAL }, data: "2026-12-30" });
  ok(r.status === 200, "o bloco 1.401 entregue a Vila Nova em 30/12", r.body);
  await q(`INSERT INTO MembroReferencia (MembroId, Nome, CongregacaoId, Status) VALUES (${ANA}, N'Ana Teste Janeiro', ${VILA_NOVA}, 'ATIVO'), (${BRUNO}, N'Bruno Teste Janeiro', ${VILA_NOVA}, 'ATIVO'),
    (${CF_ANA}, N'Lúcia Fiscal E2E', ${CENTRAL}, 'ATIVO'), (${CF_PAULO}, N'Paulo Fiscal E2E', ${CENTRAL}, 'ATIVO'), (${CF_SERGIO}, N'Sérgio Fiscal E2E', ${CENTRAL}, 'ATIVO')`);
  const orgao = Number(await escalar(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'CONSELHO_FISCAL'`));
  await q(`UPDATE Assentos SET DataFim = '2026-01-01' WHERE OrgaoId = ${orgao} AND DataFim IS NULL`);
  for (const [i, id] of [CF_ANA, CF_PAULO, CF_SERGIO].entries()) {
    await q(`INSERT INTO Assentos (OrgaoId, MembroId, TipoAssento, CargoOuFuncao, DataInicio) VALUES (${orgao}, ${id}, 'FUNCAO', 'TITULAR_${i + 1}', '2025-01-01')`);
  }

  irPara("2027-01-01T01:30:00Z", "31/12/2026, 22h30: em UTC já é 2027, na igreja ainda não");
  r = await GET(HL, "", local, {});
  ok(r.status === 200 && r.body.mes === "2026-12-01" && r.body.lancavel === false && r.body.lancaAPartirDe === "2027-01-01", "a planilha avisa que se começa em 01/01/2027", r.body);
  r = await salvar("2026-12-31", [linha(70051, "DIZIMO", "ESPECIE", "100,00", ANA)]);
  ok(r.status === 422 && r.body.mensagem === DE_2026, "lançar em 31/12: recusado", r.body);
  r = await salvar("2027-01-01", [linha(70051, "DIZIMO", "ESPECIE", "100,00", ANA)]);
  ok(r.status === 422 && r.body.mensagem === "Depois de hoje: confira a data.", "lançar em 01/01 (o dia em UTC): recusado, ainda é amanhã", r.body);
  ok((await mandar({ vaiLevar: "0,00", ultimo: true })).status === 422 && (await informar(ANA, "50,00", "2026-12-31T22:00")).status === 422, "o repasse e o Pix do membro: recusados");
  ok(await financeiroVazio(), "nada gravado");

  irPara("2027-01-01T03:10:00Z", "01/01/2027, 00h10: o culto da virada");
  r = await GET(HL, "", local, {});
  ok(r.status === 200 && r.body.mes === "2027-01-01" && r.body.lancavel === true && r.body.lancaDesde === "2027-01-01" && r.body.lancaAPartirDe === null, "a planilha de janeiro abre e se lança", r.body);
  r = await GET(HL, "", local, { mes: "2026-12" });
  ok(r.status === 200 && r.body.lancavel === false, "a de dezembro só se consulta", { mes: r.body.mes, lancavel: r.body.lancavel });
  r = await salvar("2026-12-31", [linha(70051, "DIZIMO", "ESPECIE", "100,00", ANA)]);
  ok(r.status === 422 && r.body.mensagem === DE_2026, "o de ontem (31/12): recusado", r.body);
  r = await salvar("2027-01-01", [linha(70051, "DIZIMO", "ESPECIE", "100,00", ANA, { voluntaria: "20,00" }), linha(70052, "OFERTA_CULTO", "PIX", "50,00")]);
  ok(r.status === 200, "a 70.051 e a 70.052 lançadas em 01/01, no bloco entregue em dezembro", r.body);
  r = await informar(BRUNO, "80,00", "2027-01-01T00:05");
  const pix = r.body && r.body.id;
  ok([200, 201].includes(r.status) && pix > 0, "o membro informa o Pix da meia-noite", r.body);
  ok((await informar(BRUNO, "80,00", "2026-12-31T23:50")).status === 422, "o Pix de 31/12: recusado");

  irPara("2027-01-01T12:00:00Z", "01/01/2027, 9h: o primeiro repasse do sistema");
  r = await mandar({ vaiLevar: "0,00", ultimo: false });
  ok(r.status === 422 && r.body.paraLigar === 1, "com um Pix para ligar, não se manda", r.body);
  r = await POST(HD, "ligar", local, { id: pix, folha: 70053 });
  ok(r.status === 200, "o Pix ligado à 70.053", r.body);
  r = await salvar("2027-01-01", [{ folha: 70053, referente: "ESTE_MES" }]);
  ok(r.status === 200, "a 70.053 lançada, com o nome e o valor do Pix", r.body);
  r = await GET(HR, "", local, {});
  const p = r.body.proximo || {};
  ok(r.status === 200 && r.body.mes === "2027-01-01" && p.numero === 1 && p.de === "2027-01-01" && p.ate === "2027-01-01" && p.lancado === 25000 && p.pix === 13000 && p.especie === 12000 && r.body.comEla === 12000,
    "o 1º repasse é de janeiro, só de 01/01: R$ 250,00 (dezembro não fica atrasado nem trava)", r.body);
  r = await mandar({ vaiLevar: "120,00", ultimo: false });
  ok(r.status === 200 && r.body.mensagem === "1º repasse de janeiro mandado: a Tesouraria Geral confere e dá o recibo.", "mandado", r.body);
  r = await aceitar(r.body.id, "120,00");
  ok(r.status === 200 && r.body.recibo === "2027-0001", "aceito: o recibo 2027-0001", r.body);
  r = await GET(HX, "", geral, {});
  ok(r.status === 200 && r.body.hoje === "2027-01-01" && r.body.livro.length === 1 && r.body.livro[0].hora === "09h00" && r.body.contas.especie === 12000 && r.body.contas.pixHoje === 13000,
    "o caixa de 01/01: a espécie R$ 120,00 e o Pix R$ 130,00", r.body);
  r = await POST(HX, "virar", geral, { como: "BANCO", valor: 12000, comprovante: FOTO });
  ok(r.status === 201 && (await GET(HX, "", geral, {})).body.contas.especie === 0, "a espécie virou Pix: o caixa em zero", r.body);

  irPara("2027-01-15T15:00:00Z", "15/01/2027: o saldo de abertura e o 2º repasse");
  const TESOURO = await centro("Codigo = N'GERAL_TESOURO'"), CC_VILA = await centro(`Tipo = 'CONGREGACAO' AND CongregacaoId = ${VILA_NOVA}`);
  for (const [nome, cc, valor] of [["o Tesouro Geral", TESOURO, "48.320,00"], ["Vila Nova", CC_VILA, "2.450,00"]]) {
    r = await POST(HC, "lancar", geral, { centro: cc, valor, sinal: "POSITIVO", comprovante: PDF });
    const id = r.body.id;
    ok(r.status === 201 && (await POST(HC, "votar", conselheiro(CF_ANA), { id, voto: "CONFIRMA" })).status === 200, `${nome}: o saldo de abertura lançado e o 1º voto`, r.body);
    r = await POST(HC, "votar", conselheiro(CF_PAULO), { id, voto: "CONFIRMA" });
    ok(r.status === 200 && r.body.situacao === "VALE" && (await escalar(`SELECT CONVERT(char(10), DataMovimento, 23) FROM FinMovimentosCentro WHERE CentroCustoId = ${cc} AND Tipo = 'ABERTURA'`)) === "2027-01-01",
      `${nome}: 2 de 3, vale, com o movimento em 01/01/2027`, r.body);
  }
  r = await salvar("2027-01-10", [linha(70054, "DIZIMO", "ESPECIE", "40,00", ANA)]);
  ok(r.status === 200, "lançar no dia 10/01", r.body);
  r = await GET(HS, "", local, {});
  const cg = r.body.congregacao || { linhas: [] };
  // 2.450,00 + Pix 130,00 + espécie 120,00 − 60% de 250,00 (150,00) = 2.550,00
  ok(r.status === 200 && cg.naGeral === 255000 && cg.comEla === 4000 && cg.abertura !== null && cg.linhas[0].de === "2027-01-01" && cg.linhas[0].valor === 245000,
    "o extrato: a abertura na 1ª linha, R$ 2.550,00 na Geral e R$ 40,00 com ela", cg);
  r = await GET(HR, "area", area, {});
  const situacoes = (r.body.congregacoes || []).map((c) => c.situacao.texto);
  ok(r.status === 200 && r.body.mes === "2027-01-01" && situacoes.length === 2 && !situacoes.includes("atrasado"), "a área em janeiro: ninguém atrasado por causa de dezembro", r.body);
  r = await GET(HS, "", geral, {});
  ok(r.status === 200 && r.body.lista.every((x) => x.obs !== "relatório atrasado em aberto"), "a Geral: nenhum relatório atrasado", r.body.lista);
  r = await mandar({ vaiLevar: "40,00", ultimo: false });
  ok(r.status === 200 && (await aceitar(r.body.id, "40,00")).body.recibo === "2027-0002", "o 2º repasse de janeiro: recibo 2027-0002", r.body);
  const doisDe = await q("SELECT CONVERT(char(10), De, 23) AS De, CONVERT(char(10), Ate, 23) AS Ate FROM FinRepasses ORDER BY RepasseId");
  ok(JSON.stringify(doisDe) === JSON.stringify([{ De: "2027-01-01", Ate: "2027-01-01" }, { De: "2027-01-02", Ate: "2027-01-15" }]), "os períodos: 01/01 e de 02 a 15/01", doisDe);

  irPara("2027-02-01T01:30:00Z", "31/01/2027, 22h30: em UTC já é fevereiro");
  r = await salvar("2027-01-31", [linha(70055, "DIZIMO", "ESPECIE", "60,00", BRUNO), { folha: 70056, referente: "MES_POSTERIOR" }]);
  ok(r.status === 200, "lançar em 31/01, com a 70.056 marcada \"mês posterior\"", r.body);
  r = await GET(HL, "", local, {});
  ok(r.status === 200 && r.body.mes === "2027-01-01" && r.body.lancavel === true, "a planilha ainda é a de janeiro", r.body.mes);
  r = await salvar("2027-02-01", [linha(70057, "DIZIMO", "ESPECIE", "1,00", ANA)]);
  ok(r.status === 422 && r.body.mensagem === "Depois de hoje: confira a data.", "01/02 (o dia em UTC): recusado, ainda é amanhã", r.body);

  irPara("2027-02-03T15:00:00Z", "03/02/2027: janeiro fecha");
  r = await GET(HL, "", local, {});
  ok(r.status === 200 && r.body.mes === "2027-02-01" && r.body.lancaDesde === "2027-01-01", "a planilha de fevereiro; janeiro, sem o relatório, ainda se lança", { mes: r.body.mes, lancaDesde: r.body.lancaDesde });
  r = await GET(HR, "", local, {});
  ok(r.body.mes === "2027-01-01" && r.body.proximo && r.body.proximo.numero === 3 && r.body.proximo.de === "2027-01-16" && r.body.proximo.ate === "2027-01-31" && r.body.proximo.lancado === 6000,
    "o 3º repasse: de 16 a 31/01, R$ 60,00", r.body);
  r = await mandar({ vaiLevar: "60,00", ultimo: true });
  ok(r.status === 200, "o último de janeiro mandado", r.body);
  r = await aceitar(r.body.id, "60,00");
  // janeiro: 120 + 50 + 80 + 40 + 60 = 350,00; 60% = 210,00
  ok(r.status === 200 && r.body.recibo === "2027-0003" && /O relatório de janeiro fechou/.test(r.body.mensagem) && /a parte da Geral do mês é R\$ 210,00/.test(r.body.mensagem), "o recibo 2027-0003: janeiro fecha, a parte da Geral R$ 210,00", r.body);
  r = await salvar("2027-01-31", [linha(70057, "DIZIMO", "ESPECIE", "1,00", ANA)]);
  ok(r.status === 422 && r.body.mensagem === "O relatório de janeiro já foi mandado: lance em fevereiro.", "janeiro fechado não recebe mais", r.body);
  r = await GET(HR, "", local, {});
  ok(r.body.mes === "2027-02-01", "o repasse seguinte é de fevereiro", r.body.mes);
  r = await contribuicoes(ANA);
  const txt = JSON.stringify(r.body);
  ok(r.status === 200 && /2027-01/.test(txt) && !/2026-12/.test(txt), "Minhas contribuições da Ana: janeiro aparece, dezembro não", r.body);
  fim("e2e-230 (o Financeiro no primeiro mês do sistema)");
})().catch((e) => { console.error("ERRO", e); ok(false, "o roteiro parou no meio", e.message); fim("e2e-230 (o Financeiro no primeiro mês do sistema)"); });
