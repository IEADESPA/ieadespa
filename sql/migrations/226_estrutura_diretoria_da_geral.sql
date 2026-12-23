-- ============================================================
-- Migração 226 — a Estrutura: a DIRETORIA DA GERAL e o CONSELHO FISCAL na lista de cargos (#242, decisão do responsável de 22/12/2026).
--
-- A 400 já criou o Presidente, o Secretário Geral e o Tesoureiro Geral. Aqui entram os que faltam, para serem postos na mesma tela "Preencher o cargo": os 4
-- vice-presidentes, o 2º e o 3º secretário, o 2º tesoureiro, e os 3 titulares e os 3 suplentes do Conselho Fiscal. Um cargo por cadeira, com uma posição só.
-- O acesso e a cadeira de cada cargo: api/shared/cargosDaGeral.js. O acesso vem do papel (Permissões > Papéis); aqui nascem os três papéis que faltam. O
-- Vice-Presidente e o suplente nascem sem permissão nenhuma (só a cadeira): a Geral liga pela tela.
-- O cargo e o papel que já existem ficam como estão (o papel, com as permissões que a Geral deu).
--
-- O NOME DO PAPEL É ÚNICO, seja qual for o nível (UX_Papeis_Nome, migração 130). Se o nome de um papel destes cargos já for de um papel de outro nível, ele fica
-- como está e o da Geral nasce com o nome seguido de " (Geral)": o Presidente, o Secretário Geral e o Tesoureiro, com as permissões do papel de mesmo nome; os
-- três novos, com as de partida. O código procura o nome exato e, na falta dele, o "(Geral)". Se um dos três primeiros não existir em nível nenhum, não há de
-- onde copiar: ele não nasce vazio aqui, e a posse do cargo é recusada, com o motivo, até o papel voltar.
--
-- A CONFIRMAÇÃO: o cargo da Geral dá o acesso da Geral, então cada mandato guarda quem o confirmou (EstruturaAcessosConfirmados). O posto pela tela já nasce
-- confirmado por quem o pôs; o que já existia antes espera a confirmação de quem dá os acessos, no painel da Estrutura. Sem ela, nem o acesso nem a cadeira. A
-- tabela é à parte, sem chave estrangeira, porque num banco vazio a dos mandatos (400) ainda não existe quando esta roda. O aviso diz só quantos esperam.
--
-- Volta: os cargos novos deixam de aparecer com Ativo = 0 (nada se apaga: um mandato pode apontar para eles); os papéis novos sem uso e a tabela podem ficar.
-- Faixa 225 a 229 (a Estrutura). Idempotente: seguro para reexecutar. Só cria e insere. Num banco vazio a tabela dos cargos (400) ainda não existe quando esta
-- roda: os cargos entram na passada seguinte (o deploy roda todas as migrações a cada vez).
-- ============================================================

IF OBJECT_ID(N'dbo.EstruturaCargos', N'U') IS NOT NULL
INSERT INTO dbo.EstruturaCargos (Nome, Nivel, Posicoes, Ordem)
SELECT v.Nome, v.Nivel, v.Posicoes, v.Ordem FROM (VALUES
    (N'1º Vice-Presidente', N'GERAL', 1, 11),
    (N'2º Vice-Presidente', N'GERAL', 1, 12),
    (N'3º Vice-Presidente', N'GERAL', 1, 13),
    (N'4º Vice-Presidente', N'GERAL', 1, 14),
    (N'2º Secretário Geral', N'GERAL', 1, 21),
    (N'3º Secretário Geral', N'GERAL', 1, 22),
    (N'2º Tesoureiro Geral', N'GERAL', 1, 31),
    (N'1º Titular do Conselho Fiscal', N'GERAL', 1, 40),
    (N'2º Titular do Conselho Fiscal', N'GERAL', 1, 41),
    (N'3º Titular do Conselho Fiscal', N'GERAL', 1, 42),
    (N'1º Suplente do Conselho Fiscal', N'GERAL', 1, 43),
    (N'2º Suplente do Conselho Fiscal', N'GERAL', 1, 44),
    (N'3º Suplente do Conselho Fiscal', N'GERAL', 1, 45)
) AS v(Nome, Nivel, Posicoes, Ordem)
WHERE NOT EXISTS (SELECT 1 FROM dbo.EstruturaCargos c WHERE c.Nivel = v.Nivel AND c.Nome = v.Nome);
GO

INSERT INTO dbo.Papeis (Nome, Nivel, Permissoes)
SELECT v.Nome, N'GLOBAL', v.Permissoes FROM (VALUES
    (N'Vice-Presidente', NULL),
    (N'Conselho Fiscal', N'conselho_fiscal'),
    (N'Suplente do Conselho Fiscal', NULL)
) AS v(Nome, Permissoes)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Papeis p WHERE p.Nome = v.Nome);
GO

-- o nome é de um papel de outro nível: o da Geral nasce com " (Geral)" no fim
INSERT INTO dbo.Papeis (Nome, Nivel, Permissoes)
SELECT v.Nome + N' (Geral)', N'GLOBAL', CASE WHEN v.CopiaDoMesmoNome = 1 THEN (SELECT TOP 1 x.Permissoes FROM dbo.Papeis x WHERE x.Nome = v.Nome ORDER BY x.PapelId) ELSE v.Permissoes END
FROM (VALUES
    (N'Presidente', 1, NULL),
    (N'Secretário Geral', 1, NULL),
    (N'Tesoureiro', 1, NULL),
    (N'Vice-Presidente', 0, NULL),
    (N'Conselho Fiscal', 0, N'conselho_fiscal'),
    (N'Suplente do Conselho Fiscal', 0, NULL)
) AS v(Nome, CopiaDoMesmoNome, Permissoes)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Papeis p WHERE (p.Nome = v.Nome AND p.Nivel = N'GLOBAL') OR p.Nome = v.Nome + N' (Geral)')
  AND (v.CopiaDoMesmoNome = 0 OR EXISTS (SELECT 1 FROM dbo.Papeis x WHERE x.Nome = v.Nome));
GO

IF OBJECT_ID(N'dbo.EstruturaAcessosConfirmados', N'U') IS NULL
    CREATE TABLE dbo.EstruturaAcessosConfirmados (
        MandatoId     INT NOT NULL CONSTRAINT PK_EstruturaAcessosConfirmados PRIMARY KEY,
        ConfirmadoPor INT NOT NULL,
        ConfirmadoEm  DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaAcessosConfirmados_Em DEFAULT SYSUTCDATETIME()
    );
GO

IF OBJECT_ID(N'dbo.EstruturaMandatos', N'U') IS NOT NULL
BEGIN
    DECLARE @esperam INT = (SELECT COUNT(*) FROM dbo.EstruturaMandatos em JOIN dbo.EstruturaCargos ec ON ec.CargoId = em.CargoId
        WHERE ec.Nivel = N'GERAL' AND em.EscopoTipo = N'GLOBAL' AND em.EncerradoEm IS NULL AND em.Fim >= CAST(DATEADD(HOUR, -3, SYSUTCDATETIME()) AS DATE)
          AND NOT EXISTS (SELECT 1 FROM dbo.EstruturaAcessosConfirmados ac WHERE ac.MandatoId = em.MandatoId));
    IF @esperam > 0 PRINT N'AVISO migração 226: ' + CAST(@esperam AS NVARCHAR(12)) + N' cargo(s) da Geral esperam a confirmação do acesso, no painel da Estrutura.';
END
GO
