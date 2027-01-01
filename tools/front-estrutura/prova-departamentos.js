// prova-departamentos.js — os departamentos e as secretarias (#244, rodada 41, aprovada em 22/12/2026), a 1280, 360, 390 e 412 px: em Configurações, a lista e o
// "Criar outro"; na Estrutura, quem lidera, na Geral, na área e na congregação. O equipamento é o da pasta. Só dados de mentira: os nomes e os números são os do
// desenho, para o par aprovado × construído (as idades, as da resposta dele: Mocidade até 30, Senhoras e Homens de 31 em diante).
//   PUPPETEER_CORE=<pasta do puppeteer-core> FOTOS=<pasta> node tools/front-estrutura/prova-departamentos.js     (LISTA=1 mostra cada caso; SO=lista,criar,...)
"use strict";
const { ok, abrir, limpo, visivel, clicar, semRolagemLado, foto, rodar, pausa, calmo } = require("./equipamento.js");
const base = require("./dados-telas.js");

const DEPS = [["União de Crianças", "UCADESPA", "Crianças", "até 11 anos", 812, "Noemi Salles", "Crianças"], ["União de Mocidade", "UMADESPA", "Mocidade", "de 12 a 30 anos", 1046, "Calebe Rios", "Jovens"],
  ["União de Senhoras", "USADESPA", "Senhoras", "mulheres, de 31 anos em diante", 1388, "Lídia Torres", "Senhoras"], ["União de Homens", "UHADESPA", "Homens", "homens, de 31 anos em diante", 702, "Pb. Paulo Amaral", "Homens"],
  ["Missões", "SEMIADESPA", "Missões", "os missionários e os campos", 94, "Ev. Rui Magalhães", "Pessoas"], ["Ação Social", "Ação da Fé", "Ação Social", "cestas, visitas e doações", 61, "Marta Aguiar", "Pessoas"],
  ["Escola Bíblica Dominical", "EBD", "EBD", "as classes e as revistas", 173, "Inês Cardoso", "Pessoas"], ["Secretaria da Família", "Família", "Família", "noivos, casais, pais e filhos", 48, "Pr. Elton Dias", "Pessoas"]]
  .map(([nome, sigla, curto, quem, pessoas, lider, gente], i) => ({ id: i + 1, nome, sigla, curto, quem, pessoas, lider, gente, tipo: i < 4 ? "DEPARTAMENTO" : "SECRETARIA_ADJUNTA" }));
const chefe = (d, alcance) => `${d.sigla === "EBD" ? "Superintendente" : "Líder"} ${alcance}`;
const curta = (d) => ({ id: d.id, nome: d.nome, curto: d.curto, tipo: d.tipo });
let mandato = 500;
const lideranca = (d, alcance, nome, pode = true, extra = {}) => ({ cargoId: 100 + d.id, cargo: chefe(d, alcance), cargoNome: `${chefe(d, alcance)} da ${d.sigla}`, acao: !pode ? null : nome ? "TROCAR" : "POR",
  lider: nome ? { mandatoId: ++mandato, nome, inicio: "2026-01-01", fim: "2026-12-31", comecou: true, ...extra } : null });

const LOCAL = ["Rute Alencar", "Lucas Ferreira", "Josefa Bento", "", "Moisés Lira", "Tereza Melo", "Pb. Ivo Gomes", "Pb. Ivo Gomes"], GENTE_LOCAL = [21, 38, 34, 22, 4, 6, 9, 3];
const AREA2 = [["Vila Nova", "Lucas Ferreira", 38], ["Cidade Jardim", "Bruna Lins", 24], ["Monte Sião", "", 17], ["Bela Vista", "Davi Moura", 20], ["Jardim Ipê", "Rebeca Sá", 15], ["Nova Esperança", "Ítalo Nunes", 19],
  ["Primavera", "", 14], ["Betel", "Joel Freitas", 12], ["Recanto", "Sara Couto", 11], ["Novo Brasil", "", 10], ["Esplanada", "Abner Paz", 9], ["Filadélfia", "Lia Mendes", 7]];
const AREAS = [["Jônatas Reis", 7, 8], ["Priscila Neves", 9, 12], ["Tiago Brandão", 4, 5], ["", 3, 5], ["Samara Dias", 5, 6], ["Ester Pontes", 4, 4], ["Gabriel Luz", 3, 3], ["", 0, 2]];

function porNivel(estado, q) {
  const d = DEPS.find((x) => x.id === Number(q.get("departamento") || 2)), pil = DEPS.map(curta), dep = { ...curta(d), sigla: d.sigla, gente: d.gente, quem: d.quem }, hoje = "2026-10-04";
  if (estado.nivel === "local") {
    const nomes = estado.longos ? ["Maria Aparecida dos Santos Albuquerque Figueiredo", "Pb. Francisco de Assis Nascimento Vasconcelos", "Raimunda Nonata da Conceição Evangelista", "", ...LOCAL.slice(4)] : LOCAL;
    return { nivel: "local", hoje, lugar: { id: 7, nome: "Vila Nova" }, lugares: estado.duas ? [{ id: 7, nome: "Vila Nova" }, { id: 9, nome: "Monte Sião" }] : [{ id: 7, nome: "Vila Nova" }],
      linhas: DEPS.map((x, i) => ({ ...curta(x), pessoas: GENTE_LOCAL[i], ...lideranca(x, "local", nomes[i], !estado.soVe) })) };
  }
  if (estado.nivel === "area" || q.get("area")) {
    return { nivel: "area", hoje, pilulas: pil, departamento: dep, pessoas: 196, area: { id: 2, nome: "Área 2" }, lider: lideranca(d, "de área", "Priscila Neves"),
      linhas: AREA2.map(([nome, lider, pessoas], i) => ({ id: 20 + i, nome, pessoas, ...lideranca(d, "local", lider, estado.nivel === "geral" || !lider) })) };
  }
  return { nivel: "geral", hoje, pilulas: pil, departamento: dep, pessoas: d.pessoas, comLider: 35, congregacoes: 45, lider: lideranca(d, "geral", d.lider),
    linhas: AREAS.map(([nome, comLider, congregacoes], i) => ({ id: i + 1, nome: `Área ${i + 1}`, comLider, congregacoes, ...lideranca(d, "de área", nome) })) };
}
function responder(estado, metodo, u, corpo) {
  const p = u.pathname.replace(/^\/api/, ""), json = (c, status = 200) => { estado.pedidos.push({ metodo, caminho: p, busca: decodeURIComponent(u.search), corpo }); return { status, corpo: c }; };
  if (p === "/departamentos-igreja") {
    const criado = { id: 9, nome: "União de Adolescentes", sigla: "União de Adolescentes", curto: "União de Adolescentes", tipo: "DEPARTAMENTO", quem: "de 12 a 17 anos", pessoas: 268, lider: null, cargo: "Líder geral", podeExcluir: true };
    return json({ sucesso: true, departamentos: [...DEPS.map((d) => ({ ...curta(d), sigla: d.sigla, quem: d.quem, pessoas: d.pessoas, lider: d.lider, cargo: chefe(d, "geral"), podeExcluir: false })), ...(estado.criado ? [criado] : [])] });
  }
  if (p === "/departamentos-igreja/previa") {
    if (u.searchParams.get("de") === "15") return json({ sucesso: true, recusa: "Essa idade não dá: União de Mocidade é de 12 a 30 anos e ficaria sem ninguém ou partida em dois pedaços. Escolha uma idade no começo ou no fim da faixa dela." });
    return json({ sucesso: true, choques: [{ nome: "União de Mocidade", curto: "Mocidade", faixa: "de 12 a 17 anos", saem: 268, fica: "de 18 a 30 anos" }], semDepartamento: 0, total: 268 });
  }
  if (p === "/departamentos-igreja/criar") {
    if (/casais/i.test(corpo.nome)) return json({ sucesso: false, mensagem: "Casais, coral, louvor, banda e coreografia são \"Equipes\", não departamento nem secretaria." }, 400);
    estado.criado = true; return json({ sucesso: true, id: 9, nome: corpo.nome, passaram: 268 }, 201);
  }
  if (p === "/departamentos-igreja/previa-excluir/9") return json({ sucesso: true, nome: "União de Adolescentes", tipo: "DEPARTAMENTO", total: 268, semDepartamento: 3,
    destinos: [{ nome: "União de Crianças", curto: "Crianças", pessoas: 4 }, { nome: "União de Mocidade", curto: "Mocidade", pessoas: 261 }], voltam: [{ nome: "União de Mocidade", curto: "Mocidade", fica: "de 12 a 30 anos" }] });
  if (p === "/departamentos-igreja/excluir/9") {
    if (String(corpo.porQue || "").length < 10) return json({ sucesso: false, mensagem: "Escreva por que excluir, com 10 a 500 letras (fica guardado)." }, 400);
    estado.criado = false; return json({ sucesso: true, nome: "União de Adolescentes", voltaram: 268 });
  }
  if (p === "/vinculos-tipos") return json({ sucesso: true, tipos: [] });   // a primeira tela de Configurações
  if (p === "/estrutura/departamentos") return estado.falha ? json({ sucesso: false, mensagem: "Não encontrado." }, 404) : json({ sucesso: true, ...porNivel(estado, u.searchParams) });
  return base.responder(estado, metodo, u, corpo);
}

const entrar = (nivel, largura, extra = {}) => abrir(nivel, largura, { extra, responder, pelosCartoes: true });
const texto = (page, raiz) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, " ").trim() : ""; }, raiz);
const CONF = ".sv.configuracoes", EST = ".sv.estrutura";
const topo = (page) => page.evaluate(() => document.getElementById("tituloModulo").innerText.trim());
async function acabar(s, rot, raiz) {
  ok(await semRolagemLado(s.page), `${rot}: nenhuma rolagem para o lado`);
  const c = await s.page.evaluate((sel) => {
    const w = document.documentElement.clientWidth, achados = [], rola = (el) => { for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; return false; };
    for (const el of document.querySelectorAll(`${sel} *`)) {
      const r = el.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2 || !el.getClientRects().length) continue;
      if ((r.right > w + 1 || r.left < -1) && !rola(el)) achados.push(`fora: ${el.textContent.trim().slice(0, 30)}`);
      if (getComputedStyle(el).textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) achados.push(`reticências: ${el.textContent.trim().slice(0, 40)}`);
      if (el.tagName === "TD" && el.scrollWidth > el.clientWidth + 1) achados.push(`célula: ${el.textContent.trim().slice(0, 40)}`);
    }
    return achados.slice(0, 6);
  }, raiz);
  ok(!c.length, `${rot}: nada cortado`, c);
  ok(!s.erros.length, `${rot}: nenhum erro de script`, s.erros);
  await s.ctx.close();
}
const tem = (t, rot, ...frases) => { for (const f of frases) ok(t.includes(f), `${rot}: "${f}"`, t.slice(0, 500)); };
async function abrirLista(s) {
  await clicar(s.page, ".card-modulo", "~Configurações");
  await s.page.waitForSelector(CONF, { timeout: 15000 }).catch(() => null);
  const achou = await s.page.evaluate(() => { const b = [...document.querySelectorAll("#configuracoesMenuRaiz button.item")].find((x) => x.textContent.includes("Departamentos")); if (b) b.click(); return !!b; });
  await calmo(s.page); await pausa(500);
  return achou;
}
// a Estrutura na tela dos departamentos, pelo menu (na congregação e na área) ou pelo "Abrir ›" da lista (na Geral)
async function abrirNaEstrutura(s) {
  await s.page.evaluate(() => entrarModulo("territorio"));
  await s.page.waitForSelector(`${EST} .painel`, { timeout: 15000 }).catch(() => null);
  const achou = await s.page.evaluate(async () => {
    const t = (x) => (x.textContent || "").replace(/\s+/g, " ").trim(), espera = () => new Promise((r) => setTimeout(r, 60));
    const cab = [...document.querySelectorAll("#estruturaMenuRaiz button.cab")].find((x) => t(x).startsWith("Quem serve"));
    if (cab && cab.getAttribute("aria-expanded") === "false") { cab.click(); await espera(); }
    const b = [...document.querySelectorAll("#estruturaMenuRaiz button.item")].find((x) => t(x).startsWith("Departamentos"));
    if (b) b.click(); return !!b;
  });
  await calmo(s.page); await pausa(500);
  return achou;
}

async function aLista(largura) {
  const cel = largura < 700, rot = `a lista, ${largura}`, s = await entrar("geral", largura);
  ok(await abrirLista(s), `${rot}: o menu tem "Departamentos"`);
  const t = await texto(s.page, CONF);
  for (const d of DEPS) tem(t, rot, d.nome, d.quem, d.pessoas.toLocaleString("pt-BR"));
  if (cel) tem(t, rot, "Departamentos · por idade", "Secretarias · por serviço", "Criar outro (pede o porquê)", "Estes 8 são da Igreja: não se excluem. Coral, casais e bandas ficam em “Equipes”.");
  else {
    tem(t, rot, "Departamentos e secretarias", "departamento cuida de pessoas, pela idade · secretaria cuida de um serviço", "Os 4 departamentos", "As 4 secretarias", "Quem é dele", "O que ela faz", "Quem lidera na Geral", "Calebe Rios Líder geral",
      "Inês Cardoso Superintendente geral", "União de Mocidade · UMADESPA", "Estes 8 são da Igreja: muda-se o nome e quem lidera, mas não se excluem.");
    const altas = await s.page.evaluate((c) => [...document.querySelectorAll(`${c} tbody tr`)].filter((l) => l.getBoundingClientRect().height > 48).map((l) => l.innerText), CONF);
    ok(!altas.length, `${rot}: cada um numa linha só`, altas);
  }
  ok(!/sugestão|Excluir/.test(t), `${rot}: sem "sugestão" e sem "Excluir" nos 8`);
  await foto(s, "construido-lista");
  // o "Abrir ›" leva à Estrutura, já no departamento; o "Voltar" traz de volta à lista
  await clicar(s.page, cel ? `${CONF} li button` : `${CONF} tbody tr:nth-child(3) button`, cel ? "União de Senhoras" : "Abrir");
  await s.page.waitForSelector(`${EST} .deps`, { timeout: 15000 }).catch(() => null); await calmo(s.page);
  ok(s.estado.pedidos.some((p) => p.caminho === "/estrutura/departamentos" && p.busca === "?departamento=3"), `${rot}: "Abrir ›" abre as Senhoras na Estrutura`, s.estado.pedidos.slice(-3));
  if (!cel) ok(await clicar(s.page, `${EST} button`, "Voltar"), `${rot}: a ficha tem o Voltar`);
  else await s.page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent !== null && /voltar/i.test(x.getAttribute("aria-label") || "")); if (b) b.click(); });
  await pausa(400); await calmo(s.page);
  ok((await texto(s.page, CONF)).includes("União de Senhoras"), `${rot}: o Voltar traz à lista`);
  await acabar(s, rot, CONF);
}
async function criar(largura) {
  const cel = largura < 700, rot = `criar outro, ${largura}`, s = await entrar("geral", largura);
  await abrirLista(s);
  ok(await clicar(s.page, `${CONF} button`, "Criar outro"), `${rot}: o botão abre a tela`);
  await s.page.type("#depNome", "União de Adolescentes"); await s.page.type("#depDe", "12"); await s.page.type("#depAte", "17");
  await s.page.type("#depPorQue", "Os adolescentes somem no meio dos jovens. Já temos 9 congregações com reunião só deles.");
  await pausa(700); await calmo(s.page);
  let t = await texto(s.page, CONF);
  tem(t, rot, "De 12 a 17 anos já é da Mocidade.", ...(cel ? ["268 pessoas mudariam de departamento.", "Departamento é sempre por idade. Para casais, coral ou banda, use “Equipes”."]
    : ["Se criar, 268 pessoas saem da União de Mocidade e passam para o novo. A Mocidade fica de 18 a 30 anos.", "Criar outro departamento ou secretaria", "só a Secretaria Geral · 04/10/2026", "“Departamento de casais”?", "fica guardado",
      "Se for secretaria, no lugar da idade o sistema pergunta: “Que serviço ela vai fazer?”"]),
  "O que acontece se criar", "Cada pessoa vai para o departamento da idade dela. Ninguém fica em dois.", "No Financeiro, ele ganha o centro de custo dele, com saldo zero.", "O porquê fica guardado, com a data e quem criou.", "Criou por engano? Enquanto não tiver líder nem relatório, dá para excluir, e as pessoas voltam.");
  ok(await s.page.evaluate(() => !!document.getElementById("depQuem").offsetParent), `${rot}: "Para quem" aparece`);
  await s.page.evaluate(() => { document.activeElement.blur(); document.querySelector(".conteudo").scrollTop = 0; });
  await foto(s, "construido-novo");
  if (cel) { await s.page.evaluate(() => { [...document.querySelectorAll(".sv.configuracoes .aviso")][0].scrollIntoView({ block: "center" }); }); await pausa(150); await foto(s, "construido-novo-fim"); }
  // a idade no meio da faixa: a recusa, e o botão desliga
  await s.page.evaluate(() => { const e = document.getElementById("depDe"); e.value = "15"; e.dispatchEvent(new Event("input", { bubbles: true })); });
  await pausa(700); await calmo(s.page);
  ok((await texto(s.page, CONF)).includes("ficaria sem ninguém ou partida em dois") && await s.page.evaluate((c) => [...document.querySelectorAll(`${c} button`)].find((b) => b.textContent.includes("Criar o departamento")).disabled, CONF), `${rot}: a idade no meio da faixa é recusada`);
  // a secretaria troca a idade pelo serviço
  await clicar(s.page, `${CONF} button`, "Secretaria");
  t = await texto(s.page, CONF);
  ok(t.includes("Que serviço ela vai fazer?") && t.includes("Criar a secretaria") && !t.includes("De (anos)"), `${rot}: a secretaria pergunta o serviço`, t);
  await foto(s, "construido-novo-secretaria");
  await clicar(s.page, `${CONF} button`, "Departamento");
  await s.page.evaluate(() => { for (const [i, v] of [["depDe", "12"], ["depNome", "Departamento de casais"]]) { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); } });
  await pausa(600);
  await clicar(s.page, `${CONF} button`, "Criar o departamento");
  ok((await texto(s.page, CONF)).includes("são \"Equipes\""), `${rot}: a recusa do servidor aparece na tela`);
  await s.page.evaluate(() => { const e = document.getElementById("depNome"); e.value = "União de Adolescentes"; e.dispatchEvent(new Event("input", { bubbles: true })); });
  await clicar(s.page, `${CONF} button`, "Criar o departamento");
  await pausa(400);
  const p = s.estado.pedidos.filter((x) => x.caminho === "/departamentos-igreja/criar").at(-1);
  ok(p && p.corpo.tipo === "DEPARTAMENTO" && p.corpo.de === "12" && p.corpo.ate === "17" && p.corpo.paraQuem === "TODOS" && /adolescentes/.test(p.corpo.porQue), `${rot}: vai o nome, a idade e o porquê`, p);
  t = await texto(s.page, CONF);
  ok(t.includes("União de Adolescentes") && t.includes("Excluir"), `${rot}: volta à lista, com o novo e o Excluir`, t.slice(0, 300));
  await foto(s, "construido-lista-com-novo");
  await clicar(s.page, `${CONF} button`, "Excluir");
  await pausa(300); await calmo(s.page);
  t = await texto(s.page, CONF);
  tem(t, rot, "Excluir União de Adolescentes", "União de Crianças", "4 pessoas", "União de Mocidade volta a ser de 12 a 30 anos 261 pessoas", "Sem departamento falta a data de nascimento ou o sexo na ficha 3 pessoas",
    "Cada pessoa volta para o departamento da idade dela.", "O centro de custo dele sai do Financeiro.", "O porquê fica guardado, com a data e quem excluiu.");
  await foto(s, "construido-excluir");
  await clicar(s.page, `${CONF} button`, "Excluir e devolver as pessoas"); await pausa(300);
  ok(s.estado.criado && (await texto(s.page, CONF)).includes("Escreva por que excluir"), `${rot}: sem o porquê, não exclui e diz`);
  await s.page.type("#depPorQueExcluir", "Foi criado por engano, de mentira.");
  await clicar(s.page, `${CONF} button`, "Excluir e devolver as pessoas"); await pausa(400);
  t = await texto(s.page, CONF);
  ok(!s.estado.criado && t.includes("União de Mocidade") && !t.includes("União de Adolescentes"), `${rot}: exclui e volta à lista, sem ele`, t.slice(0, 300));
  await acabar(s, rot, CONF);
}
async function aGeral(largura) {
  const cel = largura < 700, rot = `a Geral, ${largura}`, s = await entrar("geral", largura);
  ok(await abrirNaEstrutura(s), `${rot}: o menu "Quem serve" tem Departamentos`);
  let t = await texto(s.page, EST);
  tem(t, rot, "UMADESPA · de 12 a 30 anos · 1.046 pessoas · 35 de 45 congregações com líder local", "Líder geral", "Calebe Rios", "desde 01/01/2026 · até 31/12/2026", "Como se chama cada cargo", "Superintendente local, de área e geral",
    "A Secretaria Geral põe qualquer líder, em qualquer área e congregação");
  if (cel) tem(t, rot, "Líderes de área", "Ver as 8 ›", "Área 1 · Jônatas Reis", "7 de 8 congregações com líder local", "Área 4 · sem líder", "Pôr ›");
  else tem(t, rot, "Área 1 Jônatas Reis 7 de 8 Trocar ›", "Área 4 sem líder 3 de 5 Pôr ›", "Área 8 sem líder 0 de 2 Pôr ›", "Voltar");
  ok(/União de Mocidade/.test(cel ? await topo(s.page) : t), `${rot}: o nome do departamento no alto`, await topo(s.page));
  await foto(s, "construido-ficha");
  if (cel) { await clicar(s.page, `${EST} button`, "Ver as 8 ›"); ok((await texto(s.page, EST)).includes("Área 8 · sem líder"), `${rot}: "Ver as 8 ›" abre todas`); }
  // pôr quem falta: o formulário de sempre, com o cargo da área
  await clicar(s.page, `${EST} button`, "Pôr ›"); await pausa(300);
  t = await texto(s.page, EST);
  ok(/líder de área da UMADESPA da Área 4/i.test(t), `${rot}: "Pôr ›" abre o cargo da Área 4`, t.slice(0, 300));
  await clicar(s.page, `${EST} button`, "Cancelar");
  if (cel) await s.page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent !== null && /voltar/i.test(x.getAttribute("aria-label") || "")); if (b && !document.querySelector(".sv.estrutura .deps")) b.click(); });
  await pausa(300); await calmo(s.page);
  // a área aberta pela Geral
  await clicar(s.page, `${EST} button`, "Área 2"); await pausa(300); await calmo(s.page);
  ok((await texto(s.page, EST)).includes("Cidade Jardim") && s.estado.pedidos.some((p) => p.caminho === "/estrutura/departamentos" && p.busca === "?departamento=2&area=2"), `${rot}: a área abre as congregações dela`, s.estado.pedidos.slice(-2));
  await acabar(s, rot, EST);
}
async function aArea(largura) {
  const cel = largura < 700, rot = `a área, ${largura}`, s = await entrar("area", largura);
  ok(await abrirNaEstrutura(s), `${rot}: o menu tem Departamentos`);
  let t = await texto(s.page, EST);
  tem(t, rot, "Crianças", "Mocidade", "Senhoras", "Homens", "Missões", "Ação Social", "EBD", "Família", "Líder de área", "Priscila Neves", "desde 01/01/2026 · 196 jovens na área", "O pastor da área põe o líder de área.");
  if (cel) {
    tem(t, rot, "Líderes locais · 9 de 12", "sem líder local", "Ver as 12 ›");
    ok(!t.includes("Filadélfia"), `${rot}: de início, 9`);
  } else tem(t, rot, "Departamentos da Área 2", "12 congregações · União de Mocidade", "Congregação Líder local Jovens", "Vila Nova Lucas Ferreira 38", "Monte Sião sem líder 17 Pôr ›");
  await foto(s, "construido-area");
  if (cel) { await clicar(s.page, `${EST} button`, "Ver as 12 ›"); ok((await texto(s.page, EST)).includes("Filadélfia"), `${rot}: "Ver as 12 ›" abre todas`); }
  await clicar(s.page, `${EST} nav button`, "Homens"); await pausa(300);
  ok(s.estado.pedidos.some((p) => p.caminho === "/estrutura/departamentos" && p.busca.includes("departamento=4")), `${rot}: a pílula troca o departamento`);
  await clicar(s.page, `${EST} button`, "Trocar ›"); await pausa(300);
  ok(s.estado.pedidos.some((p) => /^\/estrutura\/tirar\/\d+$/.test(p.caminho)), `${rot}: "Trocar ›" abre o Tirar do cargo`);
  await acabar(s, rot, EST);
}
async function aCongregacao(largura) {
  const cel = largura < 700, rot = `a congregação, ${largura}`, s = await entrar("local", largura);
  ok(await abrirNaEstrutura(s), `${rot}: o menu tem Departamentos`);
  const t = await texto(s.page, EST);
  tem(t, rot, "Rute Alencar", cel ? "EBD Pb. Ivo Gomes" : "EBD 9 pessoas Pb. Ivo Gomes", "Superintendente local", "38 pessoas", "Pôr ›", "Trocar ›", "Os 8 vêm da Igreja: a congregação não cria nem muda o nome; só põe quem lidera. Falta alguém? A Secretaria Geral também pode pôr.");
  if (cel) tem(t, rot, "Vila Nova: quem lidera", "Rute Alencar · Líder local", "sem líder local");
  else tem(t, rot, "Departamentos de Vila Nova", "quem lidera cada um na congregação · 1 sem líder", "Os 4 departamentos · por idade", "As 4 secretarias · por serviço");
  ok(!(await visivel(s.page, `${EST} .vendo`, "~Vendo")), `${rot}: sem o "Vendo:" (só tem uma)`);
  await foto(s, "construido-local");
  await clicar(s.page, `${EST} button`, "Pôr ›"); await pausa(300);
  const f = await texto(s.page, EST);
  ok(/líder local da UHADESPA de Vila Nova/i.test(f), `${rot}: "Pôr ›" abre o cargo dos Homens`, f.slice(0, 300));
  await acabar(s, rot, EST);
}
async function osOutrosCasos(largura) {
  let s = await entrar("local", largura, { longos: true, duas: true });
  await abrirNaEstrutura(s);
  ok(await visivel(s.page, `${EST} .vendo`, "~Vila Nova"), `nomes compridos, ${largura}: duas congregações, o "Vendo:"`);
  await foto(s, "construido-local-longos");
  await acabar(s, `nomes compridos, ${largura}`, EST);
  s = await entrar("local", largura, { soVe: true });
  await abrirNaEstrutura(s);
  ok((await texto(s.page, EST)).includes("Rute Alencar") && !(await visivel(s.page, `${EST} .mais`, "~›")), `quem só vê, ${largura}: sem Pôr nem Trocar`);
  await acabar(s, `quem só vê, ${largura}`, EST);
  s = await entrar("local", largura, { falha: true });
  await abrirNaEstrutura(s);
  ok(limpo(await texto(s.page, EST)).includes("Não encontrado."), `a falha, ${largura}: o recado aparece`);
  s.estado.falha = false;
  await clicar(s.page, `${EST} button`, "Tentar"); await pausa(300);
  ok((await texto(s.page, EST)).includes("Rute Alencar"), `a falha, ${largura}: o "tentar de novo" traz a tela`);
  await s.ctx.close();
}

const PROVAS = { lista: aLista, criar, geral: aGeral, area: aArea, local: aCongregacao, outros: osOutrosCasos };
const so = process.env.SO ? process.env.SO.split(",") : null;
rodar("Os departamentos e as secretarias (#244)", Object.fromEntries(Object.entries(PROVAS).map(([k, f]) => [k, [f]])), async () => { for (const [k, f] of Object.entries(PROVAS)) if (!so || so.includes("notebook") || so.includes(k)) await f(1280); });
