// Quem só VÊ o Financeiro novo (issue #142, decisões dele de 09/12/2026): o Secretário Geral, ou quem tiver só o "financeiro_ver". O módulo abre para
// ele (a aba "financas" da casca aceita a permissão) e as telas escondem o que grava: lançar, fechar e pagar (o servidor recusa de novo, 403, em
// financeiroVer.test.js). "Monte o seu gráfico" fica: guardar e apagar os PRÓPRIOS gráficos (finGraficosSoVer.test.js).
// Aqui: a regra de quem só vê (front/src/financeiro/soVer.ts, carregado direto, sem os tipos, como em finCaixaTela.test.js), a aba da casca e a guarda
// das telas: toda tela que chama uma gravação do Financeiro (um POST dos módulos .ts) passa por soVeOFinanceiro(), ela mesma ou a tela que a abre (o
// formulário filho que só aparece quando a mãe deixa). A prova do que se vê na tela é a do navegador (tools/front-financeiro, SO=sover).
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { stripTypeScriptTypes } = require("node:module");

const RAIZ = path.join(__dirname, "..", "..", "..");
const FIN = path.join(RAIZ, "front", "src", "financeiro");

function carregarRegra() {
  if (typeof stripTypeScriptTypes !== "function") throw new Error("este Node não tira tipos do TypeScript (precisa do 22.13 ou mais novo)");
  const js = stripTypeScriptTypes(fs.readFileSync(path.join(FIN, "soVer.ts"), "utf8"), { mode: "strip" }).replace(/^export (function|const) /gm, "$1 ");
  expect(js).not.toMatch(/^\s*(import|export)\b/m);
  return vm.runInNewContext(`${js}\n;({ soVeAsPermissoes })`, {});
}

describe("quem só vê o Financeiro (soVer.ts)", () => {
  let soVeAsPermissoes;
  beforeAll(() => { ({ soVeAsPermissoes } = carregarRegra()); });
  test("o Secretário Geral (financeiro_ver, sem financeiro) só vê", () => {
    expect(soVeAsPermissoes(["financeiro_ver"])).toBe(true);
    expect(soVeAsPermissoes(["pessoas", "financeiro_ver", "disciplina"])).toBe(true);
    expect(soVeAsPermissoes(["financeiro_ver", "tesouraria_departamental"])).toBe(true);
  });
  test("quem tem \"financeiro\" age (a Tesouraria Geral, o Presidente), mesmo com financeiro_ver junto", () => {
    expect(soVeAsPermissoes(["financeiro"])).toBe(false);
    expect(soVeAsPermissoes(["financeiro", "financeiro_ver"])).toBe(false);
    expect(soVeAsPermissoes(["financeiro_ver", "financeiro"])).toBe(false);
  });
  test("o Conselho Fiscal e quem não tem o Financeiro não são \"só ver\" (cada um tem a sua regra)", () => {
    expect(soVeAsPermissoes(["conselho_fiscal"])).toBe(false);
    expect(soVeAsPermissoes([])).toBe(false);
    expect(soVeAsPermissoes(["pessoas"])).toBe(false);
    expect(soVeAsPermissoes(["financeiro_ver_extra"])).toBe(false);
  });
  test("a sessão do módulo usa a regra (estado.svelte.ts)", () => {
    const estado = fs.readFileSync(path.join(FIN, "estado.svelte.ts"), "utf8");
    expect(estado).toMatch(/import \{ soVeAsPermissoes \} from "\.\/soVer";/);
    expect(estado).toMatch(/export const soVeOFinanceiro = \(\): boolean => soVeAsPermissoes\(ponte\(\)\.sessao\(\)\.permissoes\);/);
  });
});

describe("a casca abre o Financeiro novo para quem só vê", () => {
  const script = fs.readFileSync(path.join(RAIZ, "app", "script.js"), "utf8");
  test("a aba \"financas\" aceita financeiro_ver (e continua com financeiro e conselho_fiscal)", () => {
    const m = script.match(/^\s*financas: \[([^\]]*)\]/m);
    expect(m).not.toBeNull();
    const lista = m[1].split(",").map((x) => x.trim().replace(/"/g, ""));
    expect(lista).toEqual(expect.arrayContaining(["financeiro", "conselho_fiscal", "financeiro_ver"]));
  });
});

// ---- a guarda das telas: quem grava passa por soVeOFinanceiro() ----
// as gravações: cada função exportada dos módulos .ts do Financeiro que faz um POST (pedir com metodo "POST", ou o enviar do fechamento)
function gravacoes() {
  const nomes = new Set();
  for (const arq of fs.readdirSync(FIN).filter((a) => a.endsWith(".ts"))) {
    const src = fs.readFileSync(path.join(FIN, arq), "utf8");
    for (const pedaco of src.split(/\n(?=export )/)) {
      const m = pedaco.match(/^export (?:const|async function|function) (\w+)/);
      if (m && /metodo: "POST"|\benviar\s*[<(]/.test(pedaco)) nomes.add(m[1]);
    }
  }
  return nomes;
}
function svelteDe(pasta) {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? svelteDe(path.join(pasta, e.name))
    : e.name.endsWith(".svelte") ? [path.join(pasta, e.name)] : []);
}
const importados = (src) => [...src.matchAll(/import\s*\{([^}]*)\}\s*from\s*"[^"]+"/g)]
  .flatMap((m) => m[1].split(",").map((x) => x.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]).filter(Boolean));
// "Monte o seu gráfico": quem só vê guarda e apaga os PRÓPRIOS gráficos (a decisão de 09/12, finGraficosSoVer.test.js)
const PODE_GRAVAR = new Set(["guardarGrafico", "apagarGrafico"]);

describe("toda tela que grava esconde a gravação de quem só vê", () => {
  const G = gravacoes();
  test("as gravações conhecidas estão na lista (a varredura acha os POST)", () => {
    for (const n of ["salvarLinhas", "corrigirLinha", "lancarAbertura", "votarAbertura", "lancarGrupoAbertura", "virarPix", "anotarMandado", "lancarNoCentro", "estornarNoCentro",
      "ligarPix", "excluirPix", "desligarPix", "responderNota", "informarPrestacao", "pedirReabertura", "registrarMinisterio", "ratearRepasses",
      "estornarLinhas", "mandarRepasse", "aceitarRepasse"]) expect(G).toContain(n);
  });
  const todas = svelteDe(FIN).map((arq) => {
    const src = fs.readFileSync(arq, "utf8");
    const usa = importados(src).filter((n) => G.has(n) && !PODE_GRAVAR.has(n));
    // as telas que esta abre (import X from "./x/X.svelte")
    const filhas = [...src.matchAll(/import\s+\w+\s+from\s+"(\.[^"]+\.svelte)"/g)].map((m) => path.resolve(path.dirname(arq), m[1]));
    const nome = path.relative(FIN, arq).replace(/\\/g, "/");
    // as despesas da congregação (#137) têm permissão própria ("despesas" × "despesas_ver"): quem só vê é quem o servidor diz que não cadastra
    const guarda = /^telas\/(Despesas\.svelte$|despesas\/)/.test(nome) ? /\b(soVe|cadastra)\b/ : /\bsoVe\b/;
    return { caminho: arq, arq: nome, usa, post: /metodo: "POST"/.test(src), propria: guarda.test(src), filhas };
  });
  const maes = (t) => todas.filter((m) => m.filhas.includes(t.caminho));
  const telas = todas.filter((t) => t.usa.length || t.post)
    .map((t) => ({ ...t, guarda: t.propria || (maes(t).length > 0 && maes(t).every((m) => m.propria)) }));
  test("há telas que gravam (a varredura não ficou vazia)", () => expect(telas.length).toBeGreaterThanOrEqual(12));
  test.each(telas.map((t) => [t.arq, t]))("%s passa por soVeOFinanceiro() (ela mesma ou a tela que a abre)", (_arq, t) => {
    expect({ tela: t.arq, maes: maes(t).map((m) => m.arq), guarda: t.guarda }).toEqual({ tela: t.arq, maes: maes(t).map((m) => m.arq), guarda: true });
  });
});
