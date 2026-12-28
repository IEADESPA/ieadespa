// #271 — "Tirar do cargo", provado PELA ROTA (GET e POST estrutura/tirar/{mandatoId}): só tira quem pode pôr aquele cargo, ninguém tira a si mesmo, o cargo
// fora do alcance responde o mesmo que o que não existe, o motivo é obrigatório e fica na trilha, e quem administra os acessos nunca fica zerado. O banco é
// simulado pelo TEXTO da consulta; o caminho no banco de verdade: tools/e2e-localdb/e2e-271-tirar-do-cargo.js.
let mockRegras = [];
let mockConsultas = [];
let mockFechos = [];
jest.mock("../db", () => {
  const novaRequisicao = (emTransacao = false) => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs }, emTransacao });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) { const v = typeof valor === "function" ? valor(inputs) : valor; return { recordset: v, recordsets: [v, v], rowsAffected: [v.length] }; }
    return { recordset: [], recordsets: [[], []], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() {} async commit() { mockFechos.push("commit"); } async rollback() { mockFechos.push("rollback"); } }
  class Request { constructor(t) { return novaRequisicao(t instanceof Transaction); } }
  return { getPool: async () => ({ request: () => novaRequisicao() }),
    sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
const mockTrilha = jest.fn(async () => true);
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: (...a) => mockTrilha(...a), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));

const auth = require("../auth");
const { hojeBrasilia } = require("../dataBrasilia");
const regras = require("../estrutura");
const { MENSAGEM_ULTIMO } = require("../travaPermissoes");
const handler = require("../../Estrutura/index.js");

const HOJE = hojeBrasilia();
const ANO = Number(HOJE.slice(0, 4));
const FIM = `${ANO}-12-31`;
const MOTIVO = "Posto por engano: era outro irmão com o mesmo nome.";
const quando = (padrao, valor) => mockRegras.unshift([padrao, valor]);
const token = (permissoes, extra) => auth.reassinarSessao({ membroId: 5, nome: "Secretária Exemplo", via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL",
  escopoCongregacoes: "TODAS", permissoes, termosPendentes: [], ...extra });
const DA_GERAL = (extra) => token(["estrutura", "permissoes"], extra);
const SO_ESTRUTURA = () => token(["estrutura", "pessoas"]);
const DO_LOCAL = (nomes, extra) => token(["estrutura"], { nivel: "CONGREGACAO", escopoCongregacoes: nomes, ...extra });
const DA_AREA = (nomes) => token(["estrutura"], { nivel: "AREA", escopoCongregacoes: nomes });
async function chamar({ metodo = "POST", id = 60, token: t = DA_GERAL(), corpo = { motivo: MOTIVO } } = {}) {
  const context = { bindingData: { acao: "tirar", ...(id === undefined ? {} : { id: String(id) }) }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  await handler(context, { method: metodo, query: {}, body: metodo === "GET" ? undefined : corpo, headers: { "x-auth-token": t } });
  return context.res;
}
const RX_MANDATO = /AS CargoDoMandato/;
const RX_FIM = /UPDATE EstruturaMandatos SET EncerradoEm/;
const daGeral = (extra) => ({ MandatoId: 60, CargoId: 21, CargoDoMandato: "Tesoureiro Geral", Posicoes: 1, Posicao: 1, EscopoTipo: "GLOBAL", EscopoId: null, MembroId: 31, Nome: "Pessoa Exemplo",
  CargoMinisterial: null, Sexo: "M", Inicio: `${ANO}-01-01`, Fim: FIM, EncerradoEm: null, PerfilCargoId: null, TermoModelo: null, AceitoEm: null, Confirmado: 1, ...extra });
const daCongregacao = (extra) => daGeral({ CargoId: 3, CargoDoMandato: "Secretário", Posicoes: 2, EscopoTipo: "CONGREGACAO", EscopoId: 2, TermoModelo: "DIRETORIA", Confirmado: 0, ...extra });
const encerrados = () => mockConsultas.filter((c) => RX_FIM.test(c.sql));
const derrubadas = () => mockConsultas.filter((c) => /UPDATE SessoesAtivas SET Encerrada = 1/.test(c.sql)).map((c) => [c.inputs.membroId, c.emTransacao]);
const CARGOS = { 21: ["Tesoureiro Geral", "GERAL", 1], 3: ["Secretário", "CONGREGACAO", 2], 1: ["Dirigente", "CONGREGACAO", 1], 7: ["Pastor de área", "AREA", 1] };

beforeEach(() => {
  mockRegras = []; mockConsultas = []; mockFechos = []; mockTrilha.mockClear();
  quando(/FROM EstruturaCargos WHERE CargoId = @id AND Ativo = 1/, (i) => (CARGOS[i.id] ? [{ CargoId: i.id, Nome: CARGOS[i.id][0], Nivel: CARGOS[i.id][1], Posicoes: CARGOS[i.id][2] }] : []));
  quando(/FROM Congregacoes WHERE CongregacaoId = @id/, (i) => [{ CongregacaoId: i.id, Nome: i.id === 2 ? "Monte Sião" : "Vila Nova" }]);
  quando(/SELECT TOP 1 1 AS Tem FROM EstruturaMandatos/, [{ Tem: 1 }]);
  quando(/sp_getapplock/, [{ resultado: 0 }]);
  quando(RX_MANDATO, [daGeral()]);
  quando(RX_FIM, [{ MandatoId: 60 }]);
});

describe("tirar do cargo (POST estrutura/tirar/{mandatoId})", () => {
  test("a Geral com as Permissões tira: o mandato acaba hoje, o motivo fica na trilha e as sessões caem na mesma transação", async () => {
    const r = await chamar();
    expect([r.status, r.body]).toEqual([200, { sucesso: true, mandatoId: 60, rotulo: "Tesoureiro Geral", lugar: "a Geral", nome: "Pessoa Exemplo" }]);
    const [fim] = encerrados();
    expect([encerrados().length, fim.inputs.id, fim.inputs.hoje, fim.inputs.por, fim.emTransacao]).toEqual([1, 60, HOJE, 5, true]);
    expect(fim.sql).toMatch(/Motivo = N'TIRADO'/);
    expect(fim.sql).toMatch(/WHERE MandatoId = @id AND EncerradoEm IS NULL/);
    expect(derrubadas()).toEqual([[31, true]]);
    expect(mockTrilha.mock.calls[0][1]).toMatchObject({ tabela: "EstruturaMandatos", registroId: 60, acao: "UPDATE", usuarioId: 5,
      dadosAntes: { cargo: "Tesoureiro Geral", membroId: 31, escopoTipo: "GLOBAL" }, dadosDepois: { tiradoDoCargo: true, motivo: "TIRADO", porque: MOTIVO } });
    expect(mockFechos).toEqual(["commit"]);
    // nada do que é à parte se toca: as Permissões, a cadeira de Órgãos, a senha, o termo
    expect(mockConsultas.filter((c) => /(UPDATE|DELETE FROM|DELETE) (Lideranca|Assentos|SenhasPessoa|EstruturaTermos|MembroReferencia|EstruturaAcessosConfirmados)/.test(c.sql))).toEqual([]);
  });
  test("o que espera a confirmação também sai, sem conferir a comunhão, os 90 dias nem a cadeira (era o que prendia o cargo)", async () => {
    quando(RX_MANDATO, [daGeral({ Confirmado: 0 })]);
    expect((await chamar()).status).toBe(200);
    expect(mockConsultas.some((c) => /FROM Assentos|SituacaoMembro/.test(c.sql))).toBe(false);
  });
  test("o que só começa depois sai sem derrubar ninguém agora", async () => {
    quando(RX_MANDATO, [daGeral({ Inicio: `${ANO + 1}-01-01`, Fim: `${ANO + 1}-12-31` })]);
    expect((await chamar()).status).toBe(200);
    expect([encerrados().length, derrubadas()]).toEqual([1, []]);
  });
  test("quem só tem a Estrutura na Geral não tira o cargo da Geral (403), e tira o da congregação", async () => {
    const r = await chamar({ token: SO_ESTRUTURA() });
    expect(r.status).toBe(403);
    expect(encerrados()).toHaveLength(0);
    quando(RX_MANDATO, [daCongregacao()]);
    const c = await chamar({ token: SO_ESTRUTURA() });
    expect([c.status, c.body.rotulo, c.body.lugar]).toEqual([200, "1º secretário", "Monte Sião"]);
  });
  test("ninguém tira a si mesmo", async () => {
    quando(RX_MANDATO, [daGeral({ MembroId: 5 })]);
    const r = await chamar();
    expect([r.status, r.body.mensagem]).toEqual([403, "Ninguém tira a si mesmo do cargo. Peça a outra pessoa que possa pôr este cargo."]);
    expect(encerrados()).toHaveLength(0);
  });
  test("o que não existe, o da Geral visto pelo local, o de outra congregação e o acesso sem cargo dão a MESMA resposta", async () => {
    const respostas = [];
    for (const [linha, t] of [[[], DO_LOCAL(["Monte Sião"])], [[daGeral()], DO_LOCAL(["Monte Sião"])], [[daCongregacao({ EscopoId: 3 })], DO_LOCAL(["Monte Sião"])],
      [[daCongregacao({ PerfilCargoId: 3 })], DO_LOCAL(["Monte Sião"])], [[], DA_GERAL()], [[daCongregacao({ PerfilCargoId: 3 })], DA_GERAL()]]) {
      quando(RX_MANDATO, linha);
      const r = await chamar({ token: t });
      respostas.push(JSON.stringify([r.status, r.body]));
    }
    expect([...new Set(respostas)]).toEqual([JSON.stringify([404, { sucesso: false, mensagem: "Cargo não encontrado." }])]);
    expect(encerrados()).toHaveLength(0);
  });
  test("a congregação tira a diretoria dela, não o dirigente (403); a área tira o dirigente e, com ele no cargo, não a diretoria", async () => {
    quando(RX_MANDATO, [daCongregacao()]);
    expect((await chamar({ token: DO_LOCAL(["Monte Sião"]) })).status).toBe(200);
    expect((await chamar({ token: DA_AREA(["Monte Sião", "Vila Nova"]) })).status).toBe(403);
    quando(RX_MANDATO, [daCongregacao({ CargoId: 1, CargoDoMandato: "Dirigente", Posicoes: 1 })]);
    expect((await chamar({ token: DO_LOCAL(["Monte Sião"]) })).status).toBe(403);
    expect((await chamar({ token: DA_AREA(["Monte Sião", "Vila Nova"]) })).status).toBe(200);
    expect(encerrados()).toHaveLength(2);
  });
  test("o que já acabou é 409: encerrado, vencido, ou tirado por outra pessoa no mesmo instante", async () => {
    for (const x of [{ EncerradoEm: HOJE }, { Inicio: `${ANO - 1}-01-01`, Fim: `${ANO - 1}-12-31` }]) {
      quando(RX_MANDATO, [daGeral(x)]);
      const r = await chamar();
      expect([r.status, r.body.mensagem]).toEqual([409, "Este cargo já acabou."]);
    }
    expect(encerrados()).toHaveLength(0);
    quando(RX_MANDATO, [daGeral()]);
    quando(RX_FIM, []);
    expect((await chamar()).status).toBe(409);
    expect([mockFechos, derrubadas(), mockTrilha.mock.calls.length]).toEqual([["rollback"], [], 0]);
  });
  test("o motivo é obrigatório, de 10 a 500 letras; o lixo é 400 sem ir ao banco; sem a chave recente, 428", async () => {
    for (const corpo of [undefined, null, [], "x", {}, { motivo: "" }, { motivo: "   curto   " }, { motivo: 7 }, { motivo: ["a".repeat(20)] }, { motivo: "a".repeat(501) }]) {
      expect((await chamar({ corpo: corpo === undefined ? null : corpo })).status).toBe(400);
    }
    for (const id of ["0", "-1", "abc", "1.5", "99999999999", "1 OR 1=1"]) for (const metodo of ["GET", "POST"]) expect((await chamar({ metodo, id })).status).toBe(400);
    expect((await chamar({ token: DA_GERAL({ fator: undefined }) })).status).toBe(428);
    expect(mockConsultas).toEqual([]);
  });
  test("a última pessoa que administra os acessos não sai (409) e tudo se desfaz; com outra, ou com o dado à parte em Permissões, sai", async () => {
    let gravou = false;
    quando(RX_FIM, () => { gravou = true; return [{ MandatoId: 60 }]; });
    const administra = (antes, depois) => quando(/WITH Administram AS/, () => [gravou ? depois : antes]);
    const pelo = (antes, depois) => quando(/SELECT DISTINCT em\.MembroId/, () => (gravou ? depois : antes).map((MembroId) => ({ MembroId })));
    administra({ AlvoAdministra: 0, Outros: 0 }, { AlvoAdministra: 0, Outros: 0 });
    pelo([31], []);
    const r = await chamar();
    expect([r.status, r.body.mensagem, mockFechos, derrubadas()]).toEqual([409, MENSAGEM_ULTIMO, ["rollback"], []]);
    // a trava vem antes da gravação: quem tira ao mesmo tempo espera
    const ordem = mockConsultas.map((c) => (/sp_getapplock/.test(c.sql) ? "trava" : RX_FIM.test(c.sql) ? "fim" : null)).filter(Boolean);
    expect(ordem).toEqual(["trava", "fim"]);
    gravou = false; pelo([31, 44], [44]);
    expect((await chamar()).status).toBe(200);
    gravou = false; pelo([], []); administra({ AlvoAdministra: 1, Outros: 0 }, { AlvoAdministra: 1, Outros: 0 });
    expect((await chamar()).status).toBe(200);
    // a trava ocupada: pede para tentar de novo, sem gravar
    mockConsultas = []; gravou = false;
    quando(/sp_getapplock/, [{ resultado: -1 }]);
    const ocupada = await chamar();
    expect([ocupada.status, ocupada.body.mensagem, encerrados().length]).toEqual([409, expect.stringMatching(/Tente de novo/), 0]);
  });
});

describe("a tela (GET estrutura/tirar/{mandatoId})", () => {
  const ver = async (linha, t) => { quando(RX_MANDATO, [linha]); return (await chamar({ metodo: "GET", token: t })).body; };
  test("quem é, o cargo e o que vai acontecer, sem gravar nada", async () => {
    const b = await ver(daGeral());
    expect(b).toMatchObject({ mandatoId: 60, pessoa: "Pessoa Exemplo", rotulo: "Tesoureiro Geral", lugar: { tipo: "GLOBAL", nome: "a Geral" }, situacao: `no cargo até 31/12/${ANO}` });
    const texto = b.vai.map((v) => `${v.forte}${v.texto}`).join(" ");
    for (const t of [/acesso e a cadeira .* acabam na hora/, /em Permissões/, /a senha/i, /vago/, /termo.*não se apaga/i]) expect(texto).toMatch(t);
    expect(encerrados()).toHaveLength(0);
  });
  test("a situação de cada caso; a congregação não fala da cadeira", async () => {
    expect((await ver(daGeral({ Confirmado: 0 }))).situacao).toBe("espera a confirmação");
    expect((await ver(daGeral({ Inicio: `${ANO + 1}-01-01`, Fim: `${ANO + 1}-12-31` }))).situacao).toBe(`começa em 01/01/${ANO + 1}`);
    const c = await ver(daCongregacao());
    expect([c.rotulo, c.situacao]).toEqual(["1º secretário", "falta aceitar o termo"]);
    expect(c.vai.map((v) => `${v.forte}${v.texto}`).join(" ")).not.toMatch(/cadeira/);
    expect((await ver(daCongregacao({ AceitoEm: `${ANO}-01-02T10:00:00Z` }))).situacao).toBe(`no cargo até 31/12/${ANO}`);
  });
  test("quem não pode tirar não abre a tela", async () => {
    expect((await chamar({ metodo: "GET", token: SO_ESTRUTURA() })).status).toBe(403);
    expect((await chamar({ metodo: "GET", token: DO_LOCAL(["Monte Sião"]) })).status).toBe(404);
  });
});

describe("quem vê o \"Tirar\" na diretoria (marcarQuemTira)", () => {
  const GERAL = { nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"] };
  const LOCAL = { nivel: "CONGREGACAO", escopoCongregacoes: ["Monte Sião"], permissoes: ["estrutura"] };
  const cargos = [{ cargoId: 1, nome: "Dirigente", posicoes: 1, ordem: 1, cobrado: true }, { cargoId: 3, nome: "Secretário", posicoes: 2, ordem: 2, cobrado: true }];
  const m = (mandatoId, cargoId, posicao, membroId, extra) => ({ mandatoId, cargoId, posicao, membroId, nome: "Pessoa Exemplo", inicio: `${ANO}-01-01`, fim: FIM, encerradoEm: null, ...extra });
  const mandatos = [m(1, 1, 1, 31), m(2, 3, 1, 32), m(3, 3, 2, 33, { inicio: `${ANO + 1}-01-01`, fim: `${ANO + 1}-12-31` })];
  const tira = (conc, quemVe) => regras.marcarQuemTira(regras.montarDiretoria(cargos, mandatos, HOJE), cargos, [conc], "CONGREGACAO", ["Monte Sião"], quemVe)
    .linhas.map((l) => [l.podeTirar || false, (l.proximo && l.proximo.podeTirar) || false]);
  test("quem põe o cargo, tira: o de hoje e o que começa depois; nunca a si mesmo", () => {
    expect(tira(GERAL, 5)).toEqual([[true, false], [true, false], [false, true]]);
    expect(tira(LOCAL, 5)).toEqual([[false, false], [true, false], [false, true]]);
    expect(tira(GERAL, 32)).toEqual([[true, false], [false, false], [false, true]]);
    expect(tira(GERAL, 33)).toEqual([[true, false], [true, false], [false, false]]);
  });
});
