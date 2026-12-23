// Migração 219 — #137 (18/12/2026): as despesas da congregação. A migração roda a CADA deploy, então a regra é testada no TEXTO: (1) cada tabela
// nasce só se não existe; (2) o banco segura as situações e o que cada uma exige (o jeito comum ou fixa a partir do aceite, a decisão com quem e
// quando, o motivo da recusa, o Presidente, o pagamento com o dia e de onde); (3) a série que repete tem um mês só por série; (4) a nota e o
// comprovante, todo ou nada, com o nome do arquivo próprio; (5) os tipos da r38 só com a tabela vazia (o que a Geral mudar fica); (6) nada de DROP
// fora do comentário da volta, e a volta para sem mexer em nada com uma despesa gravada. A prova no SQL Server de verdade: o e2e-219.
const fs = require("fs");
const path = require("path");

const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
const NOME = fs.readdirSync(PASTA).find((n) => n.startsWith("219_"));
const TEXTO = NOME ? fs.readFileSync(path.join(PASTA, NOME), "utf8") : "";
const VOLTA = (TEXTO.match(/\/\* VOLTA-219([\s\S]*?)VOLTA-219 \*\//) || [])[1] || "";
const semVolta = TEXTO.replace(/\/\* VOLTA-219[\s\S]*?VOLTA-219 \*\//, "");
const semComentarios = (t) => t.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");
const norm = (t) => t.replace(/\s+/g, " ").trim();
const CODIGO = norm(semComentarios(semVolta));

describe("migração 219: as despesas da congregação (#137)", () => {
  test("existe, na faixa do Financeiro (a 200), logo depois da 218", () => {
    expect(NOME).toBe("219_financeiro_despesas.sql");
  });

  test("as três tabelas: só se não existem", () => {
    for (const t of ["FinDespesaTipos", "FinDespesasLimites", "FinDespesas"]) {
      expect(CODIGO).toContain(`IF OBJECT_ID(N'dbo.${t}', N'U') IS NULL BEGIN CREATE TABLE dbo.${t} (`);
    }
  });

  test("os tipos: o nome único; o desligado com quem, quando e o motivo; os da r38 só com a tabela vazia", () => {
    expect(CODIGO).toContain("CONSTRAINT UQ_FinDespesaTipos_Nome UNIQUE (Nome)");
    expect(CODIGO).toMatch(/CK_FinDespesaTipos_Desligado CHECK \(\(Ativo = 1 AND DesligadoPor IS NULL AND DesligadoEm IS NULL AND DesligadoMotivo IS NULL\) OR \(Ativo = 0 AND DesligadoPor IS NOT NULL AND DesligadoEm IS NOT NULL AND DesligadoMotivo IS NOT NULL/);
    expect(CODIGO).toContain("IF NOT EXISTS (SELECT 1 FROM dbo.FinDespesaTipos) INSERT INTO dbo.FinDespesaTipos (Nome, Exemplo) VALUES");
    for (const t of ["Luz", "Água", "Aluguel", "Internet e telefone", "Gás", "Limpeza", "Manutenção", "Material de escritório", "Som e instrumentos", "Outras"]) {
      expect(CODIGO).toContain(`(N'${t}', N'`);
    }
    expect(CODIGO).not.toContain("Combustível");
  });

  test("o valor do Presidente: maior que zero, com quem mudou e quando (a lista das mudanças); começa em R$ 5.000,00 (a decisão dele de 18/12)", () => {
    expect(CODIGO).toContain("CONSTRAINT CK_FinDespesasLimites_Valor CHECK (Valor > 0)");
    // a linha de partida não tem quem mudou (é a decisão dele, gravada pela migração); as mudanças pela tela têm
    expect(CODIGO).toMatch(/MudadoPor\s+INT NULL REFERENCES dbo\.MembroReferencia\(MembroId\)/);
    expect(norm(CODIGO)).toContain("IF NOT EXISTS (SELECT 1 FROM dbo.FinDespesasLimites) INSERT INTO dbo.FinDespesasLimites (Valor, MudadoPor) VALUES (5000.00, NULL);");
  });

  test("a despesa: as situações, quem paga, o jeito só depois do aceite, o mês no dia 1 e o valor maior que zero", () => {
    expect(CODIGO).toContain("CHECK (Situacao IN (N'ESPERA', N'NAO_ACEITA', N'PRESIDENTE', N'NAO_AUTORIZADA', N'ACEITA', N'PAGA', N'NAO_HOUVE'))");
    expect(CODIGO).toContain("CHECK (QuemPaga IN (N'GERAL', N'CONGREGACAO'))");
    expect(CODIGO).toContain("CHECK ((Jeito IS NULL AND Situacao IN (N'ESPERA', N'NAO_ACEITA', N'NAO_HOUVE')) OR (Jeito IS NOT NULL AND Jeito IN (N'COMUM', N'FIXA') AND Situacao IN (N'PRESIDENTE', N'NAO_AUTORIZADA', N'ACEITA', N'PAGA')))");
    expect(CODIGO).toContain("CONSTRAINT CK_FinDespesas_Mes CHECK (Mes = DATEFROMPARTS(YEAR(Mes), MONTH(Mes), 1))");
    expect(CODIGO).toContain("CONSTRAINT CK_FinDespesas_Valor CHECK (Valor > 0)");
  });

  test("a decisão da Geral (aceitar ou não) com quem e quando; o motivo só na recusa", () => {
    expect(CODIGO).toContain("CHECK ((Situacao IN (N'ESPERA', N'NAO_HOUVE') AND DecididoPor IS NULL AND DecididoEm IS NULL AND Motivo IS NULL)");
    expect(CODIGO).toContain("(Situacao = N'NAO_ACEITA' AND DecididoPor IS NOT NULL AND DecididoEm IS NOT NULL AND Motivo IS NOT NULL AND LEN(Motivo) > 0)");
  });

  test("o Presidente: só na que foi a ele (PeloPresidente); o motivo só quando não autorizou; a que não foi, nada dele", () => {
    expect(CODIGO).toMatch(/CONSTRAINT CK_FinDespesas_Presidente CHECK \(/);
    expect(CODIGO).toContain("(Situacao = N'PRESIDENTE' AND PeloPresidente = 1 AND PresidentePor IS NULL AND PresidenteEm IS NULL AND MotivoPresidente IS NULL)");
    expect(CODIGO).toContain("(Situacao = N'NAO_AUTORIZADA' AND PeloPresidente = 1 AND PresidentePor IS NOT NULL AND PresidenteEm IS NOT NULL AND MotivoPresidente IS NOT NULL AND LEN(MotivoPresidente) > 0)");
    expect(CODIGO).toContain("(Situacao IN (N'ACEITA', N'PAGA') AND PeloPresidente = 1 AND PresidentePor IS NOT NULL AND PresidenteEm IS NOT NULL AND MotivoPresidente IS NULL)");
    expect(CODIGO).toContain("(Situacao NOT IN (N'PRESIDENTE', N'NAO_AUTORIZADA') AND PeloPresidente = 0 AND PresidentePor IS NULL AND PresidenteEm IS NULL AND MotivoPresidente IS NULL)");
  });

  test("o pagamento: só na paga, com quem, quando, o dia e de onde; o comprovante, todo ou nada, com o nome \"dsc-\"", () => {
    expect(CODIGO).toContain("(Situacao = N'PAGA' AND PagoPor IS NOT NULL AND PagoEm IS NOT NULL AND PagoDia IS NOT NULL AND PagoDe IS NOT NULL AND PagoDe IN (N'CONTA_GERAL', N'ESPECIE'))");
    expect(CODIGO).toContain("(Situacao <> N'PAGA' AND PagoPor IS NULL AND PagoEm IS NULL AND PagoDia IS NULL AND PagoDe IS NULL AND ComprovanteNome IS NULL)");
    expect(CODIGO).toContain("ComprovanteNome LIKE N'dsc-%'");
  });

  test("quem autorizou não paga a mesma despesa (a regra dele de 22/12/2026): o banco também segura", () => {
    // fora do CREATE TABLE (o M-1 do portão de 23/12): nasce também no banco que já tem a tabela, e só se ainda não existe
    expect(CODIGO).toContain("GO IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinDespesas_QuemAutorizouNaoPaga' AND parent_object_id = OBJECT_ID(N'dbo.FinDespesas')) ALTER TABLE dbo.FinDespesas WITH CHECK ADD CONSTRAINT CK_FinDespesas_QuemAutorizouNaoPaga CHECK (PagoPor <> PresidentePor); GO");
    expect(CODIGO.match(/ADD CONSTRAINT CK_FinDespesas_QuemAutorizouNaoPaga|CONSTRAINT CK_FinDespesas_QuemAutorizouNaoPaga CHECK/g)).toHaveLength(1);
  });

  test("a nota: todo ou nada, foto ou PDF, com o nome \"dsn-\", quem e quando", () => {
    expect(CODIGO).toContain("NotaNome LIKE N'dsn-%'");
    expect(CODIGO).toContain("NotaTipo IN (N'image/jpeg', N'image/png', N'image/webp', N'application/pdf')");
    expect(CODIGO).toContain("NotaPor IS NOT NULL AND NotaEm IS NOT NULL");
  });

  test("a série que repete: um mês só por série; sem série, não repete; o \"não houve\" só da série e sem nota", () => {
    expect(CODIGO).toContain("CREATE UNIQUE INDEX UX_FinDespesas_Serie ON dbo.FinDespesas (SerieId, SerieMes) WHERE SerieId IS NOT NULL");
    expect(CODIGO).toContain("CHECK ((SerieId IS NULL AND SerieMes IS NULL AND Repete = 0) OR (SerieId IS NOT NULL AND SerieMes IS NOT NULL AND SerieMes = DATEFROMPARTS(YEAR(SerieMes), MONTH(SerieMes), 1)))");
    expect(CODIGO).toContain("CHECK (Situacao <> N'NAO_HOUVE' OR SerieId IS NOT NULL)");
    expect(CODIGO).toContain("CHECK (Situacao <> N'NAO_HOUVE' OR NotaNome IS NULL)");
  });

  test("os índices da lista da congregação, da fila da Geral e do tipo", () => {
    expect(CODIGO).toContain("CREATE INDEX IX_FinDespesas_Congregacao ON dbo.FinDespesas (CongregacaoId, Mes)");
    expect(CODIGO).toContain("CREATE INDEX IX_FinDespesas_Fila ON dbo.FinDespesas (Situacao, CongregacaoId) WHERE Situacao IN (N'ESPERA', N'PRESIDENTE', N'ACEITA')");
    expect(CODIGO).toContain("CREATE INDEX IX_FinDespesas_Tipo ON dbo.FinDespesas (TipoId)");
  });

  test("nada de DROP fora da volta; a volta para sem mexer em nada com uma despesa gravada", () => {
    expect(CODIGO).not.toMatch(/\bDROP\b/i);
    expect(norm(VOLTA)).toContain("IF EXISTS (SELECT 1 FROM dbo.FinDespesas) THROW 50219");
    expect(norm(VOLTA)).toContain("DROP TABLE dbo.FinDespesas; DROP TABLE dbo.FinDespesasLimites; DROP TABLE dbo.FinDespesaTipos;");
  });
});
