// #313 (29/12/2026): os saldos de abertura no servidor (shared/finAberturaDb.js), com o banco simulado: os departamentos e as secretarias entram na
// mesma lista de centros a lançar das congregações e dos gerais, um por vez. O SQL de verdade está em tools/e2e-localdb (o 212 e o 313). Dados de mentira.
const db = require("../finAberturaDb");

const LIVRE = { SaldoAberturaId: null };
const ESPERA = { SaldoAberturaId: 9, Valor: 80, Situacao: "CONSELHO", ComprovanteArquivo: "extrato.pdf", LancadoEm: new Date("2027-02-03T13:00:00Z"), Confirmacoes: 0 };
const GERAIS = [{ CentroCustoId: 1, Codigo: "GERAL_TESOURO", Nome: "Tesouro Geral", Tipo: "GERAL", ...LIVRE }, { CentroCustoId: 12, Codigo: "CONG_2", Nome: "Vila Nova", Tipo: "CONGREGACAO", ...LIVRE }];
const DEPS = [{ CentroCustoId: 21, Codigo: "DEP_1", Tipo: "DEPARTAMENTO", Nome: "União de Crianças", Sigla: "UCADESPA", ...ESPERA },
  { CentroCustoId: 22, Codigo: "DEP_2", Tipo: "DEPARTAMENTO", Nome: "União de Mocidade", Sigla: "UMADESPA", ...LIVRE },
  { CentroCustoId: 25, Codigo: "DEP_5", Tipo: "SECRETARIA", Nome: "Missões", Sigla: "SEMIADESPA", ...ESPERA, Situacao: "DEVOLVIDO", DevolvidoEm: new Date("2027-02-04T13:00:00Z"), Motivo: "outro ano" }];
const pool = { request: () => ({ query: async (texto) => ({ recordset: /cc\.Tipo = 'GERAL' OR/.test(texto) ? GERAIS : DEPS }) }) };

test("a Geral escolhe qualquer centro que falta, também um departamento só: o que espera o Conselho sai, o devolvido volta e os outros continuam", async () => {
  const p = await db.painelGeral(pool);
  expect(p.opcoes).toEqual([{ centro: 1, nome: "Tesouro Geral", tipo: "GERAL" }, { centro: 12, nome: "Vila Nova", tipo: "CONGREGACAO" },
    { centro: 22, nome: "União de Mocidade", tipo: "DEPARTAMENTO" }, { centro: 25, nome: "Missões", tipo: "SECRETARIA" }]);
  expect(p.departamentos.map((x) => [x.centro, x.saldo && x.saldo.situacao])).toEqual([[21, "CONSELHO"], [22, null], [25, "DEVOLVIDO"]]);
});
