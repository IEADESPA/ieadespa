-- ============================================================
-- Migração 503 — o aviso ao Presidente quando se gera a senha provisória de quem tem cargo da Geral (login novo, issue #120, 03/12/2026).
--
-- Decisão do responsável (03/12/2026, no portão do login): a senha provisória de quem tem cargo é gerada pela secretaria do nível de cima; a de quem tem
-- cargo da Geral, por OUTRA pessoa da Secretaria Geral (nunca a própria), com a trilha e o aviso ao Presidente no sino (api/GestaoPinMembro). A regra não
-- tem detector na rodada horária (shared/notificacaoMotor.js a deixa inerte): o aviso nasce na hora da geração. Só o sino: sem e-mail e sem celular (o
-- aviso leva nomes e matrículas). Obrigatória (não respeita o "não quero desta categoria").
-- Número 503: a faixa do login (500–509). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'SENHA_PROVISORIA_NA_GERAL')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'SENHA_PROVISORIA_NA_GERAL', N'Senha provisória de um cargo da Geral', N'ADMINISTRACAO', NULL, NULL, 0, 0, 1);
GO
