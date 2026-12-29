// Migração 218 — #159 (16/12/2026, o plano aprovado em docs/plano/fin-reabrir-159-plano.md): reabrir um mês fechado refaz o relatório da
// congregação. A migração roda a CADA deploy, então a regra é testada no TEXTO: (1) a tabela do acerto nasce só se não existe, com a chave única
// (o fechamento, a congregação e o mês) e a diferença igual ao depois menos o antes; (2) o tipo ACERTO entra no CHECK dos movimentos dos centros
// sem perder nenhum tipo de antes, numa transação; (3) todo ACERTO aponta para a linha do acerto, e nenhum outro tipo aponta; (4) nada de DROP
// fora do comentário da volta, e a volta para sem mexer em nada com um acerto gravado. A prova no SQL Server de verdade: e2e-159 (a 218 três vezes).
const fs = require("fs");
const path = require("path");

const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
const NOME = fs.readdirSync(PASTA).find((n) => n.startsWith("218_"));
const TEXTO = NOME ? fs.readFileSync(path.join(PASTA, NOME), "utf8") : "";
const VOLTA = (TEXTO.match(/\/\* VOLTA-218([\s\S]*?)VOLTA-218 \*\//) || [])[1] || "";
const semVolta = TEXTO.replace(/\/\* VOLTA-218[\s\S]*?VOLTA-218 \*\//, "");
const semComentarios = (t) => t.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");
const norm = (t) => t.replace(/\s+/g, " ").trim();
const CODIGO = norm(semComentarios(semVolta));

describe("migração 218: o acerto da reabertura (#159)", () => {
  test("existe, na faixa do Financeiro (a 200)", () => {
    expect(NOME).toBe("218_financeiro_reabertura_acerto.sql");
  });

  test("a tabela do acerto: só se não existe; um acerto por relatório em cada fechamento; a diferença é o depois menos o antes", () => {
    expect(CODIGO).toContain("IF OBJECT_ID(N'dbo.FinMesesAcertos', N'U') IS NULL BEGIN CREATE TABLE dbo.FinMesesAcertos (");
    expect(CODIGO).toContain("CONSTRAINT UQ_FinMesesAcertos UNIQUE (FechamentoId, CongregacaoId, Mes)");
    expect(CODIGO).toMatch(/Diferenca = ParteDepois - ParteAntes/);
    expect(CODIGO).toContain("CREATE INDEX IX_FinMesesAcertos_Congregacao ON dbo.FinMesesAcertos (CongregacaoId, Mes)");
  });

  test("o tipo ACERTO entra no CHECK dos movimentos, com todos os tipos de antes, numa transação e só uma vez", () => {
    expect(CODIGO).toContain("definition LIKE N'%''ACERTO''%'");
    expect(CODIGO).toContain("BEGIN TRANSACTION;");
    expect(CODIGO).toContain("CHECK (Tipo IS NOT NULL AND Tipo IN ('ABERTURA', 'ESTORNO', 'RATEIO', 'REPASSE', 'SAIDA', 'ENTRADA', 'ACERTO'))");
  });

  test("todo ACERTO aponta para a linha do acerto (com índice), e nenhum outro tipo aponta", () => {
    expect(CODIGO).toContain("ALTER TABLE dbo.FinMovimentosCentro ADD AcertoId INT NULL CONSTRAINT FK_FinMovimentosCentro_Acerto REFERENCES dbo.FinMesesAcertos(AcertoId)");
    expect(CODIGO).toContain("CREATE INDEX IX_FinMovimentosCentro_Acerto ON dbo.FinMovimentosCentro (AcertoId) WHERE AcertoId IS NOT NULL");
    expect(CODIGO).toContain("CHECK ((Tipo = 'ACERTO' AND AcertoId IS NOT NULL) OR (Tipo <> 'ACERTO' AND AcertoId IS NULL))");
  });

  test("nada de DROP fora da volta (a não ser o CHECK trocado na transação); a volta para com um acerto gravado", () => {
    const drops = [...CODIGO.matchAll(/DROP [A-Z]+ \w+/g)].map((m) => m[0]);
    expect(drops).toEqual(["DROP CONSTRAINT CK_FinMovimentosCentro_Tipo"]);
    expect(norm(VOLTA)).toContain("IF EXISTS (SELECT 1 FROM dbo.FinMesesAcertos) OR EXISTS (SELECT 1 FROM dbo.FinMovimentosCentro WHERE Tipo = 'ACERTO') THROW 50218");
    expect(norm(VOLTA)).toContain("DROP TABLE dbo.FinMesesAcertos;");
  });
});
