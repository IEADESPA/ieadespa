-- ============================================================
-- Migração 228 — a Estrutura: os AVISOS DOS PEDIDOS DE MUDANÇA (#235, decisão do responsável de 22/12/2026).
--
-- Duas regras de aviso, sem tabela nova (shared/estruturaPedidosAvisos.js):
--   ESTRUTURA_PEDIDO_NOVO    chegou um pedido (o endereço ou o culto): vai para quem responde na Secretaria Geral e some do sino quando o pedido é respondido
--   CULTO_PEDIDO_RESPONDIDO  a resposta do pedido do culto, para quem pediu (a do endereço é da migração 225)
-- Nascem na hora do pedido e da resposta, sem detector na rodada horária e sem e-mail; obrigatórias (são do trabalho).
--
-- Faixa 225 a 229 (a Estrutura). Idempotente: seguro para reexecutar sem apagar dados. Só acrescenta; não mexe em dado que existe.
-- VOLTA: não precisa desfazer nada no banco. Sem o código, as duas regras ficam sem uso. Se quiser tirar mesmo assim, primeiro os avisos delas:
--   DELETE FROM dbo.Notificacoes WHERE RegraChave IN (N'ESTRUTURA_PEDIDO_NOVO', N'CULTO_PEDIDO_RESPONDIDO');
--   DELETE FROM dbo.NotificacaoRegras WHERE Chave IN (N'ESTRUTURA_PEDIDO_NOVO', N'CULTO_PEDIDO_RESPONDIDO');
-- ============================================================

INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
SELECT v.Chave, v.Titulo, N'ESTRUTURA', NULL, NULL, 0, 1, 1
FROM (VALUES (N'ESTRUTURA_PEDIDO_NOVO', N'Chegou um pedido de mudança de uma congregação'),
             (N'CULTO_PEDIDO_RESPONDIDO', N'A Geral respondeu o pedido do culto')) v(Chave, Titulo)
WHERE NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras r WHERE r.Chave = v.Chave);
GO
