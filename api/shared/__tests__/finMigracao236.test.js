// Migração 236 — #218 (22/12/2026): a despesa da congregação na fila do Conselho Fiscal. A migração roda a CADA deploy, então a regra é testada no TEXTO: a
// coluna, a trava e o índice nascem só se não existem; uma nota é uma coisa só (repasse, movimento ou despesa); a trava nova entra antes de a velha sair; a
// volta para sozinha se o Conselho já conferiu alguma despesa. No SQL Server de verdade: e2e-218b.
const fs = require("fs");
const path = require("path");

const TEXTO = fs.readFileSync(path.join(__dirname, "..", "..", "..", "sql", "migrations", "236_financeiro_despesa_conselho.sql"), "utf8");
const norm = (t) => t.replace(/\s+/g, " ").trim();
const VOLTA = norm((TEXTO.match(/\/\* VOLTA-236([\s\S]*?)VOLTA-236 \*\//) || [])[1] || "");
const CODIGO = norm(TEXTO.replace(/\/\* VOLTA-236[\s\S]*?VOLTA-236 \*\//, "").split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n"));

describe("migração 236: a despesa na fila do Conselho Fiscal (#218)", () => {
  test("a coluna, a trava e o índice só nascem se não existem", () => {
    expect(CODIGO).toContain("IF COL_LENGTH(N'dbo.FinNotas', N'DespesaId') IS NULL ALTER TABLE dbo.FinNotas ADD DespesaId INT NULL");
    expect((CODIGO.match(/IF NOT EXISTS \(SELECT 1 FROM sys\.(check_constraints|indexes)/g) || []).length).toBe(2);
    expect(CODIGO).toContain("CREATE UNIQUE INDEX UX_FinNotas_Despesa ON dbo.FinNotas (DespesaId) WHERE DespesaId IS NOT NULL;");
  });
  test("a trava nova (uma das três) entra antes de a velha sair; nenhuma linha é apagada nem mudada", () => {
    const nova = CODIGO.indexOf("ADD CONSTRAINT CK_FinNotas_UmaSo"), velha = CODIGO.indexOf("DROP CONSTRAINT CK_FinNotas_Uma;");
    expect(nova).toBeGreaterThan(0);
    expect(velha).toBeGreaterThan(nova);
    expect(CODIGO).not.toMatch(/\bUPDATE\b|\bDELETE\b|DROP (TABLE|COLUMN)/);
  });
  test("a volta para sem mexer em nada se o Conselho Fiscal já conferiu despesa", () => {
    expect(VOLTA).toContain("IF EXISTS (SELECT 1 FROM dbo.FinNotas WHERE DespesaId IS NOT NULL) THROW 50236");
    expect(VOLTA).toContain("ALTER TABLE dbo.FinNotas DROP COLUMN DespesaId;");
    expect(VOLTA).toContain("ADD CONSTRAINT CK_FinNotas_Uma CHECK");
  });
});
