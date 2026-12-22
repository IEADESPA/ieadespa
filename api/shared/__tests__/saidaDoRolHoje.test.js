// #118 (04/12/2026) — enquanto a saída do rol nova (#78) não está no ar, as telas dizem a verdade de hoje: não há como dar baixa pelo sistema de quem saiu do
// rol, e a carta de mudança não sai pelo aplicativo. Achados T40 e T41 da conferência tela por tela (#106, 02/12/2026):
//  - a tela "Desligamentos" dizia "Esta tela ainda vai ser desenhada e aprovada. Até lá, a saída do rol continua pelo caminho de hoje, com a secretaria." (a tela
//    já foi aprovada nas rodadas 29 e 31, e o "caminho de hoje" saiu do menu com as telas antigas);
//  - o editor da ficha respondia "A situação no rol muda pelo desligamento, pela carta ou pelo processo." e "A saída é registrada pelo desligamento.";
//  - a tela antiga Minha vida › Cartas de trânsito deixava o membro pedir e confirmar a Carta de Mudança, que ficava "confirmada" sem chegar a ninguém (nenhum
//    aviso, nenhuma tela da secretaria, e o desligamento e a limpeza dos dados prometidos para 30 dias nunca aconteciam).
// A porta antiga fechada para a MUDANCA é o pedaço da fatia 1 da #78 (ramo v10-membros-svelte, c2f60fa8) que serve sem a #78: o resto da fatia (a saída na hora,
// a sessão só das cartas, o PDF com o QR) espera a #78. O banco é simulado pelo TEXTO da consulta; contra o SQL Server, o e2e-107 e a seção 8 do e2e-152.
let mockRegras = [];
let mockConsultas = [];
jest.mock("../db", () => {
  const novoRequest = () => {
    const inputs = {};
    const r = {
      input: (n, _t, v) => { inputs[n] = v; return r; },
      query: async (texto) => {
        mockConsultas.push({ sql: texto, inputs: { ...inputs } });
        for (const [padrao, valor] of mockRegras) if (padrao.test(texto)) return { recordset: typeof valor === "function" ? valor(inputs) : valor, rowsAffected: [1] };
        return { recordset: [], rowsAffected: [0] };
      }
    };
    return r;
  };
  class Transaction { async begin() {} async commit() {} async rollback() {} }
  class Request { constructor() { return novoRequest(); } }
  return { getPool: async () => ({ request: novoRequest }), sql: new Proxy({ Transaction, Request }, { get: (alvo, prop) => (prop in alvo ? alvo[prop] : () => undefined) }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), registrarAuditoriaNaTransacao: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../directusContas", () => ({ garantirContaSite: jest.fn(async () => true) }));
jest.mock("../notificacoes", () => ({ resolverDestinatariosPorPermissao: jest.fn(async () => []), criarNotificacao: jest.fn(async () => ({ criada: true })) }));
jest.mock("../notificacaoMotor", () => ({ enviarCanaisNotificacao: jest.fn(async () => ({})) }));

const fs = require("fs");
const path = require("path");
const auth = require("../auth");
const regras = require("../edicaoFicha");
const { registrarAuditoria } = require("../auditoria");
const { garantirContaSite } = require("../directusContas");
const notificacoes = require("../notificacoes");
const hCarta = require("../../SolicitarCarta/index.js");

const RAIZ = path.join(__dirname, "..", "..", "..");
const ler = (rel) => fs.readFileSync(path.join(RAIZ, rel), "utf8");
// o que não existe hoje e as frases antigas não podem voltar
const PROMESSA_FALSA = /caminho de hoje|ainda vai ser desenhada|pelo desligamento|pela carta|desliga você do rol|seus dados pessoais são minimizados/i;

describe("o editor da ficha: a situação e a saída não prometem um caminho que não existe", () => {
  const BAIXA = "A situação no rol não muda por aqui. A baixa de quem saiu do rol (a pedido, por falecimento ou pelo processo da Igreja) ainda não está no "
    + "sistema: vem com a tela de Desligamentos.";
  const SAIDA = "A saída do rol ainda não está no sistema: vem com a tela de Desligamentos.";
  test.each([["status", BAIXA], ["situacaoMembro", BAIXA], ["motivoSaida", SAIDA], ["dataSaida", SAIDA]])("%s: a frase de hoje", (campo, frase) => {
    expect(regras.OUTRO_CAMINHO[campo]).toBe(frase);
    expect(regras.OUTRO_CAMINHO[campo]).not.toMatch(PROMESSA_FALSA);
  });
  test("é a frase que a secretaria recebe ao tentar mudar o campo (a regra e a conferência do valor)", () => {
    expect(regras.podeSecretariaMudar("status", { papel: "GERAL" })).toEqual({ pode: false, motivo: BAIXA });
    expect(regras.validar("dataSaida", "2026-12-01", "2026-12-04")).toEqual({ ok: false, mensagem: SAIDA });
  });
  test("nenhum outro caminho do editor promete a saída", () => {
    for (const [campo, frase] of Object.entries(regras.OUTRO_CAMINHO)) expect([campo, frase]).toEqual([campo, expect.not.stringMatching(PROMESSA_FALSA)]);
  });
});

describe("a tela Desligamentos diz a verdade de hoje", () => {
  const app = ler("front/src/membros/App.svelte");
  const aviso = (app.match(/<EmConstrucao titulo="Desligamentos" texto="([^"]+)" \/>/) || [])[1];
  test("o aviso diz que ainda não dá para dar baixa pelo sistema e que a ficha continua no rol", () => {
    expect(aviso).toBe("Ainda não dá para dar baixa pelo sistema de quem saiu do rol (a pedido, por falecimento ou pelo processo da Igreja). Esta tela já foi "
      + "desenhada e aprovada e entra com a saída nova; até lá, a ficha continua no rol.");
    expect(aviso).not.toMatch(PROMESSA_FALSA);
  });
  // decisões do responsável de 04/12/2026: anotar e guardar (só na secretaria da congregação); a baixa vem com a saída nova; a carta de mudança sai no papel
  test("no topo, a linha do que fazer até lá: anotar e guardar na congregação, a baixa com a saída nova, a carta de mudança no papel", () => {
    const tela = (app.match(/nav\.rota\.tela === "desligamentos"\}([\s\S]*?)\{:else if/) || [])[1] || "";
    const linha = ((tela.match(/<Aviso tom="info">([\s\S]*?)<\/Aviso>/) || [])[1] || "").replace(/<[^>]+>/g, "");
    expect(linha).toMatch(/anote a matrícula, o nome, a data e o motivo/);
    expect(linha).toMatch(/sem CPF nem endereço/);
    expect(linha).toMatch(/guarde na secretaria da congregação/);
    expect(linha).toMatch(/a baixa no sistema vem com a saída nova/);
    expect(linha).toMatch(/carta de mudança sai no papel, pela secretaria/);
    expect(linha).not.toMatch(PROMESSA_FALSA);
    expect(tela.indexOf("<Aviso")).toBeGreaterThan(-1);
    expect(tela.indexOf("<Aviso")).toBeLessThan(tela.indexOf("<EmConstrucao"));   // no topo, antes do "em construção"
  });
});

// ---------------------------------------------------------------- a porta antiga das cartas (SolicitarCarta)
const MSG_MUDANCA = "A carta de mudança sai na hora, em “Pedir a minha carta”, na Minha vida.";
const MSG_ATESTADO = "O Atestado de Trânsito Supletivo não sai pelo aplicativo: quem emite é o Conselho de Ética e Integridade (CEI). Fale com a secretaria da sua congregação.";
const sessaoDo = (membroId = 10) => auth.reassinarSessao({ membroId, via: "PIN", permissoes: [], escopoCongregacoes: [], termosPendentes: [] });
async function pedirCarta(corpo, membroId = 10) {
  const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  await hCarta(context, { method: "POST", query: {}, body: { matricula: membroId, ...corpo }, headers: { "x-auth-token": sessaoDo(membroId) } });
  return context.res;
}
const quando = (padrao, valor) => mockRegras.push([padrao, valor]);
const gravou = () => mockConsultas.filter((c) => /\b(INSERT|UPDATE|DELETE|MERGE)\b/i.test(c.sql));

describe("a porta antiga das cartas: a carta de mudança e o atestado fechados, a recomendação como sempre", () => {
  beforeEach(() => {
    mockRegras = []; mockConsultas = [];
    registrarAuditoria.mockClear(); garantirContaSite.mockClear(); notificacoes.criarNotificacao.mockClear();
    quando(/sp_getapplock/, [{ resultado: 0 }]);
    quando(/SELECT m\.Nome, [\s\S]*FROM MembroReferencia m/, [{ Nome: "Pessoa de Teste", situacaoMembro: "EM_COMUNHAO", statusNoRol: "ATIVO", sobDisciplina: 0, excluido: 0 }]);
    quando(/INSERT INTO CartasTransito/, [{ CartaId: 77 }]);
  });
  test("pedir a carta de mudança: recusado com a frase de hoje, sem gravar nada nem avisar ninguém", async () => {
    const r = await pedirCarta({ tipo: "MUDANCA", destino: "Igreja de Teste", motivoSaida: "Mudança de cidade" });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ sucesso: false, mensagem: MSG_MUDANCA });
    expect(gravou()).toHaveLength(0);
    expect(registrarAuditoria).not.toHaveBeenCalled();
    expect(notificacoes.criarNotificacao).not.toHaveBeenCalled();
  });
  test("confirmar a carta de mudança (a tela antiga em cache, ou o pedido direto): recusado, nada fica \"confirmado\" e a conta do site não é criada", async () => {
    quando(/SELECT TOP 1 CartaId, Status FROM CartasTransito/, [{ CartaId: 55, Status: "SOLICITADA" }]);
    const r = await pedirCarta({ tipo: "MUDANCA", confirmar: true, manterAcessoSite: true });
    expect(r.body).toEqual({ sucesso: false, mensagem: MSG_MUDANCA });
    expect(gravou()).toHaveLength(0);
    expect(garantirContaSite).not.toHaveBeenCalled();
  });
  test("a recomendação não tem o que confirmar (sai na hora): confirmar não muda a carta", async () => {
    quando(/SELECT TOP 1 CartaId, Status FROM CartasTransito/, [{ CartaId: 56, Status: "EMITIDA" }]);
    const r = await pedirCarta({ tipo: "RECOMENDACAO", confirmar: true });
    expect(r.body).toEqual({ sucesso: false, mensagem: "Nenhuma solicitação pendente para confirmar." });
    expect(gravou()).toHaveLength(0);
  });
  test("a carta de recomendação continua saindo na hora (EMITIDA, 30 dias)", async () => {
    const r = await pedirCarta({ tipo: "RECOMENDACAO", destino: "Igreja de Teste" });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ sucesso: true, cartaId: 77 });
    const ins = gravou();
    expect(ins).toHaveLength(1);
    expect(ins[0].sql).toMatch(/'EMITIDA'/);
    expect(ins[0].inputs.tipo).toBe("RECOMENDACAO");
  });
  test("o Atestado de Trânsito Supletivo (#226): só o Conselho emite; o pedido e a confirmação são recusados, sem gravar nada", async () => {
    for (const extra of [{}, { confirmar: true }, { destino: "Igreja de Teste" }]) {
      const r = await pedirCarta({ tipo: "ATESTADO_SUPLETIVO", ...extra });
      expect(r.status).toBe(200);
      expect(r.body).toEqual({ sucesso: false, mensagem: MSG_ATESTADO });
    }
    expect(gravou()).toHaveLength(0);
    expect(registrarAuditoria).not.toHaveBeenCalled();
  });
  test("lixo no tipo continua 400, e a matrícula de outra pessoa continua barrada", async () => {
    for (const tipo of [undefined, "", "mudanca", "MUDANCA ", ["MUDANCA"], { t: 1 }, "MUDANCA' OR 1=1--"]) {
      const r = await pedirCarta({ tipo });
      expect(r.status).toBe(400);
    }
    const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
    await hCarta(context, { method: "POST", query: {}, body: { matricula: 11, tipo: "MUDANCA" }, headers: { "x-auth-token": sessaoDo(10) } });
    expect(context.res.status).toBe(403);
    expect(gravou()).toHaveLength(0);
  });
});

describe("a tela antiga (Minha vida › Cartas de trânsito) não oferece mais a carta de mudança", () => {
  const html = ler("app/index.html");
  const bloco = html.slice(html.indexOf('<div id="subMeupainelCartas"'), html.indexOf('<div id="cxMinhasCartas"></div>'));
  const pessoas = ler("app/modulos/pessoas.js");
  test("o botão da carta de mudança abre o pedido novo (#78); sem o do atestado (#226); a recomendação fica", () => {
    expect(bloco.length).toBeGreaterThan(100);
    expect(bloco).toMatch(/data-args-click='\["MUDANCA"\]'/);
    expect(pessoas).toMatch(/if \(tipo === "MUDANCA"\) \{\s+if \(typeof abrirPedidoDaCartaCasca === "function"\) abrirPedidoDaCartaCasca\(\);/);
    expect(bloco).toMatch(/data-args-click='\["RECOMENDACAO"\]'/);
    expect(bloco).not.toMatch(/ATESTADO_SUPLETIVO/);
    expect(bloco).toContain(MSG_ATESTADO.replace("Atestado de Trânsito Supletivo", "<strong>Atestado de Trânsito Supletivo</strong>"));
    expect(/"meupainel:cartas": "([^"]*)"/.exec(ler("app/script.js"))[1]).not.toMatch(/ou Atestado|segundo passo/);
  });
  test("o texto diz a verdade de hoje (e não promete o desligamento nem a limpeza dos dados)", () => {
    expect(bloco).not.toMatch(PROMESSA_FALSA);
    expect(bloco).toMatch(/A <strong>carta de mudança<\/strong> é a sua saída do rol/);
  });
  test("o pedido da tela não tem mais o caminho da carta de mudança (nem a confirmação dela)", () => {
    expect(pessoas).not.toMatch(/Confirmar desligamento/);
    expect(pessoas).not.toMatch(/confirmarCartaPendente/);
    expect(pessoas).not.toMatch(/tipo, confirmar: true/);
  });
});
