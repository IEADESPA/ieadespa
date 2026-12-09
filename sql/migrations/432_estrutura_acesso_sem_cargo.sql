-- ============================================================
-- Migração 432 — a Estrutura (FASE 10, módulo 3), fatias F6c e F6e: o ACESSO SEM CARGO (r36-varios, "dar"; a exceção) e o 2º que SOBE a 1º (r36-vago).
--
-- O acesso sem cargo é a exceção (o normal é pôr a pessoa no cargo): só a Secretaria Geral dá, a quem não tem cargo, com o perfil de um cargo da congregação
-- ou da área, num lugar, até uma data (no máximo 31/12) e com o motivo guardado. A pessoa recebe o termo (o modelo "Outras funções com acesso", da 402) e o
-- acesso vale desde o aceite; acaba sozinho na data, ou quando a Geral tira. Para reaproveitar o termo, o aceite, o acesso na entrada (acessoPeloCargo) e o
-- fim por disciplina ou saída do rol (vacancia), ele é um MANDATO de um cargo próprio, fora da lista (Ativo = 0: não aparece na diretoria, no painel nem
-- nos perfis), com o cargo do perfil (PerfilCargoId) e o motivo (MotivoDoAcesso).
--
-- O que muda aqui:
--  - dois cargos fora da lista, "Outras funções com acesso" (na congregação e na área), com o modelo OUTRAS do termo;
--  - EstruturaMandatos.PerfilCargoId (o cargo de que vem o perfil; só no acesso sem cargo) e MotivoDoAcesso (o motivo, guardado);
--  - o índice "um mandato aberto por cargo, posição, lugar e ano" passa a valer só para os cargos da lista (vários acessos sem cargo no mesmo lugar);
--    o acesso sem cargo tem o seu: um aberto por pessoa, lugar e ano;
--  - os motivos do fim do mandato ganham TIRADO (a Geral tirou o acesso sem cargo) e SUBIU (o 2º passou a 1º: F6e).
--
-- Faixa 430 a 449 (a Estrutura, F5 e F6). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

-- os motivos do fim do mandato (a 401 pôs o VENCIDO; a 412 pôs o FECHAMENTO, que fica: a junção dos dois ramos da Estrutura, 09/12/2026)
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaMandatos')
           AND definition NOT LIKE N'%SUBIU%')
    ALTER TABLE dbo.EstruturaMandatos DROP CONSTRAINT CK_EstruturaMandatos_Motivo;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_Motivo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    ALTER TABLE dbo.EstruturaMandatos ADD CONSTRAINT CK_EstruturaMandatos_Motivo
        CHECK (Motivo IN (N'TROCA', N'DISCIPLINA', N'CANDIDATURA', N'SAIDA_DO_ROL', N'ERRO', N'VENCIDO', N'FECHAMENTO', N'TIRADO', N'SUBIU'));
GO

-- o perfil e o motivo do acesso sem cargo
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaMandatos') AND name = N'PerfilCargoId')
    ALTER TABLE dbo.EstruturaMandatos ADD PerfilCargoId INT NULL CONSTRAINT FK_EstruturaMandatos_PerfilCargo REFERENCES dbo.EstruturaCargos(CargoId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaMandatos') AND name = N'MotivoDoAcesso')
    ALTER TABLE dbo.EstruturaMandatos ADD MotivoDoAcesso NVARCHAR(500) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaMandatos_SemCargo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    ALTER TABLE dbo.EstruturaMandatos ADD CONSTRAINT CK_EstruturaMandatos_SemCargo
        CHECK ((PerfilCargoId IS NULL AND MotivoDoAcesso IS NULL) OR (PerfilCargoId IS NOT NULL AND MotivoDoAcesso IS NOT NULL AND EscopoTipo <> N'GLOBAL'));
GO

-- os dois cargos fora da lista (Ativo = 0), com o modelo "Outras funções com acesso"
INSERT INTO dbo.EstruturaCargos (Nome, Nivel, Posicoes, Ordem, Cobrado, Ativo, TermoModelo)
SELECT v.Nome, v.Nivel, 1, 900, 0, 0, N'OUTRAS' FROM (VALUES (N'Outras funções com acesso', N'CONGREGACAO'), (N'Outras funções com acesso', N'AREA')) AS v(Nome, Nivel)
WHERE NOT EXISTS (SELECT 1 FROM dbo.EstruturaCargos c WHERE c.Nivel = v.Nivel AND c.Nome = v.Nome);
GO

-- o índice único dos cargos da lista deixa de fora o acesso sem cargo. A chave guarda o Inicio que a 412 pôs (a troca do pastor de área com data: o de
-- hoje segue até a véspera e o novo começa no dia, dois mandatos abertos no mesmo ano; a junção dos dois ramos da Estrutura, 09/12/2026): refaz o índice
-- sem o filtro do acesso sem cargo OU sem o Inicio (o que esta migração deixava antes da junção)
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaMandatos_Aberto' AND object_id = OBJECT_ID(N'dbo.EstruturaMandatos')
           AND (filter_definition IS NULL OR filter_definition NOT LIKE N'%PerfilCargoId%'
                OR NOT EXISTS (SELECT 1 FROM sys.index_columns ic JOIN sys.indexes i ON i.object_id = ic.object_id AND i.index_id = ic.index_id
                               JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
                               WHERE i.name = N'UX_EstruturaMandatos_Aberto' AND i.object_id = OBJECT_ID(N'dbo.EstruturaMandatos') AND c.name = N'Inicio')))
    DROP INDEX UX_EstruturaMandatos_Aberto ON dbo.EstruturaMandatos;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaMandatos_Aberto' AND object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    CREATE UNIQUE INDEX UX_EstruturaMandatos_Aberto ON dbo.EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, Ano, Inicio) WHERE EncerradoEm IS NULL AND PerfilCargoId IS NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaMandatos_SemCargo' AND object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    CREATE UNIQUE INDEX UX_EstruturaMandatos_SemCargo ON dbo.EstruturaMandatos (MembroId, EscopoTipo, EscopoId, Ano) WHERE EncerradoEm IS NULL AND PerfilCargoId IS NOT NULL;
GO
