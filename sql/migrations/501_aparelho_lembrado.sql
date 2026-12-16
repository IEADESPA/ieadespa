-- ============================================================
-- Migração 501 — o APARELHO LEMBRADO (login novo, issue #120, 03/12/2026).
--
-- Decisão do responsável (03/12/2026): o aparelho fica lembrado e não pede a senha a cada abertura; "Sair" e o encerrar sessões continuam valendo.
-- Como (api/shared/aparelhoLembrado.js): a sessão de 12 h continua igual; quem marca "Lembrar este aparelho" recebe um cookie que só o servidor lê
-- (HttpOnly, Secure, SameSite=Strict, só para /api/auth), preso à MESMA linha de SessoesAtivas. A rota auth/renovar troca o cookie por uma sessão nova de
-- 12 h. Aqui fica só o hash (SHA-256) do segredo do cookie, nunca o segredo: o atual e o anterior (que vale 1 minuto depois da troca, para duas abas
-- abertas juntas) e até quando o aparelho fica lembrado (30 dias sem uso). Encerrar a sessão (sair, "Minhas sessões", troca de senha, cargo, saída do
-- rol) encerra o aparelho também: a linha é a mesma.
--
-- O índice filtrado serve ao "derrubar todas as sessões" (auth.revogarTodasAsSessoes), que passa a olhar também as sessões antigas lembradas.
-- Número 501: a faixa do login (500–509). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID(N'dbo.SessoesAtivas', N'U') IS NOT NULL AND COL_LENGTH(N'dbo.SessoesAtivas', N'AparelhoHash') IS NULL
    ALTER TABLE dbo.SessoesAtivas ADD
        AparelhoHash          VARBINARY(32) NULL,       -- SHA-256 do segredo do cookie de hoje
        AparelhoAnteriorHash  VARBINARY(32) NULL,       -- o do segredo anterior (vale até AparelhoAnteriorAte)
        AparelhoAnteriorAte   DATETIME2 NULL,
        LembrarAte            DATETIME2 NULL;           -- nulo = não lembrado; cada uso empurra 30 dias
GO

IF OBJECT_ID(N'dbo.SessoesAtivas', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_SessoesAtivas_Lembradas' AND object_id = OBJECT_ID(N'dbo.SessoesAtivas'))
BEGIN
    BEGIN TRY
        EXEC (N'CREATE INDEX IX_SessoesAtivas_Lembradas ON dbo.SessoesAtivas (LembrarAte) INCLUDE (MembroId) WHERE Encerrada = 0 AND LembrarAte IS NOT NULL;');
    END TRY
    BEGIN CATCH
        PRINT N'AVISO migração 501: índice IX_SessoesAtivas_Lembradas NÃO criado — ' + ERROR_MESSAGE();
    END CATCH
END
GO
