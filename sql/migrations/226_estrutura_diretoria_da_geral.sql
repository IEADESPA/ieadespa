-- ============================================================
-- Migração 226 — a Estrutura: a DIRETORIA DA GERAL e o CONSELHO FISCAL na lista de cargos (#242, decisão do responsável de 22/12/2026).
--
-- A 400 já criou o Presidente, o Secretário Geral e o Tesoureiro Geral. Aqui entram os que faltam, para serem postos na mesma tela "Preencher o cargo": os 4
-- vice-presidentes, o 2º e o 3º secretário, o 2º tesoureiro, e os 3 titulares e os 3 suplentes do Conselho Fiscal. Um cargo por cadeira, com uma posição só.
-- O acesso e a cadeira de cada cargo: api/shared/cargosDaGeral.js. O acesso vem do papel (Permissões > Papéis); aqui nascem os três papéis que faltam. O
-- Vice-Presidente e o suplente nascem sem permissão nenhuma (só a cadeira): a Geral liga pela tela.
-- O cargo e o papel que já existem ficam como estão (o papel, com as permissões que a Geral deu).
--
-- Volta: os cargos novos deixam de aparecer com Ativo = 0 (nada se apaga: um mandato pode apontar para eles); os papéis novos sem uso podem ficar.
-- Faixa 225 a 229 (a Estrutura). Idempotente: seguro para reexecutar. Só insere. Num banco vazio a tabela dos cargos (400) ainda não existe quando esta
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
WHERE NOT EXISTS (SELECT 1 FROM dbo.Papeis p WHERE p.Nome = v.Nome AND p.Nivel = N'GLOBAL');
GO
