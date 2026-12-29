// A issue #200 (item 3; o M2 do portão do PR #199, 17/12/2026): o `desfazerTransacao` (shared/transacao.js) usa dois campos internos do driver, a
// conexão da transação (`_acquiredConnection`) e o pool (`parent.release`). Os outros testes imitam o driver e repetem esses nomes: numa
// atualização do `mssql` que mude o campo, o `desfazerTransacao` acharia `undefined`, voltaria calado e a transação recusada ficaria aberta de
// novo (a #197), com os testes verdes. Aqui as classes são as DE VERDADE (mssql: Transaction, Request, ConnectionPool; o pool do tarn); só o fio é
// de mentira: a Connection do tedious é trocada por uma que imita o servidor no que importa (uma transação por conexão, um pedido que demora, e
// fechar a conexão desfaz a transação aberta, como o banco faz). Base: a sonda do revisor do portão do #199.
const ATRASO_MS = 40;

const mockConexoes = [];
const mockFio = { falhaDoPedido: null };
jest.mock("tedious", () => {
  const { EventEmitter } = require("events");
  class ConexaoDeMentira extends EventEmitter {
    constructor(config) {
      super();
      this.config = config; this.id = mockConexoes.length + 1; this.closed = false; this.txAberta = false; this.request = null;
      this.desfeitaPeloFechamento = false;
      this.STATE = { LOGGED_IN: { name: "LoggedIn" }, FINAL: { name: "Final" } }; this.state = this.STATE.LOGGED_IN;
      mockConexoes.push(this);
    }
    connect(cb) { setImmediate(() => { if (cb) cb(null); this.emit("connect"); }); }
    beginTransaction(cb) { setImmediate(() => { this.txAberta = true; cb(null); }); }
    commitTransaction(cb) { setImmediate(() => { this.txAberta = false; cb(null); }); }
    rollbackTransaction(cb) { setImmediate(() => { this.txAberta = false; cb(null); }); }
    _fazer(req) {
      const texto = req.sqlTextOrProcedure || "";
      if (this.closed) { process.nextTick(() => req.callback(Object.assign(new Error("Requests can only be made in the LoggedIn state"), { code: "EINVALIDSTATE" }))); return; }
      this.request = req;
      // o "SELECT 1;" é a validação do pool: responde na hora
      this.relogio = setTimeout(() => {
        if (this.request !== req) return;
        this.request = null;
        req.callback((mockFio.falhaDoPedido && mockFio.falhaDoPedido(texto, this)) || null, 0, []);
      }, /SELECT 1;/.test(texto) ? 1 : 40);
    }
    execSql(req) { this._fazer(req); }
    execSqlBatch(req) { this._fazer(req); }
    callProcedure(req) { this._fazer(req); }
    cancel() {}
    reset(cb) { setImmediate(cb); }
    close() {
      if (this.closed) return;
      this.closed = true; this.state = this.STATE.FINAL;
      if (this.txAberta) { this.txAberta = false; this.desfeitaPeloFechamento = true; }   // o banco desfaz a transação da conexão que caiu
      const r = this.request; this.request = null; clearTimeout(this.relogio);
      this.emit("end");
      if (r) r.callback(Object.assign(new Error("Connection closed before request completed."), { code: "ECLOSE" }));
    }
  }
  return { ...jest.requireActual("tedious"), Connection: ConexaoDeMentira };
});

const sql = require("mssql");
const { desfazerTransacao, fecharTransacao } = require("../transacao");

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const pools = [];
async function novoPool() {
  mockConexoes.length = 0;
  const pool = new sql.ConnectionPool({ server: "servidor-de-mentira", user: "u", password: "p", database: "d", pool: { max: 3, min: 0 }, options: { encrypt: false } });
  await pool.connect();
  pools.push(pool);
  return pool;
}
// a conexão 1 é a de prova do pool.connect(), que o próprio mssql fecha
const abertas = () => mockConexoes.filter((c) => c.txAberta && !c.closed).map((c) => c.id);
const fechadas = () => mockConexoes.filter((c) => c.closed && c.id !== 1).map((c) => c.id);

// o jeito das transações da API: no erro, o desfazer; o erro de verdade sobe
async function naTransacao(pool, fazer, desfazer) {
  const t = new sql.Transaction(pool);
  await t.begin();
  try {
    const r = await fazer(t);
    await t.commit();
    return r;
  } catch (e) {
    await desfazer(t);
    throw e;
  }
}
const emParalelo = (t) => Promise.all([new sql.Request(t).query("SELECT a"), new sql.Request(t).query("SELECT b")]);
const engolido = async (t) => { try { await t.rollback(); } catch (_) { /* o padrão de antes da #197 */ } };

afterEach(async () => {
  mockFio.falhaDoPedido = null;
  // sem esperar: no controle (o padrão de antes) a conexão presa nunca volta, e o fechar do pool esperaria para sempre
  while (pools.length) pools.pop().close().catch(() => {});
  await espera(ATRASO_MS * 2);
});

test("o driver guarda a conexão da transação onde o desfazerTransacao procura (_acquiredConnection) e o pool solta pelo parent.release", async () => {
  const pool = await novoPool();
  const t = new sql.Transaction(pool);
  await t.begin();
  const conexao = mockConexoes.find((c) => c.txAberta);
  expect(conexao).toBeDefined();
  expect(t._acquiredConnection).toBe(conexao);
  expect(t.parent).toBe(pool);
  expect(typeof t.parent.release).toBe("function");
  await t.commit();
  expect(t._acquiredConnection).toBeFalsy();
});

test("controle: com o rollback engolido, o 2º pedido em paralelo deixa a transação ABERTA e a conexão presa (a #197)", async () => {
  const pool = await novoPool();
  await expect(naTransacao(pool, emParalelo, engolido)).rejects.toMatchObject({ code: "EREQINPROG" });
  await espera(ATRASO_MS * 3);
  expect(abertas()).toHaveLength(1);
  expect(pool.pool.numUsed()).toBe(1);
});

test("o rollback recusado (EREQINPROG): o desfazerTransacao fecha a conexão (o banco desfaz) e a devolve ao pool, que nunca mais a entrega", async () => {
  const pool = await novoPool();
  await expect(naTransacao(pool, emParalelo, desfazerTransacao)).rejects.toMatchObject({ code: "EREQINPROG" });
  await espera(ATRASO_MS * 3);
  expect(abertas()).toEqual([]);
  expect(pool.pool.numUsed()).toBe(0);
  expect(mockConexoes.some((c) => c.desfeitaPeloFechamento)).toBe(true);
  // o pool continua servindo, sem entregar a conexão fechada
  const usadas = new Set();
  for (let i = 0; i < 4; i += 1) {
    await naTransacao(pool, async (t) => { usadas.add(t._acquiredConnection.id); await new sql.Request(t).query("SELECT c"); }, desfazerTransacao);
  }
  expect([...usadas].filter((id) => fechadas().includes(id))).toEqual([]);
  expect(pool.pool.numUsed()).toBe(0);
});

test("o erro comum, sem pedido em curso: rollback de verdade, nenhuma conexão fechada à toa", async () => {
  const pool = await novoPool();
  await expect(naTransacao(pool, async (t) => { await new sql.Request(t).query("SELECT x"); throw new Error("erro comum"); }, desfazerTransacao))
    .rejects.toThrow("erro comum");
  expect(abertas()).toEqual([]);
  expect(fechadas()).toEqual([]);
  expect(pool.pool.numUsed()).toBe(0);
});

test("o banco já desfez sozinho (XACT_ABORT): o driver soltou a conexão; o desfazerTransacao não a fecha nem a solta de novo", async () => {
  const pool = await novoPool();
  mockFio.falhaDoPedido = (texto, con) => {
    if (!/SELECT quebra/.test(texto)) return null;
    con.txAberta = false; con.emit("rollbackTransaction");
    return Object.assign(new Error("Violation of UNIQUE KEY constraint"), { number: 2627 });
  };
  await expect(naTransacao(pool, (t) => new sql.Request(t).query("SELECT quebra"), desfazerTransacao)).rejects.toThrow(/UNIQUE KEY/);
  expect(abertas()).toEqual([]);
  expect(fechadas()).toEqual([]);
  expect(pool.pool.numUsed()).toBe(0);
  // a conexão devolvida pelo driver não fica em dois lugares: três transações ao mesmo tempo, três conexões
  mockFio.falhaDoPedido = null;
  const ids = new Set();
  await Promise.all([1, 2, 3].map(() => naTransacao(pool, async (t) => { ids.add(t._acquiredConnection.id); await new sql.Request(t).query("SELECT y"); }, desfazerTransacao)));
  expect(ids.size).toBe(3);
});

// O fecharTransacao(t, ok) (os módulos que fecham a transação num lugar só): com ok, o commit; sem, o desfazerTransacao. Antes, 14 módulos engoliam
// também a falha do COMMIT: o commit recusado (um pedido ainda em curso) deixava a transação aberta, e a tela dizia "gravado" sem ter gravado.
const fecharAntigo = async (t, ok) => { try { if (ok) await t.commit(); else await t.rollback(); } catch (_) { /* o padrão de antes da #200 */ } };
async function comPedidoSolto(pool) {
  const t = new sql.Transaction(pool);
  await t.begin();
  new sql.Request(t).query("SELECT solto").catch(() => {});
  await espera(5);
  return t;
}

test("controle: o fechar de antes engolia o commit recusado — a transação ficava ABERTA e ninguém sabia", async () => {
  const pool = await novoPool();
  await expect(fecharAntigo(await comPedidoSolto(pool), true)).resolves.toBeUndefined();
  await espera(ATRASO_MS * 3);
  expect(abertas()).toHaveLength(1);
  expect(pool.pool.numUsed()).toBe(1);
});

test("o fecharTransacao com ok: o commit recusado desfaz a transação e o erro sobe (nunca 'gravado' sem gravar)", async () => {
  const pool = await novoPool();
  await expect(fecharTransacao(await comPedidoSolto(pool), true)).rejects.toMatchObject({ code: "EREQINPROG" });
  await espera(ATRASO_MS * 3);
  expect(abertas()).toEqual([]);
  expect(pool.pool.numUsed()).toBe(0);
});

test("o fecharTransacao sem ok desfaz com o rollback de verdade; com ok grava; nenhuma conexão fechada à toa", async () => {
  const pool = await novoPool();
  const t1 = new sql.Transaction(pool);
  await t1.begin();
  await new sql.Request(t1).query("SELECT a");
  await fecharTransacao(t1, false);
  const t2 = new sql.Transaction(pool);
  await t2.begin();
  await new sql.Request(t2).query("SELECT b");
  await fecharTransacao(t2, true);
  expect(abertas()).toEqual([]);
  expect(fechadas()).toEqual([]);
  expect(pool.pool.numUsed()).toBe(0);
});

test("o emTransacao (shared/transacaoCurta.js): o commit recusado desfaz a transação e o erro sobe", async () => {
  const { emTransacao } = require("../transacaoCurta");
  const pool = await novoPool();
  await expect(emTransacao(pool, async ({ rq }) => { rq().query("SELECT solto").catch(() => {}); await espera(5); return { feito: true }; }))
    .rejects.toMatchObject({ code: "EREQINPROG" });
  await espera(ATRASO_MS * 3);
  expect(abertas()).toEqual([]);
  expect(pool.pool.numUsed()).toBe(0);
});

// A issue #200, item 5: a sessão derrubada DENTRO de uma transação (cargo, vacância, PIN, mudança de área, fechar congregação...) era marcada na memória
// desta instância antes do commit. Desfeita a transação, a pessoa caía mesmo assim por até 60 s (a marca local) e a tela a mandava entrar de novo.
// Agora o auth.js marca só quando a transação grava: o pedido do mssql guarda a transação em `parent`, e ela avisa "commit" só no commit que gravou.
// Aqui só a consulta é de mentira (devolve a sessão que o UPDATE derrubaria); o pedido, a transação e o pool são os do mssql de verdade.
describe("auth.js: a sessão derrubada na transação só cai depois do commit (a #200, item 5)", () => {
  const auth = require("../auth");
  const SID = "bbbbbbbb-0000-0000-0000-0000000000";
  let n = 0;
  const novoSid = () => SID + String(++n).padStart(2, "0");
  // o executor das transações da API ({ request }), com o pedido de verdade e só a resposta do banco imitada
  const executor = (dono, sid) => ({ request: () => { const p = new sql.Request(dono); p.query = async () => ({ recordset: [{ SessaoId: sid }] }); return p; } });
  beforeEach(() => auth._reiniciarRevogacoes());

  test("o pedido feito na transação guarda a transação em `parent`; o feito no pool guarda o pool", async () => {
    const pool = await novoPool();
    const t = new sql.Transaction(pool);
    await t.begin();
    expect(new sql.Request(t).parent).toBe(t);
    expect(new sql.Request(pool).parent).toBe(pool);
    await t.commit();
  });

  test("fora da transação (o pool), a sessão cai na hora, como antes", async () => {
    const pool = await novoPool();
    const sid = novoSid();
    expect(await auth.revogarSessoesDoMembro(executor(pool, sid), sql, 9)).toBe(1);
    expect(auth.sessaoRevogada(sid)).toBe(true);
  });

  test("na transação desfeita, ninguém cai; na que gravou, cai no commit", async () => {
    const pool = await novoPool();
    const desfeita = novoSid();
    const t1 = new sql.Transaction(pool);
    await t1.begin();
    expect(await auth.revogarSessoesDoMembro(executor(t1, desfeita), sql, 9)).toBe(1);
    expect(auth.sessaoRevogada(desfeita)).toBe(false);
    await desfazerTransacao(t1);
    expect(auth.sessaoRevogada(desfeita)).toBe(false);

    const [a, b, c] = [novoSid(), novoSid(), novoSid()];
    const t2 = new sql.Transaction(pool);
    await t2.begin();
    await auth.revogarSessoesDoMembro(executor(t2, a), sql, 9);
    await auth.revogarSessoesDosMembros(executor(t2, b), sql, [9, 10]);
    await auth.revogarTodasAsSessoes(executor(t2, c), sql, {});
    expect([a, b, c].map(auth.sessaoRevogada)).toEqual([false, false, false]);
    await fecharTransacao(t2, true);
    expect([a, b, c].map(auth.sessaoRevogada)).toEqual([true, true, true]);
  });

  test("o commit recusado (um pedido em curso) desfaz: ninguém cai", async () => {
    const pool = await novoPool();
    const sid = novoSid();
    const t = await comPedidoSolto(pool);
    await auth.revogarSessoesDoMembro(executor(t, sid), sql, 9);
    await expect(fecharTransacao(t, true)).rejects.toMatchObject({ code: "EREQINPROG" });
    expect(auth.sessaoRevogada(sid)).toBe(false);
  });

  test("muitas pessoas na mesma transação: um aviso só na transação (sem o alerta de vazamento do EventEmitter)", async () => {
    const pool = await novoPool();
    const t = new sql.Transaction(pool);
    await t.begin();
    const sids = Array.from({ length: 15 }, novoSid);
    for (const sid of sids) await auth.revogarSessoesDoMembro(executor(t, sid), sql, 9);
    expect(t.listenerCount("commit")).toBeLessThanOrEqual(1);
    await fecharTransacao(t, true);
    expect(sids.every(auth.sessaoRevogada)).toBe(true);
  });
});
