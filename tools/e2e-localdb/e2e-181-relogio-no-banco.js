// e2e-181-relogio-no-banco.js — a hora que o banco carimba com o relógio dos roteiros (relogio.js + shim-mssql.js), a issue #181 (16/12/2026).
// O DEFAULT SYSUTCDATETIME() de uma tabela criada DEPOIS do relogio.fixar (uma migração que o roteiro aplica) anda com o relógio como o das tabelas
// que já existiam: um desvio só, também depois que o relógio muda de dia (outro fixar, o relogio.em). Antes, o shim gravava no DEFAULT o desvio
// daquela hora e, na mudança seguinte, somava o novo por cima (visto em FinContadorEntregas.RegistradoEm, +63 dias, na reconferência da #159).
// As tabelas são do próprio roteiro, com o DEFAULT escrito como nas migrações; roda em qualquer base:
//   E2E_INSTANCIA=fin E2E_BANCO=ieadespa_fin E2E_CS='Server=(localdb)\fin;Database=ieadespa_fin;Integrated Security=true' BASE=cenario-200 bash rodar.sh roteiro e2e-181-relogio-no-banco.js
const RELOGIO = require("./relogio");
const L = require("./lib");
const { q, escalar, ok, fim } = L;

const T1 = "2027-02-17T15:00:00Z", T2 = RELOGIO.DEPOIS_DA_VIRADA, T3 = "2027-01-10T15:00:00Z";
const TABELAS = ["E2E181_Antes", "E2E181_Depois", "E2E181_Alter"];
const apagar = () => q(TABELAS.map((t) => `IF OBJECT_ID(N'dbo.${t}') IS NOT NULL DROP TABLE dbo.${t};`).join(" "));
// uma linha nova em cada tabela e quantos minutos a hora carimbada fica do dia do relógio (o dia é texto: o shim não mexe nele)
async function carimbos(alvo) {
  const r = {};
  for (const t of TABELAS) {
    await q(`INSERT INTO dbo.${t} (X) VALUES (1)`);
    r[t] = Number(await escalar(`SELECT TOP 1 DATEDIFF(MINUTE, '${alvo.slice(0, 19)}', Em) FROM dbo.${t} ORDER BY Id DESC`));
  }
  r.consulta = Number(await escalar(`SELECT DATEDIFF(MINUTE, '${alvo.slice(0, 19)}', SYSUTCDATETIME())`));
  return r;
}
const noDia = (r) => Object.values(r).every((m) => Math.abs(m) <= 10);

(async () => {
  await apagar();
  console.log("== antes do relógio: uma tabela que já existia ==");
  await q(`CREATE TABLE dbo.E2E181_Antes (Id INT IDENTITY PRIMARY KEY, X INT NULL,
    Em DATETIME2 NOT NULL CONSTRAINT DF_E2E181_Antes_Em DEFAULT SYSUTCDATETIME())`);

  console.log(`== o relógio em ${T1}; duas tabelas criadas depois, como uma migração (no CREATE TABLE e no ALTER TABLE ... ADD) ==`);
  RELOGIO.fixar(T1);
  await q(`IF OBJECT_ID(N'dbo.E2E181_Depois') IS NULL
    CREATE TABLE dbo.E2E181_Depois (Id INT IDENTITY PRIMARY KEY, X INT NULL,
      Em DATETIME2 NOT NULL CONSTRAINT DF_E2E181_Depois_Em DEFAULT SYSUTCDATETIME())`);
  await q(`CREATE TABLE dbo.E2E181_Alter (Id INT IDENTITY PRIMARY KEY, X INT NULL)`);
  await q(`ALTER TABLE dbo.E2E181_Alter ADD Em DATETIME2 NOT NULL CONSTRAINT DF_E2E181_Alter_Em DEFAULT (SYSUTCDATETIME())`);
  let r = await carimbos(T1);
  ok(noDia(r), `em ${T1.slice(0, 10)}: as três tabelas e a consulta carimbam o dia do relógio (minutos de diferença)`, r);

  console.log(`== o relógio muda de dia (outro fixar: ${T2}) ==`);
  RELOGIO.fixar(T2);
  r = await carimbos(T2);
  ok(noDia(r), `em ${T2.slice(0, 10)}: um desvio só, também nas tabelas criadas depois do primeiro fixar`, r);

  console.log(`== um trecho noutro dia (relogio.em: ${T3}) e a volta ==`);
  r = await RELOGIO.em(T3, () => carimbos(T3));
  ok(noDia(r), `no relogio.em(${T3.slice(0, 10)}): o dia do trecho`, r);
  r = await carimbos(T2);
  ok(noDia(r), `de volta a ${T2.slice(0, 10)} depois do trecho`, r);

  await apagar();
  await fim("e2e-181 o relógio no banco (o DEFAULT das tabelas criadas depois do fixar)");
})().catch(async (e) => { console.error(e); ok(false, "o roteiro parou no meio", String(e && e.message)); await fim("e2e-181 o relógio no banco"); });
