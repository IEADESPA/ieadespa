-- ============================================================
-- Migração 221 — issue #194: OS CAMPOS DOS 8 RELATÓRIOS A PARTIR DE JANEIRO DE 2027 (r39-campos e r39-relatorio, aprovadas em 18/12/2026).
--
-- O formulário da 092 é por versões. Esta migração copia a versão de hoje de cada departamento e secretaria para uma que vale desde 01/01/2027, com o
-- que ele aprovou:
--  - "Contribuintes" (o número, sem os nomes) entra antes das mensalidades, que viram conta: contribuintes × a mensalidade da regra;
--  - as orações vêm do mês anterior (só se muda o que mudou);
--  - na EBD, os matriculados são de cada domingo, e o mês fecha com os do último;
--  - "Ofertas" passa a "Ofertas de culto".
-- "Cultos realizados" NÃO é campo: é a soma dos eventos (decisão dele de 18/12/2026).
--
-- A versão de 2027 em diante tem DataVigenciaFim = 31/12/9999. A rota antiga, que procura a versão com o fim VAZIO, continua no formulário de 2026: por isso
-- 2026 não muda em nada, nem se o código voltar. Entre as novas, vale no mês a de início mais novo que já começou (depRelatorios.vigente).
--
-- Idempotente: só cria para o departamento que ainda não tem a versão de 2027 (e que tem formulário na 092).
-- PLANO DE VOLTA: não há o que desfazer; o código de antes não vê estas versões. Para tirar (sem relatório de 2027):
/* VOLTA-221
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.RelatoriosDepartamentais r JOIN dbo.SchemasRelatorioDepartamental s ON s.SchemaRelatorioId = r.SchemaRelatorioId WHERE s.DataVigenciaFim = '99991231')
    THROW 50221, N'A volta da 221 parou sem mexer em nada: já há relatório com o formulário de 2027.', 1;
DROP INDEX UX_SchemasRelatorioDepartamental_2027 ON dbo.SchemasRelatorioDepartamental;
DELETE c FROM dbo.CamposFormularioDepartamental c JOIN dbo.SchemasRelatorioDepartamental s ON s.SchemaRelatorioId = c.SchemaRelatorioId WHERE s.DataVigenciaFim = '99991231';
DELETE FROM dbo.SchemasRelatorioDepartamental WHERE DataVigenciaFim = '99991231';
COMMIT TRANSACTION;
VOLTA-221 */
-- ============================================================

-- uma versão por departamento e mês de início
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_SchemasRelatorioDepartamental_2027' AND object_id = OBJECT_ID(N'dbo.SchemasRelatorioDepartamental'))
    CREATE UNIQUE INDEX UX_SchemasRelatorioDepartamental_2027 ON dbo.SchemasRelatorioDepartamental (DepartamentoId, DataVigenciaInicio) WHERE DataVigenciaFim = '99991231';
GO

SET XACT_ABORT ON;
BEGIN TRANSACTION;

DECLARE @novos TABLE (SchemaRelatorioId INT PRIMARY KEY, DepartamentoId INT NOT NULL UNIQUE);

INSERT INTO dbo.SchemasRelatorioDepartamental (DepartamentoId, DataVigenciaInicio, DataVigenciaFim, RotuloPapelLocal)
OUTPUT INSERTED.SchemaRelatorioId, INSERTED.DepartamentoId INTO @novos (SchemaRelatorioId, DepartamentoId)
SELECT s.DepartamentoId, '20270101', '99991231', s.RotuloPapelLocal
FROM dbo.SchemasRelatorioDepartamental s
WHERE s.DataVigenciaFim IS NULL
  AND s.SchemaRelatorioId = (SELECT TOP 1 x.SchemaRelatorioId FROM dbo.SchemasRelatorioDepartamental x WHERE x.DepartamentoId = s.DepartamentoId AND x.DataVigenciaFim IS NULL
                             ORDER BY x.DataVigenciaInicio DESC, x.SchemaRelatorioId DESC)
  AND NOT EXISTS (SELECT 1 FROM dbo.SchemasRelatorioDepartamental n WHERE n.DepartamentoId = s.DepartamentoId AND n.DataVigenciaFim = '99991231');

-- os campos de hoje, com o que mudou (a ordem de 10 em 10 deixa lugar para os contribuintes e para os campos que a Secretaria Geral acrescentar)
INSERT INTO dbo.CamposFormularioDepartamental (SchemaRelatorioId, NomeCampo, Rotulo, Grupo, Comportamento, TipoDado, PermiteSemanal, Ordem)
SELECT n.SchemaRelatorioId, c.NomeCampo, CASE WHEN c.NomeCampo = N'ofertas' THEN N'Ofertas de culto' ELSE c.Rotulo END, c.Grupo,
       CASE WHEN c.NomeCampo = N'oracoesNormais' THEN N'ESTADO' ELSE c.Comportamento END, c.TipoDado,
       CASE WHEN c.NomeCampo = N'alunosMatriculados' THEN 1 ELSE c.PermiteSemanal END, c.Ordem * 10
FROM @novos n
JOIN dbo.CamposFormularioDepartamental c ON c.SchemaRelatorioId = (
    SELECT TOP 1 x.SchemaRelatorioId FROM dbo.SchemasRelatorioDepartamental x WHERE x.DepartamentoId = n.DepartamentoId AND x.DataVigenciaFim IS NULL
    ORDER BY x.DataVigenciaInicio DESC, x.SchemaRelatorioId DESC);

INSERT INTO dbo.CamposFormularioDepartamental (SchemaRelatorioId, NomeCampo, Rotulo, Grupo, Comportamento, TipoDado, PermiteSemanal, Ordem)
SELECT c.SchemaRelatorioId, N'contribuintes', N'Contribuintes', N'FINANCEIRO', N'ESTADO', N'INTEIRO', 0, c.Ordem - 5
FROM @novos n JOIN dbo.CamposFormularioDepartamental c ON c.SchemaRelatorioId = n.SchemaRelatorioId AND c.NomeCampo = N'mensalidades';

COMMIT TRANSACTION;
GO
