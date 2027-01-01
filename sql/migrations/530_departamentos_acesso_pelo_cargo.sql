-- ============================================================
-- Migração 530 — os relatórios dos departamentos e das secretarias (#194): O ACESSO PELO CARGO.
--
-- A regra dele: o acesso vem do cargo posto na Estrutura, nunca de uma lista de pessoas (a tela aprovada "Quem faz cada passo", r39: "ninguém ganha acesso
-- pelo nome"). Cada um põe os da sua esfera: o líder local, quem tem a Estrutura na congregação; o de área, quem a tem na área; e a Geral, qualquer um.
--
-- O que muda aqui:
--  1. dbo.EstruturaCargos.DepartamentoId: o departamento de que o cargo cuida (vazio nos cargos de sempre). A concessão do cargo nasce presa a ele.
--  2. Os cargos dos departamentos na congregação, na área e na Geral: "Líder local da UMADESPA", "Líder de área da UMADESPA"; na EBD, "Superintendente local da EBD" e
--     "Superintendente de área da EBD"; e "Líder geral da UMADESPA" ("Superintendente geral da EBD"). Uma posição; os da congregação e da área, fora da cobrança de vagos (quem está acima preenche o relatório do cargo vago) e, na congregação e na área, com o termo de posse
--     "Outras funções com acesso" (402, "EBD e departamentos"), que a Geral pode trocar por um modelo próprio (434).
--  3. O perfil do cargo (430) aceita o módulo 'deptos' (na tela, "Departamentos"; a permissão "relatorios_departamentais"). A CHECK cresce UMA vez, guardando
--     o que já aceitava, e só nessa vez entram as marcas de partida: os cargos novos da congregação e da área, o dirigente (preenche no local) e o
--     pastor de área (só vê). O que a Geral mudar depois não volta numa reexecução.
--  4. O LÍDER GERAL é um cargo da Geral como os da 226: posto por quem dá os acessos, sem termo de posse, e com o acesso vindo do PAPEL
--     (Permissões > Papéis). Aparece nos cargos vagos, que é por onde a Geral põe os dela (os locais e os de área, não). O papel nasce aqui só com os relatórios; o departamento é o do cargo (api/shared/cargosDaGeral.js). O Presidente e o Secretário Geral já têm
--     a permissão nos papéis deles desde a 093.
--
-- Quem já é líder geral por Permissões continua como está.
--
-- Número 530 (era a 508, renumerada em 01/01/2027, antes de ir à produção): DEPOIS da 507 (as despesas) e da 517 (os totais do Financeiro). As três mexem na
-- mesma CHECK: esta guarda os módulos que já estavam lá. Como 508, rodaria antes da 517: num banco em dia, apagaria o "fin_totais" da regra e pararia o deploy.
-- Idempotente: seguro para reexecutar.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla. A 530 fica no banco; o código de antes ignora o módulo que não conhece, e os cargos novos aparecem na
--     diretoria sem dar acesso nenhum.
--  B. O banco (só se a própria 530 der defeito): a volta A e depois o bloco abaixo, uma vez. Ele se recusa quando alguém já foi posto num dos cargos novos.
/* VOLTA-530
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.EstruturaMandatos em JOIN dbo.EstruturaCargos c ON c.CargoId IN (em.CargoId, em.PerfilCargoId) WHERE c.DepartamentoId IS NOT NULL)
    THROW 50530, N'Já há gente nos cargos dos departamentos: a volta da 530 apagaria o cargo dela.', 1;
DELETE FROM dbo.EstruturaPerfis WHERE Modulo = N'deptos' OR CargoId IN (SELECT CargoId FROM dbo.EstruturaCargos WHERE DepartamentoId IS NOT NULL);
DELETE FROM dbo.EstruturaCargos WHERE DepartamentoId IS NOT NULL;
DELETE p FROM dbo.Papeis p WHERE p.Nome = N'Líder geral pela Estrutura' AND NOT EXISTS (SELECT 1 FROM dbo.Lideranca l WHERE l.PapelId = p.PapelId);
DECLARE @antes NVARCHAR(MAX) = (SELECT CONCAT(CASE WHEN definition LIKE N'%despesas_ver%' THEN N', N''despesas'', N''despesas_ver''' END, CASE WHEN definition LIKE N'%fin_totais%' THEN N', N''fin_totais''' END)
    FROM sys.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo');
ALTER TABLE dbo.EstruturaPerfis DROP CONSTRAINT CK_EstruturaPerfis_Modulo;
EXEC (N'ALTER TABLE dbo.EstruturaPerfis ADD CONSTRAINT CK_EstruturaPerfis_Modulo CHECK (Modulo IN (N''membros'', N''financeiro'', N''estrutura''' + @antes + N'))');
DROP INDEX UX_EstruturaCargos_Departamento ON dbo.EstruturaCargos;
ALTER TABLE dbo.EstruturaCargos DROP CONSTRAINT FK_EstruturaCargos_Departamento;
ALTER TABLE dbo.EstruturaCargos DROP COLUMN DepartamentoId;
COMMIT TRANSACTION;
VOLTA-530 */
-- ============================================================

-- ---- 1. o departamento do cargo ----
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaCargos') AND name = N'DepartamentoId')
    ALTER TABLE dbo.EstruturaCargos ADD DepartamentoId INT NULL CONSTRAINT FK_EstruturaCargos_Departamento REFERENCES dbo.Departamentos(DepartamentoId);
GO
-- um cargo por departamento em cada nível
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaCargos_Departamento' AND object_id = OBJECT_ID(N'dbo.EstruturaCargos'))
    CREATE UNIQUE INDEX UX_EstruturaCargos_Departamento ON dbo.EstruturaCargos (Nivel, DepartamentoId) WHERE DepartamentoId IS NOT NULL;
GO

-- ---- 2. os cargos dos 8, na congregação, na área e na Geral (só o que ainda não existe) ----
INSERT INTO dbo.EstruturaCargos (Nome, Nivel, Posicoes, Ordem, Cobrado, TermoModelo, DepartamentoId)
SELECT CONCAT(CASE WHEN d.Sigla = N'EBD' THEN N'Superintendente' ELSE N'Líder' END, n.Alcance, s.Nome), n.Nivel, 1, 100 + 10 * s.Vez, CASE WHEN n.Nivel = N'GERAL' THEN 1 ELSE 0 END, CASE WHEN n.Nivel = N'GERAL' THEN NULL ELSE N'OUTRAS' END, d.DepartamentoId
FROM (VALUES (N'UCADESPA', N'UCADESPA', 1), (N'UMADESPA', N'UMADESPA', 2), (N'USADESPA', N'USADESPA', 3), (N'UHADESPA', N'UHADESPA', 4),
             (N'SEMIADESPA', N'SEMIADESPA', 5), (N'ACAO_DA_FE', N'Ação da Fé', 6), (N'EBD', N'EBD', 7), (N'FAMILIA', N'Família', 8)) AS s(Sigla, Nome, Vez)
JOIN dbo.Departamentos d ON d.Sigla = s.Sigla
CROSS JOIN (VALUES (N'CONGREGACAO', N' local da '), (N'AREA', N' de área da '), (N'GERAL', N' geral da ')) AS n(Nivel, Alcance)
WHERE NOT EXISTS (SELECT 1 FROM dbo.EstruturaCargos c WHERE c.Nivel = n.Nivel AND c.DepartamentoId = d.DepartamentoId);
GO

-- o papel dos 8 líderes gerais (o nome é único em Papeis)
INSERT INTO dbo.Papeis (Nome, Nivel, Permissoes)
SELECT N'Líder geral pela Estrutura', N'DEPARTAMENTO', N'relatorios_departamentais'
WHERE NOT EXISTS (SELECT 1 FROM dbo.Papeis WHERE Nome = N'Líder geral pela Estrutura');
GO

-- ---- 3. o perfil do cargo aceita os departamentos, e as marcas de partida (uma vez só) ----
SET XACT_ABORT ON;
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaPerfis')
               AND definition LIKE N'%deptos%')
BEGIN
    BEGIN TRANSACTION;
    -- o que a CHECK já aceitava fica: as despesas (507) e os totais do Financeiro (517)
    DECLARE @antes NVARCHAR(200) = ISNULL((SELECT CONCAT(CASE WHEN definition LIKE N'%despesas_ver%' THEN N', N''despesas'', N''despesas_ver''' END, CASE WHEN definition LIKE N'%fin_totais%' THEN N', N''fin_totais''' END)
        FROM sys.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaPerfis')), N'');
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaPerfis'))
        ALTER TABLE dbo.EstruturaPerfis DROP CONSTRAINT CK_EstruturaPerfis_Modulo;
    EXEC (N'ALTER TABLE dbo.EstruturaPerfis ADD CONSTRAINT CK_EstruturaPerfis_Modulo CHECK (Modulo IN (N''membros'', N''financeiro'', N''estrutura''' + @antes + N', N''deptos''))');
    INSERT INTO dbo.EstruturaPerfis (CargoId, Modulo)
    SELECT c.CargoId, N'deptos' FROM dbo.EstruturaCargos c
    WHERE (c.DepartamentoId IS NOT NULL AND c.Nivel <> N'GERAL') OR (c.Nivel = N'CONGREGACAO' AND c.Nome = N'Dirigente') OR (c.Nivel = N'AREA' AND c.Nome = N'Pastor de área');
    COMMIT TRANSACTION;
END
GO
