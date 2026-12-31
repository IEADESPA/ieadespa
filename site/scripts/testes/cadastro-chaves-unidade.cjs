// As duas chaves do "Quero me cadastrar" (#100) combinam: a da página (src/config/site.ts) e a do servidor (api/src/lib/cadastroPeloSite.js).
// Roda no começo do `npm run build`: com uma aberta e a outra fechada, o site não é montado nem publicado.
// Como rodar (de dentro de site/):  node scripts/testes/cadastro-chaves-unidade.cjs
const fs = require("fs");
const path = require("path");

const raiz = path.join(__dirname, "../..");
const achou = /\bcadastroPeloSite:\s*(true|false)\b/.exec(fs.readFileSync(path.join(raiz, "src/config/site.ts"), "utf8"));
const pagina = achou ? achou[1] === "true" : undefined;
const servidor = require(path.join(raiz, "api/src/lib/cadastroPeloSite.js")).ABERTO_NA_PRODUCAO;

if (typeof pagina === "boolean" && pagina === servidor) console.log(`cadastro pelo site: as duas chaves combinam (${pagina ? "aberto" : "fechado"})`);
else {
  console.error(`FALHA: as chaves do cadastro pelo site não combinam: src/config/site.ts = ${pagina}, api/src/lib/cadastroPeloSite.js = ${servidor}. Mude as duas juntas.`);
  process.exitCode = 1;
}
