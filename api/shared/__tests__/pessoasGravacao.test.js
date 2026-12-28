// A gravação da ficha e o desligamento no cadastro de pessoas (GestaoPessoas): a matrícula canônica, a data de saída que fica ao salvar a ficha de quem já
// saiu e a data do dia de Brasília. O banco é simulado por TEXTO da consulta, guardando os parâmetros de cada uma; o comportamento contra o SQL Server está
// em tools/e2e-localdb/e2e-152-acesso.js.
let mockRegras = [];
let mockConsultas = [];
// O cargo de liderança vigente da pessoa (o nível dele decide qual secretaria muda a situação dela no rol); o padrão é um cargo do nível geral.
let mockCargo = { tipo: "GLOBAL", id: null };
jest.mock("../db", () => {
  const executar = async (texto, entradas) => {
    mockConsultas.push({ texto, entradas });
    for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return typeof valor === "function" ? valor(entradas, texto) : valor;
    return { recordset: [], recordsets: [[]], rowsAffected: [0] };
  };
  const novaRequest = () => {
    const entradas = {};
    const r = { input: (nome, ...resto) => { entradas[nome] = resto[resto.length - 1]; return r; }, query: (texto) => executar(texto, entradas), batch: (texto) => executar(texto, entradas) };
    return r;
  };
  class Transaction { async begin() { mockConsultas.push({ texto: "BEGIN" }); } async commit() { mockConsultas.push({ texto: "COMMIT" }); } async rollback() { mockConsultas.push({ texto: "ROLLBACK" }); } request() { return novaRequest(); } }
  class Request { constructor() { return novaRequest(); } }
  const sql = new Proxy({}, { get: (_alvo, nome) => (nome === "Transaction" ? Transaction : nome === "Request" ? Request : () => undefined) });
  return { getPool: async () => ({ request: novaRequest }), sql };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async (_t, d) => { mockConsultas.push({ texto: `TRILHA ${d.acao}` }); return true; }), sha256: () => "" }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));
jest.mock("../vacancia", () => ({ encerrarVinculos: jest.fn(async (_e, _s, id, motivo) => { mockConsultas.push({ texto: `VACANCIA ${id} ${motivo}` }); }) }));
jest.mock("../credencialDb", () => ({ recolherSemFalhar: jest.fn(async () => { mockConsultas.push({ texto: "CREDENCIAL" }); }) }));
jest.mock("../storage", () => ({ urlComSas: (u) => u, urlDocumentoComSas: (u) => u, salvarFoto: jest.fn(), salvarDocumento: jest.fn() }));

const auth = require("../auth");
const hPessoas = require("../../GestaoPessoas/index.js");

const sessao = (membroId, extra = {}) => auth.reassinarSessao({ membroId, via: "SENHA", fator: { via: "CHAVE", em: Date.now() }, nivel: "GLOBAL", permissoes: ["pessoas"],
  escopoCongregacoes: "TODAS", termosPendentes: [], ...extra });
const cab = (token) => ({ "x-forwarded-for": "177.40.1.2:5000, 40.70.146.136:6000", "x-auth-token": token });
async function chamar(metodo, { token, corpo = {}, membroIdRota } = {}) {
  const context = { bindingData: membroIdRota === undefined ? {} : { membroId: membroIdRota }, log: Object.assign(() => {}, { error() {}, info() {}, warn() {}, verbose() {} }) };
  await hPessoas(context, { method: metodo, query: {}, body: corpo, headers: cab(token) });
  return context.res;
}
const gravacoes = () => mockConsultas.filter((c) => /UPDATE MembroReferencia SET Nome|INSERT INTO MembroReferencia|UPDATE MembroReferencia SET Status = 'DESLIGADO'/.test(c.texto));

// A ficha como o banco a devolve na leitura antes de gravar
const fichaNoBanco = (extra = {}) => ({ MembroId: 5, Status: "ATIVO", EmailAnterior: null, MotivoAnterior: null, CargoAnterior: null, DizimistaAnterior: null, SexoAnterior: "F",
  NascimentoAnterior: "1990-01-01", AdmissaoAnterior: "2015-01-01", EstadoCivilAnterior: null, EmProcessoDeCargo: 0, TemExclusao: 0, CongregacaoNome: "Central", ExtensaoNome: null,
  DataSaidaAnterior: null, ...extra });
const membroLido = (extra = {}) => ({ membroId: 5, nome: "Pessoa Cinco", congregacao: "Central", extensao: null, status: "ATIVO", dataNascimento: "1990-01-01", motivoSaida: null, fotoUrl: null, ...extra });
const corpoFicha = (extra = {}) => ({ membroId: 5, nome: "Pessoa Cinco", congregacaoId: 1, status: "ATIVO", dataNascimento: "1990-01-01", dataAdmissao: "2015-01-01", sexo: "F", ...extra });

// O catálogo das situações no rol como as migrações o semeiam (016, 019 e 023), mais uma que a Secretaria desativou. O SQL Server compara sem caixa e sem o
// espaço do fim (a rota usa a sigla que o catálogo devolve). Situação que a Secretaria acrescentou num caso: mockCatalogoExtra.
const CATALOGO_STATUS = [["ATIVO", 1], ["LICENÇA", 1], ["INATIVO", 1], ["DESLIGADO", 1], ["FALECIDO", 1], ["LICENCA_CANDIDATURA", 1], ["TRANSFERIDO", 0]];
let mockCatalogoExtra = [];
// O catálogo das situações do membro (SituacoesMembro), como as migrações o semeiam.
const CATALOGO_SITUACAO = ["CONGREGADO", "EM_COMUNHAO", "SEM_COMUNHAO"];
const noCatalogo = (sigla) => (typeof sigla !== "string" ? undefined
  : [...CATALOGO_STATUS, ...mockCatalogoExtra].find(([s]) => s.toUpperCase() === sigla.replace(/ +$/, "").toUpperCase()));

function regrasDaFicha(ficha) {
  mockRegras = [
    [/FROM StatusMembro WHERE Sigla = @sigla/, (e) => { const l = noCatalogo(e.sigla); return { recordset: l ? [{ Sigla: l[0], Ativa: l[1] }] : [] }; }],
    [/SELECT TOP 1 Nome FROM Congregacoes/, { recordset: [{ Nome: "Central" }] }],
    [/FROM CargosMinisteriais WHERE Sigla/, (e) => ({ recordset: [{ Sigla: String(e.sigla).replace(/ +$/, "").toUpperCase(), x: 1 }] })],
    [/FROM SituacoesMembro WHERE Sigla/, (e) => { const s = String(e.sigla).replace(/ +$/, "").toUpperCase(); return { recordset: CATALOGO_SITUACAO.includes(s) ? [{ Sigla: s, x: 1 }] : [] }; }],
    [/sp_getapplock/, { recordset: [{ resultado: 0 }] }],
    [/SELECT l\.EscopoTipo, l\.EscopoId[\s\S]*?FROM Lideranca l/, () => ({ recordset: mockCargo ? [{ EscopoTipo: mockCargo.tipo, EscopoId: mockCargo.id }] : [] })],
    [/SELECT Nome FROM Congregacoes WHERE CongregacaoId = @id/, { recordset: [{ Nome: "Central" }] }],
    [/SELECT Nome FROM Congregacoes WHERE AreaId = @id/, { recordset: [{ Nome: "Central" }, { Nome: "Vila Nova" }] }],
    [/EmProcessoDeCargo/, () => ({ recordset: ficha ? [ficha] : [] })],
    [/UPDATE MembroReferencia SET Nome/, { recordset: [], rowsAffected: [1] }],
    [/INSERT INTO MembroReferencia/, { recordset: [], rowsAffected: [1] }],
    [/COALESCE\(cm\.Nome, m\.Funcao\)/, () => ({ recordset: [membroLido({ status: ficha ? ficha.Status : "ATIVO" })] })]
  ];
}

beforeEach(() => {
  mockConsultas = [];
  mockCargo = { tipo: "GLOBAL", id: null };
  mockCatalogoExtra = [];
  regrasDaFicha(fichaNoBanco());
});

describe("a matrícula do corpo da ficha", () => {
  test.each([[5.9], ["5.9"], ["05"], [-5], [0], ["5 OR 1=1"], [true], [{ a: 1 }], [2147483648]])("matrícula não canônica (%p): 400 e nada é gravado", async (membroId) => {
    const r = await chamar("POST", { token: sessao(5), corpo: corpoFicha({ membroId, cargoMinisterial: "PASTOR", dizimistaFiel: true }) });
    expect(r.status).toBe(400);
    expect(gravacoes()).toHaveLength(0);
  });

  test("a matrícula em texto com espaço em volta vale como o número", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ membroId: " 5 " }) });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].entradas.id).toBe(5);
  });

  test("a própria ficha com o número certo continua barrada no cargo e no dízimo", async () => {
    const r = await chamar("POST", { token: sessao(5), corpo: corpoFicha({ membroId: 5, cargoMinisterial: "PASTOR" }) });
    expect(r.status).toBe(422);
    expect(gravacoes()).toHaveLength(0);
  });

  test("DELETE com matrícula não canônica na rota: 400, sem tocar no banco", async () => {
    const r = await chamar("DELETE", { token: sessao(77), membroIdRota: "5.9" });
    expect(r.status).toBe(400);
    expect(mockConsultas).toHaveLength(0);
  });
});

describe("a data de saída ao salvar a ficha", () => {
  test("quem já saiu: salvar sem o campo da data de saída mantém a data gravada", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "DESLIGADO", MotivoAnterior: "DESLIGAMENTO", DataSaidaAnterior: "2026-11-20" }));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "DESLIGADO", motivoSaida: "DESLIGAMENTO", telefone: "91900000000" }) });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].entradas.dataSaida).toBe("2026-11-20");
  });

  test("quem já saiu: a data informada no pedido vale", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "FALECIDO", MotivoAnterior: "FALECIMENTO", DataSaidaAnterior: "2026-11-20" }));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "FALECIDO", motivoSaida: "FALECIMENTO", dataSaida: "2026-11-18" }) });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].entradas.dataSaida).toBe("2026-11-18");
  });

  test("a volta ao rol ativo continua limpando a data de saída", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "DESLIGADO", MotivoAnterior: "DESLIGAMENTO", DataSaidaAnterior: "2026-11-20" }));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "ATIVO" }) });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].entradas.dataSaida).toBeNull();
  });

  test.each([["2026-02-30"], ["abc"], ["20/11/2026"], [" 2026-11-20 "], [20261120], [{ a: 1 }], ["x".repeat(5000)]])("data de saída que não é um dia (%p): recusada e nada é gravado", async (dataSaida) => {
    regrasDaFicha(fichaNoBanco({ Status: "DESLIGADO", MotivoAnterior: "DESLIGAMENTO", DataSaidaAnterior: "2026-11-20" }));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "DESLIGADO", motivoSaida: "DESLIGAMENTO", dataSaida }) });
    expect(r.status).toBe(400);
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toMatch(/data de saída/);
    expect(gravacoes()).toHaveLength(0);
  });

  // Regra do responsável (25/11/2026): a data de saída vai de 2006 (a fundação da igreja) até hoje, pelo dia de Brasília.
  describe("de 2006 até hoje", () => {
    const comRelogio = async (agora, fazer) => {
      jest.useFakeTimers({ now: new Date(agora), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
      try { return await fazer(); } finally { jest.useRealTimers(); }
    };
    const salvarComData = (dataSaida) => {
      regrasDaFicha(fichaNoBanco({ Status: "DESLIGADO", MotivoAnterior: "DESLIGAMENTO", DataSaidaAnterior: "2026-11-20" }));
      return chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "DESLIGADO", motivoSaida: "DESLIGAMENTO", dataSaida }) });
    };

    test.each([["2005-12-31"], ["0001-01-01"], ["2026-11-26"], ["9999-12-31"]])("fora da faixa (%p): 400, com a faixa na mensagem, e nada é gravado", async (dataSaida) => {
      const r = await comRelogio("2026-11-26T01:30:00Z", () => salvarComData(dataSaida));   // 25/11, 22h30 em Brasília: o dia 26 ainda é amanhã
      expect(r.status).toBe(400);
      expect(r.body.mensagem).toMatch(/2006/);
      expect(gravacoes()).toHaveLength(0);
    });

    test.each([["2006-01-01"], ["2026-11-25"]])("dentro da faixa (%p): grava a data informada", async (dataSaida) => {
      const r = await comRelogio("2026-11-26T01:30:00Z", () => salvarComData(dataSaida));
      expect(r.status).toBe(200);
      expect(gravacoes()[0].entradas.dataSaida).toBe(dataSaida);
    });

    test.each([[null], [""]])("o vazio (%p) pela API não apaga a data de quem já saiu", async (dataSaida) => {
      const r = await salvarComData(dataSaida);
      expect(r.status).toBe(200);
      expect(gravacoes()[0].entradas.dataSaida).toBe("2026-11-20");
    });
  });

  test("a saída registrada à noite fica com o dia de Brasília, não o de Greenwich", async () => {
    jest.useFakeTimers({ now: new Date("2026-11-26T01:30:00Z"), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });   // 25/11, 22h30 em Brasília
    try {
      const r = await chamar("POST", { token: sessao(77, { fator: { via: "CHAVE", em: Date.now() } }), corpo: corpoFicha({ status: "FALECIDO", motivoSaida: "FALECIMENTO" }) });
      expect(r.status).toBe(200);
      expect(gravacoes()[0].entradas.dataSaida).toBe("2026-11-25");
    } finally { jest.useRealTimers(); }
  });
});

describe("salvar a ficha numa transação só", () => {
  const passos = () => mockConsultas.map((c) => c.texto).filter((t) => /^(BEGIN|COMMIT|ROLLBACK|VACANCIA|TRILHA|CREDENCIAL)|sp_getapplock|UPDATE MembroReferencia SET Nome|UPDATE SessoesAtivas|INSERT INTO CargosMinisteriaisHistorico/.test(t))
    .map((t) => (/sp_getapplock/.test(t) ? "TRAVA" : /UPDATE MembroReferencia SET Nome/.test(t) ? "FICHA" : /UPDATE SessoesAtivas/.test(t) ? "SESSOES" : /CargosMinisteriaisHistorico/.test(t) ? "HISTORICO" : t));
  const vacancia = require("../vacancia");
  const semCargo = [/AlvoAdministra/, { recordset: [{ TemCargoVigente: 0, AlvoAdministra: 0, Outros: 0 }] }];
  beforeEach(() => { mockRegras.unshift(semCargo, [/sp_getapplock/, { recordset: [{ resultado: 0 }] }]); });

  test("a saída do rol (DESLIGADO): a ficha, a vacância e a trilha juntas; a credencial depois do commit", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "DESLIGADO", motivoSaida: "DESLIGAMENTO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(passos()).toEqual(["BEGIN", "TRAVA", "FICHA", "VACANCIA 5 DESLIGAMENTO", "TRILHA Atualizou pessoa", "COMMIT", "CREDENCIAL"]);
  });

  test("a vacância falha no meio: a ficha não fica gravada e o pedido pode ser repetido", async () => {
    vacancia.encerrarVinculos.mockImplementationOnce(async () => { throw new Error("falha passageira"); });
    await expect(chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "DESLIGADO", motivoSaida: "DESLIGAMENTO" }) })).rejects.toThrow("falha passageira");
    expect(passos()).toEqual(["BEGIN", "TRAVA", "FICHA", "ROLLBACK"]);
  });

  test("o falecido sem a causa da saída: a vacância registra FALECIMENTO", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "FALECIDO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(passos()).toContain("VACANCIA 5 FALECIMENTO");
  });

  test("a saída para INATIVO: as sessões caem dentro da mesma transação, sem a trava da escada", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "INATIVO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(passos()).toEqual(["BEGIN", "FICHA", "SESSOES", "TRILHA Atualizou pessoa", "COMMIT"]);
    expect(mockConsultas.find((c) => /UPDATE SessoesAtivas/.test(c.texto)).texto).toMatch(/^SET XACT_ABORT ON;/);
  });

  test("a troca de cargo: o histórico entra na mesma transação, depois da trava da escada", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ cargoMinisterial: "DIACONO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(passos()).toEqual(["BEGIN", "TRAVA", "FICHA", "HISTORICO", "TRILHA Atualizou pessoa", "COMMIT"]);
  });

  test("outra alteração da mesma pessoa em andamento: nada é gravado", async () => {
    mockRegras.unshift([/sp_getapplock/, { recordset: [{ resultado: -1 }] }]);
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ cargoMinisterial: "DIACONO" }) });
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toMatch(/Tente de novo/);
    expect(passos()).toEqual(["BEGIN", "TRAVA", "ROLLBACK"]);
  });

  test("a ficha sem mudança de cargo nem de situação: só a ficha e a trilha, sem a trava", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ telefone: "91900000002" }) });
    expect(r.body.sucesso).toBe(true);
    expect(passos()).toEqual(["BEGIN", "FICHA", "TRILHA Atualizou pessoa", "COMMIT"]);
  });
});

describe("tirar do rol ativo quem tem cargo de liderança", () => {
  const local = () => sessao(77, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"] });
  const geralSemFator = () => sessao(77, { fator: { via: "NENHUM", em: Date.now() } });
  const situacao = (cargo, alvoAdministra = 0, outros = 1) => [/AlvoAdministra/, { recordset: [{ TemCargoVigente: cargo, AlvoAdministra: alvoAdministra, Outros: outros }] }];
  function regrasDoDesligar(sit, existe = true) {
    mockRegras = [
      sit,
      [/AS CongregacaoNome, e\.Nome AS ExtensaoNome FROM MembroReferencia m/, { recordset: existe ? [{ CongregacaoNome: "Central", ExtensaoNome: null }] : [] }],
      [/UPDATE MembroReferencia SET Status = 'DESLIGADO'/, { recordset: [{ MembroId: 5 }], rowsAffected: [1] }],
      [/sp_getapplock/, { recordset: [{ resultado: 0 }] }],
      [/SELECT l\.EscopoTipo, l\.EscopoId[\s\S]*?FROM Lideranca l/, () => ({ recordset: [{ EscopoTipo: mockCargo.tipo, EscopoId: mockCargo.id }] })],
      [/SELECT Nome FROM Congregacoes WHERE CongregacaoId = @id/, { recordset: [{ Nome: "Central" }] }],
      [/SELECT Nome FROM Congregacoes WHERE AreaId = @id/, { recordset: [{ Nome: "Central" }, { Nome: "Vila Nova" }] }]
    ];
  }
  const consultouSituacao = () => mockConsultas.some((c) => /AlvoAdministra/.test(c.texto));

  // Revisão de fora, 26/11/2026 (L3): dois pedidos ao mesmo tempo contra os dois últimos que administram os acessos. A leitura de antes da transação ainda vê
  // o outro; a de dentro, depois da trava única, já vê a outra saída confirmada: este pedido é recusado e nada fica gravado.
  describe("a trava do último administrador também dentro da transação", () => {
    const travouUltimo = () => mockConsultas.some((c) => /sp_getapplock/.test(c.texto || "") && c.entradas && c.entradas.recurso === "acesso_ultimo_admin");
    const corrida = [/AlvoAdministra/, () => ({ recordset: [{ TemCargoVigente: 1, AlvoAdministra: 1, Outros: travouUltimo() ? 0 : 1 }] })];
    const recursos = () => mockConsultas.filter((c) => /sp_getapplock/.test(c.texto || "")).map((c) => c.entradas.recurso);

    test("desligar: recusado e desfeito; a trava única vem depois da trava da escada", async () => {
      regrasDoDesligar(corrida);
      const r = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
      expect(r.body).toMatchObject({ sucesso: false, mensagem: expect.stringMatching(/única que administra os acessos/) });
      expect(gravacoes()).toHaveLength(0);
      expect(mockConsultas.map((c) => c.texto)).toContain("ROLLBACK");
      expect(mockConsultas.map((c) => c.texto)).not.toContain("COMMIT");
      expect(recursos()).toEqual(["escada_5", "acesso_ultimo_admin"]);
    });

    test("a ficha com INATIVO: recusada e desfeita", async () => {
      mockRegras.unshift(corrida);
      const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "INATIVO" }) });
      expect(r.body).toMatchObject({ sucesso: false, mensagem: expect.stringMatching(/única que administra os acessos/) });
      expect(gravacoes()).toHaveLength(0);
      expect(mockConsultas.map((c) => c.texto)).toContain("ROLLBACK");
    });

    test("havendo outro que administra também depois da trava, o desligamento vale", async () => {
      regrasDoDesligar(situacao(1, 1, 1));
      const r = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
      expect(r.body.sucesso).toBe(true);
      expect(recursos()).toEqual(["escada_5", "acesso_ultimo_admin"]);
    });

    test("quem não administra os acessos não entra na fila da trava única", async () => {
      regrasDoDesligar(situacao(1, 0, 1));
      const r = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
      expect(r.body.sucesso).toBe(true);
      expect(recursos()).toEqual(["escada_5"]);
    });
  });

  // Regra do responsável (25/11/2026): a secretaria do nível do cargo, ou de cima, muda a situação no rol (cargo local: local, área e Geral; de área: área e
  // Geral; geral: só a Geral), sempre com a confirmação reforçada.
  describe("o nível do cargo decide qual secretaria muda a situação no rol", () => {
    const area = (extra = {}) => sessao(78, { nivel: "AREA", escopoCongregacoes: ["Central", "Vila Nova"], ...extra });
    const localSemFator = () => sessao(77, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], fator: { via: "NENHUM", em: Date.now() } });

    test("cargo local: a secretaria local desliga, com a confirmação recente", async () => {
      mockCargo = { tipo: "CONGREGACAO", id: 1 };
      regrasDoDesligar(situacao(1));
      const r = await chamar("DELETE", { token: local(), membroIdRota: "5" });
      expect(r.body.sucesso).toBe(true);
      expect(gravacoes()).toHaveLength(1);
    });

    test("cargo local: a secretaria local sem a confirmação recente recebe 428", async () => {
      mockCargo = { tipo: "CONGREGACAO", id: 1 };
      regrasDoDesligar(situacao(1));
      const r = await chamar("DELETE", { token: localSemFator(), membroIdRota: "5" });
      expect(r.status).toBe(428);
      expect(gravacoes()).toHaveLength(0);
    });

    test("cargo local: a ficha com INATIVO pela secretaria local", async () => {
      mockCargo = { tipo: "CONGREGACAO", id: 1 };
      mockRegras.unshift(situacao(1));
      const r = await chamar("POST", { token: local(), corpo: corpoFicha({ status: "INATIVO" }) });
      expect(r.body.sucesso).toBe(true);
      expect(gravacoes()).toHaveLength(1);
    });

    test("cargo de área: a secretaria local é barrada (403); a da área desliga", async () => {
      mockCargo = { tipo: "AREA", id: 3 };
      regrasDoDesligar(situacao(1));
      const barrada = await chamar("DELETE", { token: local(), membroIdRota: "5" });
      expect(barrada.status).toBe(403);
      expect(gravacoes()).toHaveLength(0);
      const daArea = await chamar("DELETE", { token: area(), membroIdRota: "5" });
      expect(daArea.body.sucesso).toBe(true);
      expect(gravacoes()).toHaveLength(1);
    });

    test("cargo de área: a secretaria local com papel de nível acima, mas só com a própria congregação, também é barrada", async () => {
      mockCargo = { tipo: "AREA", id: 3 };
      regrasDoDesligar(situacao(1));
      const r = await chamar("DELETE", { token: sessao(77, { nivel: "GLOBAL", escopoCongregacoes: ["Central"] }), membroIdRota: "5" });
      expect(r.status).toBe(403);
      expect(gravacoes()).toHaveLength(0);
    });

    test("cargo geral: a secretaria da área é barrada; só a Geral", async () => {
      mockCargo = { tipo: "GLOBAL", id: null };
      regrasDoDesligar(situacao(1, 0, 1));
      const r = await chamar("DELETE", { token: area(), membroIdRota: "5" });
      expect(r.status).toBe(403);
      expect(gravacoes()).toHaveLength(0);
      const geral = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
      expect(geral.body.sucesso).toBe(true);
    });

    test("a secretaria de uma Extensão não muda a situação de quem tem cargo da congregação", async () => {
      mockCargo = { tipo: "CONGREGACAO", id: 1 };
      regrasDoDesligar(situacao(1));
      const r = await chamar("DELETE", { token: sessao(79, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], escopoExtensaoNome: "Extensão Norte" }), membroIdRota: "5" });
      expect([403]).toContain(r.status);
      expect(gravacoes()).toHaveLength(0);
    });
  });

  test("desligar: fora do nível geral, 403 e nada muda", async () => {
    regrasDoDesligar(situacao(1));
    const r = await chamar("DELETE", { token: local(), membroIdRota: "5" });
    expect(r.status).toBe(403);
    expect(r.body.mensagem).toMatch(/nível do cargo/);
    expect(gravacoes()).toHaveLength(0);
  });

  test("desligar: o nível geral sem a confirmação recente recebe 428 e nada muda", async () => {
    regrasDoDesligar(situacao(1));
    const r = await chamar("DELETE", { token: geralSemFator(), membroIdRota: "5" });
    expect(r.status).toBe(428);
    expect(r.body.precisaFator).toBe(true);
    expect(gravacoes()).toHaveLength(0);
  });

  test("desligar: nunca a última pessoa que administra os acessos", async () => {
    regrasDoDesligar(situacao(1, 1, 0));
    const r = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
    expect(r.status).toBe(200);
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toMatch(/permissoes/);
    expect(gravacoes()).toHaveLength(0);
  });

  test("desligar: o nível geral com a confirmação recente desliga", async () => {
    regrasDoDesligar(situacao(1, 1, 2));
    const r = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
    expect(r.status).toBe(200);
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()).toHaveLength(1);
  });

  test("desligar quem não tem cargo de liderança: a congregação continua desligando", async () => {
    regrasDoDesligar(situacao(0, 0, 0));
    const r = await chamar("DELETE", { token: local(), membroIdRota: "5" });
    expect(r.status).toBe(200);
    expect(r.body.sucesso).toBe(true);
  });

  test("matrícula que não existe e de fora do escopo: a mesma recusa, sem olhar o cargo", async () => {
    regrasDoDesligar(situacao(1), false);
    const inexistente = await chamar("DELETE", { token: local(), membroIdRota: "5" });
    regrasDoDesligar(situacao(1));
    const fora = await chamar("DELETE", { token: sessao(77, { nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"] }), membroIdRota: "5" });
    expect(inexistente.status).toBe(403);
    expect(fora.status).toBe(403);
    expect(JSON.stringify(inexistente.body)).toBe(JSON.stringify(fora.body));
    expect(consultouSituacao()).toBe(false);
  });

  describe("o desligamento numa transação só", () => {
    const passos = () => mockConsultas.map((c) => c.texto).filter((t) => /^(BEGIN|COMMIT|ROLLBACK|VACANCIA|TRILHA|CREDENCIAL)|sp_getapplock|UPDATE MembroReferencia SET Status = 'DESLIGADO'/.test(t))
      .map((t) => (/sp_getapplock/.test(t) ? "TRAVA" : /UPDATE MembroReferencia/.test(t) ? "STATUS" : t));
    const vacancia = require("../vacancia");

    test("status, vacância e trilha dentro da transação; a credencial depois do commit", async () => {
      regrasDoDesligar(situacao(0, 0, 0));
      const r = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
      expect(r.body.sucesso).toBe(true);
      expect(passos()).toEqual(["BEGIN", "TRAVA", "STATUS", "VACANCIA 5 DESLIGAMENTO", "TRILHA Desligou pessoa", "COMMIT", "CREDENCIAL"]);
      expect(mockConsultas.find((c) => /UPDATE MembroReferencia SET Status = 'DESLIGADO'/.test(c.texto)).texto).toMatch(/^SET XACT_ABORT ON;/);
    });

    test("a vacância falha no meio: nada fica gravado e o pedido pode ser repetido", async () => {
      regrasDoDesligar(situacao(0, 0, 0));
      vacancia.encerrarVinculos.mockImplementationOnce(async () => { throw new Error("falha passageira"); });
      await expect(chamar("DELETE", { token: sessao(77), membroIdRota: "5" })).rejects.toThrow("falha passageira");
      expect(passos()).toEqual(["BEGIN", "TRAVA", "STATUS", "ROLLBACK"]);
      mockConsultas = [];
      const deNovo = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
      expect(deNovo.body.sucesso).toBe(true);
    });

    test("outra alteração da mesma pessoa em andamento: nada muda e pede para tentar de novo", async () => {
      regrasDoDesligar(situacao(0, 0, 0));
      mockRegras.unshift([/sp_getapplock/, { recordset: [{ resultado: -1 }] }]);
      const r = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
      expect(r.body.sucesso).toBe(false);
      expect(r.body.mensagem).toMatch(/Tente de novo/);
      expect(passos()).toEqual(["BEGIN", "TRAVA", "ROLLBACK"]);
    });

    test("quem já saiu do rol (desligado ou falecido): nada muda", async () => {
      regrasDoDesligar(situacao(0, 0, 0));
      mockRegras.unshift([/UPDATE MembroReferencia SET Status = 'DESLIGADO'/, { recordset: [], rowsAffected: [0] }]);
      const r = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
      expect(r.body.sucesso).toBe(false);
      expect(passos()).toEqual(["BEGIN", "TRAVA", "STATUS", "ROLLBACK"]);
      expect(mockConsultas.find((c) => /UPDATE MembroReferencia SET Status = 'DESLIGADO'/.test(c.texto)).texto).toMatch(/Status NOT IN \('DESLIGADO', 'FALECIDO'\)/);
    });
  });

  test.each([["INATIVO"], ["AFASTADO"], ["DESLIGADO"], ["FALECIDO"]])("a ficha com a situação %s: fora do nível geral, 403 e nada muda", async (status) => {
    mockCatalogoExtra = [["AFASTADO", 1]];   // AFASTADO não vem semeado: aqui a Secretaria o pôs no catálogo
    mockRegras.unshift(situacao(1));
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ status }) });
    expect(r.status).toBe(403);
    expect(gravacoes()).toHaveLength(0);
  });

  test("a ficha com a situação DESLIGADO: o nível geral sem a confirmação recente recebe 428", async () => {
    mockRegras.unshift(situacao(1));
    const r = await chamar("POST", { token: geralSemFator(), corpo: corpoFicha({ status: "DESLIGADO" }) });
    expect(r.status).toBe(428);
    expect(gravacoes()).toHaveLength(0);
  });

  test("a ficha com a situação INATIVO: nunca a última pessoa que administra os acessos", async () => {
    mockRegras.unshift(situacao(1, 1, 0));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "INATIVO" }) });
    expect(r.body.sucesso).toBe(false);
    expect(gravacoes()).toHaveLength(0);
  });

  test("quem tem cargo e continua ATIVO: a congregação salva a ficha sem a conferência", async () => {
    mockRegras.unshift(situacao(1));
    // (sem trocar o celular: o contato de quem tem cargo é do nível de cima desde 03/12/2026 — "o e-mail de quem tem cargo de liderança", abaixo)
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ estadoCivil: "CASADO" }) });
    expect(r.status).toBe(200);
    expect(consultouSituacao()).toBe(false);
  });

  test("quem não tem cargo: a congregação muda a situação para INATIVO", async () => {
    mockRegras.unshift(situacao(0, 0, 0));
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ status: "INATIVO" }) });
    expect(r.status).toBe(200);
    expect(gravacoes()).toHaveLength(1);
  });
});

describe("a situação no rol pelo catálogo", () => {
  test.each([["XPTO"], ["AFASTADO"], ["ATIVO' OR '1'='1"], [123], [{ a: 1 }], [["ATIVO"]], [true], ["X".repeat(31)]])("situação fora do catálogo (%p): 400 e nada é gravado", async (status) => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status }) });
    expect(r.status).toBe(400);
    expect(r.body.sucesso).toBe(false);
    expect(r.body.mensagem).toMatch(/situação/i);
    expect(gravacoes()).toHaveLength(0);
  });

  test("a situação que a Secretaria desativou no catálogo não entra de novo", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "TRANSFERIDO" }) });
    expect(r.status).toBe(400);
    expect(gravacoes()).toHaveLength(0);
  });

  test("quem já está numa situação desativada continua nela ao salvar a ficha", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "TRANSFERIDO" }));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "TRANSFERIDO", telefone: "91900000002" }) });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].entradas.status).toBe("TRANSFERIDO");
  });

  test.each([["desligado"], ["DESLIGADO "], ["Desligado"]])("a situação escrita de outro jeito (%p) grava a sigla do catálogo e roda a saída do rol", async (status) => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status, motivoSaida: "DESLIGAMENTO" }) });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].entradas.status).toBe("DESLIGADO");
    expect(mockConsultas.some((c) => c.texto === "VACANCIA 5 DESLIGAMENTO")).toBe(true);
  });

  test("sigla do catálogo maior que a coluna da ficha: 400, sem cortar", async () => {
    mockCatalogoExtra = [["SITUACAO_DE_NOME_LONGO", 1]];
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "SITUACAO_DE_NOME_LONGO" }) });
    expect(r.status).toBe(400);
    expect(gravacoes()).toHaveLength(0);
  });

  test("a gravação só vale se a situação ainda é a que foi lida (outra mudança no meio: 409)", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ telefone: "91900000003" }) });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].texto).toMatch(/AND Status = @statusLido/);
    expect(gravacoes()[0].entradas.statusLido).toBe("ATIVO");
    mockConsultas = [];
    mockRegras.unshift([/UPDATE MembroReferencia SET Nome/, { recordset: [], rowsAffected: [0] }]);
    const r2 = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ telefone: "91900000003" }) });
    expect(r2.status).toBe(409);
    expect(mockConsultas.map((c) => c.texto)).toContain("ROLLBACK");
  });
});

// A licença por candidatura só pela aba "Licença Candidatura" (GestaoLicencasCandidatura): ela grava a licença, o afastamento dos cargos e a volta.
describe("a licença por candidatura não passa pela ficha", () => {
  const semFator = () => sessao(77, { fator: { via: "NENHUM", em: Date.now() } });

  test.each([["LICENCA_CANDIDATURA"], ["licenca_candidatura"]])("pôr em licença pela ficha (%p): 400 com o caminho certo, nada é gravado", async (status) => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status }) });
    expect(r.status).toBe(400);
    expect(r.body.mensagem).toMatch(/Licença Candidatura/);
    expect(gravacoes()).toHaveLength(0);
    expect(mockConsultas.some((c) => /^VACANCIA/.test(c.texto))).toBe(false);
  });

  test("pessoa nova já em licença pela ficha: 400", async () => {
    regrasDaFicha(null);
    // a trava das matrículas aberta (a importação concluída): sem isso a ficha nova pararia antes, no 409 da trava (shared/matriculaNova.js)
    mockRegras.push([/FROM ImportacoesMembros WHERE Situacao/, { recordset: [{ liberadas: 1 }] }]);
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "LICENCA_CANDIDATURA" }) });
    expect(r.status).toBe(400);
    expect(gravacoes()).toHaveLength(0);
  });

  // a licença EM_LICENCA da pessoa (a ficha só recusa a saída enquanto ela está aberta: decisão de 25/11/2026)
  const comLicencaAberta = () => mockRegras.unshift([/SELECT TOP 1 LicencaId FROM LicencasCandidatura/, { recordset: [{ LicencaId: 9 }] }]);

  test.each([["ATIVO"], ["DESLIGADO"], ["INATIVO"], [undefined]])("tirar da licença aberta pela ficha (%p): 409 com o caminho certo, nada é gravado", async (status) => {
    regrasDaFicha(fichaNoBanco({ Status: "LICENCA_CANDIDATURA" }));
    comLicencaAberta();
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status }) });
    expect(r.status).toBe(409);
    expect(r.body.mensagem).toMatch(/Licença Candidatura/);
    expect(r.body.mensagem).toMatch(/"Falecido"/);
    expect(r.body.mensagem).toMatch(/"Desligar"/);
    expect(gravacoes()).toHaveLength(0);
  });

  test("tirar da licença pela ficha sem a confirmação recente: a recusa é a da licença, sem pedir o 428 antes", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "LICENCA_CANDIDATURA" }));
    comLicencaAberta();
    const r = await chamar("POST", { token: semFator(), corpo: corpoFicha({ status: "INATIVO" }) });
    expect(r.status).toBe(409);
  });

  test.each([["ATIVO"], ["INATIVO"]])("em LICENCA_CANDIDATURA sem licença aberta (já encerrada): a ficha aceita %p normalmente, sob a trava e com a conferência na transação", async (status) => {
    regrasDaFicha(fichaNoBanco({ Status: "LICENCA_CANDIDATURA" }));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status }) });
    expect(r.status).toBe(200);
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()).toHaveLength(1);
    expect(gravacoes()[0].entradas.status).toBe(status);
    const textos = mockConsultas.map((c) => c.texto);
    const iBegin = textos.indexOf("BEGIN");
    const iTrava = textos.findIndex((t) => /sp_getapplock/.test(t));
    const iConfere = textos.findIndex((t, i) => i > iBegin && /SELECT TOP 1 LicencaId FROM LicencasCandidatura WITH \(UPDLOCK, HOLDLOCK\)/.test(t));
    const iFicha = textos.findIndex((t) => /UPDATE MembroReferencia SET Nome/.test(t));
    expect(iBegin).toBeGreaterThanOrEqual(0);
    expect(iTrava).toBeGreaterThan(iBegin);
    expect(iConfere).toBeGreaterThan(iTrava);
    expect(iFicha).toBeGreaterThan(iConfere);
    expect(mockConsultas.find((c) => /UPDATE LicencasCandidatura/.test(c.texto))).toBeUndefined();
  });

  test("a licença abre no meio (outra secretaria a registrou enquanto a ficha salvava): 409 com o caminho da licença, nada é gravado", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "LICENCA_CANDIDATURA" }));
    let vez = 0;
    mockRegras.unshift([/SELECT TOP 1 LicencaId FROM LicencasCandidatura/, () => ({ recordset: vez++ === 0 ? [] : [{ LicencaId: 9 }] })]);
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "ATIVO" }) });
    expect(r.status).toBe(409);
    expect(r.body.mensagem).toMatch(/Licença Candidatura/);
    expect(gravacoes()).toHaveLength(0);
    expect(mockConsultas.map((c) => c.texto)).toContain("ROLLBACK");
  });

  test("quem está em licença: salvar o telefone com a mesma situação continua valendo", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "LICENCA_CANDIDATURA" }));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "LICENCA_CANDIDATURA", telefone: "91900000004" }) });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].entradas.status).toBe("LICENCA_CANDIDATURA");
  });
});

describe("as outras datas da ficha", () => {
  const CAMPOS = [["dataNascimento", /nascimento/], ["dataAdmissao", /admissão/], ["dataBatismo", /batismo/], ["dataRitoRecebimento", /rito/], ["dataAfastamento", /afastamento/]];
  const LIXO = [["2026-02-30"], ["abc"], ["20/11/2026"], [" 1990-01-01 "], [19900101], [{ a: 1 }], ["0000-01-01"], ["x".repeat(5000)]];
  const amanha = () => { const d = new Date(`${require("../dataBrasilia").hojeBrasilia()}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

  describe.each(CAMPOS)("%s", (campo, nomeNaMensagem) => {
    test.each(LIXO)("formato que não é um dia (%p): 400 com o nome do campo, nada é gravado", async (valor) => {
      const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ [campo]: valor }) });
      expect(r.status).toBe(400);
      expect(r.body.sucesso).toBe(false);
      expect(r.body.mensagem).toMatch(nomeNaMensagem);
      expect(gravacoes()).toHaveLength(0);
    });

    test.each([[null], [""]])("o vazio (%p) continua valendo (sem a data)", async (valor) => {
      const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ [campo]: valor }) });
      expect(r.status).toBe(200);
      expect(gravacoes()[0].entradas[campo]).toBeNull();
    });
  });

  test.each([["dataNascimento", /nascimento/], ["dataAdmissao", /admissão/], ["dataBatismo", /batismo/]])("%s no futuro (amanhã em Brasília): 400", async (campo, nomeNaMensagem) => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ [campo]: amanha() }) });
    expect(r.status).toBe(400);
    expect(r.body.mensagem).toMatch(nomeNaMensagem);
    expect(r.body.mensagem).toMatch(/futuro/);
    expect(gravacoes()).toHaveLength(0);
  });

  test("as datas certas são gravadas como vieram", async () => {
    const corpo = corpoFicha({ dataBatismo: "2001-06-10", dataRitoRecebimento: "2016-03-20", dataAfastamento: "2020-02-01" });
    const r = await chamar("POST", { token: sessao(77), corpo });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].entradas).toMatchObject({ dataNascimento: "1990-01-01", dataAdmissao: "2015-01-01", dataBatismo: "2001-06-10", dataRitoRecebimento: "2016-03-20", dataAfastamento: "2020-02-01" });
  });
});

// Resposta do responsável (25/11/2026): quem falece durante a licença tem o falecimento gravado pela ficha, e o "Desligar" também vale a partir da licença; nos
// dois casos a licença aberta fecha sozinha, na mesma transação. A volta a ATIVO continua só pela aba da licença.
describe("a saída do rol de quem está em licença por candidatura fecha a licença", () => {
  const passos = () => mockConsultas.map((c) => c.texto).filter((t) => /^(BEGIN|COMMIT|ROLLBACK|VACANCIA|TRILHA|CREDENCIAL)|sp_getapplock|UPDATE MembroReferencia SET (Nome|Status = 'DESLIGADO')|UPDATE LicencasCandidatura/.test(t))
    .map((t) => (/sp_getapplock/.test(t) ? "TRAVA" : /UPDATE MembroReferencia SET Nome/.test(t) ? "FICHA" : /UPDATE MembroReferencia/.test(t) ? "STATUS" : /UPDATE LicencasCandidatura/.test(t) ? "LICENCA" : t.split(" ")[0]));
  const licencaFechada = () => mockConsultas.find((c) => /UPDATE LicencasCandidatura/.test(c.texto));

  test("a ficha grava FALECIDO de quem está em licença: a saída do rol e a licença fechada na mesma transação", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "LICENCA_CANDIDATURA" }));
    mockRegras.unshift([/UPDATE LicencasCandidatura/, { recordset: [], rowsAffected: [1] }]);
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "FALECIDO" }) });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].entradas.status).toBe("FALECIDO");
    expect(passos()).toEqual(["BEGIN", "TRAVA", "FICHA", "VACANCIA", "LICENCA", "TRILHA", "COMMIT", "CREDENCIAL"]);
    expect(licencaFechada().texto).toMatch(/SET Status = 'NAO_RETORNOU'[\s\S]*WHERE MembroId = @m AND Status = 'EM_LICENCA'/);
    expect(licencaFechada().texto).toMatch(/^SET XACT_ABORT ON;/);
    expect(licencaFechada().entradas.obs).toMatch(/falecimento/);
  });

  test("a ficha de quem não está em licença não mexe nas licenças", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "FALECIDO" }) });
    expect(r.status).toBe(200);
    expect(licencaFechada()).toBeUndefined();
  });

  const regrasDoDesligar = (statusAnterior) => {
    mockRegras = [
      [/AlvoAdministra/, { recordset: [{ TemCargoVigente: 0, AlvoAdministra: 0, Outros: 1 }] }],
      [/AS CongregacaoNome, e\.Nome AS ExtensaoNome FROM MembroReferencia m/, { recordset: [{ CongregacaoNome: "Central", ExtensaoNome: null }] }],
      [/UPDATE MembroReferencia SET Status = 'DESLIGADO'/, { recordset: [{ MembroId: 5, StatusAnterior: statusAnterior }], rowsAffected: [1] }],
      [/UPDATE LicencasCandidatura/, { recordset: [], rowsAffected: [1] }],
      [/sp_getapplock/, { recordset: [{ resultado: 0 }] }],
      [/SELECT l\.EscopoTipo, l\.EscopoId[\s\S]*?FROM Lideranca l/, { recordset: [] }]
    ];
  };

  test("desligar quem está em licença: o desligamento e a licença fechada na mesma transação", async () => {
    regrasDoDesligar("LICENCA_CANDIDATURA");
    const r = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
    expect(r.status).toBe(200);
    expect(passos()).toEqual(["BEGIN", "TRAVA", "STATUS", "VACANCIA", "LICENCA", "TRILHA", "COMMIT", "CREDENCIAL"]);
    expect(mockConsultas.find((c) => /UPDATE MembroReferencia SET Status = 'DESLIGADO'/.test(c.texto)).texto).toMatch(/DELETED\.Status AS StatusAnterior/);
    expect(licencaFechada().entradas.obs).toMatch(/desligamento/);
  });

  test("desligar quem não está em licença não mexe nas licenças", async () => {
    regrasDoDesligar("ATIVO");
    const r = await chamar("DELETE", { token: sessao(77), membroIdRota: "5" });
    expect(r.status).toBe(200);
    expect(licencaFechada()).toBeUndefined();
  });
});

// S3 (revisão de fora, 25/11/2026): o e-mail é o destino do código da segunda etapa do login e do "esqueci o PIN". Trocar ou apagar o e-mail de quem tem cargo
// de liderança vigente segue a regra do nível do cargo (shared/nivelDoCargo.js) e pede a confirmação recente (428), como mudar a situação dele no rol. Sem cargo,
// nada muda.
describe("o e-mail de quem tem cargo de liderança", () => {
  const local = (extra = {}) => sessao(77, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], ...extra });
  const localSemFator = () => local({ fator: { via: "NENHUM", em: Date.now() } });
  const comEmail = (extra = {}) => regrasDaFicha(fichaNoBanco({ EmailAnterior: "tesoureira@exemplo.org", ...extra }));

  test.each([["trocado", { email: "joao.outro@exemplo.org" }], ["apagado (vazio)", { email: "" }], ["apagado (null)", { email: null }], ["apagado (sem o campo)", {}]])(
    "cargo geral, e-mail %s pela secretaria local: 403 com a mensagem do nível, e nada é gravado", async (_rotulo, extra) => {
      mockCargo = { tipo: "GLOBAL", id: null };
      comEmail();
      const r = await chamar("POST", { token: local(), corpo: corpoFicha(extra) });
      expect(r.status).toBe(403);
      expect(r.body.mensagem).toMatch(/e-mail/);
      expect(gravacoes()).toHaveLength(0);
    });

  // Decisão do responsável (03/12/2026, na reconferência do login): o e-mail e o celular de quem tem cargo, só a própria pessoa ou a secretaria do NÍVEL DE
  // CIMA (a régua da senha provisória). Antes (25/11) a secretaria do mesmo nível trocava.
  test("cargo local: a secretaria local NÃO troca o e-mail nem o celular (403); a da área troca com a confirmação recente (sem ela, 428)", async () => {
    mockCargo = { tipo: "CONGREGACAO", id: 1 };
    comEmail();
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ email: "nova@exemplo.org" }) });
    expect(r.status).toBe(403);
    expect(r.body.mensagem).toMatch(/nível de cima/);
    comEmail({ EmailAnterior: null, TelefoneAnterior: "(91) 98888-1111" });
    const tel = await chamar("POST", { token: local(), corpo: corpoFicha({ telefone: "(91) 97777-2222" }) });
    expect(tel.status).toBe(403);
    const mesmoNumero = await chamar("POST", { token: local(), corpo: corpoFicha({ telefone: "91 98888 1111" }) });
    expect(mesmoNumero.body.sucesso).toBe(true);
    expect(gravacoes()).toHaveLength(1);
    comEmail();
    const area = (extra = {}) => sessao(78, { nivel: "AREA", escopoCongregacoes: ["Central", "Vila Nova"], ...extra });
    const semFator = await chamar("POST", { token: area({ fator: { via: "NENHUM", em: Date.now() } }), corpo: corpoFicha({ email: "nova@exemplo.org" }) });
    expect(semFator.status).toBe(428);
    const r2 = await chamar("POST", { token: area(), corpo: corpoFicha({ email: "nova@exemplo.org" }) });
    expect(r2.body.sucesso).toBe(true);
    expect(gravacoes().at(-1).entradas.email).toBe("nova@exemplo.org");
  });
  test("cargo local: a própria pessoa troca o próprio e-mail pelo cadastro (com a confirmação recente)", async () => {
    mockCargo = { tipo: "CONGREGACAO", id: 1 };
    comEmail();
    const r = await chamar("POST", { token: sessao(5, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"] }), corpo: corpoFicha({ email: "nova@exemplo.org" }) });
    expect(r.body.sucesso).toBe(true);
  });

  test("cargo geral: a Geral troca, com a confirmação recente", async () => {
    mockCargo = { tipo: "GLOBAL", id: null };
    comEmail();
    const semFator = await chamar("POST", { token: sessao(77, { fator: { via: "NENHUM", em: Date.now() } }), corpo: corpoFicha({ email: "nova@exemplo.org" }) });
    expect(semFator.status).toBe(428);
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ email: "nova@exemplo.org" }) });
    expect(r.body.sucesso).toBe(true);
  });

  test("sem cargo: a secretaria local troca o e-mail como sempre, sem pedir a confirmação recente", async () => {
    mockCargo = null;
    comEmail();
    const r = await chamar("POST", { token: localSemFator(), corpo: corpoFicha({ email: "nova@exemplo.org" }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()).toHaveLength(1);
  });

  test("com cargo, o mesmo e-mail (outra caixa, espaço em volta): não é troca, a ficha salva sem a conferência", async () => {
    mockCargo = { tipo: "GLOBAL", id: null };
    comEmail();
    const r = await chamar("POST", { token: localSemFator(), corpo: corpoFicha({ email: " Tesoureira@Exemplo.org " }) });
    expect(r.body.sucesso).toBe(true);
  });

  test("o 403 de quem está fora do escopo vem antes (a mesma resposta de quem não existe)", async () => {
    mockCargo = { tipo: "GLOBAL", id: null };
    comEmail({ CongregacaoNome: "Vila Nova" });
    const fora = await chamar("POST", { token: local(), corpo: corpoFicha({ email: "x@exemplo.org" }) });
    expect(fora.status).toBe(403);
    expect(fora.body.mensagem).not.toMatch(/e-mail/);
  });
});

// A volta ao rol ativo de quem tem cargo de liderança vigente devolve o acesso do cargo (INATIVO, AFASTADO e LICENÇA não encerram o mandato; o login só exige
// ATIVO): quando a secretaria age pela pessoa que tem cargo, vale a regra do nível do cargo e a confirmação reforçada (regra de 25 e 26/11/2026), como na saída.
describe("a volta ao rol ativo de quem tem cargo de liderança", () => {
  const local = (extra = {}) => sessao(77, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"], ...extra });
  const localSemFator = () => local({ fator: { via: "NENHUM", em: Date.now() } });
  const area = (extra = {}) => sessao(78, { nivel: "AREA", escopoCongregacoes: ["Central", "Vila Nova"], ...extra });
  const inativa = (extra = {}) => regrasDaFicha(fichaNoBanco({ Status: "INATIVO", DataSaidaAnterior: "2026-10-01", ...extra }));

  test("cargo de área: a secretaria local é barrada (403, a mensagem do nível) e nada é gravado; a da área devolve, com a confirmação recente", async () => {
    mockCargo = { tipo: "AREA", id: 3 };
    inativa();
    const barrada = await chamar("POST", { token: local(), corpo: corpoFicha({ status: "ATIVO" }) });
    expect(barrada.status).toBe(403);
    expect(barrada.body.mensagem).toMatch(/nível do cargo/);
    expect(gravacoes()).toHaveLength(0);
    const daArea = await chamar("POST", { token: area(), corpo: corpoFicha({ status: "ATIVO" }) });
    expect(daArea.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas.status).toBe("ATIVO");
  });

  test("cargo geral: a ficha sem o campo da situação (que vale ATIVO) pela secretaria local também é barrada", async () => {
    mockCargo = { tipo: "GLOBAL", id: null };
    inativa();
    const corpo = corpoFicha();
    delete corpo.status;
    const r = await chamar("POST", { token: local(), corpo });
    expect(r.status).toBe(403);
    expect(gravacoes()).toHaveLength(0);
  });

  test("cargo local: a secretaria local devolve com a confirmação recente; sem ela, 428 e nada é gravado", async () => {
    mockCargo = { tipo: "CONGREGACAO", id: 1 };
    inativa();
    const semFator = await chamar("POST", { token: localSemFator(), corpo: corpoFicha({ status: "ATIVO" }) });
    expect(semFator.status).toBe(428);
    expect(gravacoes()).toHaveLength(0);
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ status: "ATIVO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()).toHaveLength(1);
  });

  test.each([["AFASTADO"], ["LICENÇA"]])("cargo geral, vindo de %s: a secretaria da área é barrada", async (anterior) => {
    mockCargo = { tipo: "GLOBAL", id: null };
    inativa({ Status: anterior });
    const r = await chamar("POST", { token: area(), corpo: corpoFicha({ status: "ATIVO" }) });
    expect(r.status).toBe(403);
    expect(gravacoes()).toHaveLength(0);
  });

  test("sem cargo: a secretaria local devolve como sempre, sem pedir a confirmação recente", async () => {
    mockCargo = null;
    inativa();
    const r = await chamar("POST", { token: localSemFator(), corpo: corpoFicha({ status: "ATIVO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()).toHaveLength(1);
  });

  test("com cargo, quem já está ATIVO: salvar a ficha não é volta, segue sem a conferência", async () => {
    mockCargo = { tipo: "GLOBAL", id: null };
    regrasDaFicha(fichaNoBanco());
    const r = await chamar("POST", { token: localSemFator(), corpo: corpoFicha({ status: "ATIVO" }) });
    expect(r.body.sucesso).toBe(true);
  });

  test("o 403 de quem está fora do escopo vem antes (a mesma resposta de quem não existe)", async () => {
    mockCargo = { tipo: "GLOBAL", id: null };
    inativa({ CongregacaoNome: "Vila Nova" });
    const fora = await chamar("POST", { token: local(), corpo: corpoFicha({ status: "ATIVO" }) });
    expect(fora.status).toBe(403);
    expect(fora.body.mensagem).not.toMatch(/nível do cargo/);
    expect(gravacoes()).toHaveLength(0);
  });
});

// E2: o aviso ao e-mail antigo que não sai fica dito na resposta e na trilha; a gravação continua valendo.
describe("o aviso ao e-mail antigo", () => {
  const { enviarEmailNotificacao } = require("../notificacaoEmail");
  const { registrarAuditoria } = require("../auditoria");
  beforeEach(() => { mockCargo = null; enviarEmailNotificacao.mockClear(); registrarAuditoria.mockClear(); regrasDaFicha(fichaNoBanco({ EmailAnterior: "maria@exemplo.org" })); });

  test("o serviço de e-mail recusa (devolve false): a resposta diz que o aviso não saiu e a trilha registra, sem o endereço em claro", async () => {
    enviarEmailNotificacao.mockImplementationOnce(async () => false);
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ email: "outro@exemplo.org" }) });
    expect(r.status).toBe(200);
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()).toHaveLength(1);
    expect(r.body.mensagem).toMatch(/aviso .* não saiu/);
    const trilha = registrarAuditoria.mock.calls.map((c) => c[0]).find((a) => /Aviso da troca de e-mail não enviado/.test(a.acao));
    expect(trilha).toMatchObject({ tabela: "MembroReferencia", registroId: 5, usuarioId: 77, dadosDepois: { emailAnterior: "m***@exemplo.org" } });
    expect(JSON.stringify(trilha)).not.toMatch(/maria@exemplo\.org/);
  });

  test("o envio que lança erro: o mesmo (a gravação vale, a resposta e a trilha dizem)", async () => {
    enviarEmailNotificacao.mockImplementationOnce(async () => { throw new Error("cliente de e-mail"); });
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ email: "outro@exemplo.org" }) });
    expect(r.body.sucesso).toBe(true);
    expect(r.body.mensagem).toMatch(/aviso .* não saiu/);
    expect(registrarAuditoria.mock.calls.some((c) => /não enviado/.test(c[0].acao))).toBe(true);
  });

  test("o aviso que sai: a resposta de sempre e nenhuma trilha a mais", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ email: "outro@exemplo.org" }) });
    expect(r.body.mensagem).toBe("✅ Pessoa atualizada.");
    expect(enviarEmailNotificacao).toHaveBeenCalledTimes(1);
    expect(registrarAuditoria).not.toHaveBeenCalled();
  });

  test("o aviso sai logo depois do commit, antes da releitura da ficha (uma falha na releitura não o perde)", async () => {
    mockRegras.unshift([/COALESCE\(cm\.Nome, m\.Funcao\)/, () => { throw new Error("releitura falhou"); }]);
    await expect(chamar("POST", { token: sessao(77), corpo: corpoFicha({ email: "outro@exemplo.org" }) })).rejects.toThrow("releitura falhou");
    expect(enviarEmailNotificacao).toHaveBeenCalledTimes(1);
  });
});

// L4: de uma situação terminal para a outra (desligado para falecido, ou o contrário), a data de saída gravada fica.
describe("a data de saída entre as situações terminais", () => {
  beforeEach(() => { mockCargo = null; });
  test.each([["DESLIGADO", "FALECIDO"], ["FALECIDO", "DESLIGADO"]])("de %s para %s sem a data no pedido: fica a de 2019", async (antes, depois) => {
    regrasDaFicha(fichaNoBanco({ Status: antes, DataSaidaAnterior: "2019-03-10" }));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: depois }) });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].entradas.dataSaida).toBe("2019-03-10");
  });
  test("de DESLIGADO (sem data gravada) para FALECIDO: hoje, como no Desligar", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "DESLIGADO", DataSaidaAnterior: null }));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "FALECIDO" }) });
    expect(r.status).toBe(200);
    expect(gravacoes()[0].entradas.dataSaida).toBe(require("../dataBrasilia").hojeBrasilia());
  });
  test("de ATIVO para FALECIDO: continua hoje (a entrada no rol de saída de verdade)", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "ATIVO", DataSaidaAnterior: null }));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "FALECIDO" }) });
    expect(gravacoes()[0].entradas.dataSaida).toBe(require("../dataBrasilia").hojeBrasilia());
  });
});

// S5: a consulta da Extensão roda só depois do escopo da pessoa. Fora do escopo, a resposta é a mesma qualquer que seja a Extensão.
describe("a Extensão informada e o escopo", () => {
  const local = () => sessao(77, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"] });
  test("pessoa de outra congregação: a resposta é idêntica com a Extensão desativada dela, com outra e sem Extensão, e a Extensão nem é consultada", async () => {
    mockCargo = null;
    const respostas = [];
    for (const extensaoId of [7, 8, undefined]) {
      mockConsultas = [];
      regrasDaFicha(fichaNoBanco({ CongregacaoNome: "Vila Nova" }));
      mockRegras.unshift([/FROM ExtensoesTenda WHERE ExtensaoId = @id/, (e) => ({ recordset: e.id === 7 ? [{ Nome: "Extensão Desativada" }] : [] })]);
      const r = await chamar("POST", { token: local(), corpo: { membroId: 5, nome: "x", ...(extensaoId ? { extensaoId } : {}) } });
      respostas.push(JSON.stringify(r));
      expect(mockConsultas.some((c) => /FROM ExtensoesTenda WHERE ExtensaoId = @id/.test(c.texto || ""))).toBe(false);
    }
    expect(new Set(respostas).size).toBe(1);
    expect(JSON.parse(respostas[0]).status).toBe(403);
  });
  test("pessoa do escopo com Extensão inválida: a mensagem de sempre", async () => {
    mockCargo = null;
    regrasDaFicha(fichaNoBanco());
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ extensaoId: 8 }) });
    expect(r.body.mensagem).toMatch(/Extensão da Tenda inválida/);
    expect(gravacoes()).toHaveLength(0);
  });
});

// Revisão de fora, 26/11/2026 (L8): o catálogo compara sem caixa e sem o espaço do fim; a ficha grava a sigla que ele devolve, não o texto que veio.
describe("a situação do membro e o cargo ministerial na forma do catálogo", () => {
  test("\"em_comunhao \" é gravada como EM_COMUNHAO", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ situacaoMembro: "em_comunhao " }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas.situacaoMembro).toBe("EM_COMUNHAO");
  });

  test("o cargo escrito em minúsculas é o mesmo cargo do catálogo: gravado como DIACONO, sem contar como troca de cargo", async () => {
    regrasDaFicha(fichaNoBanco({ CargoAnterior: "DIACONO" }));
    const r = await chamar("POST", { token: sessao(77, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"] }), corpo: corpoFicha({ cargoMinisterial: "diacono ", cargoOriginal: "DIACONO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas.cargoMinisterial).toBe("DIACONO");
  });

  test("a situação fora do catálogo continua recusada", async () => {
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ situacaoMembro: "QUALQUER" }) });
    expect(r.body.sucesso).toBe(false);
    expect(gravacoes()).toHaveLength(0);
  });
});

// Revisão de fora, 26/11/2026 (L7): a causa disciplinar que quem salva não vê fica na MESMA saída; numa saída nova (de uma situação que não é de saída para
// DESLIGADO ou FALECIDO) vale a causa enviada, e a vacância recebe a causa nova.
describe("a causa disciplinar oculta não é reaplicada numa saída nova", () => {
  const vacanciaCom = () => mockConsultas.map((c) => c.texto).filter((t) => /^VACANCIA/.test(t));

  test("o readmitido (ATIVO, com a EXCLUSAO antiga) que falece: fica FALECIMENTO, e a vacância recebe FALECIMENTO", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "ATIVO", MotivoAnterior: "EXCLUSAO" }));
    mockRegras.unshift([/AlvoAdministra/, { recordset: [{ TemCargoVigente: 0, AlvoAdministra: 0, Outros: 1 }] }]);
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "FALECIDO", motivoSaida: "FALECIMENTO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas.motivoSaida).toBe("FALECIMENTO");
    expect(vacanciaCom()).toEqual(["VACANCIA 5 FALECIMENTO"]);
  });

  test("o readmitido desligado sem a causa no pedido: a causa antiga não volta (a vacância registra DESLIGAMENTO)", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "ATIVO", MotivoAnterior: "ABANDONO_DIGITAL" }));
    mockRegras.unshift([/AlvoAdministra/, { recordset: [{ TemCargoVigente: 0, AlvoAdministra: 0, Outros: 1 }] }]);
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "DESLIGADO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas.motivoSaida).toBeNull();
    expect(vacanciaCom()).toEqual(["VACANCIA 5 DESLIGAMENTO"]);
  });

  test("a mesma saída (DESLIGADO por EXCLUSAO): quem não vê não apaga nem troca a causa", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "DESLIGADO", MotivoAnterior: "EXCLUSAO", DataSaidaAnterior: "2026-03-01" }));
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "DESLIGADO", motivoSaida: "DESLIGAMENTO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas.motivoSaida).toBe("EXCLUSAO");
  });

  test("de uma saída para a outra (DESLIGADO por EXCLUSAO para FALECIDO): a data e a causa da saída ficam", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "DESLIGADO", MotivoAnterior: "EXCLUSAO", DataSaidaAnterior: "2026-03-01" }));
    mockRegras.unshift([/AlvoAdministra/, { recordset: [{ TemCargoVigente: 0, AlvoAdministra: 0, Outros: 1 }] }]);
    const r = await chamar("POST", { token: sessao(77), corpo: corpoFicha({ status: "FALECIDO", motivoSaida: "FALECIMENTO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas).toMatchObject({ motivoSaida: "EXCLUSAO", dataSaida: "2026-03-01" });
  });

  test("quem vê a disciplina da pessoa grava a causa que mandou, como antes", async () => {
    regrasDaFicha(fichaNoBanco({ Status: "DESLIGADO", MotivoAnterior: "EXCLUSAO", DataSaidaAnterior: "2026-03-01" }));
    const r = await chamar("POST", { token: sessao(77, { permissoes: ["pessoas", "disciplina"] }), corpo: corpoFicha({ status: "DESLIGADO", motivoSaida: "DESLIGAMENTO" }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas.motivoSaida).toBe("DESLIGAMENTO");
  });
});

// Portão de 27/11/2026: a conferência de entrada da ficha (o tipo e o tamanho de cada texto, o formato dos números) vem antes de qualquer leitura da pessoa
// e responde 400 igual para todos. Nenhum pedido passa pelas recusas que dependem da pessoa e depois falha na gravação por causa do que veio no pedido.
describe("a conferência de entrada vem antes de tudo o que depende da pessoa", () => {
  const local = () => sessao(77, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"] });
  const leuAPessoa = () => mockConsultas.some((c) => /EmProcessoDeCargo/.test(c.texto));
  const PESSOAS = [["com exclusão julgada", { TemExclusao: 1 }], ["com processo de cargo", { EmProcessoDeCargo: 1 }], ["sem nada", {}]];

  test.each([
    ["a admissão mudada", { dataAdmissao: "2015-01-02" }],
    ["o nascimento mudado", { dataNascimento: "1990-01-02" }]
  ])("%s com o telefone acima do tamanho: a mesma resposta 400 para as três pessoas, sem ler a pessoa e sem gravar", async (_rotulo, mudanca) => {
    const respostas = [];
    for (const [, extra] of PESSOAS) {
      mockConsultas = [];
      regrasDaFicha(fichaNoBanco(extra));
      const r = await chamar("POST", { token: local(), corpo: corpoFicha({ ...mudanca, telefone: "9".repeat(21) }) });
      expect(r.status).toBe(400);
      expect(leuAPessoa()).toBe(false);
      expect(gravacoes()).toHaveLength(0);
      respostas.push(JSON.stringify(r.body));
    }
    expect(new Set(respostas).size).toBe(1);
    expect(JSON.parse(respostas[0]).mensagem).toMatch(/telefone/i);
  });

  test.each([["dataBatismo"], ["dataRitoRecebimento"], ["dataAfastamento"], ["dataNascimento"], ["dataAdmissao"]])(
    "%s antiga demais, com a admissão mudada: a mesma resposta 400 para as três pessoas, sem ler a pessoa (issue #76)", async (campo) => {
      const respostas = [];
      for (const [, extra] of PESSOAS) {
        mockConsultas = [];
        regrasDaFicha(fichaNoBanco(extra));
        const r = await chamar("POST", { token: local(), corpo: corpoFicha({ dataAdmissao: "2015-01-02", [campo]: "0001-01-01" }) });
        expect(r.status).toBe(400);
        expect(leuAPessoa()).toBe(false);
        expect(gravacoes()).toHaveLength(0);
        respostas.push(JSON.stringify(r.body));
      }
      expect(new Set(respostas).size).toBe(1);
    });

  test.each([
    ["nome", "a".repeat(201)], ["telefone", "9".repeat(21)], ["email", `${"a".repeat(139)}@exemplo.org`], ["origem", "o".repeat(151)],
    ["igrejaAnterior", "i".repeat(151)], ["nomeLidoRito", "n".repeat(201)], ["ministranteRito", "m".repeat(151)], ["situacaoMembro", "S".repeat(31)],
    ["cargoMinisterial", "C".repeat(31)], ["formaAdmissao", "F".repeat(31)], ["estadoCivil", "E".repeat(21)], ["motivoSaida", "M".repeat(201)],
    ["endereco", "r".repeat(301)]
  ])("%s acima do tamanho do cadastro: 400, antes de ler a pessoa", async (campo, valor) => {
    regrasDaFicha(fichaNoBanco({ TemExclusao: 1 }));
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ dataAdmissao: "2015-01-02", [campo]: valor }) });
    expect(r.status).toBe(400);
    expect(r.body.sucesso).toBe(false);
    expect(leuAPessoa()).toBe(false);
    expect(gravacoes()).toHaveLength(0);
  });

  test.each([
    ["telefone", 91900000000], ["nome", ["Pessoa Cinco"]], ["email", { a: 1 }], ["origem", true], ["endereco", 12],
    ["congregacaoId", "abc"], ["departamentoId", "1 OR 1=1"], ["extensaoId", 1.5], ["congregacaoId", 2147483648], ["departamentoId", -3]
  ])("%s num formato que o cadastro não guarda (%p): 400, antes de ler a pessoa", async (campo, valor) => {
    regrasDaFicha(fichaNoBanco({ TemExclusao: 1 }));
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ dataAdmissao: "2015-01-02", [campo]: valor }) });
    expect(r.status).toBe(400);
    expect(leuAPessoa()).toBe(false);
    expect(gravacoes()).toHaveLength(0);
  });

  test.each([
    ["o CPF inválido", { cpf: "123" }], ["o nome da mãe acima do tamanho", { nomeMae: "a".repeat(151) }],
    ["o nome do pai que não é texto", { nomePai: ["Pai"] }], ["a escolaridade fora da lista", { escolaridade: "QUALQUER" }]
  ])("%s, com a admissão mudada: a mesma recusa para as três pessoas, sem ler a pessoa e sem gravar (v10.1b)", async (_rotulo, erro) => {
    const respostas = [];
    for (const [, extra] of PESSOAS) {
      mockConsultas = [];
      regrasDaFicha(fichaNoBanco(extra));
      const r = await chamar("POST", { token: local(), corpo: corpoFicha({ dataAdmissao: "2015-01-02", ...erro }) });
      expect(r.body.sucesso).toBe(false);
      expect(leuAPessoa()).toBe(false);
      expect(gravacoes()).toHaveLength(0);
      respostas.push(JSON.stringify([r.status, r.body]));
    }
    expect(new Set(respostas).size).toBe(1);
  });

  test("no limite de cada campo, grava como antes", async () => {
    mockCargo = null;   // sem cargo de liderança: o e-mail novo não passa pela regra do nível do cargo
    // o celular no limite (20 letras) com um número de verdade: grava só os números com o DDD (reconferência de 09/12/2026, N-1: shared/dadosUnicos.js, lerCelular)
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ nome: "a".repeat(200), telefone: "+55 (091) 98888-7777", email: `${"a".repeat(138)}@exemplo.org`,
      origem: "o".repeat(150), igrejaAnterior: "i".repeat(150), nomeLidoRito: "n".repeat(200), ministranteRito: "m".repeat(150), endereco: "r".repeat(300) }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas).toMatchObject({ telefone: "91988887777", nome: "a".repeat(200) });
  });

  test("os campos vazios (vazio, zero, falso) continuam valendo como \"sem o dado\"", async () => {
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ telefone: "", email: null, origem: 0, igrejaAnterior: false, departamentoId: "", extensaoId: 0 }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas).toMatchObject({ telefone: null, email: null, origem: null, igrejaAnterior: null, departamentoId: null, extensaoId: null });
  });

  test("com o endereço em linhas, a linha única antiga que veio junto não é usada (nem conferida)", async () => {
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ endereco: "r".repeat(301), enderecoPartes: { logradouro: "Rua das Flores", numero: "12" } }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas.endereco).toBe("Rua das Flores, 12");
  });
});

// Reconferência de 09/12/2026 (N-1): o cadastro completo gravava o celular como veio, e "91 98888-7777 zap" (ou com um espaço especial) ganhava no banco a
// chave "#matrícula", que nunca colide. Agora ele passa pela régua de todos os caminhos (shared/dadosUnicos.js, lerCelular): só os números com o DDD.
describe("o celular do cadastro completo: a régua de todos os caminhos", () => {
  const local = () => sessao(77, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"] });
  beforeEach(() => { mockCargo = null; });
  test("com uma palavra, com um espaço especial ou com o +55: grava só os números com o DDD", async () => {
    for (const telefone of ["91 98888-7777 zap", "91\u00a098888-7777", "+55 (91) 98888-7777", "091 98888-7777"]) {
      mockConsultas = [];
      const r = await chamar("POST", { token: local(), corpo: corpoFicha({ telefone }) });
      expect([telefone, r.body.sucesso]).toEqual([telefone, true]);
      expect([telefone, gravacoes()[0].entradas.telefone]).toEqual([telefone, "91988887777"]);
    }
  });
  test("o que não dá um número com o DDD: recusa com a frase da régua, sem gravar", async () => {
    for (const telefone of ["91 98888-7777 r22", "98888-7777", "sem celular"]) {
      mockConsultas = [];
      const r = await chamar("POST", { token: local(), corpo: corpoFicha({ telefone }) });
      expect([telefone, r.body]).toEqual([telefone, { sucesso: false, mensagem: "Celular inválido: informe o número com o DDD (10 ou 11 números)." }]);
      expect(gravacoes()).toHaveLength(0);
    }
  });
  test("o mesmo texto que já está na ficha (a tela antiga reenvia o celular de antes da régua): fica como está e não impede o resto", async () => {
    regrasDaFicha(fichaNoBanco({ TelefoneAnterior: "ramal 22" }));
    const r = await chamar("POST", { token: local(), corpo: corpoFicha({ telefone: "ramal 22" }) });
    expect(r.body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas.telefone).toBe("ramal 22");
  });
});

// 28/12/2026: a data de entrada que já está na ficha. Fora da Secretaria Geral, a ficha inteira também não a apaga (nem deixando o campo de fora) nem a troca
// por uma anterior; preencher a vazia continua podendo (os membros da planilha podem vir sem ela).
describe("a data de entrada que já está na ficha", () => {
  const local = () => sessao(77, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"] });
  const semAData = () => { const c = corpoFicha(); delete c.dataAdmissao; return c; };
  test.each([["apagada", () => corpoFicha({ dataAdmissao: null })], ["fora do pedido", semAData], ["trocada por uma anterior", () => corpoFicha({ dataAdmissao: "2001-01-01" })]])(
    "%s, fora da Geral: 403, a mesma resposta com e sem exclusão julgada, e nada é gravado; a Geral grava", async (_rotulo, corpo) => {
      const respostas = [];
      for (const extra of [{}, { TemExclusao: 1 }]) {
        mockConsultas = [];
        regrasDaFicha(fichaNoBanco(extra));
        const r = await chamar("POST", { token: local(), corpo: corpo() });
        expect(r.status).toBe(403);
        expect(gravacoes()).toHaveLength(0);
        respostas.push(JSON.stringify(r.body));
      }
      expect(new Set(respostas).size).toBe(1);
      expect(JSON.parse(respostas[0]).mensagem).toMatch(/data de entrada.*só a Secretaria Geral/);
      mockConsultas = [];
      regrasDaFicha(fichaNoBanco());
      expect((await chamar("POST", { token: sessao(77), corpo: corpo() })).body.sucesso).toBe(true);
    });
  test("a data vazia: a secretaria da congregação preenche; uma data mais tarde também passa", async () => {
    regrasDaFicha(fichaNoBanco({ AdmissaoAnterior: null }));
    expect((await chamar("POST", { token: local(), corpo: corpoFicha({ dataAdmissao: "2001-01-01" }) })).body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas.dataAdmissao).toBe("2001-01-01");
    regrasDaFicha(fichaNoBanco());
    expect((await chamar("POST", { token: local(), corpo: corpoFicha({ dataAdmissao: "2016-01-01" }) })).body.sucesso).toBe(true);
  });
  test("a data gravada por outra pessoa no mesmo instante não se perde: a gravação confere a data lida", async () => {
    regrasDaFicha(fichaNoBanco({ AdmissaoAnterior: null }));
    await chamar("POST", { token: local(), corpo: corpoFicha({ dataAdmissao: null }) });
    expect(gravacoes()[0].texto).toContain("(DataAdmissao = @admissaoLida OR (DataAdmissao IS NULL AND @admissaoLida IS NULL))");
  });
});

// Fora da Secretaria Geral, quem entra como membro entra com a data de entrada (o congregado ainda não tem).
describe("a data de entrada de quem entra como membro", () => {
  beforeEach(() => { mockCargo = null; });
  const local = () => sessao(77, { nivel: "CONGREGACAO", escopoCongregacoes: ["Central"] });
  const salvar = async (ficha, corpo, token = local()) => { mockConsultas = []; regrasDaFicha(ficha);
    mockRegras.push([/FROM ImportacoesMembros WHERE Situacao/, { recordset: [{ liberadas: 1 }] }]);
    return chamar("POST", { token, corpo: corpoFicha({ dataAdmissao: null, ...corpo }) }); };
  const CONGREGADO = { AdmissaoAnterior: null, SituacaoAnterior: "CONGREGADO" };
  test.each([["pessoa nova em comunhão", null, { situacaoMembro: "EM_COMUNHAO" }], ["pessoa nova sem a situação no pedido", null, {}], ["pessoa nova sem comunhão", null, { situacaoMembro: "SEM_COMUNHAO" }],
    ["o congregado que passa a membro", fichaNoBanco(CONGREGADO), { situacaoMembro: "EM_COMUNHAO" }],
    ["quem volta ao rol em comunhão", fichaNoBanco({ AdmissaoAnterior: null, Status: "DESLIGADO", SituacaoAnterior: "SEM_COMUNHAO" }), { situacaoMembro: "EM_COMUNHAO" }],
    ["quem volta sem a situação no pedido", fichaNoBanco({ AdmissaoAnterior: null, Status: "DESLIGADO", SituacaoAnterior: "SEM_COMUNHAO" }), {}],
    ["quem estava fora do rol, com a situação antiga na ficha", fichaNoBanco({ AdmissaoAnterior: null, Status: "DESLIGADO", SituacaoAnterior: "EM_COMUNHAO" }), { situacaoMembro: "EM_COMUNHAO" }],
    ["quem estava sem comunhão e volta à comunhão", fichaNoBanco({ AdmissaoAnterior: null, SituacaoAnterior: "SEM_COMUNHAO" }), { situacaoMembro: "EM_COMUNHAO" }]])("%s, fora da Geral: pede a data", async (_r, ficha, corpo) => {
    const r = await salvar(ficha, corpo);
    expect(r.status).toBe(400);
    expect(r.body.mensagem).toBe("Informe a data de entrada.");
    expect(gravacoes()).toHaveLength(0);
    expect((await salvar(ficha, { ...corpo, dataAdmissao: "2026-01-10" })).body.sucesso).toBe(true);
  });
  test("o congregado novo não tem data de entrada; a ficha do membro que já está sem a data continua se editando; a Geral cadastra sem ela", async () => {
    expect((await salvar(null, { situacaoMembro: "CONGREGADO" })).body.sucesso).toBe(true);
    expect((await salvar(fichaNoBanco(CONGREGADO), { situacaoMembro: "CONGREGADO" })).body.sucesso).toBe(true);
    for (const SituacaoAnterior of ["EM_COMUNHAO", null, "ARROLAMENTO"]) for (const Status of ["ATIVO", "INATIVO"]) {
      expect((await salvar(fichaNoBanco({ AdmissaoAnterior: null, SituacaoAnterior, Status }), { situacaoMembro: "EM_COMUNHAO" })).body.sucesso).toBe(true);
    }
    expect((await salvar(null, { situacaoMembro: "EM_COMUNHAO" }, sessao(77))).body.sucesso).toBe(true);
    expect((await salvar(fichaNoBanco({ AdmissaoAnterior: null, Status: "DESLIGADO", SituacaoAnterior: "SEM_COMUNHAO" }), { situacaoMembro: "EM_COMUNHAO" }, sessao(77))).body.sucesso).toBe(true);
  });
  test("o congregado que fica inativo não precisa da data; quem continua sem comunhão também não", async () => {
    expect((await salvar(fichaNoBanco(CONGREGADO), { status: "INATIVO" })).body.sucesso).toBe(true);
    expect((await salvar(fichaNoBanco({ AdmissaoAnterior: null, SituacaoAnterior: "SEM_COMUNHAO" }), { situacaoMembro: "SEM_COMUNHAO" })).body.sucesso).toBe(true);
  });
  test("quem foi membro com data e volta: a data fica, e o pedido sem ela é recusado como em qualquer ficha que já a tem", async () => {
    const fora = fichaNoBanco({ Status: "DESLIGADO", SituacaoAnterior: "SEM_COMUNHAO" });
    const semData = await salvar(fora, { situacaoMembro: "EM_COMUNHAO" });
    expect(semData.status).toBe(403);
    expect(gravacoes()).toHaveLength(0);
    expect((await salvar(fora, { situacaoMembro: "EM_COMUNHAO", dataAdmissao: "2015-01-01" })).body.sucesso).toBe(true);
    expect(gravacoes()[0].entradas.dataAdmissao).toBe("2015-01-01");
  });
});
