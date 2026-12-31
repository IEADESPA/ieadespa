// a migração 512 (as colunas ExcluidaEm e ExcluidaPor) roda a cada deploy e fica, sem uso: congregação não se exclui (decisão do responsável de 30/12/2026, o
// registro das filiais fica). O servidor não tem mais caminho nenhum que exclua uma.
const fs = require("fs");
const path = require("path");

const API = path.join(__dirname, "..", "..");
const PASTA = path.join(API, "..", "sql", "migrations");

test("nenhum código do servidor marca uma congregação como excluída nem a apaga", () => {
  const arquivos = [];
  const andar = (pasta) => {
    for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === "__tests__") continue;
      const caminho = path.join(pasta, e.name);
      if (e.isDirectory()) andar(caminho);
      else if (e.name.endsWith(".js")) arquivos.push(caminho);
    }
  };
  andar(API);
  expect(arquivos.length).toBeGreaterThan(300);
  const grava = arquivos.filter((a) => /ExcluidaEm\s*=|DELETE\s+(FROM\s+)?(dbo\.)?Congregacoes\b/i.test(fs.readFileSync(a, "utf8")));
  expect(grava.map((a) => path.relative(API, a))).toEqual([]);
});

describe("migração 512", () => {
  const texto = fs.readFileSync(path.join(PASTA, "512_estrutura_excluir_congregacao.sql"), "utf8");
  const codigo = texto.replace(/\/\* VOLTA-512[\s\S]*?VOLTA-512 \*\//, "").split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");
  test("só nasce o que falta, e nada se apaga nem se regrava", () => {
    expect((codigo.match(/IF COL_LENGTH/g) || []).length).toBe(2);
    expect(codigo).toMatch(/IF NOT EXISTS \(SELECT 1 FROM sys\.check_constraints WHERE name = N'CK_Congregacoes_Excluida'\)/);
    expect(codigo).not.toMatch(/\bUPDATE\b|\bDELETE\b|\bDROP\b/);
  });
  test("a excluída é desativada, com o dia e quem excluiu, e nunca fechada ao mesmo tempo", () => {
    expect(codigo.replace(/\s+/g, " ")).toContain("ExcluidaEm IS NOT NULL AND ExcluidaPor IS NOT NULL AND Ativa = 0 AND FechadaEm IS NULL");
  });
  test("o plano de volta está escrito", () => { expect(texto).toMatch(/VOLTA-512\s+ALTER TABLE dbo\.Congregacoes DROP CONSTRAINT CK_Congregacoes_Excluida;/); });
});
