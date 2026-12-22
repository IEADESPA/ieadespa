// As regras dos relatórios dos departamentos na TELA da Secretaria Geral (#194; front/src/departamentos/regras.ts): os campos, o rateio e os prazos, com os
// textos do desenho aprovado (r39-campos). Dados de mentira.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const texto = fs.readFileSync(path.join(__dirname, "..", "..", "..", "front", "src", "departamentos", "regras.ts"), "utf8");
const codigo = stripTypeScriptTypes(texto.replace(/^import [\s\S]*?;$/gm, ""), { mode: "strip" }).replace(/^export (function|const) /gm, "$1 ");
const emReais = (c) => `R$ ${Math.trunc(c / 100).toLocaleString("pt-BR")},${String(c % 100).padStart(2, "0")}`;
const centavos = (t) => (/^\d+(,\d{1,2})?$/.test(t.trim()) ? Math.round(Number(t.replace(",", ".")) * 100) : null);
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio"];
const T = vm.runInNewContext(`${codigo}\n;({ ${[...texto.matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]).join(", ")} })`, {
  emReais, centavos, mesLongo: (m) => MESES[Number(m.slice(5)) - 1], mesDeAntes: (m) => (m.slice(5) === "01" ? `${Number(m.slice(0, 4)) - 1}-12` : `${m.slice(0, 5)}${String(Number(m.slice(5)) - 1).padStart(2, "0")}`),
  PASSOS: ["O local preenche e envia", "A área confere e pode corrigir", "A Geral do departamento confirma ou corrige", "A Secretaria Geral confere", "Aceito: ninguém muda mais"] });
const json = (x) => JSON.parse(JSON.stringify(x));
const PCT = { id: 1, tipo: "PERCENTUAL", mensalidade: 1000, percentual: 2500, valorPorContribuinte: null, valeDesde: "2027-01", texto: "25% do total" };
const POR = { ...PCT, tipo: "POR_CONTRIBUINTE", percentual: null, valorPorContribuinte: 500, texto: "R$ 5,00 por contribuinte" };
const TUDO = { ...PCT, tipo: "TUDO_NO_LOCAL", mensalidade: 0, percentual: null, texto: "tudo fica no local" };

describe("as regras pela tela", () => {
  test("desde quando vale: o mês que já começou fica como está; antes de janeiro de 2027 não havia", () => {
    expect(json(T.valeDesde("2027-03"))).toEqual(["Vale a partir do relatório de março de 2027.", "O de fevereiro fica como está; os meses antigos não mudam."]);
    expect(json(T.valeDesde("2027-01"))).toEqual(["Vale a partir do relatório de janeiro de 2027.", "É o primeiro mês dos relatórios novos."]);
  });
  test("o exemplo de R$ 200,00: o que vai para a Geral e o que fica no local, com 12 contribuintes", () => {
    expect([PCT, POR, TUDO].map((r) => T.exemplo(r))).toEqual(["R$ 50,00 · R$ 150,00", "R$ 60,00 · R$ 140,00", "R$ 0,00 · R$ 200,00"]);
    expect([PCT, TUDO].map((r) => T.mensalidade(r))).toEqual(["R$ 10,00", "não tem"]);
  });
  test("o rateio digitado: o que falta para guardar", () => {
    const f = (x) => T.faltaNoRateio({ mensalidade: "10,00", tipo: "PERCENTUAL", percentual: "25", valor: "", ...x });
    expect([f({}), f({ mensalidade: "" }), f({ mensalidade: "dez" }), f({ percentual: "" }), f({ percentual: "101" }), f({ tipo: "POR_CONTRIBUINTE" }), f({ tipo: "POR_CONTRIBUINTE", valor: "12,00" }), f({ tipo: "POR_CONTRIBUINTE", valor: "5,00" }), f({ tipo: "TUDO_NO_LOCAL", percentual: "" })])
      .toEqual(["", "", "Confira o valor da mensalidade.", "A porcentagem da Geral vai de 0,01% a 100%.", "A porcentagem da Geral vai de 0,01% a 100%.", "Diga quanto de cada contribuinte vai para a Geral.", "O valor da Geral não pode ser maior que a mensalidade.", "", ""]);
  });
  test("os prazos: de 1 a 28, um depois do outro; e como fica o mês", () => {
    const f = (...d) => T.faltaNosPrazos(d.map(String));
    expect(f(10, 15, 20, 25)).toBe("");
    expect([f(10, 10, 20, 25), f(10, 15, 20, 29), f(0, 15, 20, 25), f("", 15, 20, 25), f("1o", 15, 20, 25)].every((x) => /1 a 28, um depois do outro/.test(x))).toBe(true);
    expect(json(T.passosDosPrazos("2027-03", [10, 15, 20, 25])).map((p) => p.nota)).toEqual(["até 10/04", "até 15/04", "até 20/04", "até 25/04", ""]);
    expect(T.passosDosPrazos("2027-12", [8, 15, 20, 25])[0].nota).toBe("até 08/01");
  });
});
