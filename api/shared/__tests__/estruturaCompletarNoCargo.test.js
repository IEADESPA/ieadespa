// COMPLETAR A FICHA NA HORA DE PÔR NO CARGO (#325, pedido do responsável de 30/12/2026): quem veio da planilha (a situação ARROLAMENTO) aparece na busca de
// "Quem" com o aviso, e a pessoa escolhida traz a ficha a completar, para quem pode completar cadastro; quem não pode vê a quem pedir. As regras do completar
// (shared/arrolamento.js) e da posse (shared/estrutura.js) são as de sempre. O banco é simulado pelo TEXTO da consulta; o caminho de verdade está no e2e-325.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) { const v = typeof valor === "function" ? valor(inputs, texto) : valor; return { recordset: v, recordsets: [v, v], rowsAffected: [0] }; }
    return { recordset: [], recordsets: [[], []], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return novaRequisicao(); } }
  return { getPool: async () => ({ request: () => novaRequisicao() }),
    sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));

const auth = require("../auth");
const { getPool } = require("../db");
const estruturaDb = require("../estruturaDb");
const semCargoDb = require("../estruturaSemCargoDb");
const estrutura = require("../../Estrutura/index.js");

const HOJE = "2026-12-30";
const GERAL = { membroId: 5, nivel: "GLOBAL", escopoCongregacoes: "TODAS", _daVisao: [{ nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura", "permissoes"] }] };
const CARGOS = { 7: { CargoId: 7, Nome: "Tesoureiro", Nivel: "CONGREGACAO", Posicoes: 2 }, 9: { CargoId: 9, Nome: "Tesoureiro Geral", Nivel: "GERAL", Posicoes: 1 } };
const pessoa = (id, extra = {}) => ({ MembroId: id, Nome: "João Exemplo", CargoMinisterial: null, SituacaoMembro: "ARROLAMENTO", Status: "ATIVO", Sexo: "M", DataAdmissao: null,
  CongregacaoId: 2, CongregacaoNome: "Monte Sião", NoAlcance: 1, ...extra });
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
let pessoas;
beforeEach(() => {
  mockRegras = []; mockConsultas = []; pessoas = [pessoa(31)];
  quando(/FROM EstruturaCargos WHERE CargoId = @id AND Ativo = 1/, (i) => (CARGOS[i.id] ? [CARGOS[i.id]] : []));
  quando(/FROM Congregacoes WHERE CongregacaoId = @id AND Ativa = 1/, [{ CongregacaoId: 2, Nome: "Monte Sião" }]);
  // a ficha do arrolamento (arrolamentoDb.lerFicha) e o escopo (escopoRotas.carregarPessoa)
  quando(/AS Veio/, (i) => pessoas.filter((p) => p.MembroId === Number(i.id)).map((p) => ({ ...p, Congregacao: p.CongregacaoNome, Nascimento: "1980-05-04", FormaAdmissao: "BATISMO", DataAdmissao: "2010-03-12", Veio: 1 })));
  quando(/LEFT JOIN ExtensoesTenda/, (i) => pessoas.filter((p) => p.MembroId === Number(i.id)));
  quando(/FROM MembroReferencia m JOIN Congregacoes c/, () => pessoas);
});
const daBusca = () => mockConsultas.find((c) => /SELECT TOP 15/.test(c.sql));

describe("a busca de \"Quem\"", () => {
  const alvo = { cargoId: 9, lugarTipo: "GLOBAL", lugarId: null };
  test("quem precisa completar a ficha aparece, marcado; quem está em comunhão vem sem a marca", async () => {
    pessoas = [pessoa(31), pessoa(32, { SituacaoMembro: "EM_COMUNHAO", DataAdmissao: "2015-02-01" })];
    const r = await estruturaDb.candidatos(await getPool(), GERAL, { ...alvo, busca: "João" }, HOJE);
    expect(r.lista.map((p) => [p.membroId, !!p.completar, p.congregacao])).toEqual([[31, true, "Monte Sião"], [32, false, "Monte Sião"]]);
    expect(daBusca().sql).toMatch(/SituacaoMembro IN \(N'EM_COMUNHAO', N'ARROLAMENTO'\)/);
  });
  test("a data que veio da planilha com menos de 90 dias não tranca a escolha: ela se confere no quadro, onde dá para corrigir", async () => {
    pessoas = [pessoa(31, { DataAdmissao: "2026-12-01" }), pessoa(32, { SituacaoMembro: "EM_COMUNHAO", DataAdmissao: "2026-12-01" })];
    const r = await estruturaDb.candidatos(await getPool(), GERAL, { ...alvo, busca: "João" }, HOJE);
    expect(r.lista[0].aindaNaoPode).toBeNull();
    expect(r.lista[1].aindaNaoPode).toMatch(/^Ainda não pode/);
  });
  test("sem acento e com partes do nome; o \"%\" e o \"_\" digitados continuam valendo como letra", async () => {
    await estruturaDb.candidatos(await getPool(), GERAL, { ...alvo, busca: "  joao   50%_x " }, HOJE);
    expect(daBusca().sql).toMatch(/m\.Nome COLLATE Latin1_General_CI_AI LIKE @busca/);
    expect(daBusca().inputs.busca).toBe("%joao%50\\%\\_x%");
  });
  // #335: quem ordena é o banco, porque o TOP corta a lista antes de ela chegar à tela. A ordem de verdade está provada no e2e-335.
  const NOME = "m.Nome COLLATE Latin1_General_CI_AI";
  const ORDEM = (p) => `ORDER BY CASE WHEN ${NOME} LIKE STUFF(${p}, 1, 1, N'') ESCAPE '\\' THEN 0 WHEN ${NOME} LIKE N'% ' + STUFF(${p}, 1, 1, N'') ESCAPE '\\' THEN 1 ELSE 2 END, ${NOME}`;
  const fimDe = (c) => c.sql.replace(/\s+/g, " ").trim().replace(/^.*(?=ORDER BY)/, "");
  test("primeiro quem começa com o que foi digitado, depois quem tem uma palavra que começa assim, depois o resto (#335)", async () => {
    await estruturaDb.candidatos(await getPool(), GERAL, { ...alvo, busca: "João" }, HOJE);
    expect(fimDe(daBusca())).toBe(ORDEM("@busca"));
    expect(daBusca().inputs.busca).toBe("%João%");
    mockConsultas = [];
    await semCargoDb.quem(await getPool(), "João", HOJE);
    expect(fimDe(daBusca())).toBe(ORDEM("@busca"));
  });
  test("a busca do pastor de área (na área nova e na troca) tem a mesma ordem (#335)", async () => {
    await require("../estruturaAreasDb").buscarPastor(await getPool(), "João", HOJE);
    expect(fimDe(mockConsultas.find((c) => /SELECT TOP 30/.test(c.sql)))).toBe(ORDEM("@q"));
  });
  test("o acesso sem cargo continua só com quem está em comunhão (lá não se completa ficha)", async () => {
    await semCargoDb.quem(await getPool(), "João", HOJE);
    expect(daBusca().sql).toMatch(/SituacaoMembro = N'EM_COMUNHAO'/);
    expect(daBusca().sql).not.toMatch(/ARROLAMENTO/);
  });
});

describe("pôr no cargo sem completar a ficha", () => {
  const pedido = { cargoId: 7, posicao: 1, lugarTipo: "CONGREGACAO", lugarId: 2, membroId: 31, inicio: "2027-01-01", fim: "2027-12-31" };
  test("continua recusado, sem gravar, e a frase diz o que falta", async () => {
    const r = await estruturaDb.porNoCargo(await getPool(), GERAL, pedido, HOJE);
    expect(r.erro).toEqual({ status: 409, body: { sucesso: false, mensagem: "Falta completar a ficha desta pessoa: a situação, como e quando entrou." } });
    expect(mockConsultas.some((c) => /INSERT INTO EstruturaMandatos/.test(c.sql))).toBe(false);
  });
  test("quem está noutra congregação: a mesma frase de quem já é membro (transfira primeiro)", async () => {
    pessoas = [pessoa(31, { CongregacaoNome: "Betel", CongregacaoId: 3, NoAlcance: 0 })];
    const r = await estruturaDb.porNoCargo(await getPool(), GERAL, pedido, HOJE);
    expect(r.erro).toEqual({ status: 409, body: { sucesso: false, mensagem: "João Exemplo é membro de Betel. Para este cargo, transfira primeiro para Monte Sião." } });
  });
});

describe("a pessoa escolhida (GET estrutura/candidatos/{membroId}): a ficha a completar", () => {
  const sessao = (membroId, concessoes) => auth.reassinarSessao({ membroId, via: "SENHA", nivel: concessoes[0].nivel, escopoCongregacoes: concessoes[0].escopoCongregacoes,
    permissoes: concessoes[0].permissoes, concessoes: concessoes.map((c) => ({ origem: "PROPRIA", ...c })), termosPendentes: [] });
  const geral = (...permissoes) => [{ nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes }];
  async function abrir(token, id = 31) {
    const context = { bindingData: { acao: "candidatos", id: String(id) }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
    await estrutura(context, { method: "GET", query: { cargoId: "7", lugarTipo: "CONGREGACAO", lugarId: "2" }, headers: { "x-auth-token": token } });
    return context.res;
  }
  test("quem completa cadastro recebe os campos com o que veio da planilha, e só eles", async () => {
    const r = await abrir(sessao(5, geral("estrutura", "pessoas")));
    expect(r.status).toBe(200);
    expect(r.body.completar).toEqual({ pode: true, ficha: { matricula: 31, nascimento: "1980-05-04", congregacaoId: 2, formaAdmissao: "BATISMO", dataAdmissao: "2010-03-12" } });
  });
  test.each([["sem a permissão do cadastro", geral("estrutura")], ["só vê o cadastro", geral("estrutura", "pessoas_ver")],
    ["o cadastro só de outra congregação", [...geral("estrutura"), { nivel: "CONGREGACAO", escopoCongregacoes: ["Betel"], permissoes: ["pessoas"] }]]])("%s: a quem pedir, sem nenhum dado da ficha", async (_q, concessoes) => {
    const r = await abrir(sessao(5, concessoes));
    expect(r.status).toBe(200);
    expect(r.body.completar).toEqual({ pode: false, motivo: "Falta completar a ficha desta pessoa, e o seu acesso não completa fichas. Peça à secretaria de Monte Sião, à da área ou à Geral. Depois, ponha no cargo." });
  });
  test("ninguém completa a própria ficha", async () => {
    const r = await abrir(sessao(31, geral("estrutura", "pessoas")));
    expect(r.body.completar).toEqual({ pode: false, motivo: "Ninguém completa a própria ficha: peça a outra pessoa da Secretaria." });
  });
  test("quem já está em comunhão: a resposta de antes, sem nada a completar", async () => {
    pessoas = [pessoa(31, { SituacaoMembro: "EM_COMUNHAO", DataAdmissao: "2015-02-01" })];
    const r = await abrir(sessao(5, geral("estrutura", "pessoas")));
    expect(r.body).toEqual({ sucesso: true, jaTem: null });
  });
});
