// prova-celular.js — issue #163 (regra dele de 11/12/2026: o notebook é o padrão; toda função do notebook chega ao celular, adaptada). Abre a casca
// de app/ e o build de verdade de app/svelte no Edge sem tela (sempre com --disable-gpu), com a CSP final, no celular de 360, 390 e 412 px, e prova cada
// CAMINHO NOVO da Estrutura: a ficha da congregação (a aba Histórico, o "Vendo:" da área e da Geral, o "Ver no site"), o endereço ("Quem mudou o
// endereço"), o painel (todos os números; o "o que fazer" do cargo vago chega ao "O 2º passa a 1º") e a agenda padrão (todas as mudanças do rascunho).
// No notebook (1280 px), o que já existia continua, e o título "As pessoas" da ficha fica numa linha. As rotas da Estrutura respondem com dados de
// mentira nos formatos reais (dados-celular.js) e cada pedido fica gravado (o equipamento comum: equipamento.js).
// Em cada página: nenhum erro de script e nenhuma rolagem para o lado.
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:
//   node tools/front-estrutura/prova-celular.js   (PUPPETEER_CORE = a pasta do puppeteer-core; LISTA=1 mostra cada caso; FOTOS=<pasta> guarda as
//   fotos de 360, 412 e 1280 px; SO=menu,ficha,endereco,painel,agenda,notebook roda só essas; APP=<pasta app> prova outra versão, ex.: a de antes)
"use strict";
const path = require("path");
const { ok, abrir, limpo, achar, visivel, clicar, menu, textoTela, pediu, foto, rolarPara, fim, rodar, calmo, pausa, FOTOS } = require("./equipamento.js");
const { MUDANCAS } = require("./dados-celular.js");

// escolhe no "Vendo:" (o select de verdade por cima, transparente) a congregação `nome`
async function escolherVendo(page, nome) {
  const achou = await page.evaluate((n) => {
    const s = [...document.querySelectorAll(".sv.estrutura .ficha .vendo select")].find((x) => x.closest(".vendo").offsetParent !== null);
    const o = s && [...s.options].find((x) => x.textContent.includes(n));
    if (!s || !o) return false;
    s.value = o.value;
    s.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }, nome);
  await calmo(page); await pausa(150); await calmo(page);
  return achou;
}
const h1Ficha = (page) => page.evaluate(() => { const h = [...document.querySelectorAll(".sv.estrutura .ficha h1")].find((x) => x.offsetParent !== null); return h ? (h.textContent || "").trim() : ""; });
const PILULA = ".sv.estrutura .ficha [role='radiogroup'] button";

// ---------------------------------------------------------------- o cartão da Estrutura no Início (#264: o acesso do cargo é "estrutura")
const CARTAO = "#gradeModulos .card-modulo, #gradeModulos [data-args-click]";
async function menuPeloCargo(largura) {
  // o pastor de área, com o acesso de verdade do cargo: vê as pessoas e tem a Estrutura
  let rot = `cartão ${largura} (pastor de área)`;
  let s = await abrir("area", largura, { permissoes: ["pessoas_ver", "estrutura"], pelosCartoes: true });
  ok(await visivel(s.page, CARTAO, "~Estrutura"), `${rot}: o Início mostra o cartão "Estrutura"`, await s.page.evaluate(() => (document.getElementById("gradeModulos") || {}).innerText));
  await clicar(s.page, CARTAO, "~Estrutura");
  await s.page.waitForSelector(".sv.estrutura .painel", { timeout: 15000 }).catch(() => null);
  await calmo(s.page);
  ok(await visivel(s.page, ".sv.estrutura .painel", "~") && pediu(s.estado, "/estrutura/painel"), `${rot}: o cartão abre o painel da Estrutura`);
  const antigas = await s.page.evaluate(() => ["btnAbaOrgaos", "btnAbaCatalogos"].filter((id) => { const b = document.getElementById(id); return b && b.offsetParent !== null; }));
  ok(!antigas.length, `${rot}: nenhum botão das telas só da Geral`, antigas);
  await foto(s, "264-pastor-de-area");
  await fim(s, rot, { medirCortes: true });
  // quem só cadastra as pessoas não tem a Estrutura: o cartão não aparece (antes aparecia e a tela era recusada)
  rot = `cartão ${largura} (só as pessoas)`;
  s = await abrir("local", largura, { permissoes: ["pessoas"], pelosCartoes: true });
  ok(!(await visivel(s.page, CARTAO, "~Estrutura")) && await visivel(s.page, CARTAO, "~"), `${rot}: sem o cartão "Estrutura", com os outros`);
  await fim(s, rot);
}

// ---------------------------------------------------------------- a ficha da congregação
async function fichaLocal(largura) {
  const rot = `ficha ${largura} (congregação)`;
  const s = await abrir("local", largura);
  ok(await menu(s.page, "Ficha da congregação"), `${rot}: o menu abre a ficha`);
  ok((await h1Ficha(s.page)).startsWith("Vila Nova"), `${rot}: a ficha de Vila Nova abre`, await h1Ficha(s.page));
  // o "Ver no site" (o notebook tem no alto, para a congregação e a área)
  const site = await achar(s.page, ".sv.estrutura .ficha a", "Ver no site");
  ok(!!site && site.href === "https://ieadespa.org.br/vila-nova", `${rot}: o "Ver no site" aparece e leva ao site de Vila Nova`, site);
  ok(!(await visivel(s.page, ".sv.estrutura .ficha .vendo", "~Vendo")), `${rot}: sem o "Vendo:" (a congregação só tem a dela)`);
  await foto(s, "ficha-local-resumo");
  // a aba "Histórico" (o notebook tem; hoje mostra "em construção" nos dois)
  ok(await visivel(s.page, PILULA, "Histórico"), `${rot}: a pílula "Histórico" aparece`);
  // as 5 pílulas quebram a linha bem: cada uma inteira dentro da fileira, nenhuma por cima da outra
  const pilulas = await s.page.evaluate((sel) => {
    const bs = [...document.querySelectorAll(sel)].filter((b) => b.offsetParent !== null);
    const pai = bs[0] && bs[0].parentElement.getBoundingClientRect();
    const r = bs.map((b) => b.getBoundingClientRect());
    const dentro = r.every((x) => x.left >= pai.left - 0.5 && x.right <= pai.right + 0.5) && bs.every((b) => b.scrollWidth <= b.clientWidth + 1);
    const sobrepoe = r.some((a, i) => r.some((b, j) => j > i && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5));
    return { n: bs.length, dentro, sobrepoe };
  }, PILULA);
  ok(pilulas.n === 5 && pilulas.dentro && !pilulas.sobrepoe, `${rot}: as 5 pílulas inteiras, sem cortar nem sobrepor`, pilulas);
  ok(await clicar(s.page, PILULA, "Histórico"), `${rot}: toca em "Histórico"`);
  ok((await achar(s.page, PILULA, "Histórico"))?.marcado === "true", `${rot}: a pílula "Histórico" fica marcada`);
  ok((await textoTela(s.page)).includes("Esta parte da ficha já foi aprovada"), `${rot}: o Histórico mostra o mesmo do notebook (em construção)`);
  await foto(s, "ficha-local-historico");
  await fim(s, rot);
}

async function fichaArea(largura) {
  const rot = `ficha ${largura} (área)`;
  const s = await abrir("area", largura);
  // a área chega à ficha da congregação pela lista do painel ("Quem precisa de atenção primeiro")
  ok(await clicar(s.page, ".sv.estrutura .painel .lista-cel button", "~Monte Sião"), `${rot}: abre Monte Sião pela lista do painel`);
  ok((await h1Ficha(s.page)).startsWith("Monte Sião"), `${rot}: a ficha de Monte Sião abre`, await h1Ficha(s.page));
  ok(await visivel(s.page, ".sv.estrutura .ficha .vendo", "~Vendo"), `${rot}: o "Vendo:" aparece`);
  const site = await achar(s.page, ".sv.estrutura .ficha a", "Ver no site");
  ok(!!site && site.href === "https://ieadespa.org.br/monte-siao", `${rot}: o "Ver no site" leva ao site de Monte Sião`, site);
  await foto(s, "ficha-area-vendo");
  ok(await escolherVendo(s.page, "Vila Nova"), `${rot}: escolhe Vila Nova no "Vendo:"`);
  ok(pediu(s.estado, "/estrutura/congregacoes/7"), `${rot}: a ficha pede Vila Nova ao servidor`);
  ok((await h1Ficha(s.page)).startsWith("Vila Nova"), `${rot}: a ficha passa a ser a de Vila Nova`, await h1Ficha(s.page));
  await fim(s, rot);
}

async function fichaGeral(largura) {
  const rot = `ficha ${largura} (Geral)`;
  const s = await abrir("geral", largura);
  ok(await menu(s.page, "Ficha da congregação"), `${rot}: o menu abre a ficha`);
  ok((await h1Ficha(s.page)).startsWith("Sede"), `${rot}: a ficha da Sede abre (a primeira)`, await h1Ficha(s.page));
  ok(await visivel(s.page, ".sv.estrutura .ficha .vendo", "~Vendo"), `${rot}: o "Vendo:" aparece`);
  // como no notebook: a Geral tem o "Ver no site" na aba do endereço (no resumo, as ações dela)
  ok(!(await visivel(s.page, ".sv.estrutura .ficha a", "Ver no site")), `${rot}: no resumo, sem o "Ver no site" (igual ao notebook)`);
  ok(await escolherVendo(s.page, "Monte Sião"), `${rot}: escolhe Monte Sião no "Vendo:"`);
  ok(pediu(s.estado, "/estrutura/congregacoes/9") && (await h1Ficha(s.page)).startsWith("Monte Sião"), `${rot}: a ficha passa a ser a de Monte Sião`, await h1Ficha(s.page));
  ok(await clicar(s.page, PILULA, "Endereço"), `${rot}: toca em "Endereço"`);
  const site = await achar(s.page, ".sv.estrutura .ficha a", "Ver no site");
  ok(!!site && site.href === "https://ieadespa.org.br/monte-siao", `${rot}: na aba do endereço, o "Ver no site" aparece`, site);
  await fim(s, rot);
}

// ---------------------------------------------------------------- o endereço: "Quem mudou o endereço" (a Geral)
async function endereco(largura) {
  for (const nivel of ["geral", "local"]) {
    const rot = `endereço ${largura} (${nivel === "geral" ? "Geral" : "congregação"})`;
    const s = await abrir(nivel, largura);
    ok(await menu(s.page, "Ficha da congregação"), `${rot}: o menu abre a ficha`);
    if (nivel === "geral") await escolherVendo(s.page, "Vila Nova");
    ok(await clicar(s.page, PILULA, "Endereço"), `${rot}: toca em "Endereço"`);
    await s.page.waitForSelector(".sv.estrutura .end form", { timeout: 10000 }).catch(() => null);
    // o CEP e o telefone inteiros à vista (a letra de 16 px do celular cortava o telefone ao lado do CEP: "(94) 90000-00…")
    for (const [id, nome] of [["en-cep", "o CEP"], ["en-tel", "o telefone"]]) {
      const c = await s.page.evaluate((i) => { const el = document.getElementById(i); return el ? { valor: el.value, cabe: el.scrollWidth <= el.clientWidth + 1, sw: el.scrollWidth, cw: el.clientWidth } : null; }, id);
      ok(!!c && !!c.valor && c.cabe, `${rot}: ${nome} aparece inteiro no campo`, c);
    }
    if (FOTOS && nivel === "local") await s.page.screenshot({ path: path.join(FOTOS, `endereco-local-form-${largura}.png`) });   // nas 3 larguras
    // o lugar no mapa: se tem o link e quem pôs, como no notebook (#204)
    const lugar = limpo(await s.page.evaluate(() => document.querySelector(".sv.estrutura .end .mapa-txt")?.innerText || ""));
    ok(lugar.startsWith("O lugar no mapa · "), `${rot}: "O lugar no mapa" diz a situação do link do Google Maps`, lugar);
    ok(!(await textoTela(s.page)).includes("está sem dirigente:"), `${rot}: sem o aviso da área`);
    const quem = await visivel(s.page, ".sv.estrutura .end h2", "Quem mudou o endereço");
    if (nivel === "geral") {
      ok(quem, `${rot}: o cartão "Quem mudou o endereço" aparece`);
      const t = await textoTela(s.page);
      ok(t.includes("Débora Teste: o telefone") && t.includes("20/09/2026") && t.includes("Secretaria Geral: o link do mapa"), `${rot}: as mudanças aparecem com a data e quem mudou`);
      await rolarPara(s.page, ".sv.estrutura .end h2", "Quem mudou o endereço");
      await foto(s, "endereco-geral-quem-mudou");
    } else ok(!quem, `${rot}: sem "Quem mudou o endereço" (é só da Geral, como no notebook)`);
    await fim(s, rot);
  }
}

// a congregação sem dirigente: a área vê que cuida da ficha enquanto isso (#204; o notebook já dizia)
async function enderecoSemDirigente(largura) {
  const rot = `endereço ${largura} (área, sem dirigente)`;
  const s = await abrir("area", largura, { extra: { semDirigente: true } });
  ok(await clicar(s.page, ".sv.estrutura .painel .lista-cel button", "~Monte Sião"), `${rot}: abre Monte Sião pela lista do painel`);
  ok(await clicar(s.page, PILULA, "Endereço"), `${rot}: toca em "Endereço"`);
  await s.page.waitForSelector(".sv.estrutura .end form", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Monte Sião está sem dirigente: enquanto isso, a área cuida da ficha e pede a mudança do endereço."), `${rot}: o aviso aparece`, t.slice(-500));
  await rolarPara(s.page, ".sv.estrutura .end .aviso, .sv.estrutura .end strong", "Monte Sião está sem dirigente");
  await foto(s, "endereco-sem-dirigente");
  await fim(s, rot);
}

// ---------------------------------------------------------------- o painel: todos os números; o "o que fazer"
const numeros = (page) => page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .painel .nums .num")].filter((x) => x.offsetParent !== null)
  .map((x) => (x.innerText || "").replace(/\s+/g, " ").trim()));
async function painel(largura) {
  const esperado = { local: ["1 cargo vago", "1 termo", "1 conferir", "6 de 7"], area: ["2 cargos vagos", "1 sem dirigente", "3 termos", "2 para conferir"],
    geral: ["4 cargos vagos", "1 sem dirigente", "5 termos", "3 para conferir", "12 de 45"] };
  for (const nivel of ["local", "area", "geral"]) {
    const rot = `painel ${largura} (${nivel})`;
    const s = await abrir(nivel, largura);
    const ns = await numeros(s.page);
    ok(ns.length === esperado[nivel].length, `${rot}: os ${esperado[nivel].length} números do notebook aparecem`, ns);
    for (const e of esperado[nivel]) ok(ns.some((x) => x.startsWith(e)), `${rot}: o número "${e}" aparece`, ns);
    // cada número inteiro à vista (nem cortado nem por cima do outro)
    ok(await s.page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .painel .nums .num strong")].every((x) => x.scrollWidth <= x.clientWidth + 1)),
      `${rot}: os números cabem nas caixas`);
    if (nivel === "local") {
      await foto(s, "painel-local-numeros");
      // o "o que fazer": o único passo com botão no notebook ("Passar a 1ª ›") é o mesmo que o botão dourado do celular faz
      ok(await visivel(s.page, ".sv.estrutura #o-que-fazer h2", "1º tesoureiro vago: o que fazer"), `${rot}: o "o que fazer" do cargo vago aparece`);
      ok(await visivel(s.page, ".sv.estrutura #o-que-fazer .passos li", "~Escolher o novo 2º tesoureiro"), `${rot}: os 2 passos aparecem`);
      await rolarPara(s.page, ".sv.estrutura #o-que-fazer h2", "1º tesoureiro vago");
      await foto(s, "painel-local-o-que-fazer");
      ok(await clicar(s.page, ".sv.estrutura .painel button", "~Passar a Sueli a 1ª"), `${rot}: o botão "Passar a Sueli a 1ª" aparece e abre`);
      ok(pediu(s.estado, "/estrutura/subir/8801"), `${rot}: abre "O 2º passa a 1º" do mandato do passo 1 (o mesmo do "Passar a 1ª ›" do notebook)`);
    } else if (nivel === "geral") await foto(s, "painel-geral-numeros");
    await fim(s, rot);
  }
}

// ---------------------------------------------------------------- a agenda padrão: todas as mudanças do rascunho
// o mapa de quem tem só a Estrutura (o portão, I-4): sem os membros, com a contagem; o aviso no lugar dos atalhos; sem a camada "Membros"
async function mapa(largura) {
  const rot = `mapa ${largura} (congregação, só a Estrutura)`;
  const s = await abrir("local", largura);
  ok(await menu(s.page, "Mapa"), `${rot}: o menu abre o mapa`);
  await s.page.waitForSelector(".sv.estrutura .mapa", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Cada membro no mapa, com o nome e a casa, só quem vê o cadastro (Membros) da congregação.") && /Na casa 20 de 64/.test(t), `${rot}: o aviso e a contagem`, t.slice(0, 600));
  ok(!t.includes("Conferir os") && !t.includes("Escolher o bairro") && !t.includes("o nome ao tocar"), `${rot}: sem os atalhos dos membros nem a legenda do membro`, t.slice(0, 600));
  ok(!(await visivel(s.page, ".sv.estrutura button.pil", "Membros")), `${rot}: sem a camada "Membros"`);
  await foto(s, "mapa-sem-membros");
  await fim(s, rot);
}

async function agenda(largura) {
  const rot = `agenda ${largura} (Geral)`;
  const s = await abrir("geral", largura);
  ok(await menu(s.page, "Agenda padrão"), `${rot}: o menu abre a agenda padrão`);
  await s.page.waitForSelector(".sv.estrutura .rasc", { timeout: 10000 }).catch(() => null);
  ok(await visivel(s.page, ".sv.estrutura .rasc", "~" + MUDANCAS[0].texto), `${rot}: o rascunho mostra a 1ª mudança`);
  await foto(s, "agenda-rascunho-fechado");
  ok(await clicar(s.page, ".sv.estrutura .rasc button", "e mais 2"), `${rot}: o "e mais 2" abre as outras mudanças`);
  const t = limpo(await s.page.evaluate(() => (document.querySelector(".sv.estrutura .rasc") || {}).innerText || ""));
  for (const m of MUDANCAS) ok(t.includes(m.texto), `${rot}: a mudança "${m.texto.slice(0, 40)}…" aparece`, t);
  ok(t.includes("As igrejas só veem depois de “Mandar”"), `${rot}: o rascunho diz quem só vê depois de "Mandar" (como no notebook)`, t);
  await foto(s, "agenda-rascunho-todas");
  await fim(s, rot);
}

// ---------------------------------------------------------------- o notebook: o que já existia continua; "As pessoas" numa linha
async function notebook() {
  const L = 1280;
  let s = await abrir("local", L);
  ok(await menu(s.page, "Ficha da congregação"), "notebook (congregação): o menu abre a ficha");
  const pessoas = await s.page.evaluate(() => {
    const h = [...document.querySelectorAll(".sv.estrutura .ficha h2")].find((x) => (x.textContent || "").trim() === "As pessoas");
    if (!h) return null;
    const r = document.createRange(); r.selectNodeContents(h);
    return { linhas: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, corta: h.scrollWidth > h.clientWidth + 1 };
  });
  ok(!!pessoas && pessoas.linhas === 1 && !pessoas.corta, 'notebook (congregação): o título "As pessoas" fica numa linha, inteiro', pessoas);
  ok(await visivel(s.page, ".sv.estrutura .ficha a", "Ver no site"), 'notebook (congregação): o "Ver no site" continua no alto');
  ok((await s.page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .ficha nav.abas button")].map((b) => b.textContent.trim()))).join("|")
    === "Resumo|Diretoria|Cultos e pontos de culto|Endereço e site|Histórico", "notebook (congregação): as 5 abas continuam");
  if (FOTOS) await s.page.screenshot({ path: path.join(FOTOS, "notebook-ficha-local-1280.png") });
  await fim(s, "notebook (congregação)");
  s = await abrir("local", L);
  ok((await numeros(s.page)).length === 4, "notebook (painel da congregação): os 4 números continuam");
  ok(await visivel(s.page, ".sv.estrutura #o-que-fazer button", "Passar a 1ª"), 'notebook (painel): o "Passar a 1ª ›" do passo 1 continua');
  await fim(s, "notebook (painel)");
  s = await abrir("geral", L);
  ok(await menu(s.page, "Ficha da congregação"), "notebook (Geral): o menu abre a ficha");
  ok(await visivel(s.page, ".sv.estrutura .ficha .vendo", "~Vendo"), 'notebook (Geral): o "Vendo:" continua no alto');
  ok(await clicar(s.page, ".sv.estrutura .ficha nav.abas button", "Endereço e site"), "notebook (Geral): abre a aba do endereço");
  await s.page.waitForSelector(".sv.estrutura .end form", { timeout: 10000 }).catch(() => null);
  ok(await visivel(s.page, ".sv.estrutura .end h2", "Quem mudou o endereço"), 'notebook (Geral): "Quem mudou o endereço" continua');
  await fim(s, "notebook (Geral, ficha)");
  s = await abrir("geral", L);
  ok(await menu(s.page, "Agenda padrão"), "notebook (Geral): o menu abre a agenda padrão");
  await s.page.waitForSelector(".sv.estrutura .rasc", { timeout: 10000 }).catch(() => null);
  const t = limpo(await s.page.evaluate(() => (document.querySelector(".sv.estrutura .rasc") || {}).innerText || ""));
  ok(MUDANCAS.every((m) => t.includes(m.texto)), "notebook (Geral): o rascunho continua com as 3 mudanças", t);
  await fim(s, "notebook (Geral, agenda)");
  await mapa(L);
  await menuPeloCargo(L);
}
rodar("prova-celular (os caminhos novos da Estrutura no celular, #163)", { menu: [menuPeloCargo], ficha: [fichaLocal, fichaArea, fichaGeral], endereco: [endereco, enderecoSemDirigente], painel: [painel], agenda: [agenda], mapa: [mapa] }, notebook);
