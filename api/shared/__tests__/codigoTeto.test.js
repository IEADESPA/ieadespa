// O teto dos códigos de acesso por e-mail (28/12/2026): quantos saem por minuto e por hora ao todo (Catálogos → Prazos) e por conexão. A resposta do pedido não muda com
// a pessoa; ela muda só com o volume de pedidos. O banco simulado guarda os códigos e faz a conta que o comando faz; o comando de verdade está no
// tools/e2e-localdb/e2e-500e-codigo-por-email.js.
process.env.AUTH_SECRET = process.env.AUTH_SECRET || "segredo-de-teste-para-o-teto-do-codigo-0123456789";
process.env.PEDIR_CODIGO_MS = "0";
const MINUTO = 60000;
let mockAgora, mockPrazos, mockCodigos, mockSaiu;
const mockSql = [];
jest.mock("../db", () => {
  const request = () => { const i = {}; const r = { input: (n, _t, v) => { i[n] = v; return r; }, query: async (texto) => {
    mockSql.push(texto);
    const daPessoa = () => mockCodigos.filter((c) => c.membro === i.membroId);
    if (/FROM Prazos/.test(texto)) return { recordset: i.sigla in mockPrazos ? [{ Dias: mockPrazos[i.sigla] }] : [] };
    if (/FROM MembroReferencia/.test(texto)) return { recordset: i.id < 1000 ? [{ MembroId: i.id, Nome: "Ana Souza", Email: `p${i.id}@exemplo.invalid` }] : [] };
    if (/INSERT INTO CodigosAcessoMembro/.test(texto)) {
      const ha = (ms) => mockCodigos.filter((c) => mockAgora - c.em < ms);
      if (ha(60000).length >= i.porMinuto || ha(3600000).filter((c) => !c.recusado).length >= i.porHora) return { recordset: [] };
      mockCodigos.push({ id: mockCodigos.length + 1, membro: i.membroId, em: mockAgora, usado: false });
      return { recordset: [{ CodigoId: mockCodigos.length }] };
    }
    if (/SET Usado = 1, ExpiraEm = CriadoEm/.test(texto)) Object.assign(mockCodigos[i.id - 1], { usado: true, recusado: true });
    else if (/UPDATE CodigosAcessoMembro SET Usado = 1/.test(texto)) for (const c of daPessoa()) if (c.id < i.id) c.usado = true;
    if (/MAX\(CriadoEm\)/.test(texto)) {
      const l = daPessoa().filter((c) => !c.recusado && mockAgora - c.em < 3600000);
      return { recordset: [{ Ultimo: l.length ? new Date(Math.max(...l.map((c) => c.em))) : null, Total: l.length }] };
    }
    return { recordset: [] };
  } }; return r; };
  return { getPool: async () => ({ request }), sql: new Proxy({}, { get: () => () => undefined }) };
});
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => mockSaiu) }));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true) }));
let enviar, auditar, pedir;
beforeEach(() => {
  jest.resetModules();   // as contas por conexão e de pedidos ficam na memória da rota
  mockAgora = Date.parse("2027-01-01T12:00:00Z"); mockPrazos = {}; mockCodigos = []; mockSaiu = true; mockSql.length = 0;
  jest.spyOn(Date, "now").mockImplementation(() => mockAgora);
  enviar = require("../notificacaoEmail").enviarEmailNotificacao; enviar.mockClear();
  auditar = require("../auditoria").registrarAuditoria; auditar.mockClear();
  pedir = require("../../SolicitarCodigoAcessoMembro/index.js");
});
afterEach(() => jest.restoreAllMocks());

let porta = 0;
async function chamar(matricula, ip = `177.63.${porta >> 8}.${++porta & 255}`) {
  const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
  await pedir(context, { method: "POST", query: {}, headers: { "x-forwarded-for": `${ip}:${1000 + porta}, 40.70.146.136:2` }, body: { matricula } });
  return context.res;
}
const frase = (r) => r.body.mensagem;
const NORMAL = /código chega em poucos minutos.*Não chegou\?.*senha provisória/;
const MUITA_GENTE = /Muita gente está pedindo o código agora.*alguns minutos.*senha provisória/;

test("no máximo 10 por minuto e 50 por hora ao todo; quem ficou de fora não gasta o pedido dele", async () => {
  for (let m = 1; m <= 12; m++) await chamar(m);
  expect(enviar).toHaveBeenCalledTimes(10);
  mockAgora += MINUTO;
  await chamar(11);
  expect(enviar).toHaveBeenCalledTimes(11);   // logo no minuto seguinte, sem esperar por ter pedido antes
  for (let m = 13; m <= 100; m++) { if (m % 8 === 0) mockAgora += MINUTO; await chamar(m); }
  expect(enviar).toHaveBeenCalledTimes(50);
  mockAgora += 60 * MINUTO;
  await chamar(200);
  expect(enviar).toHaveBeenCalledTimes(51);
});

test("os números vêm de Catálogos → Prazos", async () => {
  mockPrazos = { CODIGO_ACESSO_EMAILS_POR_MINUTO: 3, CODIGO_ACESSO_EMAILS_POR_HORA: 5 };
  for (let m = 1; m <= 6; m++) await chamar(m);
  expect(enviar).toHaveBeenCalledTimes(3);
  mockAgora += MINUTO;
  for (let m = 11; m <= 16; m++) await chamar(m);
  expect(enviar).toHaveBeenCalledTimes(5);
});

test("uma conexão leva até 60% dos códigos da hora, em qualquer janela; as outras seguem", async () => {
  mockPrazos = { CODIGO_ACESSO_EMAILS_POR_MINUTO: 100 };
  for (let m = 1; m <= 40; m++) await chamar(m, "177.70.0.1");
  expect(enviar).toHaveBeenCalledTimes(30);
  for (let m = 41; m <= 43; m++) await chamar(m, "177.70.0.2");
  expect(enviar).toHaveBeenCalledTimes(33);
  mockAgora += 59 * MINUTO;
  await chamar(50, "177.70.0.1");
  expect(enviar).toHaveBeenCalledTimes(33);
  mockAgora += MINUTO;
  await chamar(50, "177.70.0.1");
  expect(enviar).toHaveBeenCalledTimes(34);
  // no IPv6, a conexão é a rede do cliente, não o aparelho
  enviar.mockClear();
  mockAgora += 60 * MINUTO;
  for (let m = 300; m < 335; m++) await chamar(m, `[2804:14d:1:2::${m}]`);
  expect(enviar).toHaveBeenCalledTimes(30);
});

test("o aviso de muita gente sai pelo volume de pedidos, igual para qualquer matrícula", async () => {
  const sequencia = async (matriculas) => { const r = []; for (const m of matriculas) r.push(await chamar(m)); return r; };
  const existem = await sequencia(Array.from({ length: 14 }, (_, k) => 1 + k));
  mockAgora += 120 * MINUTO;
  const naoExistem = await sequencia(Array.from({ length: 14 }, (_, k) => 5000 + k));
  expect(naoExistem).toEqual(existem);
  expect(existem.map((r) => r.status)).toEqual(Array(14).fill(200));
  existem.slice(0, 10).forEach((r) => expect(frase(r)).toMatch(NORMAL));
  existem.slice(10).forEach((r) => expect(frase(r)).toMatch(MUITA_GENTE));
  existem.forEach((r) => expect(frase(r)).not.toMatch(/enviado/));
});

test("o serviço recusou: a pessoa pode pedir de novo na hora, o código antigo dela continua valendo, e o minuto não insiste", async () => {
  await chamar(7);
  mockAgora += 2 * MINUTO;
  mockSaiu = false;
  const r = await chamar(7);
  expect(frase(r)).toMatch(NORMAL);
  expect(mockCodigos.map((c) => c.usado)).toEqual([false, true]);
  expect(auditar.mock.calls.map((c) => c[0].dadosDepois.motivo)).toEqual(["SERVICO"]);
  mockSaiu = true;
  await chamar(7);                                        // sem esperar o minuto entre um código e outro
  expect(mockCodigos.map((c) => c.usado)).toEqual([true, true, false]);
  // recusado não gasta a hora nem a parte da conexão; no minuto, conta como tentativa
  mockSaiu = false; enviar.mockClear(); mockAgora += 10 * MINUTO;
  for (let m = 101; m <= 160; m++) await chamar(m, "177.71.0.1");
  expect(enviar).toHaveBeenCalledTimes(10);
  mockSaiu = true; mockAgora += MINUTO; enviar.mockClear();
  for (let k = 0; k < 3; k++) { for (let m = 200 + k * 10; m < 210 + k * 10; m++) await chamar(m, "177.71.0.1"); mockAgora += MINUTO; }
  expect(enviar).toHaveBeenCalledTimes(30);
});

test("o teto e a parte da conexão ficam na trilha uma vez a cada 10 minutos, sem dado de ninguém", async () => {
  for (let m = 1; m <= 30; m++) await chamar(m);
  expect(auditar.mock.calls.map((c) => c[0].dadosDepois.motivo)).toEqual(["TETO"]);
  mockAgora += 11 * MINUTO;
  for (let m = 31; m <= 45; m++) await chamar(m);
  expect(auditar).toHaveBeenCalledTimes(2);
  expect(auditar.mock.calls[0][0]).toMatchObject({ tabela: "CodigosAcessoMembro", registroId: 0, usuarioId: null });
});

test("a conta e a gravação são um comando só, com a tabela travada", async () => {
  await chamar(1);
  const comando = mockSql.find((s) => /INSERT INTO CodigosAcessoMembro/.test(s));
  expect(comando).toMatch(/TABLOCKX/);
  expect(comando).toMatch(/WHERE t\.NoMinuto < @porMinuto AND t\.NaHora < @porHora/);
});
