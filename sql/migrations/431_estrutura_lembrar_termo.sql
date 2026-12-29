-- ============================================================
-- Migração 431 — a Estrutura (FASE 10, módulo 3), fatia F6b: o "Lembrar" do termo de posse (r36-varios, os acessos dos cargos; r36-vago, o painel).
--
-- Nos acessos dos cargos, quem cuida do lugar (o dirigente, a área, a Geral) vê quem foi posto no cargo e ainda não aceitou o termo, com "Lembrar". O
-- lembrete é um aviso no sino da pessoa (e no celular, se ela ligou os avisos): "falta aceitar o termo de posse de 2º secretário de Vila Nova". Um por
-- termo (a referência é o termo: lembrar de novo não repete o aviso). A regra não tem detector na rodada horária (shared/notificacaoMotor.js a deixa
-- inerte): o aviso nasce na hora do "Lembrar" (shared/estruturaAcessosDb.js). Sem e-mail. Obrigatória (é do cargo, não de uma categoria que se desliga).
--
-- Faixa 430 a 449 (a Estrutura, F5 e F6). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

IF NOT EXISTS (SELECT 1 FROM dbo.NotificacaoRegras WHERE Chave = N'TERMO_POSSE_LEMBRETE')
    INSERT INTO dbo.NotificacaoRegras (Chave, Titulo, Categoria, PermissaoAlvo, NivelAlvo, CanalEmail, CanalPush, Obrigatoria)
    VALUES (N'TERMO_POSSE_LEMBRETE', N'O termo de posse espera o aceite', N'ESTRUTURA', NULL, NULL, 0, 1, 1);
GO
