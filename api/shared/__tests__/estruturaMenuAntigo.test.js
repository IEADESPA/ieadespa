// O menu do módulo Estrutura é o da r36 (montado pelo Svelte em #estruturaMenuRaiz). Os itens antigos "Órgãos" e "Catálogos" não estão no desenho:
// a congregação e a área não os veem (M-2 do portão de 15/12/2026, a classe "so-geral"). Desde a #196 (22/12/2026) eles guardam só o que ainda não tem
// tela nova: o cadastro dos órgãos com as cadeiras, os 7 catálogos e o nome (com o "como chegar") da congregação e da área. O botão antigo "Estrutura",
// o formulário grande das congregações, os níveis do território e o editor dos órgãos locais saíram da tela.
const fs = require("fs");
const path = require("path");
const APP = path.join(__dirname, "..", "..", "..", "app");
const ler = (arq) => fs.readFileSync(path.join(APP, arq), "utf8").replace(/\r\n/g, "\n");
const html = ler("index.html");
const entre = (de, ate) => { const i = html.indexOf(de); return i < 0 ? "" : html.slice(i, html.indexOf(ate, i)); };

describe("o menu do módulo Estrutura: Órgãos e Catálogos só para a Geral (M-2)", () => {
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
  test("#196: o botão antigo \"Estrutura\" saiu; nas abas antigas, quem leva de volta é o menu novo", () => {
    expect(html).not.toMatch(/btnAbaEstrutura/);
    expect(ler("modulos/casca.js")).not.toMatch(/btnAbaEstrutura/);
  });
});

describe("#196: as abas antigas só guardam o que ainda não tem tela nova", () => {
  const orgaos = entre('<div id="abaOrgaos"', '<div id="abaEstrutura"');
  const catalogos = entre('<div id="abaCatalogos"', '<div id="abaPermissoes"');
  const js = ler("modulos/catalogos-estrutura.js");
  const lista = (nome) => { const m = new RegExp(`const ${nome} = \\[([^\\]]*)\\]`).exec(js); return m ? m[1].match(/"[^"]+"/g).map((x) => x.slice(1, -1)) : null; };

  test("Órgãos: o cadastro (com quórum e faltas) e a lista de cadeiras ficam; o editor dos órgãos locais saiu", () => {
    for (const id of ["orgaoSigla", "orgaoQuorumMinimo", "orgaoQuorumDeliberativo", "orgaoFaltasPerda", "assentoOrgao", "assentoMatricula", "resultadoListaAssentos"]) expect(orgaos).toContain(`id="${id}"`);
    expect(orgaos).not.toMatch(/orgaosLocaisConteudo/);
    expect(js).not.toMatch(/montarOrgaosLocais|ORGAOS_LOCAIS_ORDEM/);
  });
  test("Catálogos: os 7 catálogos ficam; os níveis do território e o formulário grande saíram", () => {
    expect(lista("CATALOGOS_ORDEM")).toEqual(["statuses", "situacoes", "departamentos", "cargosMinisteriais", "tiposConsagracao", "prazos", "tiposVinculoFamiliar"]);
    expect(catalogos).toContain('id="catalogosConteudo"');
    expect(catalogos).not.toMatch(/estruturaConteudo|congDetEndereco|congDetAreaId|congDetHorarios|congDetLat/);
    expect(js).not.toMatch(/ESTRUTURA_ORDEM|CongregacaoDetalheAcao/);
  });
  test("o nome da congregação (com como chegar, o perfil do Google e o ano) e o da área continuam a mudar aqui, e o pedido leva só esses campos", () => {
    for (const id of ["renCongregacao", "renCongNome", "renCongComoChegar", "renCongGoogle", "renCongAno", "renArea", "renAreaNome"]) expect(catalogos).toContain(`id="${id}"`);
    const corpo = (fn) => (new RegExp(`async function ${fn}\\(\\)[\\s\\S]*?\\n}\\n`).exec(js) || [""])[0];
    expect(corpo("salvarNomeCongregacao")).toMatch(/notaEndereco[\s\S]*googleMapsPlaceQuery[\s\S]*fundacaoAno/);
    expect(corpo("salvarNomeCongregacao")).not.toMatch(/areaId|ativa|endereco:|slug/);
    expect(corpo("salvarNomeArea")).not.toMatch(/regiaoId|ativa/);
  });
  test("o Conselho Fiscal não se escolhe mais na lista genérica de cadeiras: ele tem o bloco próprio em Órgãos Centrais", () => {
    expect(ler("modulos/reunioes.js")).toMatch(/orgaos\.filter\(o => o\.sigla !== "CONSELHO_FISCAL"\)\.map\(o => `<option/);
    expect(html).toContain('id="blocoConselhoFiscal"');
  });
  test("nenhum texto manda a pessoa cadastrar o território ou a congregação em Catálogos", () => {
    for (const arq of ["modulos/distritos.js", "modulos/territorio.js"]) expect(ler(arq)).not.toMatch(/em Catálogos|Catálogos →/);
  });
});
