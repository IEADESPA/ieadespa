-- ============================================================
-- Migração 413 — o endereço da congregação com o bairro da lista e o link do mapa, e o ponto de culto que muda ou para (FASE 10, módulo 3; desenho
-- aprovado: r37-endereco, 08/12/2026).
--
-- As regras dele (rodada 37, 08/12/2026):
--  - o bairro da congregação se escolhe na lista fixa de Parauapebas (a mesma da ficha do membro, dbo.Bairros): Congregacoes.BairroId; o nome continua em
--    Congregacoes.Bairro, que o site lê;
--  - NÃO existe alfinete da igreja no mapa: o lugar da congregação é o LINK do Google Maps (Congregacoes.MapsUrl, da 075), e só a Secretaria Geral põe ou
--    muda (a congregação não pode: quem sai leva o acesso, e a Geral perde o controle do perfil da igreja). As coordenadas (Lat/Lng, da 075) saem do link,
--    no servidor, quando a Geral grava: é delas que o site acha a congregação mais perto de quem procura;
--  - mudar o ponto de culto mostra onde ele era antes ("Antes: na casa da irmã Lúcia. Mudou de casa em janeiro."): ExtensoesTenda.EnderecoAntes e
--    EnderecoMudouEm guardam só a casa de ANTES (uma, a última); quando o ponto para, as duas casas saem (dado pessoal que perdeu a finalidade);
--  - o ponto que parou de acontecer se encerra com data ("A partir de"): ExtensoesTenda.EncerraEm (o primeiro dia sem o ponto). Na data, ele sai do site e
--    da agenda (na hora, quando é hoje; senão, a rotina das 7h, api/EstruturaRotina); os membros que iam a ele continuam na congregação.
--
-- Faixa 410 a 429 (a metade de baixo da Estrutura, ramo v10-estrutura-f8). Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

IF COL_LENGTH('dbo.Congregacoes', 'BairroId') IS NULL
    ALTER TABLE dbo.Congregacoes ADD BairroId INT NULL CONSTRAINT FK_Congregacoes_Bairro REFERENCES dbo.Bairros(BairroId);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Congregacoes_Bairro' AND object_id = OBJECT_ID(N'dbo.Congregacoes'))
    CREATE INDEX IX_Congregacoes_Bairro ON dbo.Congregacoes (BairroId) WHERE BairroId IS NOT NULL;
GO
-- o bairro escrito que já bate com um da lista (sem maiúscula e sem acento, como a lista compara) já nasce escolhido; o resto a congregação escolhe na tela
UPDATE c SET BairroId = b.BairroId
FROM dbo.Congregacoes c
CROSS APPLY (SELECT TOP 1 b.BairroId FROM dbo.Bairros b
             WHERE b.Ativo = 1 AND b.Cidade = N'Parauapebas' AND b.UF = N'PA' AND b.Nome COLLATE Latin1_General_CI_AI = LTRIM(RTRIM(c.Bairro)) COLLATE Latin1_General_CI_AI
             ORDER BY b.BairroId) b
WHERE c.BairroId IS NULL AND c.Bairro IS NOT NULL;
GO

IF COL_LENGTH('dbo.ExtensoesTenda', 'EnderecoAntes') IS NULL
    ALTER TABLE dbo.ExtensoesTenda ADD EnderecoAntes NVARCHAR(300) NULL;
GO
IF COL_LENGTH('dbo.ExtensoesTenda', 'EnderecoMudouEm') IS NULL
    ALTER TABLE dbo.ExtensoesTenda ADD EnderecoMudouEm DATE NULL;
GO
IF COL_LENGTH('dbo.ExtensoesTenda', 'EncerraEm') IS NULL
    ALTER TABLE dbo.ExtensoesTenda ADD EncerraEm DATE NULL;
GO
IF COL_LENGTH('dbo.ExtensoesTenda', 'EncerradoPor') IS NULL
    ALTER TABLE dbo.ExtensoesTenda ADD EncerradoPor INT NULL;
GO
-- a rotina das 7h procura os pontos que param no dia
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ExtensoesTenda_Encerra' AND object_id = OBJECT_ID(N'dbo.ExtensoesTenda'))
    CREATE INDEX IX_ExtensoesTenda_Encerra ON dbo.ExtensoesTenda (EncerraEm) WHERE EncerraEm IS NOT NULL AND Ativa = 1;
GO
-- o bairro da lista do ponto (a 412 criou a coluna; o índice da chave estrangeira entra aqui)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_ExtensoesTenda_Bairro' AND object_id = OBJECT_ID(N'dbo.ExtensoesTenda'))
    CREATE INDEX IX_ExtensoesTenda_Bairro ON dbo.ExtensoesTenda (BairroId) WHERE BairroId IS NOT NULL;
GO

-- "Quem mudou o endereço" (só a Geral vê, na ficha): a trilha de UMA congregação, sem varrer o AuditLog inteiro
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_AuditLog_Congregacao' AND object_id = OBJECT_ID(N'dbo.AuditLog'))
    CREATE INDEX IX_AuditLog_Congregacao ON dbo.AuditLog (RegistroId) WHERE Tabela = N'Congregacoes';
GO
