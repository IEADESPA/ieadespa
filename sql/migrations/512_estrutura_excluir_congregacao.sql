-- ============================================================
-- Migração 512 — excluir a congregação desativada e vazia (issue #333, 30/12/2026).
--
-- Pedido do responsável (30/12/2026): algumas congregações foram desativadas de verdade, não têm nada no sistema e talvez levem muitos anos para voltar.
-- A Geral as exclui antes de o sistema começar, para não aparecerem em lugar nenhum; se uma voltar, a Geral a traz de volta.
--   Congregacoes.ExcluidaEm e ExcluidaPor: o dia e quem excluiu. Nenhuma linha é apagada: a excluída fica com Ativa = 0, e as listas não a mostram. A
--   fechada (FechadaEm, da 412) é outra coisa: ela se juntou a outra e continua no histórico. As duas não se misturam (CK_Congregacoes_Excluida).
-- As regras: api/shared/estruturaExclusao.js e estruturaExclusaoDb.js. Idempotente: seguro para reexecutar sem apagar dados.
--
-- Plano de volta: o código de antes funciona com a 512 aplicada (as colunas são nulas e ninguém mais as lê); a excluída continua Ativa = 0. Para tirar
-- também as colunas, depois de voltar o código (as excluídas viram congregações desativadas comuns; quem excluiu e quando fica na trilha, AuditLog):
/* VOLTA-512
ALTER TABLE dbo.Congregacoes DROP CONSTRAINT CK_Congregacoes_Excluida;
ALTER TABLE dbo.Congregacoes DROP COLUMN ExcluidaEm, ExcluidaPor;
VOLTA-512 */
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH(N'dbo.Congregacoes', N'ExcluidaEm') IS NULL
    ALTER TABLE dbo.Congregacoes ADD ExcluidaEm DATE NULL;
GO
IF COL_LENGTH(N'dbo.Congregacoes', N'ExcluidaPor') IS NULL
    ALTER TABLE dbo.Congregacoes ADD ExcluidaPor INT NULL;
GO

-- excluída = desativada, com o dia e quem excluiu, e nunca fechada ao mesmo tempo
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Congregacoes_Excluida')
    ALTER TABLE dbo.Congregacoes ADD CONSTRAINT CK_Congregacoes_Excluida CHECK (
        (ExcluidaEm IS NULL AND ExcluidaPor IS NULL) OR (ExcluidaEm IS NOT NULL AND ExcluidaPor IS NOT NULL AND Ativa = 0 AND FechadaEm IS NULL));
GO
