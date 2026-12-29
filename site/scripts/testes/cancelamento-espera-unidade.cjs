// Testes de UNIDADE do cancelamento e da lista de espera (29/12/2026): cada vaga que abre chama uma pessoa, o evento nunca passa do número de vagas, e quem cancela lê o que
// aconteceu, mesmo com o servidor devagar. As funções de verdade, em várias instâncias (cada uma com a sua memória e a sua fila), contra um Directus de MENTIRA em comum, sem rede.
// Como rodar (de dentro de site/):  node scripts/testes/cancelamento-espera-unidade.cjs
process.env.DIRECTUS_URL = "http://directus.mentira";
process.env.DIRECTUS_ADMIN_TOKEN = "token-de-mentira";
process.env.TELEFONE_CHAVE_SEGREDO = "segredo-de-mentira";
process.env.DIRECTUS_PRAZO_MS = "150";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { scryptSync } = crypto;
crypto.scryptSync = (senha, sal, tamanho) => scryptSync(senha, sal, tamanho, { N: 2 }); // o resumo do telefone é lento de propósito; aqui ele é barato
const API = path.join(__dirname, "../../api");
const { gerarHash } = require(`${API}/src/lib/telefone.js`);

let falhas = 0;
let total = 0;
const eq = (a, b, d) => {
  total++;
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) falhas++;
  console.log(ok ? "  ok   " : "  FALHA", d, ok ? "" : `→ ${JSON.stringify(a)} esperado ${JSON.stringify(b)}`);
};
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/** Uma instância nova das Azure Functions: os módulos são carregados de novo, com memória e fila próprias. */
function instancia() {
  for (const arquivo of Object.keys(require.cache)) if (arquivo.startsWith(path.resolve(API)) && !arquivo.includes("node_modules")) delete require.cache[arquivo];
  const carregar = (rota) => require(`${API}/${rota}/index.js`);
  return { cancelar: carregar("CancelarInscricao"), excluir: carregar("ExcluirDadosPessoais"), vagas: require(`${API}/src/lib/vagasEvento.js`) };
}
let conexoes = 0;
async function chamar(funcao, body) {
  const context = { log: Object.assign(() => {}, { warn() {}, error() {} }) };
  await funcao(context, { method: "POST", headers: { "x-forwarded-for": `177.20.${Math.floor(++conexoes / 250)}.${conexoes % 250}:5000` }, body, params: {} });
  return context.res;
}

// ----- o Directus de mentira -----
// `repetida`: o que responde a exclusão de quem já saiu (204 para o administrador; 403 sem essa regra). `exclusao(vez)`: como corre a N-ésima exclusão: "normal", "muda" (apaga e
// não responde), "atrasada" (apaga depois do prazo de quem pediu) ou "parada" (não apaga nem responde).
const TEL = (i) => `(94) 99000-${1000 + i}`;
const hashes = Array.from({ length: 12 }, (_, i) => gerarHash(TEL(i)));
let banco;
let filaFora = false; // o livro de senhas não responde: a lista de espera não tem como andar
function preparar({ limite = 5, confirmados = 5, espera = 3, repetida = 204, exclusao = () => "normal" } = {}) {
  const linha = (i, aguardando) => ({ id: i + 1, evento: 9, codigo: `COD${100 + i}`, telefone: hashes[i], aguardando_vaga: aguardando, date_created: `2026-12-01T10:00:${10 + i}` });
  banco = {
    limite, repetida, exclusao, exclusoes: 0, chamadas: [], chaves: new Set(), livro: [], proximo: 100,
    linhas: [...Array(confirmados + espera).keys()].map((i) => linha(i, i >= confirmados)),
  };
}
const confirmadas = () => banco.linhas.filter((l) => !l.aguardando_vaga).length;
const resposta = (status, data, code) => new Response(status === 204 ? null : JSON.stringify(status < 400 ? { data } : { errors: [{ message: "recusado", extensions: { code } }] }), { status });
function gravarSenha(controle, inscricao) {
  if (controle.some((c) => banco.chaves.has(c.chave))) return false;
  for (const c of controle) { banco.chaves.add(c.chave); banco.livro.push({ ...c, inscricao }); }
  return true;
}
async function directus(u, op) {
  const metodo = op.method || "GET";
  const id = Number((/^\/items\/inscricoes_eventos\/(\d+)$/.exec(u.pathname) || [])[1]);
  if (id && metodo === "DELETE") {
    const jeito = banco.exclusao(++banco.exclusoes);
    if (jeito === "parada") return new Promise(() => {});
    if (jeito === "atrasada") await dormir(400);
    const existia = banco.linhas.some((l) => l.id === id);
    banco.linhas = banco.linhas.filter((l) => l.id !== id);
    if (jeito === "muda") return new Promise(() => {});
    return existia ? resposta(204) : resposta(banco.repetida, null, "FORBIDDEN");
  }
  if (id && metodo === "PATCH") {
    const { controle, ...campos } = JSON.parse(op.body);
    const linha = banco.linhas.find((l) => l.id === id);
    if (!linha) return resposta(400, null, "INVALID_FOREIGN_KEY");
    if (controle && !gravarSenha(controle.create, id)) return resposta(400, null, "RECORD_NOT_UNIQUE");
    Object.assign(linha, campos);
    if (campos.aguardando_vaga === false) banco.chamadas.push(id);
    return resposta(200, linha);
  }
  if (u.pathname === "/items/inscricoes_eventos" && metodo === "POST") {
    const novas = JSON.parse(op.body);
    if (!gravarSenha(novas.flatMap((n) => n.controle || []))) return resposta(400, null, "RECORD_NOT_UNIQUE");
    const criadas = novas.map(({ controle, ...n }) => ({ ...n, id: banco.proximo++, date_created: new Date().toISOString() }));
    banco.linhas.push(...criadas);
    return resposta(200, criadas);
  }
  if (metodo !== "GET") return resposta(204);
  if (u.pathname === "/users/me") return resposta(200, { id: "equipe" });
  if (u.pathname === "/items/evento_controle" && filaFora) return resposta(503, null, "OCUPADO");
  if (u.pathname === "/items/evento_controle") return resposta(200, [...banco.livro].sort((a, b) => b.n - a.n).slice(0, 1));
  if (u.pathname === "/items/eventos/9") return resposta(200, { id: 9, vagas_limite: banco.limite });
  if (u.pathname === "/items/inscricoes_eventos") {
    const busca = u.searchParams;
    if (busca.has("aggregate[count]")) return resposta(200, [{ count: { id: String(confirmadas()) } }]);
    if (busca.has("filter[id][_eq]")) return resposta(200, banco.linhas.filter((l) => l.id === Number(busca.get("filter[id][_eq]"))));
    if (busca.get("filter[_and][1][aguardando_vaga][_eq]") === "true") {
      return resposta(200, banco.linhas.filter((l) => l.aguardando_vaga).sort((a, b) => a.date_created.localeCompare(b.date_created)).slice(0, 1));
    }
    return resposta(200, banco.linhas.map((l) => ({ ...l })));
  }
  return resposta(200, []);
}
global.fetch = async (url, op = {}) => {
  await dormir(Math.random() * 4);
  const feito = directus(new URL(url), op).then(async (r) => { await dormir(Math.random() * 4); return r; });
  if (!op.signal) return feito;
  return Promise.race([feito, new Promise((_, recusar) => op.signal.addEventListener("abort", () => recusar(op.signal.reason), { once: true }))]);
};

const pedido = (i) => ({ evento: 9, codigo: `cod${100 + i}`, telefone: TEL(i) });
const cancelar = (i, onde = instancia()) => chamar(onde.cancelar, pedido(i));
const tenteDeNovo = (r) => [r.status, /tente de novo/i.test(r.body.erro || "")];
const manterVivo = setInterval(() => {}, 1000);

(async () => {
  for (const repetida of [204, 403]) {
    console.log(`== a exclusão repetida responde ${repetida} ==`);
    for (const juntos of [2, 6]) {
      const chamadas = new Set();
      const lidas = new Set();
      for (let volta = 0; volta < 40; volta++) {
        preparar({ repetida });
        const respostas = await Promise.all([...Array(juntos)].map(() => cancelar(0)));
        chamadas.add(JSON.stringify([banco.chamadas, confirmadas()]));
        for (const r of respostas) lidas.add(JSON.stringify([r.status, r.body.cancelado]));
      }
      eq([...chamadas], ["[[6],5]"], `${juntos} pedidos juntos do mesmo cancelamento, 40 vezes: sempre uma pessoa chamada, a primeira da lista`);
      eq([...lidas].filter((l) => l !== "[200,false]"), ["[200,true]"], "e nenhum deles lê que falhou");
    }
    preparar({ repetida });
    await Promise.all([0, 1, 2].map((i) => cancelar(i)));
    eq([[...banco.chamadas].sort(), confirmadas()], [[6, 7, 8], 5], "três pessoas cancelam juntas: três são chamadas");

    preparar({ repetida, exclusao: () => "muda" });
    const muda = await cancelar(0);
    eq([muda.status, muda.body, banco.chamadas], [200, { cancelado: true, promovido: true }, [6]], "a inscrição saiu e a resposta não veio: a pessoa lê que cancelou, e a lista anda");
    preparar({ repetida, exclusao: (vez) => (vez === 2 ? "muda" : "normal") });
    const doisMudos = await Promise.all([cancelar(0), cancelar(0)]);
    eq([doisMudos.map((r) => r.body.cancelado), banco.chamadas], [[true, true], [6]], "dois juntos, e a segunda resposta não vem: uma pessoa chamada");

    preparar({ repetida, exclusao: (vez) => (vez === 1 ? "atrasada" : "normal") });
    const atrasada = await cancelar(0);
    eq([tenteDeNovo(atrasada), banco.chamadas], [[502, true], []], "a exclusão ainda não terminou: a pessoa lê que deve tentar de novo");
    await dormir(400);
    const depois = [await cancelar(0), await cancelar(0)];
    eq([depois.map((r) => r.body), banco.chamadas, confirmadas()], [[{ cancelado: false }, { cancelado: false }], [6], 5], "terminou depois: na tentativa seguinte a lista anda, uma vez só");
    preparar({ repetida, exclusao: (vez) => (vez === 1 ? "atrasada" : "normal") });
    const ultrapassada = [await cancelar(0), await cancelar(0)];
    await dormir(400);
    eq([ultrapassada.map((r) => r.status), banco.chamadas, confirmadas()], [[502, 200], [6], 5], "a segunda tentativa passa na frente da atrasada: uma pessoa chamada");

    preparar({ repetida, exclusao: (vez) => (vez === 1 ? "parada" : "normal") });
    const parada = await cancelar(0);
    eq([tenteDeNovo(parada), banco.linhas.length, banco.chamadas], [[502, true], 8, []], "a inscrição não saiu: a pessoa lê que deve tentar de novo, e ninguém é chamado");
    eq([(await cancelar(0)).body, banco.chamadas], [{ cancelado: true, promovido: true }, [6]], "e a tentativa seguinte cancela");
  }

  console.log("== quem é chamado ==");
  preparar();
  eq([(await cancelar(5)).body, banco.chamadas], [{ cancelado: true, promovido: false }, []], "quem estava na lista de espera desiste: ninguém é chamado");
  preparar({ limite: 3 });
  eq([(await cancelar(0)).body.promovido, confirmadas()], [false, 4], "evento acima do limite de vagas: ninguém é chamado");
  preparar({ limite: null });
  eq([(await cancelar(0)).body.promovido, banco.chamadas], [true, [6]], "evento que ficou sem limite: a lista anda");
  preparar({ espera: 0 });
  eq([(await cancelar(0)).body, banco.livro], [{ cancelado: true, promovido: false }, []], "sem lista de espera: só cancela");
  preparar();
  const recusas = [await chamar(instancia().cancelar, { ...pedido(0), codigo: "QQQ999" }), await chamar(instancia().cancelar, { ...pedido(0), telefone: TEL(1) })];
  eq([recusas.map((r) => [r.status, r.body]), banco.linhas.length, banco.chamadas], [Array(2).fill([200, { cancelado: false }]), 8, []], "código ou telefone que não confere: a mesma resposta, e nada muda");
  let certas = 0;
  for (let volta = 0; volta < 20; volta++) {
    preparar();
    await Promise.all([cancelar(0), chamar(instancia().excluir, { staffToken: "x", confirmar: true, telefone: TEL(0) }), cancelar(1)]);
    if (confirmadas() === 5 && new Set(banco.chamadas).size === 2 && banco.chamadas.length === 2) certas++;
  }
  eq(certas, 20, "cancelamento e exclusão de dados da mesma pessoa, juntos com outro cancelamento, 20 vezes: duas vagas, duas pessoas chamadas");


  console.log("== exclusão dos dados de quem tem mais de uma vaga ==");
  const excluir = () => chamar(instancia().excluir, { staffToken: "x", confirmar: true, telefone: TEL(0) });
  const comTresLinhas = (opcoes) => { preparar(opcoes); for (const i of [1, 5]) banco.linhas[i].telefone = hashes[0]; }; // duas vagas confirmadas e um lugar na lista de espera
  comTresLinhas();
  eq([(await excluir()).body, banco.chamadas, confirmadas()], [{ inscricoesExcluidas: 3, pedidosExcluidos: 0, promovidos: 2 }, [7, 8], 5], "duas vagas abertas: duas pessoas chamadas, na ordem");
  comTresLinhas({ espera: 2 });
  eq([(await excluir()).body.promovidos, banco.chamadas], [1, [7]], "duas vagas e uma pessoa esperando: só ela é chamada");
  comTresLinhas();
  filaFora = true;
  const semFila = await excluir();
  filaFora = false;
  eq([semFila.status, semFila.body, banco.linhas.some((l) => l.telefone === hashes[0])], [200, { inscricoesExcluidas: 3, pedidosExcluidos: 0, promovidos: 0 }, false], "a lista de espera não responde: os dados são excluídos do mesmo jeito");

  console.log("== junto com inscrições novas ==");
  let passou = 0;
  for (let volta = 0; volta < 20; volta++) {
    preparar();
    const inscrever = () => instancia().vagas.gravarInscricoesComTrava({
      directus: (caminho, init) => fetch(`http://directus.mentira${caminho}`, init), eventoId: 9,
      montar: (e) => ({ registros: [{ evento: 9, aguardando_vaga: e.confirmados >= 5 }], confirmadosNovos: e.confirmados < 5 ? 1 : 0, usosNovos: 0 }),
    });
    await Promise.all([cancelar(0), inscrever(), cancelar(1), inscrever(), cancelar(0), inscrever()]);
    if (confirmadas() !== 5) passou++;
  }
  eq(passou, 0, "cancelamentos e inscrições ao mesmo tempo, 20 vezes: as vagas terminam cheias, nunca acima do número");

  console.log("== a página ==");
  const pagina = fs.readFileSync(path.join(__dirname, "../../src/pages/cancelar-inscricao/[slug].astro"), "utf8");
  eq(/dados\?\.erro \?\? "Código ou telefone não conferem, ou a inscrição já foi cancelada\./.test(pagina), true, "mostra o aviso que o servidor mandou, e quem tenta de novo lê que a inscrição já pode ter sido cancelada");

  clearInterval(manterVivo);
  console.log(falhas ? `${falhas} FALHA(S) em ${total}` : `cancelamento e lista de espera: ${total}/${total} verificações ok`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
