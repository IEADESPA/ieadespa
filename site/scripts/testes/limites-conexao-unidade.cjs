// Testes de UNIDADE dos limites do site (28/12/2026): os limites contam pela conexão, com folga para um culto inteiro no mesmo Wi-Fi, e, onde se confere um código ou um
// telefone, contam também os erros por código, telefone ou conta. As funções de verdade contra um Directus de MENTIRA, sem rede.
// Como rodar (de dentro de site/):  node scripts/testes/limites-conexao-unidade.cjs
process.env.DIRECTUS_URL = "http://directus.mentira";
process.env.DIRECTUS_ADMIN_TOKEN = "token-de-mentira";
process.env.TELEFONE_CHAVE_SEGREDO = "segredo-de-mentira";
process.env.CONTA_TOKEN_SECRET = "outro-segredo-de-mentira";
process.env.ACS_CONNECTION_STRING = "envio-de-mentira";
process.env.CONTA_CODIGO_MS = "20";
const fs = require("fs");
const path = require("path");
const Module = require("module");
let enviados = 0;
const carregar = Module._load;
Module._load = function (nome, ...resto) {
  if (nome === "@azure/communication-email") return { EmailClient: class { async beginSend() { enviados++; return { pollUntilDone: async () => ({}) }; } } };
  return carregar.call(this, nome, ...resto);
};
const API = path.join(__dirname, "../../api");
const { gerarHash, chaveTelefone } = require(`${API}/src/lib/telefone.js`);
const { hashCodigo, assinar } = require(`${API}/src/lib/contaToken.js`);

let falhas = 0;
let total = 0;
const eq = (a, b, d) => {
  total++;
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) falhas++;
  console.log(ok ? "  ok   " : "  FALHA", d, ok ? "" : `→ ${JSON.stringify(a)} esperado ${JSON.stringify(b)}`);
};

let relogio = Date.now();
Date.now = () => relogio;
const passar = (minutos) => { relogio += minutos * 60 * 1000 + 1; };

const TEL = "(94) 99123-4567";
const OUTRO = "(94) 98888-0000";
const inscricoes = [{ id: 1, evento: 9, nome: "Maria Teste", codigo: "ABC234", telefone: gerarHash(TEL), presente: true, pago: false }];
const pedidos = [{ id: 10, nome: "Maria Teste", telefone_chave: chaveTelefone(TEL), grupo: { id: 1, nome: "Campanha", valor_venda: 50 } }];
let foraDoAr = false;
let eventoFora = false;
const resposta = (status, data) => ({ ok: status < 400, status, json: async () => ({ data }) });
global.fetch = async (url, op = {}) => {
  const u = new URL(url);
  if (foraDoAr) return resposta(500, null);
  if (eventoFora && u.pathname.startsWith("/items/eventos")) return resposta(500, null);
  if (op.method === "PATCH" || op.method === "DELETE") return resposta(200, {});
  const f = (campo) => u.searchParams.get(`filter[${campo}][_eq]`);
  if (u.pathname === "/items/contas_codigos") return resposta(200, f("email") === "maria@exemplo.org" ? [{ id: 1, codigo_hash: hashCodigo("123456"), expira_em: new Date(relogio + 600000).toISOString() }] : []);
  if (u.pathname === "/items/inscricoes_eventos") return resposta(200, inscricoes.filter((i) => !f("codigo") || i.codigo === f("codigo")));
  if (u.pathname === "/items/camiseta_pedidos") return resposta(200, f("telefone_chave") ? pedidos.filter((p) => p.telefone_chave === f("telefone_chave")) : []);
  if (/^\/items\/camiseta_pedidos\/\d+$/.test(u.pathname)) return resposta(200, pedidos[0]);
  return resposta(200, []);
};

let porta = 50000;
let conexoes = 0;
const conexao = () => `177.10.${Math.floor(++conexoes / 250)}.${(conexoes % 250) + 1}`; // uma conexão nova
async function chamar(rota, body, ip = conexao()) {
  const context = { log: Object.assign(() => {}, { warn() {}, error() {} }) };
  await require(`${API}/${rota}/index.js`)(context, { method: "POST", headers: { "x-forwarded-for": `${ip}:${++porta}, 40.70.146.136:2` }, body, params: {} });
  return context.res;
}
const repetir = async (n, fn) => { const r = []; for (let i = 0; i < n; i++) r.push((await fn(i)).status); return r; };
const barradas = (lista) => lista.filter((s) => s === 429).length;

(async () => {
  console.log("== um culto no mesmo Wi-Fi: 200 pessoas, uma conexão, cada uma com o uso normal ==");
  const aviso = { data: new Date(relogio - 26 * 3600 * 1000).toISOString().slice(0, 10), meio: "PIX", valor: "50,00", nome: "Maria Teste" };
  const token = assinar("maria@exemplo.org");
  for (const [rota, vezes, corpo] of [
    ["CriarInscricao", 1, {}], ["CriarPedidoCamiseta", 1, {}],
    ["VerificarInscricao", 2, { evento: 9, modo: "codigo", codigo: "ABC234", telefone: TEL }], ["VerificarInscricao", 3, { evento: 9, modo: "nome", nome: "maria" }],
    ["InformarPagamento", 1, { tipo: "inscricao", evento: 9, codigo: "ABC234", telefone: TEL, pagamento: aviso }],
    ["ConsultarPedidosCamiseta", 2, { telefone: TEL }], ["ConsultarMinhaConta", 2, { token }], ["ConsultarEnquete", 3, {}], ["VotarEnquete", 3, {}],
    ["OrarMural", 3, {}], ["RegistrarVisita", 4, {}], ["ConfirmarCodigoConta", 1, { email: "maria@exemplo.org", codigo: "123456" }],
  ]) {
    const ip = conexao();
    eq(barradas(await repetir(200 * vezes, () => chamar(rota, corpo, ip))), 0, `${rota}${corpo.modo ? ` (${corpo.modo})` : ""}: 200 pessoas × ${vezes}, ninguém barrado`);
  }
  eq(barradas(await repetir(100, (i) => chamar("SolicitarCodigoConta", {}, "177.99.0.1"))), 0, "SolicitarCodigoConta: 100 pessoas entrando na Minha Conta");
  eq(barradas(await repetir(100, () => chamar("EnviarPedidoMural", {}, "177.99.0.2"))), 0, "EnviarPedidoMural: 100 pedidos de oração");
  eq(barradas(await repetir(50, (i) => chamar("VerificarInscricao", { evento: 9, modo: "codigo", codigo: `ZZ${1000 + i}`, telefone: TEL }, "177.99.0.3"))), 0, "50 pessoas do culto digitam errado uma vez: ninguém barrado");
  eq(barradas(await repetir(40, (i) => chamar("ConsultarPedidosCamiseta", { telefone: `(94) 97777-${1000 + i}` }, "177.99.0.4"))), 0, "40 telefones sem pedido: ninguém barrado");

  console.log("== os erros por código, telefone ou conta, de conexões diferentes ==");
  const erros = [
    ["ConfirmarCodigoConta", 5, 401, { email: "maria@exemplo.org", codigo: "000000" }, { email: " MARIA@exemplo.org ", codigo: "123456" }],
    ["VerificarInscricao", 10, 200, { evento: 9, modo: "id", id: 1, telefone: OUTRO }, { evento: "9", modo: "id", id: "1", telefone: TEL }],
    ["VerificarInscricao", 10, 200, { evento: 9, modo: "codigo", codigo: "ABC234", telefone: OUTRO }, { evento: "9", modo: "codigo", codigo: " abc234 ", telefone: TEL }],
    ["InformarPagamento", 10, 404, { tipo: "pedido", pedidoId: 10, telefone: OUTRO, pagamento: aviso }, { tipo: "pedido", pedidoId: "10", telefone: TEL, pagamento: aviso }],
    ["ConsultarPedidosCamiseta", 10, 200, { telefone: OUTRO }, { telefone: "94988880000" }],
  ];
  for (const [rota, limite, status, errado, certo] of erros) {
    passar(16);
    const nome = `${rota}${errado.modo ? ` (${errado.modo})` : ""}`;
    eq(await repetir(limite + 2, () => chamar(rota, errado)), [...Array(limite).fill(status), 429, 429], `${nome}: ${limite} erros, depois espera`);
    eq((await chamar(rota, certo)).status, 429, `${nome}: o mesmo código, telefone ou conta escrito de outro jeito também espera`);
    passar(15);
    eq((await chamar(rota, certo)).status === 429, false, `${nome}: passados 15 minutos, volta a poder`);
  }
  passar(16);
  await repetir(6, () => chamar("VerificarInscricao", { evento: 9, modo: "codigo", codigo: "ABC234", telefone: OUTRO }));
  await repetir(4, () => chamar("CancelarInscricao", { evento: 9, codigo: "abc234", telefone: OUTRO }));
  eq((await chamar("InformarPagamento", { tipo: "inscricao", evento: 9, codigo: "abc234", telefone: OUTRO, pagamento: aviso })).status, 429, "o código da inscrição tem uma conta só, nas três páginas que o conferem");
  passar(16);
  eq(await repetir(12, () => chamar("VerificarInscricao", { evento: 9, modo: "codigo", codigo: "QQQ999", telefone: TEL })), [...Array(10).fill(200), 429, 429], "código que não existe: a mesma resposta do que existe");

  console.log("== acerto e falha do servidor não contam ==");
  passar(16);
  eq(barradas(await repetir(30, () => chamar("VerificarInscricao", { evento: 9, modo: "codigo", codigo: "ABC234", telefone: TEL }))), 0, "30 acertos no mesmo código");
  foraDoAr = true;
  eq(barradas(await repetir(12, () => chamar("ConfirmarCodigoConta", { email: "maria@exemplo.org", codigo: "123456" }))), 0, "12 falhas do servidor");
  foraDoAr = false;
  eq((await chamar("ConfirmarCodigoConta", { email: "maria@exemplo.org", codigo: "123456" })).status, 200, "e quem acerta entra");
  const juntos = await Promise.all(Array.from({ length: 30 }, () => chamar("ConfirmarCodigoConta", { email: "maria@exemplo.org", codigo: "000000" })));
  eq([juntos.filter((r) => r.status === 401).length, barradas(juntos.map((r) => r.status))], [5, 25], "30 erros ao mesmo tempo: só 5 são conferidos");

  console.log("== o pedido de código ==");
  passar(16);
  eq([await repetir(7, () => chamar("SolicitarCodigoConta", { email: "joao@exemplo.org" })), enviados], [[200, 200, 200, 200, 200, 429, 429], 5], "5 códigos por e-mail em 15 minutos");
  eq((await chamar("SolicitarCodigoConta", { email: "ana@exemplo.org" })).status, 200, "outro e-mail não espera");
  const { chaveDoAlvo } = require(`${API}/src/lib/rateLimit.js`);
  eq(/^conta:[0-9a-f]{64}$/.test(chaveDoAlvo("conta", "joao@exemplo.org")), true, "a chave do limite não guarda o e-mail, o código nem o telefone");

  console.log("== servidor ocupado (503): a página repete sozinha, e isso não gasta o limite ==");
  eventoFora = true;
  eq(await repetir(300, () => chamar("CriarInscricao", { eventoId: 9, nome: "Maria Teste", telefone: TEL }, "177.99.0.5")).then((l) => [...new Set(l)]), [503], "300 recusas por servidor ocupado");
  eventoFora = false;
  eq((await chamar("CriarInscricao", {}, "177.99.0.5")).status, 400, "a mesma conexão continua podendo");

  console.log("== as páginas quando o limite chega ==");
  const pagina = (p) => fs.readFileSync(path.join(__dirname, "../../src/pages", p), "utf8");
  for (const p of ["certificado", "cracha", "qrcode", "pesquisa", "cancelar-inscricao", "verificar-certificado", "informar-pagamento"]) eq(/status === 429/.test(pagina(`${p}/[slug].astro`)), true, `${p}: diz para esperar, em vez de "não confere"`);
  eq(/if \(res\.status === 401\) \{\s*contaSair\(\);/.test(pagina("minha-conta.astro")), true, "minha conta: só sai quando a sessão venceu");

  console.log(falhas ? `${falhas} FALHA(S) em ${total}` : `limites por conexão: ${total}/${total} verificações ok`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
