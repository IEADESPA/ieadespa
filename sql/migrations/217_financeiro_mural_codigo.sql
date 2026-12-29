-- ============================================================
-- Migração 217 — FASE 10, Financeiro (módulo 2), parte 10 (issue #127): a folha do mural com código próprio (A8 do portão de 09/12/2026).
--
-- A folha do mural tem o código dela, impresso com o número da folha (e no QR): FinRepasses.CodigoMural, sorteado quando a Geral aceita o
-- último repasse do mês (o mesmo alfabeto e o mesmo tamanho do recibo, 8 letras e números). O recibo continua com o Codigo dele.
--
-- 1. FinRepasses.CodigoMural NVARCHAR(9) NULL, único quando preenchido, só no último repasse aceito do mês.
-- 2. O que já fechou o mês antes desta migração (a homologação) ganha o código dele, uma vez (na produção não há: nada de 2026 entra).
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla na main por pull request. A 217 fica no banco (ela só acrescenta; o código de antes não a lê).
--  B. O banco (só se a própria 217 der defeito): primeiro a volta A; depois o bloco abaixo, uma vez, num lote só. Perde só os códigos das folhas
--     do mural (as folhas já impressas deixam de se conferir pelo QR); nenhum dinheiro.
/* VOLTA-217
SET XACT_ABORT ON;
BEGIN TRANSACTION;
ALTER TABLE dbo.FinRepasses DROP CONSTRAINT CK_FinRepasses_CodigoMural;
DROP INDEX UX_FinRepasses_CodigoMural ON dbo.FinRepasses;
ALTER TABLE dbo.FinRepasses DROP COLUMN CodigoMural;
COMMIT TRANSACTION;
VOLTA-217 */
-- ============================================================

-- ---- 1. a coluna e o índice único ----
IF COL_LENGTH(N'dbo.FinRepasses', N'CodigoMural') IS NULL
    ALTER TABLE dbo.FinRepasses ADD CodigoMural NVARCHAR(9) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinRepasses_CodigoMural' AND object_id = OBJECT_ID(N'dbo.FinRepasses'))
    CREATE UNIQUE INDEX UX_FinRepasses_CodigoMural ON dbo.FinRepasses (CodigoMural) WHERE CodigoMural IS NOT NULL;
GO

-- ---- 2. o que já fechou o mês ganha o código, uma vez (o sorteio do banco; o mesmo alfabeto do recibo, sem 0/O e 1/I/L) ----
DECLARE @alfabeto NVARCHAR(31) = N'23456789ABCDEFGHJKMNPQRSTUVWXYZ';
DECLARE @id INT, @b VARBINARY(8), @s NVARCHAR(8), @i INT;
WHILE 1 = 1
BEGIN
    SET @id = NULL;
    SELECT TOP 1 @id = RepasseId FROM dbo.FinRepasses WHERE Ultimo = 1 AND Situacao = N'ACEITO' AND CodigoMural IS NULL ORDER BY RepasseId;
    IF @id IS NULL BREAK;
    SET @b = CRYPT_GEN_RANDOM(8);
    SET @s = N'';
    SET @i = 1;
    WHILE @i <= 8
    BEGIN
        SET @s = @s + SUBSTRING(@alfabeto, CAST(SUBSTRING(@b, @i, 1) AS INT) % 31 + 1, 1);
        SET @i = @i + 1;
    END
    IF NOT EXISTS (SELECT 1 FROM dbo.FinRepasses WHERE CodigoMural = LEFT(@s, 4) + N'-' + RIGHT(@s, 4))
        UPDATE dbo.FinRepasses SET CodigoMural = LEFT(@s, 4) + N'-' + RIGHT(@s, 4) WHERE RepasseId = @id AND CodigoMural IS NULL;
END
GO

-- ---- 3. o código do mural só no último repasse aceito do mês ----
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinRepasses_CodigoMural' AND parent_object_id = OBJECT_ID(N'dbo.FinRepasses'))
    ALTER TABLE dbo.FinRepasses WITH CHECK ADD CONSTRAINT CK_FinRepasses_CodigoMural
        CHECK (CodigoMural IS NULL OR (Ultimo = 1 AND Situacao = N'ACEITO'));
GO
