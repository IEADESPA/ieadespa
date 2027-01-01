// Catálogos (GestaoCatalogos): antes, qualquer pessoa da internet lia TODOS sem login (inclusive a matriz de permissões de cada cargo) e quem tinha "pessoas" escrevia em todos.
// Agora: ler exige login (+ a permissão da área nos catálogos internos); escrever exige o nível GERAL.
let mockConsultas = [];
let mockErroNoDelete = null;
jest.mock("../db", () => ({
  getPool: async () => ({ request: () => { const r = { input: () => r, query: async (texto) => { mockConsultas.push(texto); if (mockErroNoDelete && /^s*DELETE/.test(texto)) throw mockErroNoDelete; return { recordset: /COUNT\(\*\) AS Total/.test(texto) ? [{ Total: 0 }] : [], rowsAffected: [1] }; } }; return r; } }),
  sql: new Proxy({}, { get: () => () => undefined })
}));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));

const auth = require("../auth");
const { ordemPorNumero } = require("../ordemCongregacoes");
const handler = require("../../GestaoCatalogos/index.js");

const COM_LOGIN = ["situacoes", "statuses", "departamentos", "areas", "regioes", "quadrantes", "distritos", "extensoes", "congregacoes", "tiposConsagracao", "orgaosLocais", "cargosMinisteriais", "prazos", "tiposVinculoFamiliar", "categoriasEntrada"];
const POR_PERMISSAO = { funcionalidades: "permissoes", papeis: "permissoes", tiposInfracao: "disciplina", tiposPenalidade: "disciplina", planoContas: "financeiro", categoriasSaida: "financeiro", alcadasAprovacao: "financeiro", rateioGeralDestinos: "financeiro", mediadoresArbitros: "mediacao" };
const TODOS = [...COM_LOGIN, ...Object.keys(POR_PERMISSAO)];

const token = (extra = {}) => auth.reassinarSessao({ membroId: 5, termosPendentes: [], via: "SENHA", permissoes: [], nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], ...extra });
const MEMBRO = () => token({ via: "PIN", permissoes: [], nivel: null });
const LOCAL = (permissoes) => token({ permissoes });
const GERAL = (permissoes) => token({ nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes });
async function chamar(catalogo, { metodo = "GET", tk, corpo = {}, id } = {}) {
  const context = { bindingData: { catalogo, id }, log: { error() {} } };
  await handler(context, { method: metodo, query: {}, body: corpo, headers: tk ? { "x-auth-token": tk } : {} });
  return context.res;
}
beforeEach(() => { mockConsultas = []; });

describe("LEITURA", () => {
  test.each(TODOS)("%s: sem sessão -> 401, sem consultar o banco", async (c) => {
    const r = await chamar(c);
    expect(r.status).toBe(401);
    expect(mockConsultas).toHaveLength(0);
  });
  // a #332: as telas antigas (Saídas, fundo fixo e outras) mostram a lista como ela chega
  test.each([["congregacoes", "Congregacoes"], ["areas", "Areas"]])("%s: na ordem do número (1, 2, 3 ... 40)", async (c, tabela) => {
    expect((await chamar(c, { tk: MEMBRO() })).status).toBe(200);
    expect(mockConsultas.find((s) => s.startsWith(`SELECT * FROM ${tabela}`))).toContain(` ORDER BY ${ordemPorNumero(tabela)}`);
  });
  test("token forjado e sessão de PIN provisório também são recusados", async () => {
    expect((await chamar("congregacoes", { tk: "lixo.lixo" })).status).toBe(401);
    expect((await chamar("congregacoes", { tk: token({ via: "PIN", pinProvisorio: true }) })).status).toBe(401);       // a do PIN provisório, de antes do login novo
  });
  test.each(COM_LOGIN)("%s (referência): qualquer pessoa logada lê, inclusive o membro comum (sessão de PIN)", async (c) => {
    for (const tk of [MEMBRO(), LOCAL(["pessoas"]), GERAL(["pessoas"])]) expect((await chamar(c, { tk })).status).toBe(200);
  });
  test("a leitura com login aceita quem ainda tem termo pendente (a tela de termos monta listas)", async () => {
    expect((await chamar("congregacoes", { tk: token({ termosPendentes: ["CONFIDENCIALIDADE"] }) })).status).toBe(200);
  });
  test.each(Object.entries(POR_PERMISSAO).filter(([c]) => c !== "categoriasEntrada"))("%s (interno): exige a permissão %s — membro comum e líder sem ela levam 403", async (c, permissao) => {
    expect((await chamar(c, { tk: MEMBRO() })).status).toBe(403);
    expect((await chamar(c, { tk: LOCAL(["pessoas", "reunioes"]) })).status).toBe(403);
    expect(mockConsultas).toHaveLength(0);
    expect((await chamar(c, { tk: LOCAL([permissao]) })).status).toBe(200);
  });
  test("as categorias de ENTRADA (que o membro escolhe ao lançar a própria contribuição) ficam só com login, mesmo sendo do financeiro", async () => {
    expect((await chamar("categoriasEntrada", { tk: MEMBRO() })).status).toBe(200);
  });
  test("catálogo que não existe, e nome que é propriedade do objeto ('constructor', '__proto__'): 404, não 500", async () => {
    for (const c of ["naoexiste", "constructor", "__proto__", "toString", "hasOwnProperty"]) expect((await chamar(c, { tk: GERAL([]) })).status).toBe(404);
  });
});

describe("ESCRITA: só o nível GERAL", () => {
  const corpo = { nome: "X", sigla: "X", codigo: "X", ativo: true };
  test.each(TODOS)("%s: líder local com a permissão certa leva 403 ao criar, alterar e excluir — sem gravar", async (c) => {
    const permissao = POR_PERMISSAO[c] || "pessoas";
    for (const [metodo, extra] of [["POST", { corpo }], ["POST", { corpo: { ...corpo, id: 3 } }], ["DELETE", { id: "3" }]]) {
      const r = await chamar(c, { metodo, tk: LOCAL([permissao]), ...extra });
      expect(r.status).toBe(403);
    }
    expect(mockConsultas.filter(q => /INSERT|UPDATE|DELETE/.test(q))).toHaveLength(0);
  });
  test("papel Global com escopo de uma congregação, e papel local com escopo 'TODAS', também levam 403", async () => {
    expect((await chamar("congregacoes", { metodo: "POST", tk: token({ nivel: "GLOBAL", permissoes: ["pessoas"] }), corpo })).status).toBe(403);
    expect((await chamar("congregacoes", { metodo: "POST", tk: token({ escopoCongregacoes: "TODAS", permissoes: ["pessoas"] }), corpo })).status).toBe(403);
  });
  test("membro comum (sessão de PIN) e sem sessão não escrevem", async () => {
    expect((await chamar("congregacoes", { metodo: "POST", tk: MEMBRO(), corpo })).status).toBe(403);
    expect((await chamar("congregacoes", { metodo: "POST", corpo })).status).toBe(401);
    expect((await chamar("congregacoes", { metodo: "DELETE", id: "3" })).status).toBe(401);
  });
  test("o geral sem a permissão do catálogo (ex.: 'financeiro' no plano de contas) também é recusado", async () => {
    expect((await chamar("planoContas", { metodo: "POST", tk: GERAL(["pessoas"]), corpo })).status).toBe(403);
  });
  test("o geral COM a permissão chega à gravação (a porta abre)", async () => {
    const r = await chamar("situacoes", { metodo: "DELETE", tk: GERAL(["pessoas"]), id: "3" });
    expect([401, 403]).not.toContain(r.status);
  });
  // #196 (22/12/2026): a congregação e a área se criam, mudam de lugar e fecham pela Estrutura nova. O catálogo só muda o que ela ainda não tem.
  test.each([["congregacoes", /Áreas e números/], ["areas", /Áreas e números/]])("%s: não se cria nem se exclui pelo catálogo, nem pela Geral (409, nada gravado)", async (c, caminho) => {
    for (const extra of [{ metodo: "POST", corpo: { nome: "Nova" } }, { metodo: "DELETE", id: "3" }]) {
      const r = await chamar(c, { tk: GERAL(["pessoas"]), ...extra });
      expect(r.status).toBe(409);
      expect(r.body.sucesso).toBe(false);
      expect(r.body.mensagem).toMatch(caminho);
    }
    expect(mockConsultas.filter(q => /INSERT|UPDATE|DELETE/.test(q))).toHaveLength(0);
  });
  test.each([["congregacoes", "ativa", false], ["congregacoes", "areaId", 4], ["congregacoes", "endereco", "Rua A"], ["congregacoes", "mapsUrl", "https://x"], ["congregacoes", "slug", "x"],
    ["areas", "regiaoId", 2], ["areas", "ativa", false], ["departamentos", "sigla", "X"], ["departamentos", "tipo", "DEPARTAMENTO"]])("%s: \"%s\" não se muda pelo catálogo (409, nada gravado), nem junto com o nome", async (c, campo, valor) => {
    const r = await chamar(c, { metodo: "POST", tk: GERAL(["pessoas"]), corpo: { id: 3, nome: "Betel", [campo]: valor } });
    expect(r.status).toBe(409);
    expect(r.body.mensagem).toMatch(c === "departamentos" ? /Configurações/ : /Estrutura/);
    expect(mockConsultas.filter(q => /INSERT|UPDATE|DELETE/.test(q))).toHaveLength(0);
  });
  test("o que a Estrutura nova ainda não tem continua: o nome, como chegar, o perfil do Google e o ano de fundação", async () => {
    await chamar("congregacoes", { metodo: "POST", tk: GERAL(["pessoas"]), corpo: { id: 3, nome: "Betel", notaEndereco: "entrada pela lateral", googleMapsPlaceQuery: null, fundacaoAno: 1998 } });
    expect(mockConsultas.filter(q => /UPDATE Congregacoes SET Nome = @nome, NotaEndereco = @notaEndereco, GoogleMapsPlaceQuery = @googleMapsPlaceQuery, FundacaoAno = @fundacaoAno /.test(q))).toHaveLength(1);
    await chamar("areas", { metodo: "POST", tk: GERAL(["pessoas"]), corpo: { id: 3, nome: "Área 3" } });
    expect(mockConsultas.filter(q => /UPDATE Areas SET Nome = @nome /.test(q))).toHaveLength(1);
  });
  // M1 do portão da issue #86 (03/12/2026): a secretaria com o centro de custo (ou qualquer registro que outra tabela usa) dava a exceção 547 do
  // banco e virava 500; agora é a mesma recusa clara do "em uso", e nada é auditado como excluído
  test("excluir o que outra tabela usa (o erro 547 do banco): a recusa clara, não 500", async () => {
    mockErroNoDelete = Object.assign(new Error("The DELETE statement conflicted with the REFERENCE constraint \"FK_FinCentrosCusto_Departamento\"."), { number: 547 });
    const audit = require("../auditoria").registrarAuditoria;
    audit.mockClear();
    try {
      const r = await chamar("cargosMinisteriais", { metodo: "DELETE", tk: GERAL(["pessoas"]), id: "6" });
      expect(r.status).toBe(200);
      expect(r.body).toEqual({ sucesso: false, mensagem: "Não é possível excluir: registro em uso. Desative em vez de excluir." });
      expect(audit).not.toHaveBeenCalled();
    } finally { mockErroNoDelete = null; }
  });
  test("outro erro do banco ao excluir não é escondido", async () => {
    mockErroNoDelete = Object.assign(new Error("deadlock"), { number: 1205 });
    try {
      await expect(chamar("cargosMinisteriais", { metodo: "DELETE", tk: GERAL(["pessoas"]), id: "6" })).rejects.toThrow("deadlock");
    } finally { mockErroNoDelete = null; }
  });
});
