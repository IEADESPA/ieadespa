// O APARELHO LEMBRADO (login novo, issue #120, 03/12/2026): shared/aparelhoLembrado.js e o que mudou em auth.js para ele.
// O banco é simulado pelo TEXTO da consulta. O que importa aqui:
//  - o cookie só do servidor (HttpOnly, Secure, SameSite=Strict, só /api/auth, 30 dias) e a leitura dele que recusa lixo;
//  - no banco, só o hash do segredo (nunca o segredo);
//  - renovar: o segredo certo troca por outro (rotação); o anterior vale 1 minuto (duas abas); o anterior usado depois disso ENCERRA o aparelho (roubo);
//    sessão encerrada, vencida ou não lembrada não renova;
//  - derrubar as sessões de uma pessoa (cargo, saída do rol, senha) alcança também o aparelho lembrado antigo, não só as sessões das últimas 13 h.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-o-aparelho-0123456789";

let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [0] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  return { getPool: async () => ({ request: () => novaRequisicao() }), sql: new Proxy({}, { get: () => () => undefined }) };
});

const crypto = require("crypto");
const auth = require("../auth");
const aparelho = require("../aparelhoLembrado");
const { getPool, sql } = require("../db");

const SID = "11111111-2222-3333-4444-555555555555";
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter((c) => padrao.test(c.sql));
const sha = (s) => crypto.createHash("sha256").update(s).digest();
const daqui = (ms) => new Date(Date.now() + ms);
const reqCom = (cookie) => ({ headers: cookie ? { cookie } : {} });

beforeEach(() => { mockRegras = []; mockConsultas = []; auth._reiniciarRevogacoes(); });

describe("o cookie", () => {
  test("só o servidor lê, só no /api/auth, 30 dias, e não passa para outro site", () => {
    const c = aparelho.cookieDoAparelho(SID, "abc");
    expect(c).toMatch(/^ieadespa_aparelho=11111111-2222-3333-4444-555555555555\.abc;/);
    for (const parte of ["Path=/api/auth", "HttpOnly", "Secure", "SameSite=Strict", "Max-Age=2592000"]) expect(c).toContain(parte);
    expect(aparelho.cookieApagado()).toMatch(/^ieadespa_aparelho=; .*Max-Age=0/);
  });
  test("a leitura acha o cookie entre outros e recusa o que não tem a forma certa", () => {
    const seg = aparelho.novoSegredo();
    expect(seg).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(aparelho.lerCookie(reqCom(`a=1; ieadespa_aparelho=${SID}.${seg}; b=2`))).toEqual({ sid: SID, segredo: seg });
    for (const lixo of [undefined, "", "ieadespa_aparelho=", `ieadespa_aparelho=${SID}`, `ieadespa_aparelho=nao-e-guid.${seg}`,
      `ieadespa_aparelho=${SID}.curto`, `ieadespa_aparelho=${SID}.${seg}'--`, `outro=${SID}.${seg}`]) {
      expect([lixo, aparelho.lerCookie(reqCom(lixo))]).toEqual([lixo, null]);
    }
  });
});

describe("lembrar", () => {
  test("guarda só o hash do segredo na linha da sessão e devolve o cookie", async () => {
    quando(/UPDATE SessoesAtivas SET AparelhoHash/, [{ n: 1 }]);
    const cookie = await aparelho.lembrar(await getPool(), SID);
    const seg = /ieadespa_aparelho=[^.]+\.([^;]+);/.exec(cookie)[1];
    const u = rodou(/UPDATE SessoesAtivas SET AparelhoHash/)[0];
    expect(u.inputs.sid).toBe(SID);
    expect(Buffer.compare(u.inputs.h, sha(seg))).toBe(0);
    expect(JSON.stringify(u.inputs)).not.toContain(seg);
    expect(u.sql).toMatch(/LembrarAte = DATEADD\(DAY, 30, SYSUTCDATETIME\(\)\)/);
    expect(u.sql).toMatch(/Encerrada = 0/);
  });
  test("guarda se o aparelho passou pela chave (a Geral): sem dizer, não passou", async () => {
    quando(/UPDATE SessoesAtivas SET AparelhoHash/, [{ n: 1 }]);
    await aparelho.lembrar(await getPool(), SID, { comChave: true });
    await aparelho.lembrar(await getPool(), SID);
    const u = rodou(/UPDATE SessoesAtivas SET AparelhoHash/);
    expect(u.map((x) => x.inputs.chave)).toEqual([true, false]);
    expect(u[0].sql).toMatch(/LembradoComChave = @chave/);
  });
  test("sessão que já não está aberta: não lembra", async () => {
    quando(/UPDATE SessoesAtivas SET AparelhoHash/, []);
    expect(await aparelho.lembrar(await getPool(), SID)).toBeNull();
  });
});

describe("renovar", () => {
  const seg = "A".repeat(43);
  const linha = (extra = {}) => [{ MembroId: 20, Encerrada: false, AparelhoHash: sha(seg), AparelhoAnteriorHash: null, AparelhoAnteriorAte: null, LembrarAte: daqui(86400000), ...extra }];

  test("o segredo certo: troca por um novo (rotação), empurra os 30 dias e devolve o cookie novo", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linha());
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    const r = await aparelho.renovar(await getPool(), { sid: SID, segredo: seg });
    expect(r).toMatchObject({ ok: true, membroId: 20, sid: SID });
    const novo = /ieadespa_aparelho=[^.]+\.([^;]+);/.exec(r.cookie)[1];
    expect(novo).not.toBe(seg);
    const u = rodou(/SET AparelhoAnteriorHash = AparelhoHash/)[0];
    expect(Buffer.compare(u.inputs.novo, sha(novo))).toBe(0);
    expect(Buffer.compare(u.inputs.atual, sha(seg))).toBe(0);
    expect(u.sql).toMatch(/AparelhoAnteriorAte = DATEADD\(SECOND, 60, SYSUTCDATETIME\(\)\)/);
    expect(u.sql).toMatch(/WHERE SessaoId = @sid AND AparelhoHash = @atual AND Encerrada = 0/);
  });
  test("duas abas ao mesmo tempo: a que perdeu a corrida renova sem trocar o cookie", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linha());
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, []);
    expect(await aparelho.renovar(await getPool(), { sid: SID, segredo: seg })).toEqual({ ok: true, membroId: 20, sid: SID, cookie: null, comChave: false });
  });
  test("o segredo anterior dentro do minuto: renova sem trocar", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linha({ AparelhoHash: sha("B".repeat(43)), AparelhoAnteriorHash: sha(seg), AparelhoAnteriorAte: daqui(30000) }));
    expect(await aparelho.renovar(await getPool(), { sid: SID, segredo: seg })).toEqual({ ok: true, membroId: 20, sid: SID, cookie: null, comChave: false });
    expect(rodou(/Encerrada = 1/)).toHaveLength(0);
  });
  test("o segredo de agora DENTRO do minuto da última troca: renova sem trocar de novo (três abas não viram \"cookie copiado\")", async () => {
    // A(k0) trocou para k1 há 20 s; C chega com k1: sem a 2ª troca, o k0 continua valendo o minuto, e a aba B (k0, atrasada) não derruba a sessão
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linha({ AparelhoAnteriorHash: sha("Z".repeat(43)), AparelhoAnteriorAte: daqui(40000) }));
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    expect(await aparelho.renovar(await getPool(), { sid: SID, segredo: seg })).toEqual({ ok: true, membroId: 20, sid: SID, cookie: null, comChave: false });
    expect(rodou(/SET AparelhoAnteriorHash = AparelhoHash/)).toHaveLength(0);
    expect(rodou(/Encerrada = 1/)).toHaveLength(0);
  });
  test("a troca só acontece com o minuto da anterior já vencido (a corrida entre duas abas também respeita)", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linha({ AparelhoAnteriorHash: sha("Z".repeat(43)), AparelhoAnteriorAte: daqui(-5000) }));
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    expect((await aparelho.renovar(await getPool(), { sid: SID, segredo: seg })).cookie).toMatch(/ieadespa_aparelho=/);
    expect(rodou(/SET AparelhoAnteriorHash = AparelhoHash/)[0].sql).toMatch(/AparelhoAnteriorAte IS NULL OR AparelhoAnteriorAte <= SYSUTCDATETIME\(\)/);
  });
  test("devolve se o aparelho passou pela chave", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linha({ LembradoComChave: true }));
    quando(/SET AparelhoAnteriorHash = AparelhoHash/, [{ n: 1 }]);
    expect(await aparelho.renovar(await getPool(), { sid: SID, segredo: seg })).toMatchObject({ ok: true, comChave: true });
    expect(rodou(/FROM SessoesAtivas WHERE SessaoId = @sid/)[0].sql).toMatch(/LembradoComChave/);
  });
  test("o segredo anterior DEPOIS do minuto é cópia (roubo): encerra o aparelho e a sessão", async () => {
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linha({ AparelhoHash: sha("B".repeat(43)), AparelhoAnteriorHash: sha(seg), AparelhoAnteriorAte: daqui(-1000) }));
    const r = await aparelho.renovar(await getPool(), { sid: SID, segredo: seg });
    expect(r).toEqual({ ok: false, roubo: true, membroId: 20, segredo: "ANTERIOR" });
    expect(rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)).toHaveLength(1);
    expect(auth.sessaoRevogada(SID)).toBe(true);
  });
  test("segredo que esta sessão lembrada nunca teve (quem copiou já renovou duas vezes): também é cópia — encerra o aparelho e a sessão", async () => {
    // k0 copiado; quem copiou renovou k0 -> k1 -> k2: o atual é k2 e o anterior é k1; o dono volta com k0
    quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, linha({ AparelhoHash: sha("K".repeat(43)), AparelhoAnteriorHash: sha("J".repeat(43)), AparelhoAnteriorAte: daqui(-5000) }));
    const r = await aparelho.renovar(await getPool(), { sid: SID, segredo: seg });
    expect(r).toEqual({ ok: false, roubo: true, membroId: 20, segredo: "DESCONHECIDO" });
    expect(rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)).toHaveLength(1);
    expect(auth.sessaoRevogada(SID)).toBe(true);
  });
  test("o segredo de outra sessão, ou a sessão que não é lembrada: só recusa (a sessão viva de ninguém cai pelo id)", async () => {
    for (const l of [linha({ LembrarAte: null }), linha({ Encerrada: true }), []]) {
      mockRegras = []; mockConsultas = [];
      quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, l);
      expect(await aparelho.renovar(await getPool(), { sid: SID, segredo: "C".repeat(43) })).toEqual({ ok: false });
      expect(rodou(/Encerrada = 1/)).toHaveLength(0);
    }
  });
  test("encerrada, vencida, não lembrada ou inexistente: não renova", async () => {
    for (const l of [linha({ Encerrada: true }), linha({ LembrarAte: daqui(-1000) }), linha({ LembrarAte: null, AparelhoHash: null }), []]) {
      mockRegras = [];
      quando(/FROM SessoesAtivas WHERE SessaoId = @sid/, l);
      expect(await aparelho.renovar(await getPool(), { sid: SID, segredo: seg })).toEqual({ ok: false });
    }
    expect(await aparelho.renovar(await getPool(), null)).toEqual({ ok: false });
  });
});

describe("derrubar as sessões alcança o aparelho lembrado antigo", () => {
  test("de uma pessoa e de todo mundo", async () => {
    await auth.revogarSessoesDoMembro(await getPool(), sql, 20);
    await auth.revogarTodasAsSessoes(await getPool(), sql);
    for (const c of rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)) {
      expect(c.sql).toMatch(/OR LembrarAte > SYSUTCDATETIME\(\)/);
    }
    expect(rodou(/UPDATE SessoesAtivas SET Encerrada = 1/)).toHaveLength(2);
  });
});
