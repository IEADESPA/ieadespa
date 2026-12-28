-- ============================================================
-- Migração 229 — Cartas de trânsito: o índice por pessoa (issue #241, 22/12/2026)
--
-- Cada pessoa tira a sua Carta de Recomendação na hora, uma por dia. O índice serve às consultas das cartas de uma pessoa: a carta de hoje, a lista
-- "Cartas de trânsito" dela e o histórico da ficha. Não muda nenhum dado nem coluna.
--
-- Faixa 225 a 229. Idempotente: seguro para reexecutar. Só acrescenta.
-- VOLTA: não precisa desfazer nada no banco (o índice só acelera a leitura; o código antigo funciona com ele). Se quiser tirar mesmo assim:
--   DROP INDEX IF EXISTS IX_CartasTransito_MembroId ON dbo.CartasTransito;
-- ============================================================

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.CartasTransito') AND name = N'IX_CartasTransito_MembroId')
    CREATE INDEX IX_CartasTransito_MembroId ON dbo.CartasTransito (MembroId);
GO
