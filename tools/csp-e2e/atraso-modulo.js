// Prova da #183 (16/12/2026): ATRASO ARTIFICIAL na entrega dos módulos Svelte (app/svelte/*.js, que a casca baixa por import() em
// carregarModuloSvelte, app/modulos/casca.js). Só no teste, sem mexer no app nem no servidor: carregado antes do rodar.js, segura a leitura do
// arquivo no servidor local. Imita o runner lento do CI, em que o módulo chegou depois de a espera dar a tela por calma ("Abrindo Finanças…",
// execução 192, geral:16).
//   ATRASO_MODULO_MS=400 ATRASO_MODULO_PASTA=../../app node -r ./atraso-modulo.js rodar.js --original <base> --nova ../../app --so geral:16
// ATRASO_MODULO_PASTA limita o atraso a uma das versões (a outra recebe o módulo na hora, como na execução 192); sem ela, as duas atrasam.
const fs = require("fs");
const path = require("path");

const ms = Number(process.env.ATRASO_MODULO_MS) || 400;
const pasta = process.env.ATRASO_MODULO_PASTA ? path.resolve(process.env.ATRASO_MODULO_PASTA) : "";
const lerOrig = fs.readFile;
fs.readFile = function (arq, ...resto) {
  const cb = resto[resto.length - 1];
  const p = path.resolve(String(arq));
  const modulo = p.includes(path.sep + "svelte" + path.sep) && p.endsWith(".js") && (!pasta || p.startsWith(pasta + path.sep));
  if (!modulo || typeof cb !== "function") return lerOrig.call(fs, arq, ...resto);
  return lerOrig.call(fs, arq, ...resto.slice(0, -1), (...r) => setTimeout(() => cb(...r), ms));
};
console.log(`[atraso-modulo] ${ms} ms na entrega dos módulos Svelte${pasta ? " de " + pasta : " (as duas versões)"}`);
