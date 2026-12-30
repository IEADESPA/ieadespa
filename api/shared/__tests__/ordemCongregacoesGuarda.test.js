// A issue #332 (30/12/2026): toda lista de congregações e de áreas sai pelo número (1, 2, 3 ... 40), nunca pelo nome, que guarda o número como
// texto e dava 1, 11, 12, 2, 20. A regra é uma só, no shared/ordemCongregacoes.js. Este teste lê o SQL da API e acusa um ORDER BY de Congregacoes
// ou de Areas pelo Nome escrito à mão; e, no JavaScript da API, da tela nova e da antiga, um localeCompare de nome de congregação ou de área.
const fs = require("fs");
const path = require("path");
const { parse } = require("@babel/parser");

const RAIZ = path.join(__dirname, "..", "..", "..");
const API = path.join(RAIZ, "api");
const DA_REGRA = new Set(["api/shared/ordemCongregacoes.js", "front/src/comum/ordem.ts"]);

function arquivos(pasta, extensoes, saida = []) {
  for (const nome of fs.readdirSync(pasta, { withFileTypes: true })) {
    if (["node_modules", "__tests__"].includes(nome.name) || nome.name.startsWith(".")) continue;
    const caminho = path.join(pasta, nome.name);
    if (nome.isDirectory()) arquivos(caminho, extensoes, saida);
    else if (extensoes.some((e) => nome.name.endsWith(e))) saida.push(caminho);
  }
  return saida;
}
const relativo = (arquivo) => path.relative(RAIZ, arquivo).split(path.sep).join("/");

// os textos do arquivo (com crase ou aspas), cada um inteiro: o que vem de fora (${...}) fica como «expressão»
function textos(codigo) {
  const achados = [];
  const visitar = (no) => {
    if (!no || typeof no.type !== "string") return;
    if (no.type === "TemplateLiteral") {
      const texto = no.quasis.map((q, i) => q.value.cooked + (no.expressions[i] ? `«${codigo.slice(no.expressions[i].start, no.expressions[i].end)}»` : "")).join("");
      achados.push({ texto, linha: no.loc.start.line });
    } else if (no.type === "StringLiteral") achados.push({ texto: no.value, linha: no.loc.start.line });
    for (const chave of Object.keys(no)) {
      if (chave === "loc") continue;
      const v = no[chave];
      if (Array.isArray(v)) v.forEach(visitar); else if (v && typeof v === "object") visitar(v);
    }
  };
  visitar(parse(codigo, { sourceType: "unambiguous" }).program);
  return achados;
}

const LUGARES = /\b(?:FROM|JOIN)\s+(?:dbo\.)?(?:Congregacoes|Areas)\b(?:\s+(?:AS\s+)?(?!(?:ON|WHERE|WITH|LEFT|JOIN|INNER|ORDER|GROUP|CROSS|OUTER|SET|UNION|AND|FULL|RIGHT)\b)(\w+))?/gi;
// o pedaço do ORDER BY: até o parêntese que fecha, o ponto e vírgula ou o fim do texto
function pedacosDoOrderBy(texto) {
  const pedacos = [];
  for (const m of texto.matchAll(/ORDER\s+BY\s/gi)) {
    let fundo = 0; let i = m.index + m[0].length; const inicio = i;
    for (; i < texto.length; i++) {
      if (texto[i] === "«") { i = texto.indexOf("»", i); if (i < 0) { i = texto.length; } continue; }
      if (texto[i] === "(") fundo++;
      else if (texto[i] === ")" && --fundo < 0) break;
      else if (texto[i] === ";") break;
    }
    pedacos.push({ trecho: texto.slice(inicio, i).replace(/\s+/g, " ").trim(), antes: texto.slice(0, m.index), linhaNoTexto: texto.slice(0, m.index).split("\n").length - 1 });
  }
  return pedacos;
}

function ordensPeloNome(codigo) {
  const achados = [];
  const todos = textos(codigo);
  const apelidosDe = (texto) => [...texto.matchAll(LUGARES)].map((m) => m[1] || "");
  const doArquivo = new Set(todos.flatMap((t) => apelidosDe(t.texto)).filter(Boolean));
  for (const { texto, linha } of todos) {
    const daqui = new Set(apelidosDe(texto));
    for (const { trecho, antes, linhaNoTexto } of pedacosDoOrderBy(texto)) {
      const cru = trecho.replace(/«[^»]*»/g, "«»").replace(/'[^']*'/g, "''");   // sem o que vem de fora e sem os textos entre aspas
      const peloApelido = [...cru.matchAll(/\b(\w+)\.Nome\b/g)].some((m) => daqui.has(m[1]) || (doArquivo.has(m[1]) && !new RegExp(`\\b${m[1]}\\b`).test(antes)));
      // a coluna com nome próprio na consulta de fora: ORDER BY CongregacaoNome, x.Area...
      const peloNomeDado = /\b(?:Congregacao|Area|Cong)Nome\b|\b(?:Nome(?:Da)?(?:Congregacao|Area))\b|\b(?:\w+\.)?(?:Congregacao|Area)\b(?!Id)/i.test(cru);
      const semApelido = daqui.has("") && /(?:^|,)\s*Nome\b/i.test(cru);
      if (peloApelido || peloNomeDado || semApelido) achados.push(`${linha + linhaNoTexto}: ORDER BY ${trecho}`);
    }
  }
  return achados;
}

test("no SQL da API, nenhuma lista de congregações ou de áreas pelo Nome escrito à mão", () => {
  const achados = [];
  for (const arquivo of arquivos(API, [".js"])) {
    if (DA_REGRA.has(relativo(arquivo))) continue;
    for (const a of ordensPeloNome(fs.readFileSync(arquivo, "utf8"))) achados.push(`${relativo(arquivo)}:${a}`);
  }
  expect(achados).toEqual([]);
});

// no JavaScript: a linha que compara o nome de uma congregação ou de uma área (x.congregacao, a.areaNome, congNome) com localeCompare; o rótulo
// do canal ("Congregação 11 - ...", "Área Área 2") não começa pelo número e só pede o localeCompare com numeric
const NOME_DO_LUGAR = /\b(?:cong|congregacao|area|unidade)(?:Nome)?\b[^,;]{0,20}\.localeCompare\(/i;
const ROTULO_DO_LUGAR = /\brotuloEscopo\b.*\.localeCompare\(/;
const peloNomeNoJs = (codigo) => codigo.split("\n").flatMap((linha, i) =>
  (NOME_DO_LUGAR.test(linha) || (ROTULO_DO_LUGAR.test(linha) && !linha.includes("numeric: true")) ? [`${i + 1}: ${linha.trim().slice(0, 160)}`] : []));

test("no JavaScript da API, da tela nova e da antiga, nenhuma comparação do nome da congregação ou da área à mão", () => {
  const achados = [];
  const lista = [...arquivos(API, [".js"]), ...arquivos(path.join(RAIZ, "front", "src"), [".ts", ".svelte"]), ...arquivos(path.join(RAIZ, "app", "modulos"), [".js"]), path.join(RAIZ, "app", "script.js")];
  for (const arquivo of lista) {
    if (DA_REGRA.has(relativo(arquivo))) continue;
    for (const a of peloNomeNoJs(fs.readFileSync(arquivo, "utf8"))) achados.push(`${relativo(arquivo)}:${a}`);
  }
  expect(achados).toEqual([]);
});

test("a guarda acusa o jeito antigo e aceita a regra", () => {
  expect(ordensPeloNome("q(`SELECT c.Nome FROM Congregacoes c ORDER BY c.Nome`)")).toHaveLength(1);
  expect(ordensPeloNome("q(`SELECT Nome FROM Areas ORDER BY Nome`)")).toHaveLength(1);
  expect(ordensPeloNome("q(`SELECT c.Nome FROM Congregacoes c ORDER BY ${ordemPorNumero(\"c\")}`)")).toEqual([]);
  expect(ordensPeloNome("q(`SELECT m.Nome FROM MembroReferencia m JOIN Congregacoes c ON 1 = 1 ORDER BY m.Nome`)")).toEqual([]);
  expect(peloNomeNoJs("l.sort((a, b) => a.congregacao.localeCompare(b.congregacao))")).toHaveLength(1);
  expect(peloNomeNoJs("l.sort((a, b) => (a.area ?? \"\").localeCompare(b.area))")).toHaveLength(1);
  expect(peloNomeNoJs("l.sort(porNumero)")).toEqual([]);
});
