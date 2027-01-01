-- ============================================================
-- Migração 233 — OS DEPARTAMENTOS PELA IDADE (#244; rodada 41, aprovada em 22/12/2026; as idades são a resposta dele do mesmo dia).
--
-- O que muda aqui, em dbo.Departamentos:
--  1. IdadeDe, IdadeAte (vazia = "em diante") e Sexo (vazio = homens e mulheres): de quem é o departamento. Crianças até 11; Mocidade de 12 a 30; Senhoras e
--     Homens de 31 em diante. Quem casa antes sobe da Mocidade: é a regra de api/shared/departamentoDaIdade.js, a única que faz esta conta.
--  2. Servico: o que faz a secretaria ("os missionários e os campos").
--  3. PorQue, CriadoPor e CriadoEm: só dos que a Secretaria Geral criar pela tela (os 8 ficam com elas vazias, e por isso não se excluem).
--  4. "Ministério de Família" passa a "Secretaria da Família", o nome aprovado na rodada 41, também no centro de custo dele. Só se ainda estiver com o nome antigo.
-- Os valores de partida entram UMA vez, junto com as colunas: o que a tela mudar depois não volta numa reexecução.
--
-- Ninguém muda de departamento aqui: quem passa as pessoas é a rotina das 7h (api/EstruturaRotina), cada mudança na trilha.
-- Número 233: a 232 é dos vínculos de família (#245). Não depende da 530. Idempotente: seguro para reexecutar.
--
-- O PLANO DE VOLTA (vai no pull request da produção, com a cópia do banco tirada antes do deploy):
--  A. Só o código (o normal): reverter a mescla. As colunas ficam, e o código de antes não as lê.
--  B. O banco (só se a própria 233 der defeito): a volta A e depois o bloco abaixo, uma vez. Ele se recusa quando a Geral já criou um departamento pela tela.
--     Quem a rotina já passou de departamento continua no novo: o de antes está na trilha ("Passou de departamento pela idade").
/* VOLTA-233
SET XACT_ABORT ON;
BEGIN TRANSACTION;
IF EXISTS (SELECT 1 FROM dbo.Departamentos WHERE CriadoEm IS NOT NULL)
    THROW 50233, N'Já há departamento criado pela tela: a volta da 233 apagaria de quem ele é e o porquê.', 1;
UPDATE f SET Nome = N'Ministério de Família' FROM dbo.FinCentrosCusto f JOIN dbo.Departamentos d ON d.DepartamentoId = f.DepartamentoId
    WHERE d.Sigla = N'FAMILIA' AND d.Nome = N'Secretaria da Família' AND f.Nome = N'Secretaria da Família';
UPDATE dbo.Departamentos SET Nome = N'Ministério de Família' WHERE Sigla = N'FAMILIA' AND Nome = N'Secretaria da Família';
ALTER TABLE dbo.Departamentos DROP CONSTRAINT CK_Departamentos_Idade, CK_Departamentos_Sexo;
ALTER TABLE dbo.Departamentos DROP COLUMN IdadeDe, IdadeAte, Sexo, Servico, PorQue, CriadoPor, CriadoEm;
COMMIT TRANSACTION;
VOLTA-233 */
-- ============================================================
SET XACT_ABORT ON;
IF COL_LENGTH(N'dbo.Departamentos', N'IdadeDe') IS NULL
BEGIN
    BEGIN TRANSACTION;
    ALTER TABLE dbo.Departamentos ADD IdadeDe TINYINT NULL, IdadeAte TINYINT NULL, Sexo NCHAR(1) NULL, Servico NVARCHAR(100) NULL,
        PorQue NVARCHAR(500) NULL, CriadoPor INT NULL, CriadoEm DATETIME2(0) NULL;
    EXEC (N'ALTER TABLE dbo.Departamentos ADD
        CONSTRAINT CK_Departamentos_Idade CHECK ((IdadeDe IS NULL AND IdadeAte IS NULL) OR (IdadeDe IS NOT NULL AND (IdadeAte IS NULL OR IdadeAte >= IdadeDe))),
        CONSTRAINT CK_Departamentos_Sexo CHECK (Sexo IS NULL OR Sexo IN (N''M'', N''F''));
      UPDATE d SET IdadeDe = v.De, IdadeAte = v.Ate, Sexo = v.Sexo, Servico = v.Servico
      FROM dbo.Departamentos d JOIN (VALUES
        (N''UCADESPA'', 0, 11, NULL, NULL), (N''UMADESPA'', 12, 30, NULL, NULL), (N''USADESPA'', 31, NULL, N''F'', NULL), (N''UHADESPA'', 31, NULL, N''M'', NULL),
        (N''SEMIADESPA'', NULL, NULL, NULL, N''os missionários e os campos''), (N''ACAO_DA_FE'', NULL, NULL, NULL, N''cestas, visitas e doações''),
        (N''EBD'', NULL, NULL, NULL, N''as classes e as revistas''), (N''FAMILIA'', NULL, NULL, NULL, N''noivos, casais, pais e filhos'')
      ) AS v(Sigla, De, Ate, Sexo, Servico) ON v.Sigla = d.Sigla;');
    UPDATE f SET Nome = N'Secretaria da Família' FROM dbo.FinCentrosCusto f JOIN dbo.Departamentos d ON d.DepartamentoId = f.DepartamentoId
        WHERE d.Sigla = N'FAMILIA' AND d.Nome = N'Ministério de Família' AND f.Nome = N'Ministério de Família';
    UPDATE dbo.Departamentos SET Nome = N'Secretaria da Família' WHERE Sigla = N'FAMILIA' AND Nome = N'Ministério de Família';
    COMMIT TRANSACTION;
END
GO
