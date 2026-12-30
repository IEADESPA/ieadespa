-- ============================================================
-- Migração 510 — o Pastor de área VÊ, sem lançar, o Financeiro das congregações da área dele (issue #330, decisão do responsável de 30/12/2026).
--
-- O perfil do cargo (dbo.EstruturaPerfis, migração 430) ganha o módulo "financas_ver": o Financeiro só para ver. Ele vira a permissão "financeiro_ver"
-- (migração 303), que só vale num pedido de leitura (shared/acessoPeloCargo.js e shared/auth.js), no alcance do cargo: as congregações da área. O nome
-- do módulo cabe na coluna NVARCHAR(12). Exemplo: o pastor da Área 2 abre o Financeiro e vê as folhas e os repasses de Vila Nova; não lança nem paga.
--
-- O que muda aqui, UMA vez só (quando a CHECK ainda não tem o 'financas_ver'):
--  1. A CHECK aceita o módulo novo.
--  2. O cargo Pastor de área ganha "financas_ver" e "despesas_ver" (as Saídas também são o Financeiro da congregação), cada um só se o cargo ainda não
--     tem aquele módulo, inteiro ou só para ver. O que a Geral mudar depois na tela "Perfis de acesso" não volta numa reexecução.
-- Nenhum outro cargo muda: o dirigente e a secretária seguem só com as Saídas. O papel antigo de Catálogos › Papéis também não muda: quem ainda entra por
-- ele ganha o "Financeiro — ver" quando a Geral marcar a caixinha.
--
-- Quem está com a sessão aberta vê o Financeiro quando entrar de novo.
--
-- Número 510: depois da 509 (a faixa das permissões). Idempotente: seguro para reexecutar.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  0. Sem código nem banco: a Geral desliga o Financeiro do Pastor de área em "Perfis de acesso", e vale na hora.
--  A. Só o código: reverter a mescla por pull request. O código de antes não conhece o "financas_ver" e não dá acesso nenhum por ele (o pastor fica só
--     com as Saídas para ler).
--  B. O banco (só se a própria 510 der defeito, ou antes da volta da 507): primeiro a volta A; depois o bloco abaixo, uma vez, num lote só. O
--     "despesas_ver" do Pastor de área se desliga na tela.
/* VOLTA-510
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DELETE FROM dbo.EstruturaPerfis WHERE Modulo = N'financas_ver';
ALTER TABLE dbo.EstruturaPerfis DROP CONSTRAINT CK_EstruturaPerfis_Modulo;
ALTER TABLE dbo.EstruturaPerfis ADD CONSTRAINT CK_EstruturaPerfis_Modulo CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura', N'despesas', N'despesas_ver'));
COMMIT TRANSACTION;
VOLTA-510 */
-- ============================================================
SET XACT_ABORT ON;
IF OBJECT_ID(N'dbo.EstruturaPerfis', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaPerfis')
                   AND definition LIKE N'%financas_ver%')
BEGIN
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaPerfis'))
        ALTER TABLE dbo.EstruturaPerfis DROP CONSTRAINT CK_EstruturaPerfis_Modulo;
    ALTER TABLE dbo.EstruturaPerfis ADD CONSTRAINT CK_EstruturaPerfis_Modulo
        CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura', N'despesas', N'despesas_ver', N'financas_ver'));
    INSERT INTO dbo.EstruturaPerfis (CargoId, Modulo)
    SELECT c.CargoId, N'financas_ver' FROM dbo.EstruturaCargos c
    WHERE c.Nivel = N'AREA' AND c.Nome = N'Pastor de área'
      AND NOT EXISTS (SELECT 1 FROM dbo.EstruturaPerfis p WHERE p.CargoId = c.CargoId AND p.Modulo IN (N'financeiro', N'financas_ver'));
    INSERT INTO dbo.EstruturaPerfis (CargoId, Modulo)
    SELECT c.CargoId, N'despesas_ver' FROM dbo.EstruturaCargos c
    WHERE c.Nivel = N'AREA' AND c.Nome = N'Pastor de área'
      AND NOT EXISTS (SELECT 1 FROM dbo.EstruturaPerfis p WHERE p.CargoId = c.CargoId AND p.Modulo IN (N'despesas', N'despesas_ver'));
    COMMIT TRANSACTION;
END
GO
