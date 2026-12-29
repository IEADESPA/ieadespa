-- ============================================================
-- Migração 434 — a Estrutura (FASE 10, módulo 3), F4 com a rodada 37: o "+ MODELO NOVO" do termo de posse (r37-modelo).
--
-- A Secretaria Geral cria um modelo da parte 1 do termo (o nome, para quais cargos e o texto do serviço). Só entram os cargos da lista que hoje usam
-- "Outras funções com acesso" (o modelo OUTRAS, da 402); o cargo que já tem modelo próprio fica de fora ("cada cargo tem um modelo só"). O modelo não
-- se apaga: os termos aceitos com ele continuam guardados com o texto dele (EstruturaTermos.Texto).
--
-- O que muda aqui:
--  - EstruturaTermoModelos.CriadoEm e CriadoPor: quando e quem criou (a lista mostra "novo hoje"; os termos aceitos antes de o cargo ganhar o modelo
--    contam no modelo de antes). Os modelos da 402 ficam com NULL (vieram com o sistema);
--  - o nome do modelo não se repete (UX_EstruturaTermoModelos_Nome).
--
-- Faixa 430 a 449 (a Estrutura, F5 e F6). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaTermoModelos') AND name = N'CriadoEm')
    ALTER TABLE dbo.EstruturaTermoModelos ADD CriadoEm DATETIME2(0) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaTermoModelos') AND name = N'CriadoPor')
    ALTER TABLE dbo.EstruturaTermoModelos ADD CriadoPor INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaTermoModelos_Nome' AND object_id = OBJECT_ID(N'dbo.EstruturaTermoModelos'))
    CREATE UNIQUE INDEX UX_EstruturaTermoModelos_Nome ON dbo.EstruturaTermoModelos (Nome);
GO
