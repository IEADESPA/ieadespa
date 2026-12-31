-- ============================================================
-- Migração 507 — a permissão própria "Despesas" (ver × editar), issue #137 (as despesas da congregação; a resposta de 18/12/2026).
--
-- Quem cadastra a despesa da congregação (a luz, a água, o aluguel) tem a permissão "despesas"; quem só acompanha tem "despesas_ver". A Geral liga
-- uma ou outra em cada cargo da congregação e da área pela tela "Perfis de acesso" (a Estrutura) e, nos papéis da Geral, pelas caixinhas de
-- Catálogos › Papéis. Ninguém ganha o lançar de dízimos junto: o "despesas" não abre o Financeiro (shared/auth.js; a rota api/FinDespesas).
-- Exemplo: o dirigente de Vila Nova paga a luz na hora e cadastra a despesa com a foto da conta, sem ver as folhas do bloco.
--
-- O que muda aqui:
--  1. As duas caixinhas novas em dbo.Funcionalidades (o modelo da 506).
--  2. O perfil do cargo (dbo.EstruturaPerfis, migração 430) aceita 'despesas' e 'despesas_ver'. A CHECK cresce UMA vez só (quando ainda não tem o
--     'despesas_ver'), e só nessa vez entram as marcas de partida da resposta dele (Despesas #137, "quem pode cadastrar"): o dirigente, a
--     secretaria e a tesouraria da congregação, e a tesouraria da área (que cadastra pela congregação). O que a Geral mudar depois pela tela não
--     volta numa reexecução. Os cargos da Geral não recebem: a Tesouraria Geral aceita e paga pelo Financeiro.
--
-- Número 507: depois da 506 (a faixa das permissões). Idempotente: seguro para reexecutar.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla na main por pull request. A 507 fica no banco: o código de antes não lê as linhas novas dos perfis
--     (shared/acessoPeloCargo.js ignora o módulo que não conhece) e a caixinha sem rota não abre nada.
--  B. O banco (só se a própria 507 der defeito): primeiro a volta A; depois o bloco abaixo, uma vez, num lote só. Os papéis da Geral que marcaram
--     as caixinhas novas ficam com a palavra no texto das permissões, sem efeito.
/* VOLTA-507
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DELETE FROM dbo.EstruturaPerfis WHERE Modulo IN (N'despesas', N'despesas_ver');
ALTER TABLE dbo.EstruturaPerfis DROP CONSTRAINT CK_EstruturaPerfis_Modulo;
ALTER TABLE dbo.EstruturaPerfis ADD CONSTRAINT CK_EstruturaPerfis_Modulo CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura'));
DELETE FROM dbo.Funcionalidades WHERE Chave IN (N'despesas', N'despesas_ver');
COMMIT TRANSACTION;
VOLTA-507 */
-- ============================================================

-- ---- 1. as duas caixinhas ----
IF NOT EXISTS (SELECT 1 FROM dbo.Funcionalidades WHERE Chave = N'despesas')
    INSERT INTO dbo.Funcionalidades (Chave, Nome) VALUES (N'despesas', N'Despesas da congregação — cadastrar e acompanhar (sem lançar dízimos)');
GO
IF NOT EXISTS (SELECT 1 FROM dbo.Funcionalidades WHERE Chave = N'despesas_ver')
    INSERT INTO dbo.Funcionalidades (Chave, Nome) VALUES (N'despesas_ver', N'Despesas da congregação — só ver (sem cadastrar)');
GO

-- ---- 2. o perfil do cargo aceita as despesas, e as marcas de partida (uma vez só) ----
SET XACT_ABORT ON;
IF OBJECT_ID(N'dbo.EstruturaPerfis', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaPerfis')
                   AND definition LIKE N'%despesas_ver%')
BEGIN
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_EstruturaPerfis_Modulo' AND parent_object_id = OBJECT_ID(N'dbo.EstruturaPerfis'))
        ALTER TABLE dbo.EstruturaPerfis DROP CONSTRAINT CK_EstruturaPerfis_Modulo;
    ALTER TABLE dbo.EstruturaPerfis ADD CONSTRAINT CK_EstruturaPerfis_Modulo CHECK (Modulo IN (N'membros', N'financeiro', N'estrutura', N'despesas', N'despesas_ver'));
    INSERT INTO dbo.EstruturaPerfis (CargoId, Modulo)
    SELECT c.CargoId, N'despesas' FROM (VALUES
        (N'CONGREGACAO', N'Dirigente'), (N'CONGREGACAO', N'Secretário'), (N'CONGREGACAO', N'Tesoureiro'),
        (N'AREA', N'Tesoureiro da área')
    ) AS v(Nivel, Nome)
    JOIN dbo.EstruturaCargos c ON c.Nivel = v.Nivel AND c.Nome = v.Nome
    WHERE NOT EXISTS (SELECT 1 FROM dbo.EstruturaPerfis p WHERE p.CargoId = c.CargoId AND p.Modulo IN (N'despesas', N'despesas_ver'));
    COMMIT TRANSACTION;
END
GO
