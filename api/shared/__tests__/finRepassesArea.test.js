// financeiro/repasses/area: `aConferir` (#323), o repasse que espera a Tesouraria Geral, de qualquer um dos meses lidos. A `situacao` é só do mês
// da tabela: em fevereiro, com janeiro ainda aberto numa congregação, o repasse de fevereiro que outra já mandou não aparecia em lugar nenhum.
jest.mock("../dataBrasilia", () => ({ ...jest.requireActual("../dataBrasilia"), hojeBrasilia: (d) => (d ? new Date(d).toISOString().slice(0, 10) : "2027-02-10") }));
jest.mock("../escopoRotas", () => ({ condicaoSqlEscopoCongregacao: jest.fn() }));
const { condicaoSqlEscopoCongregacao } = require("../escopoRotas");
const { area } = require("../finRepassesDb");

const d = (iso) => new Date(`${iso}T00:00:00Z`);
const linha = (id, nome, mes, o = {}) => ({ CongregacaoId: id, Nome: nome, Mes: d(mes), Feitos: 0, Aceitos: 0, Esperando: 0, Recebido: 0, FechadoEm: null, ...o });
function poolCom(linhas, movs, especie = {}) {
  const consultas = [];
  const request = () => ({ input() { return this; }, async query(q) {
    consultas.push(q);
    // a 2ª: a espécie de cada congregação (finSaldosDb.especies): o resumo, os repasses aceitos e as folhas corrigidas depois do recibo
    return { recordsets: consultas.length === 1 ? [linhas, movs] : [especie.resumo || linhas.map((x) => ({ CongregacaoId: x.CongregacaoId })), especie.aceites || [], especie.correcoes || []] };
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
  const linhas = [linha(1, "Betel", "2027-01-01", { Feitos: 1, Aceitos: 1, Recebido: 6300 }), linha(1, "Betel", "2027-02-01"),
    linha(2, "Sede", "2027-01-01", { Feitos: 2, Aceitos: 2, Recebido: 900 }), linha(2, "Sede", "2027-02-01")];
  const aceite = (CongregacaoId, RepasseId, mes, Especie, Entregue) => ({ CongregacaoId, RepasseId, Mes: d(mes), AceitoEm: d("2027-02-01"), Especie, Entregue });
  const especie = { resumo: [{ CongregacaoId: 1, Especie: 20200, SemRecibo: 1200 }, { CongregacaoId: 2, Especie: 900, SemRecibo: null }],
    aceites: [aceite(1, 11, "2026-12-01", 10000, 8000), aceite(1, 12, "2027-01-01", 9000, 6300), aceite(2, 21, "2027-01-01", 950, 950)] };
  const pool = poolCom(linhas, [{ CongregacaoId: 1, MovAnterior: 1 }], { ...especie, correcoes: [{ CongregacaoId: 2, RepasseId: 21, RegistradoEm: d("2027-02-05"), Muda: -5000 }] });
  const r = await area(pool, {});
  expect(r.congregacoes.map((x) => [x.nome, x.recebidoNoMes, x.ficouNoMes, x.comEla])).toEqual([["Betel", 630000, 270000, 120000], ["Sede", 90000, 0, -5000]]);
  // #367: a folha de Betel corrigida para mais depois do recibo aumenta o que ficou com ela naquele mês
  const mais = poolCom(linhas, [{ CongregacaoId: 1, MovAnterior: 1 }], { ...especie, correcoes: [{ CongregacaoId: 1, RepasseId: 12, RegistradoEm: d("2027-02-05"), Muda: 20000 }] });
  expect((await area(mais, {})).congregacoes.map((x) => [x.ficouNoMes, x.comEla])).toEqual([[290000, 120000], [0, 0]]);
  // e a do repasse em que ela trouxe a mais (900,00 nas folhas, 950,00 no recibo), corrigida para 950,00, não diz que ficou
  const trouxeAMais = poolCom(linhas, [{ CongregacaoId: 1, MovAnterior: 1 }], { resumo: especie.resumo, aceites: [aceite(2, 21, "2027-01-01", 900, 950)],
    correcoes: [{ CongregacaoId: 2, RepasseId: 21, RegistradoEm: d("2027-02-05"), Muda: 5000 }] });
  expect((await area(trouxeAMais, {})).congregacoes[1]).toMatchObject({ ficouNoMes: 0, comEla: 0 });
});
