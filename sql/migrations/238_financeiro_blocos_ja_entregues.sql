-- ============================================================
-- Migração 238 — Financeiro: os blocos de recibo que já estavam com as congregações quando o sistema começou (issue #316, 29/12/2026).
--
-- As congregações têm blocos antigos, fora de sequência e alguns pela metade. A Tesouraria Geral os registra pelo número do recibo, sem passar pelo
-- lote da gráfica nem pela chegada.
-- 1. FinBlocos.LoteId passa a aceitar NULL: o bloco registrado assim não é de lote nenhum. O lote que cercar os recibos dele continua podendo ser
--    cadastrado, sem criar o bloco de novo (shared/finBlocosDb.js).
-- 2. FinLivroBlocos.JaEstava: a saída do bloco que já estava com a congregação. Ela começa no próximo recibo em branco (PrimeiraFolha); os recibos do
--    bloco antes dele foram usados antes do sistema: não ganham linha em FinFolhas, não são pendência e não entram em conta nenhuma.
--
-- Idempotente. O índice IX_FinBlocos_Lote (da 201) sai e volta igual, na mesma transação: o SQL Server não muda a coluna de um índice.
-- ============================================================
SET XACT_ABORT ON;
IF COLUMNPROPERTY(OBJECT_ID(N'dbo.FinBlocos'), N'LoteId', 'AllowsNull') = 0
BEGIN
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinBlocos_Lote' AND object_id = OBJECT_ID(N'dbo.FinBlocos'))
        DROP INDEX IX_FinBlocos_Lote ON dbo.FinBlocos;
    ALTER TABLE dbo.FinBlocos ALTER COLUMN LoteId INT NULL;
    CREATE INDEX IX_FinBlocos_Lote ON dbo.FinBlocos (LoteId, UltimaFolha) INCLUDE (ChegouEm);
    COMMIT TRANSACTION;
END
GO
IF COL_LENGTH(N'dbo.FinLivroBlocos', N'JaEstava') IS NULL
    ALTER TABLE dbo.FinLivroBlocos ADD JaEstava BIT NOT NULL CONSTRAINT DF_FinLivroBlocos_JaEstava DEFAULT 0;
GO
-- só a saída pode ser "já estava"
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinLivroBlocos_JaEstava' AND parent_object_id = OBJECT_ID(N'dbo.FinLivroBlocos'))
    ALTER TABLE dbo.FinLivroBlocos WITH CHECK ADD CONSTRAINT CK_FinLivroBlocos_JaEstava CHECK (JaEstava = 0 OR Tipo = 'SAIDA');
GO

/* VOLTA-238 (só à mão, com a cópia do banco): para sem mexer em nada se algum bloco já foi registrado assim.
SET XACT_ABORT ON;
IF EXISTS (SELECT 1 FROM dbo.FinBlocos WHERE LoteId IS NULL) OR EXISTS (SELECT 1 FROM dbo.FinLivroBlocos WHERE JaEstava = 1)
    THROW 50238, N'A volta da 238 parou: já há bloco registrado como "já estava na congregação".', 1;
BEGIN TRANSACTION;
ALTER TABLE dbo.FinLivroBlocos DROP CONSTRAINT CK_FinLivroBlocos_JaEstava;
ALTER TABLE dbo.FinLivroBlocos DROP CONSTRAINT DF_FinLivroBlocos_JaEstava;
ALTER TABLE dbo.FinLivroBlocos DROP COLUMN JaEstava;
DROP INDEX IX_FinBlocos_Lote ON dbo.FinBlocos;
ALTER TABLE dbo.FinBlocos ALTER COLUMN LoteId INT NOT NULL;
CREATE INDEX IX_FinBlocos_Lote ON dbo.FinBlocos (LoteId, UltimaFolha) INCLUDE (ChegouEm);
COMMIT TRANSACTION;
VOLTA-238 */
