// "Esqueci a senha": o envio do código TERMINA antes de a rota responder (o Azure não garante o que segue depois da resposta). O SDK de e-mail é o de verdade,
// contra um serviço de mentira neste computador: assim se prova que o corte fecha a chamada (o serviço vê a conexão cair), e não só que a rota deixa de esperar.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-o-codigo-por-email-0123456789";
const http = require("http");
const PRAZO = 5000;   // o de produção
const mockPessoas = { 21: "rapido", 22: "lento", 23: "erro", 24: "consulta-lenta", 25: "cheio" };
const mockGravados = [];
jest.mock("../db", () => {
  const request = () => { const i = {}; const r = { input: (n, _t, v) => { i[n] = v; return r; }, query: async (texto) => {
    if (/FROM MembroReferencia/.test(texto)) return { recordset: mockPessoas[i.id] ? [{ MembroId: i.id, Nome: "Ana Souza", Email: `${mockPessoas[i.id]}@exemplo.invalid` }] : [] };
    if (/INSERT INTO CodigosAcessoMembro/.test(texto)) return { recordset: [{ CodigoId: mockGravados.push(i.membroId) }] };
    return { recordset: [] };
  } }; return r; };
  return { getPool: async () => ({ request }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true) }));
// o cliente de verdade, só com a licença de falar http (o serviço de mentira não tem certificado)
jest.mock("@azure/communication-email", () => {
  const real = jest.requireActual("@azure/communication-email");
  return { ...real, EmailClient: class extends real.EmailClient { constructor(conexao, opcoes) { super(conexao, { ...opcoes, allowInsecureConnection: true }); } } };
});
const { registrarAuditoria } = require("../auditoria");

const vistos = {};   // por destinatário: { entregue, cortadoAosMs }
const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms));
const servico = http.createServer((req, res) => {
  let corpo = "";
  req.on("data", (d) => { corpo += d; });
  req.on("end", async () => {
    const t = performance.now();
    const consulta = req.method === "GET";
    const quem = consulta ? /operations\/([a-z-]+)/.exec(req.url)[1] : JSON.parse(corpo).recipients.to[0].address.split("@")[0];
    const v = vistos[quem] = vistos[quem] || { entregue: false, pedidos: 0 };
    v.pedidos++;
    res.on("close", () => { if (!res.writableEnded) v.cortadoAosMs = performance.now() - t; });
    const responder = (status, dados, cab = {}) => { if (res.destroyed) return; res.writeHead(status, { "Content-Type": "application/json", ...cab }); res.end(JSON.stringify(dados)); };
    if (consulta) { if (quem === "consulta-lenta") await dorme(6000); return responder(200, { id: quem, status: "Running" }); }
    if (quem === "erro") return responder(500, { error: { code: "InternalServerError", message: `falhou para ${quem}@exemplo.invalid` } });
    if (quem === "cheio") return responder(429, { error: { code: "TooManyRequests", message: "limite" } }, { "Retry-After": "60" });
    await dorme(quem === "lento" ? 6000 : quem === "rapido" ? 800 : 0);
    if (res.destroyed) return;   // a chamada caiu antes de o serviço aceitar: nada é entregue
    v.entregue = true;
    responder(202, { id: quem, status: "Running" }, { "operation-location": `http://127.0.0.1:${servico.address().port}/emails/operations/${quem}` });
  });
});
let pedir;
beforeAll(async () => {
  await new Promise((ok) => servico.listen(0, "127.0.0.1", ok));
  process.env.ACS_CONNECTION_STRING = `endpoint=http://127.0.0.1:${servico.address().port}/;accesskey=${Buffer.from("chave-de-mentira").toString("base64")}`;
  delete process.env.PEDIR_CODIGO_MS;
  pedir = require("../../SolicitarCodigoAcessoMembro/index.js");
});
afterAll(async () => { servico.closeAllConnections(); await new Promise((ok) => servico.close(ok)); });

let seq = 0;
async function chamar(matricula) {
  const linhas = [];
  const guarda = (...m) => linhas.push(m.map(String).join(" "));
  const context = { bindingData: {}, log: { error: guarda, info: guarda, warn: guarda, verbose: guarda } };
  const t = performance.now();
  await pedir(context, { method: "POST", query: {}, headers: { "x-forwarded-for": `177.62.0.${++seq}:1, 40.70.146.136:2` }, body: { matricula } });
  const quem = mockPessoas[matricula];
  return { ms: performance.now() - t, res: context.res, linhas, visto: { ...vistos[quem] } };   // o retrato do serviço NA HORA da resposta
}

test("o envio termina ou é cortado antes da resposta, que sai na mesma hora para todos; a falha fica na trilha, sem dado de ninguém", async () => {
  const console_ = jest.spyOn(console, "error").mockImplementation(() => {});
  const [ninguem, rapido, lento, erro, consulta, cheio] = await Promise.all([99999, 21, 22, 23, 24, 25].map(chamar));
  const noConsole = JSON.stringify(console_.mock.calls);
  console_.mockRestore();
  for (const r of [ninguem, rapido, lento, erro, consulta, cheio]) {
    expect(r.res).toEqual(ninguem.res);
    expect(r.ms).toBeGreaterThanOrEqual(PRAZO);
    expect(r.ms).toBeLessThan(PRAZO + 500);
  }
  expect(mockGravados.sort()).toEqual([21, 22, 23, 24, 25]);
  // 0,8 s: entregue antes da resposta
  expect(rapido.visto.entregue).toBe(true);
  // 6 s: o serviço viu a conexão cair, antes da resposta; passado o tempo dele, nada foi entregue
  expect(lento.visto).toMatchObject({ entregue: false, cortadoAosMs: expect.any(Number) });
  expect(lento.visto.cortadoAosMs).toBeLessThan(PRAZO * 0.85);
  await dorme(1500);
  expect(vistos.lento.entregue).toBe(false);
  // aceito pelo serviço, e só a consulta seguinte demorou: vale como enviado
  expect(consulta.visto.entregue).toBe(true);
  // com erro (500) e com o limite da hora (429): uma tentativa só, sem segurar nada
  expect([erro.visto.pedidos, cheio.visto.pedidos]).toEqual([1, 1]);
  // a trilha: uma linha por falha, sem matrícula, nome nem e-mail
  const falhas = registrarAuditoria.mock.calls.map((c) => c[0]);
  expect(falhas.map((f) => f.dadosDepois.motivo).sort()).toEqual(["SERVICO", "SERVICO", "TEMPO"]);
  for (const f of falhas) expect(f).toMatchObject({ tabela: "CodigosAcessoMembro", registroId: 0, acao: "E-mail do código não saiu", usuarioId: null });
  expect(JSON.stringify([falhas, noConsole, lento.linhas, erro.linhas, rapido.linhas])).not.toMatch(/exemplo\.invalid|Ana Souza|"(21|22|23)"/);
}, 20000);
