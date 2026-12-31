// Testes de UNIDADE da página "Quero me cadastrar" (21/11/2026, as pendências da revisão de 20/11), sem navegador e sem rede: extrai da página as funções
// `mostrarTermo` (o texto do consentimento, que agora vem do sistema junto com a versão) e `mandar` (o envio com o bilhete, #338) e roda com um DOM de mentira.
// Garante: o texto aparece EXATAMENTE como o sistema mandou (só texto, nunca HTML), com "política de privacidade" virando o link da página de privacidade;
// o mesmo envio (os mesmos dados) leva o mesmo bilhete, e ninguém fica sem enviar por causa da conta; a página não tem mais o texto escrito nela.
// Como rodar (de dentro de site/):  node scripts/testes/quero-me-cadastrar-unidade.cjs
const fs = require("fs");
const path = require("path");

let falhas = 0;
const eq = (a, b, d) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) { falhas++; console.log("  FALHA", d, "→", JSON.stringify(a), "esperado", JSON.stringify(b)); } else console.log("  ok   ", d);
};

const pagina = fs.readFileSync(path.join(__dirname, "../../src/pages/quero-me-cadastrar.astro"), "utf8").replace(/\r\n/g, "\n");
function trecho(inicio, fimMarca) {
  const i = pagina.indexOf(inicio);
  if (i < 0) throw new Error(`não achei "${inicio}" na página`);
  const f = pagina.indexOf(fimMarca, i);
  if (f < 0) throw new Error(`não achei o fim de "${inicio}"`);
  return pagina.slice(i, f + fimMarca.length);
}
// as funções terminam na primeira linha "      }" (6 espaços) depois do início
const codigoTermo = trecho("function mostrarTermo(alvo, texto) {", "\n      }");
const codigoEnvio = trecho("let bilhete = null;", "async function mandar(dados) {") + trecho("async function mandar(dados) {", "\n      }").slice("async function mandar(dados) {".length);

// um DOM de mentira: só o que mostrarTermo usa
const documento = { createElement: (tag) => ({ tag, href: "", target: "", textContent: "" }) };
const alvoNovo = () => ({ filhos: null, replaceChildren(...n) { this.filhos = n; } });
const textoDe = (alvo) => alvo.filhos.map((n) => (typeof n === "string" ? n : n.textContent)).join("");
// eslint-disable-next-line no-new-func
const mostrarTermo = new Function("document", `${codigoTermo}; return mostrarTermo;`)(documento);
// a página com um site de mentira: `respostas` são as dos envios, na ordem (a última se repete); `Conta` é o Worker (undefined: o aparelho não tem)
function novaPagina(respostas, Conta, relogio = { agora: 0 }) {
  const enviados = [], esperas = [];
  let bilhetes = 0;
  const buscar = async (_url, op) => {
    if (!op.method) { bilhetes += 1; return { ok: true, status: 200, json: async () => ({ bilhete: { texto: `bilhete-${bilhetes}`, selo: "selo", partes: 2, bits: 1, esperaMs: 6000 } }) }; }
    const corpo = JSON.parse(op.body), resposta = respostas[Math.min(enviados.length, respostas.length - 1)];
    enviados.push({ bilhete: corpo.bilhete, conta: corpo.conta, nome: corpo.nome });
    if (resposta === "caiu") throw new TypeError("Failed to fetch");
    return { ok: resposta.status === 200, status: resposta.status, json: async () => resposta.corpo };
  };
  // o relógio de mentira anda na hora; o limite da conta (20 s) só estoura com a conta que nunca responde
  const esperar = (f, ms) => {
    if (ms >= 20000) { if (Conta === ContaQueNaoAcaba) queueMicrotask(f); return 0; }
    if (ms > 0) esperas.push(ms);
    relogio.agora += ms;
    f();
    return 0;
  };
  // eslint-disable-next-line no-new-func
  const mandar = new Function("fetch", "Worker", "performance", "setTimeout", "clearTimeout", `${codigoEnvio}; return mandar;`)(buscar, Conta, { now: () => relogio.agora }, esperar, () => {});
  return { mandar, enviados, esperas };
}
class ContaBoa { postMessage() { queueMicrotask(() => this.onmessage({ data: [7, 8] })); } terminate() {} }
class ContaQueQuebra { postMessage() { queueMicrotask(() => this.onerror()); } terminate() {} }
class ContaQueNaoAcaba { postMessage() {} terminate() {} }
class ContaBloqueada { constructor() { throw new Error("bloqueado"); } }
const RECEBIDO = { status: 200, corpo: { sucesso: true, mensagem: "Recebemos o seu cadastro." } };
const REFAZER = { status: 400, corpo: { sucesso: false, refazer: true, mensagem: "Não conseguimos confirmar o envio. Envie de novo." } };
const CPF_ERRADO = { status: 400, corpo: { sucesso: false, mensagem: "CPF inválido." } };
const TALVEZ = { status: 503, corpo: { sucesso: false, mensagem: "Pode ser que tenha chegado." } };

(async () => {

console.log("== (d) o texto do consentimento, como o sistema mandou ==");
{
  const TEXTO = "Autorizo a Igreja a guardar estes dados para o cadastro de membros. Veja a política de privacidade.";
  const alvo = alvoNovo();
  mostrarTermo(alvo, TEXTO);
  eq(textoDe(alvo), TEXTO, "o texto aparece exatamente como veio (o mesmo de antes, letra por letra)");
  const link = alvo.filhos.find((n) => typeof n !== "string");
  eq(link && [link.tag, link.href, link.target, link.textContent], ["a", "/privacidade/", "_blank", "política de privacidade"], "\"política de privacidade\" vira o link da página de privacidade, como antes");
  eq(alvo.filhos.filter((n) => typeof n !== "string").length, 1, "um link só");
}
{
  const alvo = alvoNovo();
  mostrarTermo(alvo, "Texto novo sem o trecho do link.");
  eq(alvo.filhos, ["Texto novo sem o trecho do link."], "texto sem o trecho: só o texto, sem link");
}
{
  const malicioso = "<img src=x onerror=alert(1)> Veja a política de privacidade <script>x</script>";
  const alvo = alvoNovo();
  mostrarTermo(alvo, malicioso);
  eq(textoDe(alvo), malicioso, "marcação no texto continua TEXTO (nada vira HTML)");
  eq(alvo.filhos.filter((n) => typeof n !== "string").map((n) => n.tag), ["a"], "o único elemento criado é o link da privacidade");
}

console.log("== (c) o envio com o bilhete (#338) ==");
{
  const dados = { nome: "Lucas", cpf: "12345678909" };
  let p = novaPagina([RECEBIDO], ContaBoa);
  let r = await p.mandar(dados);
  eq([r.ok, p.enviados], [true, [{ bilhete: "bilhete-1", conta: [7, 8], nome: "Lucas" }]], "vai uma vez, com o bilhete e a conta");
  eq(p.esperas, [6000], "a página espera sozinha o tempo que o site pede");
  for (const [Conta, d] of [[undefined, "sem o Worker (celular antigo)"], [ContaQueQuebra, "a conta deu erro"], [ContaQueNaoAcaba, "a conta passou de 20 segundos"], [ContaBloqueada, "o navegador bloqueou a conta"]]) {
    p = novaPagina([RECEBIDO], Conta);
    r = await p.mandar(dados);
    eq([r.ok, p.enviados.map((e) => e.conta)], [true, [null]], `${d}: envia assim mesmo, sem a conta`);
  }
  p = novaPagina([TALVEZ, RECEBIDO], ContaBoa);
  eq((await p.mandar(dados)).ok, false, "o site respondeu 'pode ser que tenha chegado'");
  await p.mandar({ ...dados });
  eq(p.enviados.map((e) => e.bilhete), ["bilhete-1", "bilhete-1"], "…enviar de novo os mesmos dados leva o MESMO bilhete (não grava dois)");
  p = novaPagina([TALVEZ, RECEBIDO], ContaBoa);
  await p.mandar(dados); await p.mandar({ ...dados, nome: "Lucas Ferreira" });
  eq(p.enviados.map((e) => e.bilhete), ["bilhete-1", "bilhete-2"], "…com um dado mudado, leva outro (é outro cadastro)");
  p = novaPagina([TALVEZ, CPF_ERRADO, RECEBIDO], ContaBoa);
  await p.mandar(dados); await p.mandar(dados); await p.mandar({ ...dados, nome: "Lucas Ferreira" });
  eq(p.enviados.map((e) => e.bilhete), ["bilhete-1", "bilhete-1", "bilhete-2"], "…mesmo com uma recusa no meio (o primeiro pode ter chegado)");
  p = novaPagina(["caiu", RECEBIDO], ContaBoa);
  await p.mandar(dados).catch(() => {}); await p.mandar({ ...dados, nome: "Lucas Ferreira" });
  eq(p.enviados.map((e) => e.bilhete), ["bilhete-1", "bilhete-2"], "a internet caiu no meio e um dado mudou: outro bilhete");
  p = novaPagina([CPF_ERRADO, RECEBIDO], ContaBoa);
  r = await p.mandar(dados);
  eq([r.ok, r.j.mensagem], [false, "CPF inválido."], "um campo errado: a mensagem do servidor, sem insistir");
  await p.mandar({ ...dados, cpf: "52998224725" });
  eq([p.enviados.map((e) => e.bilhete), p.esperas], [["bilhete-1", "bilhete-1"], [6000]], "…corrigido o campo, vai na hora com o mesmo bilhete (nada tinha sido gravado)");
  p = novaPagina([REFAZER, RECEBIDO], ContaBoa);
  r = await p.mandar(dados);
  eq([r.ok, p.enviados.map((e) => e.bilhete)], [true, ["bilhete-1", "bilhete-2"]], "o bilhete venceu com a página aberta: pede outro sozinha, e a pessoa nem percebe");
  p = novaPagina([REFAZER, REFAZER, RECEBIDO], ContaBoa);
  r = await p.mandar(dados);
  eq([r.ok, p.enviados.map((e) => e.conta)], [true, [[7, 8], [7, 8], null]], "a conta recusada duas vezes: a terceira vai sem ela");
  p = novaPagina([REFAZER], ContaBoa);
  r = await p.mandar(dados);
  eq([r.ok, r.j.mensagem, p.enviados.length], [false, REFAZER.corpo.mensagem, 3], "recusado sempre: para na terceira, com o recado");
}

console.log("== a lista das congregações (#100, 28/12/2026) ==");
{
  const emOrdem = new Function(`${trecho("const emOrdem = (lista) =>", ";\n")}; return emOrdem;`)();
  const lista = ["1 - Sede", "10 - Jardim", "11 - Nova", "2 - Gênesis", "3 - Águas"].map((nome) => ({ nome }));
  eq(emOrdem(lista).map((c) => c.nome), ["1 - Sede", "2 - Gênesis", "3 - Águas", "10 - Jardim", "11 - Nova"], "na ordem do número (1, 2, 3, 10), não na das letras (1, 10, 11, 2)");
  eq(pagina.includes("for (const c of emOrdem(j.congregacoes))"), true, "…e a página usa essa ordem");
}

console.log("== a página ==");
eq(pagina.includes("Autorizo a Igreja a guardar"), false, "a página não tem mais o texto do consentimento escrito nela");
eq(/<input type="checkbox" name="aceito" required disabled \/>/.test(pagina), true, "a caixa de concordar começa desligada (só se marca depois que o texto chega)");
eq(pagina.includes("form.aceito.disabled = false;"), true, "…e liga quando o texto e a versão chegam");
eq(pagina.includes("await mandar(corpo)"), true, "o envio vai com o bilhete");
eq(pagina.includes("recusar(j.mensagem ||"), true, "a recusa do servidor (o cadastro fechado com o formulário já aberto, o limite, um campo errado) chega com a mensagem dele");
eq(/visitante|localStorage/.test(pagina.slice(pagina.indexOf("<script is:inline>"), pagina.indexOf("</script>"))), false, "a página não guarda nem manda identificador do navegador");
{
  const passos = [];
  const status = { scrollIntoView: () => passos.push("à vista") };
  const botao = { disabled: true, focus() { passos.push(this.disabled ? "foco perdido" : "foco no botão"); } };
  // eslint-disable-next-line no-new-func
  const recusar = new Function("avisar", "status", "botao", `${trecho("const recusar = (t) =>", ";\n")}; return recusar;`)((t, erro) => passos.push([t, erro]), status, botao);
  recusar("O cadastro pelo site abre em breve.");
  eq(passos, [["O cadastro pelo site abre em breve.", true], "foco no botão", "à vista"], "recusado o envio: a mensagem, o botão ligado de novo com o foco nele, e a mensagem à vista");
  eq(botao.disabled, false, "…e dá para enviar de novo");
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo ok");
process.exitCode = falhas ? 1 : 0;
})();
