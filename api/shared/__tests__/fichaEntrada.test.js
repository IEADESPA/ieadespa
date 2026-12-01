// shared/fichaEntrada.js: a conferência de entrada da ficha de pessoas (GestaoPessoas). O tamanho de cada texto precisa ser o mesmo do parâmetro da
// gravação (e da coluna de MembroReferencia): este teste lê a rota e falha se alguém mudar um sem o outro.
const fs = require("fs");
const path = require("path");
const { TEXTOS_DA_FICHA, DATAS_DA_FICHA, conferirEntradaDaFicha, conferirDatasDaFicha } = require("../fichaEntrada");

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
  // v10.1b: o CPF, a filiação e a escolaridade passam pela conferência própria (shared/fichaMembro.js), antes de qualquer consulta, e a gravação usa o
  // que ela devolve; o teste abaixo confere que o que ela devolve cabe no parâmetro
  const PELA_FICHA_DO_MEMBRO = new Set(["cpf", "nomeMae", "nomePai", "escolaridade"]);
  const parametros = [...blocoDaGravacao.matchAll(/\.input\("(\w+)", sql\.N?(?:Var)?Char\((\d+|TAMANHO_STATUS)\)/g)].map((m) => [m[1], m[2]]);

  test("todo texto do pedido gravado na ficha tem a conferência, com o mesmo tamanho", () => {
    const doPedido = parametros.filter(([nome]) => !FORA_DO_PEDIDO.has(nome) && !PELA_FICHA_DO_MEMBRO.has(nome));
    expect(doPedido.length).toBeGreaterThanOrEqual(13);
    for (const [nome, n] of doPedido) expect([nome, tamanhos.get(nome)]).toEqual([nome, Number(n)]);
  });

  test("o CPF, a filiação e a escolaridade: o que a conferência própria devolve cabe no parâmetro da gravação", () => {
    const ficha = require("../fichaMembro");
    const tamanhoDe = new Map(parametros.map(([nome, n]) => [nome, Number(n)]));
    for (const nome of PELA_FICHA_DO_MEMBRO) expect([nome, tamanhoDe.has(nome)]).toEqual([nome, true]);
    expect(ficha.lerCpf("529.982.247-25")).toEqual({ ok: true, cpf: "52998224725" });
    expect(tamanhoDe.get("cpf")).toBe(11);
    for (const valor of [["529.982.247-25"], 52998224725.5, { a: 1 }, "1".repeat(5000)]) expect(ficha.lerCpf(valor).ok).toBe(false);
    for (const campo of ["nomeMae", "nomePai"]) {
      const maximo = tamanhoDe.get(campo);
      expect(ficha.lerNomeFiliacao("a".repeat(maximo), "da mãe").ok).toBe(true);
      expect(ficha.lerNomeFiliacao("a".repeat(maximo + 1), "da mãe").ok).toBe(false);
      for (const valor of [12, ["Maria"], { a: 1 }, true]) expect(ficha.lerNomeFiliacao(valor, "da mãe").ok).toBe(false);
    }
    for (const { codigo } of ficha.ESCOLARIDADES) expect(codigo.length).toBeLessThanOrEqual(tamanhoDe.get("escolaridade"));
    for (const valor of [["MEDIO_COMPLETO"], { a: 1 }, "MEDIO_COMPLETO ", "x".repeat(31)]) expect(ficha.escolaridadeValida(valor)).toBe(false);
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

// Portão de 01/12/2026 (issue #76): a conferência das datas dá o mesmo resultado em qualquer fuso do servidor, e toda data que ela aceita a gravação
// guarda em qualquer fuso. A gravação confere a data com a validação do tipo DATE do driver (a mesma função que o driver chama, sem opções), e essa
// validação olha a hora local do processo. O fuso só vale para o processo inteiro (dentro do jest, trocar process.env.TZ não chega ao relógio): cada
// fuso roda num processo filho, que devolve as respostas da conferência e da validação do driver para cada data.
describe("as datas da ficha em qualquer fuso", () => {
  const { execFileSync } = require("child_process");
  const FUSOS = ["UTC", "America/Sao_Paulo", "America/Manaus", "America/Noronha", "Etc/GMT+12", "Pacific/Kiritimati", "Asia/Tokyo"];
  const DATAS = ["0000-12-31", "0001-01-01", "0001-01-02", "0099-06-10", "1899-12-31", "1900-01-01", "1984-03-12", "2026-12-01", "9999-12-31"];
  const HOJE = "2026-12-01";
  const FILHO = `
    const { TYPES } = require("tedious");
    const { DATAS_DA_FICHA, conferirDatasDaFicha } = require(process.argv[1]);
    const datas = JSON.parse(process.argv[2]), hoje = process.argv[3], saida = {};
    for (const data of datas) {
      let guarda = true;
      try { TYPES.Date.validate(data); } catch (_) { guarda = false; }
      saida[data] = { respostas: DATAS_DA_FICHA.map(([campo]) => conferirDatasDaFicha({ [campo]: data }, hoje)), guarda, ano: new Date(Date.parse(data)).getFullYear() };
    }
    process.stdout.write(JSON.stringify(saida));`;
  const noFuso = (fuso) => JSON.parse(execFileSync(process.execPath, ["-e", FILHO, path.join(__dirname, "..", "fichaEntrada.js"), JSON.stringify(DATAS), HOJE],
    { cwd: path.join(__dirname, "..", ".."), env: { ...process.env, TZ: fuso }, encoding: "utf8" }));
  let porFuso;
  beforeAll(() => { porFuso = new Map(FUSOS.map((fuso) => [fuso, noFuso(fuso)])); }, 60000);   // 7 processos filhos: folga para a máquina lenta do CI

  test("o processo filho está mesmo em outro fuso (o ano local de 0001-01-01 muda com o fuso)", () => {
    expect(porFuso.get("UTC")["0001-01-01"].ano).toBe(1);
    expect(porFuso.get("America/Sao_Paulo")["0001-01-01"].ano).toBe(0);
  });

  test.each(DATAS)("%s: a mesma resposta em todos os fusos, e o que a conferência aceita a gravação guarda", (data) => {
    const respostas = new Set();
    for (const fuso of FUSOS) {
      const r = porFuso.get(fuso)[data];
      respostas.add(JSON.stringify(r.respostas));
      r.respostas.forEach((resposta, i) => {
        if (resposta === null) expect([fuso, DATAS_DA_FICHA[i][0], data, r.guarda]).toEqual([fuso, DATAS_DA_FICHA[i][0], data, true]);
      });
    }
    expect(respostas.size).toBe(1);
  });

  test("antes de 01/01/1900 é recusado, com o nome do campo; de 01/01/1900 em diante, aceito", () => {
    for (const [campo, nome] of DATAS_DA_FICHA) {
      expect(conferirDatasDaFicha({ [campo]: "1899-12-31" }, HOJE)).toMatch(new RegExp(`${nome.slice(3)}.*01/01/1900`, "i"));
      expect(conferirDatasDaFicha({ [campo]: "1900-01-01" }, HOJE)).toBeNull();
    }
  });
});
