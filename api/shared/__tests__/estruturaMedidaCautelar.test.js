// A MEDIDA CAUTELAR E O CARGO (o R-1 da reconferência da Estrutura, 16/12/2026; a regra em docs/gestao/MUDANCAS.md): enquanto a pessoa tiver medida
// cautelar com o acesso ao sistema suspenso, só a Geral a põe de volta num cargo. O dirigente (ou a área) recebe "Só a Geral pode pôr esta pessoa em
// cargo.", sem o motivo (a medida é só da Geral). Sem isso, o dirigente repunha a 2ª tesoureira suspensa e ela voltava ao Financeiro (o N1 do revisor).
// O banco é simulado pelo TEXTO da consulta.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
    mockConsultas.push({ sql: texto, inputs: { ...inputs } });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) { const v = typeof valor === "function" ? valor(inputs) : valor; return { recordset: v, recordsets: [v, v], rowsAffected: [0] }; }
    return { recordset: [], recordsets: [[], []], rowsAffected: [0] };
  } }; return r; };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return novaRequisicao(); } }
  return { getPool: async () => ({ request: () => novaRequisicao() }),
    sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));

const { getPool } = require("../db");
const estruturaDb = require("../estruturaDb");
const vagoDb = require("../estruturaVagoDb");

const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const gravou = () => mockConsultas.filter((c) => /INSERT INTO EstruturaMandatos|UPDATE EstruturaMandatos/.test(c.sql));
const marcou = () => mockConsultas.filter((c) => /UPDATE MedidasCautelares SET RepostaEm/.test(c.sql));
const daMedida = () => mockConsultas.filter((c) => /FROM MedidasCautelares/.test(c.sql));
beforeEach(() => { mockRegras = []; mockConsultas = []; });

const HOJE = "2026-12-16";
const SO_A_GERAL = "Só a Geral pode pôr esta pessoa em cargo.";
const DIRIGENTE = { membroId: 40, nome: "Dirigente de Monte Sião", nivel: "CONGREGACAO", escopoCongregacoes: ["Monte Sião"],
  _daVisao: [{ nivel: "CONGREGACAO", escopoCongregacoes: ["Monte Sião"] }] };
const GERAL = { membroId: 5, nome: "Secretária Geral", nivel: "GLOBAL", escopoCongregacoes: "TODAS", _daVisao: [{ nivel: "GLOBAL", escopoCongregacoes: "TODAS" }] };
const CARGOS = { 4: { CargoId: 4, Nome: "Dirigente", Nivel: "CONGREGACAO", Posicoes: 1 }, 7: { CargoId: 7, Nome: "Tesoureiro", Nivel: "CONGREGACAO", Posicoes: 2 } };
const pessoa = (id) => ({ MembroId: id, Nome: "Joana Exemplo", CargoMinisterial: null, SituacaoMembro: "EM_COMUNHAO", Status: "ATIVO", Sexo: "F",
  DataAdmissao: "2020-01-10", CongregacaoId: 2, CongregacaoNome: "Monte Sião", NoAlcance: 1 });
function banco({ suspensa }) {
  quando(/FROM EstruturaCargos WHERE CargoId = @id AND Ativo = 1/, (i) => (CARGOS[i.id] ? [CARGOS[i.id]] : []));
  quando(/FROM Congregacoes c WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 2, Nome: "Congregação de Teste" }]);   // aberta (#370)
  quando(/FROM Congregacoes WHERE CongregacaoId = @id AND Ativa = 1/, [{ CongregacaoId: 2, Nome: "Monte Sião" }]);
  quando(/SELECT TOP 1 1 AS Tem FROM EstruturaMandatos/, [{ Tem: 1 }]);   // Monte Sião tem dirigente hoje
  quando(/FROM MembroReferencia m JOIN Congregacoes c/, (i) => [pessoa(Number(i.m))]);
  quando(/FROM MedidasCautelares/, suspensa ? [{ Tem: 1 }] : []);
  quando(/SELECT CongregacaoId FROM MembroReferencia WITH \(UPDLOCK, ROWLOCK\)/, [{ CongregacaoId: 2 }]);
  quando(/INSERT INTO EstruturaMandatos/, [{ MandatoId: 77 }]);
  quando(/INSERT INTO EstruturaTermos/, [{ TermoId: 9 }]);
}
const posse = (extra) => ({ cargoId: 7, posicao: 2, lugarTipo: "CONGREGACAO", lugarId: 2, membroId: 31, inicio: HOJE, fim: "2026-12-31", ...extra });

describe("o \"Dar a posse\" de quem tem medida cautelar que suspende o acesso", () => {
  test("o N1 do revisor: o dirigente repõe a 2ª tesoureira suspensa: 403 \"Só a Geral...\", sem o motivo, nada gravado", async () => {
    banco({ suspensa: true });
    const r = await estruturaDb.porNoCargo(await getPool(), DIRIGENTE, posse(), HOJE);
    expect(r.erro).toEqual({ status: 403, body: { sucesso: false, mensagem: SO_A_GERAL } });
    expect(r.erro.body.mensagem).not.toMatch(/medida|cautelar|suspens/i);
    expect(gravou()).toHaveLength(0);
    expect(marcou()).toHaveLength(0);
  });
  test("a consulta olha só a medida que suspende o acesso, daquela pessoa", async () => {
    banco({ suspensa: true });
    await estruturaDb.porNoCargo(await getPool(), DIRIGENTE, posse(), HOJE);
    expect(daMedida()).toHaveLength(1);
    expect(daMedida()[0].sql).toMatch(/WHERE MembroId = @m AND SuspenderAcessoSistema = 1 AND RepostaEm IS NULL/);
    expect(daMedida()[0].inputs.m).toBe(31);
  });
  test("sem a medida (ou com a medida só das chaves e das contas), o dirigente põe como sempre", async () => {
    banco({ suspensa: false });
    const r = await estruturaDb.porNoCargo(await getPool(), DIRIGENTE, posse(), HOJE);
    expect(r.erro).toBeUndefined();
    expect(gravou().length).toBeGreaterThan(0);
    expect(marcou()).toHaveLength(0);   // só a Geral repõe: quem não é da Geral nunca marca (#224)
  });
  test("a Geral põe a pessoa suspensa (a Geral decide quando repor): passa, sem nem consultar a medida", async () => {
    banco({ suspensa: true });
    const r = await estruturaDb.porNoCargo(await getPool(), GERAL, posse({ cargoId: 4, posicao: 1 }), HOJE);
    expect(r.erro).toBeUndefined();
    expect(gravou().length).toBeGreaterThan(0);
    expect(daMedida()).toHaveLength(0);
    expect(marcou()).toHaveLength(1);   // e a medida deixa de valer, daquela pessoa (#224)
    expect(marcou()[0].inputs).toEqual({ m: 31 });
  });
});

describe("\"O 2º passa a 1º\" de quem tem medida cautelar que suspende o acesso", () => {
  function bancoDoSubir() {
    banco({ suspensa: true });
    quando(/FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId JOIN MembroReferencia p/, [{ MandatoId: 50, CargoId: 7, Posicao: 2,
      EscopoTipo: "CONGREGACAO", EscopoId: 2, MembroId: 31, Inicio: "2026-01-05", Fim: "2026-12-31", EncerradoEm: null, Ano: 2026, PerfilCargoId: null,
      Cargo: "Tesoureiro", Posicoes: 2, Ativo: 1, TermoModelo: null, Nome: "Joana Exemplo", CargoMinisterial: null, Sexo: "F", DataAdmissao: "2020-01-10",
      SituacaoMembro: "EM_COMUNHAO", Status: "ATIVO" }]);
  }
  test("o dirigente não passa a 2ª suspensa a 1º: 403 \"Só a Geral...\", nada gravado; a tela do subir diz o mesmo", async () => {
    bancoDoSubir();
    const r = await vagoDb.subir(await getPool(), DIRIGENTE, 50, HOJE);
    expect(r.erro).toEqual({ status: 403, body: { sucesso: false, mensagem: SO_A_GERAL } });
    expect(gravou()).toHaveLength(0);
    const tela = await vagoDb.telaDoSubir(await getPool(), DIRIGENTE, 50, HOJE);
    expect(tela.erro).toEqual({ status: 403, body: { sucesso: false, mensagem: SO_A_GERAL } });
  });
});
