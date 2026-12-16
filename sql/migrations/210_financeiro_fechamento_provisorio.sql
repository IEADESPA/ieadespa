-- ============================================================
-- Migração 210 — FASE 10, Financeiro (módulo 2): O FECHAMENTO DO MÊS FICA PROVISÓRIO ATÉ A PARTE 8 (o portão das partes 3 a 7, 03/12/2026, I5).
--
-- A regra (19/11 e a tela aprovada r27 "r27-repasse", opção 1): no último repasse do mês, do saldo da congregação na Geral sai só a parte da
-- Geral, 60% do LÍQUIDO, que é o arrecadado menos as despesas congregacionais (o aluguel, o lote). O cadastro dessas despesas é a parte 8, que
-- ainda não existe: até lá, o fechamento sai sem elas (sobre o arrecadado inteiro), e por isso NÃO PODE ficar gravado como definitivo.
--
-- 1. FinRepasses.FechamentoProvisorio: 1 no último repasse aceito cujo fechamento saiu sem as despesas congregacionais (a tela, o recibo e a
--    mensagem do aceite dizem "provisório"); 0 no resto. A parte 8 refaz os fechamentos provisórios com as despesas e põe 0.
-- 2. Os últimos repasses já aceitos antes desta migração saíram todos sem as despesas: ficam provisórios.
-- 3. O CHECK: só o último aceito pode ser provisório.
--
-- Idempotente: a coluna, a marca dos antigos e o CHECK só entram se ainda não existirem.
-- ============================================================

IF COL_LENGTH(N'dbo.FinRepasses', N'FechamentoProvisorio') IS NULL
    ALTER TABLE dbo.FinRepasses ADD FechamentoProvisorio BIT NOT NULL CONSTRAINT DF_FinRepasses_FechamentoProvisorio DEFAULT 0;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinRepasses_FechamentoProvisorio' AND parent_object_id = OBJECT_ID(N'dbo.FinRepasses'))
BEGIN
    UPDATE dbo.FinRepasses SET FechamentoProvisorio = 1 WHERE Ultimo = 1 AND Situacao = N'ACEITO';
    ALTER TABLE dbo.FinRepasses ADD CONSTRAINT CK_FinRepasses_FechamentoProvisorio
        CHECK (FechamentoProvisorio = 0 OR (Ultimo = 1 AND Situacao = N'ACEITO'));
END
GO
