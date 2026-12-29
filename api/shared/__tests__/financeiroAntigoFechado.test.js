// #317 (29/12/2026) — as telas antigas do Financeiro gravam em LancamentosTesouraria, SaidasTesouraria e FechamentosTesouraria, que o Financeiro novo não
// lê: um dízimo de 2027 lançado ali não entraria no caixa nem no repasse. A busca do alto leva à tela nova quando ela existe, e as rotas antigas que têm
// substituta recusam o que é de 2027 em diante. O que é de 2026 continua ("dezembro fecha no jeito antigo", docs/PROJETO.md), e o que não tem tela nova
// também. O banco é simulado por texto; o app/script.js e o app/modulos/casca.js são os de verdade.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const pedido = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, linhas] of mockRegras) if (padrao.test(texto)) return { recordset: typeof linhas === "function" ? linhas(inputs) : linhas, rowsAffected: [1] };
    return { recordset: [], recordsets: [[]], rowsAffected: [1] };
  } }; return r; };
  return { getPool: async () => ({ request: pedido }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../storage", () => ({ urlComSas: (u) => u, urlDocumentoComSas: (u) => u, salvarFoto: jest.fn(async () => "u"), salvarDocumento: jest.fn(async () => "u") }));

const auth = require("../auth");
const storage = require("../storage");
const hBusca = require("../../BuscaGlobal/index.js");
const hLanc = require("../../GestaoLancamentosTesouraria/index.js");
const hAuto = require("../../AutolancamentoTesouraria/index.js");
const hConfirma = require("../../ConfirmarAutolancamentoTesouraria/index.js");
const hFecha = require("../../FecharMesTesouraria/index.js");
const hSaidas = require("../../GestaoSaidas/index.js");

const DEZEMBRO = "2026-12-29T15:00:00Z", JANEIRO = "2027-01-05T15:00:00Z";
const hoje = (iso) => jest.useFakeTimers({ now: new Date(iso), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
const quando = (padrao, linhas) => mockRegras.push([padrao, linhas]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
const sessao = (extra = {}) => auth.reassinarSessao({ membroId: 5, via: "SENHA", nivel: "GLOBAL", permissoes: ["financeiro"], escopoCongregacoes: "TODAS", termosPendentes: [], ...extra });
async function chamar(h, { metodo = "POST", corpo = {}, query = {}, ligado = {}, token = sessao() } = {}) {
  const context = { bindingData: ligado, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  await h(context, { method: metodo, query, body: corpo, headers: { "x-auth-token": token } });
  return context.res;
}

beforeEach(() => {
  mockRegras = []; mockConsultas = [];
  storage.salvarDocumento.mockClear();
  quando(/SELECT Nome(, ValorAluguelMensal[^]*)? FROM Congregacoes WHERE CongregacaoId = @id/, [{ Nome: "Vila Nova", PercentualRetencaoLocal: 40 }]);
  quando(/FROM CategoriasEntrada WHERE Codigo/, (i) => [{ Codigo: String(i.codigo).trim().toUpperCase(), Nome: "Categoria" }]);   // o banco não separa a maiúscula nem o espaço do fim
  quando(/AS proximo FROM LancamentosTesouraria/, [{ proximo: 13 }]);
  quando(/INSERT INTO LancamentosTesouraria/, [{ LancamentoId: 900 }]);
});
afterEach(() => jest.useRealTimers());

// ---- a tela: o clique no resultado da busca, com o código de verdade ----
const ler = (...p) => fs.readFileSync(path.join(__dirname, "..", "..", "..", "app", ...p), "utf8").replace(/\r\n/g, "\n");
const trecho = (texto, de, ate) => {
  const i = texto.indexOf(de), f = texto.indexOf(ate, i);
  if (i < 0 || f < 0) throw new Error(`não achei: ${de}`);
  return texto.slice(i, f);
};
/** desenha os resultados da busca, clica no primeiro e diz onde a pessoa foi parar */
function clicar(resultado) {
  const script = ler("script.js"), casca = ler("modulos", "casca.js");
  const nova = casca.includes("function abrirFinancasCasca(") ? trecho(casca, "function abrirFinancasCasca(", "\n}\n") + "\n}\n" : "";
  const foi = { antiga: null, nova: null };
  const caixa = { innerHTML: "" };
  const ctx = vm.createContext({
    document: { getElementById: (id) => (id === "resultadosBuscaGlobal" ? caixa : { value: "", style: {} }) },
    moduloDaBusca: () => null, buscaSoModulo: false, desenharFiltroBuscaModulo: () => {}, ultimosResultadosBusca: [resultado], fecharPaineisLado: () => {},
    escaparHtmlEbd: (t) => String(t), ARG: {}, argsAttr: (...a) => JSON.stringify(a), subAbaFinanceiroAtual: "visaogeral",
    comTransicaoCasca: (fn) => fn(), entrarModulo: (m) => { foi.modulo = m; }, abrirFinanceiroSvelte: (rota) => { foi.nova = rota && rota.tela; },
    mostrarAbaSecretaria: (aba) => { foi.antiga = `${aba}:${vm.runInContext("subAbaFinanceiroAtual", ctx)}`; }
  });
  vm.runInContext(trecho(script, "function desenharResultadosBusca(", "// FASE 10 — fecha os painéis do lado") + nova, ctx);
  vm.runInContext("desenharResultadosBusca()", ctx);
  const args = JSON.parse(/data-args-click="(\[.*?\])"/.exec(caixa.innerHTML)[1]);
  ctx.args = args;
  vm.runInContext("irParaResultadoBusca(...args)", ctx);
  return foi;
}
const buscar = async (q) => (await chamar(hBusca, { metodo: "GET", query: { q } })).body;

const DIZIMO = { congregacaoId: 1, nomeAvulso: "Dizimista de mentira", tipo: "DIZIMO", valor: 100, formaPagamento: "DINHEIRO", mesReferencia: "2027-01" };

describe("a busca do alto (#317)", () => {
  test("o lançamento antigo leva a Finanças › Lançamentos, e nunca à tela antiga", async () => {
    quando(/FROM LancamentosTesouraria l JOIN Congregacoes/, [{ id: 7, termoNumero: 12, valor: 100, congregacao: "Vila Nova" }]);
    const [achado] = await buscar("12");
    expect(achado).toMatchObject({ tipo: "Lançamento", titulo: "Termo nº 12" });
    expect(clicar(achado)).toMatchObject({ antiga: null, modulo: "financeiro", nova: "lancamentos" });
  });
  test("o aplicativo antigo, ainda no cache, continua entendendo a resposta (a aba não muda)", async () => {
    quando(/FROM LancamentosTesouraria l JOIN Congregacoes/, [{ id: 7, termoNumero: 12, valor: 100, congregacao: "Vila Nova" }]);
    expect((await buscar("12"))[0].aba).toBe("financeiro");
  });
  test("o fornecedor não tem tela nova: abre a lista de fornecedores da antiga, e não a Visão Geral antiga", async () => {
    quando(/FROM Fornecedores WHERE Nome/, [{ id: 3, titulo: "Fornecedor de mentira", subtitulo: "00" }]);
    const [achado] = await buscar("forn");
    expect(clicar(achado)).toMatchObject({ antiga: "financeiro:saidas", nova: null });
  });
  test("os outros resultados não mudam", () => {
    expect(clicar({ tipo: "Projeto", titulo: "P", aba: "reunioes" }).antiga).toBe("reunioes:visaogeral");
  });
});

describe("o dízimo e a oferta pela tela antiga (#317)", () => {
  test.each(["DIZIMO", "OFERTA", "dizimo", "oferta "])("%s de janeiro de 2027 é recusado, com o lugar onde lançar, e nada é gravado", async (tipo) => {
    hoje(JANEIRO);
    const r = await chamar(hLanc, { corpo: { ...DIZIMO, tipo, comprovanteBase64: "QUJD", mimeType: "image/png" } });
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toMatch(/Finanças › Lançamentos/);
    expect(rodou(/INSERT INTO/)).toHaveLength(0);
    expect(storage.salvarDocumento).not.toHaveBeenCalled();
  });
  test("o de dezembro de 2026 ainda se lança em janeiro (dezembro fecha no jeito antigo)", async () => {
    hoje(JANEIRO);
    expect((await chamar(hLanc, { corpo: { ...DIZIMO, mesReferencia: "2026-12" } })).status).toBe(201);
  });
  test("em dezembro nada muda: o Financeiro novo ainda não recebe, nem o de janeiro adiantado", async () => {
    hoje(DEZEMBRO);
    expect((await chamar(hLanc, { corpo: DIZIMO })).status).toBe(201);
  });
  test("a virada é a de Brasília: às 23h de 31/12 ainda vale o antigo; à meia-noite, não", async () => {
    hoje("2027-01-01T02:59:00Z");
    expect((await chamar(hLanc, { corpo: DIZIMO })).status).toBe(201);
    hoje("2027-01-01T03:00:00Z");
    expect((await chamar(hLanc, { corpo: DIZIMO })).body.sucesso).toBe(false);
  });
  test.each(["REVISTA", "CONGRESSO", "SECRETARIA", "DEPARTAMENTO", "OFERTA_CULTO_DEPARTAMENTO", "CAMPANHA"])("%s não tem tela nova: continua", async (tipo) => {
    hoje(JANEIRO);
    expect((await chamar(hLanc, { corpo: { ...DIZIMO, tipo } })).status).toBe(201);
  });
  test("fora do escopo, a resposta continua 403", async () => {
    hoje(JANEIRO);
    expect((await chamar(hLanc, { corpo: DIZIMO, token: sessao({ nivel: "CONGREGACAO", escopoCongregacoes: ["Outra"] }) })).status).toBe(403);
  });
  test("consultar, anexar o comprovante e cancelar o que já existe continuam", async () => {
    hoje(JANEIRO);
    quando(/SELECT l\.\*, c\.Nome AS congregacaoNome/, [{ LancamentoId: 7, TermoNumero: 12, Status: "ATIVO", Origem: "TESOUREIRO", congregacaoNome: "Vila Nova", MesReferencia: "2027-01" }]);
    expect((await chamar(hLanc, { metodo: "GET" })).status).toBe(200);
    expect((await chamar(hLanc, { metodo: "PUT", ligado: { id: "7" }, corpo: { comprovanteBase64: "QUJD", mimeType: "image/png" } })).body.sucesso).toBe(true);
    expect((await chamar(hLanc, { metodo: "DELETE", ligado: { id: "7" }, corpo: { motivo: "engano" } })).body.sucesso).toBe(true);
  });
});

describe("o autolançamento antigo do membro (#317)", () => {
  const corpo = (extra = {}) => ({ tipo: "DIZIMO", valor: 50, formaPagamento: "PIX", mesReferencia: "2027-01", ...extra });
  const pedir = (c) => chamar(hAuto, { ligado: { matricula: "5" }, corpo: c });
  beforeEach(() => quando(/FROM Dizimistas WHERE MembroId/, [{ DizimistaId: 3, CongregacaoId: 1 }]));
  test("o de 2027 é recusado e aponta Minhas contribuições; o de 2026 continua", async () => {
    hoje(JANEIRO);
    const r = await pedir(corpo());
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toMatch(/Minhas contribuições/);
    expect(rodou(/INSERT INTO/)).toHaveLength(0);
    expect((await pedir(corpo({ mesReferencia: "2026-12" }))).status).toBe(201);
  });
  test("a tesouraria ainda confirma o que o membro já tinha registrado", async () => {
    hoje(JANEIRO);
    quando(/SELECT l\.\*, c\.Nome AS congregacaoNome/, [{ LancamentoId: 8, CongregacaoId: 1, Origem: "AUTOLANCAMENTO", StatusConfirmacao: "PENDENTE", congregacaoNome: "Vila Nova" }]);
    expect((await chamar(hConfirma, { ligado: { id: "8" }, corpo: { acao: "CONFIRMAR" } })).body.sucesso).toBe(true);
  });
});

describe("o fechamento do mês pela tela antiga (#317)", () => {
  beforeEach(() => {
    quando(/COUNT\(\*\) AS quantidade FROM LancamentosTesouraria\s+WHERE[^]*StatusConfirmacao = 'PENDENTE'/, [{ quantidade: 0 }]);
    quando(/SUM\(Valor\)/, [{ total: 100, quantidade: 1 }]);
    quando(/INSERT INTO FechamentosTesouraria/, [{ FechamentoId: 4 }]);
  });
  test("janeiro de 2027 é recusado e aponta Finanças; dezembro de 2026 ainda fecha", async () => {
    hoje(JANEIRO);
    const r = await chamar(hFecha, { corpo: { congregacaoId: 1, mesReferencia: "2027-01" } });
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toMatch(/Finanças › Repasses/);
    expect(rodou(/INSERT INTO|UPDATE/)).toHaveLength(0);
    expect((await chamar(hFecha, { corpo: { congregacaoId: 1, mesReferencia: "2026-12" } })).status).toBe(201);
  });
});

describe("a saída nova pela tela antiga (#317)", () => {
  const SAIDA = { congregacaoId: 1, fornecedorId: 9, tipo: "MANUTENCAO", descricao: "Conta de luz", valor: 150, documentoFiscalBase64: "QUJD", mimeType: "application/pdf" };
  const categoria = (CentroCusto, TipoFundo = "LIVRE", Codigo = "MANUTENCAO") => quando(/FROM CategoriasSaida WHERE Codigo = @codigo/, [{ Codigo, CentroCusto, TipoFundo }]);
  beforeEach(() => {
    quando(/FROM ParametrosSaida/, [{ ValorReferenciaCotacoes: 100000 }]);
    quando(/SELECT \* FROM Fornecedores WHERE FornecedorId = @id/, [{ FornecedorId: 9, Ativo: true, DadosBancariosConfirmados: true, Tipo: "PJ" }]);
    quando(/SELECT COUNT\(\*\) AS total FROM SaidasTesouraria/, [{ total: 0 }]);
    quando(/SELECT f\.FornecedorId, f\.Tipo, f\.MembroId/, [{ FornecedorId: 9, Tipo: "PJ", MembroId: null, Prebendado: 0 }]);
    quando(/SET XACT_ABORT ON/, [{ SaidaId: 77 }]);
    quando(/FROM Departamentos WHERE DepartamentoId/, [{ Sigla: "JOVENS" }]);
  });
  test.each([["LOCAL", /Finanças › Saídas/], ["GERAL", /Finanças › Situação do tesouro/], ["CONVENCAO", /Finanças › Situação do tesouro/]])(
    "a do centro %s, em janeiro, é recusada com o lugar onde lançar; em dezembro ainda entra", async (centro, onde) => {
      categoria(centro);
      hoje(JANEIRO);
      const r = await chamar(hSaidas, { corpo: SAIDA });
      expect(r.body.sucesso).toBe(false);
      expect(r.body.mensagem).toMatch(onde);
      expect(rodou(/INSERT INTO/)).toHaveLength(0);
      expect(storage.salvarDocumento).not.toHaveBeenCalled();
      hoje(DEZEMBRO);
      expect((await chamar(hSaidas, { corpo: SAIDA })).status).toBe(201);
    });
  test("o departamento, o PDQ e a prebenda não têm tela nova que os cubra: continuam", async () => {
    hoje(JANEIRO);
    for (const centro of ["DEPTO_JOVENS", "PDQ", "PREBENDA_PASTORAL"]) {
      mockRegras = mockRegras.filter(([p]) => !/CategoriasSaida/.test(p.source));
      categoria(centro);
      expect([centro, (await chamar(hSaidas, { corpo: SAIDA })).status]).toEqual([centro, 201]);
    }
  });
  test("o combustível (a regra do veículo presidencial) e o fundo de campanha também continuam", async () => {
    hoje(JANEIRO);
    categoria("GERAL", "LIVRE", "COMBUSTIVEL");
    quando(/FROM VeiculosFrota/, [{ EhVeiculoPresidencial: true }]);
    expect((await chamar(hSaidas, { corpo: { ...SAIDA, tipo: "COMBUSTIVEL", bemId: 2, notaFiscalCnpjIgrejaConfirmado: true } })).status).toBe(201);
    mockRegras = mockRegras.filter(([p]) => !/CategoriasSaida/.test(p.source));
    categoria("LOCAL", "RESTRITO");
    const r = await chamar(hSaidas, { corpo: SAIDA });
    expect(r.body.mensagem).toMatch(/fundo restrito/);   // segue a regra de sempre (pede a campanha), sem a recusa nova
  });
  test("a que já existe continua: consultar e cancelar", async () => {
    hoje(JANEIRO);
    quando(/SELECT s\.\*, c\.Nome AS congregacaoNome/, [{ SaidaId: 10, Status: "PENDENTE", congregacaoNome: "Vila Nova", centroCusto: "LOCAL" }]);
    expect((await chamar(hSaidas, { metodo: "GET" })).status).toBe(200);
    expect((await chamar(hSaidas, { metodo: "PUT", ligado: { id: "10" }, corpo: { acao: "CANCELAR", motivo: "engano" } })).body.sucesso).toBe(true);
  });
});
