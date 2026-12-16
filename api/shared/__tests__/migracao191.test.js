// Migração 191 — a marca do vínculo de família do autoatendimento antigo (#144, o P-4 do portão de 10/12/2026). A migração roda a CADA deploy sobre dados de
// produção que ninguém vê daqui, então a regra é testada no TEXTO: (1) a coluna nasce dentro de "a coluna ainda não existe", NOT NULL com o padrão 0 (todo
// vínculo novo é da secretaria: o autoatendimento responde 403 desde 09/12/2026); (2) o preenchimento, com a regra de antes (quem ligou é uma das pontas),
// roda só no deploy em que a coluna nasce, na mesma transação: rodando de novo, esconderia outra vez o vínculo que a secretária ligou na própria família;
// (3) nada de DROP fora do comentário da volta. A prova contra o SQL Server de verdade: tools/e2e-localdb/e2e-144-vinculo-da-secretaria.js (a 191 três vezes).
const fs = require("fs");
const path = require("path");
const vinculos = require("../vinculosFamiliares");

const PASTA = path.join(__dirname, "..", "..", "..", "sql", "migrations");
const NOME = fs.readdirSync(PASTA).find((n) => n.startsWith("191_"));
const TEXTO = NOME ? fs.readFileSync(path.join(PASTA, NOME), "utf8") : "";
const semComentarios = (t) => t.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join("\n");
const norm = (t) => t.replace(/\s+/g, " ").trim();
const lotes = semComentarios(TEXTO).split(/^\s*GO\s*$/gim).map(norm).filter(Boolean);

describe("migração 191: a marca do vínculo do autoatendimento antigo", () => {
  test("existe, na faixa do Membros (até a 199)", () => {
    expect(NOME).toBe("191_vinculos_do_autoatendimento.sql");
  });

  test("um lote só: a coluna e o preenchimento dentro de \"a coluna ainda não existe\", numa transação, o preenchimento depois da coluna", () => {
    expect(lotes).toHaveLength(1);
    const l = lotes[0];
    const guarda = l.indexOf("IF COL_LENGTH(N'dbo.VinculosFamiliares', N'PeloAutoatendimento') IS NULL BEGIN");
    const transacao = l.indexOf("SET XACT_ABORT ON; BEGIN TRANSACTION;");
    const coluna = l.indexOf("ALTER TABLE dbo.VinculosFamiliares ADD PeloAutoatendimento BIT NOT NULL CONSTRAINT DF_VinculosFamiliares_PeloAutoatendimento DEFAULT 0;");
    const preenche = l.indexOf("UPDATE dbo.VinculosFamiliares SET PeloAutoatendimento = 1 WHERE CriadoPor IN (MembroId, MembroParenteId);");
    const fecha = l.indexOf("COMMIT TRANSACTION; END");
    expect(guarda).toBe(0);
    expect(transacao).toBeGreaterThan(guarda);
    expect(coluna).toBeGreaterThan(transacao);
    expect(preenche).toBeGreaterThan(coluna);
    expect(fecha).toBeGreaterThan(preenche);
    expect(l.endsWith("COMMIT TRANSACTION; END")).toBe(true);
  });

  test("o preenchimento é o único UPDATE, e nada se apaga (o DROP só no comentário da volta)", () => {
    const codigo = semComentarios(TEXTO);
    expect(codigo.match(/UPDATE /g)).toHaveLength(1);
    expect(codigo).not.toMatch(/\bDROP\b|\bDELETE\b|\bTRUNCATE\b/i);
    expect(TEXTO).toMatch(/VOLTA-191/);
    expect(TEXTO).toMatch(/--\s+ALTER TABLE dbo\.VinculosFamiliares DROP COLUMN PeloAutoatendimento;/);
  });
});

describe("as duas listas de vínculos de uma pessoa (shared/vinculosFamiliares.js)", () => {
  const poolQueGuarda = () => {
    const sqls = [];
    return { sqls, request: () => { const r = { input: () => r, query: async (texto) => { sqls.push(texto); return { recordset: [] }; } }; return r; } };
  };
  test("a da secretaria (GestaoVinculosFamiliares) não olha a marca nem quem ligou: vê todos, os antigos também", async () => {
    const pool = poolQueGuarda();
    await vinculos.listarVinculosDeMembro(pool, { Int: "Int" }, 10);
    expect(pool.sqls[0]).toMatch(/WHERE v\.MembroId = @membroId OR v\.MembroParenteId = @membroId\s+ORDER BY m2\.Nome/);
    expect(pool.sqls[0]).not.toMatch(/PeloAutoatendimento|CriadoPor/);
  });
  test("a do próprio membro (Meus vínculos) deixa de fora só o que a 191 marcou", async () => {
    const pool = poolQueGuarda();
    await vinculos.listarVinculosDeMembro(pool, { Int: "Int" }, 10, { soDaSecretaria: true });
    expect(pool.sqls[0]).toMatch(/WHERE \(v\.MembroId = @membroId OR v\.MembroParenteId = @membroId\)\s+AND v\.PeloAutoatendimento = 0\s+ORDER BY m2\.Nome/);
    expect(pool.sqls[0]).not.toMatch(/CriadoPor/);
  });
});
