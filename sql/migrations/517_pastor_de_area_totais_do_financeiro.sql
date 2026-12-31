-- ============================================================
-- Migração 517 — o Pastor de área vê SÓ OS TOTAIS do Financeiro das congregações da área dele (issue #330, decisão do responsável de 30/12/2026).
--
-- O perfil do cargo (dbo.EstruturaPerfis, migração 430) ganha o módulo "fin_totais": quanto entrou e quanto saiu por mês em cada congregação do lugar do
-- cargo. Ele vira a permissão "financeiro_totais" (api/shared/acessoPeloCargo.js), que só a rota financeiro/totais-area aceita. Exemplo: o pastor da
-- Área 2 vê que Vila Exemplo recebeu R$ 1.500,00 e gastou R$ 400,00 em janeiro, mas não vê quem deu, nem o valor de cada um.
--
-- O que muda aqui, UMA vez só (quando a CHECK ainda não tem o 'fin_totais'):
--  1. A CHECK aceita o módulo novo.
--  2. O cargo Pastor de área ganha "fin_totais", salvo se a Geral já deu o Financeiro inteiro a ele. O que a Geral mudar depois na tela "Perfis de
--     acesso" não volta numa reexecução.
-- Nenhum outro cargo muda. Quem está com a sessão aberta vê os totais quando entrar de novo.
--
-- Número 517: reservado para esta tarefa (a faixa das permissões). Idempotente: seguro para reexecutar.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  0. Sem código nem banco: a Geral desliga o Financeiro do Pastor de área em "Perfis de acesso", e vale na hora.
--  A. Só o código: reverter a mescla por pull request. O código de antes não conhece o "fin_totais" e não dá acesso nenhum por ele.
--  B. O banco (só se a própria 517 der defeito, ou antes da volta da 507): primeiro a volta A; depois o bloco abaixo, uma vez, num lote só.
/* VOLTA-517
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DELETE FROM dbo.EstruturaPerfis WHERE Modulo = N'fin_totais';
ALTER TABLE dbo.EstruturaPerfis DROP CONSTRAINT CK_EstruturaPerfis_Modulo;
ALTER TABLE dbo.EstruturaPerfis ADD CONSTRAINT CK_EstruturaPerfis_Modulo CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura', N'despesas', N'despesas_ver'));
COMMIT TRANSACTION;
VOLTA-517 */
-- ============================================================
SET XACT_ABORT ON;
IF OBJECT_ID(N'dbo.EstruturaPerfis', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaPerfis')
                   AND definition LIKE N'%fin_totais%')
BEGIN
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaPerfis'))
        ALTER TABLE dbo.EstruturaPerfis DROP CONSTRAINT CK_EstruturaPerfis_Modulo;
    ALTER TABLE dbo.EstruturaPerfis ADD CONSTRAINT CK_EstruturaPerfis_Modulo
        CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura', N'despesas', N'despesas_ver', N'fin_totais'));
    INSERT INTO dbo.EstruturaPerfis (CargoId, Modulo)
    SELECT c.CargoId, N'fin_totais' FROM dbo.EstruturaCargos c
    WHERE c.Nivel = N'AREA' AND c.Nome = N'Pastor de área'
      AND NOT EXISTS (SELECT 1 FROM dbo.EstruturaPerfis p WHERE p.CargoId = c.CargoId AND p.Modulo IN (N'financeiro', N'fin_totais'));
    COMMIT TRANSACTION;
END
GO
