// prova-telas.js — issue #163, a 2ª passada da Estrutura no celular (17/12/2026; a regra dele de 11/12/2026: o notebook é o padrão; toda função do
// notebook chega ao celular, adaptada). Para cada caminho que só o notebook tinha, a prova abre a tela no celular de 360, 390 e 412 px, como quem
// usa (pelo menu da gaveta), e confere que a função está lá e faz o mesmo pedido que o notebook faz. No notebook (1280 px), o que já existia continua.
// Em cada página: nenhum erro de script, nenhuma rolagem para o lado e, no celular, nada cortado (o medidor de corte do equipamento).
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:
//   node tools/front-estrutura/prova-telas.js   (PUPPETEER_CORE = a pasta do puppeteer-core; LISTA=1 mostra cada caso; FOTOS=<pasta> guarda as fotos
//   de 360, 412 e 1280 px; SO=cultos,notebook roda só essas; APP=<pasta app> prova outra versão, ex.: a de antes)
"use strict";
const { ok, abrir, limpo, visivel, clicar, menu, textoTela, pediu, foto, rolarPara, fim, rodar, calmo, pausa } = require("./equipamento.js");
const { responder } = require("./dados-telas.js");

const abre = (nivel, largura, extra) => abrir(nivel, largura, { responder, extra });
const fecha = (s, rot) => fim(s, rot, { medirCortes: true });
// escolhe no "Vendo:" (o select de verdade por cima, transparente) dentro de `raiz` a congregação `nome`
async function escolherVendo(page, raiz, nome) {
  const achou = await page.evaluate((r, n) => {
    const s = [...document.querySelectorAll(`${r} .vendo select`)].find((x) => x.closest(".vendo").offsetParent !== null);
    const o = s && [...s.options].find((x) => x.textContent.includes(n));
    if (!s || !o) return false;
    s.value = o.value;
    s.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }, raiz, nome);
  await calmo(page); await pausa(150); await calmo(page);
  return achou;
}

// ---------------------------------------------------------------- os cultos e pontos de culto
const CULTOS = ".sv.estrutura .cultos";
async function cultosLocal(largura) {
  const rot = `cultos ${largura} (congregação)`;
  const s = await abre("local", largura);
  ok(await menu(s.page, "Cultos e pontos"), `${rot}: o menu abre os cultos`);
  await s.page.waitForSelector(CULTOS, { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  // "Como aparece no site" (o notebook tem, embaixo dos pontos)
  ok(await visivel(s.page, `${CULTOS} .site .faixa`, "~como aparece no site"), `${rot}: "como aparece no site" aparece`);
  ok(t.includes("Vila Nova: domingo, 8h30"), `${rot}: o texto do site aparece`, t.slice(0, 300));
  // o pedido recusado e o motivo (o notebook mostra na linha do culto)
  ok(t.includes("pedido recusado: a hora vale para todas as congregações"), `${rot}: o pedido recusado mostra o motivo`, t.slice(0, 600));
  ok(!(await visivel(s.page, `${CULTOS} .vendo`, "~Vendo")), `${rot}: sem o "Vendo:" (a congregação só tem a dela)`);
  await rolarPara(s.page, `${CULTOS} .site .faixa`, "ieadespa");
  await foto(s, "cultos-local-site");
  // "Os próximos domingos": a página dos domingos também mostra como aparece no site
  ok(await clicar(s.page, `${CULTOS} button`, "Os próximos domingos"), `${rot}: abre "Os próximos domingos"`);
  await s.page.waitForSelector(".sv.estrutura .doms", { timeout: 10000 }).catch(() => null);
  ok(await visivel(s.page, ".sv.estrutura .doms .site .faixa", "~como aparece no site"), `${rot}: os domingos mostram "como aparece no site"`);
  await fecha(s, rot);
}
async function cultosGeral(largura) {
  const rot = `cultos ${largura} (Geral)`;
  const s = await abre("geral", largura);
  ok(await menu(s.page, "Cultos e pontos"), `${rot}: o menu abre os cultos`);
  await s.page.waitForSelector(CULTOS, { timeout: 10000 }).catch(() => null);
  ok(await visivel(s.page, `${CULTOS} .vendo strong`, "Sede"), `${rot}: o "Vendo:" aparece, com a Sede`);
  await foto(s, "cultos-geral-vendo");
  ok(await escolherVendo(s.page, CULTOS, "Vila Nova"), `${rot}: escolhe Vila Nova no "Vendo:"`);
  ok(pediu(s.estado, "/estrutura-agenda/congregacao/7"), `${rot}: os cultos pedem Vila Nova ao servidor`);
  ok(await visivel(s.page, `${CULTOS} .vendo strong`, "Vila Nova"), `${rot}: o "Vendo:" passa a Vila Nova`);
  await fecha(s, rot);
}
async function cultosArea(largura) {
  const rot = `cultos ${largura} (área)`;
  const s = await abre("area", largura);
  ok(await menu(s.page, "Cultos e pontos"), `${rot}: o menu abre os cultos da área`);
  await s.page.waitForSelector(".sv.estrutura .area", { timeout: 10000 }).catch(() => null);
  ok(!(await visivel(s.page, ".sv.estrutura .area li button", "~Monte Sião")), `${rot}: de início, só as congregações com algo (como o desenho)`);
  ok(await clicar(s.page, ".sv.estrutura .area button", "Ver todas as 3"), `${rot}: "Ver todas as 3" aparece e abre`);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Monte Sião") && t.includes("Cidade Jardim") && t.includes("segue o padrão"), `${rot}: as que seguem o padrão aparecem`, t.slice(0, 500));
  await foto(s, "cultos-area-todas");
  ok(await clicar(s.page, ".sv.estrutura .area li button", "~Monte Sião"), `${rot}: toca em Monte Sião`);
  ok(pediu(s.estado, "/estrutura-agenda/congregacao/9"), `${rot}: abre os cultos de Monte Sião (como a linha do notebook)`);
  await fecha(s, rot);
}

// ---------------------------------------------------------------- os termos de posse
const nums = (page, raiz) => page.evaluate((r) => [...document.querySelectorAll(`${r} .nums > div`)].filter((x) => x.offsetParent !== null)
  .map((x) => (x.innerText || "").replace(/\s+/g, " ").trim()), raiz);
const linhasVisiveis = (page, sel) => page.evaluate((x) => [...document.querySelectorAll(x)].filter((e) => e.offsetParent !== null).length, sel);
async function termosLocal(largura) {
  const rot = `termos ${largura} (congregação)`;
  const s = await abre("local", largura);
  ok(await menu(s.page, "Termos de posse"), `${rot}: o menu abre os termos de posse`);
  await s.page.waitForSelector(".sv.estrutura .termos", { timeout: 10000 }).catch(() => null);
  // os 4 números do notebook (os 3 do desenho e "faltam o Presidente ou o Sec. Geral")
  const ns = await nums(s.page, ".sv.estrutura .termos");
  ok(ns.length === 4 && ns.some((x) => x.startsWith("2 faltam o Presidente ou o Sec. Geral")), `${rot}: os 4 números do notebook aparecem`, ns);
  // o filtro por grupo (Todos, Diretorias locais, Outras funções)
  ok(await visivel(s.page, ".sv.estrutura .termos .filtro button", "Todos"), `${rot}: o filtro "Todos" aparece`);
  ok(await clicar(s.page, ".sv.estrutura .termos .filtro button", "Outras funções"), `${rot}: escolhe "Outras funções"`);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Lia Teste") && !t.includes("Débora Teste"), `${rot}: a lista fica só com as outras funções`, t.slice(0, 500));
  await foto(s, "termos-local-filtro");
  await fecha(s, rot);
}
async function assinar(largura) {
  const rot = `assinar ${largura} (Presidente)`;
  const s = await abre("geral", largura, { presidente: true });
  ok(await menu(s.page, "Termos para assinar"), `${rot}: o menu abre os termos para assinar`);
  await s.page.waitForSelector(".sv.estrutura .lote", { timeout: 10000 }).catch(() => null);
  const ns = await nums(s.page, ".sv.estrutura .lote");
  ok(ns.length === 5 && ns.some((x) => x.startsWith("11 termos de 2026")) && ns.some((x) => x.startsWith("9 já aceitos")), `${rot}: os números do notebook aparecem`, ns);
  const LI = ".sv.estrutura .lote .lista-cel li";
  ok(await linhasVisiveis(s.page, LI) === 6, `${rot}: de início, 6 na tela`);
  ok(await clicar(s.page, ".sv.estrutura .lote button", "Ver todos (8)"), `${rot}: "Ver todos (8)" aparece e abre`);
  ok(await linhasVisiveis(s.page, LI) === 8, `${rot}: os 8 prontos na tela`, await linhasVisiveis(s.page, LI));
  ok(await visivel(s.page, ".sv.estrutura .lote button", "Assinar os 8 com a minha senha"), `${rot}: os 8 vêm marcados`);
  ok(await clicar(s.page, ".sv.estrutura .lote button", "Desmarcar todos"), `${rot}: "Desmarcar todos" aparece e desmarca`);
  ok(!(await visivel(s.page, ".sv.estrutura .lote button", "~com a minha senha")), `${rot}: sem marcado, sem o botão de assinar`);
  ok(await clicar(s.page, ".sv.estrutura .lote button", "Marcar todos"), `${rot}: "Marcar todos" marca de novo`);
  ok(await visivel(s.page, ".sv.estrutura .lote button", "Assinar os 8 com a minha senha"), `${rot}: os 8 marcados de novo`);
  await foto(s, "assinar-prontos");
  // a situação: os que esperam a pessoa e os que já assinei (o notebook tem as 3 pílulas)
  ok(await clicar(s.page, ".sv.estrutura .lote .filtro button", "Esperando a pessoa"), `${rot}: escolhe "Esperando a pessoa"`);
  let t = limpo(await textoTela(s.page));
  ok(t.includes("Esperando1 Teste") && t.includes("Esperando2 Teste") && !t.includes("Pronto1 Teste"), `${rot}: a lista fica com os que esperam a pessoa`, t.slice(0, 500));
  ok(await clicar(s.page, ".sv.estrutura .lote .filtro button", "Já assinei"), `${rot}: escolhe "Já assinei"`);
  t = limpo(await textoTela(s.page));
  ok(t.includes("Assinado Teste") && !t.includes("Esperando1 Teste"), `${rot}: a lista fica com os que já assinei`, t.slice(0, 500));
  ok(await clicar(s.page, ".sv.estrutura .lote .lista-cel button", "~Assinado Teste"), `${rot}: toca no termo já assinado`);
  ok(s.estado.pedidos.some((p) => p.caminho === "/termos-posse/termo/913"), `${rot}: abre o termo (como o "Abrir" do notebook)`);
  await fecha(s, rot);
}
async function guardadosGeral(largura) {
  const rot = `guardados ${largura} (Geral)`;
  const s = await abre("geral", largura);
  ok(await menu(s.page, "Termos de posse"), `${rot}: o menu abre os termos de posse`);
  ok(await clicar(s.page, ".sv.estrutura .termos button", "Os termos guardados"), `${rot}: abre os termos guardados`);
  await s.page.waitForSelector(".sv.estrutura .guardados", { timeout: 10000 }).catch(() => null);
  const ns = await nums(s.page, ".sv.estrutura .guardados");
  ok(ns.length === 3 && ns.some((x) => x.startsWith("312")) && ns.some((x) => x.startsWith("287")) && ns.some((x) => x.startsWith("6 ")), `${rot}: os números do notebook aparecem`, ns);
  ok(await clicar(s.page, ".sv.estrutura .guardados .pils button", "Encerrados"), `${rot}: o filtro "Encerrados" aparece e filtra`);
  ok(s.estado.pedidos.some((p) => p.caminho === "/termos-posse/guardados" && /situacao=ENCERRADOS/.test(p.busca)), `${rot}: pede só os encerrados ao servidor`);
  await foto(s, "guardados-geral-filtro");
  await fecha(s, rot);
}
async function guardadosArea(largura) {
  const rot = `guardados ${largura} (área)`;
  const s = await abre("area", largura);
  ok(await menu(s.page, "Termos de posse"), `${rot}: o menu abre os termos de posse`);
  ok(await clicar(s.page, ".sv.estrutura .termos button", "Os termos guardados"), `${rot}: abre os termos guardados`);
  await s.page.waitForSelector(".sv.estrutura .guardados", { timeout: 10000 }).catch(() => null);
  const ns = await nums(s.page, ".sv.estrutura .guardados");
  ok(ns.length === 3 && ns.some((x) => x.startsWith("9 que você pôs no cargo")), `${rot}: os 3 números do notebook aparecem`, ns);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Diretoria da área") && t.includes("2025: 5 · 2026: 6"), `${rot}: a linha da diretoria da área aparece`, t.slice(0, 500));
  await fecha(s, rot);
}
async function modeloNovo(largura) {
  const rot = `modelo novo ${largura} (Geral)`;
  const s = await abre("geral", largura);
  ok(await menu(s.page, "Modelos do termo"), `${rot}: o menu abre os modelos do termo`);
  ok(await clicar(s.page, ".sv.estrutura .modelos button", "+ Modelo novo"), `${rot}: abre o modelo novo`);
  await s.page.waitForSelector(".sv.estrutura .novo .muda", { timeout: 10000 }).catch(() => null);
  await s.page.click(".sv.estrutura .novo .muda");
  await s.page.keyboard.type("recebe as pessoas e ajuda no cadastro do sistema");
  await calmo(s.page);
  ok(await clicar(s.page, ".sv.estrutura .novo button", "Ver como fica no PDF"), `${rot}: "Ver como fica no PDF" aparece e baixa`);
  ok(s.estado.pedidos.some((p) => p.caminho === "/termos-posse/modelos/exemplo" && p.metodo === "POST" && /recebe as pessoas/.test((p.corpo || {}).texto || "")),
    `${rot}: pede o exemplo com o texto escrito (como no notebook)`);
  await fecha(s, rot);
}

// ---------------------------------------------------------------- o notebook: o que já existia continua
async function notebook() {
  const L = 1280;
  let s = await abre("geral", L);
  ok(await menu(s.page, "Cultos e pontos"), "notebook (Geral): o menu abre os cultos");
  await s.page.waitForSelector(CULTOS, { timeout: 10000 }).catch(() => null);
  ok(await visivel(s.page, `${CULTOS} label.trocar`, "Congregação"), 'notebook (Geral, cultos): o seletor "Congregação" continua no alto');
  ok(await visivel(s.page, `${CULTOS} .site .faixa`, "~como aparece no site"), 'notebook (Geral, cultos): "como aparece no site" continua');
  ok(!(await visivel(s.page, `${CULTOS} .vendo`, "~Vendo")), 'notebook (Geral, cultos): sem o "Vendo:" do celular');
  await foto(s, "notebook-cultos-geral");
  await fim(s, "notebook (Geral, cultos)");
  s = await abre("area", L);
  ok(await menu(s.page, "Cultos e pontos"), "notebook (área): o menu abre os cultos da área");
  await s.page.waitForSelector(".sv.estrutura .area .tab", { timeout: 10000 }).catch(() => null);
  const linhas = await s.page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .area .tab button.linha")].length);
  ok(linhas === 3, "notebook (área, cultos): a tabela continua com as 3 congregações", linhas);
  await fim(s, "notebook (área, cultos)");
}

rodar("prova-telas (a 2ª passada da Estrutura no celular, #163)", {
  cultos: [cultosLocal, cultosGeral, cultosArea],
  termos: [termosLocal, assinar, guardadosGeral, guardadosArea, modeloNovo]
}, notebook);
