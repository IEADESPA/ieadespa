-- ============================================================
-- Migração 211 — FASE 10, Financeiro (módulo 2): DESLIGAR O PIX DA FOLHA (a decisão dele de 03/12/2026 sobre o portão das partes 3 a 7, I7).
--
-- A folha ligada a um dízimo por Pix não se corrige (o nome e o valor vêm do Pix, e o membro o vê ligado): a tesouraria desliga o Pix com o
-- motivo, corrige a folha e liga o Pix de novo à folha certa. Desligado, o Pix volta a esperar (INFORMADO, sem a folha: o CHECK da 206 já aceita).
--
-- 1. A regra do aviso ao membro quando a tesouraria desliga o Pix (motor de notificações da vB.2): DIZIMO_DIGITAL_DESLIGADO (o porquê vai na
--    mensagem).
--
-- Idempotente: a regra só entra se ainda não existir.
-- ============================================================

IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'DIZIMO_DIGITAL_DESLIGADO')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail)
    VALUES (N'DIZIMO_DIGITAL_DESLIGADO', N'Dízimo por Pix desligado da folha pela tesouraria', N'FINANCEIRO', NULL, NULL, 1);
GO
