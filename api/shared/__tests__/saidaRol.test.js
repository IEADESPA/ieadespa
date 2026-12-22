// shared/saidaRol.js (FASE 10, Membros, missão B, fatia 1: o membro sai) — as partes puras. A transação é provada contra o SQL Server de verdade no
// tools/e2e-localdb/e2e-106-saida-do-membro.js (a prévia, as recusas sem gravar, as linhas, a vacância, a segunda vez, o arrolamento).
jest.mock("../db", () => ({ getPool: async () => ({}), sql: new Proxy({}, { get: () => () => undefined }) }));
const { papelDaCarta, rotuloDaSituacao, mascararEmail, filhosPedidos, sairDoRol, MENSAGENS } = require("../saidaRol");

describe("o papel de cada carta na lista (r31, as cartas prontas)", () => {
  test("a sua, a filha, o filho; sem o sexo na ficha, as duas formas", () => {
    expect(papelDaCarta({ titular: true, sexo: "F" })).toBe("a sua");
    expect(papelDaCarta({ titular: false, sexo: "F" })).toBe("a filha");
    expect(papelDaCarta({ titular: false, sexo: "M" })).toBe("o filho");
    expect(papelDaCarta({ titular: false, sexo: null })).toBe("o(a) filho(a)");
  });
});

describe("a situação curta da lista", () => {
  test("em comunhão, congregado ou congregada, em observação, cadastro em atualização", () => {
    expect(rotuloDaSituacao({ codigo: "COMUNHAO" }, "M")).toBe("membro em comunhão");
    expect(rotuloDaSituacao({ codigo: "PAZ" }, "F")).toBe("congregada");
    expect(rotuloDaSituacao({ codigo: "PAZ" }, "M")).toBe("congregado");
    expect(rotuloDaSituacao({ codigo: "PAZ" }, null)).toBe("congregado(a)");
    expect(rotuloDaSituacao({ codigo: "OBSERVACAO" }, "M")).toBe("em observação");
    expect(rotuloDaSituacao({ codigo: "ARROLAMENTO" }, "F")).toBe("cadastro em atualização");
    expect(rotuloDaSituacao(null, "F")).toBe("");
  });
});

describe("o e-mail mascarado (\"Mandamos as 3 cartas também para c••••••@gmail.com\")", () => {
  test("a primeira letra, até 6 pontos e o domínio", () => {
    expect(mascararEmail("carlos.moreira@exemplo.org")).toBe("c••••••@exemplo.org");
    expect(mascararEmail("ab@exemplo.org")).toBe("a•@exemplo.org");
    expect(mascararEmail("a@exemplo.org")).toBe("a•@exemplo.org");
  });
  test("sem e-mail, ou um texto que não é e-mail: nada", () => {
    for (const v of [null, undefined, "", "sem arroba", "a@b@c", 42, {}]) expect(mascararEmail(v)).toBeNull();
  });
});

describe("a lista dos filhos pedida", () => {
  test("vazia, ausente ou de matrículas: a lista de números", () => {
    expect(filhosPedidos(undefined)).toEqual([]);
    expect(filhosPedidos(null)).toEqual([]);
    expect(filhosPedidos([])).toEqual([]);
    expect(filhosPedidos([12, "34"])).toEqual([12, 34]);
  });
  test("lixo, repetida ou grande demais: null (a mesma recusa do filho de fora da lista)", () => {
    for (const v of ["12", 12, {}, [0], [-1], [1.5], ["0x10"], ["1e1"], [" 5"], ["05"], [2 ** 40], [12, 12], [true], [[1]], new Array(21).fill(1).map((_, i) => i + 1)]) {
      expect(filhosPedidos(v)).toBeNull();
    }
  });
});

describe("as recusas antes do banco", () => {
  test("o destino que não é cidade e estado: recusa sem abrir a transação", async () => {
    const r = await sairDoRol({}, { membroId: 10, destino: "Igreja do Bairro Novo", dia: "2026-12-02" });
    expect(r).toMatchObject({ ok: false, motivo: "DESTINO" });
  });
  test("o filho em lixo, ou o próprio titular na lista de filhos: a recusa do filho", async () => {
    for (const filhos of ["x", [10], [11, 11]]) {
      const r = await sairDoRol({}, { membroId: 10, filhos, destino: "", dia: "2026-12-02" });
      expect(r).toEqual({ ok: false, motivo: "FILHO", mensagem: MENSAGENS.FILHO });
    }
  });
});
