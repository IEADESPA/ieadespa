-- ============================================================
-- Migração 513 — a situação da pessoa na importação do sistema pago (issue #340, 30/12/2026).
--
-- Pedido do responsável (30/12/2026): o sistema pago exporta, por congregação, a data e o motivo do arrolamento. A planilha passa a poder trazer a coluna
-- SITUAÇÃO (em comunhão, sem comunhão, congregado); quem vem com tudo o que a secretaria preencheria à mão entra já completo.
--   ImportacoesMembrosLinhas.SituacaoMembro: a situação lida na planilha, já conferida pelas regras de completar (api/shared/arrolamento.js); vazia quando
--   a pessoa entra em "Arrolamento a completar", como antes. É dado da pessoa: sai da linha junto com os outros, quando ela entra ou a importação termina.
-- Idempotente: seguro para reexecutar sem apagar dados.
--
-- Plano de volta: o código de antes funciona com a 513 aplicada (a coluna é nula e ninguém mais a lê). Para tirar também a coluna, depois de voltar o código:
/* VOLTA-513
ALTER TABLE dbo.ImportacoesMembrosLinhas DROP CONSTRAINT CK_ImportacoesMembrosLinhas_Situacao;
ALTER TABLE dbo.ImportacoesMembrosLinhas DROP COLUMN SituacaoMembro;
VOLTA-513 */
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH(N'dbo.ImportacoesMembrosLinhas', N'SituacaoMembro') IS NULL
    ALTER TABLE dbo.ImportacoesMembrosLinhas ADD SituacaoMembro NVARCHAR(30) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_ImportacoesMembrosLinhas_Situacao')
    ALTER TABLE dbo.ImportacoesMembrosLinhas ADD CONSTRAINT CK_ImportacoesMembrosLinhas_Situacao
        CHECK (SituacaoMembro IS NULL OR SituacaoMembro IN (N'EM_COMUNHAO', N'SEM_COMUNHAO', N'CONGREGADO'));
GO
