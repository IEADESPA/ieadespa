// O caminho inteiro da "Minha Conta" (28/12/2026): pedir o código, receber o e-mail e entrar, com várias "instâncias" da API ao mesmo tempo. As duas funções de verdade
// (SolicitarCodigoConta e ConfirmarCodigoConta); o serviço de e-mail e o sistema são de MENTIRA, e nenhum e-mail sai.
// Como rodar (de dentro de site/):  node scripts/testes/minha-conta-fluxo-unidade.cjs
// Contra um Directus LOCAL de verdade: DIRECTUS_URL=http://127.0.0.1:8055 DIRECTUS_ADMIN_TOKEN=… (o token só pelo ambiente; apaga no fim o que gravou).
const LOCAL = process.env.DIRECTUS_URL || "";
if (LOCAL && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(LOCAL)) { console.error("Só contra um Directus local (http://127.0.0.1:porta)."); process.exit(2); }
if (LOCAL && !process.env.DIRECTUS_ADMIN_TOKEN) { console.error("Falta DIRECTUS_ADMIN_TOKEN no ambiente."); process.exit(2); }
process.env.DIRECTUS_URL ||= "http://directus.mentira";
if (!LOCAL) process.env.DIRECTUS_ADMIN_TOKEN = "token-de-mentira";
Object.assign(process.env, { ACS_CONNECTION_STRING: "envio-de-mentira", CONTA_TOKEN_SECRET: "outro-segredo-de-mentira", CONTA_CODIGO_MS: LOCAL ? "3000" : "300", CONTA_CODIGOS_POR_HORA: "1000" });
const path = require("path");
const Module = require("module");
const API = path.join(__dirname, "../../api");
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const caixa = new Map(); // e-mail -> o que chegou
class EmailClient {
  async beginSend({ recipients, content }, { onResponse } = {}) {
    const para = recipients.to[0].address;
    caixa.set(para, [...(caixa.get(para) || []), content]);
    onResponse?.({ status: 202 });
  }
}
const carregar = Module._load;
Module._load = function (nome, ...resto) { return nome === "@azure/communication-email" ? { EmailClient } : carregar.call(this, nome, ...resto); };

const banco = { contas: [], contas_codigos: [] };
async function mentira(url, op = {}) {
  const u = new URL(url);
  const [, , colecao, id] = u.pathname.split("/");
  const tabela = banco[colecao];
  await dormir(Math.random() * 15);
  let data;
  if (op.method === "POST") data = tabela[tabela.push({ id: tabela.length + 1, ...JSON.parse(op.body) }) - 1];
  else if (op.method === "PATCH") data = Object.assign(tabela.find((l) => l.id === Number(id)), JSON.parse(op.body));
  else {
    data = tabela.filter((l) => l.email === u.searchParams.get("filter[email][_eq]")).reverse().map((l) => ({ ...l }));
    if (u.searchParams.has("aggregate[count]")) data = [{ count: { id: data.length } }];
  }
  await dormir(Math.random() * 15);
  return { ok: true, status: 200, json: async () => ({ data }) };
}
const fetchDeVerdade = global.fetch;
global.fetch = async (url, op) => {
  if (String(url).includes("/verificar-conta-membro")) return { ok: true, status: 200, json: async () => ({ ehMembroAtivo: new URL(url).searchParams.get("email").startsWith("membro") }) };
  return (LOCAL ? fetchDeVerdade : mentira)(url, op);
};

let falhas = 0;
let total = 0;
const ok = (certo, d, visto = "") => {
  total++;
  if (!certo) falhas++;
  console.log(certo ? "  ok   " : "  FALHA", d, visto);
};
let conferidos = 0;
let conexoes = 0;
// Uma "instância" da API: os módulos carregados do zero, com a memória só dela; cada chamada vem de uma conexão nova, salvo quando o teste diz qual.
function instancia() {
  for (const k of Object.keys(require.cache)) if (k.startsWith(path.resolve(API)) && !k.includes("node_modules")) delete require.cache[k];
  const token = require(`${API}/src/lib/contaToken.js`);
  const conferir = token.conferirCodigo;
  token.conferirCodigo = (...a) => { conferidos++; return conferir(...a); };
  const rota = (nome) => {
    const fn = require(`${API}/${nome}/index.js`);
    return async (body, ip = `177.40.${++conexoes >> 8}.${conexoes & 255}`) => {
      const context = { log: Object.assign(() => {}, { warn() {}, error() {} }) };
      await fn(context, { method: "POST", headers: { "x-forwarded-for": `${ip}:1, 40.70.146.136:2` }, body });
      return context.res;
    };
  };
  const pedir = rota("SolicitarCodigoConta");
  const confirmar = rota("ConfirmarCodigoConta");
  return { pedir: (email, ip) => pedir({ email }, ip), entrar: (email, codigo) => confirmar({ email, codigo }) };
}
const H = { Authorization: `Bearer ${process.env.DIRECTUS_ADMIN_TOKEN}`, "Content-Type": "application/json" };
async function ler(colecao, filtro) {
  const r = await fetch(`${process.env.DIRECTUS_URL}/items/${colecao}?${filtro}`, { headers: H });
  if (!r.ok) throw new Error(`o Directus respondeu ${r.status} ao teste`);
  return (await r.json()).data;
}
const doEmail = (email) => `filter[email][_eq]=${encodeURIComponent(email)}&sort=-id&limit=-1`;
const marca = `fluxo${process.pid}${Date.now()}`;
const emails = [];
const pessoa = (tipo = "novo") => { emails.push(`${tipo}-${marca}-${emails.length}@exemplo.invalid`); return emails.at(-1); };
const codigos = (email) => (caixa.get(email) || []).map((m) => /\b\d{6}\b/.exec(m.plainText)?.[0]);
const ultimo = (email) => codigos(email).at(-1);
const errado = (codigo) => (codigo === "000000" ? "111111" : "000000");
const status = (lista) => JSON.stringify(lista.map((r) => r.status));
const quantos = (lista, s) => lista.filter((r) => r.status === s).length;

(async () => {
  console.log(LOCAL ? "== Directus local ==" : "== Directus de mentira ==");
  const i = Array.from({ length: 8 }, instancia);

  console.log("== pedir e entrar ==");
  const ana = pessoa();
  await i[0].pedir(ana);
  await i[1].pedir(ana);
  const [antes, depois] = codigos(ana);
  let r = [await i[2].entrar(ana, antes), await i[3].entrar(ana, depois), await i[4].entrar(ana, depois)];
  ok(antes === depois || status(r) === "[401,200,401]", "pediu duas vezes: o 1º código não vale, o 2º entra, e só uma vez", status(r));
  ok((await ler("contas", doEmail(ana))).length === 1, "uma conta só");
  for (let volta = 0; volta < 4; volta++) {
    const email = pessoa();
    await i[0].pedir(email);
    await Promise.all([1, 2, 3].map((k) => i[k].pedir(email)));
    const [linha] = await ler("contas_codigos", doEmail(email));
    const { conferirCodigo } = require(`${API}/src/lib/contaToken.js`);
    const vale = codigos(email).find((c) => conferirCodigo(c, linha.codigo_hash));
    r = await Promise.all(codigos(email).filter((c) => c !== vale).map((c, k) => i[k].entrar(email, c)));
    const certo = await i[7].entrar(email, vale);
    ok(r.every((x) => x.status === 401) && certo.status === 200, "3 pedidos ao mesmo tempo: só o último gravado entra", `${status(r)} ${certo.status}`);
  }

  console.log("== até 5 tentativas ==");
  for (const erros of [4, 5]) {
    const email = pessoa();
    await i[0].pedir(email);
    for (let k = 0; k < erros; k++) await i[k].entrar(email, errado(ultimo(email)));
    const certo = await i[6].entrar(email, ultimo(email));
    ok(certo.status === (erros < 5 ? 200 : 401), `${erros} erros, um em cada instância, e o certo`, certo.status);
    if (erros < 5) continue;
    await i[0].pedir(email);
    ok((await i[7].entrar(email, ultimo(email))).status === 200, "pede outro e entra");
  }
  let conferidosAoTodo = 0;
  let entradas = 0;
  for (const passo of [0, 0, 0, 0, 10, 20, 30, 40, 50, 60, 70, 80]) { // ms entre um pedido e o seguinte; 0 = todos juntos
    const email = pessoa();
    await i[0].pedir(email);
    conferidos = 0;
    await Promise.all(Array.from({ length: passo ? 16 : 32 }, async (_, k) => { await dormir(k * passo); return i[k % 8].entrar(email, errado(ultimo(email))); }));
    if (LOCAL) await dormir(1000); // o Directus se recupera da rajada
    const vistos = conferidos;
    conferidosAoTodo += vistos;
    const [linha] = await ler("contas_codigos", doEmail(email));
    const gravadas = (await ler("contas_codigos", doEmail(`codigo:${linha.id}:tentativa`))).length;
    const certo = await instancia().entrar(email, ultimo(email));
    ok(vistos <= 5 && certo.status === (gravadas < 5 ? 200 : 401), `erros a cada ${passo} ms: até 5 conferidos, e o código só vale com menos de 5 tentativas gravadas`, `conferidos ${vistos}, gravadas ${gravadas}, o certo ${certo.status}`);
  }

  console.log("== um uso ==");
  for (const [juntos, passo] of [[2, 0], [2, 0], [5, 0], [8, 0], [4, 20], [4, 40], [4, 60], [4, 80], [4, 100]]) {
    const email = pessoa();
    await i[0].pedir(email);
    r = await Promise.all(i.slice(0, juntos).map(async (x, k) => { await dormir(k * passo); return x.entrar(email, ultimo(email)); }));
    entradas += quantos(r, 200);
    ok(quantos(r, 200) <= 1, `o código certo ${juntos} vezes, a cada ${passo} ms: no máximo uma entrada`, status(r));
  }
  ok(conferidosAoTodo > 0 && entradas > 0, "o teste enxerga conferências e entradas", `${conferidosAoTodo} e ${entradas}`);

  console.log("== quem já é membro ==");
  const membro = pessoa("membro");
  const outro = pessoa();
  r = [await i[0].pedir(membro), await i[0].pedir(outro)];
  ok(JSON.stringify(r[0]) === JSON.stringify(r[1]), "a mesma resposta");
  ok(/acesso de membro/.test(caixa.get(membro)[0].subject) && !ultimo(membro) && !(await ler("contas", doEmail(membro))).length, "recebe o caminho do acesso de membro, sem código e sem conta nova");

  console.log("== a parte de cada conexão ==");
  delete process.env.CONTA_CODIGOS_POR_HORA;
  const nova = instancia(); // o total padrão (30)
  r = await Promise.all(Array.from({ length: 45 }, () => nova.pedir(pessoa(), "177.99.0.1")));
  const deFora = await nova.pedir(ana, "177.99.0.2");
  if (LOCAL) await dormir(1000);
  const entrou = await nova.entrar(ana, ultimo(ana));
  ok(quantos(r, 429) === 27 && (LOCAL !== "" || quantos(r, 200) === 18), "45 pedidos de uma conexão: 18 seguem e 27 esperam", `${quantos(r, 200)} saíram, ${quantos(r, 429)} esperam`);
  ok(deFora.status === 200 && entrou.status === 200, "depois disso, quem tem conta pede de outra conexão, recebe e entra", `${deFora.status} ${entrou.status}`);

  if (LOCAL) {
    const apagar = { contas: [], contas_codigos: [] };
    for (const email of emails) {
      apagar.contas.push(...(await ler("contas", doEmail(email))).map((l) => l.id));
      for (const { id } of await ler("contas_codigos", doEmail(email)))
        apagar.contas_codigos.push(id, ...(await ler("contas_codigos", doEmail(`codigo:${id}:tentativa`))).map((l) => l.id), ...(await ler("contas_codigos", doEmail(`codigo:${id}:uso`))).map((l) => l.id));
    }
    for (const [colecao, ids] of Object.entries(apagar)) for (let k = 0; k < ids.length; k += 90) {
      const d = await fetch(`${process.env.DIRECTUS_URL}/items/${colecao}`, { method: "DELETE", headers: H, body: JSON.stringify(ids.slice(k, k + 90)) });
      if (!d.ok) console.log(`  ATENÇÃO: sobraram linhas do teste em ${colecao} (${d.status}); o e-mail delas contém ${marca}`);
    }
    console.log(`apagadas ${apagar.contas_codigos.length} linhas de código e ${apagar.contas.length} contas do teste`);
  }
  console.log(falhas ? `${falhas} FALHA(S) em ${total}` : `o caminho da Minha Conta: ${total}/${total} verificações ok`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
