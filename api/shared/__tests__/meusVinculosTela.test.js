// A tela antiga "Meus vínculos" (app/index.html e app/modulos/meus-dados.js) depois do M-1 da #90 (decisão do responsável de 09/12/2026: "SÓ A SECRETARIA
// LIGA"): fica igual à tela nova (Minha vida), só lendo. Sem o formulário de ligar, sem o "Remover" e sem nenhum pedido que grave em /meus-vinculos; o
// servidor também recusa (rotasAutoatendimento.test.js, o describe "só a secretaria liga").
const fs = require("fs");
const path = require("path");
const APP = path.join(__dirname, "..", "..", "..", "app");
const ler = (arq) => fs.readFileSync(path.join(APP, arq), "utf8");

describe("a tela antiga \"Meus vínculos\" só lê", () => {
  const html = ler("index.html");
  const inicio = html.indexOf('id="subMeupainelVinculos"');
  const bloco = html.slice(inicio, html.indexOf("<!-- SUB-ABA:", inicio + 1));
  const js = ler("modulos/meus-dados.js");
  const script = ler("script.js");

  test("o bloco da sub-aba existe (a prova olha o lugar certo)", () => {
    expect(inicio).toBeGreaterThan(0);
    expect(bloco).toMatch(/resultadoListaMeusVinculos/);
  });
  test("sem o formulário de ligar: nem o tipo, nem a matrícula da outra pessoa, nem o botão", () => {
    expect(bloco).not.toMatch(/meuVinculoTipo|meuVinculoMatriculaParente|meuVinculoResponsavelLegal|salvarMeuVinculoAcao|Adicionar Vínculo/);
    expect(bloco).not.toMatch(/Cadastre você mesmo/);
    expect(bloco).toMatch(/secretaria/i);
  });
  test("o módulo não liga nem desliga: sem POST nem DELETE em /meus-vinculos e sem o botão Remover", () => {
    expect(js).not.toMatch(/salvarMeuVinculoAcao|removerMeuVinculoAcao|carregarOpcoesMeuVinculoTipo/);
    expect(js).not.toMatch(/meus-vinculos\/\$\{authMatricula\}\/\$\{/);
    const pedidos = [...js.matchAll(/fetchProtegido\(`\$\{API_BASE\}\/meus-vinculos[^`]*`\s*(,\s*\{[^}]*\})?/g)].map((m) => m[0]);
    expect(pedidos.length).toBeGreaterThan(0);
    for (const p of pedidos) expect(p).not.toMatch(/method:\s*"(POST|DELETE|PUT|PATCH)"/);
    expect(script).not.toMatch(/carregarOpcoesMeuVinculoTipo/);
  });
});
