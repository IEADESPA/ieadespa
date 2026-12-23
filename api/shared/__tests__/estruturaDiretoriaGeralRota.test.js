// #242 — quem põe a diretoria da Geral e o Conselho Fiscal, provado PELA ROTA (api/Estrutura): só quem tem, na Geral, a permissão de dar acesso
// ("permissoes") além da Estrutura. Quem só tem "estrutura" recebe 403 e nada é gravado: senão ele se tornaria capaz de dar o acesso da Geral a quem
// quisesse. O banco é simulado pelo TEXTO da consulta; o caminho no banco de verdade: tools/e2e-localdb/e2e-226-diretoria-geral.js.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = (emTransacao = false) => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs }, emTransacao });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) { const v = typeof valor === "function" ? valor(inputs) : valor; return { recordset: v, recordsets: [v, v], rowsAffected: [0] }; }
    return { recordset: [], recordsets: [[], []], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor(t) { return novaRequisicao(t instanceof Transaction); } }
  return { getPool: async () => ({ request: () => novaRequisicao() }),
    sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));

const auth = require("../auth");
const { hojeBrasilia } = require("../dataBrasilia");
const handler = require("../../Estrutura/index.js");

const HOJE = hojeBrasilia();
const FIM = `${HOJE.slice(0, 4)}-12-31`;
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const gravou = () => mockConsultas.filter((c) => /INSERT INTO EstruturaMandatos/.test(c.sql));
const derrubadas = () => mockConsultas.filter((c) => /UPDATE SessoesAtivas SET Encerrada = 1/.test(c.sql)).map((c) => c.inputs.membroId);
const token = (permissoes, extra) => auth.reassinarSessao({ membroId: 5, nome: "Secretária Exemplo", via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL",
  escopoCongregacoes: "TODAS", permissoes, termosPendentes: [], ...extra });
async function chamar({ metodo = "GET", acao, id, token: t, corpo, query = {} }) {
  const context = { bindingData: { acao, ...(id === undefined ? {} : { id: String(id) }) }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query, body: corpo, headers: { "x-auth-token": t } });
  return context.res;
}
const CARGOS = { 9: "Presidente", 21: "2º Tesoureiro Geral", 40: "1º Titular do Conselho Fiscal" };
const posse = (extra) => ({ cargoId: 9, posicao: 1, lugar: { tipo: "GLOBAL", id: null }, membroId: 31, inicio: HOJE, fim: FIM, ...extra });
const SO_COM_PERMISSOES = "Os cargos da Geral dão o acesso da Geral: só põe quem tem, na Geral, a Estrutura e as Permissões.";

beforeEach(() => {
  mockRegras = []; mockConsultas = [];
  quando(/FROM EstruturaCargos WHERE CargoId = @id AND Ativo = 1/, (i) => (CARGOS[i.id] ? [{ CargoId: i.id, Nome: CARGOS[i.id], Nivel: "GERAL", Posicoes: 1 }] : []));
  quando(/FROM MembroReferencia m JOIN Congregacoes c/, (i) => [{ MembroId: Number(i.m) || 31, Nome: "Pessoa Exemplo", CargoMinisterial: null, SituacaoMembro: "EM_COMUNHAO",
    Status: "ATIVO", Sexo: "M", DataAdmissao: "2020-01-10", CongregacaoId: 2, CongregacaoNome: "Monte Sião", NoAlcance: 1 }]);
  quando(/INSERT INTO EstruturaMandatos/, [{ MandatoId: 77 }]);
  quando(/sp_getapplock/, [{ resultado: 0 }]);
  quando(/SELECT Nome, Permissoes FROM Papeis/, ["Presidente", "Tesoureiro", "Conselho Fiscal"].map((Nome) => ({ Nome, Permissoes: "financeiro" })));
});
const confirmacoes = () => mockConsultas.filter((c) => /INSERT INTO EstruturaAcessosConfirmados/.test(c.sql)).map((c) => [c.inputs.id, c.inputs.por]);

describe("pôr um cargo da Geral: a Estrutura sozinha não basta", () => {
  test.each(Object.keys(CARGOS).map(Number))("o cargo %i: quem só tem \"estrutura\" na Geral recebe 403, na posse e na busca de \"Quem\", e nada é gravado", async (cargoId) => {
    const t = token(["estrutura", "pessoas"]);
    const p = await chamar({ metodo: "POST", acao: "mandatos", token: t, corpo: posse({ cargoId }) });
    expect([p.status, p.body.mensagem]).toEqual([403, SO_COM_PERMISSOES]);
    const q = await chamar({ acao: "candidatos", token: t, query: { cargoId: String(cargoId), lugarTipo: "GLOBAL", busca: "Exemplo" } });
    expect([q.status, q.body.mensagem]).toEqual([403, SO_COM_PERMISSOES]);
    expect(gravou()).toHaveLength(0);
    expect(mockConsultas.some((c) => /FROM MembroReferencia/.test(c.sql))).toBe(false);
  });
  test("quem tem as duas na Geral põe", async () => {
    const r = await chamar({ metodo: "POST", acao: "mandatos", token: token(["estrutura", "permissoes"]), corpo: posse() });
    expect(r.status).toBe(201);
    expect(gravou()).toHaveLength(1);
    expect(confirmacoes()).toEqual([[77, 5]]);                 // quem põe já confirma, na mesma transação
    // o acesso muda na hora: as sessões abertas da pessoa caem
    expect(derrubadas()).toEqual([31]);
  });
  test("o cargo que começa depois não derruba ninguém agora", async () => {
    const ano = Number(HOJE.slice(0, 4)) + 1;
    const r = await chamar({ metodo: "POST", acao: "mandatos", token: token(["estrutura", "permissoes"]), corpo: posse({ inicio: `${ano}-01-01`, fim: `${ano}-12-31` }) });
    expect(r.status).toBe(201);
    expect(derrubadas()).toEqual([]);
  });
  test("sem o papel do cargo em Permissões, a posse é recusada com a frase (nunca a cadeira sem o acesso, calada); o papel \"(Geral)\" serve", async () => {
    mockRegras = mockRegras.filter(([re]) => !/FROM Papeis/.test(re.source));
    const t = token(["estrutura", "permissoes"]);
    const r = await chamar({ metodo: "POST", acao: "mandatos", token: t, corpo: posse({ cargoId: 21 }) });
    expect([r.status, r.body.mensagem]).toEqual([409, 'O papel "Tesoureiro" não está em Permissões › Papéis, e sem ele o cargo ficaria sem o acesso. Avise quem cuida do sistema.']);
    expect(gravou()).toHaveLength(0);
    quando(/SELECT Nome, Permissoes FROM Papeis/, [{ Nome: "Tesoureiro (Geral)", Permissoes: "financeiro" }]);
    expect((await chamar({ metodo: "POST", acao: "mandatos", token: t, corpo: posse({ cargoId: 21 }) })).status).toBe(201);
  });
  test("as duas em concessões separadas não somam: \"estrutura\" da Geral com \"permissoes\" de uma congregação é 403", async () => {
    const separadas = token(["estrutura", "permissoes"], { concessoes: [
      { origem: "PROPRIA", permissoes: ["estrutura"], nivel: "GLOBAL", escopoCongregacoes: "TODAS", escopoExtensaoNome: null, departamentoId: null },
      { origem: "CARGO", permissoes: ["permissoes"], nivel: "CONGREGACAO", escopoCongregacoes: ["Monte Sião"], escopoExtensaoNome: null, departamentoId: null }] });
    expect((await chamar({ metodo: "POST", acao: "mandatos", token: separadas, corpo: posse() })).status).toBe(403);
    expect(gravou()).toHaveLength(0);
  });
  test("a cadeira: quem está no Conselho Fiscal em Órgãos não vira Presidente (409), e com a trava ocupada pede para tentar de novo; nada é gravado", async () => {
    quando(/FROM Assentos a JOIN Orgaos/, [{ membroId: 31, nome: "Pessoa Exemplo", sigla: "CONSELHO_FISCAL", cargo: "TITULAR_1" }]);
    const t = token(["estrutura", "permissoes"]);
    const r = await chamar({ metodo: "POST", acao: "mandatos", token: t, corpo: posse() });
    expect([r.status, r.body.mensagem]).toEqual([409, "Pessoa Exemplo já está no Conselho Fiscal: ninguém acumula a Diretoria, o Conselho Fiscal e o Conselho de Ética e Integridade."]);
    mockRegras = mockRegras.filter(([re]) => !/getapplock/.test(re.source));
    quando(/sp_getapplock/, [{ resultado: -1 }]);
    const ocupada = await chamar({ metodo: "POST", acao: "mandatos", token: t, corpo: posse() });
    expect([ocupada.status, ocupada.body.mensagem]).toEqual([409, expect.stringMatching(/Tente de novo/)]);
    expect(gravou()).toHaveLength(0);
  });
  test("só membro ativo no rol: o afastado e o inativo ficariam com a cadeira sem o acesso (409)", async () => {
    for (const Status of ["AFASTADO", "INATIVO"]) {
      mockRegras.unshift([/FROM MembroReferencia m JOIN Congregacoes c/, [{ MembroId: 31, Nome: "Pessoa Exemplo", CargoMinisterial: null, SituacaoMembro: "EM_COMUNHAO", Status, Sexo: "M",
        DataAdmissao: "2020-01-10", CongregacaoId: 2, CongregacaoNome: "Monte Sião", NoAlcance: 1 }]]);
      const r = await chamar({ metodo: "POST", acao: "mandatos", token: token(["estrutura", "permissoes"]), corpo: posse() });
      expect([r.status, r.body.mensagem]).toEqual([409, "Só quem está ativo no rol pode tomar posse de um cargo da Geral."]);
    }
    expect(gravou()).toHaveLength(0);
  });
  test("ninguém põe a si mesmo, nem com as duas", async () => {
    const r = await chamar({ metodo: "POST", acao: "mandatos", token: token(["estrutura", "permissoes"]), corpo: posse({ membroId: 5 }) });
    expect(r.status).toBe(403);
    expect(r.body.mensagem).toMatch(/Ninguém põe a si mesmo/);
    expect(gravou()).toHaveLength(0);
  });
});

describe("confirmar o cargo da Geral que já existia (POST estrutura/confirmar/{mandatoId})", () => {
  const antigo = (extra) => ({ MandatoId: 60, Inicio: "2026-01-01", Fim: FIM, CargoAConfirmar: "Presidente", MembroId: 31, Nome: "Pessoa Exemplo", CargoMinisterial: null, SituacaoMembro: "EM_COMUNHAO",
    Status: "ATIVO", Sexo: "M", DataAdmissao: "2020-01-10", Confirmado: 0, ...extra });
  const RX = /AS CargoAConfirmar/;
  const AS_DUAS = () => token(["estrutura", "permissoes"]);
  const confirmar = (t = AS_DUAS(), id = 60) => chamar({ metodo: "POST", acao: "confirmar", id, token: t, corpo: {} });
  test("quem dá os acessos confirma: grava quem confirmou e derruba as sessões da pessoa", async () => {
    quando(RX, [antigo()]);
    const r = await confirmar();
    expect([r.status, r.body]).toEqual([200, { sucesso: true, mandatoId: 60, rotulo: "Presidente", nome: "Pessoa Exemplo", inicio: "2026-01-01", fim: FIM }]);
    expect([confirmacoes(), derrubadas()]).toEqual([[[60, 5]], [31]]);
    // como na posse pela Geral (#224): a medida cautelar antiga deixa de valer, na mesma transação
    const reposta = mockConsultas.filter((c) => /UPDATE MedidasCautelares SET RepostaEm/.test(c.sql));
    expect(reposta.map((c) => [c.inputs.m, c.emTransacao])).toEqual([[31, true]]);
  });
  test("o que começa depois é confirmado sem derrubar ninguém agora", async () => {
    const ano = Number(HOJE.slice(0, 4)) + 1;
    quando(RX, [antigo({ Inicio: `${ano}-01-01`, Fim: `${ano}-12-31` })]);
    expect((await confirmar()).status).toBe(200);
    expect([confirmacoes(), derrubadas()]).toEqual([[[60, 5]], []]);
  });
  test("quem só tem \"estrutura\", ou as Permissões só de uma área, recebe 403 sem ler o mandato; sem a chave recente, 428", async () => {
    quando(RX, [antigo()]);
    for (const t of [token(["estrutura"]), token(["estrutura", "permissoes"], { nivel: "AREA", escopoCongregacoes: ["Monte Sião"] })]) {
      const r = await confirmar(t);
      expect([r.status, r.body.mensagem]).toEqual([403, SO_COM_PERMISSOES]);
    }
    expect((await confirmar(token(["estrutura", "permissoes"], { fator: { via: "CHAVE", em: Date.now() - 3600000 } }))).status).toBe(428);
    expect((await confirmar(token(["estrutura", "permissoes"], { fator: null }))).status).toBe(428);
    expect(mockConsultas.some((c) => RX.test(c.sql))).toBe(false);
    expect(confirmacoes()).toEqual([]);
  });
  test("as duas permissões em concessões separadas não bastam: 403 sem ler o mandato", async () => {
    quando(RX, [antigo()]);
    const uma = (permissoes, nivel) => ({ permissoes, nivel, escopoCongregacoes: nivel === "GLOBAL" ? "TODAS" : ["Monte Sião"], escopoExtensaoNome: null, departamentoId: null });
    for (const [doEstrutura, dasPermissoes] of [["GLOBAL", "AREA"], ["AREA", "GLOBAL"]]) {
      const r = await confirmar(token([], { concessoes: [uma(["estrutura"], doEstrutura), uma(["permissoes"], dasPermissoes)] }));
      expect([r.status, r.body.mensagem]).toEqual([403, SO_COM_PERMISSOES]);
    }
    expect(mockConsultas.some((c) => RX.test(c.sql))).toBe(false);
    expect(confirmacoes()).toEqual([]);
  });
  test("o id malformado é 400 sem ir ao banco; o que não existe, 404", async () => {
    for (const id of ["abc", "0", "-1", "1;DROP", "99999999999"]) expect((await confirmar(AS_DUAS(), id)).status).toBe(400);
    expect(mockConsultas).toHaveLength(0);
    expect((await confirmar()).status).toBe(404);
  });
  test.each([["o próprio cargo", { MembroId: 5 }, 403, /Ninguém confirma o próprio cargo/], ["o já confirmado", { Confirmado: 1 }, 409, /já foi confirmado/],
    ["quem está fora da comunhão", { SituacaoMembro: "SEM_COMUNHAO" }, 409, /em comunhão/], ["o inativo", { Status: "INATIVO" }, 409, /ativo no rol/],
    ["10 dias de membro", { DataAdmissao: new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10) }, 409, /O cargo pede 90 dias/]])(
    "%s não se confirma", async (_n, extra, status, frase) => {
      quando(RX, [antigo(extra)]);
      const r = await confirmar();
      expect([r.status, r.body.mensagem]).toEqual([status, expect.stringMatching(frase)]);
      expect(confirmacoes()).toEqual([]);
    });
  test("as regras da cadeira também valem: quem está no Conselho Fiscal em Órgãos não é confirmado como Presidente", async () => {
    quando(RX, [antigo()]);
    quando(/FROM Assentos a JOIN Orgaos/, [{ membroId: 31, nome: "Pessoa Exemplo", sigla: "CONSELHO_FISCAL", cargo: "TITULAR_1" }]);
    const r = await confirmar();
    expect([r.status, r.body.mensagem]).toEqual([409, expect.stringMatching(/ninguém acumula/)]);
    expect(confirmacoes()).toEqual([]);
  });
  test("duas confirmações no mesmo instante: a segunda bate na chave da tabela e recebe 409", async () => {
    quando(RX, [antigo()]);
    quando(/INSERT INTO EstruturaAcessosConfirmados/, () => { throw Object.assign(new Error("Violation of PRIMARY KEY"), { number: 2627 }); });
    const r = await confirmar();
    expect([r.status, r.body.mensagem]).toEqual([409, "Este cargo já foi confirmado."]);
  });
});
