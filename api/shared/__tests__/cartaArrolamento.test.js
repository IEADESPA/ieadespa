// A Carta de Recomendação sem empecilho (#241, decisão do responsável de 22/12/2026): a própria pessoa do rol tira a sua na hora, em qualquer situação, quantas
// vezes precisar, e a carta diz a situação verdadeira de hoje. A ficha a completar (ARROLAMENTO) sai como "cadastro em atualização", sem "Membro", "Comunhão" nem a
// data de entrada, que a secretaria ainda não conferiu. A Mudança e o Atestado Supletivo de quem está em arrolamento seguem sem documento (volta 10 do Membros).
// A regra pura (shared/cartaSituacao.js), as duas rotas com o banco simulado e a impressão (o banco de verdade fica no e2e-103).
jest.mock("../db", () => {
  const novaRequisicao = () => {
    const inputs = {};
    const r = { input: (n, _t, v) => { inputs[n] = v; return r; }, query: async (texto) => {
      if (/sp_getapplock/.test(texto)) { mockTravas.push(inputs.recurso); return { recordset: [{ resultado: 0 }] }; }
      mockConsultas.push({ sql: texto, inputs: { ...inputs } });
      return { recordset: mockRespostas.length ? mockRespostas.shift() : [], rowsAffected: [1] };
    } };
    return r;
  };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return novaRequisicao(); } }
  return { getPool: async () => ({ request: novaRequisicao }), sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../directusContas", () => ({ garantirContaSite: jest.fn(async () => true) }));
jest.mock("../protocolo", () => ({ gerarProtocolo: jest.fn(async () => "CARTA-2026-0001") }));
const mockConsultas = [];
const mockTravas = [];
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
beforeEach(() => { mockConsultas.length = 0; mockRespostas.length = 0; mockTravas.length = 0; jest.clearAllMocks(); });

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
  funcao: null, cargoMinisterial: null, situacaoMembro, statusNoRol: "ATIVO", sobDisciplina: 0, excluido: 0, estadoCivil: null, ...extra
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
  test("a mesma carta, com o mesmo protocolo, diz a situação do momento em que é baixada", async () => {
    for (const [sobDisciplina, rotulo] of [[0, "Comunhão"], [1, "Observação"], [0, "Comunhão"]]) {
      const { r, tudo } = await pdfDe(cartaNoBanco("EM_COMUNHAO", { sobDisciplina }));
      expect(r.status).toBe(200);
      expect(tudo).toContain(`por se achar em: ${rotulo}.`);
      expect(tudo).toContain("Protocolo CARTA-2026-0001");
      expect(mockConsultas[mockConsultas.length - 1].sql).toMatch(/AS sobDisciplina[\s\S]*WHERE c\.CartaId = @id/);   // lida do banco a cada vez
    }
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

const FORA_DO_ROL = "A Carta de Recomendação não sai pelo sistema neste momento. Procure a secretaria da sua congregação.";   // a mesma para todos: não diz a situação, e serve a quem está de licença

describe("SolicitarCarta: a Recomendação sai na hora, em qualquer situação", () => {
  const pedir = (corpo = {}) => chamar(solicitar, { metodo: "POST", corpo: { matricula: 31, tipo: "RECOMENDACAO", ...corpo }, token: tokenDe(31) });
  const gravadas = () => mockConsultas.filter((c) => /INSERT INTO CartasTransito/.test(c.sql));
  const trilha = () => require("../auditoria").registrarAuditoriaNaTransacao.mock.calls.map((c) => c[1]);
  const ana = (situacaoMembro, extra = {}) => [{ Nome: "Ana de Mentira", situacaoMembro, statusNoRol: "ATIVO", sobDisciplina: 0, excluido: 0, ...extra }];
  test.each(["EM_COMUNHAO", "SEM_COMUNHAO", "CONGREGADO", "NOVO_CONVERTIDO", "ARROLAMENTO", "QUALQUER"])(
    "%s: 201, emitida e registrada, sem guardar a situação", async (situacao) => {
      mockRespostas.push(ana(situacao, { sobDisciplina: 1 }), [], [{ CartaId: 7 }]);
      const r = await pedir();
      expect(r.status).toBe(201);
      expect(r.body).toMatchObject({ sucesso: true, cartaId: 7 });
      expect(gravadas()).toHaveLength(1);
      expect(gravadas()[0].inputs.membroId).toBe(31);
      expect(JSON.stringify([gravadas(), trilha()])).not.toMatch(/situacao|disciplina|COMUNHAO|OBSERVACAO|EM_ATUALIZACAO/i);   // nem na carta nem na trilha
      expect(trilha()).toEqual([expect.objectContaining({ tabela: "CartasTransito", registroId: 7, usuarioId: 31 })]);
      expect(mockTravas).toEqual(["carta_31"]);
    });
  test.each([["com a mesma situação", {}], ["mesmo com a situação mudada", { sobDisciplina: 1 }]])("uma por dia: de novo no mesmo dia, %s, é a carta já tirada", async (_nome, extra) => {
    mockRespostas.push(ana("EM_COMUNHAO", extra), [{ CartaId: 7 }]);
    const r = await pedir();
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ sucesso: true, cartaId: 7 });
    expect(mockConsultas[1].inputs).toEqual({ id: 31, hoje: require("../dataBrasilia").hojeBrasilia() });   // a procura não olha a situação
    expect(mockConsultas[1].sql).toMatch(/MembroId = @id AND Tipo = 'RECOMENDACAO' AND Status = 'EMITIDA' AND DataEmissao = @hoje\s+ORDER BY/);
    expect(gravadas()).toHaveLength(0);
    expect(trilha()).toHaveLength(0);
  });
  test("a pessoa só diz que quer a carta: o destino e a observação do pedido são ignorados", async () => {
    mockRespostas.push(ana("EM_COMUNHAO"), [], [{ CartaId: 7 }]);
    expect((await pedir({ destino: "Texto de quem pede", motivoSaida: "Outro texto", observacao: "Mais um" })).status).toBe(201);
    expect(gravadas()[0].sql).not.toMatch(/Destino|MotivoSaida/);
    expect(JSON.stringify([gravadas(), trilha()])).not.toMatch(/Texto de quem pede|Outro texto|Mais um/);
  });
  test.each([["a exclusão que já vale", { excluido: 1 }], ["DESLIGADO", { statusNoRol: "DESLIGADO" }], ["FALECIDO", { statusNoRol: "FALECIDO" }], ["LICENCA_CANDIDATURA", { statusNoRol: "LICENCA_CANDIDATURA" }],
    ["sem o status", { statusNoRol: null }]])("%s: 422 com a frase neutra, e nada se grava", async (_nome, extra) => {
    mockRespostas.push(ana("EM_COMUNHAO", extra));
    const r = await pedir();
    expect(r.status).toBe(422);
    expect(r.body).toEqual({ sucesso: false, mensagem: FORA_DO_ROL });
    expect(gravadas()).toHaveLength(0);
    expect(trilha()).toHaveLength(0);
  });
  test("a emissão e a validade são do dia de Brasília (sábado às 22h30 ainda é sábado)", async () => {
    jest.useFakeTimers({ now: new Date("2026-12-27T01:30:00Z"), doNotFake: ["nextTick", "setImmediate"] });
    try {
      mockRespostas.push(ana("EM_COMUNHAO"), [], [{ CartaId: 9 }]);
      await pedir();
      expect(gravadas()[0].inputs).toMatchObject({ hoje: "2026-12-26", validade: "2027-01-25" });
    } finally { jest.useRealTimers(); }
  });
});

describe("CartaPdf: quem tem o papel", () => {
  test.each(["ATESTADO_SUPLETIVO", "MUDANCA"])("%s já emitida da ficha a completar: continua 422 com a frase neutra, sem gastar protocolo", async (tipo) => {
    const { r } = await pdfDe(cartaNoBanco("ARROLAMENTO", { tipo, protocolo: null }));
    expect(r.status).toBe(422);
    expect(r.body.mensagem).toMatch(RECUSA);
    expect(mockConsultas.some((c) => /UPDATE CartasTransito SET Protocolo/.test(c.sql))).toBe(false);
  });
  const lider = (permissoes, escopo = ["Congregação de Mentira"], extra = {}) => auth.reassinarSessao({ membroId: 90, permissoes, escopoCongregacoes: escopo, termosPendentes: [], nivel: "LOCAL", ...extra });
  const deOutro = async (linha, token) => { mockRespostas.push([{ CongregacaoNome: "Congregação de Mentira", ExtensaoNome: null }]); return pdfDe(linha, token); };
  const NAO_ENCONTRADA = { sucesso: false, mensagem: "Carta não encontrada." };
  test("a Recomendação: quem tem \"disciplina\" no escopo baixa; quem só tem \"pessoas\" recebe a mesma resposta da carta que não existe", async () => {
    const com = await deOutro(cartaNoBanco("EM_COMUNHAO", { sobDisciplina: 1 }), lider(["disciplina"]));
    expect(com.r.status).toBe(200);
    expect(com.tudo).toContain("por se achar em: Observação.");
    for (const linha of [cartaNoBanco("EM_COMUNHAO", { sobDisciplina: 1 }), cartaNoBanco("EM_COMUNHAO"), cartaNoBanco("EM_COMUNHAO", { excluido: 1 }), cartaNoBanco("ARROLAMENTO", { protocolo: null }), undefined]) {
      mockConsultas.length = 0;
      const sem = await deOutro(linha, lider(["pessoas"]));
      expect(sem.r).toMatchObject({ status: 404, body: NAO_ENCONTRADA });
      expect(sem.textos).toEqual([]);
      expect(mockConsultas.some((c) => /UPDATE/.test(c.sql))).toBe(false);
    }
  });
  test("a \"disciplina\" vale só no escopo dela: com \"pessoas\" aqui e \"disciplina\" em outra congregação, sem o papel", async () => {
    const dois = lider([], [], { concessoes: [
      { origem: "PROPRIA", nivel: "LOCAL", permissoes: ["pessoas"], escopoCongregacoes: ["Congregação de Mentira"] },
      { origem: "PROPRIA", nivel: "LOCAL", permissoes: ["disciplina"], escopoCongregacoes: ["Outra de Mentira"] }] });
    expect((await deOutro(cartaNoBanco("EM_COMUNHAO"), dois)).r.status).toBe(404);
    expect((await deOutro(cartaNoBanco("EM_COMUNHAO", { tipo: "MUDANCA" }), dois)).r.status).toBe(200);
    expect((await deOutro(cartaNoBanco("EM_COMUNHAO"), lider(["disciplina"], ["Outra de Mentira"]))).r.status).toBe(403);
  });
  test("a Mudança e o Atestado continuam com a secretaria, e só com ela", async () => {
    for (const tipo of ["MUDANCA", "ATESTADO_SUPLETIVO"]) {
      expect((await deOutro(cartaNoBanco("EM_COMUNHAO", { tipo }), lider(["pessoas"]))).r.status).toBe(200);
      expect((await deOutro(cartaNoBanco("EM_COMUNHAO", { tipo }), lider(["disciplina"]))).r.status).toBe(404);
    }
  });
  test("a carta de outra pessoa: 403 para o membro comum", async () => {
    const r = await chamar(cartaPdf, { ligacao: { id: "5" }, query: { matricula: "31" }, token: tokenDe(32) });
    expect(r.status).toBe(403);
  });
  test.each([["a exclusão que já vale", { excluido: 1 }], ["fora do rol", { statusNoRol: "DESLIGADO" }]])("%s: a Recomendação já emitida também não sai, sem gastar protocolo", async (_nome, extra) => {
    const { r } = await pdfDe(cartaNoBanco("EM_COMUNHAO", { protocolo: null, ...extra }));
    expect(r).toMatchObject({ status: 422, body: { mensagem: FORA_DO_ROL } });
    expect(mockConsultas).toHaveLength(1);
    const carta = await minhaCarta(cartaNoBanco("EM_COMUNHAO", extra));
    expect(carta).toMatchObject({ situacaoCarta: null, recusa: FORA_DO_ROL });
    expect(JSON.stringify(carta)).not.toMatch(/excluido|statusNoRol|DESLIGADO/);
    const papel = impressaoDe(carta);
    expect(papel.html).toBe("");
    expect(papel.avisos).toEqual([FORA_DO_ROL]);
  });
  test("a exclusão não mexe na carta de Mudança já emitida", async () => {
    expect((await pdfDe(cartaNoBanco("EM_COMUNHAO", { tipo: "MUDANCA", excluido: 1, statusNoRol: "DESLIGADO" }))).r.status).toBe(200);
  });
  test("a Recomendação já emitida não imprime o destino nem a observação; a Mudança imprime, como antes", async () => {
    const livre = { destino: "Texto livre um", motivoSaida: "Texto livre dois" };
    const pdf = await pdfDe(cartaNoBanco("EM_COMUNHAO", livre)), html = impressaoDe(await minhaCarta(cartaNoBanco("EM_COMUNHAO", livre))).html;
    for (const papel of [pdf.tudo, html]) { expect(papel).toContain("Vale sem assinatura"); expect(papel).not.toMatch(/Texto livre|OBS:/); }
    const mudanca = await pdfDe(cartaNoBanco("EM_COMUNHAO", { tipo: "MUDANCA", ...livre }));
    expect(mudanca.tudo).toContain("Apresentamos à Igreja em Texto livre um");
    expect(mudanca.tudo).toContain("OBS: Texto livre dois");
  });
  test("o protocolo: a 1ª vez gasta um; quem chega junto usa o que já está gravado", async () => {
    mockRespostas.push([cartaNoBanco("EM_COMUNHAO", { protocolo: null })], [{ Protocolo: null }]);
    const baixar = () => chamar(cartaPdf, { ligacao: { id: "5" }, query: { matricula: "31" }, token: tokenDe(31) });
    expect((await baixar()).status).toBe(200);
    const { gerarProtocolo } = require("../protocolo");
    expect(gerarProtocolo).toHaveBeenCalledTimes(1);
    expect(mockConsultas.filter((c) => /UPDATE CartasTransito SET Protocolo/.test(c.sql))).toHaveLength(1);
    mockRespostas.push([cartaNoBanco("EM_COMUNHAO", { protocolo: null })], [{ Protocolo: "CARTA-2026-0044" }]);
    const escrito = jest.spyOn(require("pdfkit").prototype, "text");
    await baixar();
    expect(escrito.mock.calls.map((c) => String(c[0])).join("\n")).toContain("Protocolo CARTA-2026-0044");
    escrito.mockRestore();
    expect(gerarProtocolo).toHaveBeenCalledTimes(1);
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
  const carta = { cartaId: 5, membroId: 31, nome: "Ana de Mentira", papel: true, tipo: "RECOMENDACAO", status: "EMITIDA", destino: null, dataPedido: "2026-12-22", dataValidade: "2027-01-21" };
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
  test("a secretaria sem o papel da Recomendação vê que ela foi tirada e o dia, sem Imprimir nem Baixar PDF; a Mudança continua com os botões", async () => {
    const html = await listaDe("carregarCartas", { ...carta, papel: false });
    expect(html).toContain("Recomendação");
    expect(html).toContain("22/12/2026");
    expect(html).toContain("Cancelar");
    expect(html).not.toMatch(/Imprimir|Baixar PDF/);
    expect(await listaDe("carregarCartas", { ...carta, papel: undefined, tipo: "MUDANCA" })).toMatch(/Imprimir[\s\S]*Baixar PDF/);
  });
});
