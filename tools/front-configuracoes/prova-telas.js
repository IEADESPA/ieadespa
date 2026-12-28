// prova-telas.js — as telas dos vínculos de família até o 2º grau (#245, rodada 41, aprovada em 22/12/2026), a 1280, 360, 390 e 412 px, com o
// equipamento da Estrutura (tools/front-estrutura/equipamento.js: a casca de app/, o build de app/svelte, a CSP final e o Edge com --disable-gpu).
// Só dados de mentira; os nomes e os números da lista são os do desenho, para o par aprovado × construído.
//   PUPPETEER_CORE=<pasta do puppeteer-core> FOTOS=<pasta> node tools/front-configuracoes/prova-telas.js     (LISTA=1 mostra cada caso)
"use strict";
const { ok, abrir, visivel, clicar, semRolagemLado, foto, rodar, pausa, calmo } = require("../front-estrutura/equipamento.js");
const membros = require("../front-membros/dados-celular.js");

const VINCULOS = [["CONJUGE", "Cônjuge de", null, null, 1204], ["PAI_FILHO", "Pai ou mãe de", "Filho(a) de", 1, 2310], ["SOGRO_GENRO_NORA", "Sogro(a) de", "Genro ou nora de", 1, 88],
  ["PADRASTO_ENTEADO", "Padrasto ou madrasta de", "Enteado(a) de", 1, 61], ["IRMAO", "Irmão ou irmã de", null, 2, 640], ["AVO_NETO", "Avô ou avó de", "Neto(a) de", 2, 312],
  ["CUNHADO", "Cunhado(a) de", null, 2, 74], ["AVO_CONJUGE", "Avô ou avó do cônjuge de", "Cônjuge do neto(a) de", 2, 9]];
const TIPOS = VINCULOS.map(([codigo, umLado, outroLado, grau, ligacoes], i) => ({ tipoVinculoId: i + 1, codigo, umLado, outroLado, grau, ligacoes }));
const parente = (vinculoId, outraPessoaId, outraPessoaNome, tipoCodigo, rotulo, parentesco, grau) => ({ vinculoId, outraPessoaId, outraPessoaNome, tipoCodigo, rotulo, parentesco, grau, responsavelLegal: false });
const PARENTES = [parente(1, 4102, "Pedro Alencar Teste", "AVO_NETO", "Neto(a) de", "neto dela", 2), parente(2, 4103, "Sônia Alencar Teste", "PAI_FILHO", "Filho(a) de", "filha dela", 1),
  parente(3, 4104, "Gerson Brito Teste", "CUNHADO", "Cunhado(a) de", "cunhado dela", 2), parente(4, 4105, "Osmar Alencar Teste", "CONJUGE", "Cônjuge de", "cônjuge dela", null),
  parente(5, 4106, "Noé Alencar Teste", "PAI_FILHO", "Pai ou mãe de / Filho(a) de", "pai/mãe ou filho(a)", 1)];

function responder(estado, metodo, u, corpo) {
  const p = u.pathname.replace(/^\/api/, "");
  const json = (c, status = 200) => { estado.pedidos.push({ metodo, caminho: p, corpo }); return { status, corpo: c }; };
  if (p === "/vinculos-tipos" && estado.nivel !== "geral") return json({ sucesso: false, mensagem: "Só a Secretaria Geral." }, 403);   // como o servidor (o e2e-245)
  if (p === "/vinculos-tipos") return estado.falha ? json({ sucesso: false, mensagem: "O sistema não respondeu. Tente de novo." }, 500) : json({ sucesso: true, tipos: TIPOS });
  if (p === "/vinculos-familiares" && metodo === "GET") return json(PARENTES);
  if (p === "/vinculos-familiares" && metodo === "POST") return json({ sucesso: true, vinculoId: 9 }, 201);
  if (p === "/catalogos/tiposVinculoFamiliar") return json(TIPOS.map((t) => ({ tipoVinculoId: t.tipoVinculoId, codigo: t.codigo, rotuloDireto: t.umLado, rotuloInverso: t.outroLado, ativo: true })));
  if (p === "/casamentos" && metodo === "GET") return json([]);
  const r = membros.responder(estado, metodo, u, corpo);
  return r && r.texto === undefined ? r : null;
}
const entrar = (nivel, largura, extra = {}) => abrir(nivel, largura, { extra: { ...membros.novoEstado(), ...extra }, responder, pelosCartoes: true });
const texto = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e && e.offsetParent !== null ? e.innerText.replace(/\s+/g, " ").trim() : ""; }, sel);
// o que sai da borda da tela e o texto que some em reticências
const cortes = (page, raiz) => page.evaluate((sel) => {
  const w = document.documentElement.clientWidth, achados = [];
  for (const el of document.querySelectorAll(`${sel} *`)) {
    const r = el.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2 || !el.getClientRects().length) continue;
    if (r.right > w + 1 || r.left < -1) achados.push(`fora: ${el.textContent.trim().slice(0, 30)}`);
    if (getComputedStyle(el).textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) achados.push(`reticências: ${el.textContent.trim().slice(0, 40)}`);
  }
  return achados.slice(0, 6);
}, raiz);
async function acabar(s, rotulo, raiz) {
  ok(await semRolagemLado(s.page), `${rotulo}: nenhuma rolagem para o lado`);
  const c = await cortes(s.page, raiz);
  ok(!c.length, `${rotulo}: nada cortado`, c);
  ok(!s.erros.length, `${rotulo}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

async function aLista(largura) {
  const cel = largura < 700, rot = `a lista, ${largura}`;
  const s = await entrar("geral", largura);
  ok(await clicar(s.page, ".card-modulo", "~Configurações"), `${rot}: a Geral tem o cartão Configurações`);
  await s.page.waitForSelector(".sv.configuracoes li, .sv.configuracoes td", { timeout: 15000 }).catch(() => null);
  await calmo(s.page); await pausa(400);
  const linhas = await s.page.evaluate((c) => [...document.querySelectorAll(c ? ".configuracoes .duas > :first-child li" : ".configuracoes tbody tr")].map((l) => l.innerText.replace(/\s+/g, " ").trim()), cel);
  const nome = (g) => (g === null ? "casal" : `${g}º grau`);
  const esperado = TIPOS.map((t) => (cel ? `${t.umLado} ${t.outroLado || "igual dos dois lados"} · ${t.ligacoes.toLocaleString("pt-BR")} ligações ${nome(t.grau)}`
    : `${t.umLado} ${t.outroLado || "igual"} ${nome(t.grau)} ${t.ligacoes.toLocaleString("pt-BR")}`));
  ok(JSON.stringify(linhas) === JSON.stringify(esperado), `${rot}: as 8 linhas, com os dois lados, o grau e as ligações`, linhas);
  const tela = await texto(s.page, "#configuracoesRaiz");
  for (const t of ["Como fica na ficha", "neto dela", "Para que serve o grau:", "Tio, sobrinho e primo passam do 2º grau: não entram agora."]) ok(tela.includes(t), `${rot}: "${t}"`);
  if (!cel) {
    ok(tela.includes("como uma pessoa é parente da outra, até o 2º grau") && await s.page.evaluate(() => document.getElementById("configuracoesMenuRaiz").textContent.includes("Vínculos de família")), `${rot}: o título e o menu`);
  }
  const altas = cel ? [] : await s.page.evaluate(() => [...document.querySelectorAll(".configuracoes tbody tr")].filter((l) => l.getBoundingClientRect().height > 46).map((l) => l.innerText));
  ok(!altas.length, `${rot}: cada vínculo numa linha só`, altas);
  await foto(s, "construido-lista");
  await acabar(s, rot, ".sv.configuracoes");
}
async function semLista(largura) {
  const s = await entrar("geral", largura, { falha: true });
  await clicar(s.page, ".card-modulo", "~Configurações");
  await pausa(500);
  ok((await texto(s.page, "#configuracoesRaiz")).includes("O sistema não respondeu"), `a falha, ${largura}: o recado aparece na tela`);
  s.estado.falha = false;
  await clicar(s.page, "#configuracoesRaiz button", "Tentar");
  ok((await texto(s.page, "#configuracoesRaiz")).includes("Avô ou avó de"), `a falha, ${largura}: o "tentar de novo" traz a lista`);
  await s.ctx.close();
}
async function quemNaoEGeral(largura) {
  for (const nivel of ["local", "area"]) {
    const s = await entrar(nivel, largura);
    ok(await visivel(s.page, ".card-modulo", "~"), `${nivel}, ${largura}: os cartões abriram`);
    ok(!(await visivel(s.page, ".card-modulo", "~Configurações")), `${nivel}, ${largura}: sem o cartão Configurações`);
    await s.page.evaluate(() => { try { entrarModulo("configuracoes"); } catch (e) { } });
    await pausa(300); await calmo(s.page);
    ok(!(await texto(s.page, "#configuracoesRaiz")).includes("Pai ou mãe de"), `${nivel}, ${largura}: forçada a entrada, a lista não aparece`);
    await s.ctx.close();
  }
}
async function aFicha(largura) {
  const rot = `a ficha, ${largura}`;
  const s = await entrar("geral", largura);
  await s.page.evaluate(() => entrarModulo("membresia"));
  await calmo(s.page);
  await s.page.evaluate(() => abrirMembrosCasca({ tela: "ficha", id: 4101, secao: "familia" }));
  await s.page.waitForSelector("ul.parentes li", { timeout: 15000 }).catch(() => null);
  await calmo(s.page);
  const linhas = await s.page.evaluate(() => [...document.querySelectorAll("ul.parentes li")].map((l) => l.innerText.replace(/\s+/g, " ").trim().toLowerCase()));
  const esperado = [["neto dela", "2º grau"], ["filha dela", "1º grau"], ["cunhado dela", "2º grau"], ["cônjuge dela", "casal"], ["pai/mãe ou filho(a)", "1º grau"]];
  ok(linhas.length === 5 && esperado.every((e, i) => e.every((t) => linhas[i].includes(t))), `${rot}: o parentesco e o grau de cada um`, linhas);
  await s.page.evaluate(() => document.querySelector("ul.parentes").scrollIntoView({ block: "center" }));
  await pausa(200);
  await foto(s, "construido-ficha");
  // ligar: as opções têm nome, e a tela diz de quem é o rótulo
  const campo = await s.page.evaluateHandle(() => [...document.querySelectorAll(".acao input")].find((x) => x.offsetParent !== null));
  await campo.asElement().type("Bruno");
  await pausa(900); await calmo(s.page);
  await clicar(s.page, ".acao button", "~Bruno Teste Lima");
  await clicar(s.page, ".acao button", "Qual é o vínculo");
  const acao = await s.page.evaluate(() => [...document.querySelectorAll(".acao")].find((x) => x.offsetParent !== null).innerText.replace(/\s+/g, " "));
  ok(TIPOS.every((t) => acao.includes(t.umLado)) && acao.includes("O que essa pessoa é de quem está nesta ficha?"), `${rot}: ligar mostra as 8 opções com nome e como escolher`, acao);
  await foto(s, "construido-ligar");
  await clicar(s.page, ".acao [role=option]", "Avô ou avó de");
  await clicar(s.page, ".acao button", "Ligar à ficha");
  const pedido = s.estado.pedidos.find((p) => p.caminho === "/vinculos-familiares" && p.metodo === "POST");
  ok(pedido && pedido.corpo.membroId === 4101 && pedido.corpo.membroParenteId === 4102 && pedido.corpo.tipoVinculoId === 6, `${rot}: vai a pessoa da ficha, a outra e o vínculo`, pedido);
  const c = await s.page.evaluate(() => [...document.querySelectorAll("ul.parentes *")].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).length);
  ok(c === 0 && (await semRolagemLado(s.page)), `${rot}: nada sai da tela`);
  ok(!s.erros.length, `${rot}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}

rodar("Os vínculos de família (#245)", { lista: [aLista], falha: [semLista], outros: [quemNaoEGeral], ficha: [aFicha] },
  async () => { await aLista(1280); await semLista(1280); await quemNaoEGeral(1280); await aFicha(1280); });
