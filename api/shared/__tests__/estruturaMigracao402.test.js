// Migração 402 — o termo de posse dos mandatos que já existem (a reconferência de 16/12/2026, M-1). O deploy roda todas as migrações a cada vez, então
// o preenchimento (o termo pendente para o mandato sem termo) não pode dar termo ao mandato que já passou da guarda de 5 anos: o termo que a rotina das 7h
// apagou voltaria, e a rotina seguinte o apagaria de novo, com outra linha na trilha. A conta do limite é a mesma da rotina (limiteDaGuarda: 1º de janeiro
// de 5 anos atrás, no dia de Belém). A prova contra o SQL Server de verdade: tools/e2e-localdb/e2e-439-estrutura-termo-lgpd.js, seção (e).
const fs = require("fs");
const path = require("path");
const G = require("../estruturaTermosGuardados");
const { relogioBrasiliaSql } = require("../dataBrasilia");

const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
const NOME = fs.readdirSync(PASTA).find((n) => n.startsWith("402_"));
const TEXTO = NOME ? fs.readFileSync(path.join(PASTA, NOME), "utf8") : "";
const semComentarios = (t) => t.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");
const norm = (t) => t.replace(/\s+/g, " ").trim();
const lotes = semComentarios(TEXTO).split(/^\s*GO\s*$/gim).map(norm).filter(Boolean);
const preenchimento = lotes.find((l) => l.startsWith("INSERT INTO dbo.EstruturaTermos (MandatoId, Ano, Codigo)"));

describe("migração 402: o termo dos mandatos que já existem respeita a guarda de 5 anos", () => {
  test("o preenchimento existe e só dá termo ao mandato sem termo", () => {
    expect(NOME).toBe("402_estrutura_termo_posse.sql");
    expect(preenchimento).toBeDefined();
    expect(preenchimento).toContain("WHERE NOT EXISTS (SELECT 1 FROM dbo.EstruturaTermos t WHERE t.MandatoId = m.MandatoId)");
  });

  test("o limite é o da rotina: 1º de janeiro de GUARDA_ANOS atrás, no dia de Belém", () => {
    expect(G.GUARDA_ANOS).toBe(5);
    expect(G.limiteDaGuarda("2026-12-16")).toBe("2021-01-01");
    expect(preenchimento).toContain(`DATEFROMPARTS(YEAR(${relogioBrasiliaSql("SYSUTCDATETIME()")}) - ${G.GUARDA_ANOS}, 1, 1) AS Limite`);
  });

  test("o mandato que acabou antes do limite (pelo Fim ou pelo EncerradoEm) não ganha termo: o contrário da condição da rotina", () => {
    expect(preenchimento).toMatch(/AND m\.Fim >= g\.Limite AND \(m\.EncerradoEm IS NULL OR m\.EncerradoEm >= g\.Limite\);$/);
  });
});
