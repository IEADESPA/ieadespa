// Testes de UNIDADE dos limites do site (28/12/2026): os limites contam pela conexão, com folga para um culto inteiro no mesmo Wi-Fi, e, onde se confere um código ou um
// telefone, contam também os erros por código, telefone ou conta. As funções de verdade contra um Directus de MENTIRA, sem rede.
// Como rodar (de dentro de site/):  node scripts/testes/limites-conexao-unidade.cjs
process.env.DIRECTUS_URL = "http://directus.mentira";
process.env.DIRECTUS_ADMIN_TOKEN = "token-de-mentira";
process.env.TELEFONE_CHAVE_SEGREDO = "segredo-de-mentira";
process.env.CONTA_TOKEN_SECRET = "outro-segredo-de-mentira";
process.env.ACS_CONNECTION_STRING = "envio-de-mentira";
process.env.CONTA_CODIGO_MS = "20";
process.env.CONTA_CODIGOS_POR_HORA = "1000"; // aqui se mede o limite por conexão; o teto da hora tem o teste dele (minha-conta-codigo-unidade.cjs)
const fs = require("fs");
const path = require("path");
const Module = require("module");
let enviados = 0;
const carregar = Module._load;
Module._load = function (nome, ...resto) {
  if (nome === "@azure/communication-email") return { EmailClient: class { async beginSend() { enviados++; return { pollUntilDone: async () => ({}) }; } } };
  return carregar.call(this, nome, ...resto);
};
// O resumo do telefone é lento de propósito; aqui ele é barato, para caber um culto inteiro ao mesmo tempo.
const crypto = require("crypto");
const { scrypt, scryptSync } = crypto;
crypto.scryptSync = (senha, sal, tamanho) => scryptSync(senha, sal, tamanho, { N: 2 });
crypto.scrypt = (senha, sal, tamanho, fim) => scrypt(senha, sal, tamanho, { N: 2 }, fim);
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
// 200 pessoas de mentira, cada uma com a sua inscrição, o seu pedido e a sua conta; mais a Maria (código ABC234, pedido 10), alvo dos erros
const pessoas = Array.from({ length: 200 }, (_, i) => ({ codigo: `P${1000 + i}`, tel: `(94) 99000-${1000 + i}`, telAntigo: `(94) 99100-${1000 + i}`, email: `p${i}@exemplo.org`, nome: `Pessoa ${1000 + i}` }));
const inscricoes = [{ id: 1, codigo: "ABC234", tel: TEL }, ...pessoas.map((p, i) => ({ id: 100 + i, codigo: p.codigo, tel: p.tel }))]
  .map(({ tel, ...i }) => ({ ...i, evento: 9, nome: "Maria Teste", telefone: gerarHash(tel), telefone_chave: chaveTelefone(tel), presente: true, pago: false, valor: 50 }));
const grupo = { id: 1, nome: "Campanha", valor_venda: 50 };
const pedidos = [{ id: 10, nome: "Maria Teste", telefone_chave: chaveTelefone(TEL), grupo }, ...pessoas.map((p, i) => ({ id: 100 + i, nome: p.nome, telefone_chave: chaveTelefone(p.tel), grupo })),
  ...pessoas.map((p, i) => ({ id: 400 + i, nome: `Antigo ${p.nome}`, telefone: gerarHash(p.telAntigo), telefone_chave: null, grupo }))];
let lentidao = 0; // ms por resposta do Directus
let foraDoAr = false;
let eventoFora = false;
let semRede = false;
let caiDepoisDeApagar = false;
let exclusaoSemResposta = null; // o prazo estoura na exclusão da inscrição, que "foi feita" ou "não foi feita"
const resposta = (status, data) => ({ ok: status < 400, status, json: async () => ({ data }) });
global.fetch = async (url, op = {}) => {
  const u = new URL(url);
  const f = (campo) => u.searchParams.get(`filter[${campo}][_eq]`);
  if (lentidao) await new Promise((r) => setTimeout(r, lentidao));
  if (semRede) throw new Error("sem rede");
  if (foraDoAr) return resposta(500, null);
  if (eventoFora && u.pathname.startsWith("/items/eventos")) return resposta(500, null);
  if (caiDepoisDeApagar && op.method === "DELETE" && u.pathname.startsWith("/items/inscricoes_eventos/")) semRede = true;
  if (exclusaoSemResposta && op.method === "DELETE" && u.pathname.startsWith("/items/inscricoes_eventos/")) throw new DOMException("prazo", "TimeoutError");
  if (exclusaoSemResposta && f("id")) return resposta(200, exclusaoSemResposta === "foi feita" ? [] : [{ id: Number(f("id")) }]);
  if (op.method === "PATCH" || op.method === "DELETE") return resposta(200, {});
  if (u.pathname === "/items/contas_codigos" && (op.method === "POST" || u.searchParams.has("aggregate[count]"))) return resposta(200, [{ count: { id: "1" } }]); // o limite do próprio código: conta-codigo-unidade
  if (u.pathname === "/items/contas_codigos") return resposta(200, /^(maria|p\d+)@/.test(f("email")) ? [{ id: 1, codigo_hash: hashCodigo("123456"), expira_em: new Date(relogio + 600000).toISOString() }] : []);
  if (u.pathname === "/items/inscricoes_eventos") return resposta(200, inscricoes.filter((i) => !f("codigo") || i.codigo === f("codigo")));
  if (u.pathname === "/items/camiseta_pedidos") {
    if (f("telefone_chave")) return resposta(200, pedidos.filter((p) => p.telefone_chave === f("telefone_chave")));
    const nome = u.searchParams.get("filter[nome][_icontains]");
    return resposta(200, pedidos.filter((p) => !p.telefone_chave && (!nome || p.nome.includes(nome))));
  }
  if (/^\/items\/camiseta_pedidos\/\d+$/.test(u.pathname)) return resposta(200, pedidos.find((p) => p.id === Number(u.pathname.split("/").pop())));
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
const todos = async (n, fn) => (await Promise.all(Array.from({ length: n }, (_, i) => fn(i)))).map((r) => r.status); // ao mesmo tempo
const repetir = async (n, fn) => { const r = []; for (let i = 0; i < n; i++) r.push((await fn(i)).status); return r; };
const barradas = (lista) => lista.filter((s) => s === 429).length;

(async () => {
  console.log("== um culto no mesmo Wi-Fi: 200 pessoas certas AO MESMO TEMPO, uma conexão, com o Directus lento ==");
  const aviso = { data: new Date(relogio - 26 * 3600 * 1000).toISOString().slice(0, 10), meio: "PIX", valor: "50,00", nome: "Maria Teste" };
  const token = assinar("maria@exemplo.org");
  lentidao = 100;
  const contagem = (lista) => lista.reduce((c, s) => ({ ...c, [s]: (c[s] || 0) + 1 }), {});
  for (const [rota, vezes, status, corpo] of [
    ["VerificarInscricao", 2, 200, (p) => ({ evento: 9, modo: "codigo", codigo: p.codigo, telefone: p.tel })], ["VerificarInscricao", 3, 200, (p) => ({ evento: 9, modo: "nome", nome: p.nome })],
    ["InformarPagamento", 1, 503, (p) => ({ tipo: "inscricao", evento: 9, codigo: p.codigo, telefone: p.tel, pagamento: aviso })], // 503: o Directus de mentira não guarda o aviso
    ["CancelarInscricao", 1, 200, (p) => ({ evento: 9, codigo: p.codigo, telefone: p.tel })],
    ["ConsultarPedidosCamiseta", 2, 200, (p) => ({ telefone: p.tel })],
    ["SolicitarCodigoConta", 1, 200, (p) => ({ email: p.email })], ["ConfirmarCodigoConta", 1, 200, (p) => ({ email: p.email, codigo: "123456" })],
    ["ConsultarMinhaConta", 2, 200, () => ({ token })], ["ConsultarEnquete", 3, 400, () => ({})], ["VotarEnquete", 3, 401, () => ({})],
    ["CriarInscricao", 1, 400, () => ({})], ["CriarPedidoCamiseta", 1, 400, () => ({})], ["OrarMural", 3, 400, () => ({})], ["RegistrarVisita", 4, 400, () => ({})],
  ]) {
    const ip = conexao();
    eq(contagem(await todos(200 * vezes, (i) => chamar(rota, corpo(pessoas[i % 200]), ip))), { [status]: 200 * vezes }, `${rota}: 200 pessoas × ${vezes}, ninguém barrado`);
  }
  let ip = conexao();
  const primeira = await Promise.all(pessoas.map((p) => chamar("ConsultarPedidosCamiseta", { telefone: p.telAntigo }, ip)));
  const segunda = await Promise.all(pessoas.map((p) => chamar("ConsultarPedidosCamiseta", { telefone: p.telAntigo, nome: `Antigo ${p.nome}` }, ip)));
  eq([primeira.filter((r) => r.body.precisaNome).length, segunda.filter((r) => r.body.pedidos?.length === 1).length], [200, 200], "camiseta, pedido antigo: 200 pessoas consultam, dão o nome e veem o pedido");
  eq(barradas(await todos(120, () => chamar("EnviarPedidoMural", {}, "177.99.0.2"))), 0, "EnviarPedidoMural: 120 pedidos de oração");

  lentidao = 5;

  console.log("== o erro de uns não barra quem acerta na mesma conexão ==");
  passar(16);
  ip = conexao();
  await todos(200, (i) => chamar("VerificarInscricao", { evento: 9, modo: "codigo", codigo: pessoas[i].codigo, telefone: OUTRO }, ip));
  await todos(70, (i) => chamar("VerificarInscricao", { evento: 9, modo: "verificar_certificado", codigo: `ZZ${1000 + i}` }, ip));
  eq(barradas(await todos(200, (i) => chamar("VerificarInscricao", { evento: 9, modo: "codigo", codigo: pessoas[i].codigo, telefone: pessoas[i].tel }, ip))), 0, "todos erram uma vez, 70 certificados não existem, e os 200 certos entram");
  await todos(200, (i) => chamar("ConfirmarCodigoConta", { email: pessoas[i].email, codigo: "000000" }, ip));
  eq(barradas(await todos(200, (i) => chamar("ConfirmarCodigoConta", { email: pessoas[i].email, codigo: "123456" }, ip))), 0, "Minha Conta: todos erram uma vez e depois entram");

  console.log("== os erros por código, telefone ou conta, de conexões diferentes ==");
  const erros = [
    ["ConfirmarCodigoConta", 5, 401, { email: "maria@exemplo.org", codigo: "000000" }, { email: " MARIA@exemplo.org ", codigo: "123456" }],
    ["VerificarInscricao", 10, 200, { evento: 9, modo: "id", id: 1, telefone: OUTRO }, { evento: "9", modo: "id", id: "1", telefone: TEL }],
    ["VerificarInscricao", 10, 200, { evento: 9, modo: "codigo", codigo: "ABC234", telefone: OUTRO }, { evento: "9", modo: "codigo", codigo: " abc234 ", telefone: TEL }],
    ["InformarPagamento", 10, 404, { tipo: "pedido", pedidoId: 10, telefone: OUTRO, pagamento: aviso }, { tipo: "pedido", pedidoId: "10", telefone: TEL, pagamento: aviso }],
    ["ConsultarPedidosCamiseta", 10, 200, { telefone: OUTRO, nome: "Antigo" }, { telefone: "94988880000", nome: "Outro Nome" }],
  ];
  for (const [rota, limite, status, errado, certo] of erros) {
    passar(16);
    const nome = `${rota}${errado.modo ? ` (${errado.modo})` : ""}`;
    eq(await repetir(limite + 2, () => chamar(rota, errado)), [...Array(limite).fill(status), 429, 429], `${nome}: ${limite} erros, depois espera`);
    eq((await chamar(rota, certo)).status, 429, `${nome}: o mesmo código, telefone ou conta escrito de outro jeito também espera`);
    passar(15);
    eq((await chamar(rota, certo)).status === 429, false, `${nome}: passados 15 minutos, volta a poder`);
    passar(16);
    eq(barradas(await todos(100, () => chamar(rota, errado))), 100 - limite, `${nome}: 100 erros ao mesmo tempo, só ${limite} são conferidos`);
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
  semRede = true;
  for (let i = 0; i < 12; i++) await chamar("VerificarInscricao", { evento: 9, modo: "codigo", codigo: "ABC234", telefone: TEL });
  const semDirectus = [];
  for (const [rota, corpo] of [["VerificarInscricao", { evento: 9, modo: "codigo", codigo: "ABC234", telefone: TEL }], ["VerificarInscricao", { evento: 9, modo: "nome", nome: "Maria" }], ["CancelarInscricao", { evento: 9, codigo: "ABC234", telefone: TEL }]])
    semDirectus.push(await chamar(rota, corpo));
  semRede = false;
  eq(semDirectus.map((r) => [r.status, /tente de novo/i.test(r.body.erro)]), [[502, true], [502, true], [502, true]], "sem resposta do Directus, a pessoa lê que deve tentar de novo");
  caiDepoisDeApagar = true;
  eq((await chamar("CancelarInscricao", { evento: 9, codigo: "ABC234", telefone: TEL })).body, { cancelado: true, promovido: false }, "cancelou, e a rede caiu antes de chamar a lista de espera: a pessoa lê que cancelou");
  caiDepoisDeApagar = semRede = false;
  const semResposta = {};
  for (exclusaoSemResposta of ["foi feita", "não foi feita"]) semResposta[exclusaoSemResposta] = await chamar("CancelarInscricao", { evento: 9, codigo: "ABC234", telefone: TEL });
  exclusaoSemResposta = null;
  eq(semResposta["foi feita"].body, { cancelado: true, promovido: true }, "a exclusão foi feita e a resposta não chegou: a pessoa lê que cancelou, e a lista de espera anda");
  eq([semResposta["não foi feita"].status, /tente de novo/i.test(semResposta["não foi feita"].body.erro)], [502, true], "a exclusão não foi feita: tente de novo");
  eq((await chamar("VerificarInscricao", { evento: 9, modo: "codigo", codigo: "ABC234", telefone: TEL })).body.encontrado, true, "12 falhas de rede também não");
  eq((await chamar("ConfirmarCodigoConta", { email: "maria@exemplo.org", codigo: "123456" })).status, 200, "e quem acerta entra");

  console.log("== o pedido de código ==");
  passar(16);
  enviados = 0;
  eq([await repetir(7, () => chamar("SolicitarCodigoConta", { email: "joao@exemplo.org" })), enviados], [[200, 200, 200, 200, 200, 429, 429], 5], "5 códigos por e-mail em 15 minutos");
  eq((await chamar("SolicitarCodigoConta", { email: "ana@exemplo.org" })).status, 200, "outro e-mail não espera");
  const { chaveDoAlvo, contarErros, permitir, QUINZE_MINUTOS } = require(`${API}/src/lib/rateLimit.js`);
  eq(/^conta:[0-9a-f]{64}$/.test(chaveDoAlvo("conta", "joao@exemplo.org")), true, "a chave do limite não guarda o e-mail, o código nem o telefone");

  console.log("== servidor ocupado (503): a página repete sozinha, e isso não gasta o limite ==");
  eventoFora = true;
  eq(await repetir(300, () => chamar("CriarInscricao", { eventoId: 9, nome: "Maria Teste", telefone: TEL }, "177.99.0.5")).then((l) => [...new Set(l)]), [503], "300 recusas por servidor ocupado");
  eventoFora = false;
  eq((await chamar("CriarInscricao", {}, "177.99.0.5")).status, 400, "a mesma conexão continua podendo");

  console.log("== a memória tem teto ==");
  permitir("antiga", 1);
  for (let i = 0; i < 19000; i++) permitir(`outra:${i}`, 2);
  eq(permitir("antiga", 1), false, "19 mil chaves depois, a antiga continua contada");
  for (let i = 0; i < 20000; i++) permitir(`mais:${i}`, 2);
  eq(permitir("antiga", 1), false, "acima do teto, quem chegou ao limite continua contado");
  permitir("no meio", 2);
  for (let i = 0; i < 20000; i++) permitir(`folga:${i}`, 2);
  eq([permitir("no meio", 2), permitir("no meio", 2), permitir("no meio", 2)], [true, true, false], "e sai a mais antiga das que não chegaram");
  const errado = (chave) => { const c = {}; return contarErros(c, chave, async () => { c.res = { status: 401 }; }, (r) => r.status === 401, 5).then(() => c.res.status); };
  for (let i = 0; i < 5; i++) await errado("alvo");
  for (let i = 0; i < 20001; i++) permitir(`nova:${i}`);
  eq(await errado("alvo"), 429, "o alvo com 5 erros também continua");
  relogio += QUINZE_MINUTOS + 1000;
  eq([permitir("antiga", 1), await errado("alvo")], [true, 401], "e volta quando o tempo passa");

  console.log("== as páginas quando o limite chega ==");
  const pagina = (p) => fs.readFileSync(path.join(__dirname, "../../src/pages", p), "utf8");
  for (const p of ["certificado/[slug]", "cracha/[slug]", "qrcode/[slug]", "pesquisa/[slug]", "cancelar-inscricao/[slug]", "verificar-certificado/[slug]", "minha-conta", "enquetes"]) {
    eq(/status === 429\)[^;]*\(await res\.json\(\)\)\.erro/.test(pagina(`${p}.astro`)), true, `${p}: mostra o aviso de espera que o servidor mandou`);
  }
  eq(/if \(res\.status === 401\) \{\s*contaSair\(\);/.test(pagina("minha-conta.astro")), true, "minha conta: só sai quando a sessão venceu");

  console.log(falhas ? `${falhas} FALHA(S) em ${total}` : `limites por conexão: ${total}/${total} verificações ok`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
