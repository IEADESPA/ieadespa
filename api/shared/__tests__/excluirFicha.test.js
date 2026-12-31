// Excluir a ficha que não devia ter entrado (#341) e a menor matrícula vaga (#342): as regras puras e o que cada consulta diz. O banco de verdade (as
// corridas, a herança e a menor vaga) está em tools/e2e-localdb/e2e-341-excluir-ficha.js.
const X = require("../excluirFicha");
const matriculaNova = require("../matriculaNova");

describe("a data em que a função some", () => {
  test("vale até 31/01/2027, inclusive, no dia de Brasília", () => {
    expect(X.ATE).toBe("2027-01-31");
    expect(X.valeHoje("2026-12-31")).toBe(true);
    expect(X.valeHoje("2027-01-31")).toBe(true);
    expect(X.valeHoje("2027-02-01")).toBe(false);
  });
});

describe("o pedido", () => {
  test("a lista de matrículas: números inteiros positivos, sem repetir, até o limite", () => {
    expect(X.lerMatriculas([15, 3, 15])).toEqual([3, 15]);
    expect(X.lerMatriculas("15,3")).toEqual([3, 15]);
    for (const ruim of [null, undefined, [], "", {}, [0], [-1], [1.5], ["1 OR 1=1"], "1;2", ["__proto__"], [2147483648], [null]]) expect(X.lerMatriculas(ruim)).toBeNull();
    expect(X.lerMatriculas(Array.from({ length: X.MAXIMO + 1 }, (_, i) => i + 1))).toBeNull();
  });
  test("o motivo é um da lista curta", () => {
    expect(X.MOTIVOS.map((m) => m.chave)).toEqual(["SAIU_ANTES", "FALECEU_ANTES", "NAO_E_MEMBRO"]);
    expect(X.motivoValido("SAIU_ANTES")).toBe(true);
    for (const ruim of ["", "saiu_antes", "constructor", null, 1, {}]) expect(X.motivoValido(ruim)).toBe(false);
  });
});

describe("o que sai junto e o que segura a ficha", () => {
  test("a senha, o PIN, as sessões, a chave, as pendências, a família, os avisos e a carteirinha saem com a ficha", () => {
    for (const [t, c] of [["SenhasPessoa", "MembroId"], ["MembroPins", "MembroId"], ["AcessoTentativas", "MembroId"], ["CodigosAcessoMembro", "MembroId"], ["SessoesAtivas", "MembroId"],
      ["ChavesAcesso", "MembroId"], ["DesafiosWebAuthn", "MembroId"], ["FichasPendencias", "MembroId"], ["FichasPendencias", "OutroMembroId"], ["VinculosFamiliares", "MembroId"],
      ["VinculosFamiliares", "MembroParenteId"], ["Notificacoes", "DestinatarioMembroId"], ["PushInscricoesMembro", "MembroId"], ["CarteirinhasQr", "MembroId"],
      ["CarteirinhasImpressas", "MembroId"], ["CarteirinhasPedidos", "MembroId"]]) expect(X.saiJunto(t, c)).toBe(true);
  });
  test("a linha da importação, que guarda o nome e o número, sai com a ficha (#340)", () => expect(X.saiJunto("ImportacoesMembrosLinhas", "MatriculaFinal")).toBe(true));
  test("o que a pessoa fez para os outros não sai: segura a ficha", () => {
    expect(X.saiJunto("SenhasPessoa", "DefinidaPorMembroId")).toBe(false);
    expect(X.saiJunto("CpfLeituras", "LidoPor")).toBe(false);
    expect(X.recusas([{ t: "CpfLeituras", c: "LidoPor", n: 1 }])).toEqual(["algo que esta pessoa lançou ou registrou no sistema"]);
  });
  test("a recusa diz por quê: o dinheiro, o cargo, o termo, a saída do rol", () => {
    expect(X.recusas([{ t: "FinLancamentos", c: "MembroId", n: 3 }])).toEqual(["dízimo ou oferta lançado"]);
    expect(X.recusas([{ t: "FinDizimosDigitais", c: "MembroId", n: 1 }, { t: "FinLancamentos", c: "MembroId", n: 1 }])).toEqual(["dízimo ou oferta lançado"]);
    expect(X.recusas([{ t: "Lideranca", c: "MembroId", n: 1 }, { t: "EstruturaMandatos", c: "MembroId", n: 1 }])).toEqual(["cargo ou acesso no sistema"]);
    expect(X.recusas([{ t: "TermosAssinados", c: "MembroId", n: 1 }])).toEqual(["termo aceito no sistema"]);
    expect(X.recusas([{ t: "SaidasDoRol", c: "MembroId", n: 1 }])).toEqual(["a saída do rol registrada: o nome e a matrícula ficam no registro"]);
    expect(X.recusas([], { status: "FALECIDO" })).toEqual(["a saída do rol registrada: o nome e a matrícula ficam no registro"]);
    expect(X.recusas([], { status: "ATIVO" })).toEqual([]);
  });
  test("tabela que ninguém classificou segura a ficha, e a sigilosa não é dita pelo nome", () => {
    expect(X.recusas([{ t: "TabelaQueNemExisteAinda", c: "MembroId", n: 1 }])).toEqual(["outro registro no sistema"]);
    expect(X.recusas([{ t: "ProcessosDisciplinares", c: "MembroId", n: 1 }])).toEqual(["outro registro no sistema"]);
    expect(X.recusas([{ t: "Casamentos", c: "MembroId", n: 1 }])).toEqual(["casamentos"]);
    expect(X.recusas([{ t: "constructor", c: "MembroId", n: 1 }])).toEqual(["outro registro no sistema"]);
  });
  test("a contagem zero não segura", () => expect(X.recusas([{ t: "FinLancamentos", c: "MembroId", n: 0 }])).toEqual([]));
});

describe("a menor matrícula vaga (#342): o que a consulta diz", () => {
  const consulta = async () => {
    let texto = "";
    const id = await matriculaNova.proximaMatricula(() => ({ query: async (s) => { texto = s; return { recordset: [{ id: 7 }] }; } }));
    return { texto, id };
  };
  test("a menor vaga só depois da importação concluída, e nunca com uma importação andando", async () => {
    const { texto, id } = await consulta();
    expect(id).toBe(7);
    expect(texto).toMatch(/Situacao = N'CONCLUIDA'/);
    expect(texto).toMatch(/Situacao = N'IMPORTANDO'/);
  });
  test("com linhas da planilha que faltaram e a importação delas por fazer, ainda não vale a menor vaga", async () => {
    const { texto } = await consulta();
    expect(texto).toMatch(/Estado = N'FORA' AND l\.Problemas = N'NAO_TERMINOU'/);
  });
  test("pula o número que está numa planilha em prévia ou importando", async () => {
    const { texto } = await consulta();
    expect(texto).toMatch(/ImportacoesMembrosLinhas/);
    expect(texto).toMatch(/Situacao IN \(N'PREVIA', N'IMPORTANDO'\)/);
  });
});
