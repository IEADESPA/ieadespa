// #265 (23/12/2026): quem é tesoureiro da congregação e tem cargo na área lança pela congregação dele, e só por ela, em Lançamentos, Repasses e Dízimo
// digital. Quem age sai das concessões da congregação (shared/escopoRotas.visaoPelaCongregacao); o cargo da área só acompanha as outras. Quem tem só um dos
// cargos, e a Geral, ficam como eram. Os handlers são os de verdade; as consultas, simuladas.
const mockCongregacoes = { 2: "Vila Nova", 3: "Jardim", 9: "Longe" };
jest.mock("../db", () => ({
  getPool: async () => ({ request: () => { const i = {}; const r = { input: (n, _t, v) => { i[n] = v; return r; },
    query: async () => ({ recordset: mockCongregacoes[i.id] ? [{ Nome: mockCongregacoes[i.id] }] : [] }) }; return r; } }),
  sql: new Proxy({}, { get: () => () => undefined })
}));
const mockOk = (nome) => jest.fn(async (...a) => ({ sucesso: true, chamou: nome, usuario: a[1] }));
jest.mock("../finLancamentosDb", () => ({ planilha: mockOk("planilha"), salvar: mockOk("salvar"), corrigir: mockOk("corrigir"), area: mockOk("area"), historico: mockOk("historico"),
  procurarMembros: mockOk("procurarMembros"), seletor: jest.fn(async () => []), congregacoesDoEscopo: jest.fn(async (_p, u) => Object.entries({ 2: "Vila Nova", 3: "Jardim", 9: "Longe" })
    .filter(([, n]) => u.escopoCongregacoes === "TODAS" || u.escopoCongregacoes.includes(n)).map(([id, nome]) => ({ id: Number(id), nome }))) }));
jest.mock("../finRepassesDb", () => ({ painel: mockOk("painel"), mandar: mockOk("mandar"), aceitar: mockOk("aceitar"), area: mockOk("area"), recibo: mockOk("recibo") }));
jest.mock("../finDizimoDigitalDb", () => ({ lista: mockOk("lista"), folhaParaLigar: mockOk("folhaParaLigar"), ligar: mockOk("ligar"), excluir: mockOk("excluir"), desligar: mockOk("desligar"), area: mockOk("area") }));

const auth = require("../auth");
const { visaoPelaCongregacao } = require("../escopoRotas");
const lancamentos = require("../finLancamentosDb");
const repasses = require("../finRepassesDb");
const digital = require("../finDizimoDigitalDb");
const hLancamentos = require("../../FinLancamentos/index.js");
const hRepasses = require("../../FinRepasses/index.js");
const hDigital = require("../../FinDizimoDigital/index.js");

const LOCAL = { origem: "CARGO", mandatoId: 1, permissoes: ["financeiro"], nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] };
const DA_AREA = { origem: "CARGO", mandatoId: 2, permissoes: ["financeiro"], nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Jardim"] };
const GERAL = { origem: "PROPRIA", permissoes: ["financeiro"], nivel: "GLOBAL", escopoCongregacoes: "TODAS" };
const sessao = (...concessoes) => auth.reassinarSessao({ membroId: 77, via: "SENHA", termosPendentes: [], concessoes });
const DOIS = () => sessao(LOCAL, DA_AREA), SO_AREA = () => sessao(DA_AREA), SO_LOCAL = () => sessao(LOCAL), DA_GERAL = () => sessao(GERAL);
async function chamar(handler, token, metodo, acao, dados = {}) {
  const context = { bindingData: { acao }, log: { error() {} } };
  await handler(context, { method: metodo, headers: { "x-auth-token": token }, query: metodo === "GET" ? dados : {}, body: metodo === "POST" ? dados : undefined });
  return context.res;
}
beforeEach(() => jest.clearAllMocks());

const escopoDado = (fn) => fn.mock.calls[0][1].escopoCongregacoes;
// [a gravação, o handler, a ação, a função que grava, o pedido leva a congregação?]
const GRAVACOES = [
  ["salvar os lançamentos", hLancamentos, "salvar", lancamentos.salvar, true],
  ["corrigir um lançamento", hLancamentos, "corrigir", lancamentos.corrigir, false],
  ["mandar o repasse", hRepasses, "mandar", repasses.mandar, true],
  ["ligar o Pix", hDigital, "ligar", digital.ligar, false],
  ["excluir o Pix", hDigital, "excluir", digital.excluir, false],
  ["desligar o Pix", hDigital, "desligar", digital.desligar, false]
];
describe.each(GRAVACOES)("%s", (_nome, handler, acao, grava, comCongregacao) => {
  test("com os dois cargos: grava pela congregação dele, com o alcance só dela", async () => {
    expect((await chamar(handler, DOIS(), "POST", acao, { congregacaoId: 2, id: 5 })).status).toBe(200);
    expect(grava).toHaveBeenCalledTimes(1);
    expect(escopoDado(grava)).toEqual(["Vila Nova"]);
  });
  if (comCongregacao) test("com os dois cargos, a outra congregação da área e a de fora: o mesmo 404, nada gravado", async () => {
    const outra = await chamar(handler, DOIS(), "POST", acao, { congregacaoId: 3 });
    const fora = await chamar(handler, DOIS(), "POST", acao, { congregacaoId: 9 });
    const naoExiste = await chamar(handler, DOIS(), "POST", acao, { congregacaoId: 99 });
    expect(outra.status).toBe(404);
    expect(fora).toEqual(outra);
    expect(naoExiste).toEqual(outra);
    expect(grava).not.toHaveBeenCalled();
  });
  test("só com o cargo da área: 403, só acompanha", async () => {
    expect((await chamar(handler, SO_AREA(), "POST", acao, { congregacaoId: 2, id: 5 })).status).toBe(403);
    expect(grava).not.toHaveBeenCalled();
  });
  test("só com o cargo da congregação e a Geral: como antes", async () => {
    expect((await chamar(handler, SO_LOCAL(), "POST", acao, { congregacaoId: 2, id: 5 })).status).toBe(200);
    expect((await chamar(handler, DA_GERAL(), "POST", acao, { congregacaoId: 9, id: 5 })).status).toBe(200);
    expect(grava.mock.calls.map((c) => c[1].escopoCongregacoes)).toEqual([["Vila Nova"], "TODAS"]);
  });
});

// [a tela, o handler, a função que lê, a marca de quem age]
const TELAS = [["a planilha", hLancamentos, lancamentos.planilha, "podeLancar"], ["os repasses", hRepasses, repasses.painel, "podeMandar"], ["os Pix", hDigital, digital.lista, "podeLigar"]];
describe.each(TELAS)("%s: quem age e quem acompanha", (_nome, handler, le, marca) => {
  const abrir = async (token, congregacaoId) => { le.mockClear(); expect((await chamar(handler, token, "GET", "", { congregacaoId: String(congregacaoId) })).status).toBe(200); return le.mock.calls[0][1][marca]; };
  test("com os dois cargos: age na congregação dele e acompanha a outra da área", async () => {
    expect(await abrir(DOIS(), 2)).toBe(true);
    expect(await abrir(DOIS(), 3)).toBe(false);
  });
  test("com um cargo só, e a Geral: como antes", async () => {
    expect(await abrir(SO_LOCAL(), 2)).toBe(true);
    expect(await abrir(SO_AREA(), 2)).toBe(false);
    expect(await abrir(DA_GERAL(), 9)).toBe(true);
  });
  test("sem escolher a congregação, com os dois cargos: nenhuma vem sozinha, e a tela fica a de quem acompanha a área", async () => {
    const r = await chamar(handler, DOIS(), "GET", "");
    expect(r.body).toMatchObject({ sucesso: true, congregacao: null, [marca]: false });
  });
});

// quem é da área e recebe por delegação a tesouraria de uma congregação ("Longe", de outra área) age por ela, e só por ela, até o dia em que a delegação acaba
describe("a tesouraria recebida por delegação, com o cargo da área", () => {
  const { hojeBrasilia } = require("../dataBrasilia");
  const dia = (n) => new Date(Date.parse(`${hojeBrasilia()}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const delegado = (ate) => sessao(DA_AREA, { origem: "DELEGACAO", delegacaoId: 5, ate, permissoes: ["financeiro"], nivel: "CONGREGACAO", escopoCongregacoes: ["Longe"] });
  test.each([["salvar os lançamentos", hLancamentos, "salvar", lancamentos.salvar], ["mandar o repasse", hRepasses, "mandar", repasses.mandar]])("%s: só pela congregação delegada, até o último dia", async (_n, handler, acao, grava) => {
    expect((await chamar(handler, delegado(dia(0)), "POST", acao, { congregacaoId: 9 })).status).toBe(200);
    expect(escopoDado(grava)).toEqual(["Longe"]);
    grava.mockClear();
    for (const daArea of [2, 3]) expect((await chamar(handler, delegado(dia(0)), "POST", acao, { congregacaoId: daArea })).status).toBe(404);
    expect(grava).not.toHaveBeenCalled();
  });
  test("ligar o Pix: grava com o alcance só da congregação delegada", async () => {
    expect((await chamar(hDigital, delegado(dia(5)), "POST", "ligar", { id: 5 })).status).toBe(200);
    expect(escopoDado(digital.ligar)).toEqual(["Longe"]);
  });
  test("acabada a delegação: 403 em toda gravação, a congregação delegada some, e a área continua a acompanhar as dela", async () => {
    const acabou = delegado(dia(-1));
    for (const [, handler, acao, grava] of GRAVACOES) {
      expect((await chamar(handler, acabou, "POST", acao, { congregacaoId: 9, id: 5 })).status).toBe(403);
      expect(grava).not.toHaveBeenCalled();
    }
    expect((await chamar(hLancamentos, acabou, "GET", "", { congregacaoId: "9" })).status).toBe(404);
    expect((await chamar(hLancamentos, acabou, "GET", "", { congregacaoId: "2" })).status).toBe(200);
    expect(lancamentos.planilha.mock.calls[0][1].podeLancar).toBe(false);
  });
});

describe("as leituras de quem lança", () => {
  test("a procura do dizimista, com os dois cargos: só na congregação em que lança; só com a área, 403", async () => {
    expect((await chamar(hLancamentos, DOIS(), "GET", "membros", { procura: "Teste" })).status).toBe(200);
    expect(escopoDado(lancamentos.procurarMembros)).toEqual(["Vila Nova"]);
    expect((await chamar(hLancamentos, SO_AREA(), "GET", "membros", { procura: "Teste" })).status).toBe(403);
  });
  test("a folha para ligar o Pix, com os dois cargos: a da congregação dele; a da outra, 404", async () => {
    expect((await chamar(hDigital, DOIS(), "GET", "folha", { congregacaoId: "2", folha: "10" })).status).toBe(200);
    expect((await chamar(hDigital, DOIS(), "GET", "folha", { congregacaoId: "3", folha: "10" })).status).toBe(404);
  });
  test("a área continua a ver as congregações todas com os dois cargos", async () => {
    await chamar(hLancamentos, DOIS(), "GET", "area", {});
    expect([...escopoDado(lancamentos.area)].sort()).toEqual(["Jardim", "Vila Nova"]);
  });
  test("aceitar o repasse continua só da Geral", async () => {
    expect((await chamar(hRepasses, DOIS(), "POST", "aceitar", { id: 1 })).status).toBe(403);
    expect(repasses.aceitar).not.toHaveBeenCalled();
  });
});

describe("a visão de quem age pela congregação", () => {
  const visao = (token, metodo = "POST") => auth.exigirPermissao({ method: metodo, headers: { "x-auth-token": token } }, {}, "financeiro");
  test("um cargo só da congregação, ou a Geral: a mesma visão, sem consulta a mais; só a área: nenhuma", () => {
    for (const t of [SO_LOCAL(), DA_GERAL()]) { const v = visao(t); expect(visaoPelaCongregacao(v, "financeiro")).toBe(v); }
    expect(visaoPelaCongregacao(visao(SO_AREA()), "financeiro")).toBeNull();
    expect(visaoPelaCongregacao(null, "financeiro")).toBeNull();
  });
  test("tesoureiro de duas congregações e da área: as duas dele", () => {
    const v = visaoPelaCongregacao(visao(sessao(LOCAL, { ...LOCAL, mandatoId: 3, escopoCongregacoes: ["Longe"] }, DA_AREA)), "financeiro");
    expect(v.escopoCongregacoes).toEqual(["Vila Nova", "Longe"]);
  });
  test("o \"só ver\" na congregação não vira lançar com o cargo da área: num pedido que grava, 403", async () => {
    const soVe = () => sessao({ ...LOCAL, permissoes: ["financeiro_ver"] }, DA_AREA);
    expect((await chamar(hLancamentos, soVe(), "POST", "salvar", { congregacaoId: 2 })).status).toBe(403);
    await chamar(hLancamentos, soVe(), "GET", "", { congregacaoId: "2" });
    expect(lancamentos.planilha.mock.calls[0][1].podeLancar).toBe(false);
  });
});
