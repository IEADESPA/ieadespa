-- ============================================================
-- Migração 509 — o aviso no sino quando a conta entra num aparelho novo (issue #320, 29/12/2026).
--
-- Decisão do responsável (29/12/2026): a senha certa sempre abre o sistema, em qualquer aparelho e para qualquer cargo; a chave de acesso é um atalho
-- opcional. Em troca, a pessoa fica sabendo quando a conta dela entra num aparelho em que ainda não tinha entrado (api/shared/aparelhoNovo.js).
--   1) SessoesAtivas.AparelhoId: um número sorteado pelo navegador, sem dado da pessoa nem do aparelho; nulo nas sessões de antes. A busca é por pessoa
--      (IX_SessoesAtivas_Membro, da migração 085): não pede índice novo.
--   2) SessoesAtivas.AvisosVistos: os avisos de aparelho novo já lidos (L) ou arquivados (A) só naquele aparelho, por exemplo ",L12,A12".
--   3) A regra do aviso, só no sino e obrigatória. Sem detector na rodada horária: o aviso nasce na hora da entrada (como a 503).
-- Número 509: a faixa do login (500–509). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID(N'dbo.SessoesAtivas', N'U') IS NOT NULL AND COL_LENGTH(N'dbo.SessoesAtivas', N'AparelhoId') IS NULL
    ALTER TABLE dbo.SessoesAtivas ADD AparelhoId UNIQUEIDENTIFIER NULL;
GO

IF OBJECT_ID(N'dbo.SessoesAtivas', N'U') IS NOT NULL AND COL_LENGTH(N'dbo.SessoesAtivas', N'AvisosVistos') IS NULL
    ALTER TABLE dbo.SessoesAtivas ADD AvisosVistos NVARCHAR(MAX) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'APARELHO_NOVO')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'APARELHO_NOVO', N'A sua conta entrou num aparelho novo', N'ADMINISTRACAO', NULL, NULL, 0, 0, 1);
GO
