-- ============================================================
-- Migração 515 — o cadastro pelo site antes de abrir (issue #338, 30/12/2026).
--
--   1) PreCadastros.ConferirAtencao: a secretaria deve olhar este cadastro do site com mais atenção antes de aceitar. Aparece na Fila de cadastros. Os
--      de antes, e os que não vêm do site, ficam com 0.
--   2) A regra do aviso no sino da Secretaria Geral quando os cadastros do site, no dia, chegam perto do limite. Só o sino, uma vez por dia, sem detector
--      na rodada horária: o aviso nasce na hora (api/shared/avisoCadastrosDoSite.js).
-- Aplicar ANTES do código, que já lê a coluna. Idempotente: seguro para reexecutar sem apagar dados.
--
-- Plano de volta: o código de antes funciona com a 515 aplicada (a coluna tem valor padrão, e a regra fica parada). Para tirar também, depois de voltar
-- o código:
/* VOLTA-515
ALTER TABLE dbo.PreCadastros DROP CONSTRAINT DF_PreCadastros_ConferirAtencao;
ALTER TABLE dbo.PreCadastros DROP COLUMN ConferirAtencao;
UPDATE dbo.NotificacaoRegras SET Ativa = 0 WHERE Chave = N'CADASTROS_DO_SITE_NO_LIMITE';
VOLTA-515 */
-- ============================================================

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

IF COL_LENGTH(N'dbo.PreCadastros', N'ConferirAtencao') IS NULL
    ALTER TABLE dbo.PreCadastros ADD ConferirAtencao BIT NOT NULL CONSTRAINT DF_PreCadastros_ConferirAtencao DEFAULT 0;
GO

IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'CADASTROS_DO_SITE_NO_LIMITE')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'CADASTROS_DO_SITE_NO_LIMITE', N'Muitos cadastros pelo site hoje', N'ADMINISTRACAO', N'pessoas', N'GLOBAL', 0, 0, 1);
GO
