// A SENHA PRÓPRIA da pessoa (login novo, issue #120, 03/12/2026): shared/senhaPessoa.js.
// O banco é simulado pelo TEXTO da consulta (cada teste diz o que responder). O que importa aqui:
//  - a regra da senha (8 ou mais, sem o óbvio: sequência, repetida, as mais usadas, a matrícula, a data de nascimento);
//  - o hash preso à pessoa e ao segredo do sistema (a mesma senha de outra matrícula não confere; o texto nunca aparece);
//  - a conferência ÚNICA: a tentativa reservada ANTES de conferir, os 5 erros (canal "SENHA"), a provisória que só serve para criar a senha;
//  - a PASSAGEM de quem ainda não tem a senha própria: a senha velha do cargo vira a senha própria (se for boa) e o PIN só abre a tela de criar.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-a-senha-da-pessoa-0123456789";

let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [0] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  return { getPool: async () => ({ request: () => novaRequisicao() }),
    sql: new Proxy({}, { get: () => () => undefined }) };
});

const auth = require("../auth");
const pin = require("../pinMembro");
const senhas = require("../senhaPessoa");

const poolSimulado = async () => require("../db").getPool();
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
const livre = { EstavaBloqueado: false, Falhas: 1, BloqueadaAgora: false };
const bloqueada = { EstavaBloqueado: true, Falhas: 5, BloqueadaAgora: true };
const ordem = () => mockConsultas.map((c) => (/UPDATE t SET\s+Falhas = CASE/.test(c.sql) ? "reserva" : /SET Falhas = 0/.test(c.sql) ? "zera"
  : /SenhasPessoa WITH \(UPDLOCK/.test(c.sql) ? "grava" : "outra"));

beforeEach(() => { mockRegras = []; mockConsultas = []; });

describe("a regra da senha", () => {
  const regra = (s, extra) => senhas.regraDaSenha(s, { matricula: 20, nascimento: "1985-03-15", ...extra });
  test("pelo menos 8 caracteres e no máximo 200", () => {
    expect(regra("Abc1234")).toMatch(/pelo menos 8/);
    expect(regra("x".repeat(150) + "Yz9!".repeat(13))).toMatch(/até 200/);
    expect(regra("Vila Nova 2026!")).toBeNull();
    expect(regra("ceu azul de abril")).toBeNull();           // sem exigir número nem símbolo
  });
  test("recusa o óbvio: a mesma letra, a sequência, as mais usadas", () => {
    for (const s of ["aaaaaaaa", "11111111", "12345678", "87654321", "abcdefgh", "senha123", "Senha123", "ieadespa", "Jesus123", "password"]) {
      expect([s, regra(s)]).toEqual([s, expect.stringMatching(/fácil de adivinhar/)]);
    }
  });
  test("recusa a matrícula e a data de nascimento da própria pessoa", () => {
    expect(regra("00000020", { matricula: 20 })).toBeNull();     // zeros à esquerda não são a matrícula
    expect(regra("12345020", { matricula: 12345020 })).toMatch(/matrícula/);
    expect(regra("15031985")).toMatch(/nascimento/);
    expect(regra("maria15031985")).toMatch(/nascimento/);
    expect(regra("19850315x")).toMatch(/nascimento/);
    expect(regra("15/03/1985")).toMatch(/nascimento/);
    expect(regra("15031985", { nascimento: null })).toBeNull();
  });
  test("o que não é texto não passa", () => {
    expect(regra(12345678)).toMatch(/pelo menos 8/);
    expect(regra(null)).toMatch(/pelo menos 8/);
  });
});

describe("o hash da senha", () => {
  test("confere a senha certa, recusa a errada e nunca guarda o texto", () => {
    const h = senhas.hashSenha("Vila Nova 2026!", 20);
    expect(h).not.toContain("Vila");
    expect(senhas.verificarSenha("Vila Nova 2026!", 20, h)).toBe(true);
    expect(senhas.verificarSenha("Vila Nova 2026?", 20, h)).toBe(false);
    expect(senhas.verificarSenha("Vila Nova 2026!", 20, null)).toBe(false);
    expect(senhas.verificarSenha("Vila Nova 2026!", 20, "lixo")).toBe(false);
  });
  test("preso à pessoa: o mesmo hash não vale para outra matrícula; duas gravações da mesma senha dão hashes diferentes", () => {
    const h = senhas.hashSenha("Vila Nova 2026!", 20);
    expect(senhas.verificarSenha("Vila Nova 2026!", 21, h)).toBe(false);
    expect(senhas.hashSenha("Vila Nova 2026!", 20)).not.toBe(h);
  });
  test("o custo do scrypt é explícito (N=16384, r=8, p=1: a versão s1) e confere o hash gravado antes, com o padrão do Node", () => {
    const crypto = require("crypto");
    const espia = jest.spyOn(crypto, "scryptSync");
    try {
      senhas.hashSenha("Vila Nova 2026!", 20);
      expect(espia.mock.calls[0][3]).toMatchObject({ N: 16384, r: 8, p: 1 });
    } finally { espia.mockRestore(); }
    // um hash s1 gravado com o padrão do Node (sem as opções) continua conferindo
    const sal = "ab".repeat(16);
    const pepper = require("../segredoSessao").resolverSegredo();
    const antigo = `s1:${sal}:${crypto.scryptSync("Vila Nova 2026!:20", `${sal}:${pepper}`, 64).toString("hex")}`;
    expect(senhas.verificarSenha("Vila Nova 2026!", 20, antigo)).toBe(true);
  });
  test("o acento digitado de dois jeitos (composto ou separado) é a mesma senha", () => {
    const h = senhas.hashSenha("oração da manhã", 20);
    expect(senhas.verificarSenha("oração da manhã".normalize("NFD"), 20, h)).toBe(true);
  });
  test("a senha provisória: 8 letras e números sem os parecidos, digitada com ou sem o traço e em minúsculas", () => {
    for (let i = 0; i < 50; i++) expect(senhas.gerarProvisoria()).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    const p = senhas.gerarProvisoria();
    expect(senhas.formaDaProvisoria(p.toLowerCase().replace("-", " "))).toBe(p.replace("-", ""));
  });
});

describe("conferir: a única conferência da senha", () => {
  const SENHA = "Vila Nova 2026!";
  const registro = (extra = {}) => [{ SenhaHash: senhas.hashSenha(SENHA, 20), Provisoria: false, ProvisoriaExpiraEm: null, ...extra }];

  test("senha certa: a tentativa é reservada antes e zerada depois", async () => {
    quando(/FROM SenhasPessoa/, registro());
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    const r = await senhas.conferir(await poolSimulado(), 20, SENHA);
    expect(r).toEqual({ ok: true });
    expect(ordem().filter((x) => x !== "outra")).toEqual(["reserva", "zera"]);
    expect(rodou(/UPDATE t SET\s+Falhas = CASE/)[0].inputs).toMatchObject({ c: "SENHA", lim: 5 });
  });
  test("senha errada: ERRADA e o contador fica", async () => {
    quando(/FROM SenhasPessoa/, registro());
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    expect(await senhas.conferir(await poolSimulado(), 20, "outra senha qualquer")).toMatchObject({ ok: false, motivo: "ERRADA" });
    expect(rodou(/SET Falhas = 0/)).toHaveLength(0);
  });
  test("pessoa bloqueada: BLOQUEADA, mesmo com a senha certa", async () => {
    quando(/FROM SenhasPessoa/, registro());
    quando(/UPDATE t SET\s+Falhas = CASE/, [bloqueada]);
    expect(await senhas.conferir(await poolSimulado(), 20, SENHA)).toMatchObject({ ok: false, motivo: "BLOQUEADA" });
    expect(rodou(/SET Falhas = 0/)).toHaveLength(0);
  });
  test("a provisória certa só serve para criar a senha; a vencida não abre (nem pelo PIN antigo)", async () => {
    const prov = senhas.gerarProvisoria();
    const hProv = senhas.hashSenha(senhas.formaDaProvisoria(prov), 20);
    quando(/FROM SenhasPessoa/, [{ SenhaHash: hProv, Provisoria: true, ProvisoriaExpiraEm: new Date(Date.now() + 86400000) }]);
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    expect(await senhas.conferir(await poolSimulado(), 20, prov.toLowerCase(), { passagem: true })).toEqual({ ok: true, criarSenha: "PROVISORIA" });

    mockRegras = []; mockConsultas = [];
    quando(/FROM SenhasPessoa/, [{ SenhaHash: hProv, Provisoria: true, ProvisoriaExpiraEm: new Date(Date.now() - 1000) }]);
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    quando(/FROM MembroPins/, [{ PinHash: pin.hashPin("7392", 20), Provisorio: false, ProvisorioExpiraEm: null }]);
    expect(await senhas.conferir(await poolSimulado(), 20, prov, { passagem: true })).toMatchObject({ ok: false, motivo: "ERRADA" });
    expect(await senhas.conferir(await poolSimulado(), 20, "7392", { passagem: true })).toMatchObject({ ok: false, motivo: "ERRADA" });
    expect(rodou(/FROM MembroPins/)).toHaveLength(0);
  });
  test("sem a senha própria e sem a passagem (o termo, a confirmação): SEM_SENHA, gastando o mesmo tempo", async () => {
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    expect(await senhas.conferir(await poolSimulado(), 20, SENHA)).toMatchObject({ ok: false, motivo: "SEM_SENHA" });
    expect(rodou(/FROM Lideranca/)).toHaveLength(0);
  });

  describe("a passagem de quem ainda não tem a senha própria", () => {
    test("a senha velha do cargo, boa: vira a senha própria (gravada de novo, com o hash novo) e o PIN deixa de valer", async () => {
      quando(/FROM Lideranca/, [{ SenhaHash: auth.hashSenha("outra do cargo 1") }, { SenhaHash: auth.hashSenha(SENHA) }]);
      quando(/FROM MembroReferencia/, [{ DataNascimento: "1985-03-15" }]);
      quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
      const r = await senhas.conferir(await poolSimulado(), 20, SENHA, { passagem: true });
      expect(r).toEqual({ ok: true, migrada: true });
      const gravou = rodou(/SenhasPessoa WITH \(UPDLOCK/);
      expect(gravou).toHaveLength(1);
      expect(gravou[0].sql).toMatch(/DELETE FROM MembroPins WHERE MembroId = @m/);
      expect(senhas.verificarSenha(SENHA, 20, gravou[0].inputs.h)).toBe(true);
      expect(gravou[0].inputs.prov).toBe(false);
      expect(ordem().indexOf("reserva")).toBeLessThan(ordem().indexOf("grava"));
    });
    test("a senha velha do cargo, fraca (4 números): certa, mas só abre a tela de criar a senha; nada é gravado", async () => {
      quando(/FROM Lideranca/, [{ SenhaHash: auth.hashSenha("2580") }]);
      quando(/FROM MembroReferencia/, [{ DataNascimento: null }]);
      quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
      expect(await senhas.conferir(await poolSimulado(), 20, "2580", { passagem: true })).toEqual({ ok: true, criarSenha: "FRACA" });
      expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(0);
    });
    test("o PIN certo: só abre a tela de criar a senha; o errado é ERRADA", async () => {
      quando(/FROM MembroPins/, [{ PinHash: pin.hashPin("7392", 20), Provisorio: false, ProvisorioExpiraEm: null }]);
      quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
      expect(await senhas.conferir(await poolSimulado(), 20, "7392", { passagem: true })).toEqual({ ok: true, criarSenha: "PIN" });
      expect(await senhas.conferir(await poolSimulado(), 20, "7393", { passagem: true })).toMatchObject({ ok: false, motivo: "ERRADA" });
    });
    test("quem tem cargo não entra pelo PIN (nem o provisório): o PIN é ignorado, a senha velha do cargo continua valendo", async () => {
      // com a senha velha do cargo: o PIN certo é só uma senha errada (gasta a tentativa como qualquer erro); o PIN nem é lido
      quando(/FROM Lideranca/, [{ SenhaHash: auth.hashSenha(SENHA) }]);
      quando(/FROM MembroPins/, [{ PinHash: pin.hashPin("7392", 20), Provisorio: false, ProvisorioExpiraEm: null }]);
      quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
      expect(await senhas.conferir(await poolSimulado(), 20, "7392", { passagem: true })).toMatchObject({ ok: false, motivo: "ERRADA" });
      expect(rodou(/FROM MembroPins/)).toHaveLength(0);

      // cargo sem senha velha (dado depois do login novo) e com PIN: nada a conferir, a recusa não gasta a tentativa
      mockRegras = []; mockConsultas = [];
      quando(/FROM Lideranca/, [{ SenhaHash: null }]);
      quando(/FROM MembroPins/, [{ PinHash: pin.hashPin("7392", 20), Provisorio: true, ProvisorioExpiraEm: new Date(Date.now() + 86400000) }]);
      quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
      expect(await senhas.conferir(await poolSimulado(), 20, "7392", { passagem: true })).toMatchObject({ ok: false, motivo: "ERRADA" });
      expect(rodou(/FROM MembroPins|UPDATE t SET/)).toHaveLength(0);
    });
    test("o PIN provisório vencido não abre", async () => {
      quando(/FROM MembroPins/, [{ PinHash: pin.hashPin("7392", 20), Provisorio: true, ProvisorioExpiraEm: new Date(Date.now() - 1000) }]);
      quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
      expect(await senhas.conferir(await poolSimulado(), 20, "7392", { passagem: true })).toMatchObject({ ok: false, motivo: "ERRADA" });
    });
    test("sem senha própria, sem senha velha e sem PIN: recusa SEM gastar a tentativa de ninguém", async () => {
      quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
      expect(await senhas.conferir(await poolSimulado(), 20, SENHA, { passagem: true })).toMatchObject({ ok: false, motivo: "ERRADA" });
      expect(rodou(/AcessoTentativas|UPDATE t SET/)).toHaveLength(0);
    });
    test("bloqueada: recusa antes de conferir a senha velha e o PIN", async () => {
      quando(/FROM Lideranca/, [{ SenhaHash: auth.hashSenha(SENHA) }]);
      quando(/UPDATE t SET\s+Falhas = CASE/, [bloqueada]);
      expect(await senhas.conferir(await poolSimulado(), 20, SENHA, { passagem: true })).toMatchObject({ ok: false, motivo: "BLOQUEADA" });
      expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)).toHaveLength(0);
    });
  });
});

describe("gravar a senha", () => {
  test("numa consulta só, travando a linha; zera os erros; a provisória leva quem gerou e o prazo", async () => {
    await senhas.gravarSenha(await poolSimulado(), 20, "Vila Nova 2026!");
    const g = rodou(/SenhasPessoa WITH \(UPDLOCK/);
    expect(g).toHaveLength(1);
    expect(g[0].sql).toMatch(/IF @@ROWCOUNT = 0\s+INSERT INTO SenhasPessoa/);
    // o UPDATE e o INSERT dentro de UMA transação: sem ela, a trava do UPDATE acaba com ele, e dois pedidos juntos (o clique duplo em "Salvar a senha")
    // podiam inserir os dois e um cair com chave duplicada
    expect(g[0].sql).toMatch(/SET XACT_ABORT ON;\s*BEGIN TRAN;[\s\S]*UPDATE SenhasPessoa WITH \(UPDLOCK, SERIALIZABLE\)[\s\S]*INSERT INTO SenhasPessoa[\s\S]*COMMIT;/);
    expect(g[0].inputs).toMatchObject({ m: 20, prov: false, por: null });
    expect(rodou(/SET Falhas = 0/).map((c) => c.inputs.c).sort()).toEqual(["PIN", "SENHA"]);

    mockConsultas = [];
    await senhas.gravarSenha(await poolSimulado(), 20, senhas.formaDaProvisoria("ABCD-EFGH"), { provisoriaPor: 7 });
    expect(rodou(/SenhasPessoa WITH \(UPDLOCK/)[0].inputs).toMatchObject({ m: 20, prov: true, por: 7, dias: 7 });
  });
});
