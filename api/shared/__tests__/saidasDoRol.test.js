// As saídas do rol pela secretaria (SaidasDoRol, FASE 10, Membros, missão B, fatia 3, #78; r29-saida e r31-pedido): quem pode ver e quem pode pedir, o escopo, o
// que cada nível recebe, o registro de quem pediu, o aviso à pessoa e a carta. A transação da saída é provada no e2e-106.
let mockRegras = [], mockConsultas = [];
jest.mock("../db", () => {
  const novoRequest = () => {
    const inputs = {};
    const r = { input: (n, _t, v) => { inputs[n] = v; return r; },
      query: async (texto) => {
        mockConsultas.push({ texto, inputs: { ...inputs } });
        for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) { const v = typeof valor === "function" ? valor(inputs) : valor; return { recordset: v, recordsets: [v], rowsAffected: [1] }; }
        return { recordset: [], rowsAffected: [0] };
      } };
    return r;
  };
  return { getPool: async () => ({ request: novoRequest }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../dataBrasilia", () => ({ ...jest.requireActual("../dataBrasilia"), hojeBrasilia: () => "2026-11-25", minutoBrasilia: () => "2026-11-25T10:12" }));
jest.mock("../saidaRol", () => ({ ...jest.requireActual("../saidaRol"), lerPrevia: jest.fn(), sairDoRol: jest.fn() }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => true) }));
jest.mock("../travaPermissoes", () => ({ ...jest.requireActual("../travaPermissoes"), avisarGeralSaidaDoUltimoPelaCarta: jest.fn(async () => ({ avisados: 1 })) }));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));

const auth = require("../auth");
const saidaRol = require("../saidaRol");
const { enviarEmailNotificacao } = require("../notificacaoEmail");
const h = require("../../SaidasDoRol/index.js");
const regras = require("../saidasSecretaria");

const DEBORA = 50, MARIA = 1208;
const sessao = (extra) => auth.reassinarSessao({ membroId: DEBORA, nome: "Débora Lima", via: "SENHA", nivel: "CONGREGACAO", permissoes: ["pessoas"], escopoCongregacoes: ["Vila Nova"],
  termosPendentes: [], ...extra });
const GERAL = { nivel: "GLOBAL", escopoCongregacoes: "TODAS" };
const AREA = { nivel: "AREA", escopoCongregacoes: ["Vila Nova", "Monte Sião"] };
async function chamar({ acao, id, metodo = "GET", query = {}, corpo, token = sessao() } = {}) {
  const context = { bindingData: { acao, id }, log: { error() {}, info() {}, warn() {} } };
  await h(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
const pedir = (corpo = {}, token) => chamar({ acao: "pedir", metodo: "POST", corpo: { membroId: MARIA, destino: "Belém - PA", ...corpo }, token });
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const linha = (extra) => ({ MembroId: 1, Nome: "Alguém", Status: "DESLIGADO", MotivoSaida: "CARTA_MUDANCA", Dia: "2026-11-25", Nascimento: "1980-01-01", Congregacao: "Vila Nova", Area: "Área 2",
  SaidaId: null, PedidoComo: null, JuntoComSaidaId: null, Conteudo: null, PaiPedidoComo: null, SexoDoPai: null, Filhos: 0, ...extra });
const CONTEUDO = JSON.stringify({ historico: { cargos: [{ nome: "Tesoureiro de Vila Nova", ativo: true }, { nome: "Porteiro", ativo: false }] } });
const LINHAS = [
  linha({ MembroId: 2317, Nome: "Carlos Moreira", SaidaId: 11, PedidoComo: "PROPRIO", Conteudo: CONTEUDO, Filhos: 2 }),
  linha({ MembroId: 30641, Nome: "Beatriz Moreira", SaidaId: 12, PedidoComo: "RESPONSAVEL", JuntoComSaidaId: 11, PaiPedidoComo: "PROPRIO", SexoDoPai: "M", Nascimento: "2011-03-01", Conteudo: CONTEUDO }),
  linha({ MembroId: 1208, Nome: "Maria José Cardoso", SaidaId: 9, PedidoComo: "SECRETARIA", Conteudo: CONTEUDO.replace("true", "false") }),
  linha({ MembroId: 1044, Nome: "José Ribeiro", Status: "FALECIDO", MotivoSaida: null, Dia: "2026-11-18", CargosSemCarta: '["Porteiro (Vila Nova)"]' }),
  linha({ MembroId: 900, Nome: "Gérson Lima", MotivoSaida: "ABANDONO_MATERIAL", Dia: "2026-11-10", Congregacao: "Monte Sião" })
];

beforeEach(() => {
  mockRegras = []; mockConsultas = [];
  jest.clearAllMocks();
  quando(/SELECT CongregacaoId, Nome FROM Congregacoes/, [{ CongregacaoId: 1, Nome: "Vila Nova" }, { CongregacaoId: 2, Nome: "Monte Sião" }]);
  quando(/WHERE m\.MembroId = @id/, (i) => [{ MembroId: i.id, Nome: "Maria José Cardoso", Status: "ATIVO", CongregacaoNome: i.id === 77 ? "Outra" : "Vila Nova", ExtensaoNome: null }]
    .filter(() => [MARIA, 77, DEBORA].includes(i.id)));
  quando(/SELECT c\.CongregacaoId, c\.Nome, a\.Nome AS Area FROM Congregacoes c/, [{ Nome: "Outra", Area: "Área 7" }, { Nome: "Vila Nova", Area: "Área 2" }]);
  quando(/m\.Status IN \(N'DESLIGADO', N'FALECIDO'\)/, LINHAS);
  saidaRol.lerPrevia.mockResolvedValue({ ok: true, pessoa: { membroId: MARIA, nome: "Maria José Cardoso", sexo: "F", congregacaoId: 1, congregacao: "Vila Nova", area: "Área 2" }, filhos: [], vagos: [] });
  saidaRol.sairDoRol.mockResolvedValue({ ok: true, ultimoAdministrador: false, titular: { nome: "Maria José Cardoso", email: "clara@exemplo.org" },
    saidas: [{ saidaId: 9, membroId: MARIA, nome: "Maria José Cardoso", papel: "a sua", situacao: "membro em comunhão", protocolo: "CARTA-2026-0287", codigo: "M3D-8R2" }] });
});

describe("quem pode", () => {
  test("sem sessão 401; sem a permissão 403; quem só vê lista, mas não vê a prévia nem pede", async () => {
    expect((await chamar({ token: null })).status).toBe(401);
    expect((await chamar({ token: sessao({ permissoes: ["financeiro"] }) })).status).toBe(403);
    const soVe = sessao({ permissoes: ["pessoas_ver"] });
    expect((await chamar({ token: soVe })).status).toBe(200);
    expect((await chamar({ acao: "previa", id: MARIA, token: soVe })).status).toBe(403);
    expect((await pedir({}, soVe)).status).toBe(403);
    // nem abre a carta de quem saiu: a lista vem sem o caminho dela
    expect((await chamar({ query: { mes: "2026-11" }, token: soVe })).body.itens.map((i) => i.cartaId)).toEqual([null, null, null, null, null]);
    for (const formato of [undefined, "pdf"]) expect((await chamar({ acao: "carta", id: "9", query: { formato }, token: soVe })).status).toBe(403);
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
  });
  test("a sessão só das cartas (quem já saiu) não entra aqui", () => {
    const { rotaPermitida } = require("../sessaoRestrita");
    if (rotaPermitida) expect(rotaPermitida("SaidasDoRol")).toBeFalsy();
    expect(require("fs").readFileSync(require.resolve("../sessaoRestrita"), "utf8")).not.toMatch(/saidas-do-rol|SaidasDoRol/i);
  });
  test("a pessoa de outra congregação, a que não existe e o lixo: a mesma resposta, sem saída", async () => {
    for (const membroId of [77, 999, "1 OR 1=1", null, { a: 1 }]) {
      const r = await pedir({ membroId });
      expect([r.status, r.body]).toEqual([200, { sucesso: false, mensagem: "Matrícula não encontrada." }]);
      expect((await chamar({ acao: "previa", id: membroId })).body).toEqual(r.body);
    }
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
  });
  test("a própria carta é na Minha vida; outro método e outra ação recusam", async () => {
    expect((await pedir({ membroId: DEBORA })).body.mensagem).toMatch(/Pedir a minha carta/);
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
    expect((await chamar({ metodo: "DELETE" })).status).toBe(405);
    expect((await chamar({ acao: "apagar" })).status).toBe(404);
    expect((await chamar({ acao: "carta", metodo: "POST" })).status).toBe(404);
  });
});

describe("pedir por alguém", () => {
  test("sai na hora, com quem pediu e de onde; a pessoa recebe o aviso que manda procurar a Secretaria Geral", async () => {
    const r = await pedir({ filhos: [5] });
    expect(r.body).toMatchObject({ sucesso: true, aviso: "EMAIL", saidas: [{ saidaId: 9, protocolo: "CARTA-2026-0287" }] });
    expect(saidaRol.sairDoRol).toHaveBeenCalledWith(expect.anything(), { membroId: MARIA, filhos: [5], destino: "Belém - PA", dia: "2026-11-25", via: "SENHA",
      secretaria: { membroId: DEBORA, nome: "Débora Lima", onde: "secretaria de Vila Nova", congregacaoId: 1 } });
    const e = enviarEmailNotificacao.mock.calls[0][0];
    expect(e.email).toBe("clara@exemplo.org");
    expect(e.mensagem).toMatch(/A secretaria de Vila Nova pediu hoje, 25\/11\/2026, às 10:12, a carta de mudança de Maria José Cardoso \(matrícula 1\.208\), a pedido dela/);
    expect(e.mensagem).toMatch(/Secretaria Geral da IEADESPA/);
    expect(e.mensagem).toMatch(/Não precisa responder/);
    expect(mockConsultas.find((c) => /SET AvisoPorEmail/.test(c.texto)).inputs).toEqual({ saidaId: 9, enviado: true });
  });
  test("a área e a Geral também pedem, cada uma com o seu nome", async () => {
    await pedir({}, sessao(AREA));
    await pedir({}, sessao(GERAL));
    expect(saidaRol.sairDoRol.mock.calls.map((c) => c[1].secretaria.onde)).toEqual(["secretaria da Área 2", "Secretaria Geral"]);
  });
  test("a ficha sem e-mail: a saída vale, e a secretaria fica sabendo; a recusa da saída volta com a mensagem, sem aviso", async () => {
    const feito = await saidaRol.sairDoRol();
    saidaRol.sairDoRol.mockResolvedValueOnce({ ...feito, titular: { nome: "Maria", email: null } });
    expect((await pedir()).body).toMatchObject({ sucesso: true, aviso: "SEM_EMAIL" });
    expect(enviarEmailNotificacao).not.toHaveBeenCalled();
    saidaRol.sairDoRol.mockResolvedValueOnce({ ok: false, motivo: "DESTINO", mensagem: "Escolha a cidade" });
    expect((await pedir()).body).toEqual({ sucesso: false, motivo: "DESTINO", mensagem: "Escolha a cidade" });
    expect(enviarEmailNotificacao).not.toHaveBeenCalled();
  });
});

describe("quem tem cargo: a secretaria do nível do cargo ou de cima, com a confirmação recente", () => {
  const COM_FATOR = { fator: { via: "CHAVE", em: Date.now() } };
  // o cargo de liderança vigente de quem sai, e quantos outros administram os acessos
  const comCargo = (tipo, { de = MARIA, administra = 0, outros = 3 } = {}) => {
    mockRegras.unshift([/WITH Administram/, (i) => [{ TemCargoVigente: i.id === de ? 1 : 0, AlvoAdministra: i.id === de ? administra : 0, Outros: outros }]],
      [/FROM @cargos/, (i) => (i.id === de ? [{ EscopoTipo: tipo, EscopoId: 1 }] : [])], [/WHERE AreaId = @id/, [{ Nome: "Vila Nova" }, { Nome: "Monte Sião" }]],
      [/SELECT Nome FROM Congregacoes WHERE CongregacaoId/, [{ Nome: "Vila Nova" }]]);
  };
  test("o cargo da área: a secretaria local não tira; a da área e a Geral, sim", async () => {
    comCargo("AREA");
    const r = await pedir({}, sessao(COM_FATOR));
    expect([r.status, r.body.sucesso]).toEqual([403, false]);
    expect(r.body.mensagem).toMatch(/nível acima do seu/);
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
    for (const nivel of [AREA, GERAL]) expect((await pedir({}, sessao({ ...nivel, ...COM_FATOR }))).body.sucesso).toBe(true);
  });
  test("o cargo da congregação: a local tira, com a confirmação de há pouco (428 sem ela)", async () => {
    comCargo("CONGREGACAO");
    const sem = await pedir();
    expect([sem.status, sem.body.precisaFator]).toEqual([428, true]);
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
    expect((await pedir({}, sessao(COM_FATOR))).body.sucesso).toBe(true);
  });
  test("a última pessoa que administra os acessos não sai pela secretaria", async () => {
    comCargo("CONGREGACAO", { administra: 1, outros: 0 });
    expect((await pedir({}, sessao(COM_FATOR))).body.mensagem).toMatch(/única que administra os acessos/);
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
  });
  test("o filho que sai junto segue a mesma regra", async () => {
    comCargo("AREA", { de: 5 });
    saidaRol.lerPrevia.mockResolvedValue({ ok: true, pessoa: { membroId: MARIA, sexo: "F", congregacaoId: 1, congregacao: "Vila Nova" }, filhos: [{ membroId: 5 }], vagos: [] });
    expect((await pedir({ filhos: [5] }, sessao(COM_FATOR))).status).toBe(403);
    expect(saidaRol.sairDoRol).not.toHaveBeenCalled();
    expect((await pedir({ filhos: [] }, sessao(COM_FATOR))).body.sucesso).toBe(true);
  });
});

describe("a disciplina na prévia: só para quem tem essa permissão sobre a pessoa", () => {
  const { lerPrevia } = jest.requireActual("../saidaRol");
  const saidaRolDb = require("../saidaRolDb");
  const JULGADA = { julgado: true, exclusao: false, inicio: "2026-09-01", ate: "2027-03-01" };
  const CASOS = { nenhum: null, andamento: { julgado: false, exclusao: false, inicio: null, ate: null }, julgada: JULGADA, semInicio: { ...JULGADA, inicio: null }, exclusao: { ...JULGADA, exclusao: true } };
  const comDisciplina = (disciplina) => {
    jest.spyOn(saidaRolDb, "lerFontesDaCarta").mockResolvedValue({ membro: { membroId: MARIA, nome: "Maria José Cardoso", sexo: "F", nascimento: "1948-02-01", status: "ATIVO", situacaoMembro: "EM_COMUNHAO",
      congregacaoId: 1, congregacao: "Vila Nova", area: "Área 2" }, consagracoes: [], cargos: [], apresentacao: null, espiritoSanto: null, disciplina });
    jest.spyOn(saidaRolDb, "lerFamiliaDaSaida").mockResolvedValue({ filhos: [], conjuge: null });
  };
  beforeEach(() => {
    saidaRol.lerPrevia.mockImplementation(lerPrevia);
    mockRegras.unshift([/m\.CargoMinisterial, m\.Email/, [{ MembroId: MARIA, Nome: "Maria José Cardoso", Sexo: "F", Status: "ATIVO", CongregacaoId: 1 }]]);
  });
  afterEach(() => jest.restoreAllMocks());
  const previaDe = async (disciplina, token) => { comDisciplina(disciplina); return (await chamar({ acao: "previa", id: MARIA, token })).body; };
  test("quem não tem: a mesma resposta com e sem processo, a exclusão inclusive", async () => {
    const sem = await previaDe(null);
    expect(sem).toMatchObject({ sucesso: true, situacao: { codigo: "COMUNHAO", rotulo: "membro em comunhão" } });
    for (const caso of Object.values(CASOS)) expect(await previaDe(caso)).toEqual(sem);
    // a disciplina de outra congregação não vale aqui
    expect(await previaDe(JULGADA, sessao({ concessoes: [{ nivel: "CONGREGACAO", permissoes: ["pessoas"], escopoCongregacoes: ["Vila Nova"] },
      { nivel: "CONGREGACAO", permissoes: ["disciplina"], escopoCongregacoes: ["Monte Sião"] }] }))).toEqual(sem);
  });
  test("quem tem: a situação como sai na carta; a exclusão não impede a carta", async () => {
    const ve = sessao({ permissoes: ["pessoas", "disciplina"] });
    expect((await previaDe(CASOS.andamento, ve)).situacao).toMatchObject({ codigo: "OBSERVACAO", rotulo: "em observação" });
    for (const caso of ["exclusao", "semInicio"]) expect(await previaDe(CASOS[caso], ve)).toMatchObject({ sucesso: true, situacao: { codigo: "OBSERVACAO", rotulo: "em observação" } });
  });
});

describe("a lista do mês", () => {
  test("a local: como cada um saiu, a carta para reimprimir e os cargos que ficaram vagos", async () => {
    const r = await chamar({ query: { mes: "2026-11" } });
    expect(r.body.itens.map((i) => [i.nome, i.texto, i.sub, i.cartaId])).toEqual([["Carlos Moreira", "carta pelo aplicativo", "com os 2 filhos menores", 11],
      ["Beatriz Moreira", "junto com o pai", "15 anos", 12], ["Maria José Cardoso", "carta pedida pela secretaria", "não usa o aplicativo", 9],
      ["José Ribeiro", "faleceu", "a ficha fica por 1 ano", null], ["Gérson Lima", "saiu do rol", "", null]]);
    expect(r.body.numeros).toEqual({ total: 5, aplicativo: 2, secretaria: 1, abandono: 0, falecimento: 1 });   // o do Gérson é de outra congregação
    expect(r.body.vagos).toEqual([{ cargo: "Tesoureiro de Vila Nova", de: "Carlos Moreira", congregacao: "Vila Nova", dia: "2026-11-25" },
      { cargo: "Porteiro (Vila Nova)", de: "José Ribeiro", congregacao: "Vila Nova", dia: "2026-11-18" }]);
    // as congregações de quem olha (o título da área e o filtro), só as do escopo
    expect(r.body.congregacoes).toEqual([{ nome: "Vila Nova", area: "Área 2" }]);
    expect(mockConsultas.find((c) => /m\.DataSaida/.test(c.texto)).inputs).toMatchObject({ ini: "2026-11-01", escopoIds0: "[1]" });
  });
  test("o abandono: a mesma régua da lista do Abandono (a secretaria no escopo dela; quem só vê, não); a exclusão, só para quem tem a disciplina", async () => {
    const com = await chamar({ token: sessao(AREA) });
    expect(com.body.itens[4]).toMatchObject({ como: "ABANDONO", texto: "abandono confirmado", sub: "sem carta" });
    expect(com.body.numeros.abandono).toBe(1);
    const soVe = await chamar({ token: sessao({ ...AREA, permissoes: ["pessoas_ver"] }) });
    expect(soVe.body.itens[4]).toMatchObject({ como: "OUTRA", texto: "saiu do rol", sub: "" });
    expect(soVe.body.numeros.abandono).toBeNull();
    mockRegras.unshift([/m\.Status IN/, [linha({ MotivoSaida: "EXCLUSAO" })]]);
    expect((await chamar({ token: sessao(AREA) })).body.itens[0]).toMatchObject({ como: "OUTRA", texto: "saiu do rol", sub: "" });
    expect((await chamar({ token: sessao({ ...AREA, permissoes: ["pessoas", "disciplina"] }) })).body.itens[0]).toMatchObject({ texto: "exclusão" });
  });
  test("a Geral recebe por área, sem a lista de nomes", async () => {
    const r = await chamar({ token: sessao({ ...GERAL, permissoes: ["pessoas", "disciplina"] }) });
    expect(r.body.itens).toBeUndefined();
    expect(r.body.areas).toEqual([{ nome: "Área 2", total: 5, aplicativo: 2, secretaria: 1, abandono: 1, falecimento: 1 }]);
  });
  test("a carta vencida não aparece para reimprimir; o mês em lixo vira o de hoje; quem não alcança ninguém recebe vazio", async () => {
    mockRegras.unshift([/m\.Status IN/, [linha({ SaidaId: 3, PedidoComo: "PROPRIO", Conteudo: CONTEUDO, Dia: "2026-10-01" })]]);
    const r = await chamar({ query: { mes: "2026-13" } });
    expect(r.body.mes).toBe("2026-11");
    expect(r.body.itens[0].cartaId).toBeNull();
    expect(r.body.vagos).toEqual([]);
    const nada = await chamar({ token: sessao({ escopoCongregacoes: ["Não existe"] }) });
    expect(nada.body.itens).toEqual([]);
  });
});

test("as pedidas pela secretaria: quem pediu, para onde, quando e o aviso", async () => {
  quando(/s\.PedidoComo = N'SECRETARIA'/, [
    { SaidaId: 9, Nome: "Maria José Cardoso", Congregacao: "Vila Nova", Area: "Área 2", DestinoCidade: "Belém - PA", PedidaPor: "Débora Lima", Quando: "2026-11-25 10:12", Dia: "2026-11-25", VoltouEm: null, AvisoPorEmail: true,
      Conteudo: JSON.stringify({ pedido: { onde: "secretaria de Vila Nova" } }) },
    { SaidaId: 8, Nome: "Osvaldo Brito", Congregacao: "Boa Esperança", Area: "Área 8", DestinoCidade: null, PedidaPor: "Rosa Melo", Quando: "2026-11-14 16:20", AvisoPorEmail: null, Conteudo: null }]);
  const r = await chamar({ acao: "pedidas", token: sessao(GERAL) });
  expect(r.body.itens.map((i) => [i.nome, i.cidade, i.pedidaPor, i.quando, i.aviso])).toEqual([["Maria José Cardoso", "Belém - PA", "Débora Lima · Vila Nova", "2026-11-25 10:12", "EMAIL"],
    ["Osvaldo Brito", null, "Rosa Melo", "2026-11-14 16:20", "SEM_EMAIL"]]);
  expect(r.body.itens.map((i) => i.cartaId)).toEqual([9, null]);   // a carta apagada, vencida ou de quem voltou não abre
  const soVe = await chamar({ acao: "pedidas", token: sessao({ ...GERAL, permissoes: ["pessoas_ver"] }) });
  expect(soVe.body.itens.map((i) => i.cartaId)).toEqual([null, null]);
  expect(regras.quemPediu("João", "Secretaria Geral")).toBe("João · Geral");
  expect(regras.quemPediu("Lívia", "secretaria da Área 6")).toBe("Lívia · Área 6");
});

test("a carta: a de fora, a vencida e o lixo dão o mesmo 404, e o escopo vai na consulta", async () => {
  const nada = await chamar({ acao: "carta", id: "9" });
  expect(nada.status).toBe(404);
  expect(mockConsultas.find((c) => /WHERE s\.SaidaId = @id/.test(c.texto)).inputs).toMatchObject({ id: 9, escopoIds0: "[1]" });
  expect((await chamar({ acao: "carta", id: "9;DROP" })).body).toEqual(nada.body);
  quando(/WHERE s\.SaidaId = @id/, [{ SaidaId: 9, MembroId: MARIA, Protocolo: "CARTA-2026-0287", ImpressaoDigital: "a".repeat(64), Conteudo: "{}", DiaSaida: "2026-10-01" }]);
  expect((await chamar({ acao: "carta", id: "9" })).body).toEqual(nada.body);
});

test("a carta diz quem pediu e quando; a de quem pediu pelo aplicativo e a do filho também", async () => {
  expect(regras.pedidaPor({ como: "SECRETARIA", por: "Débora Lima", onde: "secretaria de Vila Nova" })).toBe("Débora Lima, secretaria de Vila Nova");
  expect(regras.pedidaPor({ como: "PROPRIO" })).toBe("a própria pessoa, pelo aplicativo");
  expect(regras.pedidaPor({ como: "RESPONSAVEL", por: "Carlos Moreira" })).toBe("Carlos Moreira, pelo aplicativo");
  const conteudo = { v: 1, documento: "CARTA_MUDANCA", protocolo: "CARTA-2026-0287", codigo: "M3D-8R2", emitidaEm: "2026-11-25",
    pessoa: { nome: "Maria José Cardoso", matricula: MARIA, sexo: "F", menor: false }, tratamento: "a irmã", situacao: { codigo: "COMUNHAO", membro: true, texto: "em Comunhão" },
    congregacao: "Vila Nova", area: "Área 2", destino: "Belém - PA", junto: null, pedido: { como: "SECRETARIA", por: "Débora Lima", onde: "secretaria de Vila Nova" }, assinaturas: {},
    historico: { chegada: null, batismoAguas: null, batismoEspirito: null, consagracoes: [], cargos: [], estadoCivil: null, saida: { dia: "2026-11-25" } }, curto: { funcao: null, cargos: [] } };
  quando(/WHERE s\.SaidaId = @id/, [{ SaidaId: 9, MembroId: MARIA, Protocolo: "CARTA-2026-0287", ImpressaoDigital: "a".repeat(64), Conteudo: JSON.stringify(conteudo), DiaSaida: "2026-11-25", Quando: "2026-11-25 10:12" }]);
  const r = await chamar({ acao: "carta", id: "9" });
  expect(r.body.pedida).toEqual({ por: "Débora Lima, secretaria de Vila Nova", quando: "2026-11-25 10:12", pelaSecretaria: true });
});

// ---------- o que fica guardado de quem saiu (r29-guardado) ----------
describe("o que fica guardado", () => {
  const CARLOS = { MembroId: 2317, Nome: "Carlos Moreira", Sexo: "M", Nascimento: "1978-04-02", Congregacao: "Vila Nova", Area: "Área 2", SaidaId: 11, Dia: "2026-11-25", SaiuEm: "2026-11-25", Etapa: 0, Etapa1Em: null, Etapa2Em: null,
    Como: "CARTA", Filhos: 2, EsperaRecurso: 0, TemCarta: 1, AnoDe: 2015, AnoAte: 2026 };
  const guardado = (linhaDele, opcoes = {}) => {
    mockRegras.unshift([/WHERE m\.MembroId = @id/, (i) => (i.id === 2317 ? [{ MembroId: 2317, Nome: "Carlos Moreira", Status: "DESLIGADO", CongregacaoNome: "Vila Nova", ExtensaoNome: null }] : [])],
      [/AS Apagada/, linhaDele ? [linhaDele] : []]);
    return chamar({ acao: "guardado", id: "2317", ...opcoes });
  };
  test("dentro dos 30 dias: a ficha inteira, com as datas das duas levas e a carta", async () => {
    const r = await guardado(CARLOS);
    expect(r).toMatchObject({ status: 200, body: { sucesso: true, etapa: 0, saiuEm: "2026-11-25", como: "CARTA", filhos: 2, cartaId: 11, esperaRecurso: false,
      pessoa: { membroId: 2317, nome: "Carlos Moreira", sexo: "M" }, congregacao: "Vila Nova", leva1: { feita: false, dia: "2026-12-25" }, leva2: { feita: false, dia: "2027-11-25" } } });
    expect(r.body.tesouraria).toEqual({ de: 2015, ate: 2026, nomeSaiEm: "2032-01-01" });
    expect(JSON.stringify(r.body)).not.toMatch(/1978/);   // o nascimento não vai à tela
    expect(JSON.stringify(r.body)).not.toMatch(/valor/i);
  });
  test("depois da primeira leva: o dia em que foi feita, sem a carta; o nome nunca sai do recibo antes da ficha", async () => {
    const r = await guardado({ ...CARLOS, Dia: "2026-10-03", Etapa: 1, Etapa1Em: "2026-11-03", TemCarta: 0, AnoDe: 2012, AnoAte: 2014 });
    expect(r.body).toMatchObject({ etapa: 1, cartaId: null, leva1: { feita: true, dia: "2026-11-03" }, leva2: { feita: false, dia: "2027-10-03" }, tesouraria: { de: 2012, ate: 2014, nomeSaiEm: "2027-10-03" } });
  });
  test("depois de 1 ano: só o nome e a matrícula, e os recibos da contabilidade, se houver", async () => {
    const APAGADA = { MembroId: 2317, Nome: "Carlos Moreira", Apagada: 1, AnoDe: 2024, AnoAte: 2026 };
    expect((await guardado(APAGADA)).body).toEqual({ sucesso: true, hoje: "2026-11-25", etapa: 2, pessoa: { membroId: 2317, nome: "Carlos Moreira" }, tesouraria: { de: 2024, ate: 2026, nomeSaiEm: "2032-01-01" } });
    expect((await guardado({ ...APAGADA, AnoDe: null, AnoAte: null })).body.tesouraria).toBeNull();
  });
  test("no abandono, a conta é do dia em que a pessoa foi avisada, e a saída continua sendo a da reunião", async () => {
    const r = await guardado({ ...CARLOS, Como: "ABANDONO", SaidaId: null, TemCarta: 0, Dia: "2026-11-20", SaiuEm: "2026-10-01" });
    expect(r.body).toMatchObject({ saiuEm: "2026-10-01", leva1: { feita: false, dia: "2026-12-20" }, leva2: { feita: false, dia: "2027-11-20" } });
    expect(mockConsultas.find((x) => /AS EsperaRecurso/.test(x.texto)).texto).toMatch(/a\.CienciaEm IS NOT NULL/);
  });
  test("quem só vê o cadastro não abre; de fora do escopo e quem não tem a saída aberta: a mesma resposta", async () => {
    expect((await guardado(CARLOS, { token: sessao({ permissoes: ["pessoas_ver"] }) })).status).toBe(403);
    expect((await chamar({ acao: "guardados", token: sessao({ permissoes: ["pessoas_ver"] }) })).status).toBe(403);
    const semSaida = await guardado(null), deFora = await chamar({ acao: "guardado", id: "99" }), lixo = await chamar({ acao: "guardado", id: "abc" });
    expect(semSaida.body).toEqual({ sucesso: false, mensagem: "Matrícula não encontrada." });
    expect(deFora.body).toEqual(semSaida.body);
    expect(lixo.body).toEqual(semSaida.body);
  });
  test("a lista: só o escopo, em páginas, com as datas e o que já foi feito", async () => {
    quando(/AS EsperaRecurso[\s\S]*OFFSET/, [{ ...CARLOS, Total: 61 }, { ...CARLOS, MembroId: 900, Nome: "Gérson Lima", Congregacao: "Monte Sião", Como: "ABANDONO", Dia: "2026-10-10", SaiuEm: "2026-10-01", Etapa: 1, Etapa1Em: "2026-11-10", EsperaRecurso: 1, Total: 61 }]);
    const r = await chamar({ acao: "guardados", token: sessao(AREA), query: { pagina: "2" } });
    expect(r.body).toMatchObject({ sucesso: true, total: 61, pagina: 2, porPagina: 50, hoje: "2026-11-25", area: "Área 2" });
    expect(r.body.itens).toEqual([
      { membroId: 2317, nome: "Carlos Moreira", congregacao: "Vila Nova", area: "Área 2", saiuEm: "2026-11-25", esperaRecurso: false, leva1: { feita: false, dia: "2026-12-25" }, leva2: { feita: false, dia: "2027-11-25" } },
      { membroId: 900, nome: "Gérson Lima", congregacao: "Monte Sião", area: "Área 2", saiuEm: "2026-10-01", esperaRecurso: true, leva1: { feita: true, dia: "2026-11-10" }, leva2: { feita: false, dia: "2027-10-10" } }]);
    const c = mockConsultas.find((x) => /OFFSET/.test(x.texto));
    expect(c.inputs).toMatchObject({ pula: 50 });
    expect(c.texto).toMatch(/m\.CongregacaoId IN/);
    for (const pagina of ["0", "-1", "abc", "999999999"]) expect((await chamar({ acao: "guardados", query: { pagina } })).body.pagina).toBeGreaterThan(0);
  });
  test("na lista do mês, o nome só abre o guardado para quem age e quando a saída está aberta", async () => {
    mockRegras = mockRegras.filter(([p]) => !/DESLIGADO/.test(String(p)));
    quando(/m\.Status IN \(N'DESLIGADO', N'FALECIDO'\)/, [{ ...LINHAS[0] }, { ...LINHAS[3] }, { ...LINHAS[4], AbandonoAberto: 1 }, linha({ MembroId: 901, MotivoSaida: "DESLIGAMENTO" })]);
    expect((await chamar({})).body.itens.map((i) => i.guardado)).toEqual([true, false, false, false]);   // Gérson é de Monte Sião, fora do escopo dela
    expect((await chamar({ token: sessao(AREA) })).body.itens.map((i) => i.guardado)).toEqual([true, false, true, false]);
    expect((await chamar({ token: sessao({ permissoes: ["pessoas_ver"] }) })).body.itens.map((i) => i.guardado)).toEqual([false, false, false, false]);
  });
});
