-- ============================================================
-- Migração 513 — a situação e o endereço da pessoa na importação do sistema pago (issue #340, 30/12/2026).
--
-- Pedido do responsável (30/12/2026): o sistema pago exporta, por congregação, a data e o motivo do arrolamento. A planilha passa a poder trazer a coluna
-- SITUAÇÃO (em comunhão, sem comunhão, congregado); quem vem com tudo o que a secretaria preencheria à mão entra já completo.
--   ImportacoesMembrosLinhas.SituacaoMembro: a situação lida na planilha, já conferida pelas regras de completar (api/shared/arrolamento.js); vazia quando
--   a pessoa entra em "Arrolamento a completar", como antes. É dado da pessoa: sai da linha junto com os outros, quando ela entra ou a importação termina.
--   ImportacoesMembrosLinhas.Endereco: as partes do endereço que serviram (rua, número, complemento, bairro, cidade, UF e CEP), em JSON, até a ficha ser gravada.
--   Também é dado da pessoa e sai da linha junto com os outros.
-- Idempotente: seguro para reexecutar sem apagar dados.
--
-- Plano de volta: o código de antes funciona com a 513 aplicada (as colunas são nulas e ninguém mais as lê). Para tirar também as colunas, depois de voltar o código:
/* VOLTA-513
ALTER TABLE dbo.ImportacoesMembrosLinhas DROP CONSTRAINT CK_ImportacoesMembrosLinhas_Situacao;
ALTER TABLE dbo.ImportacoesMembrosLinhas DROP COLUMN SituacaoMembro, Endereco;
VOLTA-513 */
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH(N'dbo.ImportacoesMembrosLinhas', N'SituacaoMembro') IS NULL
    ALTER TABLE dbo.ImportacoesMembrosLinhas ADD SituacaoMembro NVARCHAR(30) NULL;
GO

IF COL_LENGTH(N'dbo.ImportacoesMembrosLinhas', N'Endereco') IS NULL
    ALTER TABLE dbo.ImportacoesMembrosLinhas ADD Endereco NVARCHAR(2000) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_ImportacoesMembrosLinhas_Situacao')
    ALTER TABLE dbo.ImportacoesMembrosLinhas ADD CONSTRAINT CK_ImportacoesMembrosLinhas_Situacao
        CHECK (SituacaoMembro IS NULL OR SituacaoMembro IN (N'EM_COMUNHAO', N'SEM_COMUNHAO', N'CONGREGADO'));
GO
