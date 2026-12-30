// A issue #332 (30/12/2026): a ordem de toda lista de congregações é a do número, 1, 2, 3 ... 40 (shared/ordemCongregacoes.js e front/src/comum/ordem.ts).
const fs = require("fs");
const path = require("path");
const { stripTypeScriptTypes } = require("node:module");
const { ordemPorNumero, numeroDe, porNumero } = require("../ordemCongregacoes");

const daTela = (() => {
  const js = stripTypeScriptTypes(fs.readFileSync(path.join(__dirname, "..", "..", "..", "front", "src", "comum", "ordem.ts"), "utf8")).replace(/^export /gm, "");
  return new Function(`${js}; return porNumero;`)();   // eslint-disable-line no-new-func
})();

describe.each([["no servidor", porNumero], ["na tela", daTela]])("a ordem %s", (_onde, comparar) => {
  const nomes = (lista) => [...lista].sort(comparar).map((x) => x.nome);
  test("pelo número do começo do nome: 1, 2, 3, 10, 11, 20, 40", () => {
    expect(nomes(["1 - A", "10 - B", "11 - C", "2 - D", "20 - E", "3 - F", "40 - G"].map((nome) => ({ nome }))))
      .toEqual(["1 - A", "2 - D", "3 - F", "10 - B", "11 - C", "20 - E", "40 - G"]);
  });
  test("o Numero guardado vale sobre o do nome (a congregação criada na Estrutura nasce sem número no nome)", () => {
    expect(nomes([{ nome: "11 - C", numero: 11 }, { nome: "Monte Sião", numero: 5 }, { nome: "9 - Z", numero: 3 }, { nome: "4 - Y", numero: null }]))
      .toEqual(["9 - Z", "4 - Y", "Monte Sião", "11 - C"]);
  });
  test("sem número nenhum, no fim, pelo nome; o mesmo número, pelo nome", () => {
    expect(nomes([{ nome: "Vila" }, { nome: "2 - B" }, { nome: "Água Viva" }, { nome: "2 - A" }])).toEqual(["2 - A", "2 - B", "Água Viva", "Vila"]);
  });
  // a mesma regra da exclusão de congregação (estruturaIgrejas.numeroDaCongregacao): até 4 algarismos seguidos de traço, com ou sem espaço
  test("só o número seguido de traço vale: a \"3ª Igreja\" e a \"12 Tribos\" não têm número e vão para o fim, pelo nome", () => {
    expect(nomes(["3ª Igreja", "12 Tribos", "20 - E", "12345 - F", "0 - G", " 7 - H", "8-I"].map((nome) => ({ nome }))))
      .toEqual([" 7 - H", "8-I", "20 - E", "0 - G", "3ª Igreja", "12 Tribos", "12345 - F"]);
  });
  test("a Área 2 antes da Área 10", () => {
    expect(nomes([{ nome: "Área 10" }, { nome: "Área 1" }, { nome: "Área 2" }])).toEqual(["Área 1", "Área 2", "Área 10"]);
  });
});

test("o número de um lugar: o guardado, o do nome ou null", () => {
  expect([numeroDe({ numero: 7, nome: "1 - A" }), numeroDe({ nome: "12 - B" }), numeroDe({ nome: "Área 3" }), numeroDe({ nome: "Sede" }), numeroDe({ nome: "3ª Igreja" }), numeroDe({ numero: 0, nome: "x" }), numeroDe()])
    .toEqual([7, 12, 3, null, null, 0, null]);
});
test("no SQL: a coluna, o número do nome, o fim da fila e, no empate, o nome", () => {
  const s = ordemPorNumero("c");
  expect(s).toMatch(/^COALESCE\(c\.Numero, CASE .* END, 2147483647\), c\.Nome$/);
});
test("a numeração da Estrutura (excluir, fechar ou juntar) lê o número por esta mesma regra", () => {
  const { numeroDaCongregacao, numeroDoNome } = require("../estruturaIgrejas");
  for (const nome of ["11 - Nova Jerusalém", " 7 - H", "8-I", "0 - G", "3ª Igreja", "12 Tribos", "12345 - F", "11 – Sinai", "Vila", "", null]) {
    expect(numeroDoNome(nome)).toBe(numeroDe({ nome }));
    for (const numero of [null, undefined, 4]) expect(numeroDaCongregacao({ numero, nome })).toBe(numeroDe({ numero, nome }));
  }
});
