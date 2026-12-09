// #124 (04/12/2026) — e-mail, celular, CPF e nome completo NÃO repetem entre as fichas: a regra pura (as chaves normalizadas, o campo de cada índice
// único e as mensagens). Os dados são de mentira.
const du = require("../dadosUnicos");

describe("as chaves normalizadas (a mesma régua das colunas calculadas da migração 190)", () => {
  test("e-mail: minúsculas e sem espaço nenhum; vazio vira null", () => {
    expect(du.chaveEmail("  Maria.Teste@Exemplo.COM ")).toBe("maria.teste@exemplo.com");
    expect(du.chaveEmail("maria teste@exemplo.com")).toBe("mariateste@exemplo.com");
    expect(du.chaveEmail("")).toBeNull();
    expect(du.chaveEmail("   ")).toBeNull();
    expect(du.chaveEmail(null)).toBeNull();
    expect(du.chaveEmail(undefined)).toBeNull();
  });
  test("celular: só os dígitos; sem dígito vira null", () => {
    expect(du.chaveTelefone("(91) 98888-7777")).toBe("91988887777");
    expect(du.chaveTelefone("91 9 8888 7777")).toBe("91988887777");
    expect(du.chaveTelefone(91988887777)).toBe("91988887777");
    expect(du.chaveTelefone("sem número")).toBeNull();
    expect(du.chaveTelefone("")).toBeNull();
    expect(du.chaveTelefone(null)).toBeNull();
  });
  test("celular: o +55 e o 0 da frente saem (o número com o DDD é a chave; portão de 09/12/2026)", () => {
    for (const v of ["+55 (91) 98888-7777", "5591988887777", "091 98888-7777", "(091) 98888-7777", "0055 91 98888-7777", "+55 091 98888-7777"]) {
      expect([v, du.chaveTelefone(v)]).toEqual([v, "91988887777"]);
    }
    expect(du.chaveTelefone("+55 91 3222-1111")).toBe("9132221111");   // o fixo, com o código do país
    expect(du.chaveTelefone("091 3222-1111")).toBe("9132221111");      // o fixo, com o 0
    expect(du.chaveTelefone("(55) 99999-8888")).toBe("55999998888");   // o DDD 55 (RS) não é o código do país
    expect(du.chaveTelefone("+55 (55) 99999-8888")).toBe("55999998888");
    expect(du.chaveTelefone("98888-7777")).toBe("988887777");          // sem o DDD: fica como veio
    expect(du.mesmoValor("telefone", "+55 (91) 98888-7777", "(91) 98888-7777")).toBe(true);
  });
  test("o CPF não perde o 0 da frente (a chave do CPF é só os dígitos)", () => {
    expect(du.mesmoValor("cpf", "012.345.678-90", "01234567890")).toBe(true);
    expect(du.mesmoValor("cpf", "01234567890", "1234567890")).toBe(false);
  });
  test("nome: sem acento, sem diferença de maiúscula e sem espaço repetido", () => {
    expect(du.chaveNome("  José   da  Conceição ")).toBe("jose da conceicao");
    expect(du.chaveNome("JOSE DA CONCEICAO")).toBe("jose da conceicao");
    expect(du.chaveNome("Ângela\tMüller")).toBe("angela muller");
    expect(du.chaveNome("")).toBeNull();
    expect(du.chaveNome(null)).toBeNull();
  });
  test("o nome que vai ao banco: as pontas e os espaços juntos, com o acento e a caixa (a coluna compara sem os dois)", () => {
    expect(du.nomeParaBanco("  José   da  Conceição ")).toBe("José da Conceição");
    expect(du.nomeParaBanco("   ")).toBeNull();
    expect(du.nomeParaBanco(42)).toBeNull();
  });
});

// Reconferência de 09/12/2026 (N-1): o celular com uma palavra ou com espaço especial gravava como veio e ganhava no banco a chave "#matrícula", que nunca
// colide. Agora todos os caminhos gravam só os números (o número com o DDD, sem o +55 e sem o 0), e a chave do banco é sempre a da API.
describe("o celular que se grava: uma régua só em todos os caminhos (lerCelular)", () => {
  test("grava só os números com o DDD: a palavra, o espaço especial, o +55 e o 0 da frente saem", () => {
    for (const v of ["(91) 98888-7777", "91 98888-7777 zap", "91\u00a098888-7777", "91\t98888 7777", "mãe: 91 98888.7777", "+55 (91) 98888-7777",
      "0055 91 98888-7777", "091 98888-7777", 91988887777]) {
      expect([v, du.lerCelular(v)]).toEqual([v, { ok: true, valor: "91988887777" }]);
    }
    expect(du.lerCelular("(91) 3222-1111")).toEqual({ ok: true, valor: "9132221111" });     // o fixo
    expect(du.lerCelular("(55) 99999-8888")).toEqual({ ok: true, valor: "55999998888" });  // o DDD 55 (RS) fica
  });
  test("vazio (ou só espaço) é ficar sem o celular", () => {
    for (const v of [null, undefined, "", "   ", "\u00a0"]) expect([v, du.lerCelular(v)]).toEqual([v, { ok: true, valor: null }]);
  });
  test("o que não dá um número com o DDD (10 ou 11 números) é recusado, sempre com a mesma frase", () => {
    for (const v of ["não tem", "98888-7777", "3222-1111", "123", "91 98888-7777 / 91 3222-1111", "(91) 98888-7777 ramal 22", {}, [], true]) {
      const r = du.lerCelular(v);
      expect([v, r.ok]).toEqual([v, false]);
      expect(r.mensagem).toBe("Celular inválido: informe o número com o DDD (10 ou 11 números).");
    }
  });
  test("o que se grava é a própria chave (a coluna TelefoneChave do banco dá o mesmo valor)", () => {
    for (const v of ["91 98888-7777 zap", "91\u00a098888-7777", "+55 (91) 98888-7777", "091 3222-1111"]) {
      const { valor } = du.lerCelular(v);
      expect(/^\d{10,11}$/.test(valor)).toBe(true);
      expect(du.chaveTelefone(valor)).toBe(valor);
    }
  });
});

describe("o campo de cada índice único", () => {
  const erro = (indice, numero = 2601) => Object.assign(new Error(`Cannot insert duplicate key row in object 'dbo.MembroReferencia' with unique index '${indice}'. The duplicate key value is (x).`), { number: numero });
  test("o índice do e-mail, do celular e do CPF", () => {
    expect(du.campoRepetidoDoErro(erro("UX_MembroReferencia_EmailChave"))).toBe("email");
    expect(du.campoRepetidoDoErro(erro("UX_MembroReferencia_TelefoneChave", 2627))).toBe("telefone");
    expect(du.campoRepetidoDoErro(erro("UX_MembroReferencia_Cpf"))).toBe("cpf");
  });
  test("o número dentro de originalError (o driver) também vale", () => {
    const e = new Error("... unique index 'UX_MembroReferencia_EmailChave' ...");
    e.originalError = { info: { number: 2601 } };
    expect(du.campoRepetidoDoErro(e)).toBe("email");
  });
  test("outro índice, outro erro ou nada: null", () => {
    expect(du.campoRepetidoDoErro(erro("PK_MembroReferencia", 2627))).toBeNull();
    expect(du.campoRepetidoDoErro(Object.assign(new Error("UX_MembroReferencia_EmailChave"), { number: 547 }))).toBeNull();
    expect(du.campoRepetidoDoErro(null)).toBeNull();
  });
});

describe("as mensagens: com quem repete só para quem alcança a outra ficha", () => {
  test("no alcance de quem cadastra: o nome e a matrícula da outra ficha", () => {
    const m = du.mensagemNoEscopo("email", { nome: "Fulana de Teste", matricula: 321 });
    expect(m).toMatch(/e-mail/i);
    expect(m).toContain("Fulana de Teste");
    expect(m).toContain("321");
    expect(du.mensagemNoEscopo("nome", { nome: "Fulano Teste", matricula: 9 })).toMatch(/nome completo/i);
    expect(du.mensagemNoEscopo("telefone", { nome: "X Y", matricula: 1 })).toMatch(/celular/i);
  });
  test("fora do alcance: nem nome, nem matrícula; o caso vai à Secretaria Geral", () => {
    const m = du.mensagemForaDoEscopo("telefone");
    expect(m).toMatch(/celular/i);
    expect(m).toMatch(/Secretaria Geral/);
    expect(m).not.toMatch(/\d/);
  });
  test("a própria pessoa (Meus Dados, a sugestão): só que já está em outro cadastro", () => {
    const m = du.mensagemParaOMembro("email");
    expect(m).toMatch(/outro cadastro/);
    expect(m).not.toMatch(/\d/);
  });
  test("todo campo único tem rótulo, e o tipo do caso da Geral é fixo", () => {
    for (const campo of ["nome", "email", "telefone", "cpf"]) {
      expect(du.CAMPOS[campo].rotulo).toBeTruthy();
      expect(du.tipoDoCaso(campo)).toMatch(/^(NOME|EMAIL|TELEFONE|CPF)_FORA_DO_ESCOPO$/);
    }
    expect(du.tipoDoCaso("cpf")).toBe("CPF_FORA_DO_ESCOPO");   // o mesmo tipo de antes (17/11)
  });
});
