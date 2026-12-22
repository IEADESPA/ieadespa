-- ============================================================
-- Migração 229 — Carta de Recomendação: a situação com que ela foi tirada (issue #241, 22/12/2026)
--
-- Cada pessoa tira a sua carta na hora, quantas vezes precisar. Pedir de novo no mesmo dia, com a mesma situação, devolve a carta já tirada; mudou a
-- situação, sai outra (api/SolicitarCarta). SituacaoNaCarta guarda o código (COMUNHAO, OBSERVACAO, PAZ ou EM_ATUALIZACAO; shared/cartaSituacao.js) só para
-- essa comparação: nenhuma tela nem lista o mostra. As cartas de antes ficam com NULL.
--
-- O índice serve às consultas das cartas de uma pessoa. Só acrescenta. Idempotente: seguro para reexecutar.
-- ============================================================

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.CartasTransito') AND name = N'SituacaoNaCarta')
    ALTER TABLE dbo.CartasTransito ADD SituacaoNaCarta NVARCHAR(20) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.CartasTransito') AND name = N'IX_CartasTransito_MembroId')
    CREATE INDEX IX_CartasTransito_MembroId ON dbo.CartasTransito (MembroId);
GO
