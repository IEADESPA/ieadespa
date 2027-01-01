// #317 (29/12/2026) — as telas antigas do Financeiro gravam em LancamentosTesouraria, SaidasTesouraria e FechamentosTesouraria, que o Financeiro novo não
// lê: um dízimo de 2027 lançado ali não entraria no caixa nem no repasse. A busca do alto leva à tela nova quando ela existe, e as rotas antigas que têm
// substituta recusam o que é de 2027 em diante (o portão de 29/12 somou Contas a Receber, a saída pendente, o fundo fixo e o mês adiantado ou de mentira;
// pagar, remessa e retorno estão em remessaConferencias.test.js). O que é de 2026 continua ("dezembro fecha no jeito antigo"), e o que não tem tela nova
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
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  function Request() { return pedido(); }
  return { getPool: async () => ({ request: pedido }), sql: new Proxy({ Transaction, Request }, { get: (alvo, p) => alvo[p] || (() => undefined) }) };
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
const hReceber = require("../../GestaoContasReceber/index.js");
const hFundoFixo = require("../../GestaoMovimentosFundoFixo/index.js");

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
    comTransicaoCasca: (fn) => fn(), entrarModulo: (m) => { foi.modulo = m; }, abrirFinanceiroSvelte: (rota) => { foi.nova = rota && rota.tela; foi.rota = rota; },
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
  // #321: o lançamento do Financeiro novo (FinLancamentos)
  const NOVA = /FROM FinLancamentos l JOIN Congregacoes/;
  const recibo = (extra = {}) => ({ folha: 70064, congregacaoId: 2, congregacao: "Vila Nova", dia: "2026-11-08", mesSoma: "2026-11-01", valor: 320, voluntaria: 30, quem: "Dizimista de mentira", ...extra });
  const local = (extra = {}) => sessao({ nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], ...extra });
  test("#321: o lançamento novo se acha pelo número do recibo, com ou sem o ponto, e leva à folha, ao mês e à congregação dele", async () => {
    hoje(DEZEMBRO);
    for (const [q, folha] of [["70064", 70064], ["70.064", 70064], ["1.234.567", 1234567], ["70,064", -1], ["Ana", -1], ["70.06", -1], ["99999999999", -1]]) {
      mockRegras = []; mockConsultas = [];
      quando(NOVA, [recibo()]);
      const [achado] = await buscar(q);
      expect(rodou(NOVA)[0].inputs).toMatchObject({ folha, q: `%${q}%` });
      expect(achado).toEqual({ tipo: "Lançamento", titulo: "Recibo nº 70.064", subtitulo: "Dizimista de mentira · Vila Nova · novembro de 2026 · R$ 320,00 + R$ 30,00",
        aba: "financeiro", tela: "lancamentos", congregacaoId: 2, mes: "2026-11", folha: 70064 });
      expect(clicar(achado)).toMatchObject({ antiga: null, modulo: "financeiro", rota: { tela: "lancamentos", congregacao: 2, mes: "2026-11", folha: 70064 } });
    }
  });
  test("#321: a marcada \"mês posterior\" que espera o nome abre no mês em que foi marcada, se o outro ainda não começou", async () => {
    hoje(DEZEMBRO);
    const marcada = recibo({ dia: "2026-12-27", mesSoma: "2027-01-01", valor: null, voluntaria: null, quem: null });
    quando(NOVA, [marcada]);
    expect((await buscar("70064"))[0]).toMatchObject({ mes: "2026-12", subtitulo: "Vila Nova · dezembro de 2026 · falta o nome e o valor" });
    hoje(JANEIRO);
    expect((await buscar("70064"))[0]).toMatchObject({ mes: "2027-01", subtitulo: "Vila Nova · janeiro de 2027 · falta o nome e o valor" });
  });
  test("#321: cada um só acha o que já pode ver: o escopo vai ao banco e é conferido de novo; sem o Financeiro, nem consulta", async () => {
    const como = async (token) => { mockConsultas = []; return (await chamar(hBusca, { metodo: "GET", query: { q: "70064" }, token })).body; };
    quando(NOVA, [recibo(), recibo({ folha: 70065, congregacao: "Boa Esperança" })]);
    expect((await como(local())).map((x) => x.folha)).toEqual([70064]);
    expect(rodou(NOVA)[0].sql).toMatch(/cg\.Nome IN \(@escopo0\)/);
    expect((await como(sessao())).map((x) => x.folha)).toEqual([70064, 70065]);
    expect((await como(sessao({ permissoes: ["financeiro_ver"] }))).map((x) => x.folha)).toEqual([70064, 70065]);   // quem só vê abre a planilha, para consultar
    for (const permissoes of [["pessoas"], ["despesas"], ["financeiro_totais"], ["conselho_fiscal"], ["tesouraria_departamental"]]) {
      expect((await como(local({ permissoes }))).filter((x) => x.folha)).toEqual([]);
      expect(rodou(NOVA)).toHaveLength(0);
    }
    expect(await como(local({ escopoCongregacoes: [] }))).toEqual([]);
    expect(rodou(NOVA)).toHaveLength(0);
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
  test("em dezembro o de dezembro continua, e o de janeiro adiantado já é recusado, dizendo a partir de quando se lança", async () => {
    hoje(DEZEMBRO);
    expect((await chamar(hLanc, { corpo: { ...DIZIMO, mesReferencia: "2026-12" } })).status).toBe(201);
    const r = await chamar(hLanc, { corpo: DIZIMO });
    expect(r.body.mensagem).toMatch(/Finanças › Lançamentos, a partir de 01\/01\/2027/);
    expect(rodou(/INSERT INTO/)).toHaveLength(1);
  });
  test.each(["2026-13", "2026-00", "2026-99", "0000-00", ["2026-12"], "2026-12\n"])("o mês que não existe (%j) é recusado, em qualquer categoria e nas quatro rotas", async (mesReferencia) => {
    for (const dia of [DEZEMBRO, JANEIRO]) {
      hoje(dia);
      expect((await chamar(hLanc, { corpo: { ...DIZIMO, tipo: "REVISTA", mesReferencia } })).status).toBe(400);
      expect((await chamar(hAuto, { ligado: { matricula: "5" }, corpo: { tipo: "REVISTA", valor: 50, formaPagamento: "PIX", mesReferencia } })).status).toBe(400);
      expect((await chamar(hFecha, { corpo: { congregacaoId: 1, mesReferencia } })).status).toBe(400);
    }
    quando(/FROM ContasAReceber cr JOIN Congregacoes/, [{ ContaReceberId: 4, CongregacaoId: 1, Tipo: "REVISTA", Valor: 100, Status: "PREVISTO", congregacaoNome: "Vila Nova" }]);
    expect((await chamar(hReceber, { metodo: "PUT", ligado: { id: "4" }, corpo: { acao: "CONFIRMAR", formaPagamento: "DINHEIRO", mesReferencia } })).status).toBe(400);
    expect(rodou(/INSERT INTO/)).toHaveLength(0);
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

describe("Contas a Receber (#317): o dízimo e a oferta de 2027 não entram por ali", () => {
  const CONTA = { congregacaoId: 1, nomeAvulso: "Dizimista de mentira", tipo: "DIZIMO", valor: 100, dataVencimento: "2027-01-20" };
  const criar = (extra = {}) => chamar(hReceber, { corpo: { ...CONTA, ...extra } });
  const confirmar = (Tipo, mesReferencia) => {
    mockRegras = mockRegras.filter(([p]) => !/ContasAReceber cr/.test(p.source));
    quando(/FROM ContasAReceber cr JOIN Congregacoes/, [{ ContaReceberId: 4, CongregacaoId: 1, Tipo, Valor: 100, Status: "PREVISTO", congregacaoNome: "Vila Nova", NomeAvulso: "De mentira" }]);
    return chamar(hReceber, { metodo: "PUT", ligado: { id: "4" }, corpo: { acao: "CONFIRMAR", formaPagamento: "DINHEIRO", mesReferencia } });
  };
  beforeEach(() => {
    quando(/INSERT INTO ContasAReceber/, [{ ContaReceberId: 4 }]);
    quando(/SELECT Status FROM ContasAReceber WITH/, [{ Status: "PREVISTO" }]);
  });
  test.each([[DEZEMBRO, "DIZIMO"], [JANEIRO, "DIZIMO"], [JANEIRO, "oferta "]])("em %s, criar e confirmar %s de 2027 são recusados, e nada é gravado", async (dia, tipo) => {
    hoje(dia);
    for (const r of [await criar({ tipo }), await criar({ tipo, dataVencimento: "01/20/2027" }), await confirmar(tipo, "2027-01")]) {
      expect(r.body.sucesso).toBe(false);
      expect(r.body.mensagem).toMatch(/Finanças › Lançamentos/);
    }
    expect(rodou(/INSERT INTO|UPDATE/)).toHaveLength(0);
  });
  test("o dízimo de 2026 e as outras categorias continuam", async () => {
    hoje(JANEIRO);
    expect((await criar({ dataVencimento: "2026-12-20" })).status).toBe(201);
    expect((await confirmar("DIZIMO", "2026-12")).body.sucesso).toBe(true);
    for (const tipo of ["REVISTA", "CESSAO_TEMPLO", "OFERTA_CULTO_DEPARTAMENTO"]) {
      expect([tipo, (await criar({ tipo })).status]).toEqual([tipo, 201]);
      expect([tipo, (await confirmar(tipo, "2027-01")).body.sucesso]).toEqual([tipo, true]);
    }
  });
  test("cancelar a conta de dízimo que ficou continua; e fora do escopo a resposta é 403", async () => {
    hoje(JANEIRO);
    await confirmar("DIZIMO", "2027-01");
    const r = await chamar(hReceber, { metodo: "PUT", ligado: { id: "4" }, corpo: { acao: "CANCELAR", motivo: "vai pelo novo" } });
    expect(r.body.sucesso).toBe(true);
    const outra = sessao({ nivel: "CONGREGACAO", escopoCongregacoes: ["Outra"] });
    expect((await chamar(hReceber, { corpo: CONTA, token: outra })).status).toBe(403);
  });
});

describe("o fundo fixo de caixa (#317)", () => {
  const mover = (tipo) => chamar(hFundoFixo, { ligado: { fundoId: "2" }, corpo: { tipo, valor: 10, descricao: "Pão da ceia", documentoBase64: "QUJD", mimeType: "image/png" } });
  beforeEach(() => {
    quando(/FROM FundosFixosCaixa f JOIN Congregacoes/, [{ FundoId: 2, CongregacaoId: 1, Status: "ATIVO", ValorTeto: 500, congregacaoNome: "Vila Nova" }]);
    quando(/FROM Congregacoes WHERE CongregacaoId = @id/, [{ CongregacaoId: 1, Nome: "Vila Nova", Categoria: "CONGREGACAO" }]);
    quando(/INSERT INTO FundoFixoMovimentos/, [{ MovimentoId: 6 }]);
    quando(/FROM FundoFixoMovimentos/, [{ totalReposicoes: 200, totalDespesas: 100 }]);
  });
  test("em janeiro a despesa é recusada (a congregação cadastra em Finanças › Saídas e a Geral repõe); a reposição continua", async () => {
    hoje(JANEIRO);
    const r = await mover("DESPESA");
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toMatch(/Finanças › Saídas[^]*a Geral repõe/);
    expect(rodou(/INSERT INTO/)).toHaveLength(0);
    expect(storage.salvarDocumento).not.toHaveBeenCalled();
    expect((await mover("REPOSICAO")).status).toBe(201);
  });
  test("em dezembro a despesa ainda entra; a virada é a de Brasília", async () => {
    hoje("2027-01-01T02:59:00Z");
    expect((await mover("DESPESA")).status).toBe(201);
    hoje("2027-01-01T03:00:00Z");
    expect((await mover("DESPESA")).body.mensagem).toMatch(/Finanças › Saídas/);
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
  test("a de departamento, com a categoria como a migração 097 cria (RESTRITO), segue a regra de sempre: pede a campanha, e com ela entra", async () => {
    hoje(JANEIRO);
    categoria("DEPTO_JOVENS", "RESTRITO", "DEPTO_JOVENS");
    quando(/SELECT Status FROM Campanhas/, [{ Status: "ATIVA" }]);
    quando(/FROM LancamentosTesouraria WHERE CampanhaId/, [{ total: 1000 }]);
    quando(/FROM SaidasTesouraria WHERE CampanhaId/, [{ total: 0 }]);
    expect((await chamar(hSaidas, { corpo: { ...SAIDA, tipo: "DEPTO_JOVENS" } })).body.mensagem).toMatch(/informe a campanhaId/);
    const r = await chamar(hSaidas, { corpo: { ...SAIDA, tipo: "DEPTO_JOVENS", campanhaId: 3 } });
    expect([r.status, r.body.sucesso]).toEqual([201, true]);
  });
  test("o PDQ e a prebenda não têm tela nova que os cubra: continuam", async () => {
    hoje(JANEIRO);
    for (const centro of ["PDQ", "PREBENDA_PASTORAL"]) {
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
  describe("a antiga ainda pendente", () => {
    const pendente = (centroCusto, tipoFundo = "LIVRE", Tipo = "MANUTENCAO") => {
      mockRegras = mockRegras.filter(([p]) => !/SELECT s/.test(p.source));
      quando(/SELECT s\.\*, c\.Nome AS congregacaoNome/, [{ SaidaId: 10, Status: "PENDENTE", Valor: 100, SolicitadoPor: 9, Tipo, congregacaoNome: "Vila Nova", centroCusto, tipoFundo }]);
    };
    const aprovar = () => chamar(hSaidas, { metodo: "PUT", ligado: { id: "10" }, corpo: { acao: "APROVAR" } });
    beforeEach(() => {
      quando(/FROM AlcadasAprovacao/, [{ NivelMinimoAprovador: "CONGREGACAO", QuantidadeAprovadores: 1 }]);
      quando(/SELECT Status FROM SaidasTesouraria WITH/, [{ Status: "PENDENTE" }]);
      quando(/COUNT\(\*\) AS total FROM SaidaAprovacoes/, [{ total: 1 }]);
      quando(/ValorCritico|ParametrosCompliance/, [{ ValorCriticoQuatroOlhos: 100000, valor: 100000 }]);
    });
    test.each([["LOCAL", /Finanças › Saídas/], ["GERAL", /Finanças › Situação do tesouro/], ["CONVENCAO", /Finanças › Situação do tesouro/]])(
      "a do centro %s não se aprova em janeiro: diz onde cadastrar e manda cancelar; em dezembro ainda se aprova", async (centro, onde) => {
        pendente(centro);
        hoje(JANEIRO);
        const r = await aprovar();
        expect(r.body.sucesso).toBe(false);
        expect(r.body.mensagem).toMatch(onde);
        expect(r.body.mensagem).toMatch(/cancele a daqui/);
        expect(rodou(/INSERT INTO|UPDATE/)).toHaveLength(0);
        hoje(DEZEMBRO);
        expect((await aprovar()).body.sucesso).toBe(true);
      });
    test.each([["DEPTO_JOVENS", "RESTRITO", "DEPTO_JOVENS"], ["PDQ", "LIVRE", "EXECUCAO_PDQ"], ["GERAL", "LIVRE", "SUSTENTO_MISSIONARIO"], ["LOCAL", "LIVRE", "SUSTENTO_MISSIONARIO_LOCAL"], ["GERAL", "LIVRE", "COMBUSTIVEL"]])(
      "a que não tem tela nova (%s, %s, %s) continua sendo aprovada", async (...a) => {
        hoje(JANEIRO);
        pendente(...a);
        expect((await aprovar()).body.sucesso).toBe(true);
      });
  });
  test("a que já existe continua: consultar e cancelar", async () => {
    hoje(JANEIRO);
    quando(/SELECT s\.\*, c\.Nome AS congregacaoNome/, [{ SaidaId: 10, Status: "PENDENTE", congregacaoNome: "Vila Nova", centroCusto: "LOCAL" }]);
    expect((await chamar(hSaidas, { metodo: "GET" })).status).toBe(200);
    expect((await chamar(hSaidas, { metodo: "PUT", ligado: { id: "10" }, corpo: { acao: "CANCELAR", motivo: "engano" } })).body.sucesso).toBe(true);
  });
});
