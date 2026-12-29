-- ============================================================
-- Migração 400 — a Estrutura (FASE 10, módulo 3): a ficha da congregação, o ponto de culto, os cargos e os mandatos.
--
-- As regras dele (docs/plano/fase-10-experiencia-design-performance.md, "Módulo 3 (Estrutura e Territórios)", rodadas 32 a 35):
--  - cada congregação tem um NÚMERO de abertura (o "número de filial": a Sede é a 1, a Águas Vivas a 3), usado nos relatórios onde o nome não cabe;
--    a ordem é pelo número. Quando congregações fecham, a numeração desce (a Geral renumera; o histórico guarda o número de cada época, numa
--    migração própria quando a tela de renumerar chegar). Sem número único no banco: a renumeração troca dois números de uma vez;
--  - a ficha: aberta em (data), o telefone da secretaria e a data em que a congregação conferiu os dados (a cada 6 meses, num toque);
--  - o PONTO DE CULTO é a antiga "Extensão da Tenda" (dbo.ExtensoesTenda): guarda o bairro, o dia e a hora, o responsável e o endereço da casa
--    (o endereço só a liderança vê). Aqui nascem o dia, a hora e o responsável;
--  - a diretoria cobrada como vaga é uma LISTA FIXA da Geral: na congregação, dirigente, vice, 1º e 2º secretário, 1º e 2º tesoureiro; na área,
--    pastor, secretário e tesoureiro; na Geral, os cargos dela. O 1º e o 2º são o MESMO cargo (as mesmas prerrogativas), com a posição;
--  - todo cargo vence em 31/12 (ou na data marcada nele); vencido, fica vago sozinho; trocado no meio do ano, quem saiu perde o cargo quando o
--    novo é cadastrado. O cargo só acaba por causa (a disciplina, a licença por candidatura, a carta de mudança) ou pela troca/fim do mandato.
--
-- O que nasce aqui:
--  - dbo.Congregacoes: Numero, AbertaEm, Telefone, DadosConferidosEm, DadosConferidosPor;
--  - dbo.ExtensoesTenda: DiaSemana (0 = domingo ... 6 = sábado), Hora, ResponsavelMembroId;
--  - dbo.EstruturaCargos: a lista fixa (nome, nível, quantas posições, ordem, se é cobrado como vago), semeada com a lista dele;
--  - dbo.EstruturaMandatos: quem ocupa cada cargo, em que posição, em que congregação ou área, de quando a quando, e como acabou.
--    Um mandato aberto por cargo, posição, lugar e ano (UX_EstruturaMandatos_Aberto): o do ano seguinte pode ser cadastrado antes.
--
-- Faixa 400 a 499 (a Estrutura): o Membros usa 190 a 199, o Financeiro 200 a 299 e o acesso 300 a 302.
-- Idempotente: seguro para reexecutar sem apagar dados. Nenhum UPDATE regrava o que a tela edita.
-- ============================================================

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Congregacoes') AND name = N'Numero')
    ALTER TABLE dbo.Congregacoes ADD Numero INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Congregacoes') AND name = N'AbertaEm')
    ALTER TABLE dbo.Congregacoes ADD AbertaEm DATE NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Congregacoes') AND name = N'Telefone')
    ALTER TABLE dbo.Congregacoes ADD Telefone NVARCHAR(30) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Congregacoes') AND name = N'DadosConferidosEm')
    ALTER TABLE dbo.Congregacoes ADD DadosConferidosEm DATETIME2(0) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.Congregacoes') AND name = N'DadosConferidosPor')
    ALTER TABLE dbo.Congregacoes ADD DadosConferidosPor INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Congregacoes_Numero')
    ALTER TABLE dbo.Congregacoes ADD CONSTRAINT CK_Congregacoes_Numero CHECK (Numero IS NULL OR Numero BETWEEN 1 AND 9999);
GO

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.ExtensoesTenda') AND name = N'DiaSemana')
    ALTER TABLE dbo.ExtensoesTenda ADD DiaSemana TINYINT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.ExtensoesTenda') AND name = N'Hora')
    ALTER TABLE dbo.ExtensoesTenda ADD Hora TIME(0) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.ExtensoesTenda') AND name = N'ResponsavelMembroId')
    ALTER TABLE dbo.ExtensoesTenda ADD ResponsavelMembroId INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_ExtensoesTenda_Responsavel')
    ALTER TABLE dbo.ExtensoesTenda ADD CONSTRAINT FK_ExtensoesTenda_Responsavel FOREIGN KEY (ResponsavelMembroId) REFERENCES dbo.MembroReferencia(MembroId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_ExtensoesTenda_DiaSemana')
    ALTER TABLE dbo.ExtensoesTenda ADD CONSTRAINT CK_ExtensoesTenda_DiaSemana CHECK (DiaSemana IS NULL OR DiaSemana BETWEEN 0 AND 6);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ExtensoesTenda_Responsavel' AND object_id = OBJECT_ID(N'dbo.ExtensoesTenda'))
    CREATE INDEX IX_ExtensoesTenda_Responsavel ON dbo.ExtensoesTenda (ResponsavelMembroId) WHERE ResponsavelMembroId IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ExtensoesTenda_Mae' AND object_id = OBJECT_ID(N'dbo.ExtensoesTenda'))
    CREATE INDEX IX_ExtensoesTenda_Mae ON dbo.ExtensoesTenda (CongregacaoMaeId);
GO

-- A lista fixa dos cargos (cuidada pela Geral). Nivel: CONGREGACAO, AREA ou GERAL. Posicoes: 1, ou 2 para o "1º e 2º" (as mesmas prerrogativas).
-- Cobrado = entra no "cargo vago" do painel. Nome é único por nível.
IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'dbo.EstruturaCargos') AND type = N'U')
BEGIN
    CREATE TABLE dbo.EstruturaCargos (
        CargoId     INT IDENTITY CONSTRAINT PK_EstruturaCargos PRIMARY KEY,
        Nome        NVARCHAR(80) NOT NULL,
        Nivel       NVARCHAR(12) NOT NULL CONSTRAINT CK_EstruturaCargos_Nivel CHECK (Nivel IN (N'CONGREGACAO', N'AREA', N'GERAL')),
        Posicoes    TINYINT NOT NULL CONSTRAINT DF_EstruturaCargos_Posicoes DEFAULT 1 CONSTRAINT CK_EstruturaCargos_Posicoes CHECK (Posicoes BETWEEN 1 AND 2),
        Ordem       SMALLINT NOT NULL,
        Cobrado     BIT NOT NULL CONSTRAINT DF_EstruturaCargos_Cobrado DEFAULT 1,
        Ativo       BIT NOT NULL CONSTRAINT DF_EstruturaCargos_Ativo DEFAULT 1,
        CriadoEm    DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaCargos_CriadoEm DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UX_EstruturaCargos_Nome UNIQUE (Nivel, Nome)
    );
END
GO

-- A semente: a lista dele (24/11/2026, resposta 4 da rodada 32) e os cargos da Geral que o desenho mostra (r36). Só entra o que ainda não existe.
INSERT INTO dbo.EstruturaCargos (Nome, Nivel, Posicoes, Ordem)
SELECT v.Nome, v.Nivel, v.Posicoes, v.Ordem FROM (VALUES
    (N'Dirigente', N'CONGREGACAO', 1, 10),
    (N'Vice-dirigente', N'CONGREGACAO', 1, 20),
    (N'Secretário', N'CONGREGACAO', 2, 30),
    (N'Tesoureiro', N'CONGREGACAO', 2, 40),
    (N'Pastor de área', N'AREA', 1, 10),
    (N'Secretário da área', N'AREA', 1, 20),
    (N'Tesoureiro da área', N'AREA', 1, 30),
    (N'Presidente', N'GERAL', 1, 10),
    (N'Secretário Geral', N'GERAL', 1, 20),
    (N'Tesoureiro Geral', N'GERAL', 1, 30)
) AS v(Nome, Nivel, Posicoes, Ordem)
WHERE NOT EXISTS (SELECT 1 FROM dbo.EstruturaCargos c WHERE c.Nivel = v.Nivel AND c.Nome = v.Nome);
GO

-- Os mandatos. EscopoTipo: CONGREGACAO, AREA ou GLOBAL (a Geral, sem EscopoId). Fim: 31/12 do ano do início ou a data marcada (nunca depois).
-- EncerradoEm/Motivo: o fim antes da hora (TROCA = o novo foi cadastrado; DISCIPLINA, CANDIDATURA, SAIDA_DO_ROL = as causas dele; ERRO = posto por engano).
IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'dbo.EstruturaMandatos') AND type = N'U')
BEGIN
    CREATE TABLE dbo.EstruturaMandatos (
        MandatoId   INT IDENTITY CONSTRAINT PK_EstruturaMandatos PRIMARY KEY,
        CargoId     INT NOT NULL CONSTRAINT FK_EstruturaMandatos_Cargo REFERENCES dbo.EstruturaCargos(CargoId),
        Posicao     TINYINT NOT NULL CONSTRAINT DF_EstruturaMandatos_Posicao DEFAULT 1 CONSTRAINT CK_EstruturaMandatos_Posicao CHECK (Posicao BETWEEN 1 AND 2),
        EscopoTipo  NVARCHAR(12) NOT NULL CONSTRAINT CK_EstruturaMandatos_Escopo CHECK (EscopoTipo IN (N'CONGREGACAO', N'AREA', N'GLOBAL')),
        EscopoId    INT NULL,
        MembroId    INT NOT NULL CONSTRAINT FK_EstruturaMandatos_Membro REFERENCES dbo.MembroReferencia(MembroId),
        Inicio      DATE NOT NULL,
        Fim         DATE NOT NULL,
        Ano         AS CONVERT(SMALLINT, YEAR(Inicio)) PERSISTED,
        PostoPor    INT NULL,
        PostoEm     DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaMandatos_PostoEm DEFAULT SYSUTCDATETIME(),
        EncerradoEm DATE NULL,
        Motivo      NVARCHAR(20) NULL CONSTRAINT CK_EstruturaMandatos_Motivo CHECK (Motivo IN (N'TROCA', N'DISCIPLINA', N'CANDIDATURA', N'SAIDA_DO_ROL', N'ERRO')),
        EncerradoPor INT NULL,
        CONSTRAINT CK_EstruturaMandatos_Periodo CHECK (Fim >= Inicio AND YEAR(Fim) = YEAR(Inicio)),
        CONSTRAINT CK_EstruturaMandatos_Lugar CHECK ((EscopoTipo = N'GLOBAL' AND EscopoId IS NULL) OR (EscopoTipo <> N'GLOBAL' AND EscopoId IS NOT NULL)),
        CONSTRAINT CK_EstruturaMandatos_Fim CHECK ((EncerradoEm IS NULL AND Motivo IS NULL) OR (EncerradoEm IS NOT NULL AND Motivo IS NOT NULL))
    );
END
GO
-- um mandato aberto por cargo, posição, lugar e ano (o do ano seguinte pode ser cadastrado antes; trocar encerra o de agora antes de pôr o novo)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaMandatos_Aberto' AND object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    CREATE UNIQUE INDEX UX_EstruturaMandatos_Aberto ON dbo.EstruturaMandatos (CargoId, Posicao, EscopoTipo, EscopoId, Ano) WHERE EncerradoEm IS NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaMandatos_Lugar' AND object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    CREATE INDEX IX_EstruturaMandatos_Lugar ON dbo.EstruturaMandatos (EscopoTipo, EscopoId, Ano) INCLUDE (CargoId, Posicao, MembroId, Inicio, Fim, EncerradoEm, Motivo);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaMandatos_Membro' AND object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    CREATE INDEX IX_EstruturaMandatos_Membro ON dbo.EstruturaMandatos (MembroId) INCLUDE (CargoId, EscopoTipo, EscopoId, Inicio, Fim, EncerradoEm);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaMandatos_Cargo' AND object_id = OBJECT_ID(N'dbo.EstruturaMandatos'))
    CREATE INDEX IX_EstruturaMandatos_Cargo ON dbo.EstruturaMandatos (CargoId);
GO
