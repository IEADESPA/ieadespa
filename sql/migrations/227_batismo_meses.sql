-- ============================================================
-- Migração 227 — os MESES DO BATISMO (#247, decisão do responsável de 22/12/2026).
--
-- A Secretaria Geral escolhe na tela os meses em que há batismo (api/GestaoMesesBatismo; shared/batismo.js). Até ela mudar valem maio e outubro, os que
-- estavam fixos no código. Uma linha só, como os outros parâmetros; Meses: os números separados por vírgula, em ordem ("5,10"). Quem mudou e quando
-- ficam na Auditoria (AuditLog).
--
-- Idempotente: a segunda vez não regrava a escolha da Geral. Só cria; não mexe em dado que existe nem nas turmas marcadas.
-- Volta: reverter o código; a tabela fica sem uso. Para tirá-la: DROP TABLE dbo.BatismoParametros.
-- ============================================================

IF OBJECT_ID(N'dbo.BatismoParametros', N'U') IS NULL
    CREATE TABLE dbo.BatismoParametros (
        ParametroId  INT NOT NULL CONSTRAINT PK_BatismoParametros PRIMARY KEY CONSTRAINT CK_BatismoParametros_Unico CHECK (ParametroId = 1),
        Meses        VARCHAR(30) NOT NULL CONSTRAINT CK_BatismoParametros_Meses CHECK (LEN(Meses) > 0 AND Meses NOT LIKE '%[^0-9,]%')
    );
GO
IF NOT EXISTS (SELECT 1 FROM dbo.BatismoParametros WHERE ParametroId = 1)
    INSERT INTO dbo.BatismoParametros (ParametroId, Meses) VALUES (1, '5,10');
GO
