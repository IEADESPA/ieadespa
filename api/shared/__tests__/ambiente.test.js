// shared/ambiente.js (I1 do portão da issue #86, 03/12/2026): a homologação ou a produção, pelo NOME DO BANCO, como o semear-homologacao.js já
// faz (só roda num banco cujo nome tem "homolog"). Sem variável nova.
const amb = require("../ambiente");

const poolFalso = (banco) => {
  const p = { pedidos: 0, request: () => ({ query: async (sqlTexto) => { p.pedidos++; p.ultimo = sqlTexto; return { recordset: [{ Banco: banco }] }; } }) };
  return p;
};

describe("o ambiente pelo nome do banco", () => {
  test("o banco da homologação tem \"homolog\" no nome; o resto é a produção", () => {
    expect(amb.ehNomeDeHomologacao("ieadespa-homolog")).toBe(true);
    expect(amb.ehNomeDeHomologacao("IEADESPA-HOMOLOG")).toBe(true);
    for (const x of ["ieadespa", "ieadespa_fin", "ieadespa_local", "", null, undefined, 7]) expect(amb.ehNomeDeHomologacao(x)).toBe(false);
  });
  test("pergunta ao banco o nome dele (DB_NAME), uma vez por pool", async () => {
    const h = poolFalso("ieadespa-homolog"), p = poolFalso("ieadespa");
    expect(await amb.ehHomologacao(h)).toBe(true);
    expect(await amb.ehHomologacao(h)).toBe(true);
    expect(h.pedidos).toBe(1);
    expect(h.ultimo).toMatch(/SELECT DB_NAME\(\) AS Banco/);
    expect(await amb.ehHomologacao(p)).toBe(false);
  });
  test("sem resposta do banco, a produção (a regra mais estreita)", async () => {
    const vazio = { request: () => ({ query: async () => ({ recordset: [] }) }) };
    expect(await amb.ehHomologacao(vazio)).toBe(false);
  });
});
