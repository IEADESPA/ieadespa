-- ============================================================
-- Migração 212 — FASE 10, Financeiro (módulo 2), issue #86: OS CENTROS DE CUSTO DOS DEPARTAMENTOS E DAS SECRETARIAS (aprovado por ele em
-- 03/12/2026, com o escopo reduzido registrado em docs/gestao/MUDANCAS.md; as telas do r21-tesouro, do r27 e do r21-caixa; a migração e o plano de
-- volta em docs/plano/financeiro-construcao.md, seção 2).
--
-- O dinheiro está todo nas contas da Geral. A Tesouraria Geral lança, na conta geral, as entradas e as saídas de cada departamento e secretaria, e
-- o livro do centro (FinMovimentosCentro, migração 200) separa quanto é de cada um. Fora do 60/40. Em janeiro, só os centros GERAIS; os das
-- congregações e das áreas esperam o módulo de Departamentos e Secretarias.
--
-- 1. FinCentrosCusto.DepartamentoId: o centro de um departamento ou de uma secretaria aponta para o catálogo (Departamentos). Nascem sozinhos os
--    gerais: um por departamento (Tipo DEPARTAMENTO no catálogo) e um por secretaria (SECRETARIA_ADJUNTA), sem congregação e sem área, com o código
--    DEP_<id>. O deploy roda esta migração de novo e ela completa a secretaria que surgir (como a congregação, na 200). O nome, o tipo e se está
--    aberto vêm do catálogo, lidos na hora (o que a 212 grava no centro é só a semente).
-- 2. FinMovimentosCentro: a ENTRADA (a oferta dos cultos deles, as mensalidades de quem apoia ou outra entrada: a Categoria) e a SAÍDA com o
--    comprovante (a foto da nota ou do recibo, no container privado dos documentos, com o nome começando por "ccm-") e o que foi pago. O estorno
--    continua o da 200 (o movimento contrário, com o motivo, uma vez só).
-- 3. FinSaldosAbertura.GrupoId: o saldo de abertura dos departamentos e das secretarias é lançado num grupo (um comprovante para todos) e o
--    Conselho Fiscal confere o grupo numa conferência só. O GrupoId é o SaldoAberturaId do primeiro do grupo (o primeiro aponta para si mesmo).
--
-- Idempotente: cada coluna, restrição e índice só nasce se faltar; os centros só são semeados se faltarem (nunca regrava um nome).
--
-- PLANO DE VOLTA (o portão da #86, I2; vai também no pull request da produção, junto da cópia do banco tirada antes do deploy):
-- A. A volta só do código (o caminho normal, se a tela ou a regra der defeito): reverter a mescla na main por pull request (git revert -m 1).
--    A 212 FICA no banco: ela só acrescenta (colunas que aceitam vazio, CHECKs que o código de antes cumpre e 8 centros que o código de antes não
--    mostra no painel nem soma no r26). O que foi lançado fica guardado e volta a aparecer quando o código voltar. Enquanto o código de antes roda:
--    (1) o r26 deixa de contar o dinheiro dos departamentos na conta geral (o 1º número fica menor que o banco nesse valor); (2) um grupo de saldo
--    de abertura que esteja esperando o Conselho Fiscal aparece em cartões separados, um por centro, e cada um vale sozinho: antes de voltar, o
--    Conselho confere ou devolve o grupo (a consulta "esperando" abaixo tem de dar 0); (3) excluir no catálogo um departamento ou secretaria que
--    tem centro dá erro (a chave do centro): não excluir nesse tempo.
-- B. A volta do banco (só se a própria 212 der defeito no banco): PRIMEIRO a volta do código (A), senão o deploy seguinte roda a 212 de novo;
--    depois o script abaixo, uma vez, no banco. Ele só anda se nada foi lançado com a 212 (nenhuma entrada, saída, abertura ou grupo dos
--    departamentos); se já houver, ele para sem mexer em nada (erro 50212), e a escolha é ficar com a 212 (A) ou restaurar a cópia do banco
--    tirada antes do deploy e lançar de novo o que entrou depois dela.
-- Provado no LocalDB (04/12/2026): depois do script, o esquema é igual ao da 211 e a 212 roda de novo por cima sem erro; com lançamento dos
-- departamentos, o script para (50212) sem mexer em nada; o código de antes da #86 roda sobre o banco com a 212 (o e2e-209 dele, 112/112) e, com o
-- que ela lançou, deixa os departamentos fora do painel da Geral e do r26 e mostra o grupo esperando em 8 cartões no Conselho Fiscal.
--
-- A consulta "esperando" (a volta A): SELECT COUNT(*) FROM dbo.FinSaldosAbertura WHERE GrupoId IS NOT NULL AND Situacao = N'CONSELHO';
/* VOLTA-212 (a volta B; copiar daqui até o fim do bloco e rodar num lote só)
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.FinMovimentosCentro WHERE Tipo IN ('ENTRADA', 'SAIDA') OR Categoria IS NOT NULL OR ComprovanteNome IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.FinSaldosAbertura WHERE GrupoId IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.FinMovimentosCentro m JOIN dbo.FinCentrosCusto c ON c.CentroCustoId = m.CentroCustoId WHERE c.DepartamentoId IS NOT NULL)
   OR EXISTS (SELECT 1 FROM dbo.FinSaldosAbertura s JOIN dbo.FinCentrosCusto c ON c.CentroCustoId = s.CentroCustoId WHERE c.DepartamentoId IS NOT NULL)
    THROW 50212, N'A volta da 212 parou sem mexer em nada: já há lançamento dos departamentos. Fique com a 212 (a volta A) ou restaure a cópia do banco.', 1;
-- 3. o grupo do saldo de abertura
DROP INDEX IX_FinSaldosAbertura_Grupo ON dbo.FinSaldosAbertura;
ALTER TABLE dbo.FinSaldosAbertura DROP CONSTRAINT FK_FinSaldosAbertura_Grupo;
ALTER TABLE dbo.FinSaldosAbertura DROP COLUMN GrupoId;
-- 2. a entrada e a saída (o tipo volta ao CHECK da 200)
ALTER TABLE dbo.FinMovimentosCentro DROP CONSTRAINT CK_FinMovimentosCentro_Comprovante, CK_FinMovimentosCentro_Saida, CK_FinMovimentosCentro_Entrada,
    CK_FinMovimentosCentro_Tipo;
ALTER TABLE dbo.FinMovimentosCentro DROP COLUMN Categoria, ComprovanteNome, ComprovanteTipo, ComprovanteArquivo;
ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Tipo
    CHECK (Tipo IS NOT NULL AND Tipo IN ('ABERTURA', 'ESTORNO', 'RATEIO', 'REPASSE', 'SAIDA'));
-- 1. os centros dos departamentos e das secretarias (sem lançamento, conferido acima)
DELETE FROM dbo.FinCentrosCusto WHERE DepartamentoId IS NOT NULL;
DROP INDEX UX_FinCentrosCusto_DepartamentoGeral ON dbo.FinCentrosCusto;
DROP INDEX IX_FinCentrosCusto_Departamento ON dbo.FinCentrosCusto;
ALTER TABLE dbo.FinCentrosCusto DROP CONSTRAINT CK_FinCentrosCusto_Departamento, CK_FinCentrosCusto_Lugar, FK_FinCentrosCusto_Departamento;
ALTER TABLE dbo.FinCentrosCusto DROP COLUMN DepartamentoId;
COMMIT TRANSACTION;
VOLTA-212 */
-- ============================================================

-- ---- 1. o centro do departamento ----
IF COL_LENGTH(N'dbo.FinCentrosCusto', N'DepartamentoId') IS NULL
    ALTER TABLE dbo.FinCentrosCusto ADD DepartamentoId INT NULL CONSTRAINT FK_FinCentrosCusto_Departamento REFERENCES dbo.Departamentos(DepartamentoId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinCentrosCusto_Departamento' AND parent_object_id = OBJECT_ID(N'dbo.FinCentrosCusto'))
    ALTER TABLE dbo.FinCentrosCusto WITH CHECK ADD CONSTRAINT CK_FinCentrosCusto_Departamento
        CHECK ((Tipo IN ('DEPARTAMENTO', 'SECRETARIA') AND DepartamentoId IS NOT NULL) OR (Tipo NOT IN ('DEPARTAMENTO', 'SECRETARIA') AND DepartamentoId IS NULL));
GO
-- um centro é da congregação ou da área, nunca dos dois
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinCentrosCusto_Lugar' AND parent_object_id = OBJECT_ID(N'dbo.FinCentrosCusto'))
    ALTER TABLE dbo.FinCentrosCusto WITH CHECK ADD CONSTRAINT CK_FinCentrosCusto_Lugar CHECK (CongregacaoId IS NULL OR AreaId IS NULL);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinCentrosCusto_Departamento' AND object_id = OBJECT_ID(N'dbo.FinCentrosCusto'))
    CREATE INDEX IX_FinCentrosCusto_Departamento ON dbo.FinCentrosCusto (DepartamentoId);
GO
-- um centro geral por departamento ou secretaria
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinCentrosCusto_DepartamentoGeral' AND object_id = OBJECT_ID(N'dbo.FinCentrosCusto'))
    CREATE UNIQUE INDEX UX_FinCentrosCusto_DepartamentoGeral ON dbo.FinCentrosCusto (DepartamentoId)
        WHERE DepartamentoId IS NOT NULL AND CongregacaoId IS NULL AND AreaId IS NULL;
GO
-- os gerais que nascem sozinhos: só os que faltam (o ministério sem caixa, de outro tipo no catálogo, não ganha centro)
INSERT INTO dbo.FinCentrosCusto (Codigo, Nome, Tipo, DepartamentoId)
SELECT CONCAT(N'DEP_', d.DepartamentoId), LEFT(d.Nome, 150), CASE WHEN d.Tipo = N'DEPARTAMENTO' THEN 'DEPARTAMENTO' ELSE 'SECRETARIA' END, d.DepartamentoId
FROM dbo.Departamentos d
WHERE d.Tipo IN (N'DEPARTAMENTO', N'SECRETARIA_ADJUNTA') AND d.Ativo = 1
  AND NOT EXISTS (SELECT 1 FROM dbo.FinCentrosCusto f WHERE f.DepartamentoId = d.DepartamentoId AND f.CongregacaoId IS NULL AND f.AreaId IS NULL)
  AND NOT EXISTS (SELECT 1 FROM dbo.FinCentrosCusto f WHERE f.Codigo = CONCAT(N'DEP_', d.DepartamentoId));
GO

-- ---- 2. a entrada e a saída no livro do centro ----
SET XACT_ABORT ON;
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE name = N'CK_FinMovimentosCentro_Tipo' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro') AND definition LIKE N'%''ENTRADA''%')
BEGIN
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Tipo' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
        ALTER TABLE dbo.FinMovimentosCentro DROP CONSTRAINT CK_FinMovimentosCentro_Tipo;
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Tipo
        CHECK (Tipo IS NOT NULL AND Tipo IN ('ABERTURA', 'ESTORNO', 'RATEIO', 'REPASSE', 'SAIDA', 'ENTRADA'));
    COMMIT TRANSACTION;
END
GO
IF COL_LENGTH(N'dbo.FinMovimentosCentro', N'Categoria') IS NULL
    ALTER TABLE dbo.FinMovimentosCentro ADD Categoria NVARCHAR(12) NULL;
GO
IF COL_LENGTH(N'dbo.FinMovimentosCentro', N'ComprovanteNome') IS NULL
    ALTER TABLE dbo.FinMovimentosCentro ADD ComprovanteNome NVARCHAR(60) NULL, ComprovanteTipo NVARCHAR(40) NULL, ComprovanteArquivo NVARCHAR(120) NULL;
GO
-- a entrada é maior que zero e diz o que é; só a entrada tem a categoria (o "IS NOT NULL" explícito: o CHECK aceita o desconhecido do NULL)
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Entrada' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Entrada
        CHECK ((Tipo = 'ENTRADA' AND Valor > 0 AND Categoria IS NOT NULL AND Categoria IN ('OFERTA_CULTO', 'MENSALIDADES', 'OUTRA'))
               OR (Tipo <> 'ENTRADA' AND Categoria IS NULL));
GO
-- a saída é menor que zero, com o comprovante e o que foi pago
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Saida' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Saida
        CHECK (Tipo <> 'SAIDA' OR (Valor < 0 AND ComprovanteNome IS NOT NULL AND LEN(LTRIM(RTRIM(ISNULL(Descricao, N'')))) > 0));
GO
-- o comprovante: todo ou nada, só na entrada e na saída, com o nome "ccm-" e o tipo de foto ou PDF (cada parte com o "IS NOT NULL" explícito)
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinMovimentosCentro_Comprovante' AND parent_object_id = OBJECT_ID(N'dbo.FinMovimentosCentro'))
    ALTER TABLE dbo.FinMovimentosCentro WITH CHECK ADD CONSTRAINT CK_FinMovimentosCentro_Comprovante
        CHECK ((ComprovanteNome IS NULL AND ComprovanteTipo IS NULL AND ComprovanteArquivo IS NULL)
               OR (Tipo IN ('ENTRADA', 'SAIDA') AND ComprovanteNome IS NOT NULL AND ComprovanteNome LIKE N'ccm-%'
                   AND ComprovanteTipo IS NOT NULL AND ComprovanteTipo IN (N'image/jpeg', N'image/png', N'image/webp', N'application/pdf')
                   AND ComprovanteArquivo IS NOT NULL AND LEN(ComprovanteArquivo) > 0));
GO

-- ---- 3. o saldo de abertura em grupo ----
IF COL_LENGTH(N'dbo.FinSaldosAbertura', N'GrupoId') IS NULL
    ALTER TABLE dbo.FinSaldosAbertura ADD GrupoId INT NULL CONSTRAINT FK_FinSaldosAbertura_Grupo REFERENCES dbo.FinSaldosAbertura(SaldoAberturaId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinSaldosAbertura_Grupo' AND object_id = OBJECT_ID(N'dbo.FinSaldosAbertura'))
    CREATE INDEX IX_FinSaldosAbertura_Grupo ON dbo.FinSaldosAbertura (GrupoId);
GO
