-- ============================================================
-- Migração 430 — a Estrutura (FASE 10, módulo 3), fatia F5: o acesso pelo cargo.
--
-- A decisão dele (25/11/2026, r35-perfis; o modelo da r36): o cargo da congregação ou da área carrega o acesso — o mandato que vale hoje, com o termo de
-- posse aceito e 90 dias de membro (desde a admissão), dá uma concessão no nível do cargo, com os MÓDULOS do perfil do cargo (membros, financeiro,
-- estrutura). O 1º e o 2º do mesmo cargo têm o mesmo perfil. Quem cuida dos perfis é a Secretaria Geral (a tela "Perfis de acesso", F6, espera a
-- resposta dele na rodada 36); até lá valem as marcas de partida abaixo, as do desenho da r36.
--
-- O que nasce aqui:
--  - dbo.EstruturaPerfis: os módulos de cada cargo (uma linha por cargo e módulo). A leitura é de shared/acessoPeloCargo.js (a entrada e o aceite).
--  - As marcas de partida (r36): na congregação e na área, o dirigente, o vice, o secretário e o pastor de área = membros e estrutura; o tesoureiro =
--    financeiro. Na Geral, o Presidente = os três; o Secretário Geral = membros e estrutura (o Financeiro, ele só VÊ: decisão dele de 09/12/2026, #142);
--    o Tesoureiro Geral = financeiro (os cargos da Geral seguem com o acesso pela Lideranca, a tela de Permissões: as marcas deles servem à tela da F6).
--
-- Faixa 430 a 449 (a Estrutura, F5 e F6). Idempotente: seguro para reexecutar sem apagar dados. As marcas de partida só entram com a tabela vazia: o que a
-- Secretaria Geral mudar depois não volta numa reexecução.
-- ============================================================

IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'dbo.EstruturaPerfis') AND type = N'U')
BEGIN
    CREATE TABLE dbo.EstruturaPerfis (
        CargoId   INT NOT NULL CONSTRAINT FK_EstruturaPerfis_Cargo REFERENCES dbo.EstruturaCargos(CargoId),
        Modulo    NVARCHAR(12) NOT NULL CONSTRAINT CK_EstruturaPerfis_Modulo CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura')),
        CriadoEm  DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaPerfis_CriadoEm DEFAULT SYSUTCDATETIME(),
        CriadoPor INT NULL,
        CONSTRAINT PK_EstruturaPerfis PRIMARY KEY (CargoId, Modulo)
    );
END
GO

-- As marcas de partida (r36), só com a tabela vazia.
IF NOT EXISTS (SELECT 1 FROM dbo.EstruturaPerfis)
INSERT INTO dbo.EstruturaPerfis (CargoId, Modulo)
SELECT c.CargoId, v.Modulo FROM (VALUES
    (N'CONGREGACAO', N'Dirigente', N'membros'), (N'CONGREGACAO', N'Dirigente', N'estrutura'),
    (N'CONGREGACAO', N'Vice-dirigente', N'membros'), (N'CONGREGACAO', N'Vice-dirigente', N'estrutura'),
    (N'CONGREGACAO', N'Secretário', N'membros'), (N'CONGREGACAO', N'Secretário', N'estrutura'),
    (N'CONGREGACAO', N'Tesoureiro', N'financeiro'),
    (N'AREA', N'Pastor de área', N'membros'), (N'AREA', N'Pastor de área', N'estrutura'),
    (N'AREA', N'Secretário da área', N'membros'), (N'AREA', N'Secretário da área', N'estrutura'),
    (N'AREA', N'Tesoureiro da área', N'financeiro'),
    (N'GERAL', N'Presidente', N'membros'), (N'GERAL', N'Presidente', N'financeiro'), (N'GERAL', N'Presidente', N'estrutura'),
    (N'GERAL', N'Secretário Geral', N'membros'), (N'GERAL', N'Secretário Geral', N'estrutura'),
    (N'GERAL', N'Tesoureiro Geral', N'financeiro')
) AS v(Nivel, Nome, Modulo)
JOIN dbo.EstruturaCargos c ON c.Nivel = v.Nivel AND c.Nome = v.Nome;
GO
