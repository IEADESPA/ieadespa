// Migração 235 — #217 (22/12/2026): a despesa fixa sai antes de dividir. A migração roda a CADA deploy, então a regra é testada no TEXTO: as colunas e a
// tabela nascem só se não existem; o repasse cobre no máximo o que trouxe; a linha é de um repasse (positiva) ou de um acerto (negativa); a mesma
// despesa, uma vez só por repasse; nada de DROP fora da volta, e a volta para sozinha se alguma fixa já saiu. No SQL Server de verdade: e2e-217b.
const fs = require("fs");
const path = require("path");

const TEXTO = fs.readFileSync(path.join(__dirname, "..", "..", "..", "sql", "migrations", "235_financeiro_despesa_fixa.sql"), "utf8");
const norm = (t) => t.replace(/\s+/g, " ").trim();
const VOLTA = norm((TEXTO.match(/\/\* VOLTA-235([\s\S]*?)VOLTA-235 \*\//) || [])[1] || "");
const CODIGO = norm(TEXTO.replace(/\/\* VOLTA-235[\s\S]*?VOLTA-235 \*\//, "").split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n"));

describe("migração 235: a despesa fixa sai antes de dividir (#217)", () => {
  test("cada coluna, a tabela e cada CHECK só nascem se não existem; zero em tudo o que já está gravado", () => {
    expect(CODIGO).toContain("IF COL_LENGTH(N'dbo.FinRepasses', N'Fixas') IS NULL ALTER TABLE dbo.FinRepasses ADD Fixas DECIMAL(14,2) NOT NULL CONSTRAINT DF_FinRepasses_Fixas DEFAULT 0;");
    expect(CODIGO).toContain("IF COL_LENGTH(N'dbo.FinMesesAcertos', N'DespesasVolta') IS NULL");
    expect(CODIGO).toContain("IF OBJECT_ID(N'dbo.FinDespesasCobertas', N'U') IS NULL");
    expect((CODIGO.match(/IF NOT EXISTS \(SELECT 1 FROM sys\.(check_constraints|indexes)/g) || []).length).toBe(5);
  });
  test("na primeira vez, mês fechado provisório para a migração antes de mexer (o portão, I-1); depois que a coluna Fixas existe, não confere mais", () => {
    const primeiroLote = norm(TEXTO.replace(/\/\* VOLTA-235[\s\S]*?VOLTA-235 \*\//, "").split(/^\s*GO\s*$/im)[0].split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n"));
    // no mesmo lote e antes do ALTER: o THROW encerra o lote, e a coluna não nasce
    expect(primeiroLote).toMatch(/^IF COL_LENGTH\(N'dbo\.FinRepasses', N'Fixas'\) IS NULL AND EXISTS \(SELECT 1 FROM dbo\.FinRepasses WHERE FechamentoProvisorio = 1\) THROW 50235, N'A migração 235 parou sem mudar nada: [^']+', 1; IF COL_LENGTH/);
    expect((CODIGO.match(/\bTHROW\b/g) || []).length).toBe(1);
  });
  test("o repasse aceito cobre no máximo o que trouxe; a linha é de um repasse (positiva) ou de um acerto (negativa)", () => {
    expect(CODIGO).toContain("CHECK (Fixas >= 0 AND Fixas <= Dizimos + OfertaCulto + OfertaVoluntaria AND (Fixas = 0 OR Situacao = N'ACEITO'))");
    expect(CODIGO).toContain("CHECK ((RepasseId IS NOT NULL AND AcertoId IS NULL AND Valor > 0) OR (RepasseId IS NULL AND AcertoId IS NOT NULL AND Valor < 0))");
    expect(CODIGO).toContain("CREATE UNIQUE INDEX UX_FinDespesasCobertas_Repasse ON dbo.FinDespesasCobertas (RepasseId, DespesaId)");
  });
  test("nada de DROP nem UPDATE fora da volta; a volta para sem mexer em nada se alguma fixa já saiu", () => {
    expect(CODIGO).not.toMatch(/\bDROP\b|\bUPDATE\b|\bDELETE\b/);
    expect(VOLTA).toContain("IF EXISTS (SELECT 1 FROM dbo.FinDespesasCobertas) OR EXISTS (SELECT 1 FROM dbo.FinRepasses WHERE Fixas <> 0) THROW 50235");
    expect(VOLTA).toContain("ALTER TABLE dbo.FinRepasses DROP COLUMN Fixas;");
  });
});
