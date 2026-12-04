// #113 (04/12/2026) — as congregações onde quem está logado cadastra gente: GET /api/pessoas?lista=congregacoes. Antes, o "Cadastrar pessoa" e o "Cadastro
// rápido" tiravam a lista do resumo do painel (?resumo=1), que só conta quem já está no rol: a congregação vazia não aparecia, e o nível local dela não tinha
// como cadastrar a primeira pessoa (achado T1 da conferência #106). Agora a lista vem do catálogo das congregações ativas, cortada pelo escopo da permissão
// "pessoas" com a MESMA regra do POST /api/pessoas (a congregação inteira: a tela não escolhe Extensão da Tenda).
// #114 (04/12/2026): a mesma resposta diz se as matrículas novas já começaram (a importação do sistema pago concluída, shared/matriculaNova.js), para as duas
// telas avisarem AO ABRIR, e não só na recusa ao salvar.
// O banco é simulado pelo TEXTO da consulta; contra o SQL Server de verdade, o roteiro tools/e2e-localdb/e2e-107-pendencias-membros.js.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => ({
  getPool: async () => ({ request: () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return typeof valor === "function" ? valor(inputs) : valor;
    return { recordset: [], recordsets: [[]], rowsAffected: [0] };
  } }; return r; } }),
  sql: new Proxy({}, { get: () => () => undefined })
}));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => {}) }));
jest.mock("../vacancia", () => ({ encerrarVinculos: jest.fn(async () => {}) }));
jest.mock("../storage", () => ({ urlComSas: (u) => u, urlDocumentoComSas: (u) => u, salvarFoto: jest.fn(), salvarDocumento: jest.fn() }));

const auth = require("../auth");
const hPessoas = require("../../GestaoPessoas/index.js");

// o catálogo das ativas (o mesmo das transferências): a "Vila Nova" não tem ninguém no rol — e a lista não pergunta ao rol
const ATIVAS = [
  { CongregacaoId: 1, Nome: "Central", AreaNome: "Área 1" },
  { CongregacaoId: 2, Nome: "Vila Nova", AreaNome: "Área 1" },
  { CongregacaoId: 3, Nome: "Jardim", AreaNome: null }
];
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
const tokenDe = (extra) => auth.reassinarSessao({ membroId: 5, via: "SENHA", permissoes: ["pessoas"], escopoCongregacoes: [], termosPendentes: [], ...extra });
async function pedir(token, query = { lista: "congregacoes" }) {
  const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  const headers = { "x-forwarded-for": "177.40.1.2:5000, 40.70.146.136:6000" };
  if (token) headers["x-auth-token"] = token;
  await hPessoas(context, { method: "GET", query, body: {}, headers });
  return context.res;
}
const nomes = (r) => (r.body.congregacoes || []).map((c) => c.nome);

beforeEach(() => {
  mockRegras = []; mockConsultas = [];
  quando(/FROM Congregacoes c LEFT JOIN Areas a ON a\.AreaId = c\.AreaId WHERE c\.Ativa = 1/, { recordset: ATIVAS });
  quando(/SELECT CongregacaoId, Nome FROM Congregacoes/, { recordset: ATIVAS });
  quando(/FROM ImportacoesMembros WHERE Situacao = N'CONCLUIDA'/, { recordset: [{ liberadas: 1 }] });
});

describe("GET /api/pessoas?lista=congregacoes: as congregações onde quem está logado cadastra", () => {
  test("o local de uma congregação SEM NINGUÉM no rol recebe a congregação dele (a lista não vem do rol)", async () => {
    const r = await pedir(tokenDe({ nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] }));
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ sucesso: true, congregacoes: [{ congregacaoId: 2, nome: "Vila Nova", areaNome: "Área 1" }], matriculasLiberadas: true });
    expect(rodou(/MembroReferencia/)).toHaveLength(0);
  });
  test("a área vê todas as congregações dela, com ou sem gente", async () => {
    const r = await pedir(tokenDe({ nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Jardim"] }));
    expect(nomes(r)).toEqual(["Vila Nova", "Jardim"]);
  });
  test("a Geral vê todas as ativas", async () => {
    const r = await pedir(tokenDe({ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }));
    expect(nomes(r)).toEqual(["Central", "Vila Nova", "Jardim"]);
  });
  test("só as ativas: a consulta é a do catálogo das ativas (a inativa não recebe ninguém)", async () => {
    await pedir(tokenDe({ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }));
    const catalogo = rodou(/FROM Congregacoes c/);
    expect(catalogo).toHaveLength(1);
    expect(catalogo[0].sql).toMatch(/WHERE c\.Ativa = 1/);
  });
  test("o nome no escopo é o nome exato (a mesma comparação do POST): \"vila nova\" minúsculo não alcança a Vila Nova", async () => {
    const r = await pedir(tokenDe({ nivel: "CONGREGACAO", escopoCongregacoes: ["vila nova"] }));
    expect(r.body).toEqual({ sucesso: true, congregacoes: [], matriculasLiberadas: true });
  });
  test("a concessão presa a uma Extensão da Tenda não cadastra pela tela (a tela não escolhe Extensão: o POST recusaria)", async () => {
    const r = await pedir(tokenDe({ nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], escopoExtensaoNome: "Tenda Norte" }));
    expect(r.body).toEqual({ sucesso: true, congregacoes: [], matriculasLiberadas: true });
  });
  test("várias concessões de \"pessoas\": a união das congregações inteiras", async () => {
    const token = auth.reassinarSessao({ membroId: 5, via: "SENHA", termosPendentes: [], concessoes: [
      { origem: "PROPRIA", permissoes: ["pessoas"], nivel: "CONGREGACAO", escopoCongregacoes: ["Jardim"] },
      { origem: "DELEGACAO", permissoes: ["pessoas"], nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], escopoExtensaoNome: "Tenda Norte" },
      { origem: "DELEGACAO", permissoes: ["financeiro"], nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] }
    ] });
    const r = await pedir(token);
    expect(nomes(r)).toEqual(["Jardim"]);
  });
  test("a resposta não fica guardada no navegador e não leva nada além do nome, do número e da área", async () => {
    const r = await pedir(tokenDe({ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }));
    expect(r.headers).toMatchObject({ "Cache-Control": "no-store" });
    for (const c of r.body.congregacoes) expect(Object.keys(c).sort()).toEqual(["areaNome", "congregacaoId", "nome"]);
  });
  test("sem sessão: 401; sem a permissão \"pessoas\": 403 (e nenhuma consulta)", async () => {
    expect((await pedir(null)).status).toBe(401);
    const sem = await pedir(auth.reassinarSessao({ membroId: 5, via: "SENHA", permissoes: ["financeiro"], escopoCongregacoes: "TODAS", nivel: "GLOBAL", termosPendentes: [] }));
    expect(sem.status).toBe(403);
    expect(rodou(/Congregacoes/)).toHaveLength(0);
  });
  test("a lista de pessoas de sempre (sem ?lista) não muda: não lê o catálogo das ativas", async () => {
    await pedir(tokenDe({ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }), {});
    expect(rodou(/WHERE c\.Ativa = 1/)).toHaveLength(0);
    expect(rodou(/FROM MembroReferencia m/).length).toBeGreaterThan(0);
  });
  // #114: as matrículas novas (a trava de 23/11/2026) — a mesma consulta da recusa ao salvar, sem pessoa nenhuma
  test("antes da importação concluída: matriculasLiberadas false (a tela avisa ao abrir)", async () => {
    mockRegras = mockRegras.filter(([p]) => !/ImportacoesMembros/.test(p.source));
    quando(/FROM ImportacoesMembros WHERE Situacao = N'CONCLUIDA'/, { recordset: [{ liberadas: 0 }] });
    for (const sessao of [{ nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] }, { nivel: "GLOBAL", escopoCongregacoes: "TODAS" }]) {
      const r = await pedir(tokenDe(sessao));
      expect(r.status).toBe(200);
      expect(r.body.matriculasLiberadas).toBe(false);
      expect(r.body.congregacoes.length).toBeGreaterThan(0);   // a lista vem do mesmo jeito: só o aviso muda
    }
  });
  test("depois da importação concluída: matriculasLiberadas true (o aviso some)", async () => {
    const r = await pedir(tokenDe({ nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Jardim"] }));
    expect(r.body.matriculasLiberadas).toBe(true);
    const consulta = rodou(/ImportacoesMembros/);
    expect(consulta).toHaveLength(1);
    expect(consulta[0].sql).toMatch(/Situacao = N'CONCLUIDA'/);
    expect(consulta[0].sql).not.toMatch(/MembroReferencia/);
  });
  test("sem resposta do banco sobre a importação: travada (falha fechada, como na recusa ao salvar)", async () => {
    mockRegras = mockRegras.filter(([p]) => !/ImportacoesMembros/.test(p.source));
    const r = await pedir(tokenDe({ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }));
    expect(r.body.matriculasLiberadas).toBe(false);
  });
  test("sem sessão ou sem a permissão: nem a lista nem a situação da importação (e a consulta não roda)", async () => {
    const sem = await pedir(auth.reassinarSessao({ membroId: 5, via: "SENHA", permissoes: ["financeiro"], escopoCongregacoes: "TODAS", nivel: "GLOBAL", termosPendentes: [] }));
    expect(sem.status).toBe(403);
    expect(sem.body.matriculasLiberadas).toBeUndefined();
    expect((await pedir(null)).body.matriculasLiberadas).toBeUndefined();
    expect(rodou(/ImportacoesMembros/)).toHaveLength(0);
  });
  test("lixo no parâmetro não abre a lista nova (cai na lista de pessoas de sempre)", async () => {
    for (const lixo of ["congregacoes ", "CONGREGACOES", "congregacoes' OR 1=1--", ["congregacoes"]]) {
      mockConsultas = [];
      const r = await pedir(tokenDe({ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }), { lista: lixo });
      expect(r.body && r.body.congregacoes).toBeUndefined();
      expect(rodou(/WHERE c\.Ativa = 1/)).toHaveLength(0);
    }
  });
});

// As duas telas leem a lista da rota nova (pelo ajudante do estado do módulo, que guarda a leitura por entrada no Membros), não do resumo do painel.
// O fonte é lido como texto (o mesmo jeito de importarTela.test.js): o comportamento na tela está nas fotos do par antes × depois e no e2e da rota.
describe("as telas do cadastro tiram as congregações da rota nova, não do resumo do rol", () => {
  const fs = require("fs");
  const path = require("path");
  const FRONT = path.join(__dirname, "..", "..", "..", "front", "src", "membros");
  const ler = (rel) => fs.readFileSync(path.join(FRONT, rel), "utf8");
  test("o ajudante do estado pede /pessoas?lista=congregacoes, guarda por entrada no módulo e esquece ao sair", () => {
    const estado = ler("estado.svelte.ts");
    expect(estado).toMatch(/export function congregacoesDoCadastro\(\)/);
    expect(estado).toMatch(/pedir<[^>]*>\("\/pessoas" \+ qs\(\{ lista: "congregacoes" \}\)\)/);
    const zerar = estado.slice(estado.indexOf("export function zerarModulo"));
    expect(zerar).toMatch(/congsCadastroPromessa = null/);
  });
  // #114: o aviso ao abrir enquanto as matrículas estão travadas; a frase é a mesma da recusa ao salvar (shared/matriculaNova.js)
  test("o ajudante guarda se as matrículas começaram e, enquanto travadas, não guarda a leitura (a importação pode terminar nesta entrada)", () => {
    const estado = ler("estado.svelte.ts");
    const ajudante = estado.slice(estado.indexOf("export function congregacoesDoCadastro"), estado.indexOf("return congsCadastroPromessa;"));
    expect(ajudante).toMatch(/matriculasLiberadas: liberadas/);
    expect(ajudante).toMatch(/const liberadas = r\.dados\.matriculasLiberadas !== false;/);   // a API antiga (sem o campo) não acende o aviso
    expect(ajudante).toMatch(/if \(!liberadas\) congsCadastroPromessa = null;/);
    const { MSG_TRAVADA } = require("../matriculaNova");
    expect(estado).toContain(`titulo: "${MSG_TRAVADA}"`);
  });
  test.each(["telas/Cadastrar.svelte", "telas/CadastroRapido.svelte"])("%s: o aviso das matrículas ao abrir, só enquanto travadas", (arq) => {
    const tela = ler(arq);
    expect(tela).toMatch(/travadas = x\.dados\.matriculasLiberadas === false/);
    expect(tela).toMatch(/\{#if travadas\}<Aviso tom="alerta"><strong>\{MATRICULAS_TRAVADAS\.titulo\}<\/strong> \{MATRICULAS_TRAVADAS\.texto\}<\/Aviso>\{\/if\}/);
    // no começo da tela: antes do formulário
    expect(tela.indexOf("{#if travadas}")).toBeLessThan(tela.indexOf("<form"));
  });
  test.each(["telas/Cadastrar.svelte", "telas/CadastroRapido.svelte"])("%s: a lista vem de congregacoesDoCadastro e não de resumo.congregacoes", (arq) => {
    const tela = ler(arq);
    expect(tela).toMatch(/congregacoesDoCadastro\(\)/);
    expect(tela).not.toMatch(/\.congregacoes \?\? \[\]/);
    expect(tela).not.toMatch(/\/pessoas\?resumo=1/);
    expect(tela).toMatch(/ontentar=\{lerCongregacoes\}/);
  });
});
