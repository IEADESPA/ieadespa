-- ============================================================
-- Migração 232 — os vínculos de família até o 2º grau, com o grau de cada um (#245; rodada 41, aprovada pelo responsável em 22/12/2026).
--
-- 1. TiposVinculoFamiliar ganha o Grau (1 ou 2; vazio no casal, que não tem grau, e no vínculo criado à mão).
-- 2. Os 4 vínculos de antes ganham o grau e o nome aprovado ("Pai/Mãe de" passa a "Pai ou mãe de"). O nome só muda se ainda for o da migração 011: o que a
--    Geral mudou em Catálogos fica. Isso roda UMA vez, no deploy em que a coluna nasce, na mesma transação (o UPDATE vai por EXEC porque a coluna ainda não
--    existe quando o lote é compilado).
-- 3. Entram os 4 novos: padrasto, avô, cunhado e avô do cônjuge. O que passa do 2º grau fica de fora.
-- 4. O grau que faltar nos vínculos da lista é preenchido em toda execução: assim a volta seguida de uma nova ida (o avô que já tinha ligação fica no banco, sem
--    a coluna) ou um vínculo criado à mão com o mesmo código não fica sem grau.
--
-- As ligações já gravadas entre as pessoas não mudam: esta migração só mexe na lista dos tipos.
--
-- VOLTA-232 (rodar uma vez, DEPOIS da volta do código; o código de antes não lê a coluna, então ela pode também simplesmente ficar). O vínculo novo que já
-- tiver ligação não se apaga (no código de antes ele conta um passo no parentesco, como os outros); sem ligação:
--   DELETE t FROM dbo.TiposVinculoFamiliar t WHERE t.Codigo IN (N'PADRASTO_ENTEADO', N'AVO_NETO', N'CUNHADO', N'AVO_CONJUGE')
--     AND NOT EXISTS (SELECT 1 FROM dbo.VinculosFamiliares v WHERE v.TipoVinculoId = t.TipoVinculoId);
--   ALTER TABLE dbo.TiposVinculoFamiliar DROP CONSTRAINT CK_TiposVinculoFamiliar_Grau;
--   ALTER TABLE dbo.TiposVinculoFamiliar DROP COLUMN Grau;
--
-- Idempotente: seguro para reexecutar sem apagar dados.
-- ============================================================

IF COL_LENGTH(N'dbo.TiposVinculoFamiliar', N'Grau') IS NULL
BEGIN
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    ALTER TABLE dbo.TiposVinculoFamiliar ADD Grau TINYINT NULL
        CONSTRAINT CK_TiposVinculoFamiliar_Grau CHECK (Grau IS NULL OR Grau IN (1, 2));
    EXEC (N'
        UPDATE t SET RotuloDireto = v.Direto, RotuloInverso = v.Inverso
        FROM dbo.TiposVinculoFamiliar t
        JOIN (VALUES
            (N''PAI_FILHO'',        N''Pai/Mãe de'',     N''Filho(a) de'',   N''Pai ou mãe de'',    N''Filho(a) de''),
            (N''SOGRO_GENRO_NORA'', N''Sogro/Sogra de'', N''Genro/Nora de'', N''Sogro(a) de'',      N''Genro ou nora de''),
            (N''IRMAO'',            N''Irmão/Irmã de'',  NULL,               N''Irmão ou irmã de'', NULL)
        ) AS v(Codigo, DiretoAntes, InversoAntes, Direto, Inverso) ON v.Codigo = t.Codigo
        WHERE t.RotuloDireto = v.DiretoAntes AND ISNULL(t.RotuloInverso, N'''') = ISNULL(v.InversoAntes, N'''');');
    COMMIT TRANSACTION;
END
GO

INSERT INTO dbo.TiposVinculoFamiliar (Codigo, RotuloDireto, RotuloInverso, Simetrico, Grau)
SELECT v.Codigo, v.RotuloDireto, v.RotuloInverso, v.Simetrico, v.Grau FROM (VALUES
    (N'PADRASTO_ENTEADO', N'Padrasto ou madrasta de',  N'Enteado(a) de',         0, 1),
    (N'AVO_NETO',         N'Avô ou avó de',            N'Neto(a) de',            0, 2),
    (N'CUNHADO',          N'Cunhado(a) de',            NULL,                     1, 2),
    (N'AVO_CONJUGE',      N'Avô ou avó do cônjuge de', N'Cônjuge do neto(a) de', 0, 2)
) AS v(Codigo, RotuloDireto, RotuloInverso, Simetrico, Grau)
WHERE NOT EXISTS (SELECT 1 FROM dbo.TiposVinculoFamiliar t WHERE t.Codigo = v.Codigo);
GO

UPDATE t SET Grau = v.Grau
FROM dbo.TiposVinculoFamiliar t
JOIN (VALUES (N'PAI_FILHO', 1), (N'SOGRO_GENRO_NORA', 1), (N'PADRASTO_ENTEADO', 1), (N'IRMAO', 2), (N'AVO_NETO', 2), (N'CUNHADO', 2), (N'AVO_CONJUGE', 2)) AS v(Codigo, Grau)
  ON v.Codigo = t.Codigo
WHERE t.Grau IS NULL;
GO
