-- ============================================================
-- Migração 236 — FASE 10, Financeiro (módulo 2), a 2ª leva, issue #218 (22/12/2026): A DESPESA DA CONGREGAÇÃO NA FILA DO CONSELHO FISCAL.
--
-- O desenho é a rodada 38 ("depois", o Conselho Fiscal). A despesa paga (ou reposta) pela Tesouraria Geral vira uma nota da auditoria, conferida
-- por 2 dos 3 conselheiros como as outras. A âncora (FinNotas, migração 215) era um repasse OU um movimento da Geral; agora pode ser uma despesa
-- (FinDespesas, migração 219). A situação "falta a nota" sai da própria despesa (NotaNome): nada novo a guardar.
-- 1. FinNotas.DespesaId, com a trava "uma nota é uma coisa só" refeita para as três, e uma âncora só por despesa.
--
-- Idempotente: a coluna, a trava e o índice só nascem se ainda não existirem. Só acrescenta: as notas de antes continuam como estão.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla na main por pull request. A 236 fica no banco (o código de antes não vê a coluna, e as notas de
--     repasse e de movimento continuam entrando).
--  B. O banco (só se a própria 236 der defeito): primeiro a volta A; depois o bloco abaixo, uma vez, num lote só. Ele para sem mexer em nada se o
--     Conselho Fiscal já conferiu alguma despesa (aí a escolha é ficar com a 236 ou restaurar a cópia do banco).
--     Para voltar também a 219, esta VOLTA-236 vem ANTES da VOLTA-219 (a FinNotas aponta para a FinDespesas).
/* VOLTA-236
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.FinNotas WHERE DespesaId IS NOT NULL)
    THROW 50236, N'A volta da 236 parou sem mexer em nada: o Conselho Fiscal já conferiu despesa. Fique com a 236 (a volta A) ou restaure a cópia do banco.', 1;
DROP INDEX UX_FinNotas_Despesa ON dbo.FinNotas;
ALTER TABLE dbo.FinNotas DROP CONSTRAINT CK_FinNotas_UmaSo;
ALTER TABLE dbo.FinNotas DROP CONSTRAINT FK_FinNotas_Despesa;
ALTER TABLE dbo.FinNotas DROP COLUMN DespesaId;
ALTER TABLE dbo.FinNotas ADD CONSTRAINT CK_FinNotas_Uma CHECK ((RepasseId IS NOT NULL AND MovimentoId IS NULL) OR (RepasseId IS NULL AND MovimentoId IS NOT NULL));
COMMIT TRANSACTION;
VOLTA-236 */
-- ============================================================

IF COL_LENGTH(N'dbo.FinNotas', N'DespesaId') IS NULL
    ALTER TABLE dbo.FinNotas ADD DespesaId INT NULL CONSTRAINT FK_FinNotas_Despesa REFERENCES dbo.FinDespesas(DespesaId);
GO
-- a trava nova entra antes de a velha sair: a tabela nunca fica sem nenhuma
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinNotas_UmaSo' AND parent_object_id = OBJECT_ID(N'dbo.FinNotas'))
    ALTER TABLE dbo.FinNotas ADD CONSTRAINT CK_FinNotas_UmaSo CHECK (
        (CASE WHEN RepasseId IS NULL THEN 0 ELSE 1 END) + (CASE WHEN MovimentoId IS NULL THEN 0 ELSE 1 END) + (CASE WHEN DespesaId IS NULL THEN 0 ELSE 1 END) = 1);
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinNotas_Uma' AND parent_object_id = OBJECT_ID(N'dbo.FinNotas'))
    ALTER TABLE dbo.FinNotas DROP CONSTRAINT CK_FinNotas_Uma;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinNotas_Despesa' AND object_id = OBJECT_ID(N'dbo.FinNotas'))
    CREATE UNIQUE INDEX UX_FinNotas_Despesa ON dbo.FinNotas (DespesaId) WHERE DespesaId IS NOT NULL;
GO
