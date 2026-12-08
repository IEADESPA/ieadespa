// "Confirmar a credencial da pessoa" (a resposta dele de 03/12, F4): UMA função do servidor confere a senha com que a pessoa aceita e assina o termo de
// posse. Desde o login novo (#120, a mescla de 04/12), essa senha é a SENHA PRÓPRIA da pessoa (shared/senhaPessoa.js, a mesma da entrada), conferida SEM a
// passagem: o PIN de 4 números e a senha velha do cargo não assinam, a provisória também não, e as tentativas contam junto com as da entrada (o canal SENHA).
jest.mock("../senhaPessoa", () => ({ conferir: jest.fn() }));
const senhaPessoa = require("../senhaPessoa");
const { confirmarCredencial, respostaDaRecusa, MENSAGENS } = require("../credencialPessoa");

const pool = { request() { throw new Error("a credencial não consulta o banco por conta própria"); } };

beforeEach(() => { jest.clearAllMocks(); });

describe("a senha própria (a da entrada) é a que assina", () => {
  test("certa: confirma pela senha, sem a passagem (o PIN e a senha velha do cargo não valem aqui)", async () => {
    senhaPessoa.conferir.mockResolvedValue({ ok: true });
    expect(await confirmarCredencial(pool, 10, "Senha-de-mentira-1")).toEqual({ ok: true, via: "SENHA" });
    expect(senhaPessoa.conferir).toHaveBeenCalledWith(pool, 10, "Senha-de-mentira-1");
    expect(senhaPessoa.conferir.mock.calls[0][3]).toBeUndefined();
  });
  test("errada: ERRADA (a tentativa fica contada lá dentro)", async () => {
    senhaPessoa.conferir.mockResolvedValue({ ok: false, motivo: "ERRADA", falhas: 2, bloqueadaAgora: false });
    expect(await confirmarCredencial(pool, 10, "outra-qualquer")).toEqual({ ok: false, motivo: "ERRADA" });
  });
  test("bloqueada por muitas tentativas: BLOQUEADA", async () => {
    senhaPessoa.conferir.mockResolvedValue({ ok: false, motivo: "BLOQUEADA", falhas: 5 });
    expect(await confirmarCredencial(pool, 10, "Senha-de-mentira-1")).toEqual({ ok: false, motivo: "BLOQUEADA" });
  });
  test("a senha provisória (que a secretaria conhece) não assina: PROVISORIO", async () => {
    senhaPessoa.conferir.mockResolvedValue({ ok: false, motivo: "PROVISORIA" });
    expect(await confirmarCredencial(pool, 10, "ABCD-2345")).toEqual({ ok: false, motivo: "PROVISORIO" });
  });
  test("quem ainda não criou a senha própria: SEM_CREDENCIAL", async () => {
    senhaPessoa.conferir.mockResolvedValue({ ok: false, motivo: "SEM_SENHA" });
    expect(await confirmarCredencial(pool, 30, "1234")).toEqual({ ok: false, motivo: "SEM_CREDENCIAL" });
  });
  test("uma resposta 'certa, mas crie a sua senha' nunca assina (só existe na passagem da entrada)", async () => {
    senhaPessoa.conferir.mockResolvedValue({ ok: true, criarSenha: "PIN" });
    expect(await confirmarCredencial(pool, 10, "4821")).toEqual({ ok: false, motivo: "SEM_CREDENCIAL" });
  });
});

describe("lixo não chega à conferência", () => {
  test.each([[undefined], [""], [1234], [["1234"]], ["x".repeat(201)]])("%p", async (senha) => {
    expect(await confirmarCredencial(pool, 10, senha)).toEqual({ ok: false, motivo: "ERRADA" });
    expect(senhaPessoa.conferir).not.toHaveBeenCalled();
  });
  test("sem pessoa: ERRADA", async () => {
    expect(await confirmarCredencial(pool, 0, "Senha-de-mentira-1")).toEqual({ ok: false, motivo: "ERRADA" });
    expect(senhaPessoa.conferir).not.toHaveBeenCalled();
  });
});

describe("a resposta HTTP da recusa", () => {
  test("errada é 422 (a sessão continua); bloqueada é 429; as mensagens falam da senha, não do PIN", () => {
    expect(respostaDaRecusa("ERRADA").status).toBe(422);
    expect(respostaDaRecusa("BLOQUEADA").status).toBe(429);
    expect(respostaDaRecusa("SEM_CREDENCIAL").body.motivo).toBe("SEM_CREDENCIAL");
    for (const m of Object.values(MENSAGENS)) expect(m).not.toMatch(/PIN/);
  });
});
