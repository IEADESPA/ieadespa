// shared/apagamentoSaida.js (FASE 10, Membros, missão B, r29-guardado) — o apagamento de quem saiu do rol: o que conta o prazo, o que para tudo (voltou, mudou, recurso)
// e o que acontece quando um passo falha. O efeito em cada tabela é provado contra o SQL Server de verdade em tools/e2e-localdb/e2e-113-volta-e-apagamento.js.
jest.mock("../db", () => ({ getPool: async () => ({}), sql: new Proxy({}, { get: () => () => undefined }) }));
const mockExecutar = { fn: null };
const mockEstado = { desistiu: 0 };
jest.mock("../transacaoCurta", () => ({ emTransacao: async (_pool, fazer) => {
  const rq = () => { const p = { v: {}, input(k, _t, v) { this.v[k] = v; return this; }, query(t) { return mockExecutar.fn(t, this.v); } }; return p; };
  return fazer({ rq, executor: { request: rq }, transacao: "T", desistir: async () => { mockEstado.desistiu++; } });
} }));
jest.mock("../financeiroSeguro", () => ({ obterTrava: jest.fn(async () => true) }));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => {}), registrarAuditoriaNaTransacao: jest.fn(async () => {}) }));
jest.mock("../comunicacaoDb", () => ({ exclusaoLgpd: jest.fn(async () => ({})) }));
jest.mock("../estruturaTermoDb", () => ({ exclusaoLgpd: jest.fn(async () => ({})) }));
jest.mock("../juntarFichasDb", () => ({ apagarArquivosDaPessoa: jest.fn(async () => {}) }));
jest.mock("../storage", () => ({ excluirFoto: jest.fn(async () => true), excluirDocumento: jest.fn(async () => true) }));

const apagamento = require("../apagamentoSaida");
const { obterTrava } = require("../financeiroSeguro");
const { registrarAuditoria, registrarAuditoriaNaTransacao } = require("../auditoria");
const storage = require("../storage");

let consultas;
/** o banco de mentira: a fila da rodada, a ficha e a saída */
function banco({ fila = [], status = "DESLIGADO", saida = { Etapa: 0, Dia: "2026-11-20" }, cartas = 0, anexos = [], quebrarEm = null } = {}) {
  consultas = [];
  const responder = async (t, v) => {
    consultas.push({ t, v });
    if (quebrarEm && quebrarEm.test(t) && !(quebrarEm.so && quebrarEm.so !== v.m)) throw new Error("banco fora");
    if (/ConteudoApagadoEm = SYSUTCDATETIME/.test(t)) return { recordset: [{ n: cartas }] };
    if (/UNION ALL/.test(t)) return { recordset: fila };
    if (/SELECT Status FROM MembroReferencia/.test(t)) return { recordset: status ? [{ Status: status }] : [] };
    if (/SELECT EtapaApagamento AS Etapa/.test(t)) return { recordset: saida ? [saida] : [] };
    if (/OUTPUT DELETED.AnexoNome/.test(t)) return { recordset: anexos };
    return { recordset: [] };
  };
  mockExecutar.fn = responder;
  return { request: () => { const p = { v: {}, input(k, _t, v) { this.v[k] = v; return this; }, query(t) { return responder(t, this.v); } }; return p; } };
}
const correu = (rx) => consultas.some((c) => rx.test(c.t));
const UM = [{ Origem: "CARTA", Id: 7, MembroId: 2317 }];
beforeEach(() => { jest.clearAllMocks(); jest.spyOn(console, "error").mockImplementation(() => {}); obterTrava.mockResolvedValue(true); storage.excluirDocumento.mockResolvedValue(true); mockEstado.desistiu = 0; });

describe("quando apaga", () => {
  test("no 30º dia ainda não; no 31º, a primeira leva, sem tocar no resto da ficha", async () => {
    const pool = banco();
    expect(await apagamento.apagarPessoa(pool, { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-20" })).toBeNull();
    expect(correu(/DELETE|UPDATE MembroReferencia/)).toBe(false);
    const r = await apagamento.apagarPessoa(pool, { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" });
    expect(r).toMatchObject({ etapa: 1, comFoto: false });
    expect(correu(/DELETE FROM VinculosFamiliares/)).toBe(true);
    expect(correu(/UPDATE MembroReferencia SET Telefone = NULL/)).toBe(true);
    expect(correu(/DELETE FROM MarcosMembro|DataBatismo = NULL/)).toBe(false);
    expect(registrarAuditoriaNaTransacao).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(registrarAuditoriaNaTransacao.mock.calls[0])).not.toMatch(/Telefone|Nome"/);
  });
  test("a rotina parada por mais de um ano: as duas levas juntas; com a primeira já feita, só a segunda", async () => {
    let pool = banco({ saida: { Etapa: 0, Dia: "2025-12-20" } });
    expect(await apagamento.apagarPessoa(pool, { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" })).toMatchObject({ etapa: 2, comFoto: true });
    expect(correu(/DELETE FROM VinculosFamiliares/) && correu(/DELETE FROM MarcosMembro/)).toBe(true);
    pool = banco({ saida: { Etapa: 1, Dia: "2025-12-20" } });
    expect(await apagamento.apagarPessoa(pool, { origem: "ABANDONO", id: 7, membroId: 2317, hoje: "2026-12-21" })).toMatchObject({ etapa: 2 });
    expect(correu(/DELETE FROM VinculosFamiliares/)).toBe(false);
  });
  test("o nome, o nascimento, a data, a causa e a congregação da saída nunca são zerados", async () => {
    await apagamento.apagarPessoa(banco({ saida: { Etapa: 0, Dia: "2025-12-20" } }), { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" });
    const ficha = consultas.filter((c) => /UPDATE MembroReferencia/.test(c.t)).map((c) => c.t).join("\n");
    expect(ficha).toMatch(/Cpf = NULL/);
    expect(ficha).not.toMatch(/\b(Nome|DataNascimento|DataSaida|MotivoSaida|CongregacaoId|Status) = NULL/);
    expect(correu(/(DELETE FROM|UPDATE) (Dizimistas|FinLancamentos|EstruturaMandatos|ProcessosDisciplinares|TermosAssinados)/)).toBe(false);
  });
});

describe("o que para tudo", () => {
  const params = { origem: "CARTA", id: 7, membroId: 2317, hoje: "2026-12-21" };
  test.each([
    ["voltou no mesmo instante (a ficha já não está desligada)", { status: "ATIVO" }],
    ["a saída se fechou (voltou) ou o recurso ficou sem resposta", { saida: null }],
    ["a ficha não existe mais", { status: null }],
    ["outra rodada já fez", { saida: { Etapa: 1, Dia: "2026-11-20" } }]
  ])("%s: nada é apagado e a transação se desfaz", async (_nome, estado) => {
    expect(await apagamento.apagarPessoa(banco(estado), params)).toBeNull();
    expect(correu(/^\s*(DELETE|UPDATE)/m)).toBe(false);
    expect(mockEstado.desistiu).toBe(1);
  });
  test("a trava da escada não veio: fica para amanhã, sem ler a ficha", async () => {
    obterTrava.mockResolvedValue(false);
    expect(await apagamento.apagarPessoa(banco(), params)).toBeNull();
    expect(consultas).toHaveLength(0);
  });
  test("o abandono só com a decisão valendo: homologado e sem recurso em aberto", async () => {
    await apagamento.apagarPessoa(banco(), { ...params, origem: "ABANDONO" });
    const t = consultas.find((c) => /FROM ProcedimentosAbandono/.test(c.t)).t;
    expect(t).toMatch(/Status = N'HOMOLOGADO' AND \(RecursoInterposto = 0 OR ResultadoRecurso = N'MANTIDO'\)/);
  });
});

describe("a rotina diária", () => {
  test("a carta de todos vence; a fila vem do banco com o limite; a foto e os anexos saem depois", async () => {
    const pool = banco({ fila: UM, cartas: 3, saida: { Etapa: 0, Dia: "2025-12-20" }, anexos: [{ AnexoNome: "sug-1" }, { AnexoNome: null }] });
    expect(await apagamento.rotinaDiaria(pool, { hoje: "2026-12-21" })).toEqual({ cartas: 3, etapa1: 0, etapa2: 1, adiadas: 0, falhas: [] });
    expect(consultas.find((c) => /UNION ALL/.test(c.t)).t).toMatch(/TOP \(200\)/);
    expect(storage.excluirFoto).toHaveBeenCalledWith(2317);
    expect(storage.excluirDocumento.mock.calls).toEqual([["sug-1"]]);
  });
  test("uma pessoa que falha não para as outras, e a falha é contada sem dado de pessoa", async () => {
    const rx = /DELETE FROM VinculosFamiliares/; rx.so = 1;
    const pool = banco({ fila: [{ Origem: "CARTA", Id: 5, MembroId: 1 }, ...UM], quebrarEm: rx });
    const r = await apagamento.rotinaDiaria(pool, { hoje: "2026-12-21" });
    expect(r).toMatchObject({ etapa1: 1, falhas: ["CARTA 5"] });
  });
  test("a leitura das cartas ou da fila falhou: diz qual, sem derrubar a rotina", async () => {
    expect(await apagamento.rotinaDiaria(banco({ quebrarEm: /./ }), { hoje: "2026-12-21" })).toMatchObject({ falhas: ["cartas", "fila"] });
  });
  test("o arquivo que o armazenamento não apagou vai para a trilha, só com o nome dele", async () => {
    storage.excluirDocumento.mockResolvedValue(false);
    const r = await apagamento.rotinaDiaria(banco({ fila: UM, anexos: [{ AnexoNome: "https://conta/documentos/sug-1" }] }), { hoje: "2026-12-21" });
    expect(r.falhas).toEqual(["arquivos: 1"]);
    expect(registrarAuditoria.mock.calls[0][0]).toMatchObject({ registroId: 2317, dadosDepois: { arquivos: ["sug-1"] } });
  });
  test("a foto que não saiu também vai para a trilha", async () => {
    storage.excluirFoto.mockResolvedValueOnce(false);
    const r = await apagamento.rotinaDiaria(banco({ fila: UM, saida: { Etapa: 1, Dia: "2025-12-20" } }), { hoje: "2026-12-21" });
    expect(r).toMatchObject({ etapa2: 1, falhas: ["arquivos: 1"] });
    expect(registrarAuditoria.mock.calls[0][0].dadosDepois).toEqual({ arquivos: ["membro-2317"] });
  });
  test("acabou o tempo do dia: o resto fica para amanhã", async () => {
    expect(await apagamento.rotinaDiaria(banco({ fila: UM }), { hoje: "2026-12-21", orcamentoMs: -1 })).toMatchObject({ etapa1: 0, adiadas: 1 });
  });
});

test("nenhuma tabela aparece em duas decisões", () => {
  const todas = Object.values(apagamento.TABELAS).flat();
  expect(todas.filter((t, i) => todas.indexOf(t) !== i)).toEqual([]);
});
