// #256 (22/12/2026): o termo de quem foi posto em dezembro para 01/01 é do ano que vem, e já se aceita e se assina em dezembro. As listas dos termos ("Termos de
// posse", "Aceite no balcão" e "Termos para assinar") trazem os dois anos (a contagem do painel, no e2e-226). O relógio em 30/12, 31/12 e 01/01.
const { listaDoNivel, loteDoAssinante } = require("../estruturaTermoDb");

// os termos do banco de mentira: um de 2026, um de 2027 e um de 2028; a consulta devolve os do período que ela pediu
const termo = (id, ano) => ({ TermoId: id, Ano: ano, AceitoEm: new Date(`${ano - 1}-12-29T12:00:00Z`), PessoaId: 50 + id, PessoaNome: `Pessoa ${id}`, Posicao: 1, EscopoTipo: "CONGREGACAO", EscopoId: 7,
  Inicio: new Date(`${ano}-01-01`), Fim: new Date(`${ano}-12-31`), CargoNome: "Dirigente", CargoNivel: "CONGREGACAO", Posicoes: 1, TermoModelo: "DIRIGENTE", LugarNome: "Vila Teste", CongNumero: 7 });
const TERMOS = [termo(1, 2026), termo(2, 2027), termo(3, 2028)];
function banco() {
  const pedidos = [];
  const pool = { request: () => {
    const p = {};
    const rq = { input: (n, _t, v) => { p[n] = v; return rq; }, query: async (q) => {
      pedidos.push({ q, p });
      if (/AS Confirmado\s+FROM EstruturaMandatos/.test(q)) return { recordset: [{ MembroId: 9, Cargo: "Presidente", Situacao: "ATIVO", DataAdmissao: "2020-01-10", Confirmado: 1 }] };
      if (/FROM Congregacoes c LEFT JOIN Areas/.test(q) && !/EstruturaTermos/.test(q)) return { recordset: [] };
      return { recordset: TERMOS.filter((t) => t.Ano >= p.ano && t.Ano <= (p.anoAte ?? p.ano)) };
    } };
    return rq;
  } };
  return { pool, pedidos };
}
const GERAL = { membroId: 9, nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], concessoes: [] };
const DIAS = [["2026-12-30", [2026, 2027]], ["2026-12-31", [2026, 2027]], ["2027-01-01", [2027, 2028]]];

test.each(DIAS)("em %s, \"Termos de posse\" e \"Aceite no balcão\" trazem os anos %j", async (hoje, anos) => {
  const r = await listaDoNivel(banco().pool, GERAL, hoje, null);
  expect(r.lista.map((t) => t.ano)).toEqual(anos);
  expect(r).toMatchObject({ ano: anos[0], numeros: { termos: 2 } });
});
test.each(DIAS)("em %s, \"Termos para assinar\" traz os anos %j", async (hoje, anos) => {
  const r = await loteDoAssinante(banco().pool, 9, hoje, null);
  expect(r.lista.map((t) => t.ano).sort()).toEqual(anos);
  expect(r.lista.every((t) => t.pronto)).toBe(true);
});
test("com o ano pedido, só o dele", async () => {
  expect((await listaDoNivel(banco().pool, GERAL, "2026-12-30", 2026)).lista.map((t) => t.ano)).toEqual([2026]);
  expect((await loteDoAssinante(banco().pool, 9, "2026-12-30", 2027)).lista.map((t) => t.ano)).toEqual([2027]);
});
test("o alcance de quem vê continua na consulta", async () => {
  const { pool, pedidos } = banco();
  await listaDoNivel(pool, { ...GERAL, nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Teste"] }, "2026-12-30", null);
  const c = pedidos.find((x) => /t\.Ano/.test(x.q) && "congs" in x.p);
  expect(c.q).toMatch(/em\.EscopoId IN \(SELECT CAST\(value AS INT\) FROM OPENJSON\(@congs\)\)/);
});
