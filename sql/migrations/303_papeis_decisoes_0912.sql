-- ============================================================
-- Migração 303 — os papéis de acesso às decisões do Presidente de 09/12/2026 (issue #142; docs/gestao/MUDANCAS.md, 09/12).
--
-- 1. A disciplina só na Geral: a permissão "disciplina" sai de todo papel abaixo da Geral (Nivel diferente de GLOBAL). Hoje são os membros dos órgãos
--    JAI (congregação), JEA (área), TER (região) e CDE (distrito), da migração 041, e o que mais tiver sido criado à mão abaixo da Geral. Ela VOLTA a esses
--    órgãos no futuro, pelo Regimento, quando estiverem estabelecidos (outra issue): por isso cada permissão tirada fica guardada em
--    dbo.PapeisPermissoesRetiradas (o id e o nome do papel, a permissão, as permissões de antes, o motivo e a data). Para devolver: acrescentar a permissão
--    de volta aos papéis dessa tabela (uma migração nova, ou a Geral na tela Catálogos › Papéis). Nada se apaga: nem papel, nem liderança, nem a funcionalidade.
--    A tabela não prende o papel (sem chave estrangeira): a Geral continua excluindo em Catálogos o papel sem uso, e o nome dele fica guardado aqui.
-- 2. O Presidente e o Secretário Geral só VEEM o Financeiro: "financeiro" e "tesouraria_departamental" (Financeiro › Saídas, que a 096 lhes deu: também
--    lança e paga) saem dos dois papéis (guardados do mesmo jeito) e entra "financeiro_ver", a funcionalidade nova que vale como essas duas só num pedido
--    de leitura (api/shared/auth.js, comAPermissaoDeVer). Quem lança, fecha e paga é a Tesouraria Geral (o papel "Tesoureiro", que continua com
--    "financeiro"). A 096, que devolvia a "tesouraria_departamental" aos dois a cada deploy, para quando "financeiro_ver" existe.
-- 3. Na congregação, a secretaria e o dirigente cadastram pessoas: o "Dirigente de Congregação" já tem "pessoas" (migração 002); nasce o papel
--    "Secretaria da Congregação" (CONGREGACAO, só "pessoas"), que a Geral dá em Liderança. Se já existir um papel com esse nome, fica como está.
--
-- Tudo num lote só e UMA vez (quando a funcionalidade "financeiro_ver" ainda não existe, como a 167 com "distritos"), numa transação: nos deploys
-- seguintes nada se repete, e o que a Geral mudar depois na tela fica (README 2.4). Plano de volta (só com a licença do responsável): devolver as
-- permissões de dbo.PapeisPermissoesRetiradas aos papéis e tirar "financeiro_ver" do Presidente e do Secretário Geral (a guarda da 096 continua valendo:
-- a Geral devolve a "tesouraria_departamental" na tela, se for o caso).
-- Para tirar uma permissão da lista (texto separado por vírgula): cerca-se a lista de vírgulas, troca-se ",permissao," por "," (duas vezes, para a
-- repetida vizinha) e tiram-se as vírgulas das pontas.
-- ============================================================

IF NOT EXISTS (SELECT 1 FROM sys.objects WHERE object_id = OBJECT_ID(N'dbo.PapeisPermissoesRetiradas') AND type = N'U')
BEGIN
    CREATE TABLE dbo.PapeisPermissoesRetiradas (
        RetiradaId      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_PapeisPermissoesRetiradas PRIMARY KEY,
        PapelId         INT NOT NULL,
        PapelNome       NVARCHAR(100) NOT NULL,
        Permissao       NVARCHAR(50) NOT NULL,
        PermissoesAntes NVARCHAR(2000) NULL,
        Motivo          NVARCHAR(300) NOT NULL,
        RetiradaEm      DATETIME2(0) NOT NULL CONSTRAINT DF_PapeisPermissoesRetiradas_RetiradaEm DEFAULT SYSUTCDATETIME()
    );
    CREATE INDEX IX_PapeisPermissoesRetiradas_Papel ON dbo.PapeisPermissoesRetiradas (PapelId);
END
GO

SET XACT_ABORT ON;
IF NOT EXISTS (SELECT 1 FROM dbo.Funcionalidades WHERE Chave = N'financeiro_ver')
BEGIN
    BEGIN TRAN;

    -- 1. a disciplina sai de todo papel abaixo da Geral (guardada antes)
    INSERT INTO dbo.PapeisPermissoesRetiradas (PapelId, PapelNome, Permissao, PermissoesAntes, Motivo)
    SELECT PapelId, Nome, N'disciplina', Permissoes, N'#142 (09/12/2026): o processo disciplinar só na Geral; volta aos órgãos pelo Regimento, quando estiverem estabelecidos'
    FROM dbo.Papeis WHERE ISNULL(Nivel, '') <> 'GLOBAL' AND (',' + REPLACE(ISNULL(Permissoes, ''), ' ', '') + ',') LIKE '%,disciplina,%';
    UPDATE p SET Permissoes = CASE WHEN LEN(x.Resto) <= 1 THEN N'' ELSE SUBSTRING(x.Resto, 2, LEN(x.Resto) - 2) END
    FROM dbo.Papeis p
    CROSS APPLY (SELECT REPLACE(REPLACE(',' + REPLACE(ISNULL(p.Permissoes, ''), ' ', '') + ',', ',disciplina,', ','), ',disciplina,', ',') AS Resto) x
    WHERE ISNULL(p.Nivel, '') <> 'GLOBAL' AND (',' + REPLACE(ISNULL(p.Permissoes, ''), ' ', '') + ',') LIKE '%,disciplina,%';

    -- 2. o Presidente e o Secretário Geral: "financeiro" e "tesouraria_departamental" saem (guardadas antes) e entra "financeiro_ver"
    INSERT INTO dbo.PapeisPermissoesRetiradas (PapelId, PapelNome, Permissao, PermissoesAntes, Motivo)
    SELECT PapelId, Nome, N'financeiro', Permissoes, N'#142 (09/12/2026): o Presidente e o Secretário Geral só veem o Financeiro (financeiro_ver); quem lança, fecha e paga é a Tesouraria Geral'
    FROM dbo.Papeis WHERE Nome IN (N'Presidente', N'Secretário Geral') AND (',' + REPLACE(ISNULL(Permissoes, ''), ' ', '') + ',') LIKE '%,financeiro,%';
    INSERT INTO dbo.PapeisPermissoesRetiradas (PapelId, PapelNome, Permissao, PermissoesAntes, Motivo)
    SELECT PapelId, Nome, N'tesouraria_departamental', Permissoes, N'#142 (09/12/2026): o Presidente e o Secretário Geral só veem o Financeiro (financeiro_ver); as Saídas dos departamentos também lançam e pagam'
    FROM dbo.Papeis WHERE Nome IN (N'Presidente', N'Secretário Geral') AND (',' + REPLACE(ISNULL(Permissoes, ''), ' ', '') + ',') LIKE '%,tesouraria[_]departamental,%';
    UPDATE p SET Permissoes = SUBSTRING(y.ComVer, 2, LEN(y.ComVer) - 2)
    FROM dbo.Papeis p
    CROSS APPLY (SELECT REPLACE(REPLACE(REPLACE(REPLACE(',' + REPLACE(ISNULL(p.Permissoes, ''), ' ', '') + ',', ',financeiro,', ','), ',financeiro,', ','),
        ',tesouraria_departamental,', ','), ',tesouraria_departamental,', ',') AS Resto) x
    CROSS APPLY (SELECT x.Resto + CASE WHEN x.Resto LIKE '%,financeiro[_]ver,%' THEN '' ELSE 'financeiro_ver,' END AS ComVer) y
    WHERE p.Nome IN (N'Presidente', N'Secretário Geral') AND ((',' + REPLACE(ISNULL(p.Permissoes, ''), ' ', '') + ',') LIKE '%,financeiro,%'
        OR (',' + REPLACE(ISNULL(p.Permissoes, ''), ' ', '') + ',') LIKE '%,tesouraria[_]departamental,%');

    -- 3. a Secretaria da Congregação (o dirigente já tem "pessoas")
    IF NOT EXISTS (SELECT 1 FROM dbo.Papeis WHERE Nome = N'Secretaria da Congregação')
        INSERT INTO dbo.Papeis (Nome, Nivel, Permissoes) VALUES (N'Secretaria da Congregação', 'CONGREGACAO', 'pessoas');

    -- por último: a funcionalidade nova, que é também a marca de "já aplicada"
    INSERT INTO dbo.Funcionalidades (Chave, Nome) VALUES (N'financeiro_ver', N'Financeiro — ver, sem lançar, fechar nem pagar');

    COMMIT;
END
GO
