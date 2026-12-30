// #333 (30/12/2026): excluir a congregação desativada e vazia. As regras puras (shared/estruturaExclusao.js) e a guarda: toda tabela que aponta para uma
// congregação está na conta do "tem alguma coisa" ou na lista do que não conta, com o porquê; e a migração 512 roda a cada deploy (nasce só o que falta).
// O caminho no banco de verdade: e2e-333 (tools/e2e-localdb).
const fs = require("fs");
const path = require("path");
const X = require("../estruturaExclusao");
const R = require("../estruturaIgrejas");

const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");

describe("o que a congregação ainda tem, em português simples", () => {
  test("vazia: nada a dizer", () => {
    expect(X.oQueTem({})).toEqual([]);
    expect(X.oQueTem({ pessoas: 0, cargos: 0, pontos: 0, dinheiro: 0, blocos: 0, pedidos: 0, marcada: 0, outros: 0 })).toEqual([]);
    expect(X.frase([])).toBe("");
  });
  test("um e vários; a frase junta com vírgula e 'e'", () => {
    expect(X.oQueTem({ pessoas: 1 }).map((x) => x.texto)).toEqual(["1 pessoa no cadastro"]);
    expect(X.oQueTem({ pessoas: 12, cargos: 2, pontos: 1 }).map((x) => x.texto)).toEqual(["12 pessoas no cadastro", "2 cargos ou acessos", "1 ponto de culto"]);
    expect(X.frase(X.oQueTem({ blocos: 1 }))).toBe("1 bloco de recibo entregue");
    expect(X.frase(X.oQueTem({ pessoas: 12, dinheiro: 7, blocos: 3 }))).toBe("12 pessoas no cadastro, dinheiro lançado no Financeiro e 3 blocos de recibo entregues");
  });
  test("cada grupo da conta tem o texto da tela", () => {
    for (const g of X.GRUPOS) expect(X.oQueTem({ [g.chave]: 2 })).toHaveLength(1);
  });
});

describe("toda tabela que aponta para uma congregação foi pensada", () => {
  // as chaves estrangeiras para Congregacoes escritas nas migrações: "Tabela.Coluna"
  const ligadas = new Set();
  for (const arq of fs.readdirSync(PASTA).filter((f) => f.endsWith(".sql"))) {
    let tabela = "";
    for (const linha of fs.readFileSync(path.join(PASTA, arq), "utf8").split(/\r?\n/)) {
      const t = /(?:CREATE|ALTER)\s+TABLE\s+(?:dbo\.)?(\w+)/.exec(linha);
      if (t) tabela = t[1];
      if (!/REFERENCES\s+(?:dbo\.)?Congregacoes\b/.test(linha)) continue;
      const coluna = /FOREIGN KEY \((\w+)\)/.exec(linha) || /(\w*Congregacao\w*Id|JuntadaAId|RecebeId)\s+INT\b/.exec(linha);
      ligadas.add(coluna ? `${tabela}.${coluna[1]}` : tabela);
    }
  }
  const contadas = new Set(X.GRUPOS.flatMap((g) => g.fontes.map(([tabela, coluna]) => `${tabela}.${coluna}`)));
  test("a varredura acha as tabelas", () => { expect(ligadas.size).toBeGreaterThan(70); });
  test("nenhuma ficou de fora (tabela nova: ponha num grupo ou em NAO_CONTA, com o porquê)", () => {
    const esquecidas = [...ligadas].filter((x) => x.includes(".") && !contadas.has(x) && !X.NAO_CONTA[x]);
    // a coluna numa linha e o REFERENCES em outra: ao menos a tabela tem de estar pensada
    const tabelas = new Set([...contadas, ...Object.keys(X.NAO_CONTA)].map((x) => x.split(".")[0]));
    esquecidas.push(...[...ligadas].filter((x) => !x.includes(".") && !tabelas.has(x)));
    expect(esquecidas).toEqual([]);
  });
  test("a pessoa da planilha que ainda não entrou conta (a tabela não tem chave declarada: a varredura não a vê)", () => {
    const g = X.GRUPOS.find((x) => x.chave === "importacao");
    expect(g.extras.join()).toMatch(/ImportacoesMembrosLinhas l[\s\S]*l\.CongregacaoId = @c AND l\.Estado = N'PENDENTE'/);
    expect(X.frase(X.oQueTem({ importacao: 3 }))).toBe("3 pessoas na planilha que espera a importação");
  });
  test("nada está nas duas listas", () => { expect(Object.keys(X.NAO_CONTA).filter((x) => contadas.has(x))).toEqual([]); });
});

describe("a numeração", () => {
  test("o número é o da coluna; sem ele, o que o nome guarda ('11 - Nova Jerusalém')", () => {
    expect(R.numeroDaCongregacao({ numero: 7, nome: "11 - Nova Jerusalém" })).toBe(7);
    expect(R.numeroDaCongregacao({ numero: null, nome: "11 - Nova Jerusalém" })).toBe(11);
    expect(R.numeroDaCongregacao({ numero: undefined, nome: " 3-Monte Sião" })).toBe(3);
    expect(R.numeroDaCongregacao({ numero: null, nome: "Monte Sião" })).toBeNull();
    expect(R.numeroDaCongregacao({ numero: null, nome: "12 de Outubro" })).toBeNull();
    expect(R.numeroDaCongregacao({ numero: null, nome: "0 - Zero" })).toBeNull();
  });
  test("a Sede é a nº 1 (ou a de endereço 'sede'): não se exclui", () => {
    expect(X.ehSede({ numero: 1, nome: "Sede", slug: null })).toBe(true);
    expect(X.ehSede({ numero: null, nome: "1 - Templo Central", slug: null })).toBe(true);
    expect(X.ehSede({ numero: null, nome: "Templo Central", slug: "sede" })).toBe(true);
    expect(X.ehSede({ numero: 2, nome: "Vila Nova", slug: "vila-nova" })).toBe(false);
  });
  test("trazer de volta: o próximo número também no começo do nome; o nome sem número fica como está", () => {
    expect(R.nomeComNumero("12 - Monte Belo", 41)).toBe("41 - Monte Belo");
    expect(R.nomeComNumero("Monte Belo", 41)).toBe("Monte Belo");
    expect(R.nomeSemNumero("12 - Monte Belo")).toBe("Monte Belo");
    expect(R.nomeSemNumero("12 de Outubro")).toBe("12 de Outubro");
  });
});

describe("migração 512", () => {
  const texto = fs.readFileSync(path.join(PASTA, "512_estrutura_excluir_congregacao.sql"), "utf8");
  const codigo = texto.replace(/\/\* VOLTA-512[\s\S]*?VOLTA-512 \*\//, "").split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");
  test("só nasce o que falta, e nada se apaga nem se regrava", () => {
    expect((codigo.match(/IF COL_LENGTH/g) || []).length).toBe(2);
    expect(codigo).toMatch(/IF NOT EXISTS \(SELECT 1 FROM sys\.check_constraints WHERE name = N'CK_Congregacoes_Excluida'\)/);
    expect(codigo).not.toMatch(/\bUPDATE\b|\bDELETE\b|\bDROP\b/);
  });
  test("a excluída é desativada, com o dia e quem excluiu, e nunca fechada ao mesmo tempo", () => {
    expect(codigo.replace(/\s+/g, " ")).toContain("ExcluidaEm IS NOT NULL AND ExcluidaPor IS NOT NULL AND Ativa = 0 AND FechadaEm IS NULL");
  });
  test("o plano de volta está escrito", () => { expect(texto).toMatch(/VOLTA-512\s+ALTER TABLE dbo\.Congregacoes DROP CONSTRAINT CK_Congregacoes_Excluida;/); });
});
