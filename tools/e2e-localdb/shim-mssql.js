// shim-mssql.js — troca o módulo "mssql" por uma ponte para o SQL Server LocalDB (PowerShell + System.Data.SqlClient). Uso: node -r ./shim-mssql.js script.js
// Descartável: não vai para o repositório. O driver Node não conecta no LocalDB (sem TCP) e o msnodesqlv8 não tem binário para esta versão do Node.
const Module = require("module");
const path = require("path");
const { spawn } = require("child_process");
const readline = require("readline");
const { EventEmitter } = require("events");

const PS1 = path.join(__dirname, "ponte.ps1");
let ponte = null;
// A cadeia de conexão padrão é a do LocalDB "psc7" (banco ieadespa_local); outra instância: defina E2E_CS antes de rodar.
if (!process.env.E2E_CS) process.env.E2E_CS = "Server=(localdb)\\psc7;Database=ieadespa_local;Integrated Security=true;Connect Timeout=30";

class Ponte {
  constructor() {
    this.seq = 0;
    this.pendentes = new Map();
    this.pronto = new Promise((resolve, reject) => { this._ok = resolve; this._falha = reject; });
    this.proc = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", PS1], { env: process.env, stdio: ["pipe", "pipe", "pipe"] });
    this.proc.stderr.on("data", (d) => { if (process.env.E2E_VERBOSO) process.stderr.write(`[ponte] ${d}`); });
    this.proc.on("exit", (codigo) => { for (const p of this.pendentes.values()) p.reject(new Error(`ponte encerrada (${codigo})`)); this._falha(new Error(`ponte encerrada (${codigo})`)); });
    const rl = readline.createInterface({ input: this.proc.stdout });
    rl.on("line", (linha) => {
      let msg;
      try { msg = JSON.parse(linha); } catch { if (process.env.E2E_VERBOSO) console.error("[ponte] linha ilegível:", linha.slice(0, 200)); return; }
      if (msg.pronto) { this._ok(); return; }
      const p = this.pendentes.get(msg.id);
      if (p) { this.pendentes.delete(msg.id); p.resolve(msg); }
    });
  }
  async enviar(pedido) {
    await this.pronto;
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pendentes.set(id, { resolve, reject });
      this.proc.stdin.write(JSON.stringify({ id, ...pedido }) + "\n");
    });
  }
  encerrar() { try { this.proc.stdin.end(); this.proc.kill(); } catch { /* já morreu */ } }
}
function obterPonte() { if (!ponte) ponte = new Ponte(); return ponte; }

// Tipos: sql.Int, sql.NVarChar(30), sql.Decimal(10, 2)...
const TIPOS = {};
const tipo = (nome) => {
  if (!TIPOS[nome]) { const f = (...args) => ({ __tipo: nome, args }); f.__tipo = nome; f.args = []; TIPOS[nome] = f; }
  return TIPOS[nome];
};
const normalizarTipo = (t) => ({ nome: t.__tipo, args: t.args || [] });

function paraValor(valor, nomeTipo) {
  if (valor === undefined || valor === null) return null;
  if (nomeTipo === "Date" || nomeTipo === "DateTime" || nomeTipo === "DateTime2") return valor instanceof Date ? valor.toISOString() : String(valor);
  if (nomeTipo === "Bit") return valor === true || valor === 1 || valor === "1" || valor === "true";
  // o Decimal como o driver da produção (tedious, data-types/decimal.js: parseFloat): o texto mal formado ("-2450.-50") grava o que se lê até o
  // caractere estranho (−2.450), em vez de virar NaN e dar erro. Assim o e2e mostra o MESMO defeito que a produção mostraria (o C1 do portão de 10/12/2026)
  if (nomeTipo === "Decimal") return parseFloat(valor);
  if (nomeTipo === "VarBinary") return Buffer.from(valor).toString("base64");   // a ponte devolve em bytes (FromBase64String)
  if (nomeTipo === "Int" || nomeTipo === "SmallInt" || nomeTipo === "TinyInt" || nomeTipo === "BigInt" || nomeTipo === "Float") return Number(valor);
  return String(valor);
}

class ErroSql extends Error { constructor(m, numero, codigo) { super(m); this.number = numero; this.code = codigo || "EREQUEST"; this.name = "RequestError"; } }

// O relógio dos roteiros (relogio.js, a issue #152) vale também para o banco: o servidor compara o "hoje" do Node com o que o banco carimba (o
// RegistradoEm, pelo DEFAULT). Com E2E_RELOGIO_DESVIO (ms), o texto de cada consulta leva a hora do banco ao mesmo dia, e os DEFAULTs com
// sysutcdatetime() passam a perguntar a hora à dbo.E2E_Agora(), que soma o desvio guardado na dbo.E2E_Relogio. O banco do roteiro é restaurado a
// cada chamada do rodar.sh: nada disso fica na base. Sem o desvio, nada muda.
const RELOGIO_SQL = /\b(SYSUTCDATETIME|SYSDATETIME|GETUTCDATE|GETDATE)\s*\(\s*\)/gi;
// O DEFAULT criado com o relógio já desviado (a migração que o roteiro aplica depois do relogio.fixar) também pergunta à dbo.E2E_Agora(): com o
// desvio daquela hora escrito nele, a mudança seguinte do relógio o somaria de novo (a issue #181: +63 dias em FinContadorEntregas.RegistradoEm).
const DEFAULT_SQL = /(\bDEFAULT\s*\(?\s*)SYSUTCDATETIME\s*\(\s*\)/gi;
const desvioMs = () => Number(process.env.E2E_RELOGIO_DESVIO) || 0;
function noRelogio(texto) {
  const ms = desvioMs();
  return ms ? texto.replace(DEFAULT_SQL, "$1dbo.E2E_Agora()")
    .replace(RELOGIO_SQL, (m) => `DATEADD(MILLISECOND, ${ms % 1000}, DATEADD(SECOND, ${Math.trunc(ms / 1000)}, ${m}))`) : texto;
}
// vai à ponte sem passar pelo noRelogio (a função usa a hora de verdade e soma o desvio uma vez só)
const RELOGIO_NO_BANCO = `
IF OBJECT_ID(N'dbo.E2E_Relogio') IS NULL CREATE TABLE dbo.E2E_Relogio (DesvioMs BIGINT NOT NULL);
IF EXISTS (SELECT 1 FROM dbo.E2E_Relogio) UPDATE dbo.E2E_Relogio SET DesvioMs = @ms ELSE INSERT INTO dbo.E2E_Relogio (DesvioMs) VALUES (@ms);
IF OBJECT_ID(N'dbo.E2E_Agora') IS NULL EXEC(N'CREATE FUNCTION dbo.E2E_Agora() RETURNS DATETIME2 AS BEGIN
  DECLARE @d BIGINT = (SELECT TOP 1 DesvioMs FROM dbo.E2E_Relogio);
  RETURN DATEADD(MILLISECOND, @d % 1000, DATEADD(SECOND, @d / 1000, SYSUTCDATETIME())) END');
DECLARE @s NVARCHAR(MAX) = N'';
SELECT @s += N'ALTER TABLE ' + QUOTENAME(SCHEMA_NAME(t.schema_id)) + N'.' + QUOTENAME(t.name) + N' DROP CONSTRAINT ' + QUOTENAME(dc.name) + N'; ALTER TABLE '
  + QUOTENAME(SCHEMA_NAME(t.schema_id)) + N'.' + QUOTENAME(t.name) + N' ADD CONSTRAINT ' + QUOTENAME(dc.name) + N' DEFAULT '
  + REPLACE(dc.definition, N'sysutcdatetime()', N'dbo.E2E_Agora()') + N' FOR ' + QUOTENAME(c.name) + N'; '
FROM sys.default_constraints dc JOIN sys.tables t ON t.object_id = dc.parent_object_id
JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
WHERE dc.definition LIKE N'%sysutcdatetime()%';
EXEC sp_executesql @s;`;
// antes da consulta fora de transação e antes do BEGIN: o banco passa a andar com o desvio deste processo (os workers herdam o já acertado)
async function acertarRelogioDoBanco(ponte) {
  const ms = desvioMs();
  if (String(ms) === (process.env.E2E_RELOGIO_BANCO || "0")) return;
  const r = await ponte.enviar({ op: "query", sql: RELOGIO_NO_BANCO, params: [{ nome: "ms", tipo: "BigInt", valor: ms }], limiteMs: null });
  if (!r.ok) throw new ErroSql(`o relógio no banco: ${r.erro.mensagem}`, r.erro.numero);
  process.env.E2E_RELOGIO_BANCO = String(ms);
}

// overrides.requestTimeout: o limite do pedido em ms, como o do driver de verdade (mssql 12: pool.request({ requestTimeout }) e new sql.Request(t, {...})).
// A ponte cancela o comando no banco quando passa e o erro sai com o código ETIMEOUT, como o do tedious (22/11/2026, o "Quero me cadastrar" com o banco lento).
class Request {
  constructor(origem, overrides) {
    this._params = []; this._ouvintes = {}; this._ponte = obterPonte(); this._transacao = origem && origem.__transacao ? origem : null; this.parent = this._transacao || pool;
    this._limiteMs = overrides && Number.isFinite(overrides.requestTimeout) && overrides.requestTimeout > 0 ? Math.floor(overrides.requestTimeout) : null;
  }
  input(nome, a, b) {
    let t, valor;
    if (b === undefined && typeof a !== "function" && !(a && a.__tipo)) { valor = a; t = { nome: typeof a === "number" ? (Number.isInteger(a) ? "Int" : "Float") : typeof a === "boolean" ? "Bit" : a instanceof Date ? "DateTime2" : "NVarChar", args: [] }; }
    else { t = normalizarTipo(a); valor = b; }
    const p = { nome, tipo: t.nome, valor: paraValor(valor, t.nome) };
    if (t.nome === "NVarChar" || t.nome === "VarChar" || t.nome === "Char" || t.nome === "NChar" || t.nome === "VarBinary") p.tam = typeof t.args[0] === "number" ? t.args[0] : -1;
    if (t.nome === "Decimal") { p.prec = t.args[0]; p.escala = t.args[1]; }
    this._params.push(p);
    return this;
  }
  on(evento, fn) { (this._ouvintes[evento] = this._ouvintes[evento] || []).push(fn); return this; }
  // o lote solto do mssql (execSqlBatch, sem sp_executesql): a ponte manda o texto sem parâmetro, que o SQL Server também roda como lote
  async batch(texto) { return this.query(texto); }
  async query(texto) {
    if (!this._transacao) await acertarRelogioDoBanco(this._ponte);
    const tr = this._transacao;
    if (tr && tr._emCurso) throw new ErroSql("Can't acquire connection for the request. There is another request in progress.", undefined, "EREQINPROG");
    if (tr) tr._emCurso = true;
    try { return await this._consultar(texto); } finally { if (tr) tr._emCurso = false; }
  }
  async _consultar(texto) {
    const r = await this._ponte.enviar({ op: "query", sql: noRelogio(texto), params: this._params, limiteMs: this._limiteMs });
    if (!r.ok && r.erro.tempo) throw new ErroSql(`Timeout: Request failed to complete in ${this._limiteMs}ms`, 0, "ETIMEOUT");
    if (!r.ok) throw new ErroSql(r.erro.mensagem, r.erro.numero);
    for (const m of r.mensagens || []) for (const fn of this._ouvintes.info || []) fn({ message: m });
    const recordsets = r.conjuntos.map((c) => {
      const linhas = c.linhas.map((l) => {
        const o = {};
        c.colunas.forEach((nome, i) => {
          let v = l[i];
          if (v != null && c.datas.includes(i)) v = new Date(v);
          if (v != null && (c.binarios || []).includes(i)) v = Buffer.from(v, "base64");   // varbinary chega como Buffer, igual ao driver mssql
          o[nome] = v;
        });
        return o;
      });
      linhas.columns = c.colunas;
      return linhas;
    });
    return { recordset: recordsets[0] || [], recordsets, rowsAffected: r.afetadas || [] };
  }
}

// A transação como a do driver (mssql 12, lib/base/transaction.js; a issue #197): UM pedido por vez. O 2º pedido em paralelo falha na hora com
// EREQINPROG, e o commit e o rollback também, enquanto um pedido está em curso; o rollback recusado deixa a transação ABERTA na conexão (na produção,
// a conexão presa segurou as travas por mais de 1 hora). `_acquiredConnection` e `parent.release` são os do driver: fechar a conexão faz o banco
// desfazer a transação (aqui, um rollback na fila da ponte, depois do pedido em curso), e o pool descarta a conexão fechada. Como no driver, o pedido
// guarda em `parent` a transação (ou o pool) e a transação avisa "commit" só no commit que gravou: o auth.js marca a sessão derrubada só aí (a #200).
// A transação que não começou ou já fechou (commit ou rollback) recusa o commit e o rollback com ENOTBEGUN, antes do EREQINPROG, sem ir à ponte e sem
// avisar "commit", como o `_commit` e o `_rollback` do driver (a #205, o M1 do portão do #203; prova: e2e-205-simulador-transacao.js). Antes, a ponte
// respondia "ok" sem transação: o fecho dobrado passava calado, e o commit perdido de uma transação velha gravava a nova (a ponte tem uma conexão só).
class Transaction extends EventEmitter {
  constructor(pool) { super(); this.__transacao = true; this._pool = pool; this.parent = pool; this._ponte = obterPonte(); this._emCurso = false; this._acquiredConnection = null; }
  async begin() {
    await acertarRelogioDoBanco(this._ponte);
    const r = await this._ponte.enviar({ op: "begin" }); if (!r.ok) throw new ErroSql(r.erro.mensagem, r.erro.numero);
    this._acquiredConnection = { close: () => { this._acquiredConnection = null; this._ponte.enviar({ op: "rollback" }); } };
  }
  _livre(acao) {
    if (!this._acquiredConnection) throw new ErroSql("Transaction has not begun. Call begin() first.", undefined, "ENOTBEGUN");
    if (this._emCurso) throw new ErroSql(`Can't ${acao} transaction. There is a request in progress.`, undefined, "EREQINPROG");
  }
  async commit() { this._livre("commit"); const r = await this._ponte.enviar({ op: "commit" }); this._acquiredConnection = null; if (!r.ok) throw new ErroSql(r.erro.mensagem, r.erro.numero); this.emit("commit"); }
  async rollback() { this._livre("rollback"); const r = await this._ponte.enviar({ op: "rollback" }); this._acquiredConnection = null; if (!r.ok) throw new ErroSql(r.erro.mensagem, r.erro.numero); }
}

const pool = { connected: true, request: (overrides) => new Request(null, overrides), close: async () => { if (ponte) ponte.encerrar(); ponte = null; }, transaction: () => new Transaction(pool),
  release: () => {} };
const shim = new Proxy({
  connect: async () => { await obterPonte().pronto; return pool; },
  close: async () => { if (ponte) ponte.encerrar(); ponte = null; },
  Request, Transaction, MAX: -1,
  ConnectionPool: class { constructor() { return pool; } },
  __encerrar: () => { if (ponte) ponte.encerrar(); ponte = null; }
}, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : (typeof prop === "string" && /^[A-Z]/.test(prop) ? tipo(prop) : undefined)) });

const original = Module._load;
Module._load = function (pedido, ...resto) {
  if (pedido === "mssql") return shim;
  return original.call(this, pedido, ...resto);
};
module.exports = shim;
process.on("exit", () => { if (ponte) ponte.encerrar(); });
