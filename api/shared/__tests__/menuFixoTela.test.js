// #312 (29/12/2026): o menu da esquerda fica como a pessoa deixou. Só o ☰ (alternarMenuRecolhidoCasca) e a abertura da página, que lê a escolha guardada,
// mexem na classe "recolhido" da barra; nenhuma tela, nova ou antiga, encolhe o menu sozinha. No navegador: tools/front-membros/prova-celular.js, SO=menu.
const fs = require("fs");
const path = require("path");
const RAIZ = path.join(__dirname, "..", "..", "..");
const arquivos = (pasta, ext) => fs.readdirSync(path.join(RAIZ, pasta), { recursive: true }).map(String).filter((n) => ext.test(n)).map((n) => path.join(pasta, n));
const ler = (f) => fs.readFileSync(path.join(RAIZ, f), "utf8");
const MEXE = /menuRecolhido\s*[(:]|classList\s*\.\s*(?:add|remove|toggle)\(\s*["']recolhido["']/g;

describe("o menu da esquerda não encolhe sozinho (#312)", () => {
  test("as telas Svelte e o build delas não mandam no menu", () => {
    const fontes = [...arquivos("front/src", /\.(ts|svelte)$/), ...arquivos("app/svelte", /\.js$/)];
    expect(fontes.length).toBeGreaterThan(100);
    expect(fontes.filter((f) => ler(f).match(MEXE))).toEqual([]);
  });
  test("na casca, só o ☰ e a abertura da página, com a escolha guardada", () => {
    const linhas = ["app/script.js", ...arquivos("app/modulos", /\.js$/)].flatMap((f) => ler(f).split(/\r?\n/).filter((l) => l.match(MEXE)).map((l) => `${path.basename(f)}: ${l.trim()}`));
    expect(linhas).toEqual([
      'casca.js: sb.classList.toggle("recolhido", recolher);',
      expect.stringMatching(/^casca\.js: try \{ if \(localStorage\.getItem\(CHAVE_MENU_RECOLHIDO\) === "1" && window\.innerWidth > 640\)/)
    ]);
  });
});
