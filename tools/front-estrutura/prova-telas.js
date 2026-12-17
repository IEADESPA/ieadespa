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

rodar("prova-telas (a 2ª passada da Estrutura no celular, #163)", { cultos: [cultosLocal, cultosGeral, cultosArea] }, notebook);
