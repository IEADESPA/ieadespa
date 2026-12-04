// A mescla do acesso parte 3 no Membros (26/11/2026; regra do responsável de 25 e 26/11): quando a secretaria age pela pessoa que tem cargo de liderança
// vigente, vale a regra do nível do cargo (a secretaria do nível do cargo ou de cima) e a confirmação recente (428). Juntar duas fichas mexe no acesso dessa
// pessoa: a ficha que sai perde as sessões, os cargos passam para a ficha que fica (a matrícula da entrada muda) e o e-mail escolhido pode trocar (é por ele
// que chega o código de acesso). Desfazer a junção mexe de novo nos dois. A conferência vem DEPOIS do escopo: fora do escopo e inexistente continuam iguais.
let mockRegras = [];
jest.mock("../db", () => {
  const rodar = async (texto, inputs) => {
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] };
    return { recordset: [], rowsAffected: [0] };
  };
  const novaRequisicao = () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: (texto) => rodar(texto, inputs) }; return r; };
  const sql = new Proxy({}, { get: (_a, prop) => (typeof prop === "string" && /^[A-Z]/.test(prop) ? () => undefined : undefined) });
  return { getPool: async () => ({ request: novaRequisicao }), sql };
});
let mockEmails = [];
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async (e) => { mockEmails.push(e); return true; }), enviarEmailComunicado: jest.fn(async () => ({ ok: false })) }));
jest.mock("../juntarFichasDb", () => ({
  juntar: jest.fn(async () => ({ sucesso: true, juncaoId: 1 })),
  desfazer: jest.fn(async () => ({ sucesso: true })),
  DIAS_DESFAZER: 30
}));

const auth = require("../auth");
const db = require("../juntarFichasDb");
const handler = require("../../FichasRepetidas/index.js");

async function chamar(acao, corpo, token) {
  const context = { bindingData: { acao }, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  await handler(context, { method: "POST", query: {}, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const tokenDe = (membroId, extra = {}) => auth.reassinarSessao({ membroId, permissoes: [], escopoCongregacoes: [], termosPendentes: [], ...extra });
const fator = () => ({ via: "CHAVE", em: Date.now() });
const LOCAL = (comFator = true) => tokenDe(5, { via: "SENHA", ...(comFator ? { fator: fator() } : {}), nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], permissoes: ["pessoas"] });
const GERAL = (comFator = true) => tokenDe(1, { via: "SENHA", ...(comFator ? { fator: fator() } : {}), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"] });

const FICHAS = { 10: { Nome: "Ana", CongregacaoNome: "Central" }, 11: { Nome: "Ana S.", CongregacaoNome: "Central" }, 20: { Nome: "Beto", CongregacaoNome: "Vila Nova" } };
let CARGOS;
beforeEach(() => {
  mockRegras = [];
  CARGOS = {};
  db.juntar.mockClear();
  db.desfazer.mockClear();
  quando(/SELECT m\.MembroId, m\.Nome, m\.Status, c\.Nome AS CongregacaoNome/, (i) => (FICHAS[i.id] ? [{ MembroId: i.id, Status: "ATIVO", ExtensaoNome: null, ...FICHAS[i.id] }] : []));
  quando(/FROM Lideranca l WHERE l\.MembroId = @id/, (i) => CARGOS[Number(i.id)] || []);
  quando(/FROM JuncoesFichas WHERE JuncaoId = @id/, (i) => (Number(i.id) === 7 ? [{ MatriculaFica: 10, MatriculaSai: 11 }] : []));
});

describe("juntar fichas de quem tem cargo de liderança", () => {
  test("sem cargo nas duas: a secretaria local junta como antes (sem a confirmação recente)", async () => {
    const r = await chamar("juntar", { a: 10, b: 11, escolhas: {}, versao: "x" }, LOCAL(false));
    expect(r.body.sucesso).toBe(true);
    expect(db.juntar).toHaveBeenCalledTimes(1);
  });
  test("uma das fichas tem cargo geral: a secretaria local não junta (403, nada chamado); a Geral junta só com a confirmação recente", async () => {
    CARGOS[11] = [{ EscopoTipo: "GLOBAL", EscopoId: null }];
    const local = await chamar("juntar", { a: 10, b: 11, escolhas: {}, versao: "x" }, LOCAL());
    expect(local.status).toBe(403);
    expect(local.body.mensagem).toMatch(/junta as fichas/);
    expect((await chamar("juntar", { a: 10, b: 11, escolhas: {}, versao: "x" }, GERAL(false))).status).toBe(428);
    expect(db.juntar).not.toHaveBeenCalled();
    expect((await chamar("juntar", { a: 10, b: 11, escolhas: {}, versao: "x" }, GERAL())).body.sucesso).toBe(true);
    expect(db.juntar).toHaveBeenCalledTimes(1);
  });
  test("fora do escopo continua a resposta da camada (não diz se a pessoa tem cargo)", async () => {
    CARGOS[20] = [{ EscopoTipo: "GLOBAL", EscopoId: null }];
    await chamar("juntar", { a: 10, b: 20, escolhas: {}, versao: "x" }, LOCAL());
    expect(db.juntar).toHaveBeenCalledTimes(1);   // quem decide "não encontrada" é a camada, como antes
  });
  test("desfazer a junção de quem tem cargo pede a confirmação recente", async () => {
    CARGOS[10] = [{ EscopoTipo: "GLOBAL", EscopoId: null }];
    expect((await chamar("desfazer", { juncaoId: 7, motivo: "engano" }, GERAL(false))).status).toBe(428);
    expect(db.desfazer).not.toHaveBeenCalled();
    expect((await chamar("desfazer", { juncaoId: 7, motivo: "engano" }, GERAL())).body.sucesso).toBe(true);
  });
});

// Decisão do responsável (03/12/2026, na reconferência do login): juntar a ficha de quem tem cargo segue a régua do NÍVEL DE CIMA (a da senha provisória):
// o cargo passa para a ficha que fica, e quem junta não pode ser a secretaria do mesmo nível. Na Geral, outra pessoa da Secretaria Geral, com o aviso no sino.
describe("juntar a ficha de quem tem cargo: o nível de cima", () => {
  const AREA = () => tokenDe(7, { via: "SENHA", fator: fator(), nivel: "AREA", escopoCongregacoes: ["Central", "Vila Nova"], permissoes: ["pessoas"] });
  let avisos;
  beforeEach(() => {
    avisos = [];
    quando(/SELECT Nome FROM Congregacoes WHERE CongregacaoId = @id/, [{ Nome: "Central" }]);
    quando(/INSERT INTO Notificacoes/, (i) => { avisos.push(i); return [{ NotificacaoId: avisos.length }]; });
  });
  test("cargo da congregação na ficha que sai: a secretaria da MESMA congregação não junta (403, nada chamado); a da área junta", async () => {
    CARGOS[11] = [{ EscopoTipo: "CONGREGACAO", EscopoId: 1 }];
    const local = await chamar("juntar", { a: 10, b: 11, escolhas: {}, versao: "x" }, LOCAL());
    expect(local.status).toBe(403);
    expect(local.body.mensagem).toMatch(/nível de cima/);
    expect(db.juntar).not.toHaveBeenCalled();
    expect((await chamar("juntar", { a: 10, b: 11, escolhas: {}, versao: "x" }, AREA())).body.sucesso).toBe(true);
    expect(db.juntar).toHaveBeenCalledTimes(1);
    expect(avisos).toHaveLength(0);                                          // o aviso é só do cargo da Geral
  });
  test("cargo da Geral: outra pessoa da Geral junta, e o Presidente recebe o aviso no sino (com a trilha da junção)", async () => {
    CARGOS[11] = [{ EscopoTipo: "GLOBAL", EscopoId: null }];
    quando(/p\.Nome = N'Presidente'/, [{ MembroId: 3, Nome: "Pr. Presidente de Mentira" }]);
    quando(/SELECT TOP 1 AuditId FROM AuditLog/, (i) => (i.t === "JuncoesFichas" && Number(i.m) === 1 ? [{ AuditId: 555 }] : []));
    const r = await chamar("juntar", { a: 10, b: 11, escolhas: {}, versao: "x" }, GERAL());
    expect(r.body.sucesso).toBe(true);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ regraChave: "ACESSO_DE_CARGO_DA_GERAL", destinatarioMembroId: 3, referenciaTabela: "AuditLog", referenciaId: 555 });
    expect(avisos[0].mensagem).toMatch(/10/);
    expect(avisos[0].mensagem).toMatch(/11/);
  });
  // Decisão do Presidente de 04/12/2026: o cargo que chega pela junção (só a ficha que sai tinha o cargo) segue a regra do cargo que chega: a camada já
  // zerou o acesso de antes da ficha que fica; a rota manda o link para o e-mail que ficou (o da ficha que tinha o cargo) e, na Geral, um aviso só.
  test("o cargo chegou pela junção: o link vai para o e-mail da ficha que ficou e a resposta diz (sem o endereço nem o campo interno)", async () => {
    mockEmails = [];
    CARGOS[11] = [{ EscopoTipo: "CONGREGACAO", EscopoId: 1 }];
    const links = [];
    quando(/SELECT Nome, Email FROM MembroReferencia WHERE MembroId = @m/, (i) => (Number(i.m) === 10 ? [{ Nome: "Ana", Email: "ana.cargo@exemplo.org" }] : []));
    quando(/INSERT INTO LinksCriarSenha/, (i) => { links.push(i); return [{ LinkId: 41 }]; });
    db.juntar.mockResolvedValueOnce({ sucesso: true, status: 200, mensagem: "Fichas juntadas: a 11 deixou de existir e o histórico das duas está na 10. O cargo veio da 11 e passou para a 10.",
      juncaoId: 1, fica: 10, sai: 11, cargoChegou: { membroId: 10, origem: "JUNCAO", sessoesEncerradas: 2 } });
    const r = await chamar("juntar", { a: 10, b: 11, escolhas: {}, versao: "x" }, AREA());
    expect(r.body.sucesso).toBe(true);
    expect(r.body.cargoChegou).toBeUndefined();
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ m: 10, motivo: "JUNCAO", por: 7 });
    expect(mockEmails).toHaveLength(1);
    expect(mockEmails[0].email).toBe("ana.cargo@exemplo.org");
    expect(mockEmails[0].mensagem).toMatch(/#criar-senha=[A-Za-z0-9_-]{43}/);
    expect(r.body.mensagem).toMatch(/passou para a 10\. A senha e os aparelhos de antes desta pessoa deixaram de valer; o link para ela criar a senha foi para o e-mail/);
    expect(r.body.mensagem).not.toMatch(/ana\.cargo|exemplo\.org/);
    expect(avisos).toHaveLength(0);
  });
  test("o cargo da Geral chegou pela junção: um aviso só ao Presidente, que diz o que aconteceu com o link", async () => {
    mockEmails = [];
    CARGOS[11] = [{ EscopoTipo: "GLOBAL", EscopoId: null }];
    quando(/p\.Nome = N'Presidente'/, [{ MembroId: 3, Nome: "Pr. Presidente de Mentira" }]);
    db.juntar.mockResolvedValueOnce({ sucesso: true, status: 200, mensagem: "Fichas juntadas.", juncaoId: 1, fica: 10, sai: 11,
      cargoChegou: { membroId: 10, origem: "JUNCAO", sessoesEncerradas: 0 } });
    const r = await chamar("juntar", { a: 10, b: 11, escolhas: {}, versao: "x" }, GERAL());
    expect(r.body.sucesso).toBe(true);
    expect(mockEmails).toHaveLength(0);                                    // a ficha que ficou não tem e-mail: nada de link
    expect(r.body.mensagem).toMatch(/nível de cima/);
    expect(avisos).toHaveLength(1);
    expect(avisos[0].mensagem).toMatch(/a ficha não tem e-mail/);
  });
  test("a junção recusada pela camada (nada mudou) não avisa ninguém", async () => {
    CARGOS[11] = [{ EscopoTipo: "GLOBAL", EscopoId: null }];
    quando(/p\.Nome = N'Presidente'/, [{ MembroId: 3, Nome: "Pr. Presidente de Mentira" }]);
    db.juntar.mockResolvedValueOnce({ sucesso: false, status: 409, mensagem: "As fichas mudaram enquanto você conferia." });
    const r = await chamar("juntar", { a: 10, b: 11, escolhas: {}, versao: "x" }, GERAL());
    expect(r.body.sucesso).toBe(false);
    expect(avisos).toHaveLength(0);
  });
});
