-- ============================================================
-- Migração 190 — e-mail, celular e nome completo NÃO repetem entre as fichas (FASE 10, Membros, #124, 04/12/2026)
--
-- Decisão do Presidente (04/12/2026, na reconferência do login #120): "tudo trava". O e-mail é o caminho para criar a senha de quem recebe cargo e não pode
-- servir a duas fichas; o celular, o CPF e o nome completo também não repetem. O CPF já era único desde a 174 (UX_MembroReferencia_Cpf). A regra mora na
-- API (shared/dadosUnicos.js e shared/dadosUnicosDb.js: recusa e diz com quem repete); aqui o banco segura o que a API deixar passar (duas gravações ao
-- mesmo tempo, uma tela antiga).
--
-- A comparação é normalizada (a mesma régua da API):
--   * EmailChave    — o e-mail em minúsculas e sem espaço nenhum;
--   * TelefoneChave — o celular só com os dígitos (saem espaço, parênteses, traço, ponto, "+" e "/"), sem o código do país (55) e sem o 0 da frente do DDD
--                     (ajuste do portão de 09/12/2026, feito neste arquivo porque a 190 ainda não tinha rodado na homologação nem na produção: só no LocalDB,
--                     cuja base "cenario-190" se prepara de novo com `bash rodar.sh preparar-190`);
--   * NomeChave     — o nome sem os espaços das pontas e com os espaços repetidos juntos, comparado SEM acento e SEM maiúscula (COLLATE ..._CI_AI).
-- São colunas CALCULADAS e guardadas (PERSISTED): seguem sozinhas qualquer gravação do e-mail, do celular ou do nome, por qualquer caminho.
--
-- Por que o índice do e-mail e o do celular não são "filtrados" (WHERE ... IS NOT NULL, como o do CPF): o SQL Server não aceita índice filtrado em coluna
-- calculada. Por isso a ficha SEM e-mail (ou com um valor que não é e-mail, sem "@"; ou um celular com letras) recebe a chave própria "#<matrícula>", que
-- nunca repete e nunca colide com um e-mail (tem "@") nem com um celular (só dígitos). O índice único comum, então, só recusa o valor de verdade repetido:
-- o mesmo efeito do índice filtrado.
--
-- O nome tem índice NÃO único (IX_MembroReferencia_NomeChave), para a API procurar o nome repetido sem ler a tabela inteira (regra 3 do Banco, api/CLAUDE.md):
-- a issue manda a regra do nome na API. Um índice único derrubaria a ficha anonimizada pela LGPD e as fichas antigas de mesmo nome.
--
-- A mesma régua de segurança do deploy da 124 (e das 127 a 131): cada índice único só nasce se NÃO houver repetição hoje. Havendo, não corrige nada à força:
-- só imprime um AVISO com a CONTAGEM (o log do GitHub de repositório público é público: nunca matrícula, nome, e-mail ou celular) e segue. Depois que a
-- Secretaria resolver os repetidos (juntar as fichas, ou corrigir o dado), o próximo deploy cria o índice sozinho. A criação vai em TRY/CATCH: uma repetição
-- que surja entre a conferência e a criação vira aviso, não falha. Nunca apaga nem altera linha alguma.
-- Os casos da Secretaria Geral (CasosCadastroGeral, da 177) ganham os tipos NOME_, EMAIL_ e TELEFONE_FORA_DO_ESCOPO: quem cadastra digita o nome, o e-mail ou
-- o celular de uma ficha que não alcança, e o caso vai à Geral, como o do CPF. A CHECK só é trocada se ainda não conhece os tipos novos.
-- Conferência (na homologação; nunca no log):
--   SELECT EmailChave, COUNT(*) FROM dbo.MembroReferencia GROUP BY EmailChave HAVING COUNT(*) > 1;
--   SELECT TelefoneChave, COUNT(*) FROM dbo.MembroReferencia GROUP BY TelefoneChave HAVING COUNT(*) > 1;
--   SELECT NomeChave, COUNT(*) FROM dbo.MembroReferencia GROUP BY NomeChave HAVING COUNT(*) > 1;
--
-- Idempotente: seguro para reexecutar sem apagar dados.
-- Faixa de migrações: Membros até a 199 (o Financeiro a partir da 200).
-- ============================================================

-- ---------------------------------------------------------------- as colunas calculadas
IF COL_LENGTH('dbo.MembroReferencia', 'EmailChave') IS NULL
    ALTER TABLE dbo.MembroReferencia ADD EmailChave AS CONVERT(NVARCHAR(160),
        CASE WHEN LOWER(REPLACE(Email, N' ', N'')) LIKE N'%_@_%' THEN LOWER(REPLACE(Email, N' ', N''))
             ELSE N'#' + CONVERT(NVARCHAR(11), MembroId) END) PERSISTED;
GO

-- O celular sem o código do país e sem o 0 da frente do DDD (a mesma conta de chaveTelefone, em shared/dadosUnicos.js): o número nacional tem 10 ou 11
-- dígitos, então só o que passa disso perde a frente, na ordem "0055", "55" + "0", "55", "0" (o DDD 55, com 11 dígitos, fica). Abaixo, D é sempre a mesma
-- expressão: o Telefone sem espaço, parênteses, traço, ponto, "+" e "/".
IF COL_LENGTH('dbo.MembroReferencia', 'TelefoneChave') IS NULL
    ALTER TABLE dbo.MembroReferencia ADD TelefoneChave AS CONVERT(NVARCHAR(24),
        CASE WHEN REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N'') LIKE N'%[0-9]%'
              AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N'') NOT LIKE N'%[^0-9]%'
             THEN SUBSTRING(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N''),
                  1 + CASE
                      WHEN LEN(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N'')) >= 14
                       AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N'') LIKE N'0055%' THEN 4
                      WHEN LEN(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N'')) >= 13
                       AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N'') LIKE N'550%' THEN 3
                      WHEN LEN(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N'')) >= 12
                       AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N'') LIKE N'55%' THEN 2
                      WHEN LEN(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N'')) >= 11
                       AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(Telefone, N' ', N''), N'(', N''), N')', N''), N'-', N''), N'.', N''), N'+', N''), N'/', N'') LIKE N'0%' THEN 1
                      ELSE 0 END, 24)
             ELSE N'#' + CONVERT(NVARCHAR(11), MembroId) END) PERSISTED;
GO

-- os espaços repetidos viram um só: cada espaço ganha uma marca depois dele (NCHAR(7), que não existe em nome), as "marca + espaço" saem e a marca que sobra
-- também ("a   b" -> "a ¤ ¤ ¤b" -> "a ¤b" -> "a b")
IF COL_LENGTH('dbo.MembroReferencia', 'NomeChave') IS NULL
    ALTER TABLE dbo.MembroReferencia ADD NomeChave AS CONVERT(NVARCHAR(200),
        REPLACE(REPLACE(REPLACE(LTRIM(RTRIM(Nome)), N' ', N' ' + NCHAR(7)), NCHAR(7) + N' ', N''), NCHAR(7), N'')) COLLATE Latin1_General_100_CI_AI PERSISTED;
GO

-- ---------------------------------------------------------------- o índice do nome (não único: a regra do nome mora na API)
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_MembroReferencia_NomeChave' AND object_id = OBJECT_ID(N'dbo.MembroReferencia'))
    CREATE INDEX IX_MembroReferencia_NomeChave ON dbo.MembroReferencia (NomeChave);
GO

-- ---------------------------------------------------------------- os índices únicos do e-mail e do celular (só sem repetição hoje)
DECLARE @repetidos INT;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_MembroReferencia_EmailChave' AND object_id = OBJECT_ID(N'dbo.MembroReferencia'))
BEGIN
    SELECT @repetidos = COUNT(*) FROM (SELECT 1 AS x FROM dbo.MembroReferencia GROUP BY EmailChave HAVING COUNT(*) > 1) d;
    IF @repetidos > 0
        PRINT N'AVISO migração 190: índice UX_MembroReferencia_EmailChave NÃO criado — há ' + CAST(@repetidos AS NVARCHAR(12))
            + N' e-mail(s) em mais de uma ficha. Resolva (junte as fichas ou corrija o e-mail) e o próximo deploy cria o índice sozinho (conferência no cabeçalho da migração).';
    ELSE
    BEGIN
        BEGIN TRY
            CREATE UNIQUE INDEX UX_MembroReferencia_EmailChave ON dbo.MembroReferencia (EmailChave);
        END TRY
        BEGIN CATCH
            PRINT N'AVISO migração 190: índice UX_MembroReferencia_EmailChave NÃO criado — ' + ERROR_MESSAGE();
        END CATCH
    END
END
GO

DECLARE @repetidos INT;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_MembroReferencia_TelefoneChave' AND object_id = OBJECT_ID(N'dbo.MembroReferencia'))
BEGIN
    SELECT @repetidos = COUNT(*) FROM (SELECT 1 AS x FROM dbo.MembroReferencia GROUP BY TelefoneChave HAVING COUNT(*) > 1) d;
    IF @repetidos > 0
        PRINT N'AVISO migração 190: índice UX_MembroReferencia_TelefoneChave NÃO criado — há ' + CAST(@repetidos AS NVARCHAR(12))
            + N' celular(es) em mais de uma ficha. Resolva (junte as fichas ou corrija o celular) e o próximo deploy cria o índice sozinho (conferência no cabeçalho da migração).';
    ELSE
    BEGIN
        BEGIN TRY
            CREATE UNIQUE INDEX UX_MembroReferencia_TelefoneChave ON dbo.MembroReferencia (TelefoneChave);
        END TRY
        BEGIN CATCH
            PRINT N'AVISO migração 190: índice UX_MembroReferencia_TelefoneChave NÃO criado — ' + ERROR_MESSAGE();
        END CATCH
    END
END
GO

-- o nome repetido não impede nada aqui (o índice dele não é único), mas a Secretaria precisa saber: só a contagem
DECLARE @nomes INT;
SELECT @nomes = COUNT(*) FROM (SELECT 1 AS x FROM dbo.MembroReferencia GROUP BY NomeChave HAVING COUNT(*) > 1) d;
IF @nomes > 0
    PRINT N'AVISO migração 190: há ' + CAST(@nomes AS NVARCHAR(12))
        + N' nome(s) completo(s) em mais de uma ficha. Daqui em diante o nome não repete; os de antes a Secretaria resolve (conferência no cabeçalho da migração).';
GO

-- os tipos novos dos casos da Secretaria Geral (a mesma régua do CPF para o nome, o e-mail e o celular; shared/dadosUnicosDb.js)
IF OBJECT_ID(N'dbo.CasosCadastroGeral', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_CasosCadastro_Tipo' AND parent_object_id = OBJECT_ID(N'dbo.CasosCadastroGeral')
                   AND definition LIKE N'%TELEFONE[_]FORA[_]DO[_]ESCOPO%')
BEGIN
    IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_CasosCadastro_Tipo' AND parent_object_id = OBJECT_ID(N'dbo.CasosCadastroGeral'))
        ALTER TABLE dbo.CasosCadastroGeral DROP CONSTRAINT CK_CasosCadastro_Tipo;
    ALTER TABLE dbo.CasosCadastroGeral ADD CONSTRAINT CK_CasosCadastro_Tipo
        CHECK (Tipo IN (N'CPF_FORA_DO_ESCOPO', N'PRECADASTRO_REPETIDO', N'NOME_FORA_DO_ESCOPO', N'EMAIL_FORA_DO_ESCOPO', N'TELEFONE_FORA_DO_ESCOPO'));
END
GO
