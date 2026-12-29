// Testes do código da Minha Conta (28/12/2026): vale só o último pedido, para de valer depois de 5 tentativas e abre a conta uma vez só, com várias "instâncias" da função
// ao mesmo tempo. Sem rede: um Directus de MENTIRA com respostas em tempos sorteados.
// Como rodar (de dentro de site/):  node scripts/testes/conta-codigo-unidade.cjs
// Contra um Directus LOCAL de verdade: DIRECTUS_URL=http://127.0.0.1:8055 DIRECTUS_ADMIN_TOKEN=… (apaga no fim o que gravou).
const LOCAL = process.env.DIRECTUS_URL || "";
if (LOCAL && !/^http:\/\/(127\.0\.0\.1|localhost):/.test(LOCAL)) { console.error("Só contra um Directus local."); process.exit(2); }
process.env.DIRECTUS_URL ||= "http://directus.mentira";
process.env.DIRECTUS_ADMIN_TOKEN ||= "token-de-mentira";
process.env.CONTA_TOKEN_SECRET = "outro-segredo-de-mentira";
process.env.DIRECTUS_PRAZO_MS = "1500";
const fs = require("fs");
const path = require("path");
const API = path.join(__dirname, "../../api");
const { hashCodigo } = require(`${API}/src/lib/contaToken.js`);

let falhas = 0;
let total = 0;
const eq = (a, b, d) => {
  total++;
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) falhas++;
  console.log(ok ? "  ok   " : "  FALHA", d, ok ? "" : `→ ${JSON.stringify(a)} esperado ${JSON.stringify(b)}`);
};
setInterval(() => {}, 1000); // o relógio do tempo limite não segura o processo sozinho; numa chamada de verdade, a conexão segura
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const linhas = [];
let recusarGravacao = false;
let pendurar = false;
const fetchDeVerdade = global.fetch;
async function mentira(url, op = {}) {
  const u = new URL(url);
  const resposta = (status, data) => ({ ok: status < 400, status, json: async () => ({ data }) });
  await dormir(Math.random() * 15);
  let r;
  if (op.method === "POST") r = linhas[linhas.push({ id: linhas.length + 1, ...JSON.parse(op.body) }) - 1];
  else if (op.method === "PATCH") r = Object.assign(linhas.find((l) => l.id === Number(u.pathname.split("/").pop())), JSON.parse(op.body));
  else {
    const f = (campo) => u.searchParams.get(`filter[${campo}][_eq]`);
    r = linhas.filter((l) => l.email === f("email") && (f("usado") === null || String(l.usado) === f("usado"))).reverse().slice(0, Number(u.searchParams.get("limit") || 100)).map((l) => ({ ...l }));
    if (u.searchParams.has("aggregate[count]")) r = [{ count: { id: r.length } }];
  }
  await dormir(Math.random() * 15);
  return resposta(200, r);
}
global.fetch = async (url, op = {}) => {
  if (pendurar) return new Promise((_, recusar) => op.signal?.addEventListener("abort", () => recusar(op.signal.reason)));
  if (recusarGravacao && op.method === "POST") return { ok: false, status: 503, json: async () => ({}) };
  return (LOCAL ? fetchDeVerdade : mentira)(url, op);
};

// Uma "instância" da função: os módulos carregados do zero, com a memória só dela.
let conferidos = 0;
let conexoes = 0;
function instancia() {
  for (const k of Object.keys(require.cache)) if (k.startsWith(path.resolve(API)) && !k.includes("node_modules")) delete require.cache[k];
  const token = require(`${API}/src/lib/contaToken.js`);
  const conferir = token.conferirCodigo;
  token.conferirCodigo = (...a) => { conferidos++; return conferir(...a); };
  const fn = require(`${API}/ConfirmarCodigoConta/index.js`);
  return async (email, codigo) => {
    const context = { log: Object.assign(() => {}, { warn() {}, error() {} }) };
    await fn(context, { headers: { "x-forwarded-for": `177.20.${Math.floor(++conexoes / 250)}.${(conexoes % 250) + 1}:1, 40.0.0.1:2` }, body: { email, codigo } });
    return context.res;
  };
}
const varias = (n) => Array.from({ length: n }, instancia);
const marca = `teste-${process.pid}-${Date.now()}`;
let pessoas = 0;
const pessoa = () => `${marca}-${++pessoas}@exemplo.org`;
const H = { Authorization: `Bearer ${process.env.DIRECTUS_ADMIN_TOKEN}`, "Content-Type": "application/json" };
const TABELA = `${process.env.DIRECTUS_URL}/items/contas_codigos`;
const criadas = [];
/** O que `SolicitarCodigoConta` grava. */
async function pedir(email, codigo) {
  const r = await fetch(TABELA, { method: "POST", headers: H, body: JSON.stringify({ email, codigo_hash: hashCodigo(codigo), expira_em: new Date(Date.now() + 600000).toISOString(), usado: false }) });
  if (!r.ok) throw new Error(`o Directus não gravou o código do teste: ${r.status}`);
  criadas.push((await r.json()).data.id);
}
async function tentativas(id) {
  const r = await fetch(`${TABELA}?filter[email][_eq]=${encodeURIComponent(`codigo:${id}:tentativa`)}&aggregate[count]=id`, { headers: H });
  return Number((await r.json()).data[0].count.id);
}
const status = (lista) => lista.map((r) => r.status);

(async () => {
  console.log(LOCAL ? "== Directus local ==" : "== Directus de mentira ==");
  let email = pessoa();
  let [a, b, c, d, e, f] = varias(6);

  console.log("== vale só o último código pedido ==");
  await pedir(email, "111111");
  await pedir(email, "222222");
  eq((await a(email, "111111")).status, 401, "o código anterior não vale mais");
  eq((await b(email, "222222")).status, 200, "o último vale");
  eq(status([await c(email, "222222"), await c(email, "111111")]), [401, 401], "depois de usado, nem ele nem o anterior");

  console.log("== 5 tentativas por código, em qualquer instância ==");
  email = pessoa();
  await pedir(email, "111111");
  for (const x of [a, b, c, d]) await x(email, "000000");
  eq((await e(email, "111111")).status, 200, "4 erros e o certo: entra");
  email = pessoa();
  await pedir(email, "111111");
  for (const x of [a, b, c, d, e]) await x(email, "000000");
  eq((await f(email, "111111")).status, 401, "5 erros, um em cada instância: o código morreu");
  await pedir(email, "333333");
  eq((await f(email, "333333")).status, 200, "um código novo vale");
  for (let rodada = 0; rodada < 5; rodada++) {
    email = pessoa();
    await pedir(email, "111111");
    conferidos = 0;
    const respostas = await Promise.all(varias(12).flatMap((x) => Array.from({ length: 4 }, () => x(email, "000000"))));
    if (LOCAL) { console.log(`        respostas: ${[...new Set(status(respostas))]}`); await dormir(1500); } // o Directus recusa (503) enquanto se recupera da rajada
    eq(conferidos <= 5, true, `48 erros ao mesmo tempo em 12 instâncias: ${conferidos} conferidos (até 5)`);
    // sobrecarregado, o Directus local recusa parte da rajada: o que manda é quantas tentativas ficaram GRAVADAS
    const gravadas = await tentativas(criadas.at(-1));
    eq((await instancia()(email, "111111")).status, gravadas < 5 ? 200 : 401, `${gravadas} tentativas gravadas: o código ${gravadas < 5 ? "ainda vale" : "morreu"}`);
  }

  console.log("== uso único ==");
  for (const juntos of [2, 2, 2, 2, 5, 5]) {
    email = pessoa();
    await pedir(email, "111111");
    const r = status(await Promise.all(varias(juntos).map((x) => x(email, "111111"))));
    eq(r.filter((s) => s === 200).length <= 1 && r.every((s) => s === 200 || s === 401), true, `${juntos} pedidos certos ao mesmo tempo: ${JSON.stringify(r)} (no máximo um entra)`);
  }

  console.log("== o Directus falhando ==");
  email = pessoa();
  await pedir(email, "111111");
  conferidos = 0;
  recusarGravacao = true;
  eq([(await a(email, "111111")).status, conferidos], [502, 0], "sem conseguir gravar a tentativa, não confere");
  recusarGravacao = false;
  a = instancia();
  pendurar = true;
  const t = Date.now();
  await Promise.all(Array.from({ length: 5 }, () => a(email, "111111").catch(() => {})));
  eq(Date.now() - t < 4000, true, "sem resposta, desiste no prazo");
  pendurar = false;
  eq((await a(email, "111111")).status, 200, "e a vaga volta: quem acerta entra");

  console.log("== toda rota que ocupa a vaga tem prazo no Directus ==");
  for (const rota of ["ConfirmarCodigoConta/index", "VerificarInscricao/index", "CancelarInscricao/index", "InformarPagamento/index", "ConsultarPedidosCamiseta/index", "src/lib/comoPagar"])
    eq(/(?<![\w.])fetch\(/.test(fs.readFileSync(`${API}/${rota}.js`, "utf8")), false, `${rota}: nenhuma chamada sem prazo`);

  if (LOCAL) {
    const ids = [];
    for (const id of criadas) for (const m of ["tentativa", "uso"]) {
      const r = await fetchDeVerdade(`${TABELA}?filter[email][_eq]=${encodeURIComponent(`codigo:${id}:${m}`)}&fields=id&limit=-1`, { headers: H });
      ids.push(...(await r.json()).data.map((l) => l.id));
    }
    const r = await fetchDeVerdade(TABELA, { method: "DELETE", headers: H, body: JSON.stringify([...criadas, ...ids]) });
    console.log(`apagadas ${criadas.length + ids.length} linhas do teste (${r.status})`);
  }
  console.log(falhas ? `${falhas} FALHA(S) em ${total}` : `código da Minha Conta: ${total}/${total} verificações ok`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
