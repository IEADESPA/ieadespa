-- ============================================================
-- Migração 435 — a Estrutura (FASE 10, módulo 3): A VIRADA DO ANO DA GERAL (r33-posse "virada").
--
-- Em dezembro, a Geral renova em lote só o executivo: os dirigentes e os pastores de área. Na tela "A virada para AAAA", cada um vem marcado como
-- "continua"; a Geral desmarca quem não continua ("não continua · sai em 31/12", com o "Pôr o novo ›") e manda os termos do ano que vem de uma vez
-- ("Mandar os N termos de AAAA"). A diretoria de cada congregação não entra: em janeiro, o dirigente cadastra a dele.
--
-- O que muda aqui:
--  - EstruturaMandatos.NaoContinua: a marca da Geral no mandato deste ano de quem NÃO continua no ano que vem. Fica guardada (a Geral pode montar a
--    virada em mais de um dia, sem perder o que desmarcou) e só vale até o lote: depois de mandado o termo do ano que vem, a marca não muda mais.
--    Quem não continua sai do cargo em 31/12, às 23h59, como todo mandato que vence (nada mais muda no acesso).
--
-- Faixa 430 a 449 (a Estrutura, F5 e F6). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaMandatos') AND name = N'NaoContinua')
    ALTER TABLE dbo.EstruturaMandatos ADD NaoContinua BIT NOT NULL CONSTRAINT DF_EstruturaMandatos_NaoContinua DEFAULT 0;
GO
