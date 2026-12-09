-- ============================================================
-- Migração 433 — a Estrutura (FASE 10, módulo 3), fatia F6e: O CARGO VAGO (r36-vago).
--
-- O cargo só acaba por causa (a disciplina, a licença por candidatura e a saída da igreja, a carta de mudança). Quando o 1º sai, o 2º passa a 1º (com a
-- confirmação de quem põe o cargo: o dirigente, na congregação) e depois se escolhe o novo 2º. "O acesso dela não muda": o 1º e o 2º têm o mesmo perfil, e
-- até ela aceitar o termo de posse novo (de 1º), o acesso continua pelo termo de 2º que ela já aceitou.
--
-- O que muda aqui:
--  - EstruturaMandatos.SubiuDeMandatoId: o mandato de 2º de onde a pessoa subiu (o de 2º fecha com o motivo SUBIU, que a 432 já pôs). O acesso pelo cargo
--    (shared/acessoPeloCargo.js) conta o aceite do termo do mandato de onde ela subiu;
--  - o motivo CARTA_MUDANCA (a Geral vê a causa de cada cargo vago: "Disciplina", "Candidatura", "Carta de mudança"; as outras saídas do rol continuam
--    SAIDA_DO_ROL). A vacância (shared/vacancia.js) só grava o motivo novo quando a coluna desta migração existe.
--
-- Faixa 430 a 449 (a Estrutura, F5 e F6). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

-- o mandato de onde a pessoa subiu (o 2º que passou a 1º)
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaMandatos') AND name = N'SubiuDeMandatoId')
    ALTER TABLE dbo.EstruturaMandatos ADD SubiuDeMandatoId INT NULL CONSTRAINT FK_EstruturaMandatos_SubiuDe REFERENCES dbo.EstruturaMandatos(MandatoId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaMandatos_SubiuDe' AND object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    CREATE INDEX IX_EstruturaMandatos_SubiuDe ON dbo.EstruturaMandatos (SubiuDeMandatoId) WHERE SubiuDeMandatoId IS NOT NULL;
GO

-- os motivos do fim do mandato (a 412 pôs o FECHAMENTO; a 432, o TIRADO e o SUBIU): a carta de mudança. Refaz também a regra que a 433 de antes
-- deixou sem o FECHAMENTO (a junção dos dois ramos da Estrutura, 09/12/2026)
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaMandatos')
           AND (definition NOT LIKE N'%CARTA_MUDANCA%' OR definition NOT LIKE N'%FECHAMENTO%'))
    ALTER TABLE dbo.EstruturaMandatos DROP CONSTRAINT CK_EstruturaMandatos_Motivo;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    ALTER TABLE dbo.EstruturaMandatos ADD CONSTRAINT CK_EstruturaMandatos_Motivo
        CHECK (Motivo IN (N'TROCA', N'DISCIPLINA', N'CANDIDATURA', N'SAIDA_DO_ROL', N'ERRO', N'VENCIDO', N'FECHAMENTO', N'TIRADO', N'SUBIU', N'CARTA_MUDANCA'));
GO
