// FASE 10, módulo 3 (Estrutura), r37-endereco (aprovada em 08/12/2026) — as regras puras do ponto de culto que muda ou para:
// a casa de antes ("Antes: na casa da irmã Lúcia. Mudou de casa em janeiro.") e o "Encerrar este ponto" com a data "A partir de".
const P = require("../estruturaPontos");

describe("encerrar o ponto: a data \"A partir de\" (o primeiro dia sem o ponto)", () => {
  const hoje = "2027-02-01";
  test("hoje: na hora; depois: marcado para a data; sem data: desmarca", () => {
    expect(P.validarEncerramento({ pontoId: 5, desde: "2027-03-01" }, hoje)).toEqual({ pontoId: 5, desde: "2027-03-01", naHora: false });
    expect(P.validarEncerramento({ pontoId: 5, desde: hoje }, hoje)).toEqual({ pontoId: 5, desde: hoje, naHora: true });
    expect(P.validarEncerramento({ pontoId: 5, desde: null }, hoje)).toEqual({ pontoId: 5, desmarcar: true });
  });
  test("antes de hoje e mais de um ano à frente: não", () => {
    expect(P.validarEncerramento({ pontoId: 5, desde: "2027-01-31" }, hoje).erro).toBe("A data não pode ser antes de hoje.");
    expect(P.validarEncerramento({ pontoId: 5, desde: "2028-02-02" }, hoje).erro).toBe("Marque até um ano à frente.");
    expect(P.validarEncerramento({ pontoId: 5, desde: "2028-02-01" }, hoje)).toEqual({ pontoId: 5, desde: "2028-02-01", naHora: false });
  });
  test("lixo não passa (o ponto, a data e o corpo)", () => {
    for (const pontoId of ["5", 0, -1, 1.5, 2147483648, null, undefined, {}, [5]]) {
      expect([pontoId, P.validarEncerramento({ pontoId, desde: hoje }, hoje).erro]).toEqual([pontoId, "Pedido inválido."]);
    }
    for (const desde of ["01/03/2027", "2027-02-30", "2027-2-15", 20270301, {}, [], "", "2027-03-01T00:00:00Z", undefined]) {
      expect([desde, P.validarEncerramento({ pontoId: 5, desde }, hoje).erro]).toEqual([desde, "Escolha a data em que o ponto para."]);
    }
    for (const corpo of [null, undefined, "x", 5, []]) expect(P.validarEncerramento(corpo, hoje).erro).toBe("Pedido inválido.");
  });
});

describe("a casa de antes do ponto (só a última; a liderança vê)", () => {
  test("a casa mudou: a de antes fica, com o dia", () => {
    expect(P.casaDeAntes("Rua das Flores, 9 · casa da irmã Lúcia", "Rua do Cedro, 25 · casa do irmão Jair", "2027-01-10"))
      .toEqual({ enderecoAntes: "Rua das Flores, 9 · casa da irmã Lúcia", enderecoMudouEm: "2027-01-10" });
    expect(P.casaDeAntes("Rua das Flores, 9", null, "2027-01-10")).toEqual({ enderecoAntes: "Rua das Flores, 9", enderecoMudouEm: "2027-01-10" });
  });
  test("a mesma casa (sem diferença de espaço e de maiúscula) e a primeira casa escrita: nada muda", () => {
    expect(P.casaDeAntes("Rua das Flores, 9", "  rua das flores,  9 ", "2027-01-10")).toBeNull();
    expect(P.casaDeAntes(null, "Rua do Cedro, 25", "2027-01-10")).toBeNull();
    expect(P.casaDeAntes("", "Rua do Cedro, 25", "2027-01-10")).toBeNull();
  });
  test("o texto: o mês, e o ano quando não é o de hoje", () => {
    expect(P.textoDoAntes("na casa da irmã Lúcia", "2027-01-10", "2027-02-01")).toBe("Antes: na casa da irmã Lúcia. Mudou de casa em janeiro.");
    expect(P.textoDoAntes("Rua das Flores, 9.", "2026-11-03", "2027-02-01")).toBe("Antes: Rua das Flores, 9. Mudou de casa em novembro de 2026.");
    expect(P.textoDoAntes(null, "2027-01-10", "2027-02-01")).toBeNull();
    expect(P.textoDoAntes("Rua das Flores, 9", null, "2027-02-01")).toBe("Antes: Rua das Flores, 9.");
  });
});
