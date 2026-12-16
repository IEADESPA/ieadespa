// M-2 do portão de 15/12/2026: o menu do módulo Estrutura é o da r36 (montado pelo Svelte em #estruturaMenuRaiz). Os itens antigos "Órgãos" e
// "Catálogos" não estão no desenho: a congregação e a área não os veem mais. A Geral continua com eles embaixo (o cadastro dos órgãos e as cadeiras
// antigas, os catálogos dos níveis), pela classe "so-geral", que o CSS esconde de quem não é da Geral.
const fs = require("fs");
const path = require("path");
const APP = path.join(__dirname, "..", "..", "..", "app");
const ler = (arq) => fs.readFileSync(path.join(APP, arq), "utf8");

describe("o menu do módulo Estrutura: Órgãos e Catálogos só para a Geral (M-2)", () => {
  const html = ler("index.html");
  const inicio = html.indexOf('id="grupoModuloTerritorio"');
  const bloco = html.slice(inicio, html.indexOf("</div>", html.indexOf('id="btnAbaCatalogos"')) + 6);
  const classesDe = (re) => { const m = re.exec(bloco); return m ? m[1].split(/\s+/) : null; };

  test("o bloco do módulo existe, com o menu novo e os dois botões antigos (a prova olha o lugar certo)", () => {
    expect(inicio).toBeGreaterThan(0);
    expect(bloco).toMatch(/id="estruturaMenuRaiz"/);
    expect(bloco).toMatch(/id="btnAbaOrgaos"/);
    expect(bloco).toMatch(/id="btnAbaCatalogos"/);
  });
  test("Órgãos, Catálogos e o divisor deles só aparecem para a Geral", () => {
    expect(classesDe(/<button class="([^"]*)" id="btnAbaOrgaos"/)).toContain("so-geral");
    expect(classesDe(/<button class="([^"]*)" id="btnAbaCatalogos"/)).toContain("so-geral");
    expect(classesDe(/<hr class="([^"]*)" \/>\s*<button class="[^"]*" id="btnAbaOrgaos"/)).toContain("so-geral");
  });
  test("o CSS esconde o so-geral de quem não é da Geral", () => {
    expect(ler("style.css")).toMatch(/body:not\(\.sessao-geral\) \.so-geral \{ display: none !important; \}/);
  });
});
