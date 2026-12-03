-- ============================================================
-- Migração 212 — FASE 10, Financeiro (módulo 2), issue #86: OS CENTROS DE CUSTO DOS DEPARTAMENTOS E DAS SECRETARIAS (aprovado por ele em
-- 03/12/2026; o plano em C:/tmp/ieadespa-financeiro/PLANO-CENTROS-DE-CUSTO.md, as telas do r21-tesouro, do r27 e do r21-caixa).
--
-- O dinheiro está todo nas contas da Geral. A Tesouraria Geral lança, na conta geral, as entradas e as saídas de cada departamento e secretaria, e
-- o livro do centro (FinMovimentosCentro, migração 200) separa quanto é de cada um. Fora do 60/40. Em janeiro, só os centros GERAIS; os das
-- congregações e das áreas esperam o módulo de Departamentos e Secretarias.
--
-- 1. FinCentrosCusto.DepartamentoId: o centro de um departamento ou de uma secretaria aponta para o catálogo (Departamentos). Nascem sozinhos os
--    gerais: um por departamento (Tipo DEPARTAMENTO no catálogo) e um por secretaria (SECRETARIA_ADJUNTA), sem congregação e sem área, com o código
--    DEP_<id>. O deploy roda esta migração de novo e ela completa a secretaria que surgir (como a congregação, na 200). O nome que a tela mostra é o
--    do catálogo, lido na hora.
-- 2. FinMovimentosCentro: a ENTRADA (a oferta dos cultos deles, as mensalidades de quem apoia ou outra entrada: a Categoria) e a SAÍDA com o
--    comprovante (a foto da nota ou do recibo, no container privado dos documentos, com o nome começando por "ccm-") e o que foi pago. O estorno
--    continua o da 200 (o movimento contrário, com o motivo, uma vez só).
-- 3. FinSaldosAbertura.GrupoId: o saldo de abertura dos departamentos e das secretarias é lançado num grupo (um comprovante para todos) e o
--    Conselho Fiscal confere o grupo numa conferência só. O GrupoId é o SaldoAberturaId do primeiro do grupo (o primeiro aponta para si mesmo).
--
-- Idempotente: cada coluna, restrição e índice só nasce se faltar; os centros só são semeados se faltarem (nunca regrava um nome).
-- ============================================================

-- ---- 1. o centro do departamento ----
IF COL_LENGTH(N'dbo.FinCentrosCusto', N'DepartamentoId') IS NULL
    ALTER TABLE dbo.FinCentrosCusto ADD DepartamentoId INT NULL CONSTRAINT FK_FinCentrosCusto_Departamento REFERENCES dbo.Departamentos(DepartamentoId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinCentrosCusto_Departamento' AND parent_object_id = OBJECT_ID(N'dbo.FinCentrosCusto'))
    ALTER TABLE dbo.FinCentrosCusto WITH CHECK ADD CONSTRAINT CK_FinCentrosCusto_Departamento
        CHECK ((Tipo IN ('DEPARTAMENTO', 'SECRETARIA') AND DepartamentoId IS NOT NULL) OR (Tipo NOT IN ('DEPARTAMENTO', 'SECRETARIA') AND DepartamentoId IS NULL));
GO
-- um centro é da congregação ou da área, nunca dos dois
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinCentrosCusto_Lugar' AND parent_object_id = OBJECT_ID(N'dbo.FinCentrosCusto'))
    ALTER TABLE dbo.FinCentrosCusto WITH CHECK ADD CONSTRAINT CK_FinCentrosCusto_Lugar CHECK (CongregacaoId IS NULL OR AreaId IS NULL);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinCentrosCusto_Departamento' AND object_id = OBJECT_ID(N'dbo.FinCentrosCusto'))
    CREATE INDEX IX_FinCentrosCusto_Departamento ON dbo.FinCentrosCusto (DepartamentoId);
GO
-- um centro geral por departamento ou secretaria
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinCentrosCusto_DepartamentoGeral' AND object_id = OBJECT_ID(N'dbo.FinCentrosCusto'))
    CREATE UNIQUE INDEX UX_FinCentrosCusto_DepartamentoGeral ON dbo.FinCentrosCusto (DepartamentoId)
        WHERE DepartamentoId IS NOT NULL AND CongregacaoId IS NULL AND AreaId IS NULL;
GO
-- os gerais que nascem sozinhos: só os que faltam (o ministério sem caixa, de outro tipo no catálogo, não ganha centro)
INSERT INTO dbo.FinCentrosCusto (Codigo, Nome, Tipo, DepartamentoId)
SELECT CONCAT(N'DEP_', d.DepartamentoId), LEFT(d.Nome, 150), CASE WHEN d.Tipo = N'DEPARTAMENTO' THEN 'DEPARTAMENTO' ELSE 'SECRETARIA' END, d.DepartamentoId
FROM dbo.Departamentos d
WHERE d.Tipo IN (N'DEPARTAMENTO', N'SECRETARIA_ADJUNTA') AND d.Ativo = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.FinCentrosCusto f WHERE f.DepartamentoId = d.DepartamentoId AND f.CongregacaoId IS NULL AND f.AreaId IS NULL)
  AND NOT EXISTS (SELECT 1 FROM dbo.FinCentrosCusto f WHERE f.Codigo = CONCAT(N'DEP_', d.DepartamentoId));
GO

-- ---- 2. a entrada e a saída no livro do centro ----
SET XACT_ABORT ON;
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE name = N'CK_FinMovimentosCentro_Tipo' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro') AND definition LIKE N'%''ENTRADA''%')
BEGIN
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Tipo' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
        ALTER TABLE dbo.FinMovimentosCentro DROP CONSTRAINT CK_FinMovimentosCentro_Tipo;
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Tipo
        CHECK (Tipo IS NOT NULL AND Tipo IN ('ABERTURA', 'ESTORNO', 'RATEIO', 'REPASSE', 'SAIDA', 'ENTRADA'));
    COMMIT TRANSACTION;
END
GO
IF COL_LENGTH(N'dbo.FinMovimentosCentro', N'Categoria') IS NULL
    ALTER TABLE dbo.FinMovimentosCentro ADD Categoria NVARCHAR(12) NULL;
GO
IF COL_LENGTH(N'dbo.FinMovimentosCentro', N'ComprovanteNome') IS NULL
    ALTER TABLE dbo.FinMovimentosCentro ADD ComprovanteNome NVARCHAR(60) NULL, ComprovanteTipo NVARCHAR(40) NULL, ComprovanteArquivo NVARCHAR(120) NULL;
GO
-- a entrada é maior que zero e diz o que é; só a entrada tem a categoria (o "IS NOT NULL" explícito: o CHECK aceita o desconhecido do NULL)
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Entrada' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Entrada
        CHECK ((Tipo = 'ENTRADA' AND Valor > 0 AND Categoria IS NOT NULL AND Categoria IN ('OFERTA_CULTO', 'MENSALIDADES', 'OUTRA'))
               OR (Tipo <> 'ENTRADA' AND Categoria IS NULL));
GO
-- a saída é menor que zero, com o comprovante e o que foi pago
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Saida' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Saida
        CHECK (Tipo <> 'SAIDA' OR (Valor < 0 AND ComprovanteNome IS NOT NULL AND LEN(LTRIM(RTRIM(ISNULL(Descricao, N'')))) > 0));
GO
-- o comprovante: todo ou nada, só na entrada e na saída, com o nome "ccm-" e o tipo de foto ou PDF (cada parte com o "IS NOT NULL" explícito)
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Comprovante' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Comprovante
        CHECK ((ComprovanteNome IS NULL AND ComprovanteTipo IS NULL AND ComprovanteArquivo IS NULL)
               OR (Tipo IN ('ENTRADA', 'SAIDA') AND ComprovanteNome IS NOT NULL AND ComprovanteNome LIKE N'ccm-%'
                   AND ComprovanteTipo IS NOT NULL AND ComprovanteTipo IN (N'image/jpeg', N'image/png', N'image/webp', N'application/pdf')
                   AND ComprovanteArquivo IS NOT NULL AND LEN(ComprovanteArquivo) > 0));
GO

-- ---- 3. o saldo de abertura em grupo ----
IF COL_LENGTH(N'dbo.FinSaldosAbertura', N'GrupoId') IS NULL
    ALTER TABLE dbo.FinSaldosAbertura ADD GrupoId INT NULL CONSTRAINT FK_FinSaldosAbertura_Grupo REFERENCES dbo.FinSaldosAbertura(SaldoAberturaId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinSaldosAbertura_Grupo' AND object_id = OBJECT_ID(N'dbo.FinSaldosAbertura'))
    CREATE INDEX IX_FinSaldosAbertura_Grupo ON dbo.FinSaldosAbertura (GrupoId);
GO
