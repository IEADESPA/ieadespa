-- 401 — Estrutura (FASE 10, módulo 3), fatia 3: pôr no cargo (r32-posse).
--
-- O mandato que vence ANTES de 31/12 (a "data marcada" no "Termina em") deixa o cargo vago sozinho. Para pôr outra pessoa no mesmo cargo, no mesmo
-- ano, o mandato vencido é fechado com o motivo VENCIDO (o índice único UX_EstruturaMandatos_Aberto aceita um só mandato aberto por cargo, posição,
-- lugar e ano). Os outros motivos continuam os da 400: TROCA, DISCIPLINA, CANDIDATURA, SAIDA_DO_ROL e ERRO.
--
-- Idempotente: só troca a regra se ela ainda não tiver o VENCIDO.
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaMandatos')
           AND definition NOT LIKE N'%VENCIDO%')
    ALTER TABLE dbo.EstruturaMandatos DROP CONSTRAINT CK_EstruturaMandatos_Motivo;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    ALTER TABLE dbo.EstruturaMandatos ADD CONSTRAINT CK_EstruturaMandatos_Motivo
        CHECK (Motivo IN (N'TROCA', N'DISCIPLINA', N'CANDIDATURA', N'SAIDA_DO_ROL', N'ERRO', N'VENCIDO'));
GO
