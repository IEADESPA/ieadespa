// A issue #197 (17/12/2026): o "Mudar de área" com a data de hoje deixou uma transação ABERTA na produção por mais de 1 hora, segurando as travas da
// congregação, das mudanças e da trilha (o deploy seguinte esgotou o tempo duas vezes). A causa, no driver (mssql 12, lib/base/transaction.js): uma
// transação aceita UM pedido por vez. O 2º pedido em paralelo (o Promise.all do aplicarArea) falha na hora com EREQINPROG; o rollback também é recusado
// com EREQINPROG enquanto o 1º está em curso; e o naTransacao engolia a recusa (`catch (_)`), deixando a transação aberta e a conexão presa.
// Aqui, um `sql` de mentira que se comporta como o driver nesse ponto, e um banco de mentira que responde pelo texto da consulta. Só dados de mentira.
const HOJE = "2026-12-17";

// ---------- o driver de mentira (as regras do mssql 12 para a transação) ----------
const transacoes = [];
const recusas = [];
const emCurso = (msg) => Object.assign(new Error(msg), { code: "EREQINPROG", name: "TransactionError" });
let responder = () => [];
class Transaction {
  constructor(pool) { this.parent = pool; this.estado = "nova"; this._activeRequest = null; this._acquiredConnection = null; transacoes.push(this); }
  async begin() {
    this.estado = "aberta";
    this._acquiredConnection = { close: jest.fn(() => { this.estado = "descartada"; }) };
  }
  async commit() {
    if (this._activeRequest) throw emCurso("Can't commit transaction. There is a request in progress.");
    this.estado = "commit"; this._acquiredConnection = null;
  }
  async rollback() {
    if (this._activeRequest) { recusas.push("rollback"); throw emCurso("Can't rollback transaction. There is a request in progress."); }
    this.estado = "rollback"; this._acquiredConnection = null;
  }
}
class Request {
  constructor(origem) { this.t = origem instanceof Transaction ? origem : null; }
  input() { return this; }
  query(texto) {
    const t = this.t;
    if (t) {
      if (t._activeRequest) { recusas.push("pedido"); return Promise.reject(emCurso("Can't acquire connection for the request. There is another request in progress.")); }
      t._activeRequest = this;
    }
    // a resposta chega depois (como a do banco); só então a transação aceita outro pedido
    return new Promise((ok) => setImmediate(() => { if (t) t._activeRequest = null; const linhas = responder(texto); ok({ recordset: linhas, recordsets: [linhas, []], rowsAffected: [linhas.length] }); }));
  }
}
const tipo = () => ({});
const mockSql = new Proxy({ Transaction, Request, MAX: -1 }, { get: (alvo, p) => (p in alvo ? alvo[p] : (typeof p === "string" && /^[A-Z]/.test(p) ? tipo : undefined)) });
const pool = { request: () => new Request(null), release: jest.fn() };

jest.mock("../db", () => ({ ...jest.requireActual("../db"), sql: mockSql }));
jest.mock("../credencialPessoa", () => ({ confirmarCredencial: jest.fn(async () => ({ ok: true, via: "SENHA" })), respostaDaRecusa: jest.fn() }));

const { desfazerTransacao: desfazer } = require("../transacao");
const mudancas = require("../estruturaMudancasDb");
const { naTransacao: naTransacaoDoMapa } = require("../estruturaMapaDb");
const { naTransacao: naTransacaoDaAgenda } = require("../estruturaAgendaDb");

// ---------- o banco de mentira ----------
const MONTE = { CongregacaoId: 7, Nome: "Monte Sião Teste", Numero: 12, AreaId: 1, AreaNome: "Área Um Teste", Ativa: true };
const VILA = { CongregacaoId: 8, Nome: "Vila Nova Teste", Numero: 13, AreaId: 1, AreaNome: "Área Um Teste", Ativa: true };
function bancoDeMentira({ fila = [] } = {}) {
  return (texto) => {
    if (/sp_getapplock/.test(texto)) return [{ rc: 0 }];
    if (/FROM Congregacoes WITH \(UPDLOCK, ROWLOCK\) WHERE CongregacaoId IN/.test(texto)) return [MONTE, VILA];
    if (/DistritoIntervencoes/.test(texto)) return [];   // nenhum Distrito sob intervenção (#233)
    if (/FROM Congregacoes c/.test(texto)) return [MONTE];
    if (/FROM Areas WHERE AreaId = @a/.test(texto)) return [{ AreaId: 2, Nome: "Área Dois Teste" }];
    if (/^\s*DELETE FROM EstruturaMudancas/.test(texto)) return [];
    if (/INSERT INTO EstruturaMudancas/.test(texto)) return [{ MudancaId: 50 }];
    if (/FROM EstruturaMudancas WITH \(UPDLOCK, ROWLOCK\) WHERE MudancaId = @id AND AplicadaEm IS NULL/.test(texto)) return [{ MudancaId: 50 }];
    if (/WHERE AplicadaEm IS NULL AND Em <= @hoje/.test(texto)) return fila;
    if (/DECLARE @movidos/.test(texto)) return [{ Pessoas: 4, Membros: 3, Pontos: 1, Cargos: 1, Acessos: 1, Transferencias: 0, Pedidos: 0, Cultos: 0, Bairros: 0 }];
    if (/UPDATE SessoesAtivas/.test(texto)) return [{ SessaoId: "00000000-0000-0000-0000-000000000001" }];
    return [];
  };
}
const GERAL = { membroId: 900001, sid: "00000000-0000-0000-0000-000000000009" };
const semNadaAberto = () => transacoes.filter((t) => t.estado === "aberta");

beforeEach(() => { transacoes.length = 0; recusas.length = 0; responder = bancoDeMentira(); });

describe("o rollback recusado nunca deixa a transação aberta (desfazerTransacao, shared/db.js)", () => {
  test("rollback normal: a conexão continua no pool (nada é fechado)", async () => {
    const t = new Transaction(pool); await t.begin();
    const conexao = t._acquiredConnection;
    await desfazer(t);
    expect(t.estado).toBe("rollback");
    expect(conexao.close).not.toHaveBeenCalled();
  });

  test("rollback recusado (um pedido ainda em curso): a conexão é fechada (o banco desfaz) e volta ao pool, que a descarta", async () => {
    const t = new Transaction(pool); await t.begin();
    const conexao = t._acquiredConnection;
    const solto = new Request(t).query("SELECT 1");   // o pedido que ainda está em curso
    await expect(desfazer(t)).resolves.toBeUndefined();
    expect(conexao.close).toHaveBeenCalledTimes(1);
    expect(pool.release).toHaveBeenCalledWith(conexao);
    expect(t.estado).toBe("descartada");
    await solto;
  });

  test("a transação que o banco já desfez (sem conexão presa): nada a fechar e nenhum erro", async () => {
    const t = new Transaction(pool);
    t.rollback = async () => { throw Object.assign(new Error("Transaction has been aborted."), { code: "EABORT" }); };
    await expect(desfazer(t)).resolves.toBeUndefined();
  });

  test.each([["estruturaMapaDb", () => naTransacaoDoMapa], ["estruturaAgendaDb", () => naTransacaoDaAgenda]])(
    "o naTransacao do %s: o erro sobe e a transação não fica aberta, mesmo com um pedido ainda em curso", async (_, fn) => {
      const falha = new Error("falhou no meio");
      await expect(fn()(pool, async (t) => { new Request(t).query("SELECT 1"); throw falha; })).rejects.toBe(falha);
      expect(semNadaAberto()).toEqual([]);
    });
});

describe("a Estrutura: nenhum pedido em paralelo na mesma transação", () => {
  test("mudar de área com a data de hoje: vale na hora, o commit acontece e nada fica aberto", async () => {
    const r = await mudancas.marcarMudanca(pool, GERAL, "7", { areaId: 2, desde: HOJE, senha: "senha-de-mentira" }, HOJE);
    expect(recusas).toEqual([]);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ sucesso: true, aplicada: true, area: "Área Dois Teste" });
    expect(semNadaAberto()).toEqual([]);
    expect(transacoes.map((t) => t.estado)).toEqual(["commit"]);
  });

  test("fechar e juntar com a data de hoje: vale na hora, o commit acontece e nada fica aberto", async () => {
    const r = await mudancas.marcarFechamento(pool, GERAL, "7", { recebeId: 8, em: HOJE, senha: "senha-de-mentira" }, HOJE);
    expect(recusas).toEqual([]);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ sucesso: true, aplicada: true, pessoas: 4, membros: 3 });
    expect(semNadaAberto()).toEqual([]);
  });

  test("a rotina das 7h: a mudança de área e o fechamento marcados para hoje valem, sem falha e sem transação aberta", async () => {
    responder = bancoDeMentira({ fila: [
      { MudancaId: 50, Tipo: "AREA", CongregacaoId: 7, AreaDeId: 1, AreaId: 2, RecebeId: null, Em: HOJE, PorMembroId: 900001 },
      { MudancaId: 51, Tipo: "FECHAR", CongregacaoId: 7, AreaDeId: 1, AreaId: null, RecebeId: 8, Em: HOJE, PorMembroId: 900001 }] });
    const resumo = await mudancas.aplicarMudancas(pool, HOJE);
    expect(recusas).toEqual([]);
    expect(resumo).toMatchObject({ areas: 1, fechadas: 1, falhas: 0 });
    expect(semNadaAberto()).toEqual([]);
  });
});
