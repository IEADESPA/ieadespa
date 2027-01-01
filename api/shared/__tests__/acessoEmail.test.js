// O ACESSO POR E-MAIL (issue #356, 31/12/2026): as regras puras (shared/acessoEmail.js) e as portas das rotas. O banco de verdade, os ataques e as corridas estão
// em tools/e2e-localdb/e2e-356-acesso-por-email.js.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-do-acesso-por-email-0123456789";
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({})), sql: new Proxy({}, { get: () => () => undefined }) }));
jest.mock("../acessoEmailDb", () => ({ FILA: "acessos", lerBotao: jest.fn(), gastarBotao: jest.fn(), pedir: jest.fn(), formulario: jest.fn(), mandar: jest.fn(async () => ({ enviados: [], falharam: [], deixaram: [] })) }));
jest.mock("../comunicacaoFilaMarca", () => ({ lerGuardada: jest.fn(), gravar: jest.fn(async () => true) }));
jest.mock("../comunicacaoDb", () => ({ processarFila: jest.fn(async () => ({ push: { aceitos: 0 }, email: { aceitos: 0, cota: 0, adiados: 0 }, pendentes: 0 })) }));
const fs = require("fs");
const path = require("path");
const A = require("../acessoEmail");
const auth = require("../auth");
const db = require("../acessoEmailDb");
const marca = require("../comunicacaoFilaMarca");
const comunicados = require("../comunicacaoDb");
const { lerTetos } = require("../codigoAcesso");

const ctx = () => ({ bindingData: {}, log: Object.assign(() => { }, { error() { }, info() { }, warn() { } }) });
let ip = 1;
const chamar = async (rota, { metodo = "POST", corpo = {}, token, headers = {}, query = {} } = {}) => {
  const c = ctx();
  await require(`../../${rota}/index.js`)(c, { method: metodo, query, body: corpo, headers: { "x-forwarded-for": `177.40.0.${ip++}:5000, 40.70.146.136:6000`, ...(token ? { "x-auth-token": token } : {}), ...headers } });
  return c.res;
};
beforeEach(() => { for (const f of [...Object.values(db), ...Object.values(marca), comunicados.processarFila]) if (f.mockClear) f.mockClear(); });

describe("o número do botão", () => {
  test("32 bytes sorteados, diferentes a cada envio; o banco recebe só o hash", () => {
    const t = A.gerarToken();
    expect(Buffer.from(t, "base64url")).toHaveLength(32);
    expect(A.tokenBemFeito(t)).toBe(true);
    expect(A.gerarToken()).not.toBe(t);
    expect(A.hashDoToken(t)).toMatch(/^[0-9a-f]{64}$/);
  });
  test("o que não é um número nosso nem chega ao banco", () => {
    for (const x of [null, undefined, 1, "", "abc", ["a"], {}, "x".repeat(42), "x".repeat(44), `${"x".repeat(42)}'`, `${"x".repeat(43)}\n`]) expect(A.tokenBemFeito(x)).toBe(false);
  });
  test("vai depois do #: o navegador não manda essa parte a servidor nenhum", () => {
    const u = new URL(A.enderecoDoAcesso("abc"));
    expect([u.pathname, u.search, u.hash]).toEqual(["/", "", "#acesso=abc"]);
  });
});

describe("o e-mail", () => {
  const m = A.montarEmail({ nome: "Sueli <b>Teste</b> Rocha", matricula: 4104, token: "T".repeat(43), ate: new Date("2027-01-08T02:00:00Z") });
  test("a matrícula, o botão, a validade (no dia de Belém) e nenhuma senha escrita", () => {
    for (const x of [m.texto, m.html]) {
      expect(x).toContain("4104");
      expect(x).toContain(`#acesso=${"T".repeat(43)}`);
      expect(x).toContain("07/01/2027");
      expect(x).not.toMatch(/a sua senha é|senha provisória/i);
    }
  });
  test("o nome da ficha não vira HTML, e não há imagem para o programa de e-mail bloquear", () => {
    expect(A.montarEmail({ nome: "<img/src=x>", matricula: 1, token: "x", ate: new Date() }).html).not.toMatch(/<img/i);
    expect(m.html).not.toMatch(/<img|<script/i);
  });
  test("na tela, o e-mail aparece encurtado", () => {
    expect(A.emailCurto("sueli.rocha@exemplo.com")).toBe("sue•••@exemplo.com");
    expect(A.emailCurto(null)).toBeNull();
  });
});

describe("os limites", () => {
  test("o acesso deixa livre a parte do \"Esqueci a senha\" no minuto, e fica abaixo do teto por hora dos comunicados", async () => {
    const esqueci = await lerTetos({ request: () => ({ input() { return this; }, query: async () => ({ recordset: [] }) }) });
    expect(A.POR_MINUTO + esqueci.porMinuto).toBeLessThanOrEqual(30);
    expect(A.POR_HORA).toBeLessThan(60);
  });
});

describe("AuthAcesso (o botão aberto)", () => {
  test("diz de quem é, sem sessão, e não gasta", async () => {
    db.lerBotao.mockResolvedValue({ membroId: 4104, nome: "Sueli Teste" });
    const r = await chamar("AuthAcesso", { corpo: { acesso: "x" } });
    expect(r.body).toEqual({ sucesso: true, criarSenha: "ACESSO", matricula: 4104, nome: "Sueli Teste" });
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(db.gastarBotao).not.toHaveBeenCalled();
  });
  test("o que não vale recebe sempre a mesma frase, e o freio é por conexão", async () => {
    db.lerBotao.mockResolvedValue(null);
    const respostas = [];
    for (const corpo of [{}, null, [], { acesso: 1 }, { acesso: "x" }]) respostas.push(JSON.stringify((await chamar("AuthAcesso", { corpo })).body));
    expect(new Set(respostas).size).toBe(1);
    let ultimo;
    for (let i = 0; i < 31; i++) ultimo = await chamar("AuthAcesso", { headers: { "x-forwarded-for": "177.41.1.1:5000, 40.70.146.136:6000" } });
    expect(ultimo.status).toBe(429);
  });
});

describe("AcessoPorEmail (a secretaria)", () => {
  const sessao = (permissoes) => auth.reassinarSessao({ membroId: 9, nome: "S", nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes, termosPendentes: [], via: "SENHA" });
  test("sem sessão 401; quem só vê, ou não tem a permissão, 403, no GET e no POST, sem tocar o banco", async () => {
    for (const metodo of ["GET", "POST"]) {
      expect((await chamar("AcessoPorEmail", { metodo })).status).toBe(401);
      for (const p of [["pessoas_ver"], ["financeiro"], []]) expect((await chamar("AcessoPorEmail", { metodo, token: sessao(p) })).status).toBe(403);
    }
    expect(db.pedir).not.toHaveBeenCalled();
    expect(db.formulario).not.toHaveBeenCalled();
  });
  test("o GET só mostra; o POST pede; a recusa mantém o código dela", async () => {
    db.formulario.mockResolvedValue({ sucesso: true, pessoas: [] });
    expect((await chamar("AcessoPorEmail", { metodo: "GET", query: { ids: "1" }, token: sessao(["pessoas"]) })).status).toBe(200);
    expect(db.pedir).not.toHaveBeenCalled();
    db.pedir.mockResolvedValue({ erro: { status: 403, body: { sucesso: false, mensagem: "Fora do seu escopo de atuação." } } });
    expect((await chamar("AcessoPorEmail", { corpo: { matriculas: [1] }, token: sessao(["pessoas"]) })).status).toBe(403);
  });
});

describe("a rotina de 15 minutos (ComunicacaoFila)", () => {
  process.env.CRON_SECRET = "segredo-do-teste";
  const rodada = (h = {}) => chamar("ComunicacaoFila", { headers: { "x-cron-secret": "segredo-do-teste", ...h } });
  const pendente = { "x-somente-se-pendente": "1" };
  test("só acesso na fila: abre o banco; as duas vazias: não abre", async () => {
    marca.lerGuardada.mockImplementation(async (fila) => (fila === "acessos" ? { pendentes: 3 } : { pendentes: 0 }));
    await rodada(pendente);
    expect(db.mandar).toHaveBeenCalledTimes(1);
    marca.lerGuardada.mockResolvedValue({ pendentes: 0 });
    expect((await rodada(pendente)).body).toEqual({ sucesso: true, ocioso: true });
    expect(db.mandar).toHaveBeenCalledTimes(1);
  });
  test("de madrugada, só o aviso do sistema: o acesso espera a manhã", async () => {
    marca.lerGuardada.mockResolvedValue({ pendentes: 9, sistema: 2 });
    await rodada({ "x-somente-sistema": "1" });
    expect(db.mandar).not.toHaveBeenCalled();
    expect(comunicados.processarFila).toHaveBeenCalledTimes(1);
  });
  test("o que os acessos mandaram sai da conta dos comunicados na mesma rodada", async () => {
    db.mandar.mockResolvedValueOnce({ enviados: [1, 2, 3], falharam: [], deixaram: [] });
    await rodada();
    expect(comunicados.processarFila.mock.calls[0][1]).toEqual({ somenteSistema: false, maxEmails: 17 });
  });
  test("a falha dos acessos não segura os comunicados, e a rotina responde 500 (fica vermelha)", async () => {
    db.mandar.mockRejectedValueOnce(new Error("x"));
    const r = await rodada();
    expect(comunicados.processarFila).toHaveBeenCalledTimes(1);
    expect([r.status, r.body.sucesso]).toEqual([500, false]);
    expect(marca.gravar).toHaveBeenCalledWith(null, 0, { fila: "acessos" });
  });
});

test("cada fila tem a sua marca no Storage", () => {
  const real = jest.requireActual("../comunicacaoFilaMarca");
  expect(real.nomeDoBlob("acessos")).toMatch(/^comunicacao\/acessos-/);
  expect(real.nomeDoBlob()).toMatch(/^comunicacao\/fila-/);
});

test("o número do botão nunca vai a registro: nenhum log, trilha ou endereço de rota o recebe", () => {
  const ler = (p) => fs.readFileSync(path.join(__dirname, "..", "..", p), "utf8");
  for (const p of ["shared/acessoEmailDb.js", "AuthAcesso/index.js", "AuthCriarSenha/index.js", "AcessoPorEmail/index.js"]) {
    for (const l of ler(p).split("\n").filter((x) => /console\.|\blog\b|registrarAuditoria|registroId/.test(x))) expect(l).not.toMatch(/token|corpo\.acesso|hashDoToken/i);
  }
  for (const p of ["AuthAcesso", "AcessoPorEmail"]) expect(JSON.parse(ler(`${p}/function.json`)).bindings[0].route).not.toContain("{");
});
