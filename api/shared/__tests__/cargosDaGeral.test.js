// #242 — os cargos da Geral postos na Estrutura (a diretoria e o Conselho Fiscal): cada cargo tem UM papel (o acesso) e UMA cadeira (a que o Financeiro lê).
// A lista mora em shared/cargosDaGeral.js; a migração 226 cria os cargos e os papéis que faltam. Este teste segura os três lados juntos: a lista, os
// catálogos das cadeiras (shared/diretoria.js) e as migrações (400 e 226).
const fs = require("fs");
const path = require("path");
const G = require("../cargosDaGeral");
const { CARGOS_DIRETORIA, CARGOS_CONSELHO_FISCAL } = require("../diretoria");

const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
const NOME = fs.readdirSync(PASTA).find((n) => n.startsWith("226_"));
const TEXTO = NOME ? fs.readFileSync(path.join(PASTA, NOME), "utf8") : "";
const T400 = fs.readFileSync(path.join(PASTA, "400_estrutura_cargos_e_ficha.sql"), "utf8");
const CODIGO = TEXTO.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");

describe("a lista: um cargo, um papel, uma cadeira", () => {
  test("todas as cadeiras da Diretoria e do Conselho Fiscal têm um cargo, sem repetir nem sobrar", () => {
    const de = (orgao) => G.CARGOS_DA_GERAL.filter((c) => c.orgao === orgao).map((c) => c.cadeira).sort();
    expect(de("DIRETORIA_EXECUTIVA")).toEqual(Object.keys(CARGOS_DIRETORIA).sort());
    expect(de("CONSELHO_FISCAL")).toEqual(Object.keys(CARGOS_CONSELHO_FISCAL).sort());
    expect(new Set(G.CARGOS_DA_GERAL.map((c) => c.cargo)).size).toBe(G.CARGOS_DA_GERAL.length);
  });
  test("quem é igual tem o mesmo papel; os titulares votam e os suplentes têm outro papel", () => {
    const papel = (cargo) => G.doCargo(cargo).papel;
    expect(papel("Presidente")).toBe("Presidente");
    expect(["Secretário Geral", "2º Secretário Geral", "3º Secretário Geral"].map(papel)).toEqual(Array(3).fill("Secretário Geral"));
    expect(["Tesoureiro Geral", "2º Tesoureiro Geral"].map(papel)).toEqual(Array(2).fill("Tesoureiro"));
    expect(papel("1º Titular do Conselho Fiscal")).toBe("Conselho Fiscal");
    expect(papel("1º Suplente do Conselho Fiscal")).toBe("Suplente do Conselho Fiscal");
    expect(G.doCargo("Dirigente")).toBeNull();
  });
});

describe("a migração 226: só acrescenta os cargos e os papéis que faltam", () => {
  test("cada cargo da lista está na 400 ou na 226, com uma posição só, e o papel novo nasce com o acesso certo", () => {
    expect(NOME).toBe("226_estrutura_diretoria_da_geral.sql");
    for (const { cargo } of G.CARGOS_DA_GERAL) {
      const linha = (t) => new RegExp(`\\(N'${cargo}', N'GERAL', 1, \\d+\\)`).test(t);
      expect([cargo, linha(T400) || linha(CODIGO)]).toEqual([cargo, true]);
      expect([cargo, linha(T400) && linha(CODIGO)]).toEqual([cargo, false]);
    }
    expect(CODIGO).toMatch(/\(N'Vice-Presidente', NULL\)/);
    expect(CODIGO).toMatch(/\(N'Conselho Fiscal', N'conselho_fiscal'\)/);
    expect(CODIGO).toMatch(/\(N'Suplente do Conselho Fiscal', NULL\)/);
  });
  test("o nome do papel tomado noutro nível: o da Geral nasce com \"(Geral)\", um para cada papel dos cargos, e os dois nomes são reservados", () => {
    const segundo = CODIGO.slice(CODIGO.indexOf("CopiaDoMesmoNome"));
    for (const papel of G.PAPEIS_DOS_CARGOS) expect([papel, new RegExp(`\\(N'${papel}', [01], `).test(segundo)]).toEqual([papel, true]);
    // o nome é único seja qual for o nível: nenhum INSERT olha só o nível da Geral
    expect(CODIGO).not.toMatch(/WHERE NOT EXISTS \(SELECT 1 FROM dbo\.Papeis p WHERE p\.Nome = v\.Nome AND p\.Nivel = N'GLOBAL'\)/);
    expect([...G.PAPEIS_RESERVADOS].sort()).toEqual(G.PAPEIS_DOS_CARGOS.flatMap((p) => [p, `${p} (Geral)`]).concat(G.PAPEL_DO_LIDER_GERAL).sort());
  });
  test("a confirmação: a tabela nasce vazia, e o aviso do deploy diz só quantos esperam", () => {
    expect(CODIGO).toMatch(/CREATE TABLE dbo\.EstruturaAcessosConfirmados/);
    expect(CODIGO).not.toMatch(/INSERT INTO dbo\.EstruturaAcessosConfirmados/);
    expect(CODIGO).toMatch(/PRINT N'AVISO migração 226: ' \+ CAST\(@esperam/);
  });
  test("não muda nem apaga nada, e só insere o que não existe", () => {
    expect(CODIGO).not.toMatch(/\b(UPDATE|DELETE|DROP|ALTER|TRUNCATE|MERGE)\b/i);
    expect((CODIGO.match(/INSERT INTO/g) || []).length).toBe(3);
    expect((CODIGO.match(/WHERE NOT EXISTS/g) || []).length).toBe(3);
    expect(TEXTO).toMatch(/Volta/);
  });
});
