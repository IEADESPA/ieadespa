-- ============================================================
-- Migração 239 — FASE 10, Financeiro (módulo 2), issue #339 (30/12/2026): O SALDO ANTERIOR COMO ENTRADA COMUM.
-- O saldo de dezembro entra no fim de janeiro como uma entrada comum, em todo centro de custo (os departamentos e as secretarias, os 3 centros do tesouro
-- e o caixa de cada congregação). A trava da entrada no livro dos centros (CK_FinMovimentosCentro_Entrada, migração 212) passa a aceitar a categoria
-- ANTERIOR ("Saldo anterior"): com o nome próprio, os relatórios o mostram separado, porque ele não é receita do ano.
--
-- Idempotente: só troca a trava se a de agora ainda não aceita o ANTERIOR. Não apaga nem muda nenhuma linha.
--
-- PLANO DE VOLTA (vai também no pull request, junto da cópia do banco tirada antes do deploy):
-- A. A volta só do código (o caminho normal): reverter a mescla na main por pull request. A 239 FICA no banco (ela só acrescenta). Enquanto o código de
--    antes roda, o saldo anterior já lançado aparece no livro dos departamentos com o nome "Entrada", conta como receita no pacote do contador e, na
--    congregação, some do caixa: não mandar o pacote ao contador nesse tempo.
-- B. A volta do banco (só se a própria 239 der defeito): PRIMEIRO a volta do código (A); depois o script abaixo, uma vez. Ele só anda se nenhum saldo
--    anterior foi lançado; se já houver, para sem mexer em nada (erro 50239).
/* VOLTA-239 (a volta B; copiar daqui até o fim do bloco e rodar num lote só)
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.FinMovimentosCentro WHERE Categoria = N'ANTERIOR')
    THROW 50239, N'A volta da 239 parou sem mexer em nada: já há saldo anterior lançado. Fique com a 239 (a volta A).', 1;
ALTER TABLE dbo.FinMovimentosCentro DROP CONSTRAINT CK_FinMovimentosCentro_Entrada;
ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Entrada
    CHECK ((Tipo = 'ENTRADA' AND Valor > 0 AND Categoria IS NOT NULL AND Categoria IN ('OFERTA_CULTO', 'MENSALIDADES', 'OUTRA'))
           OR (Tipo <> 'ENTRADA' AND Categoria IS NULL));
COMMIT TRANSACTION;
VOLTA-239 */
-- ============================================================
SET XACT_ABORT ON;
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE name = N'CK_FinMovimentosCentro_Entrada' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro') AND definition LIKE N'%''ANTERIOR''%')
BEGIN
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Entrada' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
        ALTER TABLE dbo.FinMovimentosCentro DROP CONSTRAINT CK_FinMovimentosCentro_Entrada;
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Entrada
        CHECK ((Tipo = 'ENTRADA' AND Valor > 0 AND Categoria IS NOT NULL AND Categoria IN ('OFERTA_CULTO', 'MENSALIDADES', 'OUTRA', 'ANTERIOR'))
               OR (Tipo <> 'ENTRADA' AND Categoria IS NULL));
    COMMIT TRANSACTION;
END
GO
