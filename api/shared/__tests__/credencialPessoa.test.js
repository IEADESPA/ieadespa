// "Confirmar a credencial da pessoa" (a resposta dele de 03/12, F4): UMA função do servidor confere a senha com que a pessoa assina o termo de posse.
// Hoje, a senha é o que ela já usa para entrar: o PIN de 4 números (MembroPins) ou a senha da liderança (Lideranca.SenhaHash). As tentativas contam
// junto com as da entrada (AcessoTentativas, o mesmo canal): a assinatura não vira caminho para adivinhar o PIN.
jest.mock("../pinMembro", () => {
  const real = jest.requireActual("../pinMembro");
  return {
    ...real,
    lerPin: jest.fn(),
    reservarTentativa: jest.fn(),
    limparTentativas: jest.fn(async () => {}),
    verificarPin: jest.fn(),
    conferenciaFalsa: jest.fn()
  };
});
const pinMembro = require("../pinMembro");
const auth = require("../auth");
const { confirmarCredencial } = require("../credencialPessoa");

function poolCom(linhasLideranca) {
  const consultas = [];
  return {
    consultas,
    request() {
      const p = {};
      return {
        input(n, _t, v) { p[n] = v; return this; },
        async query(q) { consultas.push({ q, p: { ...p } }); return { recordset: linhasLideranca }; }
      };
    }
  };
}

beforeEach(() => { jest.clearAllMocks(); });

describe("o PIN (4 números): o que o membro usa para entrar", () => {
  test("certo: reserva a tentativa ANTES de conferir, limpa depois e confirma", async () => {
    pinMembro.lerPin.mockResolvedValue({ pinHash: "h", provisorio: false });
    pinMembro.reservarTentativa.mockResolvedValue({ bloqueado: false, falhas: 1 });
    pinMembro.verificarPin.mockReturnValue(true);
    const r = await confirmarCredencial(poolCom([]), 10, "4821");
    expect(r).toEqual({ ok: true, via: "PIN" });
    expect(pinMembro.reservarTentativa).toHaveBeenCalledWith(expect.anything(), 10, "PIN");
    expect(pinMembro.limparTentativas).toHaveBeenCalledWith(expect.anything(), 10, "PIN");
  });
  test("errado: não limpa (a tentativa fica contada) e responde ERRADA", async () => {
    pinMembro.lerPin.mockResolvedValue({ pinHash: "h", provisorio: false });
    pinMembro.reservarTentativa.mockResolvedValue({ bloqueado: false, falhas: 2 });
    pinMembro.verificarPin.mockReturnValue(false);
    expect(await confirmarCredencial(poolCom([]), 10, "0000")).toEqual({ ok: false, motivo: "ERRADA" });
    expect(pinMembro.limparTentativas).not.toHaveBeenCalled();
  });
  test("bloqueada por muitas tentativas: nem confere", async () => {
    pinMembro.lerPin.mockResolvedValue({ pinHash: "h", provisorio: false });
    pinMembro.reservarTentativa.mockResolvedValue({ bloqueado: true, falhas: 5 });
    expect(await confirmarCredencial(poolCom([]), 10, "4821")).toEqual({ ok: false, motivo: "BLOQUEADA" });
    expect(pinMembro.verificarPin).not.toHaveBeenCalled();
  });
  test("o PIN provisório (que a secretaria conhece) não assina", async () => {
    pinMembro.lerPin.mockResolvedValue({ pinHash: "h", provisorio: true });
    expect(await confirmarCredencial(poolCom([]), 10, "4821")).toEqual({ ok: false, motivo: "PROVISORIO" });
    expect(pinMembro.reservarTentativa).not.toHaveBeenCalled();
  });
});

describe("a senha da liderança: o que a liderança usa para entrar", () => {
  test("certa em uma das linhas da pessoa: confirma, com o canal SENHA e o limite dela", async () => {
    const hash = auth.hashSenha("Senha-de-mentira-1");
    pinMembro.reservarTentativa.mockResolvedValue({ bloqueado: false, falhas: 1 });
    const pool = poolCom([{ SenhaHash: null }, { SenhaHash: hash }]);
    expect(await confirmarCredencial(pool, 20, "Senha-de-mentira-1")).toEqual({ ok: true, via: "SENHA" });
    expect(pinMembro.reservarTentativa).toHaveBeenCalledWith(expect.anything(), 20, "SENHA", pinMembro.LIMITE_FALHAS_SENHA);
    expect(pinMembro.limparTentativas).toHaveBeenCalledWith(expect.anything(), 20, "SENHA");
    expect(pool.consultas[0].p.m).toBe(20);
    expect(pool.consultas[0].q).toMatch(/FROM Lideranca/);
  });
  test("errada: ERRADA, sem limpar", async () => {
    pinMembro.reservarTentativa.mockResolvedValue({ bloqueado: false, falhas: 3 });
    const pool = poolCom([{ SenhaHash: auth.hashSenha("outra-senha-qualquer") }]);
    expect(await confirmarCredencial(pool, 20, "Senha-de-mentira-1")).toEqual({ ok: false, motivo: "ERRADA" });
    expect(pinMembro.limparTentativas).not.toHaveBeenCalled();
  });
  test("bloqueada: nem confere a senha", async () => {
    pinMembro.reservarTentativa.mockResolvedValue({ bloqueado: true, falhas: 10 });
    const pool = poolCom([{ SenhaHash: auth.hashSenha("Senha-de-mentira-1") }]);
    expect(await confirmarCredencial(pool, 20, "Senha-de-mentira-1")).toEqual({ ok: false, motivo: "BLOQUEADA" });
    expect(pinMembro.limparTentativas).not.toHaveBeenCalled();
  });
  test("quem não tem senha da liderança nem PIN: SEM_CREDENCIAL, gastando o mesmo tempo", async () => {
    pinMembro.lerPin.mockResolvedValue(null);
    expect(await confirmarCredencial(poolCom([]), 30, "abcdefgh")).toEqual({ ok: false, motivo: "SEM_CREDENCIAL" });
    expect(await confirmarCredencial(poolCom([]), 30, "1234")).toEqual({ ok: false, motivo: "SEM_CREDENCIAL" });
    expect(pinMembro.conferenciaFalsa).toHaveBeenCalledTimes(2);
  });
});

describe("lixo não chega ao banco", () => {
  test.each([[undefined], [""], [1234], [["1234"]], ["x".repeat(201)]])("%p", async (senha) => {
    const pool = poolCom([]);
    expect(await confirmarCredencial(pool, 10, senha)).toEqual({ ok: false, motivo: "ERRADA" });
    expect(pool.consultas).toHaveLength(0);
    expect(pinMembro.lerPin).not.toHaveBeenCalled();
  });
  test("sem pessoa: ERRADA", async () => {
    expect(await confirmarCredencial(poolCom([]), 0, "1234")).toEqual({ ok: false, motivo: "ERRADA" });
  });
});
