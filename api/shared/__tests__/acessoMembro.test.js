// O ACESSO DA PESSOA (login novo, issue #120, 03/12/2026; antes, a entrada por PIN do fecho da v7.5): a porta única AuthEntrar e os freios dela, as rotas
// velhas aposentadas (MembroEntrar, MembroPin, LoginSecretaria), a SENHA PROVISÓRIA que a secretaria gera (GestaoPinMembro) e o "esqueci a senha"
// (ConfirmarCodigoAcessoMembro). O banco é simulado por TEXTO da consulta (cada teste diz o que responder a cada uma); o comportamento do bloqueio contra o
// SQL Server de verdade está no roteiro ponta a ponta. O que importa aqui: a resposta de falha é UMA só, a tentativa é reservada antes de conferir, a sessão do
// membro sem cargo não tem permissão, e o e-mail só serve ao "esqueci".
process.env.ENTRAR_FALHA_MIN_MS = "0";   // a espera da recusa (#213) tem o teste dela: entradaTempo.test.js
process.env.PEDIR_CODIGO_MS = "0";   // e o prazo do pedido do código, o dele: respostaUniforme.test.js
let mockRegras = [];
let mockConsultas = [];
let mockTransacoes = [];
jest.mock("../db", () => {
  // cada consulta guarda em que transação rodou (null = fora de transação); a transação guarda como terminou
  const novaRequisicao = (transacao) => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs }, transacao: transacao ? transacao.id : null });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [0] };
    return { recordset: [], rowsAffected: [0] };
  } }; return r; };
  class Transaction { constructor() { this.id = mockTransacoes.length + 1; this.estado = "nova"; mockTransacoes.push(this); }
    async begin() { this.estado = "aberta"; } async commit() { this.estado = "confirmada"; } async rollback() { this.estado = "desfeita"; } }
  class Request { constructor(transacao) { return novaRequisicao(transacao); } }
  return { getPool: async () => ({ request: () => novaRequisicao(null) }),
    sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
const mockEmails = [];
let mockEmailSai = true;   // enviarEmailNotificacao devolve false (sem lançar) quando o serviço não manda
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async (e) => { mockEmails.push(e); return mockEmailSai; }) }));

const auth = require("../auth");
const pin = require("../pinMembro");
const senhas = require("../senhaPessoa");
const { registrarAuditoria, registrarAuditoriaNaTransacao } = require("../auditoria");
const hEntrar = require("../../AuthEntrar/index.js");
const hEntrarVelho = require("../../MembroEntrar/index.js");
const hPin = require("../../MembroPin/index.js");
const hGestao = require("../../GestaoPinMembro/index.js");
const hConfirmar = require("../../ConfirmarCodigoAcessoMembro/index.js");
const hLogin = require("../../LoginSecretaria/index.js");

let contadorIp = 1;
const novoIp = () => `177.20.${Math.floor(contadorIp / 250)}.${(contadorIp++ % 250) + 1}`;            // cada teste vem de uma origem diferente: o limitador é por IP
const cabecalhos = (extra = {}) => ({ "x-forwarded-for": `${novoIp()}:5000, 40.70.146.136:6000`, ...extra });
async function chamar(handler, { corpo = {}, token, ip } = {}) {
  const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  await handler(context, { method: "POST", query: {}, body: corpo, headers: { ...(ip ? { "x-forwarded-for": `${ip}:1, 40.70.146.136:2` } : cabecalhos()), ...(token ? { "x-auth-token": token } : {}) } });
  return context.res;
}
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const rodou = (padrao) => mockConsultas.filter(c => padrao.test(c.sql));
const tokenDe = (membroId, extra = {}) => auth.reassinarSessao({ membroId, permissoes: [], escopoCongregacoes: [], termosPendentes: [], ...extra });

beforeEach(() => { mockRegras = []; mockConsultas = []; mockTransacoes = []; mockEmails.length = 0; mockEmailSai = true; registrarAuditoria.mockClear(); registrarAuditoriaNaTransacao.mockClear(); });

const HASH_7392 = pin.hashPin("7392", 20);
const SENHA = "Vila Nova 2026!";
const REG_SENHA = [{ SenhaHash: senhas.hashSenha(SENHA, 20), Provisoria: false, ProvisoriaExpiraEm: null }];
const FALHA = { sucesso: false, mensagem: expect.stringMatching(/^Matrícula ou senha incorreta/) };
const PROVISORIA = /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/;
const livre = { EstavaBloqueado: false, Falhas: 1, BloqueadaAgora: false };
const sessaoCriada = [{ SessaoId: "11111111-2222-3333-4444-555555555555" }];
const membroAtivo = (extra = {}) => [{ MembroId: 20, Nome: "Ana Souza", ...extra }];

describe("AuthEntrar — a porta única: a resposta igual, a tentativa reservada, os freios", () => {
  test("senha certa do membro sem cargo: sessão de MEMBRO (sem permissão, sem nível, via MEMBRO); zera o contador", async () => {
    quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membroAtivo());
    quando(/FROM SenhasPessoa/, REG_SENHA);
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    quando(/INSERT INTO SessoesAtivas/, sessaoCriada);
    const r = await chamar(hEntrar, { corpo: { matricula: "20", senha: SENHA } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, nome: "Ana Souza", matricula: 20, nivel: null, permissoes: [] });
    expect(auth.getSessao(r.body.token)).toMatchObject({ membroId: 20, permissoes: [], nivel: null, escopoCongregacoes: [], termosPendentes: [], via: "MEMBRO" });
    expect(rodou(/SET Falhas = 0, BloqueadoAte = NULL/)).toHaveLength(1);
  });
  test("a tentativa é reservada ANTES de conferir a senha, com o limite de 5", async () => {
    quando(/FROM MembroReferencia WHERE MembroId = @id/, membroAtivo());
    quando(/FROM SenhasPessoa/, REG_SENHA);
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    quando(/INSERT INTO SessoesAtivas/, sessaoCriada);
    await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    const ordem = mockConsultas.map(c => (/UPDATE t SET\s+Falhas = CASE/.test(c.sql) ? "reserva" : /SET Falhas = 0/.test(c.sql) ? "zera" : /INSERT INTO SessoesAtivas/.test(c.sql) ? "sessao" : "outra"));
    expect(ordem.indexOf("reserva")).toBeGreaterThanOrEqual(0);
    expect(ordem.indexOf("reserva")).toBeLessThan(ordem.indexOf("zera"));
    expect(ordem.indexOf("zera")).toBeLessThan(ordem.indexOf("sessao"));
    expect(rodou(/UPDATE t SET\s+Falhas = CASE/)[0].inputs).toMatchObject({ m: 20, c: "SENHA", lim: 5 });
  });
  test("senha errada, matrícula inexistente, pessoa sem credencial nenhuma e pessoa bloqueada: a MESMA resposta", async () => {
    const respostas = [];
    quando(/FROM MembroReferencia WHERE MembroId = @id/, membroAtivo());
    quando(/FROM SenhasPessoa/, REG_SENHA);
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    respostas.push((await chamar(hEntrar, { corpo: { matricula: 20, senha: "senha errada 0000" } })).body);
    mockRegras = [];
    quando(/FROM MembroReferencia WHERE MembroId = @id/, membroAtivo());
    quando(/FROM SenhasPessoa/, REG_SENHA);
    quando(/UPDATE t SET\s+Falhas = CASE/, [{ EstavaBloqueado: true, Falhas: 5, BloqueadaAgora: true }]);
    respostas.push((await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } })).body);         // bloqueada, com a senha certa
    mockRegras = [];
    quando(/FROM MembroReferencia WHERE MembroId = @id/, membroAtivo());
    respostas.push((await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } })).body);         // sem senha, sem PIN, sem cargo
    mockRegras = [];
    respostas.push((await chamar(hEntrar, { corpo: { matricula: 99999, senha: SENHA } })).body);      // não existe
    for (const b of respostas) expect(b).toEqual(FALHA);
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });
  test("quem não tem credencial nenhuma ou não existe NÃO gasta tentativa de ninguém", async () => {
    quando(/FROM MembroReferencia WHERE MembroId = @id/, membroAtivo());
    await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA } });
    mockRegras = [];
    await chamar(hEntrar, { corpo: { matricula: 8, senha: SENHA } });
    expect(rodou(/AcessoTentativas|UPDATE t SET/)).toHaveLength(0);
  });
  test("o primeiro bloqueio (5 erros) NÃO enche a trilha imutável; do segundo em diante (10 erros) grava uma linha, sem a senha e sem IP", async () => {
    quando(/FROM MembroReferencia WHERE MembroId = @id/, membroAtivo());
    quando(/FROM SenhasPessoa/, REG_SENHA);
    quando(/UPDATE t SET\s+Falhas = CASE/, [{ EstavaBloqueado: false, Falhas: 5, BloqueadaAgora: true }]);
    await chamar(hEntrar, { corpo: { matricula: 20, senha: "senha errada 0000" } });
    expect(registrarAuditoria).not.toHaveBeenCalled();
    mockRegras = mockRegras.filter(([p]) => !/UPDATE t SET/.test(String(p)));
    quando(/UPDATE t SET\s+Falhas = CASE/, [{ EstavaBloqueado: false, Falhas: 10, BloqueadaAgora: true }]);
    await chamar(hEntrar, { corpo: { matricula: 20, senha: "senha errada 0000" } });
    expect(registrarAuditoria).toHaveBeenCalledTimes(1);
    const aud = registrarAuditoria.mock.calls[0][0];
    expect(aud).toMatchObject({ tabela: "SenhasPessoa", registroId: 20, acao: "SENHA_BLOQUEADA_POR_TENTATIVAS", usuarioId: null });
    expect(JSON.stringify(aud)).not.toMatch(/errada|Vila Nova|177\./);
  });
  test("a senha provisória da secretaria: só abre 'crie a sua senha' (na trilha); a vencida não entra", async () => {
    const prov = senhas.gerarProvisoria();
    const hashProv = senhas.hashSenha(senhas.formaDaProvisoria(prov), 20);
    quando(/FROM MembroReferencia WHERE MembroId = @id/, membroAtivo());
    quando(/FROM SenhasPessoa/, [{ SenhaHash: hashProv, Provisoria: true, ProvisoriaExpiraEm: new Date(Date.now() + 86400000) }]);
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    quando(/INSERT INTO SessoesAtivas/, sessaoCriada);
    const ok = await chamar(hEntrar, { corpo: { matricula: 20, senha: prov } });
    expect(ok.body).toMatchObject({ sucesso: true, criarSenha: "PROVISORIA" });
    expect(ok.body.token).toBeUndefined();
    expect(registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ acao: "SENHA_PROVISORIA_USADA", registroId: 20 }));
    mockRegras = []; mockConsultas = [];
    quando(/FROM MembroReferencia WHERE MembroId = @id/, membroAtivo());
    quando(/FROM SenhasPessoa/, [{ SenhaHash: hashProv, Provisoria: true, ProvisoriaExpiraEm: new Date(Date.now() - 1000) }]);
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);                // sem isto a reserva "bloqueia" e a recusa viria por outro motivo: o teste não provaria o prazo
    const vencida = await chamar(hEntrar, { corpo: { matricula: 20, senha: prov } });
    expect(vencida.body).toEqual(FALHA);
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });
  test("entrada malformada: 400 sem consultar o banco", async () => {
    for (const corpo of [{}, { matricula: 20 }, { senha: SENHA }, { matricula: "abc", senha: SENHA }, { matricula: 20, senha: 7392 }, { matricula: 20, senha: "" },
      { matricula: 20, senha: "x".repeat(201) }, { matricula: "0x14", senha: SENHA }, { matricula: [20], senha: SENHA }, null, "texto", []]) {
      const r = await chamar(hEntrar, { corpo });
      expect(r.status).toBe(400);
    }
    expect(mockConsultas).toHaveLength(0);
  });
  test("contenção por origem: depois de 60 pedidos no minuto, 429 — e forjar x-forwarded-for não escapa", async () => {
    const ip = "177.30.1.1";
    quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membroAtivo());
    quando(/FROM SenhasPessoa/, REG_SENHA);
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
    quando(/INSERT INTO SessoesAtivas/, sessaoCriada);
    let r;
    for (let i = 0; i < 60; i++) r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA }, ip });
    expect(r.status).toBe(200);
    const bloqueado = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA }, ip });
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.headers["Retry-After"]).toBeDefined();
    const context = { bindingData: {}, log: { error() {} } };
    await hEntrar(context, { method: "POST", query: {}, body: { matricula: 20, senha: SENHA }, headers: { "x-forwarded-for": `9.9.${contadorIp++}.1, ${ip}:77, 40.70.146.136:2`, "x-azure-clientip": "5.5.5.5" } });
    expect(context.res.status).toBe(429);
  });

  describe("freio de falhas por conexão: muitas tentativas sem acerto da mesma conexão, em qualquer matrícula", () => {
    const LIMITE = pin.LIMITE_FALHAS_ORIGEM_PIN;
    const certoPara20 = () => {
      quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, (inp) => (inp.id === 20 ? membroAtivo() : []));
      quando(/FROM SenhasPessoa/, REG_SENHA);
      quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
      quando(/INSERT INTO SessoesAtivas/, sessaoCriada);
    };

    test("o limite fica bem acima do engano comum e do bloqueio por pessoa", () => {
      expect(LIMITE).toBeGreaterThanOrEqual(4 * senhas.LIMITE_FALHAS);
    });
    test("depois do limite de falhas em matrículas diferentes, a conexão recebe 429 — mesmo com a senha certa — antes de tocar o banco", async () => {
      const ip = "177.40.1.1";
      certoPara20();
      for (let m = 0; m < LIMITE; m++) expect((await chamar(hEntrar, { corpo: { matricula: 100 + m, senha: SENHA }, ip })).body).toEqual(FALHA);
      mockConsultas = [];
      const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA }, ip });
      expect(r.status).toBe(429);
      expect(Number(r.headers["Retry-After"])).toBeGreaterThan(60);
      expect(r.body.sucesso).toBe(false);
      expect(r.body.token).toBeUndefined();
      expect(mockConsultas).toHaveLength(0);
    });
    test("a conta é igual para matrícula inexistente, sem senha, senha errada e pessoa já bloqueada", async () => {
      const ip = "177.40.2.1";
      quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, (inp) => (inp.id >= 300 ? [] : [{ MembroId: inp.id, Nome: "Fulano" }]));
      quando(/FROM SenhasPessoa/, (inp) => (inp.m >= 200 ? [] : [{ SenhaHash: senhas.hashSenha(SENHA, inp.m), Provisoria: false }]));
      quando(/UPDATE t SET\s+Falhas = CASE/, (inp) => (inp.m >= 150 ? [{ EstavaBloqueado: true, Falhas: 5, BloqueadaAgora: true }] : [livre]));
      quando(/INSERT INTO SessoesAtivas/, sessaoCriada);
      const matriculas = [];
      for (let i = 0; i < LIMITE; i++) matriculas.push([300, 200, 150, 20][i % 4] + i);      // inexistente, sem senha, bloqueada, senha errada
      for (const m of matriculas) await chamar(hEntrar, { corpo: { matricula: m, senha: "senha errada 0000" }, ip });
      expect((await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA }, ip })).status).toBe(429);
    });
    test("outra conexão segue entrando normalmente", async () => {
      certoPara20();
      for (let m = 0; m < LIMITE; m++) await chamar(hEntrar, { corpo: { matricula: 100 + m, senha: SENHA }, ip: "177.40.3.1" });
      const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA }, ip: "177.40.3.2" });
      expect(r.status).toBe(200);
      expect(r.body.sucesso).toBe(true);
    });
    test("quem acerta não gasta a conta da conexão (o Wi-Fi da igreja com muita gente entrando não trava)", async () => {
      const ip = "177.40.4.1";
      certoPara20();
      for (let i = 0; i < 20; i++) {
        expect((await chamar(hEntrar, { corpo: { matricula: 20, senha: "senha errada 0000" }, ip })).status).toBe(200);
        expect((await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA }, ip })).body.sucesso).toBe(true);
      }
      for (let i = 0; i < LIMITE - 20; i++) expect((await chamar(hEntrar, { corpo: { matricula: 100 + i, senha: SENHA }, ip })).status).toBe(200);
      expect((await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA }, ip })).status).toBe(429);
    });
    test("IPv6: os endereços da mesma rede /64 dividem a conta", async () => {
      certoPara20();
      for (let m = 0; m < LIMITE; m++) {
        const context = { bindingData: {}, log: { error() {}, warn() {} } };
        await hEntrar(context, { method: "POST", query: {}, body: { matricula: 100 + m, senha: SENHA }, headers: { "x-forwarded-for": `[2804:14c:5b81:9a10::${(m + 1).toString(16)}]:443, 40.70.146.136:2` } });
      }
      const context = { bindingData: {}, log: { error() {}, warn() {} } };
      await hEntrar(context, { method: "POST", query: {}, body: { matricula: 20, senha: SENHA }, headers: { "x-forwarded-for": "[2804:14c:5b81:9a10:aaaa::1]:443, 40.70.146.136:2" } });
      expect(context.res.status).toBe(429);
    });
    test("a passagem para o bloqueio deixa uma linha na trilha, sem IP e sem senha; as recusas seguintes não enchem a trilha", async () => {
      const ip = "177.40.5.1";
      certoPara20();
      for (let m = 0; m < LIMITE; m++) await chamar(hEntrar, { corpo: { matricula: 100 + m, senha: SENHA }, ip });
      for (let i = 0; i < 5; i++) await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA }, ip });
      const linhas = registrarAuditoria.mock.calls.map((c) => c[0]).filter((a) => a.acao === "ORIGEM_BLOQUEADA_POR_TENTATIVAS");
      expect(linhas).toHaveLength(1);
      expect(linhas[0]).toMatchObject({ tabela: "AcessoTentativas", registroId: 0, usuarioId: null });
      expect(linhas[0].dadosDepois).toMatchObject({ canal: "SENHA", falhas: LIMITE, minutos: 15 });
      expect(JSON.stringify(linhas)).not.toMatch(/177\.|Vila Nova/);
    });
    // cada passo cai LIMITE vezes seguidas (numa conexão própria): se um deles contasse contra a conexão, a última tentativa, certa, levaria 429
    test.each([[0, "a consulta do membro"], [1, "a leitura da senha"], [2, "a reserva da tentativa"]])("erro do banco antes de conferir a senha (%#: %s) não conta como tentativa sem acerto da conexão", async (passo) => {
      const ip = `177.40.6.${passo + 1}`;
      const cai = (id) => id !== 20;
      const caiu = () => { throw new Error("tempo esgotado"); };
      quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, (inp) => (passo === 0 && cai(inp.id) ? caiu() : [{ MembroId: inp.id, Nome: "Fulano" }]));
      quando(/FROM SenhasPessoa/, (inp) => (passo === 1 && cai(inp.m) ? caiu() : [{ SenhaHash: senhas.hashSenha(SENHA, inp.m), Provisoria: false, ProvisoriaExpiraEm: null }]));
      quando(/UPDATE t SET\s+Falhas = CASE/, (inp) => (passo === 2 && cai(inp.m) ? caiu() : [livre]));
      quando(/INSERT INTO SessoesAtivas/, sessaoCriada);
      for (let m = 0; m < LIMITE; m++) await expect(chamar(hEntrar, { corpo: { matricula: 100 + m, senha: SENHA }, ip })).rejects.toThrow("tempo esgotado");
      const r = await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA }, ip });
      expect(r.status).toBe(200);
      expect(r.body.sucesso).toBe(true);
    });
    test("da conexão freada, o 'esqueci a senha' (o código do e-mail) continua aberto", async () => {
      const ip = "177.40.7.1";
      certoPara20();
      for (let m = 0; m < LIMITE; m++) await chamar(hEntrar, { corpo: { matricula: 100 + m, senha: SENHA }, ip });
      expect((await chamar(hEntrar, { corpo: { matricula: 20, senha: SENHA }, ip })).status).toBe(429);
      mockRegras = [];
      const hashCodigo = require("../codigoAcesso").hashCodigo("123456");
      quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membroAtivo());
      quando(/SELECT TOP 1 CodigoId, CodigoHash, ExpiraEm FROM CodigosAcessoMembro/, [{ CodigoId: 9, CodigoHash: hashCodigo, ExpiraEm: new Date(Date.now() + 60000) }]);
      quando(/UPDATE CodigosAcessoMembro SET Tentativas = Tentativas \+ 1/, [{ Tentativas: 1 }]);
      quando(/UPDATE CodigosAcessoMembro SET Usado = 1 OUTPUT/, [{ CodigoId: 9 }]);
      quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);
      const r = await chamar(hConfirmar, { corpo: { matricula: 20, codigo: "123456" }, ip });
      expect(r.body).toMatchObject({ sucesso: true, criarSenha: "ESQUECI" });
    });
  });
});

describe("as rotas velhas de entrar estão aposentadas: 410 com a frase, sem tocar o banco nem abrir sessão", () => {
  test.each([["MembroEntrar (matrícula + PIN)", () => hEntrarVelho, { matricula: 20, pin: "7392" }], ["MembroPin (criar o PIN)", () => hPin, { pin: "7392" }],
    ["LoginSecretaria (senha do cargo + código)", () => hLogin, { matricula: 5, senha: "senhaCerta" }]])("%s", async (_n, h, corpo) => {
    quando(/FROM MembroPins/, [{ PinHash: HASH_7392, Provisorio: false }]);
    const r = await chamar(h(), { corpo, token: tokenDe(20) });
    expect(r.status).toBe(410);
    expect(r.body).toMatchObject({ sucesso: false, aposentada: true });
    expect(r.body.mensagem).toMatch(/Recarregue a página/);
    expect(r.body.token).toBeUndefined();
    expect(mockConsultas).toHaveLength(0);
  });
});

describe("GestaoPinMembro — a senha provisória gerada pela secretaria", () => {
  const secretaria = (extra = {}) => tokenDe(5, { permissoes: ["pessoas"], escopoCongregacoes: ["Central"], ...extra });
  const membroDaCentral = () => quando(/FROM MembroReferencia m LEFT JOIN Congregacoes c/, [{ MembroId: 20, Nome: "Ana Souza", Email: "ana@exemplo.org", DataNascimento: new Date("1985-03-27T00:00:00Z"), CongregacaoNome: "Central" }]);

  test("sem sessão 401; sem a permissão 'pessoas' 403", async () => {
    expect((await chamar(hGestao, { corpo: { membroId: 20 } })).status).toBe(401);
    expect((await chamar(hGestao, { token: tokenDe(5, { permissoes: ["financeiro"], escopoCongregacoes: "TODAS" }), corpo: { membroId: 20 } })).status).toBe(403);
    expect((await chamar(hGestao, { token: tokenDe(20), corpo: { membroId: 20 } })).status).toBe(403);            // o próprio membro não gera a senha provisória para si por aqui
    expect(mockConsultas).toHaveLength(0);
  });
  test("matrícula malformada: 400; fora do escopo e inexistente: a MESMA recusa", async () => {
    for (const m of ["abc", "0x14", 0, -1, null, undefined, [20]]) expect((await chamar(hGestao, { token: secretaria(), corpo: { membroId: m } })).status).toBe(400);
    quando(/FROM MembroReferencia m LEFT JOIN Congregacoes c/, [{ MembroId: 20, Nome: "Ana", Email: null, DataNascimento: null, CongregacaoNome: "Vila Nova" }]);
    const fora = await chamar(hGestao, { token: secretaria(), corpo: { membroId: 20 } });
    mockRegras = [];
    const inexistente = await chamar(hGestao, { token: secretaria(), corpo: { membroId: 21 } });
    expect(fora.status).toBe(403);
    expect(inexistente.status).toBe(403);
    expect(fora.body).toEqual(inexistente.body);
    expect(rodou(/SenhasPessoa/)).toHaveLength(0);
  });
  test("gera uma senha provisória de 8 letras e números (sem os parecidos), grava SÓ o hash e a devolve uma vez, sem cache", async () => {
    membroDaCentral();
    const r = await chamar(hGestao, { token: secretaria(), corpo: { membroId: 20 } });
    expect(r.status).toBe(200);
    expect(r.body.senhaProvisoria).toMatch(PROVISORIA);
    expect("pin" in r.body).toBe(false);                                                 // o campo velho não volta
    expect(r.body).toMatchObject({ sucesso: true, nome: "Ana Souza", validadeDias: 7, avisadoPorEmail: true });
    expect(r.headers["Cache-Control"]).toBe("no-store");
    const gravou = rodou(/SenhasPessoa WITH \(UPDLOCK/)[0];
    expect(gravou.inputs).toMatchObject({ m: 20, prov: true, por: 5 });
    expect(gravou.inputs.h).toMatch(/^s1:[0-9a-f]{32}:[0-9a-f]{128}$/);
    expect(senhas.verificarSenha(senhas.formaDaProvisoria(r.body.senhaProvisoria), 20, gravou.inputs.h)).toBe(true);
    expect(gravou.sql).toMatch(/DELETE FROM MembroPins WHERE MembroId = @m/);          // o PIN antigo deixa de existir
    // gerar uma nova desbloqueia (a senha e o PIN)
    expect(rodou(/SET Falhas = 0, BloqueadoAte = NULL/).map((c) => c.inputs.c).sort()).toEqual(["PIN", "SENHA"]);
  });
  test("a senha provisória não vai para a auditoria nem para o e-mail; o e-mail só avisa", async () => {
    membroDaCentral();
    quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
    const r = await chamar(hGestao, { token: secretaria(), corpo: { membroId: 20 } });
    expect(registrarAuditoriaNaTransacao.mock.calls[0][1]).toMatchObject({ tabela: "SenhasPessoa", registroId: 20, acao: "SENHA_PROVISORIA_GERADA", usuarioId: 5 });
    expect(JSON.stringify([registrarAuditoria.mock.calls, registrarAuditoriaNaTransacao.mock.calls[0][1]])).not.toContain(r.body.senhaProvisoria);
    expect(mockEmails).toHaveLength(1);
    expect(mockEmails[0].email).toBe("ana@exemplo.org");
    expect(JSON.stringify(mockEmails)).not.toContain(r.body.senhaProvisoria);
  });
  // Revisão de fora, 26/11/2026 (S4/E2): a senha provisória, a queda das sessões e a trilha numa transação só; (S3/E1/L5) "avisado por e-mail" só se o e-mail saiu.
  test("a senha provisória, a queda das sessões e a trilha na MESMA transação, confirmada; o e-mail só depois do commit", async () => {
    membroDaCentral();
    const r = await chamar(hGestao, { token: secretaria(), corpo: { membroId: 20 } });
    expect(r.status).toBe(200);
    expect(mockTransacoes.map((t) => t.estado)).toEqual(["confirmada"]);
    for (const padrao of [/SenhasPessoa/, /SET Falhas = 0, BloqueadoAte = NULL/, /UPDATE SessoesAtivas SET Encerrada = 1/]) {
      expect(rodou(padrao).length).toBeGreaterThan(0);
      for (const c of rodou(padrao)) expect(c.transacao).toBe(1);
    }
    expect(registrarAuditoriaNaTransacao.mock.calls[0][0]).toBe(mockTransacoes[0]);
    expect(registrarAuditoria).not.toHaveBeenCalled();
  });
  test("a trilha que falha desfaz a senha provisória e a queda das sessões: nenhuma senha é entregue", async () => {
    membroDaCentral();
    registrarAuditoriaNaTransacao.mockImplementationOnce(async () => { throw new Error("banco fora"); });
    let r = null, erro = null;
    try { r = await chamar(hGestao, { token: secretaria(), corpo: { membroId: 20 } }); } catch (e) { erro = e; }
    expect(erro || (r && r.status >= 500)).toBeTruthy();
    expect(r && r.body && r.body.senhaProvisoria).toBeFalsy();
    expect(mockTransacoes.map((t) => t.estado)).toEqual(["desfeita"]);
    expect(mockEmails).toHaveLength(0);
  });
  test("o e-mail que não sai: avisadoPorEmail falso, a resposta diz, e a trilha registra (sem a senha e sem o endereço inteiro)", async () => {
    membroDaCentral();
    mockEmailSai = false;
    const r = await chamar(hGestao, { token: secretaria(), corpo: { membroId: 20 } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, avisadoPorEmail: false, avisoEmailNaoSaiu: true });
    expect(r.body.mensagem).toMatch(/aviso por e-mail não saiu/);
    expect(registrarAuditoria.mock.calls[0][0]).toMatchObject({ tabela: "SenhasPessoa", registroId: 20, acao: "Aviso da senha provisória não enviado", usuarioId: 5 });
    const trilha = JSON.stringify(registrarAuditoria.mock.calls);
    expect(trilha).not.toContain(r.body.senhaProvisoria);
    expect(trilha).not.toContain("ana@exemplo.org");
  });
  describe("escopo por Extensão da Tenda: vale a regra de PESSOA (congregação e extensão)", () => {
    const daExtensao = (extra = {}) => tokenDe(5, { permissoes: ["pessoas"], escopoCongregacoes: ["Central"], escopoExtensaoNome: "Tenda Jardim", ...extra });
    const pessoa = (ExtensaoNome, CongregacaoNome = "Central") => quando(/FROM MembroReferencia m LEFT JOIN Congregacoes c/, [{ MembroId: 20, Nome: "Ana Souza", Email: null, DataNascimento: null, CongregacaoNome, ExtensaoNome }]);
    const gravouSenha = () => rodou(/SenhasPessoa/).length + rodou(/SessoesAtivas/).length;

    test("quem alcança só a Extensão não gera a senha provisória de quem é da Congregação-Mãe fora dela: a MESMA recusa de quem não existe, e nada é gravado", async () => {
      const inexistente = await chamar(hGestao, { token: daExtensao(), corpo: { membroId: 21 } });
      for (const extensao of [null, "Tenda Vila Nova"]) {
        mockRegras = []; mockConsultas = [];
        pessoa(extensao);
        quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
        const r = await chamar(hGestao, { token: daExtensao(), corpo: { membroId: 20 } });
        expect(r.status).toBe(403);
        expect(r.body).toEqual(inexistente.body);
        expect(r.body.senhaProvisoria).toBeUndefined();
        expect(gravouSenha()).toBe(0);
      }
      expect(registrarAuditoria).not.toHaveBeenCalled();
    });
    test("quem alcança a Extensão gera a senha provisória de quem é dela", async () => {
      pessoa("Tenda Jardim");
      quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
      const r = await chamar(hGestao, { token: daExtensao(), corpo: { membroId: 20 } });
      expect(r.status).toBe(200);
      expect(r.body.senhaProvisoria).toMatch(PROVISORIA);
    });
    test("quem alcança a congregação inteira gera a senha provisória de quem é de uma Extensão dela", async () => {
      pessoa("Tenda Jardim");
      quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
      const r = await chamar(hGestao, { token: secretaria(), corpo: { membroId: 20 } });
      expect(r.status).toBe(200);
    });
    test("com mais de uma concessão, só a que tem 'pessoas' decide: outra permissão de escopo maior não alarga o alcance", async () => {
      const concessoes = [
        { origem: "PROPRIA", permissoes: ["pessoas"], nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], escopoExtensaoNome: "Tenda Jardim", departamentoId: null },
        { origem: "DELEGACAO", delegacaoId: 3, permissoes: ["financeiro"], nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], escopoExtensaoNome: null, departamentoId: null }
      ];
      pessoa(null);
      quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
      const fora = await chamar(hGestao, { token: tokenDe(5, { concessoes, permissoes: undefined, escopoCongregacoes: undefined }), corpo: { membroId: 20 } });
      expect(fora.status).toBe(403);
      expect(gravouSenha()).toBe(0);
      // e duas concessões com "pessoas": a de escopo maior alcança
      mockRegras = []; mockConsultas = [];
      pessoa(null);
      quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
      const ambas = concessoes.map((c) => ({ ...c, permissoes: ["pessoas"] }));
      const dentro = await chamar(hGestao, { token: tokenDe(5, { concessoes: ambas, permissoes: undefined, escopoCongregacoes: undefined }), corpo: { membroId: 20 } });
      expect(dentro.status).toBe(200);
    });
  });

  // Decisão do responsável (03/12/2026, o portão do login): a senha provisória de quem TEM CARGO é gerada pela secretaria do NÍVEL DE CIMA — do cargo da
  // Extensão, a da congregação; do cargo da congregação, a da área; do cargo da área (ou acima), a Secretaria Geral; do cargo da Geral, OUTRA pessoa da
  // Secretaria Geral (nunca a própria), com a trilha e o aviso ao Presidente no sino. O membro sem cargo continua com a secretaria da congregação.
  // Sempre com a confirmação recente.
  describe("quem tem cargo: a secretaria do nível de cima, com a confirmação recente", () => {
    const comFator = { fator: { via: "CHAVE", em: Date.now() } };
    const local = (extra = {}) => tokenDe(5, { permissoes: ["pessoas"], nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], ...comFator, ...extra });
    const daExt = (extra = {}) => tokenDe(5, { permissoes: ["pessoas"], nivel: "EXTENSAO", escopoCongregacoes: ["Central"], escopoExtensaoNome: "Tenda Jardim", ...comFator, ...extra });
    const daArea = (extra = {}) => tokenDe(5, { permissoes: ["pessoas"], nivel: "AREA", escopoCongregacoes: ["Central", "Vila Nova"], ...comFator, ...extra });
    const daGeral = (membroId = 7, extra = {}) => tokenDe(membroId, { nome: "Secretário Geral", permissoes: ["pessoas"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", ...comFator, ...extra });
    const comCargo = (EscopoTipo, EscopoId) => {
      quando(/FROM Lideranca l WHERE l\.MembroId = @id/, [{ EscopoTipo, EscopoId }]);
      quando(/FROM Congregacoes WHERE CongregacaoId = @id/, [{ Nome: "Central" }]);
      quando(/FROM Congregacoes WHERE AreaId = @id/, [{ Nome: "Central" }, { Nome: "Vila Nova" }]);
      quando(/JOIN ExtensoesTenda e ON e\.CongregacaoMaeId/, [{ Nome: "Central" }]);
      quando(/SELECT Nome FROM ExtensoesTenda WHERE ExtensaoId = @id/, [{ Nome: "Tenda Jardim" }]);
    };
    const gravouAlgo = () => rodou(/SenhasPessoa/).length + rodou(/SessoesAtivas/).length;
    const daTendaJardim = () => quando(/FROM MembroReferencia m LEFT JOIN Congregacoes c/, [{ MembroId: 20, Nome: "Ana Souza", Email: null, DataNascimento: null, CongregacaoNome: "Central", ExtensaoNome: "Tenda Jardim" }]);
    const barrada = async (token, tipo, id, padrao = /nível de cima/, membro = membroDaCentral) => {
      mockRegras = []; mockConsultas = [];
      membro();
      comCargo(tipo, id);
      quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
      const r = await chamar(hGestao, { token, corpo: { membroId: 20 } });
      expect([tipo, r.status]).toEqual([tipo, 403]);
      expect(r.body.mensagem).toMatch(padrao);
      expect(r.body.senhaProvisoria).toBeUndefined();
      expect(gravouAlgo()).toBe(0);
      return r;
    };
    const gera = async (token, tipo, id, membro = membroDaCentral) => {
      mockRegras = []; mockConsultas = [];
      membro();
      comCargo(tipo, id);
      quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
      quando(/p\.Nome = N'Presidente'/, [{ MembroId: 1, Nome: "Pr. Presidente de Mentira" }]);
      quando(/SELECT TOP 1 AuditId FROM AuditLog/, [{ AuditId: 991 }]);
      const r = await chamar(hGestao, { token, corpo: { membroId: 20 } });
      expect([tipo, r.status]).toEqual([tipo, 200]);
      expect(r.body.senhaProvisoria).toMatch(PROVISORIA);
      return r;
    };

    test("cargo da congregação: a secretaria da própria congregação é barrada; a da área (e a Geral) geram", async () => {
      await barrada(local(), "CONGREGACAO", 1);
      await gera(daArea(), "CONGREGACAO", 1);
      await gera(daGeral(), "CONGREGACAO", 1);
      expect(rodou(/INSERT INTO Notificacoes/)).toHaveLength(0);              // o aviso ao Presidente é só do cargo da Geral
    });
    test("cargo da Extensão: a secretaria da Extensão é barrada; a da congregação gera", async () => {
      await barrada(daExt(), "EXTENSAO", 4, undefined, daTendaJardim);
      await gera(local(), "EXTENSAO", 4, daTendaJardim);
    });
    test("cargo da área: a secretaria da área é barrada; só a Secretaria Geral gera", async () => {
      await barrada(local(), "AREA", 3);
      await barrada(daArea(), "AREA", 3);
      await gera(daGeral(), "AREA", 3);
    });
    test("cargo da Geral: a área é barrada; OUTRA pessoa da Secretaria Geral gera, com a trilha e o aviso ao Presidente no sino (sem a senha)", async () => {
      await barrada(daArea(), "GLOBAL", null);
      const r = await gera(daGeral(7), "GLOBAL", null);
      expect(registrarAuditoriaNaTransacao.mock.calls.at(-1)[1]).toMatchObject({ acao: "SENHA_PROVISORIA_GERADA", registroId: 20, usuarioId: 7 });
      const aviso = rodou(/INSERT INTO Notificacoes/);
      expect(aviso).toHaveLength(1);
      expect(aviso[0].inputs).toMatchObject({ regraChave: "SENHA_PROVISORIA_NA_GERAL", destinatarioMembroId: 1, referenciaTabela: "AuditLog", referenciaId: 991 });
      expect(aviso[0].inputs.mensagem).toMatch(/Ana Souza/);
      expect(JSON.stringify(aviso[0].inputs)).not.toContain(r.body.senhaProvisoria);
    });
    test("papel da Geral com alcance de uma congregação: vale como cargo da Geral (a área é barrada; a Geral gera, com o aviso)", async () => {
      const papelDaGeral = () => quando(/FROM Lideranca l WHERE l\.MembroId = @id/, [{ EscopoTipo: "CONGREGACAO", EscopoId: 1, PapelNivel: "GLOBAL" }]);
      mockRegras = []; mockConsultas = [];
      membroDaCentral(); papelDaGeral(); comCargo("CONGREGACAO", 1);
      const r = await chamar(hGestao, { token: daArea(), corpo: { membroId: 20 } });
      expect(r.status).toBe(403);
      expect(gravouAlgo()).toBe(0);
      mockRegras = []; mockConsultas = [];
      membroDaCentral(); papelDaGeral(); comCargo("CONGREGACAO", 1);
      quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
      quando(/p\.Nome = N'Presidente'/, [{ MembroId: 1, Nome: "Pr. Presidente de Mentira" }]);
      const g = await chamar(hGestao, { token: daGeral(7), corpo: { membroId: 20 } });
      expect(g.body.senhaProvisoria).toMatch(PROVISORIA);
      expect(rodou(/INSERT INTO Notificacoes/)).toHaveLength(1);
    });
    test("o alvo é o Presidente: o aviso vai ao 1º vice-presidente em exercício, não a ele", async () => {
      mockRegras = []; mockConsultas = [];
      membroDaCentral(); comCargo("GLOBAL", null);
      quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
      quando(/p\.Nome = N'Presidente'/, [{ MembroId: 20, Nome: "Ana Souza" }]);
      quando(/FROM Assentos a[\s\S]*VICE_PRESIDENTE_1/, (i) => (Number(i.alvo) === 20 ? [{ MembroId: 2 }] : []));
      const g = await chamar(hGestao, { token: daGeral(7), corpo: { membroId: 20 } });
      expect(g.body.senhaProvisoria).toMatch(PROVISORIA);
      expect(rodou(/INSERT INTO Notificacoes/).map((a) => a.inputs.destinatarioMembroId)).toEqual([2]);
    });
    test("ninguém gera a PRÓPRIA senha provisória (nem a Secretaria Geral): 403, nada gravado", async () => {
      const proprio = tokenDe(20, { nome: "Ana Souza", permissoes: ["pessoas"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", ...comFator });
      await barrada(proprio, "GLOBAL", null, /outra pessoa/);
    });
    test("o cargo suspenso (o mandato com fim no passado) também conta: a secretaria local é barrada", async () => {
      membroDaCentral();
      quando(/FROM Lideranca l WHERE l\.MembroId = @id/, (i) => (i.hoje ? [] : [{ EscopoTipo: "CONGREGACAO", EscopoId: 1 }]));
      quando(/FROM Congregacoes WHERE CongregacaoId = @id/, [{ Nome: "Central" }]);
      const r = await chamar(hGestao, { token: local(), corpo: { membroId: 20 } });
      expect(r.status).toBe(403);
      expect(gravouAlgo()).toBe(0);
    });
    test("a secretaria de cima sem a confirmação recente recebe 428 e nada é gravado", async () => {
      membroDaCentral();
      comCargo("CONGREGACAO", 1);
      const r = await chamar(hGestao, { token: daArea({ fator: { via: "NENHUM", em: Date.now() } }), corpo: { membroId: 20 } });
      expect(r.status).toBe(428);
      expect(r.body.senhaProvisoria).toBeUndefined();
      expect(gravouAlgo()).toBe(0);
    });
    test("sem cargo: a secretaria local gera como sempre, sem pedir a confirmação recente", async () => {
      membroDaCentral();
      quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
      const r = await chamar(hGestao, { token: local({ fator: { via: "NENHUM", em: Date.now() } }), corpo: { membroId: 20 } });
      expect(r.status).toBe(200);
    });
    test("o 403 de quem está fora do escopo vem antes (a mesma resposta de quem não existe)", async () => {
      const inexistente = await chamar(hGestao, { token: local(), corpo: { membroId: 21 } });
      quando(/FROM MembroReferencia m LEFT JOIN Congregacoes c/, [{ MembroId: 20, Nome: "Ana", Email: null, DataNascimento: null, CongregacaoNome: "Vila Nova" }]);
      comCargo("GLOBAL", null);
      const fora = await chamar(hGestao, { token: local(), corpo: { membroId: 20 } });
      expect(fora.status).toBe(403);
      expect(fora.body).toEqual(inexistente.body);
    });
  });

  test("membro sem e-mail: gera do mesmo jeito, sem aviso", async () => {
    quando(/FROM MembroReferencia m LEFT JOIN Congregacoes c/, [{ MembroId: 20, Nome: "Ana", Email: null, DataNascimento: null, CongregacaoNome: "Central" }]);
    quando(/SELECT @@ROWCOUNT AS n/, [{ n: 1 }]);
    const r = await chamar(hGestao, { token: secretaria(), corpo: { membroId: 20 } });
    expect(r.body).toMatchObject({ sucesso: true, avisadoPorEmail: false });
    expect(mockEmails).toHaveLength(0);
  });
});
describe("ConfirmarCodigoAcessoMembro — o 'esqueci a senha': o código do e-mail só abre a criação da senha nova", () => {
  const hashCodigo = require("../codigoAcesso").hashCodigo("123456");
  const codigoPendente = () => {
    quando(/FROM MembroReferencia WHERE MembroId = @id AND Status = 'ATIVO'/, membroAtivo());
    quando(/SELECT TOP 1 CodigoId, CodigoHash, ExpiraEm FROM CodigosAcessoMembro/, [{ CodigoId: 9, CodigoHash: hashCodigo, ExpiraEm: new Date(Date.now() + 60000) }]);
    quando(/UPDATE CodigosAcessoMembro SET Tentativas = Tentativas \+ 1/, [{ Tentativas: 1 }]);
    quando(/UPDATE CodigosAcessoMembro SET Usado = 1 OUTPUT/, [{ CodigoId: 9 }]);
    quando(/UPDATE t SET\s+Falhas = CASE/, [livre]);                       // o contador do MEMBRO no canal CODIGO
    quando(/INSERT INTO SessoesAtivas/, sessaoCriada);
  };
  const lerBilhete = (b) => require("../entradaPessoa").lerBilheteDeCriarSenha(b);
  test("código certo: o bilhete de criar a senha (fase \"senha\"), SEM sessão", async () => {
    codigoPendente();
    const r = await chamar(hConfirmar, { corpo: { matricula: 20, codigo: "123456" } });
    expect(r.body).toMatchObject({ sucesso: true, criarSenha: "ESQUECI", nome: "Ana Souza" });
    expect(r.body.token).toBeUndefined();
    expect(r.headers["Cache-Control"]).toBe("no-store");
    expect(lerBilhete(r.body.bilhete)).toMatchObject({ membroId: 20, motivo: "ESQUECI", estado: "-" });
    expect(rodou(/INSERT INTO SessoesAtivas/)).toHaveLength(0);
  });
  test("quem já tem senha: o bilhete fica preso a ela (criada a nova, ele morre)", async () => {
    codigoPendente();
    quando(/FROM SenhasPessoa/, REG_SENHA);
    const r = await chamar(hConfirmar, { corpo: { matricula: 20, codigo: "123456" } });
    expect(lerBilhete(r.body.bilhete).estado).toBe(REG_SENHA[0].SenhaHash.slice(-16));
  });
  test("código errado, vencido, sem código pedido e matrícula inexistente: a MESMA mensagem", async () => {
    const msgs = [];
    codigoPendente();
    msgs.push((await chamar(hConfirmar, { corpo: { matricula: 20, codigo: "000000" } })).body.mensagem);
    mockRegras = [];
    quando(/FROM MembroReferencia WHERE MembroId = @id/, membroAtivo());
    msgs.push((await chamar(hConfirmar, { corpo: { matricula: 20, codigo: "123456" } })).body.mensagem);                  // nenhum código pendente
    mockRegras = [];
    quando(/FROM MembroReferencia WHERE MembroId = @id/, membroAtivo());
    quando(/SELECT TOP 1 CodigoId/, [{ CodigoId: 9, CodigoHash: hashCodigo, ExpiraEm: new Date(Date.now() - 1000) }]);
    msgs.push((await chamar(hConfirmar, { corpo: { matricula: 20, codigo: "123456" } })).body.mensagem);                  // vencido
    mockRegras = [];
    msgs.push((await chamar(hConfirmar, { corpo: { matricula: 777, codigo: "123456" } })).body.mensagem);                 // matrícula inexistente
    expect(new Set(msgs).size).toBe(1);
    expect(msgs[0]).toBe(require("../codigoAcesso").MENSAGEM_FALHA);
  });
  test("entrada malformada: 400", async () => {
    for (const corpo of [{}, { matricula: 20 }, { codigo: "123456" }, { matricula: "x", codigo: "123456" }, { matricula: 20, codigo: 123456 }, null]) expect((await chamar(hConfirmar, { corpo })).status).toBe(400);
  });
});
