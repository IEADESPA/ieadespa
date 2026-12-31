// #339 (31/12/2026), nas palavras do responsável: "não existe saldo de abertura". O que o caixa já tinha se chama "Saldo anterior", em tudo o que a
// pessoa lê no Financeiro. O nome interno (o tipo ABERTURA, as tabelas, os comentários) pode ficar: aqui só os textos do servidor, a tela construída
// e o manual.
const fs = require("fs");
const path = require("path");
const { parse } = require("@babel/parser");

const RAIZ = path.join(__dirname, "..", "..", "..");
const PROIBIDO = /saldos? de abertura|\babertura em \b/i;
const relativo = (arquivo) => path.relative(RAIZ, arquivo).split(path.sep).join("/");

/** os textos entre aspas ou crases de um arquivo do servidor (os comentários ficam de fora) */
function textos(codigo) {
  const achados = [];
  const visitar = (no) => {
    if (!no || typeof no.type !== "string") return;
    if (no.type === "StringLiteral") achados.push({ texto: no.value, linha: no.loc.start.line });
    if (no.type === "TemplateLiteral") achados.push({ texto: no.quasis.map((q) => q.value.cooked).join("…"), linha: no.loc.start.line });
    for (const [chave, v] of Object.entries(no)) {
      if (chave === "loc") continue;
      if (Array.isArray(v)) v.forEach(visitar); else if (v && typeof v === "object") visitar(v);
    }
  };
  visitar(parse(codigo, { sourceType: "unambiguous" }).program);
  return achados;
}

test("o servidor do Financeiro não diz \"saldo de abertura\"", () => {
  const api = path.join(RAIZ, "api");
  const rotas = fs.readdirSync(api).filter((n) => /^Fin[A-Z]/.test(n)).map((n) => path.join(api, n, "index.js")).filter((a) => fs.existsSync(a));
  const regras = fs.readdirSync(path.join(api, "shared")).filter((n) => /^fin[A-Z].*\.js$/.test(n)).map((n) => path.join(api, "shared", n));
  expect(rotas.length).toBeGreaterThan(5);
  expect(regras.length).toBeGreaterThan(20);
  const achados = [...rotas, ...regras].flatMap((a) => textos(fs.readFileSync(a, "utf8")).filter((t) => PROIBIDO.test(t.texto)).map((t) => `${relativo(a)}:${t.linha}: ${t.texto}`));
  expect(achados).toEqual([]);
});

test("nem a tela construída, nem o manual", () => {
  const tela = path.join(RAIZ, "app", "svelte", "financeiro.js");
  const manual = path.join(RAIZ, "docs", "manual", "financeiro");
  const arquivos = [tela, ...fs.readdirSync(manual).map((n) => path.join(manual, n))];
  expect(arquivos.filter((a) => PROIBIDO.test(fs.readFileSync(a, "utf8"))).map(relativo)).toEqual([]);
});
