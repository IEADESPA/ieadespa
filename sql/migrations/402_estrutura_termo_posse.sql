-- ============================================================
-- Migração 402 — a Estrutura (FASE 10, módulo 3), fatia F4: o termo de posse.
--
-- O desenho aprovado: r33-posse, r34-posse e r35-assinar, com a resposta dele de 03/12/2026 (o aceite e a assinatura se confirmam só com a senha da
-- pessoa; nada de código por e-mail).
--  - Todo cargo da diretoria (da congregação e da área) tem um termo por mandato, em três partes com um aceite só: (1) o serviço do cargo — o modelo
--    da parte 1, um por cargo; o do dirigente é o Art. 117 do Regimento, que não se muda; (2) a LGPD; (3) o acesso ao sistema.
--  - Assinam quatro: quem toma posse (o aceite, no celular ou no balcão), quem deu a posse (automática, ao pôr no cargo: EstruturaMandatos.PostoPor e
--    PostoEm), o Presidente e o Secretário Geral (em lote). O texto aceito fica guardado com o resumo (SHA-256): mudar o modelo depois vale só para os
--    termos novos.
--
-- O que nasce aqui:
--  - dbo.EstruturaTermoModelos: os modelos da parte 1 (a Secretaria Geral ajusta o texto; o do dirigente é o do Regimento);
--  - dbo.EstruturaCargos.TermoModelo: o modelo de cada cargo (os cargos da Geral não têm termo nesta fatia: pergunta aberta no diário);
--  - dbo.EstruturaTermos: um termo por mandato, com o protocolo (TP-2027-00112), o código de conferência (o QR), o aceite e as duas assinaturas da Geral.
--  - O termo de cada mandato que já existe (os da homologação e dos testes): nasce pendente, com o código sorteado aqui.
--
-- Faixa 400 a 499 (a Estrutura). Idempotente: seguro para reexecutar sem apagar dados. Nenhum UPDATE regrava o que a tela edita (o modelo do cargo
-- só é posto onde ainda está vazio).
-- ============================================================

IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'dbo.EstruturaTermoModelos') AND type = N'U')
BEGIN
    CREATE TABLE dbo.EstruturaTermoModelos (
        Chave         NVARCHAR(20) NOT NULL CONSTRAINT PK_EstruturaTermoModelos PRIMARY KEY,
        Nome          NVARCHAR(80) NOT NULL,
        QuemUsa       NVARCHAR(80) NOT NULL,
        Texto         NVARCHAR(1500) NOT NULL,
        Regimento     BIT NOT NULL CONSTRAINT DF_EstruturaTermoModelos_Regimento DEFAULT 0,
        Ordem         SMALLINT NOT NULL,
        AtualizadoEm  DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaTermoModelos_AtualizadoEm DEFAULT SYSUTCDATETIME(),
        AtualizadoPor INT NULL
    );
END
GO

-- Os textos da r34 (redigidos pelo desenhista, conferidos por ele na aprovação da rodada). O do dirigente é só a descrição: o texto é o do Regimento.
INSERT INTO dbo.EstruturaTermoModelos (Chave, Nome, QuemUsa, Texto, Regimento, Ordem)
SELECT v.Chave, v.Nome, v.QuemUsa, v.Texto, v.Regimento, v.Ordem FROM (VALUES
    (N'DIRIGENTE', N'Dirigente', N'o titular', N'Texto oficial do Regimento Interno, Art. 117 (Termo de Posse e Adesão ao Regimento Interno), transcrito sem mudar uma palavra.', 1, 10),
    (N'VICE', N'Vice-dirigente', N'da congregação', N'auxiliar o Dirigente na direção da Congregação e substituí-lo nas ausências, com os mesmos deveres e limites que o Regimento Interno dá ao Dirigente, sem decidir sozinho o que cabe a ele.', 0, 20),
    (N'SECRETARIO', N'Secretário', N'1º e 2º, da congregação', N'manter em dia, no sistema da IEADESPA, o rol de membros e congregados, as atas, os pedidos de carta e os documentos da Congregação, e enviar à Secretaria Geral os dados que ela pedir, nos prazos do Regimento Interno. O 2º Secretário auxilia o 1º e o substitui nas ausências.', 0, 30),
    (N'TESOUREIRO', N'Tesoureiro', N'1º e 2º, da congregação', N'lançar no sistema da IEADESPA os dízimos, as ofertas e as saídas da Congregação, guardar os comprovantes e prestar contas nos prazos do Regimento Interno, sem usar conta pessoal (CPF) para o dinheiro da Igreja. O 2º Tesoureiro auxilia o 1º e o substitui nas ausências.', 0, 40),
    (N'PASTOR_AREA', N'Pastor de área', N'um por área', N'supervisionar as congregações da Área, pôr e acompanhar os dirigentes e zelar pelo cumprimento do Estatuto Social e do Regimento Interno em cada uma delas.', 0, 50),
    (N'DIRETORIA_AREA', N'Secretário e tesoureiro da área', N'da área', N'manter em dia os registros (o secretário) ou as contas (o tesoureiro) da Área no sistema da IEADESPA e prestar contas à Secretaria Geral e à Tesouraria Geral nos prazos do Regimento Interno.', 0, 60),
    (N'OUTRAS', N'Outras funções com acesso', N'EBD e departamentos', N'exercer a função indicada na Congregação, usando o sistema da IEADESPA só para o trabalho dessa função e prestando contas a quem o pôs nela.', 0, 70)
) AS v(Chave, Nome, QuemUsa, Texto, Regimento, Ordem)
WHERE NOT EXISTS (SELECT 1 FROM dbo.EstruturaTermoModelos x WHERE x.Chave = v.Chave);
GO

IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.EstruturaCargos') AND name = N'TermoModelo')
    ALTER TABLE dbo.EstruturaCargos ADD TermoModelo NVARCHAR(20) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_EstruturaCargos_TermoModelo')
    ALTER TABLE dbo.EstruturaCargos ADD CONSTRAINT FK_EstruturaCargos_TermoModelo FOREIGN KEY (TermoModelo) REFERENCES dbo.EstruturaTermoModelos(Chave);
GO
UPDATE c SET TermoModelo = v.Chave
FROM dbo.EstruturaCargos c
JOIN (VALUES (N'CONGREGACAO', N'Dirigente', N'DIRIGENTE'), (N'CONGREGACAO', N'Vice-dirigente', N'VICE'), (N'CONGREGACAO', N'Secretário', N'SECRETARIO'),
             (N'CONGREGACAO', N'Tesoureiro', N'TESOUREIRO'), (N'AREA', N'Pastor de área', N'PASTOR_AREA'), (N'AREA', N'Secretário da área', N'DIRETORIA_AREA'),
             (N'AREA', N'Tesoureiro da área', N'DIRETORIA_AREA')) AS v(Nivel, Nome, Chave) ON v.Nivel = c.Nivel AND v.Nome = c.Nome
WHERE c.TermoModelo IS NULL;
GO

-- O termo de cada mandato. AceitoComo: PESSOA (no celular ou no computador dela) ou BALCAO (na secretaria, com a senha dela, atendida por alguém).
-- Texto e Resumo: o texto das três partes como foi aceito, e o SHA-256 dele. O Presidente e o Secretário Geral assinam depois do aceite, na ordem que quiserem.
IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'dbo.EstruturaTermos') AND type = N'U')
BEGIN
    CREATE TABLE dbo.EstruturaTermos (
        TermoId            INT IDENTITY CONSTRAINT PK_EstruturaTermos PRIMARY KEY,
        MandatoId          INT NOT NULL CONSTRAINT FK_EstruturaTermos_Mandato REFERENCES dbo.EstruturaMandatos(MandatoId),
        Ano                SMALLINT NOT NULL,
        Protocolo          AS (N'TP-' + CONVERT(NVARCHAR(4), Ano) + N'-' + RIGHT(N'0000' + CONVERT(NVARCHAR(10), TermoId), 5)) PERSISTED,
        Codigo             CHAR(11) NOT NULL,
        CriadoEm           DATETIME2(0) NOT NULL CONSTRAINT DF_EstruturaTermos_CriadoEm DEFAULT SYSUTCDATETIME(),
        AceitoEm           DATETIME2(0) NULL,
        AceitoComo         NVARCHAR(10) NULL CONSTRAINT CK_EstruturaTermos_Como CHECK (AceitoComo IN (N'PESSOA', N'BALCAO')),
        AceitoAparelho     NVARCHAR(40) NULL,
        AtendidoPor        INT NULL,
        AtendidoOnde       NVARCHAR(120) NULL,
        Texto              NVARCHAR(MAX) NULL,
        Resumo             CHAR(64) NULL,
        PresidenteId       INT NULL,
        PresidenteEm       DATETIME2(0) NULL,
        PresidenteAparelho NVARCHAR(40) NULL,
        SecretarioId       INT NULL,
        SecretarioEm       DATETIME2(0) NULL,
        SecretarioAparelho NVARCHAR(40) NULL,
        CONSTRAINT CK_EstruturaTermos_Aceite CHECK ((AceitoEm IS NULL AND AceitoComo IS NULL AND Texto IS NULL AND Resumo IS NULL)
                                                 OR (AceitoEm IS NOT NULL AND AceitoComo IS NOT NULL AND Texto IS NOT NULL AND Resumo IS NOT NULL)),
        CONSTRAINT CK_EstruturaTermos_Balcao CHECK (AceitoComo IS NULL OR AceitoComo = N'PESSOA' OR AtendidoPor IS NOT NULL),
        CONSTRAINT CK_EstruturaTermos_Geral CHECK ((PresidenteEm IS NULL OR (PresidenteId IS NOT NULL AND AceitoEm IS NOT NULL))
                                                AND (SecretarioEm IS NULL OR (SecretarioId IS NOT NULL AND AceitoEm IS NOT NULL)))
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaTermos_Mandato' AND object_id = OBJECT_ID(N'dbo.EstruturaTermos'))
    CREATE UNIQUE INDEX UX_EstruturaTermos_Mandato ON dbo.EstruturaTermos (MandatoId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_EstruturaTermos_Codigo' AND object_id = OBJECT_ID(N'dbo.EstruturaTermos'))
    CREATE UNIQUE INDEX UX_EstruturaTermos_Codigo ON dbo.EstruturaTermos (Codigo);
GO
-- as listas do ano (a do nível, a do Presidente e a do Secretário Geral) e os números do painel
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_EstruturaTermos_Ano' AND object_id = OBJECT_ID(N'dbo.EstruturaTermos'))
    CREATE INDEX IX_EstruturaTermos_Ano ON dbo.EstruturaTermos (Ano) INCLUDE (MandatoId, AceitoEm, PresidenteEm, SecretarioEm);
GO

-- O termo dos mandatos que já existem (pendente). O código: 9 letras e números sem 0, O, 1 e I, sorteados por linha (CRYPT_GEN_RANDOM com uma
-- semente da linha: o mandato e um NEWID, 20 bytes, que a função pede com pelo menos o tamanho pedido; com menos, ela devolve NULL).
-- O deploy roda esta migração de novo a cada vez: o mandato que já passou da guarda de 5 anos (acabou antes de 1º de janeiro de 5 anos atrás, no dia de
-- Belém; a mesma conta de shared/estruturaTermosGuardados.limiteDaGuarda) não ganha termo, senão o termo que a rotina das 7h apagou voltaria (a
-- reconferência de 16/12/2026, M-1).
INSERT INTO dbo.EstruturaTermos (MandatoId, Ano, Codigo)
SELECT m.MandatoId, m.Ano,
       SUBSTRING(a.Alf, CAST(SUBSTRING(r.b, 1, 1) AS INT) % 32 + 1, 1) + SUBSTRING(a.Alf, CAST(SUBSTRING(r.b, 2, 1) AS INT) % 32 + 1, 1)
     + SUBSTRING(a.Alf, CAST(SUBSTRING(r.b, 3, 1) AS INT) % 32 + 1, 1) + '-'
     + SUBSTRING(a.Alf, CAST(SUBSTRING(r.b, 4, 1) AS INT) % 32 + 1, 1) + SUBSTRING(a.Alf, CAST(SUBSTRING(r.b, 5, 1) AS INT) % 32 + 1, 1)
     + SUBSTRING(a.Alf, CAST(SUBSTRING(r.b, 6, 1) AS INT) % 32 + 1, 1) + '-'
     + SUBSTRING(a.Alf, CAST(SUBSTRING(r.b, 7, 1) AS INT) % 32 + 1, 1) + SUBSTRING(a.Alf, CAST(SUBSTRING(r.b, 8, 1) AS INT) % 32 + 1, 1)
     + SUBSTRING(a.Alf, CAST(SUBSTRING(r.b, 9, 1) AS INT) % 32 + 1, 1)
FROM dbo.EstruturaMandatos m
JOIN dbo.EstruturaCargos c ON c.CargoId = m.CargoId AND c.TermoModelo IS NOT NULL
CROSS APPLY (SELECT CAST('23456789ABCDEFGHJKLMNPQRSTUVWXYZ' AS CHAR(32)) AS Alf) a
CROSS APPLY (SELECT CRYPT_GEN_RANDOM(9, CAST(CAST(m.MandatoId AS BINARY(4)) + CAST(NEWID() AS BINARY(16)) AS VARBINARY(20))) AS b) r
CROSS APPLY (SELECT DATEFROMPARTS(YEAR(DATEADD(HOUR, -3, SYSUTCDATETIME())) - 5, 1, 1) AS Limite) g
WHERE NOT EXISTS (SELECT 1 FROM dbo.EstruturaTermos t WHERE t.MandatoId = m.MandatoId)
  AND m.Fim >= g.Limite AND (m.EncerradoEm IS NULL OR m.EncerradoEm >= g.Limite);
GO
