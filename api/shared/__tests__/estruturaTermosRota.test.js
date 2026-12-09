// FASE 10, módulo 3 (Estrutura), F4 — as ROTAS do termo de posse (api/EstruturaTermos) e a página pública do QR (api/ConferirTermo): quem pode cada
// ação, o 400 do lixo antes do banco, o 404 que não diz o que existe, a senha errada (422) que não derruba a sessão, o PDF e o 500 sem vazar detalhe.
// A camada do banco é simulada aqui; o caminho no banco de verdade está no roteiro e2e-402 (tools/e2e-localdb).
jest.mock("../db", () => ({ getPool: jest.fn(async () => ({ fake: true })), sql: {} }));
const NAO = { erro: { status: 404, body: { sucesso: false, mensagem: "Termo não encontrado." } } };
jest.mock("../estruturaTermoDb", () => ({
  meusTermos: jest.fn(async () => [{ termoId: 7, aceito: false }]),
  meuTermo: jest.fn(async (pool, membroId, id) => (id === 7 ? { termo: { termoId: 7 } } : { erro: { status: 404, body: { sucesso: false, mensagem: "Termo não encontrado." } } })),
  aceitarMeu: jest.fn(async (pool, membroId, id, senha) => (senha === "0000"
    ? { erro: { status: 422, body: { sucesso: false, motivo: "ERRADA", mensagem: "Senha incorreta. Confira e digite de novo." } } }
    : { aceitoEm: "05/01/2027, às 18h20", codigo: "D4M-8K2-7QX" })),
  aceitarNoBalcao: jest.fn(async () => ({ aceitoEm: "07/01/2027, às 9h00", codigo: "AAA-BBB-CCC" })),
  listaDoNivel: jest.fn(async () => ({ nivel: "local", ano: 2027, numeros: { termos: 1 }, lista: [] })),
  modelos: jest.fn(async () => ({ ano: 2027, lista: [] })),
  salvarModelo: jest.fn(async () => ({ salvo: true })),
  criarModelo: jest.fn(async (pool, visao, pedido) => (pedido.nome === "Tesoureiro" ? { erro: { status: 409, body: { sucesso: false, mensagem: "Já existe um modelo com esse nome." } } }
    : { chave: "LIDER_DA_EBD", nome: pedido.nome, quemUsa: "líder da EBD", cargos: ["Líder da EBD"], aceitos: 0 })),
  exemploDoRascunho: jest.fn((texto, hoje) => ({ termo: { arquivo: "exemplo-termo-modelo-novo.pdf", texto, hoje } })),
  exemploDoModelo: jest.fn(async (pool, chave) => (chave === "TESOUREIRO" ? { termo: { arquivo: "exemplo-termo-tesoureiro.pdf" } } : { erro: { status: 404, body: { sucesso: false, mensagem: "Modelo não encontrado." } } })),
  loteDoAssinante: jest.fn(async (pool, membroId) => (membroId === 100 ? { papel: "PRESIDENTE", lista: [] } : { erro: { status: 404, body: { sucesso: false, mensagem: "Termo não encontrado." } } })),
  assinarLote: jest.fn(async () => ({ assinados: 2, deFora: 0 })),
  abrir: jest.fn(async () => ({ termo: { termoId: 7 } })),
  dadosDoPdf: jest.fn(async (pool, u, id) => (id === 7 ? { termo: { arquivo: "termo-2027-debora-lima.pdf" } } : { erro: { status: 404, body: { sucesso: false, mensagem: "Termo não encontrado." } } })),
  conferir: jest.fn(async (pool, codigo) => (codigo === "D4M8K27QX" ? { situacao: "VALENDO", protocolo: "TP-2027-00112", nome: "Débora Lima" } : null))
}));
jest.mock("../pdfTermoPosse", () => ({ gerarPdfTermo: jest.fn(async () => Buffer.from("%PDF-1.3 de mentira")) }));
// F5: o aceite que liga o acesso do cargo reassina a MESMA sessão pela entrada (a mesma de auth/renovar)
jest.mock("../entradaPessoa", () => ({
  cargoDaPessoa: jest.fn(async (pool, membroId) => (membroId === 52 ? { suspenso: true } : membroId === 53 ? { cargo: { papelId: 1, geral: true } } : { cargo: null })),
  pedeChave: jest.fn(async (pool, membroId, cargo) => !!(cargo && cargo.geral)),
  concluir: jest.fn(async (pool, req, pessoa, cargo, opcoes) => ({ body: { sucesso: true, token: "token-novo", nome: pessoa.nome, tipo: "1º secretário · Vila Nova",
    permissoes: ["pessoas", "estrutura"], matricula: pessoa.membroId, sid: opcoes.sid } }))
}));

const auth = require("../auth");
const db = require("../estruturaTermoDb");
const entrada = require("../entradaPessoa");
const handler = require("../../EstruturaTermos/index.js");
const conferir = require("../../ConferirTermo/index.js");

const fator = () => ({ via: "CHAVE", em: Date.now() });
const tok = {
  pin: () => auth.reassinarSessao({ membroId: 50, via: "PIN", nivel: null, escopoCongregacoes: [], permissoes: [], termosPendentes: [] }),
  provisorio: () => auth.reassinarSessao({ membroId: 51, via: "PIN", pinProvisorio: true, nivel: null, escopoCongregacoes: [], permissoes: [], termosPendentes: [] }),
  geral: () => auth.reassinarSessao({ membroId: 100, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["estrutura"], termosPendentes: [] }),
  local: () => auth.reassinarSessao({ membroId: 9, via: "SENHA", fator: fator(), nivel: "CONGREGACAO", escopoCongregacoes: ["Vila Nova"], permissoes: ["estrutura"], termosPendentes: [] }),
  semEstrutura: () => auth.reassinarSessao({ membroId: 10, via: "SENHA", fator: fator(), nivel: "GLOBAL", escopoCongregacoes: "TODAS", permissoes: ["pessoas"], termosPendentes: [] })
};
async function chamar({ metodo = "GET", acao = "", id, token, query = {}, corpo, ua } = {}) {
  const context = { bindingData: { acao, id }, log: Object.assign(jest.fn(), { error: jest.fn(), warn: jest.fn(), info: jest.fn() }) };
  const headers = token ? { "x-auth-token": token } : {};
  if (ua) headers["user-agent"] = ua;
  await handler(context, { method: metodo, query, body: corpo, headers });
  return context;
}
beforeEach(() => jest.clearAllMocks());

describe("a pessoa: os meus termos e o aceite com a senha", () => {
  test("sem sessão: 401; a sessão do PIN provisório (de antes do login novo): 401, entre de novo; a do PIN: 200", async () => {
    expect((await chamar({ acao: "meus" })).res.status).toBe(401);
    expect((await chamar({ acao: "meus", token: tok.provisorio() })).res.status).toBe(401);
    const c = await chamar({ acao: "meus", token: tok.pin() });
    expect(c.res.status).toBe(200);
    expect(c.res.headers["Cache-Control"]).toBe("no-store");
    expect(db.meusTermos.mock.calls[0][1]).toBe(50);
  });
  test("o meu termo: o id malformado é 400 sem ir ao banco; o de outra pessoa, 404", async () => {
    expect((await chamar({ acao: "meu", id: "7x", token: tok.pin() })).res.status).toBe(400);
    expect(db.meuTermo).not.toHaveBeenCalled();
    expect((await chamar({ acao: "meu", id: "8", token: tok.pin() })).res.status).toBe(404);
    expect((await chamar({ acao: "meu", id: "7", token: tok.pin() })).res.status).toBe(200);
  });
  test("aceitar: sem a frase marcada ou sem a senha, 400 sem ir ao banco", async () => {
    expect((await chamar({ metodo: "POST", acao: "meu", id: "7", token: tok.pin(), corpo: { senha: "4821" } })).res.status).toBe(400);
    expect((await chamar({ metodo: "POST", acao: "meu", id: "7", token: tok.pin(), corpo: { frase: true } })).res.status).toBe(400);
    expect((await chamar({ metodo: "POST", acao: "meu", id: "7", token: tok.pin(), corpo: "lixo" })).res.status).toBe(400);
    expect(db.aceitarMeu).not.toHaveBeenCalled();
  });
  test("aceitar: a pessoa é a da sessão (nunca do corpo), com o aparelho; a senha errada é 422", async () => {
    const ok = await chamar({ metodo: "POST", acao: "meu", id: "7", token: tok.pin(), corpo: { frase: true, senha: "4821", membroId: 999 }, ua: "Mozilla/5.0 (Linux; Android 14) Mobile" });
    expect(ok.res.status).toBe(200);
    expect(db.aceitarMeu.mock.calls[0].slice(1)).toEqual([50, 7, "4821", "celular Android", expect.any(String)]);
    const errada = await chamar({ metodo: "POST", acao: "meu", id: "7", token: tok.pin(), corpo: { frase: true, senha: "0000" } });
    expect(errada.res.status).toBe(422);
    expect(errada.res.body.mensagem).toBe("Senha incorreta. Confira e digite de novo.");
  });
});

// F5 — o aceite liga o acesso do cargo NA HORA (r35-assinar: "O seu acesso de 1ª secretária já vale."): a MESMA sessão (o mesmo sid) volta reassinada com o
// crachá relido do banco e a senha que acabou de ser digitada como a confirmação recente. Sem sid (token de teste), suspenso ou o acesso que ainda não vale
// (a virada, os 90 dias): nada de sessão nova.
describe("F5: o aceite que liga o acesso do cargo", () => {
  const SID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
  const comSid = (membroId = 50) => auth.reassinarSessao({ membroId, nome: "Débora Lima", via: "MEMBRO", sid: SID, nivel: null, escopoCongregacoes: [], permissoes: [], termosPendentes: [] });
  const aceitou = (acesso) => db.aceitarMeu.mockImplementationOnce(async () => ({ aceitoEm: "05/01/2027, às 18h20", codigo: "D4M-8K2-7QX", acesso }));
  test("vale hoje: a resposta traz o acesso e a MESMA sessão reassinada (o mesmo sid, a confirmação pela senha)", async () => {
    aceitou({ vale: true, rotulo: "1º secretário", aPartirDe: null });
    const c = await chamar({ metodo: "POST", acao: "meu", id: "7", token: comSid(), corpo: { frase: true, senha: "Senha-Debora-1" } });
    expect(c.res.status).toBe(200);
    expect(c.res.body).toMatchObject({ sucesso: true, acesso: { vale: true, rotulo: "1º secretário" }, entrada: { token: "token-novo", matricula: 50, sid: SID } });
    const [, , pessoa, cargo, opcoes] = entrada.concluir.mock.calls[0];
    expect(pessoa).toEqual({ membroId: 50, nome: "Débora Lima" });
    expect(cargo).toBeNull();
    expect(opcoes).toMatchObject({ sid: SID, fator: { via: "SENHA" } });
  });
  test("o acesso que ainda não vale (o mandato do ano que vem): a resposta diz a partir de quando, sem sessão nova", async () => {
    aceitou({ vale: false, rotulo: "1º secretário", aPartirDe: "2028-01-01" });
    const c = await chamar({ metodo: "POST", acao: "meu", id: "7", token: comSid(), corpo: { frase: true, senha: "Senha-Debora-1" } });
    expect(c.res.body.acesso).toEqual({ vale: false, rotulo: "1º secretário", aPartirDe: "2028-01-01" });
    expect(c.res.body.entrada).toBeUndefined();
    expect(entrada.concluir).not.toHaveBeenCalled();
  });
  test("sem sid (a sessão sem linha) ou com o cargo suspenso: sem sessão nova", async () => {
    aceitou({ vale: true, rotulo: "1º secretário", aPartirDe: null });
    let c = await chamar({ metodo: "POST", acao: "meu", id: "7", token: tok.pin(), corpo: { frase: true, senha: "Senha-Debora-1" } });
    expect(c.res.status).toBe(200);
    expect(c.res.body.entrada).toBeUndefined();
    aceitou({ vale: true, rotulo: "1º secretário", aPartirDe: null });
    c = await chamar({ metodo: "POST", acao: "meu", id: "7", token: comSid(52), corpo: { frase: true, senha: "Senha-Debora-1" } });
    expect(c.res.body.entrada).toBeUndefined();
    expect(entrada.concluir).not.toHaveBeenCalled();
  });
  test("quem pede a chave do aparelho (a Geral, o Conselho Fiscal) numa sessão sem a chave: sem sessão nova (o acesso chega na entrada com a chave)", async () => {
    aceitou({ vale: true, rotulo: "Dirigente", aPartirDe: null });
    const semChave = auth.reassinarSessao({ membroId: 53, nome: "Samuel", via: "MEMBRO", sid: SID, nivel: null, escopoCongregacoes: [], permissoes: [], termosPendentes: [] });
    const c = await chamar({ metodo: "POST", acao: "meu", id: "7", token: semChave, corpo: { frase: true, senha: "Senha-Samuel-1" } });
    expect(c.res.status).toBe(200);
    expect(c.res.body.entrada).toBeUndefined();
    expect(entrada.concluir).not.toHaveBeenCalled();
  });
  test("quem entrou com a chave: a sessão nova guarda a chave (a senha do aceite não rebaixa o fator)", async () => {
    aceitou({ vale: true, rotulo: "Dirigente", aPartirDe: null });
    const em = Date.now() - 60000;
    const comChave = auth.reassinarSessao({ membroId: 53, nome: "Samuel", via: "SENHA", sid: SID, fator: { via: "CHAVE", em }, nivel: "GLOBAL",
      escopoCongregacoes: "TODAS", permissoes: ["permissoes"], termosPendentes: [] });
    const c = await chamar({ metodo: "POST", acao: "meu", id: "7", token: comChave, corpo: { frase: true, senha: "Senha-Samuel-1" } });
    expect(c.res.body.entrada).toMatchObject({ token: "token-novo" });
    expect(entrada.concluir.mock.calls[0][4]).toMatchObject({ sid: SID, fator: { via: "CHAVE", em } });
  });
  test("o aceite no balcão não mexe na sessão de ninguém (a secretaria está na dela)", async () => {
    db.aceitarNoBalcao.mockImplementationOnce(async () => ({ aceitoEm: "07/01/2027, às 9h00", codigo: "AAA-BBB-CCC", acesso: { vale: true, rotulo: "2º tesoureiro", aPartirDe: null } }));
    const c = await chamar({ metodo: "POST", acao: "balcao", id: "7", token: tok.local(), corpo: { frase: true, senha: "Senha-Sueli-1" } });
    expect(c.res.status).toBe(200);
    expect(c.res.body.entrada).toBeUndefined();
    expect(entrada.concluir).not.toHaveBeenCalled();
  });
});

describe("a secretaria: a lista, o balcão e os modelos", () => {
  test("sem a permissão 'estrutura': 403 e o banco nem é chamado", async () => {
    for (const [metodo, acao, id] of [["GET", "lista"], ["POST", "balcao", "7"], ["GET", "modelos"]]) {
      expect((await chamar({ metodo, acao, id, token: tok.semEstrutura(), corpo: { frase: true, senha: "1" } })).res.status).toBe(403);
      expect((await chamar({ metodo, acao, id, token: tok.pin(), corpo: { frase: true, senha: "1" } })).res.status).toBe(403);
    }
    for (const f of Object.values(db)) expect(f).not.toHaveBeenCalled();
  });
  test("a lista recebe a VISÃO da permissão e o ano só quando é um ano", async () => {
    await chamar({ acao: "lista", token: tok.local(), query: { ano: "2027" } });
    expect(db.listaDoNivel.mock.calls[0][1].permissoes).toEqual(["estrutura"]);
    expect(db.listaDoNivel.mock.calls[0][3]).toBe(2027);
    await chamar({ acao: "lista", token: tok.local(), query: { ano: "2027; DROP" } });
    expect(db.listaDoNivel.mock.calls[1][3]).toBeNull();
  });
  test("o balcão: a frase e a senha, a visão de quem atende", async () => {
    expect((await chamar({ metodo: "POST", acao: "balcao", id: "7", token: tok.local(), corpo: { senha: "1234" } })).res.status).toBe(400);
    const c = await chamar({ metodo: "POST", acao: "balcao", id: "7", token: tok.local(), corpo: { frase: true, senha: "1234" } });
    expect(c.res.status).toBe(200);
    expect(db.aceitarNoBalcao.mock.calls[0][1].membroId).toBe(9);
  });
  test("os modelos: só a Geral; a chave malformada e o texto lixo são 400", async () => {
    expect((await chamar({ acao: "modelos", token: tok.local() })).res.status).toBe(403);
    const lista = await chamar({ acao: "modelos", token: tok.geral() });
    expect(lista.res.status).toBe(200);
    expect(lista.res.body.hoje).toMatch(/^\d{4}-\d{2}-\d{2}$/); // a tela mostra a data no cabeçalho
    expect((await chamar({ metodo: "POST", acao: "modelos", id: "teso'; --", token: tok.geral(), corpo: { texto: "x".repeat(40) } })).res.status).toBe(400);
    expect((await chamar({ metodo: "POST", acao: "modelos", id: "TESOUREIRO", token: tok.geral(), corpo: { texto: "<b>curto</b>" } })).res.status).toBe(400);
    expect(db.salvarModelo).not.toHaveBeenCalled();
    expect((await chamar({ metodo: "POST", acao: "modelos", id: "TESOUREIRO", token: tok.geral(), corpo: { texto: "cuidar das contas da Congregação com zelo." } })).res.status).toBe(200);
  });
  test("r37-modelo, + Modelo novo: só a Geral; o pedido lixo é 400 antes do banco; o criado é 201; o nome repetido, 409", async () => {
    const corpo = { nome: "Líder da EBD", cargoIds: [12, 13], texto: "dirigir a Escola Bíblica Dominical da [congregação]." };
    expect((await chamar({ metodo: "POST", acao: "modelos", token: tok.local(), corpo })).res.status).toBe(403);
    for (const lixo of [{ ...corpo, cargoIds: "12" }, { ...corpo, nome: "<x>" }, { ...corpo, texto: "curto" }, { ...corpo, texto: "dirigir a EBD com o [nome] da pessoa." }, null]) {
      expect((await chamar({ metodo: "POST", acao: "modelos", token: tok.geral(), corpo: lixo })).res.status).toBe(400);
    }
    expect(db.criarModelo).not.toHaveBeenCalled();
    const c = await chamar({ metodo: "POST", acao: "modelos", token: tok.geral(), corpo });
    expect(c.res.status).toBe(201);
    expect(c.res.body).toMatchObject({ sucesso: true, chave: "LIDER_DA_EBD", nome: "Líder da EBD" });
    expect(db.criarModelo.mock.calls[0][2]).toEqual({ nome: "Líder da EBD", cargoIds: [12, 13], texto: "dirigir a Escola Bíblica Dominical da [congregação]." });
    expect(db.criarModelo.mock.calls[0][3]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((await chamar({ metodo: "POST", acao: "modelos", token: tok.geral(), corpo: { ...corpo, nome: "Tesoureiro" } })).res.status).toBe(409);
  });
  test("r37-modelo, ver como fica no PDF antes de salvar: o exemplo do rascunho, só a Geral, marcado como exemplo; o texto lixo é 400", async () => {
    const pdf = require("../pdfTermoPosse");
    expect((await chamar({ metodo: "POST", acao: "modelos", id: "exemplo", token: tok.local(), corpo: { texto: "dirigir a Escola Bíblica Dominical." } })).res.status).toBe(403);
    expect((await chamar({ metodo: "POST", acao: "modelos", id: "exemplo", token: tok.geral(), corpo: { texto: "<b>x</b>" } })).res.status).toBe(400);
    expect(pdf.gerarPdfTermo).not.toHaveBeenCalled();
    const c = await chamar({ metodo: "POST", acao: "modelos", id: "exemplo", token: tok.geral(), corpo: { nome: "Líder da EBD", texto: "dirigir a Escola Bíblica Dominical." } });
    expect(c.res.status).toBe(200);
    expect(c.res.headers["Content-Type"]).toBe("application/pdf");
    expect(c.res.headers["Content-Disposition"]).toMatch(/exemplo-termo-modelo-novo\.pdf/);
    expect(db.exemploDoRascunho.mock.calls[0][0]).toBe("dirigir a Escola Bíblica Dominical.");
    expect(pdf.gerarPdfTermo.mock.calls[0][1]).toMatchObject({ exemplo: true });
    expect(db.salvarModelo).not.toHaveBeenCalled();
    expect(db.criarModelo).not.toHaveBeenCalled();
  });
  test("ver como fica no PDF (r34-modelos): o exemplo do modelo, só a Geral, marcado como exemplo; a chave lixo é 400 e a que não existe, 404", async () => {
    const pdf = require("../pdfTermoPosse");
    expect((await chamar({ acao: "modelos", id: "TESOUREIRO", token: tok.local() })).res.status).toBe(403);
    expect((await chamar({ acao: "modelos", id: "teso'; --", token: tok.geral() })).res.status).toBe(400);
    expect((await chamar({ acao: "modelos", id: "NAOEXISTE", token: tok.geral() })).res.status).toBe(404);
    expect(pdf.gerarPdfTermo).not.toHaveBeenCalled();
    const c = await chamar({ acao: "modelos", id: "TESOUREIRO", token: tok.geral() });
    expect(c.res.status).toBe(200);
    expect(c.res.headers["Content-Type"]).toBe("application/pdf");
    expect(c.res.headers["Content-Disposition"]).toMatch(/exemplo-termo-tesoureiro\.pdf/);
    expect(pdf.gerarPdfTermo.mock.calls[0][1]).toMatchObject({ exemplo: true });
  });
});

describe("o Presidente e o Secretário Geral: o lote", () => {
  test("quem não tem o cargo da Geral recebe 404; o pedido lixo é 400 sem ir ao banco", async () => {
    expect((await chamar({ acao: "assinar" })).res.status).toBe(401);
    expect((await chamar({ acao: "assinar", token: tok.local() })).res.status).toBe(404);
    expect((await chamar({ acao: "assinar", token: tok.geral() })).res.status).toBe(200);
    expect((await chamar({ metodo: "POST", acao: "assinar", token: tok.geral(), corpo: { termoIds: [], frase: true, senha: "x" } })).res.status).toBe(400);
    expect(db.assinarLote).not.toHaveBeenCalled();
    const c = await chamar({ metodo: "POST", acao: "assinar", token: tok.geral(), corpo: { termoIds: [3, 2], frase: true, senha: "x" } });
    expect(c.res.status).toBe(200);
    expect(db.assinarLote.mock.calls[0][2]).toEqual({ termoIds: [2, 3], senha: "x" });
  });
  test("a lista do lote traz o dia de hoje (a tela mostra a data no cabeçalho)", async () => {
    const r = await chamar({ acao: "assinar", token: tok.geral() });
    expect(r.res.status).toBe(200);
    expect(r.res.body.hoje).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r.res.body.papel).toBe("PRESIDENTE");
  });
});

describe("o termo aberto e o PDF", () => {
  test("o PDF: application/pdf como anexo, sem cache; o que não pode, 404", async () => {
    const c = await chamar({ acao: "pdf", id: "7", token: tok.pin() });
    expect(c.res.status).toBe(200);
    expect(c.res.headers["Content-Type"]).toBe("application/pdf");
    expect(c.res.headers["Content-Disposition"]).toBe('attachment; filename="termo-2027-debora-lima.pdf"');
    expect(c.res.isRaw).toBe(true);
    expect((await chamar({ acao: "pdf", id: "8", token: tok.pin() })).res.status).toBe(404);
    expect((await chamar({ acao: "pdf", id: "0", token: tok.pin() })).res.status).toBe(400);
  });
  test("o erro do banco vira 500 sem o detalhe", async () => {
    db.abrir.mockRejectedValueOnce(new Error("Login failed for user 'sa'"));
    const c = await chamar({ acao: "termo", id: "7", token: tok.local() });
    expect(c.res.status).toBe(500);
    expect(JSON.stringify(c.res.body)).not.toMatch(/Login failed|sa'/);
  });
  test("método e ação desconhecidos: 405", async () => {
    expect((await chamar({ metodo: "DELETE", acao: "meu", id: "7", token: tok.pin() })).res.status).toBe(405);
    expect((await chamar({ acao: "apagar", token: tok.pin() })).res.status).toBe(405);
    expect((await chamar({ metodo: "POST", acao: "lista", token: tok.local() })).res.status).toBe(405);
  });
});

describe("a página pública do QR", () => {
  async function ler(codigo, ip = "203.0.113.7") {
    const context = { bindingData: { codigo }, log: Object.assign(jest.fn(), { error: jest.fn() }) };
    await conferir(context, { method: "GET", headers: { "x-forwarded-for": ip } });
    return context;
  }
  test("o código que existe: 200 sem cache e sem indexar; o que não existe: 404", async () => {
    const c = await ler("D4M8K27QX");
    expect(c.res.status).toBe(200);
    expect(c.res.headers["X-Robots-Tag"]).toBe("noindex");
    expect(c.res.body).toMatchObject({ sucesso: true, situacao: "VALENDO", protocolo: "TP-2027-00112" });
    expect((await ler("ZZZZZZZZZ")).res.status).toBe(404);
  });
  test("mais de 30 leituras por minuto da mesma origem: 429", async () => {
    let ultimo;
    for (let i = 0; i < 31; i++) ultimo = await ler("ZZZZZZZZZ", "198.51.100.9");
    expect(ultimo.res.status).toBe(429);
  });
});
