// #313 (29/12/2026): os saldos de abertura no servidor (shared/finAberturaDb.js), com o banco simulado: os departamentos e as secretarias entram na
// mesma lista de centros a lançar das congregações e dos gerais, um por vez. O SQL de verdade está em tools/e2e-localdb (o 212 e o 313). Dados de mentira.
const db = require("../finAberturaDb");

const LIVRE = { SaldoAberturaId: null };
const VALE = { SaldoAberturaId: 9, Valor: 80, Situacao: "VALE", ComprovanteArquivo: "extrato.pdf", LancadoEm: new Date("2027-02-03T13:00:00Z") };
const GERAIS = [{ CentroCustoId: 1, Codigo: "GERAL_TESOURO", Nome: "Tesouro Geral", Tipo: "GERAL", ...LIVRE }, { CentroCustoId: 12, Codigo: "CONG_2", Nome: "Vila Nova", Tipo: "CONGREGACAO", ...LIVRE }];
const DEPS = [{ CentroCustoId: 21, Codigo: "DEP_1", Tipo: "DEPARTAMENTO", Nome: "União de Crianças", Sigla: "UCADESPA", ...VALE },
  { CentroCustoId: 22, Codigo: "DEP_2", Tipo: "DEPARTAMENTO", Nome: "União de Mocidade", Sigla: "UMADESPA", ...LIVRE },
  { CentroCustoId: 25, Codigo: "DEP_5", Tipo: "SECRETARIA", Nome: "Missões", Sigla: "SEMIADESPA", ...VALE, Situacao: "ESTORNADO", EstornadoEm: new Date("2027-02-04T13:00:00Z"), Motivo: "outro ano" }];
const pool = { request: () => ({ query: async (texto) => ({ recordset: /cc\.Tipo = 'GERAL' OR/.test(texto) ? GERAIS : DEPS }) }) };

test("a Geral escolhe qualquer centro que falta, também um departamento só: o que já tem saldo sai, o estornado volta e os outros continuam", async () => {
  const p = await db.painelGeral(pool);
  expect(p.opcoes).toEqual([{ centro: 1, nome: "Tesouro Geral", tipo: "GERAL" }, { centro: 12, nome: "Vila Nova", tipo: "CONGREGACAO" },
    { centro: 22, nome: "União de Mocidade", tipo: "DEPARTAMENTO" }, { centro: 25, nome: "Missões", tipo: "SECRETARIA" }]);
  expect(p.departamentos.map((x) => [x.centro, x.saldo && x.saldo.situacao])).toEqual([[21, "VALE"], [22, null], [25, "ESTORNADO"]]);
});

test("o Conselho Fiscal recebe as mesmas listas, com o nível dele (a tela só mostra), e não há mais voto no servidor", async () => {
  const [g, cf] = [await db.painelGeral(pool), await db.painelGeral(pool, "conselho")];
  expect(cf).toEqual({ ...g, nivel: "conselho" });
  expect([g.nivel, db.votar, db.painelConselho]).toEqual(["geral", undefined, undefined]);
});
