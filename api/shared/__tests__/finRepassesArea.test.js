// financeiro/repasses/area: `aConferir` (#323), o repasse que espera a Tesouraria Geral, de qualquer um dos meses lidos. A `situacao` é só do mês
// da tabela: em fevereiro, com janeiro ainda aberto numa congregação, o repasse de fevereiro que outra já mandou não aparecia em lugar nenhum.
jest.mock("../dataBrasilia", () => ({ ...jest.requireActual("../dataBrasilia"), hojeBrasilia: (d) => (d ? new Date(d).toISOString().slice(0, 10) : "2027-02-10") }));
jest.mock("../escopoRotas", () => ({ condicaoSqlEscopoCongregacao: jest.fn() }));
const { condicaoSqlEscopoCongregacao } = require("../escopoRotas");
const { area } = require("../finRepassesDb");

const d = (iso) => new Date(`${iso}T00:00:00Z`);
const linha = (id, nome, mes, o = {}) => ({ CongregacaoId: id, Nome: nome, Mes: d(mes), Feitos: 0, Aceitos: 0, Esperando: 0, Recebido: 0, FechadoEm: null, ...o });
function poolCom(linhas, movs) {
  const consultas = [];
  const request = () => ({ input() { return this; }, async query(q) {
    consultas.push(q);
    return consultas.length === 1 ? { recordsets: [linhas, movs] } : { recordset: [] };
  } });
  return { consultas, request };
}

test("o repasse de fevereiro esperando aparece mesmo com janeiro aberto em outra congregação", async () => {
  condicaoSqlEscopoCongregacao.mockResolvedValue(null);
  const pool = poolCom([
    linha(1, "Betel", "2027-01-01", { Feitos: 1, Aceitos: 1 }), linha(1, "Betel", "2027-02-01"),
    linha(2, "Sede", "2027-01-01", { Feitos: 1, Aceitos: 1, FechadoEm: d("2027-02-01") }), linha(2, "Sede", "2027-02-01", { Feitos: 1, Esperando: 1 })
  ], [{ CongregacaoId: 1, MovAnterior: 1 }, { CongregacaoId: 2, MovAnterior: 1 }]);
  const r = await area(pool, {});
  expect(r.mes).toBe("2027-01-01");
  expect(r.congregacoes.map((c) => [c.nome, c.situacao.texto, c.aConferir])).toEqual([["Betel", "falta o último", false], ["Sede", "fechado em 01/02", true]]);
});

test("só as congregações do escopo: a condição vai na consulta; sem nenhuma, nem consulta", async () => {
  condicaoSqlEscopoCongregacao.mockResolvedValue("c.CongregacaoId IN (@e0)");
  const pool = poolCom([linha(1, "Betel", "2027-02-01", { Esperando: 1 })], []);
  await area(pool, { nivel: "AREA" });
  expect(pool.consultas[0].match(/c\.CongregacaoId IN \(@e0\)/g)).toHaveLength(2);
  condicaoSqlEscopoCongregacao.mockResolvedValue("");
  const vazio = poolCom([], []);
  expect((await area(vazio, { nivel: "AREA" })).congregacoes).toEqual([]);
  expect(vazio.consultas).toHaveLength(0);
});

test("#354: quanto ficou com ela nos repasses do mês (só informação) e quanto falta entregar, sem o acumulado", async () => {
  condicaoSqlEscopoCongregacao.mockResolvedValue(null);
  const linhas = [linha(1, "Betel", "2027-01-01", { Feitos: 1, Aceitos: 1, Recebido: 6300, Ficou: 2700 }), linha(1, "Betel", "2027-02-01"),
    linha(2, "Sede", "2027-01-01", { Feitos: 2, Aceitos: 2, Recebido: 900, Ficou: -50 }), linha(2, "Sede", "2027-02-01")];
  const pool = poolCom(linhas, [{ CongregacaoId: 1, MovAnterior: 1 }]);
  const base = pool.request;
  pool.request = () => { const p = base(); const q = p.query; return { input() { return this; }, async query(t) { const r = await q.call(p, t);
    return r.recordsets ? r : { recordset: [{ CongregacaoId: 1, Especie: 20200, SemRecibo: 1200, Entregue: 14300 }, { CongregacaoId: 2, Especie: 900, SemRecibo: null, Entregue: 950 }] }; } }; };
  const r = await area(pool, {});
  expect(r.congregacoes.map((x) => [x.nome, x.recebidoNoMes, x.ficouNoMes, x.comEla])).toEqual([["Betel", 630000, 270000, 120000], ["Sede", 90000, 0, -5000]]);
});
