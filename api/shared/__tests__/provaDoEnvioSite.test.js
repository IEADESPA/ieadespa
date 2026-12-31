// O bilhete do envio do "Quero me cadastrar" (#338, 30/12/2026): emitido pelo site a cada abertura do formulário, vale um envio só, e a conta que o
// aparelho faz enquanto a pessoa preenche (site/public/cadastro-conta.js, a de verdade, rodada aqui).
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const prova = require("../../../site/api/src/lib/provaDoEnvio.js");

const CONTA = fs.readFileSync(path.join(__dirname, "../../../site/public/cadastro-conta.js"), "utf8");
// o arquivo do Worker num mundo à parte, como no navegador
function contar(pedido) {
  let saida;
  const mundo = { self: { postMessage: (v) => { saida = v; } }, Uint32Array, Uint8Array };
  vm.runInNewContext(CONTA, mundo);
  mundo.self.onmessage({ data: pedido });
  return saida && Array.from(saida);
}
const T0 = Date.UTC(2026, 11, 30, 12);
const MAIS = (ms) => T0 + ms;
beforeEach(() => { process.env.CHAVE_SITE_SISTEMA = "chave-de-teste"; });
const novo = (alvo = "producao") => prova.emitir(alvo, T0);

describe("o bilhete", () => {
  test("cada um é diferente e traz um identificador de envio de 32 letras", () => {
    const a = novo(), b = novo();
    expect(a.texto).not.toBe(b.texto);
    const r = prova.conferir({ bilhete: a.texto, conta: contar(a), alvo: "producao" }, MAIS(60000));
    expect(r).toEqual({ ok: true, envioId: expect.stringMatching(/^[0-9a-f]{32}$/), semConta: false });
    // o mesmo bilhete é sempre o mesmo envio: repetido, o sistema não grava de novo
    expect(prova.conferir({ bilhete: a.texto, conta: contar(a), alvo: "producao" }, MAIS(90000)).envioId).toBe(r.envioId);
  });
  test("a página espera mais do que o servidor exige", () => { expect(novo().esperaMs).toBeGreaterThan(prova.IDADE_MIN_MS); });
  test("cedo demais, velho demais, de outro ambiente, mexido ou de outra chave: não vale", () => {
    const a = novo(), conta = contar(a), vale = (bilhete, agora = MAIS(60000), alvo = "producao") => prova.conferir({ bilhete, conta, alvo }, agora).ok;
    expect(vale(a.texto)).toBe(true);
    expect(vale(a.texto, MAIS(prova.IDADE_MIN_MS))).toBe(true);
    expect(vale(a.texto, MAIS(prova.IDADE_MIN_MS - 1))).toBe(false);
    expect(vale(a.texto, MAIS(prova.VALIDADE_MS))).toBe(true);
    expect(vale(a.texto, MAIS(prova.VALIDADE_MS + 1))).toBe(false);
    expect(vale(a.texto, MAIS(60000), "homologacao")).toBe(false);
    const [id, em, selo] = a.texto.split(".");
    for (const t of [`${"0".repeat(32)}.${em}.${selo}`, `${id}.${(parseInt(em, 36) + 1).toString(36)}.${selo}`, `${id}.${em}.${"0".repeat(32)}`, `${id}.${em}`, `${a.texto}.x`, `${a.texto}0`,
      a.texto.toUpperCase(), "", null, undefined, 1, {}, [a.texto], "x".repeat(5000)]) expect([t, vale(t)]).toEqual([t, false]);
    process.env.CHAVE_SITE_SISTEMA = "outra";
    expect(vale(a.texto)).toBe(false);
  });
  test("o segredo não aparece no bilhete", () => { expect(JSON.stringify(novo())).not.toContain("chave-de-teste"); });
});

describe("a conta", () => {
  const com = (a, conta) => prova.conferir({ bilhete: a.texto, conta, alvo: "producao" }, MAIS(60000));
  test("sem a conta (celular antigo, navegador sem apoio), o bilhete vale e o envio sai marcado", () => {
    for (const conta of [undefined, null]) expect(com(novo(), conta)).toMatchObject({ ok: true, semConta: true });
  });
  test("a conta de outro bilhete, incompleta, repetida ou estranha não vale", () => {
    const a = novo(), certa = contar(a);
    expect(com(a, certa)).toMatchObject({ ok: true, semConta: false });
    for (const conta of [contar(novo()), certa.slice(1), [...certa, 1], Array(certa.length).fill(certa[0]), certa.map(String), [...certa.slice(1), -1], [...certa.slice(1), 1.5], [], {}, "x", 0, false]) {
      expect([conta, com(a, conta).ok]).toEqual([conta, false]);
    }
  });
  test("a conta do navegador é a SHA-256 de verdade, e cabe em poucos segundos num celular simples", () => {
    const a = novo(), t = Date.now(), conta = contar(a);
    expect(conta).toHaveLength(a.partes);
    expect(Date.now() - t).toBeLessThan(5000);
    const media = conta.reduce((s, n) => s + n, 0);
    expect(media).toBeLessThan(a.partes * 2 ** a.bits * 4);
  });
});
