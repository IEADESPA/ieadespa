-- ============================================================
-- Migração 219 — FASE 10, Financeiro (módulo 2), a 2ª leva, issue #137 (18/12/2026): AS DESPESAS DA CONGREGAÇÃO.
--
-- As regras são as da issue #137 (as decisões dele de 10/12 e de 18/12/2026) e do registro da fase 10 (19/11/2026); o desenho é a rodada 38.
-- 1. FinDespesaTipos: a lista de tipos que a Tesouraria Geral mantém pela tela (o nome e o exemplo do detalhe). Tipo usado não se apaga: desliga,
--    com quem, quando e o motivo, e liga de novo. Os tipos da r38 entram só com a tabela vazia (o que a Geral mudar depois não volta).
-- 2. FinDespesasLimites: o valor que leva a despesa ao Presidente (só ele muda; a última linha vale; as outras são a lista das mudanças, com quem
--    e quando). Começa em R$ 5.000,00, a decisão dele de 18/12/2026 (a linha de partida, sem quem mudou), só com a tabela vazia.
-- 3. FinDespesas: cada despesa de uma congregação.
--    - O cadastro (a congregação, ou a área em nome dela: PelaArea): o tipo, o detalhe, o valor, o dia (vence em, quando a Geral paga; pago em,
--      quando a congregação já pagou: QuemPaga), o mês do relatório (Mes, dia 1; ForaDoPrazo quando passou do dia 5 do mês seguinte, a r27) e a
--      marca "Repete todo mês". A série que repete: SerieId (a 1ª despesa dela) e SerieMes (o mês de cada uma na série; um só por série).
--    - A nota (ou o boleto): pode vir depois, até o fechamento; todo ou nada, com quem e quando, no container privado ("dsn-...").
--    - ESPERA → a Tesouraria Geral aceita (marca o Jeito: COMUM, sai do caixa da congregação; FIXA, sai do relatório do mês, antes do 60/40) ou não
--      aceita (NAO_ACEITA, com o motivo). Acima do valor do Presidente, a aceita vai a ele (PRESIDENTE, PeloPresidente = 1): autoriza (ACEITA) ou
--      não (NAO_AUTORIZADA, com o motivo), e outra pessoa paga (22/12/2026). A aceita a Geral paga (o boleto) ou repõe (a congregação já pagou): PAGA, com o dia, de onde e o
--      comprovante opcional ("dsc-...").
--    - NAO_HOUVE: a da série que repete e não houve naquele mês (a série anda; nada a pagar).
--    - Nada se apaga. O dinheiro em DECIMAL(14,2), como o resto do Financeiro (o código trabalha em centavos).
--
-- Idempotente: cada tabela, cada índice e a trava "quem autorizou não paga" só nascem se ainda não existirem.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla na main por pull request. A 219 fica no banco (ela só acrescenta; o código de antes não a vê).
--  B. O banco (só se a própria 219 der defeito): primeiro a volta A; depois o bloco abaixo, uma vez, num lote só. Ele para sem mexer em nada se
--     alguma despesa já foi gravada (aí a escolha é ficar com a 219 ou restaurar a cópia do banco). A lista de tipos mudada pela Geral e o valor
--     do Presidente se perdem com ele: anote antes.
/* VOLTA-219
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.FinDespesas)
    THROW 50219, N'A volta da 219 parou sem mexer em nada: já há despesa gravada. Fique com a 219 (a volta A) ou restaure a cópia do banco.', 1;
DROP TABLE dbo.FinDespesas;
DROP TABLE dbo.FinDespesasLimites;
DROP TABLE dbo.FinDespesaTipos;
COMMIT TRANSACTION;
VOLTA-219 */
-- ============================================================

-- ---- 1. os tipos de despesa (a lista da Tesouraria Geral) ----
IF OBJECT_ID(N'dbo.FinDespesaTipos', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinDespesaTipos (
        TipoId            INT IDENTITY PRIMARY KEY,
        Nome              NVARCHAR(40) NOT NULL,
        Exemplo           NVARCHAR(80) NULL,
        Ativo             BIT NOT NULL CONSTRAINT DF_FinDespesaTipos_Ativo DEFAULT 1,
        CriadoPor         INT NULL REFERENCES dbo.MembroReferencia(MembroId),
        CriadoEm          DATETIME2 NOT NULL CONSTRAINT DF_FinDespesaTipos_CriadoEm DEFAULT SYSUTCDATETIME(),
        DesligadoPor      INT NULL REFERENCES dbo.MembroReferencia(MembroId),
        DesligadoEm       DATETIME2 NULL,
        DesligadoMotivo   NVARCHAR(300) NULL,
        CONSTRAINT UQ_FinDespesaTipos_Nome UNIQUE (Nome),
        CONSTRAINT CK_FinDespesaTipos_Nome CHECK (LEN(Nome) > 0),
        -- ligado: nada do desligamento; desligado: quem, quando e o motivo
        CONSTRAINT CK_FinDespesaTipos_Desligado CHECK ((Ativo = 1 AND DesligadoPor IS NULL AND DesligadoEm IS NULL AND DesligadoMotivo IS NULL)
            OR (Ativo = 0 AND DesligadoPor IS NOT NULL AND DesligadoEm IS NOT NULL AND DesligadoMotivo IS NOT NULL AND LEN(DesligadoMotivo) > 0))
    );
END
GO
-- os tipos da r38 (o exemplo do detalhe aparece apagado no campo, para ajudar quem cadastra), só com a tabela vazia
IF NOT EXISTS (SELECT 1 FROM dbo.FinDespesaTipos)
    INSERT INTO dbo.FinDespesaTipos (Nome, Exemplo) VALUES
        (N'Luz', N'conta do mês'),
        (N'Água', N'conta do mês'),
        (N'Aluguel', N'salão do mês'),
        (N'Internet e telefone', N'plano do mês'),
        (N'Gás', N'botijão da cozinha'),
        (N'Limpeza', N'produtos de limpeza'),
        (N'Manutenção', N'conserto, pintura, reforma'),
        (N'Material de escritório', N'papel, tinta da impressora'),
        (N'Som e instrumentos', N'conserto da caixa de som'),
        (N'Outras', N'escreva o que foi');
GO

-- ---- 2. o valor que leva a despesa ao Presidente (a última linha vale) ----
IF OBJECT_ID(N'dbo.FinDespesasLimites', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinDespesasLimites (
        LimiteId          INT IDENTITY PRIMARY KEY,
        Valor             DECIMAL(14,2) NOT NULL,
        MudadoPor         INT NULL REFERENCES dbo.MembroReferencia(MembroId),
        MudadoEm          DATETIME2 NOT NULL CONSTRAINT DF_FinDespesasLimites_MudadoEm DEFAULT SYSUTCDATETIME(),
        CONSTRAINT CK_FinDespesasLimites_Valor CHECK (Valor > 0)
    );
END
GO
-- o valor de partida (a decisão dele de 18/12/2026), só com a tabela vazia: o que ele mudar pela tela não volta
IF NOT EXISTS (SELECT 1 FROM dbo.FinDespesasLimites)
    INSERT INTO dbo.FinDespesasLimites (Valor, MudadoPor) VALUES (5000.00, NULL);
GO

-- ---- 3. as despesas ----
IF OBJECT_ID(N'dbo.FinDespesas', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.FinDespesas (
        DespesaId          INT IDENTITY PRIMARY KEY,
        CongregacaoId      INT NOT NULL REFERENCES dbo.Congregacoes(CongregacaoId),
        TipoId             INT NOT NULL REFERENCES dbo.FinDespesaTipos(TipoId),
        Detalhe            NVARCHAR(120) NOT NULL,
        Valor              DECIMAL(14,2) NOT NULL,
        Dia                DATE NOT NULL,
        Mes                DATE NOT NULL,
        ForaDoPrazo        BIT NOT NULL CONSTRAINT DF_FinDespesas_ForaDoPrazo DEFAULT 0,
        QuemPaga           NVARCHAR(11) NOT NULL,
        Repete             BIT NOT NULL CONSTRAINT DF_FinDespesas_Repete DEFAULT 0,
        SerieId            INT NULL REFERENCES dbo.FinDespesas(DespesaId),
        SerieMes           DATE NULL,
        Situacao           NVARCHAR(14) NOT NULL CONSTRAINT DF_FinDespesas_Situacao DEFAULT N'ESPERA',
        Jeito              NVARCHAR(5) NULL,
        PelaArea           BIT NOT NULL CONSTRAINT DF_FinDespesas_PelaArea DEFAULT 0,
        CriadoPor          INT NOT NULL REFERENCES dbo.MembroReferencia(MembroId),
        CriadoEm           DATETIME2 NOT NULL CONSTRAINT DF_FinDespesas_CriadoEm DEFAULT SYSUTCDATETIME(),
        NotaNome           NVARCHAR(60) NULL,
        NotaTipo           NVARCHAR(40) NULL,
        NotaArquivo        NVARCHAR(120) NULL,
        NotaPor            INT NULL REFERENCES dbo.MembroReferencia(MembroId),
        NotaEm             DATETIME2 NULL,
        DecididoPor        INT NULL REFERENCES dbo.MembroReferencia(MembroId),
        DecididoEm         DATETIME2 NULL,
        Motivo             NVARCHAR(300) NULL,
        PeloPresidente     BIT NOT NULL CONSTRAINT DF_FinDespesas_PeloPresidente DEFAULT 0,
        PresidentePor      INT NULL REFERENCES dbo.MembroReferencia(MembroId),
        PresidenteEm       DATETIME2 NULL,
        MotivoPresidente   NVARCHAR(300) NULL,
        PagoPor            INT NULL REFERENCES dbo.MembroReferencia(MembroId),
        PagoEm             DATETIME2 NULL,
        PagoDia            DATE NULL,
        PagoDe             NVARCHAR(12) NULL,
        ComprovanteNome    NVARCHAR(60) NULL,
        ComprovanteTipo    NVARCHAR(40) NULL,
        ComprovanteArquivo NVARCHAR(120) NULL,
        CONSTRAINT CK_FinDespesas_Situacao CHECK (Situacao IN (N'ESPERA', N'NAO_ACEITA', N'PRESIDENTE', N'NAO_AUTORIZADA', N'ACEITA', N'PAGA', N'NAO_HOUVE')),
        CONSTRAINT CK_FinDespesas_QuemPaga CHECK (QuemPaga IN (N'GERAL', N'CONGREGACAO')),
        CONSTRAINT CK_FinDespesas_Mes CHECK (Mes = DATEFROMPARTS(YEAR(Mes), MONTH(Mes), 1)),
        CONSTRAINT CK_FinDespesas_Valor CHECK (Valor > 0),
        CONSTRAINT CK_FinDespesas_Detalhe CHECK (LEN(Detalhe) > 0),
        -- o jeito (comum ou fixa) nasce no aceite: antes dele (e na recusa, e no "não houve"), nenhum
        CONSTRAINT CK_FinDespesas_Jeito CHECK ((Jeito IS NULL AND Situacao IN (N'ESPERA', N'NAO_ACEITA', N'NAO_HOUVE'))
            OR (Jeito IS NOT NULL AND Jeito IN (N'COMUM', N'FIXA') AND Situacao IN (N'PRESIDENTE', N'NAO_AUTORIZADA', N'ACEITA', N'PAGA'))),
        -- a decisão da Tesouraria Geral: quem e quando, a partir do aceite; o motivo só quando não aceitou
        CONSTRAINT CK_FinDespesas_Decisao CHECK ((Situacao IN (N'ESPERA', N'NAO_HOUVE') AND DecididoPor IS NULL AND DecididoEm IS NULL AND Motivo IS NULL)
            OR (Situacao = N'NAO_ACEITA' AND DecididoPor IS NOT NULL AND DecididoEm IS NOT NULL AND Motivo IS NOT NULL AND LEN(Motivo) > 0)
            OR (Situacao IN (N'PRESIDENTE', N'NAO_AUTORIZADA', N'ACEITA', N'PAGA') AND DecididoPor IS NOT NULL AND DecididoEm IS NOT NULL AND Motivo IS NULL)),
        -- o Presidente: só na que foi a ele (PeloPresidente); esperando, nada dele; decidida, quem e quando; o motivo só quando não autorizou
        CONSTRAINT CK_FinDespesas_Presidente CHECK (
            (Situacao = N'PRESIDENTE' AND PeloPresidente = 1 AND PresidentePor IS NULL AND PresidenteEm IS NULL AND MotivoPresidente IS NULL)
            OR (Situacao = N'NAO_AUTORIZADA' AND PeloPresidente = 1 AND PresidentePor IS NOT NULL AND PresidenteEm IS NOT NULL AND MotivoPresidente IS NOT NULL
                AND LEN(MotivoPresidente) > 0)
            OR (Situacao IN (N'ACEITA', N'PAGA') AND PeloPresidente = 1 AND PresidentePor IS NOT NULL AND PresidenteEm IS NOT NULL AND MotivoPresidente IS NULL)
            OR (Situacao NOT IN (N'PRESIDENTE', N'NAO_AUTORIZADA') AND PeloPresidente = 0 AND PresidentePor IS NULL AND PresidenteEm IS NULL AND MotivoPresidente IS NULL)),
        -- o pagamento (ou a reposição): só na paga, com quem, quando, o dia e de onde; o comprovante, só nela
        CONSTRAINT CK_FinDespesas_Pago CHECK (
            (Situacao = N'PAGA' AND PagoPor IS NOT NULL AND PagoEm IS NOT NULL AND PagoDia IS NOT NULL AND PagoDe IS NOT NULL AND PagoDe IN (N'CONTA_GERAL', N'ESPECIE'))
            OR (Situacao <> N'PAGA' AND PagoPor IS NULL AND PagoEm IS NULL AND PagoDia IS NULL AND PagoDe IS NULL AND ComprovanteNome IS NULL)),
        -- o comprovante: todo ou nada, foto ou PDF, com o nome "dsc-" no container privado e o nome do arquivo de quem mandou
        CONSTRAINT CK_FinDespesas_Comprovante CHECK ((ComprovanteNome IS NULL AND ComprovanteTipo IS NULL AND ComprovanteArquivo IS NULL)
            OR (ComprovanteNome IS NOT NULL AND ComprovanteNome LIKE N'dsc-%' AND ComprovanteTipo IS NOT NULL
                AND ComprovanteTipo IN (N'image/jpeg', N'image/png', N'image/webp', N'application/pdf') AND ComprovanteArquivo IS NOT NULL AND LEN(ComprovanteArquivo) > 0)),
        -- a nota (ou o boleto): todo ou nada, foto ou PDF, com o nome "dsn-", quem e quando
        CONSTRAINT CK_FinDespesas_Nota CHECK ((NotaNome IS NULL AND NotaTipo IS NULL AND NotaArquivo IS NULL AND NotaPor IS NULL AND NotaEm IS NULL)
            OR (NotaNome IS NOT NULL AND NotaNome LIKE N'dsn-%' AND NotaTipo IS NOT NULL AND NotaTipo IN (N'image/jpeg', N'image/png', N'image/webp', N'application/pdf')
                AND NotaArquivo IS NOT NULL AND LEN(NotaArquivo) > 0 AND NotaPor IS NOT NULL AND NotaEm IS NOT NULL)),
        -- a série que repete: sem série, não repete; com série, o mês dela no dia 1
        CONSTRAINT CK_FinDespesas_Serie CHECK ((SerieId IS NULL AND SerieMes IS NULL AND Repete = 0)
            OR (SerieId IS NOT NULL AND SerieMes IS NOT NULL AND SerieMes = DATEFROMPARTS(YEAR(SerieMes), MONTH(SerieMes), 1))),
        -- o "não houve este mês" é só da série, e sem nota
        CONSTRAINT CK_FinDespesas_NaoHouve CHECK (Situacao <> N'NAO_HOUVE' OR SerieId IS NOT NULL),
        CONSTRAINT CK_FinDespesas_NaoHouveSemNota CHECK (Situacao <> N'NAO_HOUVE' OR NotaNome IS NULL)
    );
END
GO
-- acima do valor do Presidente, ele autoriza e OUTRA pessoa paga (a regra dele de 22/12/2026). Sem um dos dois (nulo), passa. Fora do CREATE TABLE para
-- nascer também no banco que já tem a tabela
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_FinDespesas_QuemAutorizouNaoPaga' AND parent_object_id = OBJECT_ID(N'dbo.FinDespesas'))
    ALTER TABLE dbo.FinDespesas WITH CHECK ADD CONSTRAINT CK_FinDespesas_QuemAutorizouNaoPaga CHECK (PagoPor <> PresidentePor);
GO
-- um mês só por série (a próxima nasce uma vez: a corrida de dois "mandar" da mesma é recusada pelo banco)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_FinDespesas_Serie' AND object_id = OBJECT_ID(N'dbo.FinDespesas'))
    CREATE UNIQUE INDEX UX_FinDespesas_Serie ON dbo.FinDespesas (SerieId, SerieMes) WHERE SerieId IS NOT NULL;
GO
-- a lista da congregação (e o caixa: a comum paga dela)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinDespesas_Congregacao' AND object_id = OBJECT_ID(N'dbo.FinDespesas'))
    CREATE INDEX IX_FinDespesas_Congregacao ON dbo.FinDespesas (CongregacaoId, Mes) INCLUDE (Situacao, Jeito, Valor, PagoDia, QuemPaga);
GO
-- a fila da Tesouraria Geral (o que espera ela ou o Presidente)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinDespesas_Fila' AND object_id = OBJECT_ID(N'dbo.FinDespesas'))
    CREATE INDEX IX_FinDespesas_Fila ON dbo.FinDespesas (Situacao, CongregacaoId) WHERE Situacao IN (N'ESPERA', N'PRESIDENTE', N'ACEITA');
GO
-- o tipo (quantas despesas usaram cada um; a chave estrangeira)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_FinDespesas_Tipo' AND object_id = OBJECT_ID(N'dbo.FinDespesas'))
    CREATE INDEX IX_FinDespesas_Tipo ON dbo.FinDespesas (TipoId);
GO
