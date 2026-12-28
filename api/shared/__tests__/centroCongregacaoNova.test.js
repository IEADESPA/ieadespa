// A issue #257: a congregação nova nasce com o centro de custo dela, pela mesma regra da migração 200 (o caminho no banco de verdade está no roteiro
// e2e-412b, tools/e2e-localdb).
const fs = require("fs");
const path = require("path");
const API = path.join(__dirname, "..", "..");
const enxuto = (t) => t.replace(/dbo\./g, "").replace(/\s+/g, " ").trim();
const arquivos = (pasta) => fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
  if (["node_modules", "__tests__", "scripts"].includes(e.name)) return [];
  const p = path.join(pasta, e.name);
  return e.isDirectory() ? arquivos(p) : e.name.endsWith(".js") ? [p] : [];
});

test("a mesma regra da migração 200, só para a congregação nova", async () => {
  const migracao = enxuto(fs.readFileSync(path.join(API, "..", "sql", "migrations", "200_financeiro_base.sql"), "utf8"));
  const regra = /INSERT INTO FinCentrosCusto \(Codigo, Nome, Tipo, CongregacaoId\) SELECT .*?c\.CongregacaoId\)\);/.exec(migracao)[0].replace(/;$/, "");
  let texto, id;
  const pedido = { input: (nome, tipo, valor) => { id = valor; return pedido; }, query: async (t) => { texto = enxuto(t); return {}; } };
  await require("../finCentrosDb").criarDaCongregacao(() => pedido, 46);
  expect(id).toBe(46);
  expect(texto).toBe(`${regra} AND c.CongregacaoId = @cg`);
});

test("todo caminho que abre congregação cria o centro na mesma transação", () => {
  const abrem = arquivos(API).filter((a) => /INSERT INTO (dbo\.)?Congregacoes\b/.test(fs.readFileSync(a, "utf8")));
  expect(abrem.map((a) => path.basename(a)).sort()).toEqual(["estruturaIgrejasDb.js", "expansaoDb.js"]);
  for (const a of abrem) expect(fs.readFileSync(a, "utf8")).toMatch(/await criarDaCongregacao\(rq, /);
});
