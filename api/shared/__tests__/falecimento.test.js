// O falecimento (FASE 10, Membros, missão B, fatia 5, #78; r29-falecimento): as regras puras e a rota. A transação é provada no
// tools/e2e-localdb/e2e-111-abandono-e-falecimento.js.
let mockPessoas = {}, mockCargo = null;
jest.mock("../db", () => {
  const novo = () => { const i = {}; const r = { input: (n, _t, v) => { i[n] = v; return r; },
    query: async (t) => ({ recordset: /WHERE m\.MembroId = @id/.test(t) && mockPessoas[i.id] ? [mockPessoas[i.id]]
      : mockCargo && /WITH Administram/.test(t) ? [{ TemCargoVigente: 1, AlvoAdministra: 0, Outros: 3 }] : mockCargo && /FROM @cargos/.test(t) ? [{ EscopoTipo: mockCargo, EscopoId: 1 }]
      : /WHERE AreaId = @id/.test(t) ? [{ Nome: "Vila Nova" }, { Nome: "Monte Sião" }] : /FROM Congregacoes WHERE CongregacaoId/.test(t) ? [{ Nome: "Vila Nova" }] : [] }) }; return r; };
  return { getPool: async () => ({ request: novo }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../dataBrasilia", () => ({ ...jest.requireActual("../dataBrasilia"), hojeBrasilia: () => "2026-11-25" }));
jest.mock("../falecimentoDb", () => ({ lerPrevia: jest.fn(), registrar: jest.fn(), lerFichaGuardada: jest.fn() }));

const auth = require("../auth");
const banco = require("../falecimentoDb");
const regras = require("../falecimento");
const h = require("../../SaidasDoRol/index.js");
const { regraDaTabela } = require("../anexos");

const DEBORA = 50, JOSE = 1044, ZELIA = 1045, DE_FORA = 77;
const sessao = (extra) => auth.reassinarSessao({ membroId: DEBORA, nome: "Débora Lima", via: "SENHA", nivel: "CONGREGACAO", permissoes: ["pessoas"], escopoCongregacoes: ["Vila Nova"],
  termosPendentes: [], ...extra });
async function chamar({ acao, id, metodo = "GET", corpo, token = sessao() }) {
  const context = { bindingData: { acao, id }, log: { error() {}, info() {}, warn() {} } };
  await h(context, { method: metodo, query: {}, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
const registrar = (corpo = {}, token) => chamar({ acao: "falecimento", metodo: "POST", token,
  corpo: { membroId: JOSE, data: "2026-11-18", informadoPor: "Márcia Ribeiro, a filha, por telefone", ...corpo } });
const pessoa = (id, nome, congregacao = "Vila Nova", status = "ATIVO") => ({ MembroId: id, Nome: nome, Status: status, CongregacaoNome: congregacao, ExtensaoNome: null });

beforeEach(() => {
  jest.clearAllMocks();
  mockCargo = null;
  mockPessoas = { [JOSE]: pessoa(JOSE, "José Ribeiro"), [ZELIA]: pessoa(ZELIA, "Zélia Ribeiro"), [DEBORA]: pessoa(DEBORA, "Débora Lima"), [DE_FORA]: pessoa(DE_FORA, "De Fora", "Outra") };
  banco.lerPrevia.mockResolvedValue({ ok: true, pessoa: { membroId: JOSE, nome: "José Ribeiro" }, conjuge: null });
  banco.registrar.mockResolvedValue({ ok: true, falecimentoId: 3, viuvez: null, cargos: [] });
  banco.lerFichaGuardada.mockResolvedValue({ pessoa: { membroId: JOSE, nome: "José Ribeiro" }, linha: [] });
});

describe("a data e quem informou bastam", () => {
  const validar = (corpo, nascimento = "1945-03-10") => regras.validar(corpo, { hoje: "2026-11-25", nascimento });
  test("a data com quem informou: vale, com o texto aparado", () => {
    expect(validar({ data: "2026-11-18", informadoPor: "  Márcia   Ribeiro, a filha " })).toEqual({ ok: true, data: "2026-11-18", informadoPor: "Márcia Ribeiro, a filha" });
    expect(validar({ data: "2026-11-25", informadoPor: "Ana" }, null).ok).toBe(true);
  });
  test("sem a data, a que não existe, a de amanhã ou a de antes do nascimento: recusa com a frase", () => {
    for (const data of [undefined, "", "18/11/2026", "2026-02-30", 20261118, {}]) expect(validar({ data, informadoPor: "Ana" }).mensagem).toBe("Informe a data do falecimento.");
    expect(validar({ data: "2026-11-26", informadoPor: "Ana" }).mensagem).toBe("A data do falecimento não pode ser depois de hoje.");
    expect(validar({ data: "1940-01-01", informadoPor: "Ana" }).mensagem).toBe("A data do falecimento é antes do nascimento que está na ficha. Confira.");
  });
  test("sem quem informou, ou com texto grande demais: recusa", () => {
    for (const informadoPor of [undefined, "", "   ", 5, {}]) expect(validar({ data: "2026-11-18", informadoPor }).mensagem).toBe("Informe quem avisou do falecimento.");
    expect(validar({ data: "2026-11-18", informadoPor: "a".repeat(121) }).mensagem).toBe("Quem informou: até 120 letras.");
  });
});

describe("a ficha de quem faleceu", () => {
  const fontes = {
    membro: { membroId: JOSE, nome: "José Ribeiro", sexo: "M", nascimento: "1945-03-10", congregacao: "Vila Nova", dataBatismo: "1971-05-02", estadoCivil: "CASADO" },
    localBatismo: "Vila Nova", consagracoes: [{ nome: "Diácono", data: "1988-07-10" }],
    cargos: [{ nome: "Tesoureiro (Vila Nova)", inicio: "2004-02-01", fim: "2016-03-01", ativo: false }, { nome: "Porteiro (Área 2)", inicio: "2018-01-01", fim: "2018-06-01", ativo: false }]
  };
  const eventos = [{ tipo: "FALECIMENTO", data: "2026-11-18", titulo: "Falecimento" }, { tipo: "CREDENCIAL_EMITIDA", data: "2010-01-01", titulo: "Credencial emitida (1ª via)" },
    { tipo: "CASAMENTO", data: "1975-09-20", titulo: "Casamento com Zélia Ribeiro" }, { tipo: "ADMISSAO", data: "1971-05-02", titulo: "Entrada no rol de membros (por batismo)" },
    { tipo: "BATISMO_AGUAS", data: "1971-05-02", titulo: "Batismo nas águas", detalhe: "Vila Nova · oficiado por Fulano" }, { tipo: "CONVERSAO", data: null, titulo: "Conversão" }];
  const montar = (extra = {}) => regras.montarFicha({ fontes, eventos, data: "2026-11-18",
    familia: { conjuge: { nome: "Zélia Ribeiro", sexo: "F", viuvo: true }, filhos: 3, netos: 7 },
    registro: { id: 3, informadoPor: "Márcia Ribeiro, a filha", registradoEm: "2026-11-18" }, ...extra });
  test("os fatos, como no desenho", () => {
    expect(montar().fatos).toEqual([["Família", "a Zélia (viúva), 3 filhos, 7 netos"], ["Batismo", "1971, em Vila Nova"], ["Cargo", "diácono, desde 1988"],
      ["Informou", "Márcia Ribeiro, a filha, em 18/11/2026"]]);
    expect(montar().pessoa).toMatchObject({ membroId: JOSE, nome: "José Ribeiro", congregacao: "Vila Nova", faleceuEm: "2026-11-18", idade: 81, sexo: "M" });
  });
  test("o que a ficha não tem não aparece: nada se inventa", () => {
    const vazia = montar({ familia: { conjuge: null, filhos: 0, netos: 0 }, registro: null, eventos: [],
      fontes: { membro: { ...fontes.membro, dataBatismo: null, nascimento: null }, localBatismo: null, consagracoes: [], cargos: [] } });
    expect(vazia.fatos).toEqual([]);
    expect(vazia.pessoa.idade).toBeNull();
    expect(montar({ familia: { conjuge: { nome: "Zélia Ribeiro", sexo: "F", viuvo: false }, filhos: 1, netos: 1 } }).fatos[0][1]).toBe("a Zélia, 1 filho, 1 neto");
  });
  test("a linha do tempo: do mais antigo ao falecimento, com os cargos e sem a papelada", () => {
    expect(montar().linha).toEqual([
      { quando: "1971", texto: "Batismo nas águas, em Vila Nova" }, { quando: "1975", texto: "Casamento com Zélia Ribeiro" }, { quando: "1988", texto: "Consagrado a diácono" },
      { quando: "2004", texto: "Tesoureiro de Vila Nova, por 12 anos" }, { quando: "2018", texto: "Porteiro da Área 2" }, { quando: "18/11/2026", texto: "Falecimento" }]);
  });
});

describe("quem pode registrar", () => {
  test("sem sessão 401; sem a permissão, ou só para ver, 403; a prévia também é de quem age", async () => {
    expect((await registrar({}, null)).status).toBe(401);
    expect((await registrar({}, sessao({ permissoes: ["financeiro"] }))).status).toBe(403);
    const soVe = sessao({ permissoes: ["pessoas_ver"] });
    expect((await registrar({}, soVe)).status).toBe(403);
    expect((await chamar({ acao: "previa-falecimento", id: JOSE, token: soVe })).status).toBe(403);
    expect((await chamar({ acao: "falecido", id: JOSE, token: soVe })).status).toBe(200);
    expect(banco.registrar).not.toHaveBeenCalled();
  });
  test("a de outra congregação, a que não existe e o lixo: a mesma resposta nas três portas", async () => {
    const igual = { sucesso: false, mensagem: "Matrícula não encontrada." };
    for (const id of [DE_FORA, 999, "1 OR 1=1", null, { a: 1 }]) {
      expect([(await registrar({ membroId: id })).status, (await registrar({ membroId: id })).body]).toEqual([200, igual]);
      expect((await chamar({ acao: "previa-falecimento", id })).body).toEqual(igual);
      expect((await chamar({ acao: "falecido", id })).body).toEqual(igual);
    }
    expect(banco.registrar).not.toHaveBeenCalled();
    expect(banco.lerPrevia).not.toHaveBeenCalled();
    expect(banco.lerFichaGuardada).not.toHaveBeenCalled();
  });
  test("a situação na prévia: a disciplina só para quem tem essa permissão sobre a pessoa", async () => {
    for (const [permissoes, ve] of [[["pessoas"], false], [["pessoas", "disciplina"], true]]) {
      await chamar({ acao: "previa-falecimento", id: JOSE, token: sessao({ permissoes }) });
      expect(banco.lerPrevia.mock.calls.at(-1)[2]).toEqual({ membroId: JOSE, hoje: "2026-11-25", veDisciplina: ve });
    }
    const { lerPrevia } = jest.requireActual("../falecimentoDb");
    const saidaRolDb = require("../saidaRolDb"), pool = await require("../db").getPool();
    const ler = async (disciplina, veDisciplina) => {
      jest.spyOn(saidaRolDb, "lerFontesDaCarta").mockResolvedValue({ membro: { membroId: JOSE, nome: "José Ribeiro", sexo: "M", status: "ATIVO", situacaoMembro: "EM_COMUNHAO", nascimento: "1945-03-10" }, cargos: [], disciplina });
      return lerPrevia(pool, { membroId: DEBORA, nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] }, { membroId: JOSE, hoje: "2026-11-25", veDisciplina });
    };
    const casos = [{ julgado: false }, { julgado: true, exclusao: true }, { julgado: true, inicio: "2026-09-01", ate: "2027-03-01" }];
    const sem = await ler(null, false);
    expect(sem.situacao).toEqual({ codigo: "COMUNHAO", rotulo: "membro em comunhão" });
    for (const d of casos) expect(await ler(d, false)).toEqual(sem);
    expect((await ler(casos[0], true)).situacao.codigo).toBe("OBSERVACAO");
    jest.restoreAllMocks();
  });
  test("ninguém registra o próprio falecimento", async () => {
    expect((await registrar({ membroId: DEBORA })).body).toMatchObject({ sucesso: false, mensagem: "Esta é a sua matrícula. Confira a pessoa." });
    expect((await chamar({ acao: "previa-falecimento", id: DEBORA })).body.sucesso).toBe(false);
    expect(banco.registrar).not.toHaveBeenCalled();
  });
  test("quem tem cargo: só a secretaria do nível do cargo ou de cima, com a confirmação recente", async () => {
    const fator = { via: "CHAVE", em: Date.now() };
    mockCargo = "AREA";
    expect((await registrar({}, sessao({ fator }))).status).toBe(403);
    expect((await registrar({}, sessao({ nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"] }))).status).toBe(428);
    expect(banco.registrar).not.toHaveBeenCalled();
    expect((await registrar({}, sessao({ nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"], fator }))).body.sucesso).toBe(true);
    mockCargo = "CONGREGACAO";
    expect((await registrar({}, sessao({ fator }))).body.sucesso).toBe(true);
  });
  test("a ficha de quem está no rol não abre como a de quem faleceu", async () => {
    banco.lerFichaGuardada.mockResolvedValue(null);
    expect((await chamar({ acao: "falecido", id: ZELIA })).body).toEqual({ sucesso: false, mensagem: "Matrícula não encontrada." });
  });
});

describe("registrar", () => {
  test("grava com quem registrou, de onde, e a viuvez só quando a pessoa disse sim", async () => {
    const r = await registrar({ viuvez: true });
    expect(r.body).toEqual({ sucesso: true, falecimentoId: 3, viuvez: null });
    expect(banco.registrar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ membroId: DEBORA }),
      { membroId: JOSE, data: "2026-11-18", informadoPor: "Márcia Ribeiro, a filha, por telefone", viuvez: true, hoje: "2026-11-25" });
    for (const viuvez of [undefined, "true", 1, false]) {
      await registrar({ viuvez });
      expect(banco.registrar.mock.calls.at(-1)[2].viuvez).toBe(false);
    }
  });
  test("a recusa do banco sai com a frase, sem inventar sucesso", async () => {
    banco.registrar.mockResolvedValue({ ok: false, mensagem: "Esta pessoa já saiu do rol de membros." });
    expect((await registrar()).body).toEqual({ sucesso: false, mensagem: "Esta pessoa já saiu do rol de membros." });
  });
  test("a certidão é um anexo do falecimento, no escopo de quem alcança a pessoa", () => {
    const regra = regraDaTabela("Falecimentos");
    expect(regra.permissoes).toEqual(["pessoas"]);
    expect(regra.soGeral).toBeUndefined();
  });
});
