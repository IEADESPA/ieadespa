// shared/fichaEntrada.js: a conferência de entrada da ficha de pessoas (GestaoPessoas). O tamanho de cada texto precisa ser o mesmo do parâmetro da
// gravação (e da coluna de MembroReferencia): este teste lê a rota e falha se alguém mudar um sem o outro.
const fs = require("fs");
const path = require("path");
const { TEXTOS_DA_FICHA, conferirEntradaDaFicha } = require("../fichaEntrada");

const fonte = fs.readFileSync(path.join(__dirname, "..", "..", "GestaoPessoas", "index.js"), "utf8");
const inicio = fonte.indexOf("const preencher = (request) => request");
const fimDoBloco = fonte.indexOf("const gravarPessoa", inicio);
const blocoDaGravacao = fonte.slice(inicio, fonte.indexOf("const prepEnd", fimDoBloco));
const tamanhos = new Map(TEXTOS_DA_FICHA.map(([campo, , maximo]) => [campo, maximo]));

describe("o tamanho de cada texto é o do parâmetro da gravação", () => {
  test("o bloco da gravação foi achado na rota", () => {
    expect(inicio).toBeGreaterThan(0);
    expect(blocoDaGravacao).toMatch(/UPDATE MembroReferencia SET Nome/);
  });

  // os parâmetros de texto que não vêm do pedido como foram escritos: a situação no rol (a sigla do catálogo, conferida à parte), o sexo (M ou F) e o que
  // foi lido do banco
  const FORA_DO_PEDIDO = new Set(["status", "cargoLido", "statusLido", "sexo"]);
  const parametros = [...blocoDaGravacao.matchAll(/\.input\("(\w+)", sql\.N(?:Var)?Char\((\d+|TAMANHO_STATUS)\)/g)].map((m) => [m[1], m[2]]);

  test("todo texto do pedido gravado na ficha tem a conferência, com o mesmo tamanho", () => {
    const doPedido = parametros.filter(([nome]) => !FORA_DO_PEDIDO.has(nome));
    expect(doPedido.length).toBeGreaterThanOrEqual(13);
    for (const [nome, n] of doPedido) expect([nome, tamanhos.get(nome)]).toEqual([nome, Number(n)]);
  });

  test("a conferência não tem campo que a gravação não usa", () => {
    const usados = new Set(parametros.map(([nome]) => nome));
    for (const campo of tamanhos.keys()) expect([campo, usados.has(campo)]).toEqual([campo, true]);
  });

  // o endereço em linhas tem a conferência própria (shared/territorio.js, validarEnderecoPartes): os mesmos tamanhos dos parâmetros da gravação
  test("as linhas do endereço: o limite da conferência é o do parâmetro da gravação", () => {
    const { LIMITES_ENDERECO } = require("../territorio");
    const territorioDb = fs.readFileSync(path.join(__dirname, "..", "territorioDb.js"), "utf8");
    const bloco = territorioDb.slice(territorioDb.indexOf("function entradasEndereco"), territorioDb.indexOf("const SET_ENDERECO"));
    const doEndereco = new Map([...bloco.matchAll(/\.input\("end(\w+)", sql\.NVarChar\((\d+)\)/g)].map((m) => [m[1], Number(m[2])]));
    const nomes = { logradouro: "Logradouro", numero: "Numero", complemento: "Complemento", bairroTexto: "BairroTexto", cidade: "Cidade" };
    for (const [campo, maximo] of Object.entries(LIMITES_ENDERECO)) expect([campo, doEndereco.get(nomes[campo])]).toEqual([campo, maximo]);
    expect(Object.keys(LIMITES_ENDERECO).length).toBe(doEndereco.size);
  });
});

describe("conferirEntradaDaFicha", () => {
  test("a ficha comum passa", () => {
    expect(conferirEntradaDaFicha({ nome: "Pessoa de Teste", telefone: "91900000000", congregacaoId: 3, departamentoId: "7" })).toBeNull();
  });

  test("o texto acima do tamanho é recusado com o nome do campo e o tamanho", () => {
    expect(conferirEntradaDaFicha({ nome: "Pessoa", telefone: "9".repeat(21) })).toMatch(/telefone.*20/i);
  });

  test("o texto que não é texto é recusado", () => {
    expect(conferirEntradaDaFicha({ nome: "Pessoa", email: ["a@exemplo.org"] })).toMatch(/e-mail/i);
  });

  test("o número que não é um número de cadastro é recusado", () => {
    for (const valor of ["abc", "1.5", 1.5, -1, "0x10", 2147483648, true]) expect(conferirEntradaDaFicha({ nome: "Pessoa", extensaoId: valor })).toMatch(/extens/i);
  });

  test("o vazio (o que a gravação guarda como \"sem o dado\") passa", () => {
    expect(conferirEntradaDaFicha({ nome: "Pessoa", telefone: "", email: null, origem: 0, extensaoId: 0, departamentoId: "" })).toBeNull();
  });

  test("a linha única do endereço só é conferida quando é ela que vai ser gravada", () => {
    expect(conferirEntradaDaFicha({ nome: "Pessoa", endereco: "r".repeat(301) })).toMatch(/endereço/i);
    expect(conferirEntradaDaFicha({ nome: "Pessoa", endereco: "r".repeat(301), enderecoPartes: { logradouro: "Rua A" } })).toBeNull();
  });
});
