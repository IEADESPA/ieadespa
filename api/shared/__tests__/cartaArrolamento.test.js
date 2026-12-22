// A Carta de Recomendação sem empecilho (#241, decisão do responsável de 22/12/2026): a própria pessoa tira a sua na hora, em qualquer situação, quantas vezes
// precisar, e a carta diz a situação verdadeira de hoje. A ficha a completar (ARROLAMENTO) sai como "cadastro em atualização", sem "Membro", "Comunhão" nem a
// data de entrada, que a secretaria ainda não conferiu. A Mudança e o Atestado Supletivo de quem está em arrolamento seguem sem documento (volta 10 do Membros).
// A regra pura (shared/cartaSituacao.js), as duas rotas com o banco simulado e a impressão (o banco de verdade fica no e2e-103).
jest.mock("../db", () => ({
  getPool: async () => ({ request: () => { const inputs = {}; const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => { mockConsultas.push({ sql: texto, inputs: { ...inputs } }); return { recordset: mockRespostas.length ? mockRespostas.shift() : [], rowsAffected: [1] }; } }; return r; } }),
  sql: new Proxy({}, { get: () => () => undefined })
}));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../directusContas", () => ({ garantirContaSite: jest.fn(async () => true) }));
jest.mock("../protocolo", () => ({ gerarProtocolo: jest.fn(async () => "CARTA-2026-0001") }));
const mockConsultas = [];
const mockRespostas = [];

const auth = require("../auth");
const cartaSituacao = require("../cartaSituacao");
const solicitar = require("../../SolicitarCarta/index.js");
const cartaPdf = require("../../CartaPdf/index.js");

const tokenDe = (membroId, extra = {}) => auth.reassinarSessao({ membroId, permissoes: [], escopoCongregacoes: [], termosPendentes: [], ...extra });
async function chamar(handler, { metodo = "GET", ligacao = {}, query = {}, corpo = {}, token } = {}) {
  const context = { bindingData: ligacao, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  await handler(context, { method: metodo, query, body: corpo, headers: token ? { "x-auth-token": token } : {} });
  return context.res;
}
beforeEach(() => { mockConsultas.length = 0; mockRespostas.length = 0; });

const RECUSA = /ficha ainda está para completar: a carta sai depois que a secretaria completar a ficha/;

const membroDaCarta = (situacaoMembro, sobDisciplina = 0) => cartaSituacao.situacaoNaRecomendacao({ situacaoMembro, sobDisciplina });
describe("a regra pura (cartaSituacao)", () => {
  test("a Recomendação diz a situação de hoje: a disciplina em curso é \"Observação\", mesmo com a ficha em comunhão; o não batizado é congregado", () => {
    expect(membroDaCarta("EM_COMUNHAO")).toEqual({ membro: true, rotulo: "Comunhão" });
    expect(membroDaCarta("EM_COMUNHAO", 1)).toEqual({ membro: true, rotulo: "Observação" });
    expect(membroDaCarta("SEM_COMUNHAO")).toEqual({ membro: true, rotulo: "Observação" });
    expect(membroDaCarta("CONGREGADO")).toEqual({ membro: false, rotulo: "Paz" });
    expect(membroDaCarta("NOVO_CONVERTIDO")).toEqual({ membro: false, rotulo: "Paz" });
  });
  test("a ficha a completar (e a situação que a carta não conhece): sem situação, é o \"cadastro em atualização\"", () => {
    for (const s of ["ARROLAMENTO", "QUALQUER", null, undefined]) { expect(membroDaCarta(s)).toBeNull(); expect(membroDaCarta(s, 1)).toBeNull(); }
  });
  test("o documento da Recomendação nunca é recusado; a Mudança e o Atestado da ficha a completar continuam sem documento", () => {
    for (const s of ["ARROLAMENTO", "EM_COMUNHAO", "SEM_COMUNHAO", "CONGREGADO", "NOVO_CONVERTIDO", "QUALQUER"]) expect(cartaSituacao.recusaDoDocumento("RECOMENDACAO", s)).toBeNull();
    for (const t of ["ATESTADO_SUPLETIVO", "MUDANCA"]) {
      expect(cartaSituacao.recusaDoDocumento(t, "ARROLAMENTO")).toMatch(RECUSA);
      expect(cartaSituacao.recusaDoDocumento(t, "EM_COMUNHAO")).toBeNull();
    }
  });
  test("a situação no modelo antigo (a Mudança e o Atestado): sem padrão 'Comunhão' para o que não está na lista", () => {
    expect(cartaSituacao.rotuloSituacaoCartaAntiga("EM_COMUNHAO")).toBe("Comunhão");
    expect(cartaSituacao.rotuloSituacaoCartaAntiga("SEM_COMUNHAO")).toBe("Observação");
    expect(cartaSituacao.rotuloSituacaoCartaAntiga("CONGREGADO")).toBe("Paz");
    expect(cartaSituacao.rotuloSituacaoCartaAntiga("NOVO_CONVERTIDO")).toBe("Paz");
    for (const s of ["ARROLAMENTO", "QUALQUER", null]) expect(cartaSituacao.rotuloSituacaoCartaAntiga(s)).toBeNull();
  });
});

// #226: a situação saía trocada (Regimento, Art. 131, § 4º, I): sob disciplina é "Observação"; o congregado e quem ainda não é batizado, "Paz"
// #226: o próprio membro não tira mais o Atestado Supletivo, mas o já emitido continua a sair em PDF, com o nome dele
test("o Atestado Supletivo já emitido: o titular ainda baixa o PDF", async () => {
  const escrito = jest.spyOn(require("pdfkit").prototype, "text");
  mockRespostas.push([{ cartaId: 6, membroId: 31, nome: "Ana de Mentira", tipo: "ATESTADO_SUPLETIVO", status: "EMITIDA", protocolo: "CARTA-2026-0002", dataEmissao: "2026-11-25",
    dataAdmissao: "2012-05-05", situacaoMembro: "EM_COMUNHAO" }]);
  const r = await chamar(cartaPdf, { ligacao: { id: "6" }, query: { matricula: "31" }, token: tokenDe(31) });
  const textos = escrito.mock.calls.map((c) => String(c[0]));
  escrito.mockRestore();
  expect(r.status).toBe(200);
  expect(textos.some((t) => t.includes("(X) ATESTADO SUPLETIVO"))).toBe(true);
});

const cartaNoBanco = (situacaoMembro, extra = {}) => ({
  cartaId: 5, membroId: 31, nome: "Ana de Mentira", congregacao: "Congregação de Mentira", tipo: "RECOMENDACAO", status: "EMITIDA", destino: "Igreja de mentira",
  protocolo: "CARTA-2026-0001", motivoSaida: null, declaracaoCiencia: null, dataEmissao: "2026-11-25", dataValidade: "2026-12-25", dataAdmissao: "2012-05-05",
  funcao: null, cargoMinisterial: null, situacaoMembro, sobDisciplina: 0, estadoCivil: null, ...extra
});
async function pdfDe(linha, token = tokenDe(31)) {
  const escrito = jest.spyOn(require("pdfkit").prototype, "text");
  mockRespostas.push([linha]);
  const r = await chamar(cartaPdf, { ligacao: { id: "5" }, query: { matricula: "31" }, token });
  const textos = escrito.mock.calls.map((c) => String(c[0]));
  escrito.mockRestore();
  return { r, textos, tudo: textos.join("\n") };
}
// a impressão de app/modulos/pessoas.js, rodada de verdade com a janela simulada
function impressaoDe(carta) {
  const fonte = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "..", "app", "modulos", "pessoas.js"), "utf8").replace(/\r\n/g, "\n");
  const pedaco = (de, ate) => fonte.slice(fonte.indexOf(de), fonte.indexOf(ate));
  const codigo = pedaco("const ROTULO_CARTA = ", "let minhasCartasCache") + pedaco("// a mesma lista do PDF", "// vB.6 — PDF gerado no servidor") + pedaco("function renderizarImpressaoCarta", "// ---- Vínculos Familiares");
  let html = "";
  const avisos = [];
  const janela = { open: () => ({ document: { write: (x) => { html += x; }, close() {} }, focus() {}, print() {} }) };
  new Function("window", "escaparHtmlEbd", "mostrarToast", "setTimeout", "carta", `${codigo}; renderizarImpressaoCarta(carta);`)(janela, (v) => (v == null ? "" : String(v)), (m) => avisos.push(m), () => 0, carta);
  return { html, avisos };
}
// o que a tela do membro recebe da API, com a situação da carta já calculada no servidor
async function minhaCarta(linha) {
  mockRespostas.push([linha]);
  const r = await chamar(solicitar, { query: { matricula: "31" }, token: tokenDe(31) });
  return r.body[0];
}

describe("a situação no documento: o PDF e a impressão dizem a mesma coisa", () => {
  const CASOS = [["EM_COMUNHAO", 0, "Comunhão", true], ["EM_COMUNHAO", 1, "Observação", true], ["SEM_COMUNHAO", 0, "Observação", true], ["CONGREGADO", 0, "Paz", false],
    ["NOVO_CONVERTIDO", 0, "Paz", false]];
  test.each(CASOS)("%s, disciplina em curso %s: \"%s\" no PDF e na impressão", async (situacao, sobDisciplina, rotulo, membro) => {
    const { r, textos } = await pdfDe(cartaNoBanco(situacao, { sobDisciplina }));
    expect(r.status).toBe(200);
    expect(textos).toContain(`Nesta Igreja desde 05/05/2012, por se achar em: ${rotulo}.`);
    expect(textos).toContain(membro ? "(X) Membro     ( ) Congregado" : "( ) Membro     (X) Congregado");
    const { html } = impressaoDe(await minhaCarta(cartaNoBanco(situacao, { sobDisciplina })));
    expect(html).toContain(`Nesta Igreja desde 05/05/2012, por se achar em: <strong>${rotulo}</strong>.`);
    expect(html).toContain(membro ? "(X) Membro</span><span>(&nbsp;) Congregado" : "(&nbsp;) Membro</span><span>(X) Congregado");
  });
  test("a ficha a completar: a Recomendação sai, com \"cadastro em atualização\", sem \"Membro\", \"Comunhão\" nem a data não conferida", async () => {
    const { r, textos, tudo } = await pdfDe(cartaNoBanco("ARROLAMENTO", { protocolo: null }));
    expect(r.status).toBe(200);
    expect(r.headers["Content-Type"]).toBe("application/pdf");
    expect(textos).toContain("Situação nesta Igreja: cadastro em atualização.");
    const carta = await minhaCarta(cartaNoBanco("ARROLAMENTO"));
    const { html, avisos } = impressaoDe(carta);
    expect(avisos).toEqual([]);
    expect(html).toContain("Situação nesta Igreja: <strong>cadastro em atualização</strong>.");
    for (const papel of [tudo, html]) {
      expect(papel).toContain("Ana de Mentira");
      expect(papel).toContain("(matrícula nº 31)");
      expect(papel).not.toMatch(/Membro|Congregado|Comunhão|Observação|Nesta Igreja desde|2012|arrolamento/);
    }
  });
  test("a disciplina não leva o motivo nem outro detalhe, e a marca do processo não vai para o aparelho", async () => {
    const carta = await minhaCarta(cartaNoBanco("EM_COMUNHAO", { sobDisciplina: 1 }));
    expect(carta).not.toHaveProperty("sobDisciplina");
    expect(carta.situacaoCarta).toEqual({ membro: true, rotulo: "Observação" });
    const { tudo } = await pdfDe(cartaNoBanco("EM_COMUNHAO", { sobDisciplina: 1 }));
    for (const papel of [tudo, impressaoDe(carta).html]) expect(papel).not.toMatch(/disciplina|processo|san[cç]ão|suspens/i);
  });
  test("a Recomendação não espera a assinatura de ninguém; a Mudança e o Atestado seguem com as linhas do papel", async () => {
    const VALE = "Emitida pelo sistema da IEADESPA. Vale sem assinatura.";
    const pdf = await pdfDe(cartaNoBanco("EM_COMUNHAO"));
    expect(pdf.textos).toContain(VALE);
    expect(pdf.tudo).not.toMatch(/Pastor Congregacional|Secretário Local/);
    const { html } = impressaoDe(await minhaCarta(cartaNoBanco("EM_COMUNHAO")));
    expect(html).toContain(VALE);
    expect(html).not.toMatch(/Pastor Congregacional|Secretário Local/);
    for (const tipo of ["MUDANCA", "ATESTADO_SUPLETIVO"]) {
      const antiga = await pdfDe(cartaNoBanco("EM_COMUNHAO", { tipo }));
      expect(antiga.tudo).toMatch(/Pastor Congregacional[\s\S]*Secretário Local/);
      expect(antiga.tudo).not.toContain(VALE);
      expect(impressaoDe(cartaNoBanco("EM_COMUNHAO", { tipo })).html).toMatch(/Pastor Congregacional[\s\S]*Secretário Local/);
    }
  });
  test("a impressão da Mudança e do Atestado usa a lista do modelo antigo", () => {
    const fonte = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "..", "app", "modulos", "pessoas.js"), "utf8");
    const lista = /const LABEL_SITUACAO_CARTA = (\{[^}]*\});/.exec(fonte)[1];
    expect(new Function(`return ${lista};`)()).toEqual({ EM_COMUNHAO: "Comunhão", SEM_COMUNHAO: "Observação", CONGREGADO: "Paz", NOVO_CONVERTIDO: "Paz" });
  });
});

describe("SolicitarCarta: a Recomendação sai na hora, em qualquer situação", () => {
  const pedir = () => chamar(solicitar, { metodo: "POST", corpo: { matricula: 31, tipo: "RECOMENDACAO", destino: "Igreja de mentira" }, token: tokenDe(31) });
  const gravadas = () => mockConsultas.filter((c) => /INSERT INTO CartasTransito/.test(c.sql));
  test.each(["EM_COMUNHAO", "SEM_COMUNHAO", "CONGREGADO", "NOVO_CONVERTIDO", "ARROLAMENTO", "QUALQUER"])("%s: 201, emitida e registrada", async (situacao) => {
    mockRespostas.push([{ MembroId: 31, Nome: "Ana de Mentira", Email: null, SituacaoMembro: situacao }], [{ CartaId: 7 }], [{ CartaId: 7 }]);
    const r = await pedir();
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ sucesso: true, cartaId: 7 });
    expect(gravadas()).toHaveLength(1);
    expect(gravadas()[0].inputs).toMatchObject({ membroId: 31, solicitadoPor: 31 });
    expect(require("../auditoria").registrarAuditoria).toHaveBeenLastCalledWith(expect.objectContaining({ tabela: "CartasTransito", registroId: 7, usuarioId: 31 }));
  });
  test("com uma carta ainda dentro da validade, a pessoa tira outra (a consulta que barrava não existe mais)", async () => {
    mockRespostas.push([{ MembroId: 31, Nome: "Ana de Mentira" }], [{ CartaId: 8 }]);
    expect((await pedir()).body).toMatchObject({ sucesso: true, cartaId: 8 });
    expect(mockConsultas).toHaveLength(2);   // a pessoa e a carta: nenhuma outra conferência no meio
  });
  test("a emissão e a validade são do dia de Brasília (sábado às 22h30 ainda é sábado)", async () => {
    jest.useFakeTimers({ now: new Date("2026-12-27T01:30:00Z"), doNotFake: ["nextTick", "setImmediate"] });
    try {
      mockRespostas.push([{ MembroId: 31, Nome: "Ana de Mentira" }], [{ CartaId: 9 }]);
      const token = auth.reassinarSessao({ membroId: 31, permissoes: [], escopoCongregacoes: [], termosPendentes: [] });
      await chamar(solicitar, { metodo: "POST", corpo: { matricula: 31, tipo: "RECOMENDACAO" }, token });
      expect(gravadas()[0].inputs).toMatchObject({ hoje: "2026-12-26", validade: "2027-01-25" });
    } finally { jest.useRealTimers(); }
  });
});

describe("CartaPdf: a ficha a completar", () => {
  test.each(["ATESTADO_SUPLETIVO", "MUDANCA"])("%s já emitida: continua 422 com a frase neutra, sem gastar protocolo", async (tipo) => {
    const { r } = await pdfDe(cartaNoBanco("ARROLAMENTO", { tipo, protocolo: null }));
    expect(r.status).toBe(422);
    expect(r.body.mensagem).toMatch(RECUSA);
    expect(mockConsultas.some((c) => /UPDATE CartasTransito SET Protocolo/.test(c.sql))).toBe(false);
  });
  test("a secretaria (pessoas, no escopo) também baixa a Recomendação da pessoa", async () => {
    const sec = auth.reassinarSessao({ membroId: 90, permissoes: ["pessoas"], escopoCongregacoes: ["Congregação de Mentira"], termosPendentes: [], nivel: "LOCAL" });
    mockRespostas.push([{ CongregacaoNome: "Congregação de Mentira", ExtensaoNome: null }]);
    const { r, textos } = await pdfDe(cartaNoBanco("ARROLAMENTO"), sec);
    expect(r.status).toBe(200);
    expect(textos).toContain("Situação nesta Igreja: cadastro em atualização.");
  });
  test("a carta de outra pessoa: 403 para o membro comum", async () => {
    const r = await chamar(cartaPdf, { ligacao: { id: "5" }, query: { matricula: "31" }, token: tokenDe(32) });
    expect(r.status).toBe(403);
  });
});

test("o rodapé do PDF sai no horário de Brasília, mesmo com o servidor em UTC", async () => {
  jest.useFakeTimers({ now: new Date("2026-12-27T01:30:00Z"), doNotFake: ["nextTick", "setImmediate"] });
  try {
    const { tudo } = await pdfDe(cartaNoBanco("EM_COMUNHAO"), tokenDe(31));
    expect(tudo).toContain("emitido em 26/12/2026, 22:30 — documento gerado");
  } finally { jest.useRealTimers(); }
});

test("o que conta como disciplina na carta está num ponto só (disciplina.js), hoje com o processo ainda não julgado", () => {
  const { SOB_DISCIPLINA_SQL, STATUS_DO_PROCESSO_NA_CARTA } = require("../disciplina");
  expect(STATUS_DO_PROCESSO_NA_CARTA).toEqual(["EM_ANDAMENTO", "AFASTAMENTO_CAUTELAR", "JULGADO"]);
  expect(SOB_DISCIPLINA_SQL("m")).toContain("ProcessosDisciplinares.Status IN ('EM_ANDAMENTO', 'AFASTAMENTO_CAUTELAR', 'JULGADO')");
});

// a lista da pessoa e a da secretaria, montadas de verdade: no telefone cada carta vira uma linha da lista, com o rótulo que o cabeçalho da tabela daria
describe("a lista das cartas na tela", () => {
  const fonte = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "..", "app", "modulos", "pessoas.js"), "utf8").replace(/\r\n/g, "\n");
  const script = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "..", "app", "script.js"), "utf8").replace(/\r\n/g, "\n");
  const trecho = (texto, de, ate) => texto.slice(texto.indexOf(de), texto.indexOf(ate));
  const formatar = trecho(script, "function formatarDataEbd", "function formatarMoedaEbd");
  async function listaDe(funcao, carta) {
    const caixa = { innerHTML: "" };
    const codigo = formatar + trecho(fonte, "const ROTULO_CARTA = ", "async function emitirCarta");
    await new Function("document", "authMatricula", "API_BASE", "fetchProtegido", "jsonDaTela", "escaparHtmlEbd", "argsAttr", `${codigo}; return ${funcao}();`)(
      { getElementById: () => caixa }, "31", "/api", async () => ({}), async () => [carta], (v) => (v == null ? "" : String(v)), (...a) => JSON.stringify(a));
    return caixa.innerHTML;
  }
  const carta = { cartaId: 5, membroId: 31, nome: "Ana de Mentira", tipo: "RECOMENDACAO", status: "EMITIDA", destino: null, dataPedido: "2026-12-22", dataValidade: "2027-01-21" };
  test.each(["carregarMinhasCartas", "carregarCartas"])("%s: as datas no padrão brasileiro e os dois botões", async (funcao) => {
    const html = await listaDe(funcao, carta);
    expect(html).toContain('class="tabela-frequencia tabela-cartas"');
    expect(html).toContain('<td data-rotulo="Pedido">22/12/2026</td>');
    expect(html).toContain('<td data-rotulo="Validade">21/01/2027</td>');
    expect(html).not.toContain("2026-12-22");
    expect(html).toContain("Imprimir");
    expect(html).toContain("Baixar PDF");
  });
  test.each(["carregarMinhasCartas", "carregarCartas"])("%s: a carta ainda sem validade fica com o traço", async (funcao) => {
    expect(await listaDe(funcao, { ...carta, status: "SOLICITADA", dataValidade: null })).toContain('<td data-rotulo="Validade">-</td>');
  });
});
