// Teste de UNIDADE do pedido de código da "Minha Conta" (28/12/2026): a resposta é uma só para qualquer e-mail válido, sai sempre no mesmo prazo, e quem já é membro
// recebe por e-mail o caminho do acesso de membro. A função de verdade contra um Directus, um sistema e um serviço de e-mail de MENTIRA, sem rede.
// Como rodar (de dentro de site/):  node scripts/testes/minha-conta-codigo-unidade.cjs
const PRAZO = 400;
Object.assign(process.env, { DIRECTUS_URL: "http://directus.mentira", DIRECTUS_ADMIN_TOKEN: "token-de-mentira", ACS_CONNECTION_STRING: "envio-de-mentira", CONTA_CODIGO_MS: String(PRAZO), CONTA_CODIGOS_POR_HORA: "40" });
const fs = require("fs");
const path = require("path");
const Module = require("module");
const API = path.join(__dirname, "../../api");

const dorme = (ms, sinal) => new Promise((ok, erro) => {
  if (sinal?.aborted) return erro(sinal.reason);
  const t = setTimeout(ok, ms);
  sinal?.addEventListener("abort", () => { clearTimeout(t); erro(sinal.reason); });
});
let correio = "aceita";
let opcoesDoCliente;
const emails = [];
class EmailClient {
  constructor(_conexao, opcoes) { opcoesDoCliente = opcoes; }
  async beginSend(mensagem, { abortSignal, onResponse } = {}) {
    if (correio === "recusa") throw Object.assign(new Error("limite"), { statusCode: 429 });
    await dorme(correio === "demora" ? PRAZO * 3 : 20, abortSignal);
    emails.push(mensagem);
    onResponse?.({ status: 202 });
    if (correio === "consulta demora") await dorme(PRAZO * 3, abortSignal);
    return { pollUntilDone: () => dorme(PRAZO * 3) };
  }
}
const carregar = Module._load;
Module._load = function (nome, ...resto) { return nome === "@azure/communication-email" ? { EmailClient } : carregar.call(this, nome, ...resto); };

let gravados = [];
let sistemaMs = 0;
let sistemaOcupado = false;
global.fetch = async (url, op = {}) => {
  const u = new URL(url);
  const resposta = (data, extra) => ({ ok: true, status: 200, json: async () => extra ?? { data } });
  if (u.pathname.endsWith("/verificar-conta-membro")) { await dorme(sistemaMs, op.signal); if (sistemaOcupado) return { ok: false, status: 429 }; return resposta(null, { ehMembroAtivo: u.searchParams.get("email").startsWith("membro") }); }
  await dorme(5, op.signal);
  if (op.method === "POST") { gravados.push({ onde: u.pathname.split("/").pop(), ...JSON.parse(op.body) }); return resposta({}); }
  return resposta(u.searchParams.get("filter[email][_eq]").startsWith("conta") ? [{ id: 1 }] : []);
};
const { conferirCodigo } = require(`${API}/src/lib/contaToken.js`);
let pedir = require(`${API}/SolicitarCodigoConta/index.js`);

let falhas = 0;
let total = 0;
const eq = (a, b, d) => {
  total++;
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) falhas++;
  console.log(ok ? "  ok   " : "  FALHA", d, ok ? "" : `→ ${JSON.stringify(a)} esperado ${JSON.stringify(b)}`);
};
const registro = [];
let n = 0;
async function chamar(email, ip = `177.20.0.${++n}`) {
  gravados = []; emails.length = 0;
  const guardar = (...m) => registro.push(m.map((x) => x?.stack ?? String(x)).join(" "));
  const context = { log: { error: guardar, warn: guardar } };
  const inicio = performance.now();
  await pedir(context, { method: "POST", headers: { "x-forwarded-for": `${ip}:1, 40.70.146.136:2` }, body: { email } });
  return { res: context.res, ms: performance.now() - inicio, gravados: gravados.map((g) => g.onde), linha: gravados.find((g) => g.onde === "contas_codigos"), email: emails[0], enviados: emails.length };
}

(async () => {
  console.log("== uma resposta só, no mesmo prazo ==");
  const novo = await chamar("novo@exemplo.invalid");
  const conta = await chamar("conta@exemplo.invalid");
  const membro = await chamar("membro@exemplo.invalid");
  eq([novo.res.status, novo.res.body], [200, { enviado: true }], "o pedido foi aceito");
  eq([conta.res, membro.res], [novo.res, novo.res], "e-mail novo, com conta ou de membro: a mesma resposta");
  eq([novo, conta, membro].map((r) => r.ms >= PRAZO && r.ms < PRAZO + 120), [true, true, true], `todas no prazo (${[novo, conta, membro].map((r) => Math.round(r.ms))} ms)`);
  eq([novo, conta, membro].map((r) => r.enviados), [1, 1, 1], "um e-mail para cada pedido");

  console.log("== o que vai no e-mail ==");
  const codigo = /\b\d{6}\b/.exec(novo.email.content.plainText)?.[0];
  eq([novo.gravados, conferirCodigo(codigo, novo.linha.codigo_hash)], [["contas", "contas_codigos"], true], "e-mail novo: a conta e o código que vale");
  eq([conta.gravados, conferirCodigo(/\b\d{6}\b/.exec(conta.email.content.plainText)?.[0], conta.linha.codigo_hash)], [["contas_codigos"], true], "e-mail com conta: o código que vale");
  const texto = membro.email.content.plainText;
  eq([/matrícula/.test(texto), texto.includes("https://app.ieadespa.org.br")], [true, true], "membro: o caminho do acesso de membro, com a matrícula");
  eq(/código de acesso é|\b\d{6}\b/.test(`${membro.email.content.subject} ${texto}`), false, "membro: nenhum código no e-mail");
  eq([membro.gravados, membro.linha.codigo_hash.length], [["contas_codigos"], novo.linha.codigo_hash.length], "membro: nenhuma conta nova");
  eq(opcoesDoCliente, { retryOptions: { maxRetries: 0 } }, "o serviço recusou: não fica repetindo");

  console.log("== o e-mail que não sai ==");
  for (const [modo, status] of [["recusa", 502], ["demora", 502], ["consulta demora", 200]]) {
    correio = modo;
    const a = await chamar("novo2@exemplo.invalid"), b = await chamar("membro2@exemplo.invalid");
    eq([a.res.status, b.res], [status, a.res], `o serviço ${modo}: ${status} para todos`);
    eq([a, b].map((r) => r.ms >= PRAZO && r.ms < PRAZO + 120), [true, true], "no mesmo prazo");
    if (status === 502) eq(/tente de novo/i.test(a.res.body.erro) && !/enviado/i.test(a.res.body.erro), true, "a frase diz para tentar de novo");
  }
  correio = "aceita";
  sistemaMs = PRAZO * 3;
  const semResposta = await chamar("membro3@exemplo.invalid");
  eq([semResposta.res.status, semResposta.gravados, semResposta.ms < PRAZO + 120], [502, [], true], "o sistema não respondeu a tempo: nada se grava, e a pessoa tenta de novo");
  sistemaMs = 0;
  sistemaOcupado = true;
  const ocupado = await chamar("membro4@exemplo.invalid");
  eq([ocupado.res, ocupado.gravados], [semResposta.res, []], "o sistema pediu para esperar: também não");
  sistemaOcupado = false;
  eq(/exemplo\.invalid/.test(registro.join(" ")), false, "o registro não guarda o e-mail de ninguém");

  console.log("== o teto da hora ==");
  const lote = await Promise.all(Array.from({ length: 45 }, (_, i) => chamar(`${i % 2 ? "membro" : "novo"}lote${i}@exemplo.invalid`)));
  const barrados = lote.filter((r) => r.res.status === 429);
  eq([lote.filter((r) => r.res.status === 200).length, barrados.length], [29, 16], "40 por hora ao todo (11 já usados acima): 29 saem e 16 esperam");
  eq(new Set(barrados.map((r) => JSON.stringify(r.res))).size, 1, "a mesma frase para todos");
  eq(/muita gente/i.test(barrados[0].res.body.erro), true, "a frase diz que muita gente está pedindo");

  console.log("== a parte de cada conexão ==");
  delete process.env.CONTA_CODIGOS_POR_HORA;
  for (const k of Object.keys(require.cache)) if (k.startsWith(API) && !k.includes("node_modules")) delete require.cache[k];
  pedir = require(`${API}/SolicitarCodigoConta/index.js`); // uma instância nova, com o total padrão (30)
  const daRede = await Promise.all(Array.from({ length: 45 }, (_, i) => chamar(`${["membro", "novo", "conta"][i % 3]}rede${i}@exemplo.invalid`, "177.21.0.1")));
  const esperam = daRede.filter((r) => r.res.status === 429);
  eq([daRede.filter((r) => r.res.status === 200).length, esperam.length], [18, 27], "45 pedidos de uma conexão: 18 na hora, para caber mais de um lugar no total");
  eq([new Set(esperam.map((r) => JSON.stringify(r.res))).size, /neste Wi-Fi.*desligue o Wi-Fi e tente pelos dados móveis/.test(esperam[0].res.body.erro)], [1, true], "quem espera lê a mesma frase, que aponta os dados móveis");
  const deFora = await chamar("conta5@exemplo.invalid", "177.21.0.2");
  eq([deFora.res.status, conferirCodigo(/\b\d{6}\b/.exec(deFora.email?.content.plainText)?.[0] ?? "", deFora.linha?.codigo_hash ?? "")], [200, true], "depois disso, quem tem conta pede de outra conexão e recebe o código");

  console.log("== a página ==");
  const pagina = fs.readFileSync(path.join(__dirname, "../../src/pages/minha-conta.astro"), "utf8").replace(/\s+/g, " ");
  eq(/Enviamos um e-mail para <strong data-codigo-email><\/strong>\. Se ele trouxer um código, digite-o abaixo\. Se você já é membro, ele mostra como entrar/.test(pagina), true, "o texto serve a quem recebe o código e a quem já é membro");
  const envio = pagina.slice(pagina.indexOf('formEmail.addEventListener("submit"'), pagina.indexOf('formCodigo.addEventListener("submit"'));
  eq(/botao\.disabled = true;.*fetch\(solicitarUrl.*finally \{ botao\.disabled = false; \}/.test(envio), true, "enquanto envia, o botão fica desligado: um toque, um e-mail");

  console.log(falhas ? `${falhas} FALHA(S) em ${total}` : `código da Minha Conta: ${total}/${total} verificações ok`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
