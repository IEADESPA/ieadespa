-- ============================================================
-- Migração 502 — o aparelho lembrado guarda se passou pela CHAVE (login novo, issue #120, 03/12/2026).
--
-- Decisão do responsável (03/12/2026): na Geral, a chave do aparelho (a digital ou o rosto) vem depois da senha; abrir o aparelho lembrado não pede a
-- digital. Para isso valer em todo caminho (o 1º cargo, a posse, a suspensão que acaba), o aparelho lembrado guarda se a entrada dele passou pela chave:
-- quando o cargo de hoje é da Geral e o aparelho não passou pela chave, auth/renovar encerra a sessão e a pessoa entra pela senha e pela chave.
-- Nulo = não passou (as sessões lembradas de antes desta migração).
-- Número 502: a faixa do login (500–509). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID(N'dbo.SessoesAtivas', N'U') IS NOT NULL AND COL_LENGTH(N'dbo.SessoesAtivas', N'LembradoComChave') IS NULL
    ALTER TABLE dbo.SessoesAtivas ADD LembradoComChave BIT NULL;
GO
