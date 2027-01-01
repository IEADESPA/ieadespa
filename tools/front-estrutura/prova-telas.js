// prova-telas.js — issue #163, a 2ª passada da Estrutura no celular (17/12/2026; a regra dele de 11/12/2026: o notebook é o padrão; toda função do
// notebook chega ao celular, adaptada). Para cada caminho que só o notebook tinha, a prova abre a tela no celular de 360, 390 e 412 px, como quem
// usa (pelo menu da gaveta), e confere que a função está lá e faz o mesmo pedido que o notebook faz. No notebook (1280 px), o que já existia continua.
// Em cada página: nenhum erro de script, nenhuma rolagem para o lado e, no celular, nada cortado (o medidor de corte do equipamento).
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:
//   node tools/front-estrutura/prova-telas.js   (PUPPETEER_CORE = a pasta do puppeteer-core; LISTA=1 mostra cada caso; FOTOS=<pasta> guarda as fotos
//   de 360, 412 e 1280 px; SO=cultos,notebook roda só essas; APP=<pasta app> prova outra versão, ex.: a de antes)
"use strict";
const { ok, abrir, limpo, visivel, clicar, menu, textoTela, pediu, foto, rolarPara, cortes, fim, rodar, calmo, pausa, FOTOS } = require("./equipamento.js");
const { responder, responderLongos } = require("./dados-telas.js");
const { HOJE: HOJE_DOS_DADOS } = require("./dados-celular.js");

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
  // os textos que só o notebook tinha (#204): os cultos que não aparecem aqui, de onde vêm os domingos e de quem é o culto com pedido esperando
  ok(t.includes("O culto de oração de quarta é só da Sede e não aparece aqui."), `${rot}: o culto que não aparece aqui, e por quê`, t.slice(0, 900));
  ok(await visivel(s.page, `${CULTOS} .etiq, ${CULTOS} span`, "veio da Geral"), `${rot}: os domingos dizem "veio da Geral"`);
  ok(t.includes("Culto de doutrina · só das congregações"), `${rot}: o culto com pedido esperando diz que é só das congregações`, t.slice(0, 900));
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
  ok(limpo(await textoTela(s.page)).includes("Culto de doutrina · só da Sede"), `${rot}: o culto com pedido esperando diz que é só da Sede`);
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
  const nota = limpo(await textoTela(s.page));
  ok(nota.includes("8 de 8 na tela · todos marcados"), `${rot}: a nota tem o espaço antes do ponto (M-1)`, nota.match(/\d+ de \d+ na tela.{0,30}/)?.[0]);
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

// ---------------------------------------------------------------- os acessos dos cargos, os perfis e o acesso sem cargo
async function acessosLocal(largura) {
  const rot = `acessos ${largura} (congregação)`;
  const s = await abre("local", largura);
  ok(await menu(s.page, "Acessos dos cargos"), `${rot}: o menu abre os acessos dos cargos`);
  await s.page.waitForSelector(".sv.estrutura .acessos", { timeout: 10000 }).catch(() => null);
  const ns = await nums(s.page, ".sv.estrutura .acessos");
  ok(ns.length === 5 && ns.some((x) => x.startsWith("3 pelo cargo")) && ns.some((x) => x.startsWith("1 sem cargo")), `${rot}: os 5 números do notebook aparecem`, ns);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("+1 na área"), `${rot}: o outro cargo da pessoa aparece marcado (+1 na área)`, t.slice(0, 400));
  const c1 = await cortes(s.page);
  ok(!c1.length, `${rot}: nada cortado nos acessos`, c1);
  ok(await clicar(s.page, ".sv.estrutura .acessos button", "Lembrar"), `${rot}: "Lembrar" aparece na linha de quem espera o termo`);
  await calmo(s.page);
  ok(pediu(s.estado, "/estrutura/lembrar/8802", "POST"), `${rot}: lembra pelo servidor (como no notebook)`);
  ok(await visivel(s.page, ".sv.estrutura .acessos li", "~lembrado"), `${rot}: a linha fica "lembrado"`);
  ok(await clicar(s.page, ".sv.estrutura .acessos button", "Escolher"), `${rot}: "Escolher" aparece na linha do vago`);
  await s.page.waitForSelector(".sv.estrutura .posse", { timeout: 10000 }).catch(() => null);
  ok(await s.page.$(".sv.estrutura .posse") !== null, `${rot}: "Escolher" abre o preencher do cargo`);
  await fecha(s, rot);
}
async function acessosArea(largura) {
  const rot = `acessos ${largura} (área)`;
  const s = await abre("area", largura);
  ok(await menu(s.page, "Acessos dos cargos"), `${rot}: o menu abre os acessos dos cargos`);
  await s.page.waitForSelector(".sv.estrutura .acessos", { timeout: 10000 }).catch(() => null);
  const ns = await nums(s.page, ".sv.estrutura .acessos");
  ok(ns.length === 4 && ns.some((x) => x.startsWith("1 com cargo em dois níveis")), `${rot}: os 4 números do notebook aparecem`, ns);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Com cargo aqui e noutro nível") && t.includes("1ª secretária de Vila Nova · tesoureira da Área 2"), `${rot}: o cartão de quem tem cargo em dois níveis aparece`, t.slice(0, 600));
  await foto(s, "acessos-area");
  const c1 = await cortes(s.page);
  ok(!c1.length, `${rot}: nada cortado nos acessos da área`, c1);
  ok(await clicar(s.page, ".sv.estrutura .acessos .linha-cel", "~Vila Nova"), `${rot}: toca em Vila Nova`);
  await calmo(s.page);
  ok(s.estado.pedidos.some((p) => p.caminho === "/estrutura/acessos" && /congregacao=7/.test(p.busca)), `${rot}: abre os acessos de Vila Nova`);
  ok(await clicar(s.page, ".sv.estrutura .acessos button", "Diretoria e cargos"), `${rot}: "Diretoria e cargos" aparece e abre`);
  await calmo(s.page);
  ok(pediu(s.estado, "/estrutura/congregacoes/7"), `${rot}: abre a diretoria de Vila Nova (a ficha)`);
  await fecha(s, rot);
}
async function perfis(largura) {
  const rot = `perfis ${largura} (Geral)`;
  const s = await abre("geral", largura);
  ok(await menu(s.page, "Perfis de acesso"), `${rot}: o menu abre os perfis de acesso`);
  await s.page.waitForSelector(".sv.estrutura .perfis", { timeout: 10000 }).catch(() => null);
  ok(await clicar(s.page, ".sv.estrutura .perfis button.linha", "Secretário (1º e 2º)"), `${rot}: toca no cargo de secretário`);
  const conta = () => s.page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .perfis .funcoes li")].filter((x) => x.offsetParent !== null).length);
  const antes = await conta();
  ok(await clicar(s.page, ".sv.estrutura .perfis button", "e mais 1"), `${rot}: "e mais 1" se toca e abre as funções`);
  ok(await conta() === antes + 1, `${rot}: todas as funções do módulo na tela`, [antes, await conta()]);
  ok(await clicar(s.page, ".sv.estrutura .perfis button", "Quem tem este cargo"), `${rot}: "Quem tem este cargo" aparece e abre`);
  await calmo(s.page);
  ok(pediu(s.estado, "/estrutura/perfis/11", "GET"), `${rot}: pede quem está no cargo`);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Quem está no cargo hoje (2)") && t.includes("Paulo Teste") && t.includes("falta aceitar o termo"), `${rot}: a lista de quem está no cargo`, t.slice(-500));
  await foto(s, "perfis-quem");
  await fecha(s, rot);
}
// as despesas no perfil (#137, a resposta de 18/12/2026): a chave própria abaixo dos módulos, "Cadastra e acompanha" ou "Só vê"; nunca no cargo da Geral
async function perfisDespesas(largura) {
  const rot = `perfis ${largura}, as despesas (Geral)`;
  const s = await abre("geral", largura);
  const P = ".sv.estrutura .perfis";
  ok(await menu(s.page, "Perfis de acesso"), `${rot}: o menu abre os perfis de acesso`);
  await s.page.waitForSelector(P, { timeout: 10000 }).catch(() => null);
  ok(await clicar(s.page, `${P} button.linha`, "Secretário (1º e 2º)"), `${rot}: toca no cargo de secretário`);
  ok(await visivel(s.page, `${P} .desp [role=switch][aria-checked=false]`, "Despesas"), `${rot}: as despesas, desligadas`);
  ok(await clicar(s.page, `${P} .desp button`, "Despesas"), `${rot}: liga as despesas`);
  ok(await visivel(s.page, `${P} .desp [role=radio][aria-checked=true]`, "Cadastra e acompanha"), `${rot}: começa em "Cadastra e acompanha"`);
  ok(await visivel(s.page, `${P} .funcoes li`, "Cadastrar a despesa (a luz, a água, o aluguel)"), `${rot}: as funções das despesas na congregação`);
  ok(await clicar(s.page, `${P} .desp [role=radio]`, "Só vê"), `${rot}: escolhe "Só vê"`);
  ok(await visivel(s.page, `${P} .funcoes li`, "As despesas da congregação, só para ler"), `${rot}: as funções de quem só vê`);
  await foto(s, "perfis-despesas");
  const c1 = await cortes(s.page);
  ok(!c1.length, `${rot}: nada cortado`, c1);
  ok(await clicar(s.page, `${P} button`, "Salvar o perfil"), `${rot}: salva o perfil`);
  await calmo(s.page);
  const p = s.estado.pedidos.find((x) => x.caminho === "/estrutura/perfis/11" && x.metodo === "POST");
  ok(!!p && JSON.stringify(p.corpo) === JSON.stringify({ modulos: ["membros", "despesas_ver"] }), `${rot}: manda o secretário com "só vê" as despesas`, p && p.corpo);
  // o cargo da Geral: sem a chave das despesas (a Tesouraria Geral aceita e paga pelo Financeiro)
  if (largura < 700) ok(await clicar(s.page, `${P} button.link`, "‹ Voltar aos perfis"), `${rot}: volta aos perfis`);
  ok(await clicar(s.page, `${P} button.linha`, "Secretário Geral"), `${rot}: toca no Secretário Geral`);
  ok(!(await visivel(s.page, `${P} .desp`, "~Despesas")), `${rot}: o cargo da Geral não tem as despesas`);
  await fecha(s, rot);
}
// o Financeiro no perfil de um cargo da área (#330): "Entra inteiro" ou "Só os totais" (o pastor de área); nos outros níveis, só o módulo inteiro
async function perfisFinanceiro(largura) {
  const rot = `perfis ${largura}, o Financeiro (Geral)`;
  const s = await abre("geral", largura);
  const P = ".sv.estrutura .perfis";
  const MODO = `${P} [aria-label="O Financeiro do cargo"] [role=radio]`;
  ok(await menu(s.page, "Perfis de acesso"), `${rot}: o menu abre os perfis de acesso`);
  await s.page.waitForSelector(P, { timeout: 10000 }).catch(() => null);
  ok(await clicar(s.page, `${P} button.linha`, "Pastor de área"), `${rot}: toca no pastor de área`);
  ok(await visivel(s.page, `${MODO}[aria-checked=true]`, "Só os totais"), `${rot}: o Financeiro dele está em "Só os totais"`);
  ok(await visivel(s.page, `${P} .funcoes li`, "~entrou"), `${rot}: a função diz o que ele vê`, limpo(await textoTela(s.page)).slice(-600));
  await foto(s, "perfis-financeiro");
  const c1 = await cortes(s.page);
  ok(!c1.length, `${rot}: nada cortado`, c1);
  ok(await clicar(s.page, `${P} button.mod`, "~Financeiro") && !(await visivel(s.page, MODO, "Só os totais")), `${rot}: desliga o Financeiro`);
  ok(await clicar(s.page, `${P} button.mod`, "~Financeiro") && await visivel(s.page, `${MODO}[aria-checked=true]`, "Só os totais"), `${rot}: no pastor, ligar de novo começa em "Só os totais"`);
  ok(await clicar(s.page, MODO, "Entra inteiro"), `${rot}: escolhe "Entra inteiro"`);
  ok(await clicar(s.page, `${P} button`, "Salvar o perfil"), `${rot}: salva o perfil`);
  await calmo(s.page);
  const p = s.estado.pedidos.find((x) => x.caminho === "/estrutura/perfis/20" && x.metodo === "POST");
  ok(!!p && JSON.stringify(p.corpo) === JSON.stringify({ modulos: ["membros", "financeiro", "estrutura"] }), `${rot}: manda um ou outro, nunca os dois`, p && p.corpo);
  if (largura < 700) ok(await clicar(s.page, `${P} button.link`, "‹ Voltar aos perfis"), `${rot}: volta aos perfis`);
  ok(await clicar(s.page, `${P} button.linha`, "Secretário (1º e 2º)"), `${rot}: toca no cargo de secretário`);
  ok(await clicar(s.page, `${P} button.mod`, "~Financeiro") && !(await visivel(s.page, MODO, "Só os totais")), `${rot}: no cargo da congregação, ligar dá o módulo inteiro, sem a escolha`);
  await fecha(s, rot);
}
async function semCargo(largura) {
  const rot = `sem cargo ${largura} (Geral)`;
  const s = await abre("geral", largura);
  ok(await menu(s.page, "Perfis de acesso"), `${rot}: o menu abre os perfis de acesso`);
  ok(await clicar(s.page, ".sv.estrutura .perfis button", "Acesso sem cargo"), `${rot}: abre o acesso sem cargo`);
  await s.page.waitForSelector(".sv.estrutura .sem-cargo", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Os acessos sem cargo hoje") && t.includes("Lia Teste") && t.includes("Vila Nova · até 31/12"), `${rot}: a lista dos acessos sem cargo de hoje`, t.slice(-500));
  ok(/Até · no máximo \d{2}\/\d{2}/.test(t), `${rot}: o "Até" diz a data máxima, como no notebook (#204)`, t.match(/Até.{0,30}/)?.[0]);
  ok(await clicar(s.page, ".sv.estrutura .sem-cargo .hoje button", "Tirar"), `${rot}: "Tirar" aparece`);
  ok(await clicar(s.page, ".sv.estrutura .sem-cargo .hoje button", "Tirar agora"), `${rot}: pede a confirmação na linha ("Tirar agora")`);
  await calmo(s.page);
  ok(pediu(s.estado, "/estrutura/sem-cargo/8805", "POST"), `${rot}: tira pelo servidor (como no notebook)`);
  await fecha(s, rot);
}

// ---------------------------------------------------------------- áreas e números, cargos vagos, mapa e pedidos da agenda
async function areasNumeros(largura) {
  const rot = `áreas ${largura} (Geral)`;
  const s = await abre("geral", largura);
  ok(await menu(s.page, "Áreas e números"), `${rot}: o menu abre as áreas e os números`);
  await s.page.waitForSelector(".sv.estrutura .areas", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Sem área · 1 congregação"), `${rot}: o cartão das congregações sem área aparece`, t.slice(0, 600));
  await calmo(s.page);
  const c = await cortes(s.page);
  ok(!c.length, `${rot}: nada cortado nas áreas, antes de abrir a ficha`, c);
  ok(await clicar(s.page, ".sv.estrutura .areas button", "~Cidade Jardim"), `${rot}: toca na congregação sem área`);
  await calmo(s.page);
  ok(pediu(s.estado, "/estrutura/congregacoes/12"), `${rot}: abre a ficha dela`);
  await fecha(s, rot);
}
// congregação não se exclui (decisão dele de 30/12/2026): as fechadas só para ver, e a ficha só com "Mudar de área" e "Fechar ou juntar"
async function fechadasSemExcluir(largura) {
  const rot = `fechadas ${largura} (Geral)`;
  const semExcluir = async (page) => !/exclu|trazer de volta/i.test(await textoTela(page)) && !(await page.evaluate(() => [...document.querySelectorAll(".sv.estrutura button")].some((b) => /exclu/i.test(b.getAttribute("aria-label") || ""))));
  const s = await abre("geral", largura, { comFechadas: true });
  await menu(s.page, "Áreas e números");
  await s.page.waitForSelector(".sv.estrutura .areas", { timeout: 10000 }).catch(() => null);
  await calmo(s.page);
  let t = limpo(await textoTela(s.page));
  ok(/Fechadas · 2.*29.*Nova Betânia.*fechada.*31.*Monte Belo.*fechada em \d{2}\/\d{2}\/\d{4}/.test(t), `${rot}: o cartão diz o número, o nome e o dia de cada uma`, t.slice(0, 900));
  ok(await s.page.evaluate(() => { const c = [...document.querySelectorAll(".sv.estrutura .areas section, .sv.estrutura .areas .cartao")].find((x) => /^\s*Fechadas ·/.test(x.textContent)); return !!c && [...c.querySelectorAll("button")].map((b) => b.textContent.trim()).join() === "Reabrir,Reabrir"; }), `${rot}: cada fechada só tem o "Reabrir" (#277)`);
  ok(await semExcluir(s.page), `${rot}: nada de "Excluir" em Áreas e números`, t.slice(0, 900));
  await s.page.evaluate(() => { const c = [...document.querySelectorAll(".sv.estrutura .areas *")].find((x) => /^\s*Fechadas · 2\s*$/.test(x.textContent)); if (c) c.scrollIntoView({ block: "center" }); });
  await foto(s, "fechadas-areas");
  await clicar(s.page, ".sv.estrutura .areas button", "~Cidade Jardim");
  await s.page.waitForSelector(".sv.estrutura .ficha", { timeout: 10000 }).catch(() => null);
  await calmo(s.page);
  t = limpo(await textoTela(s.page));
  ok(t.includes("Mudar de área") && t.includes("Fechar ou juntar") && await semExcluir(s.page), `${rot}: a ficha tem "Mudar de área" e "Fechar ou juntar", e não tem "Excluir"`, t.slice(0, 900));
  await foto(s, "fechadas-ficha");
  ok(await clicar(s.page, ".sv.estrutura .ficha button", "~Fechar ou juntar"), `${rot}: abre "Fechar ou juntar"`);
  await calmo(s.page);
  t = limpo(await textoTela(s.page));
  ok(t.includes("Nenhuma outra congregação muda de número.") && t.includes("Cidade Jardim guarda o nº 12, e nenhuma outra usa esse número.") && !/desce|numeração nova/.test(t),
    `${rot}: fechar não mexe na numeração, e a tela diz`, t.slice(0, 900));
  await fecha(s, rot);
  const v = await abre("geral", largura);
  await menu(v.page, "Áreas e números");
  await v.page.waitForSelector(".sv.estrutura .areas", { timeout: 10000 }).catch(() => null);
  await calmo(v.page);
  ok(!limpo(await textoTela(v.page)).includes("Fechadas"), `${rot}: sem nenhuma fechada, o cartão não aparece`);
  await fim(v, rot);
}
// #277: reabrir a fechada, com o mesmo número e vazia; só com tudo preenchido e a senha
async function reabrirFechada(largura) {
  const rot = `reabrir ${largura} (Geral)`, U = "/estrutura-igrejas/reabrir/31";
  const s = await abre("geral", largura, { comFechadas: true });
  await menu(s.page, "Áreas e números");
  await s.page.waitForSelector(".sv.estrutura .areas", { timeout: 10000 }).catch(() => null);
  await calmo(s.page);
  await s.page.evaluate(() => document.querySelector('.sv.estrutura [aria-label="Reabrir Monte Belo"]')?.scrollIntoView({ block: "center" }));
  await foto(s, "reabrir-1-cartao");
  await s.page.evaluate(() => document.querySelector('.sv.estrutura [aria-label="Reabrir Monte Belo"]').click());
  await s.page.waitForSelector(".sv.estrutura .reabrir", { timeout: 10000 }).catch(() => null);
  await calmo(s.page);
  let t = limpo(await textoTela(s.page));
  for (const x of ["Monte Belo (nº 31) · fechada em 20/08/2026", "Monte Belo volta com o mesmo número, o 31.", "Nenhuma outra congregação muda de número.", "Ela volta vazia: os membros que saíram continuam onde estão.",
    "O histórico e o dinheiro de antes ficam com a área e o nome daquela época."]) ok(t.includes(x), `${rot}: diz "${x}"`, t.slice(0, 1200));
  const desligado = () => s.page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .reabrir button")].find((b) => b.textContent.includes("Reabrir com a minha senha")).disabled);
  const poe = (id, v) => s.page.evaluate((i, x) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true })); }, id, v);
  const valor = (id) => s.page.evaluate((i) => document.getElementById(i).value, id);
  const DO_LUGAR = "O CEP, o telefone e o lugar no mapa de antes saem: ponha os novos na ficha dela.";
  ok((await valor("re-area")) === "1" && (await valor("re-rua")) === "Rua Antiga, 10" && (await valor("re-bairro")) === "31" && !t.includes(DO_LUGAR), `${rot}: o lugar de antes vem preenchido`);
  // o ponto de culto traz a área e o bairro dele, e o endereço de antes sai
  await poe("re-ponto", "52");
  ok((await valor("re-area")) === "2" && (await valor("re-bairro")) === "32" && (await valor("re-rua")) === "", `${rot}: o ponto de culto traz a área e o bairro`);
  t = limpo(await textoTela(s.page));
  ok(t.includes(DO_LUGAR), `${rot}: em outro lugar, diz o que sai da ficha`);
  ok(t.includes("O ponto de culto de Liberdade sai da lista de Vila Nova, e os membros dele passam para Monte Belo.") && t.includes("Os membros de antes não voltam: continuam onde estão.") && !t.includes("volta vazia"),
    `${rot}: com o ponto, diz quem passa e não diz que volta vazia`, t.slice(0, 1200));
  const campos = [["re-rua", "Rua das Palmeiras, 45"], ["re-motivo", "O ponto de culto novo cresceu"], ["re-senha", "senha-de-mentira"]];
  for (const [id, v] of campos) { ok(await desligado(), `${rot}: sem ${id}, o botão fica desligado`); await poe(id, v); }
  await calmo(s.page);
  ok(!(await desligado()), `${rot}: com tudo, o botão liga`);
  await poe("re-em", "2026-08-19");
  ok(await desligado() && (await textoTela(s.page)).includes("A data vai do dia em que fechou (20/08/2026) até hoje."), `${rot}: antes de fechar, a data não vale`);
  await poe("re-em", HOJE_DOS_DADOS);
  ok((await textoTela(s.page)).includes("o pastor da Área 2 põe o dirigente"), `${rot}: diz quem põe o dirigente`);
  await s.page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
  await foto(s, "reabrir-2-formulario");
  if (largura < 700) { await rolarPara(s.page, ".sv.estrutura .reabrir button", "Reabrir com a minha senha"); await foto(s, "reabrir-3-fim"); }
  if (largura < 700) { const c = await cortes(s.page); ok(!c.length, `${rot}: nada cortado`, c); }
  await clicar(s.page, ".sv.estrutura .reabrir button", "Reabrir com a minha senha");
  const p = s.estado.pedidos.filter((x) => x.caminho === U && x.metodo === "POST");
  ok(p.length === 1 && JSON.stringify(p[0].corpo) === JSON.stringify({ areaId: 2, em: HOJE_DOS_DADOS, endereco: "Rua das Palmeiras, 45", bairroId: 32, pontoId: 52, motivo: "O ponto de culto novo cresceu", senha: "senha-de-mentira" }), `${rot}: o pedido que sai`, p);
  await fim(s, rot);
}
// #284: quem vem do ponto de culto e tinha cargo na mãe: a tela do reabrir diz os nomes antes e, no fim, fica com eles
async function reabrirComCargos(largura) {
  const rot = `reabrir com cargos ${largura} (Geral)`;
  const s = await abre("geral", largura, { comFechadas: true });
  await menu(s.page, "Áreas e números");
  await s.page.waitForSelector('.sv.estrutura [aria-label="Reabrir Monte Belo"]', { timeout: 10000 }).catch(() => null);
  await s.page.evaluate(() => document.querySelector('.sv.estrutura [aria-label="Reabrir Monte Belo"]').click());
  await s.page.waitForSelector("#re-ponto", { timeout: 10000 }).catch(() => null);
  const poe = (id, v) => s.page.evaluate((i, x) => { const e = document.getElementById(i); e.value = x; e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true })); }, id, v);
  await poe("re-ponto", "52");
  ok(!limpo(await textoTela(s.page)).includes("o cargo em Vila Nova"), `${rot}: o ponto sem ninguém da diretoria não traz o aviso`);
  for (const [id, v] of [["re-ponto", "51"], ["re-rua", "Rua das Palmeiras, 45"], ["re-motivo", "O ponto de culto novo cresceu"], ["re-senha", "senha-de-mentira"]]) await poe(id, v);
  await calmo(s.page);
  let t = limpo(await textoTela(s.page));
  ok(/Deixam o cargo em Vila Nova: Dc\. Otávio/.test(t) && t.includes("Continua dirigente de Vila Nova: Ev. Jonas Teste"), `${rot}: diz, antes, quem deixa o cargo e quem continua dirigente`, t.slice(0, 1500));
  if (largura < 700) await rolarPara(s.page, ".sv.estrutura .reabrir button", "Reabrir com a minha senha");
  await foto(s, "reabrir-cargos");
  await clicar(s.page, ".sv.estrutura .reabrir button", "Reabrir com a minha senha");
  await calmo(s.page);
  t = limpo(await textoTela(s.page));
  ok(t.includes("Monte Belo (nº 31) reabriu") && /Deixaram o cargo em Vila Nova: Dc\. Otávio/.test(t) && t.includes("Continua dirigente de Vila Nova"), `${rot}: no fim, a tela fica com os nomes`, t.slice(0, 900));
  await foto(s, "reabrir-cargos-feito");
  if (largura < 700) { const c = await cortes(s.page); ok(!c.length, `${rot}: nada cortado`, c); }
  ok(await clicar(s.page, ".sv.estrutura .reabrir button", "Ver a ficha dela"), `${rot}: dali, a ficha`);
  await fecha(s, rot);
}
async function vagosGeral(largura) {
  const rot = `vagos ${largura} (Geral)`;
  const s = await abre("geral", largura);
  ok(await clicar(s.page, ".sv.estrutura .painel button.abre", ""), `${rot}: o número dos vagos do painel abre os cargos vagos`);
  await s.page.waitForSelector(".sv.estrutura .vagos", { timeout: 10000 }).catch(() => null);
  const ns = await nums(s.page, ".sv.estrutura .vagos");
  ok(ns.length === 4 && ns.some((x) => x.startsWith("2 esperando")), `${rot}: os 4 números do notebook aparecem`, ns);
  const linhas = () => s.page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .vagos .lista-cel li")].filter((x) => x.offsetParent !== null).length);
  ok(await linhas() === 3, `${rot}: de início, os 3 vagos`);
  ok(await clicar(s.page, ".sv.estrutura .vagos .filtro button", "Candidatura"), `${rot}: a pílula "Candidatura" aparece e filtra`);
  ok(await linhas() === 1 && limpo(await textoTela(s.page)).includes("Dirigente · Monte Sião"), `${rot}: fica só o vago por candidatura`);
  await foto(s, "vagos-geral-causa");
  await fecha(s, rot);
}
// a Geral põe qualquer cargo, em qualquer lugar (#216): dos vagos e da ficha da área, no celular e no notebook
const textoDaPosse = (page) => page.evaluate(() => (document.querySelector(".sv.estrutura .posse") || {}).textContent || "");
async function geralPoe(largura) {
  const rot = `a Geral põe ${largura}`;
  const noNotebook = largura >= 1000;
  const linha = noNotebook ? ".sv.estrutura .vagos .tab .resolve" : ".sv.estrutura .vagos .lista-cel button";
  const vagos = async (importado) => {
    const s = await abre("geral", largura, { importado });
    await clicar(s.page, ".sv.estrutura .painel button.abre", "");
    await s.page.waitForSelector(".sv.estrutura .vagos", { timeout: 10000 }).catch(() => null);
    return s;
  };
  let s = await vagos(true);
  ok(await linhasVisiveis(s.page, noNotebook ? linha : ".sv.estrutura .vagos .lista-cel .acao") === 3, `${rot}: cada cargo que nunca teve ninguém tem o caminho para pôr`);
  if (noNotebook) {
    const botoes = await s.page.evaluate((q) => [...document.querySelectorAll(q)].map((x) => ({ t: x.textContent.trim(), cabe: x.closest("td").scrollWidth <= x.closest("td").clientWidth })), linha);
    ok(["pôr outro ›", "pôr o 1º ›", "a Geral põe outro ›"].every((t) => botoes.some((b) => b.t === t && b.cabe)), `${rot}: o botão diz o que falta, inteiro (os textos do servidor)`, botoes);
  }
  await foto(s, "geral-poe-vagos");
  ok(await clicar(s.page, linha, noNotebook ? "" : "~Vice-dirigente"), `${rot}: toca no vice-dirigente de Vila Nova`);
  await s.page.waitForSelector("#posse-quem", { timeout: 10000 }).catch(() => null);
  let t = limpo(await textoDaPosse(s.page));
  ok(t.includes("o dirigente ou a Geral põe"), `${rot}: abre o "Preencher o cargo", com quem põe`, t.slice(0, 500));
  await foto(s, "geral-poe-preencher");
  await s.page.click("#posse-quem");
  await s.page.keyboard.type("Lia");
  await s.page.waitForFunction(() => /transfira primeiro/.test(document.querySelector(".sv.estrutura .posse").textContent), { timeout: 10000 }).catch(() => null);
  t = limpo(await textoDaPosse(s.page));
  ok(t.includes("Lia Teste é membro de Monte Sião. Para este cargo, transfira primeiro para Vila Nova.") && !t.includes("Ninguém com esse nome"),
    `${rot}: quem é de outra congregação: diz onde é membro e o que fazer`, t.slice(0, 700));
  await foto(s, "geral-poe-de-outra");
  await fecha(s, `${rot} (vagos)`);
  s = await vagos(false);
  await foto(s, "geral-poe-causas");
  if (noNotebook) {
    const textos = await s.page.evaluate((q) => [...document.querySelectorAll(q)].map((x) => x.textContent.trim()), linha);
    ok(["o 2º subir a 1º ›", "pôr o dirigente ›", "escolher o novo 2º ›"].every((x) => textos.includes(x)), `${rot}: e o de cada causa`, textos);
  }
  ok(await clicar(s.page, linha, noNotebook ? "" : "~1º tesoureiro"), `${rot}: toca no 1º tesoureiro que saiu`);
  await calmo(s.page);
  ok(pediu(s.estado, "/estrutura/subir/8801"), `${rot}: abre o "O 2º passa a 1º"`);
  await fecha(s, `${rot} (subir)`);
  s = await abre("geral", largura);
  ok(await clicar(s.page, ".sv.estrutura .painel button", "~Área 2"), `${rot}: o painel abre a Área 2`);
  await s.page.waitForSelector(".sv.estrutura .ficha", { timeout: 10000 }).catch(() => null);
  ok(await clicar(s.page, ".sv.estrutura .ficha button", "~Preencher"), `${rot}: a ficha da área tem o "Preencher" do tesoureiro da área`);
  await s.page.waitForSelector("#posse-quem", { timeout: 10000 }).catch(() => null);
  t = limpo(await textoDaPosse(s.page));
  ok(t.includes("A diretoria da área, o pastor de área ou a Geral põe."), `${rot}: abre o "Preencher o cargo" da área`, t.slice(0, 500));
  await fecha(s, `${rot} (área)`);
}
// #325: quem veio da planilha e ainda não tem a ficha completa aparece na busca, e a ficha se completa no mesmo quadro, num toque só com a posse
async function completarNoCargo(largura) {
  const ANA = { membroId: 620, nome: "Ana Teste", matricula: 1620, funcao: "em comunhão", congregacao: "Vila Nova", membroDesde: "2015-02-01", diasDeMembro: 4000, podeAPartirDe: null, aindaNaoPode: null };
  const JOAO = { ...ANA, membroId: 630, nome: "João Batista dos Santos Albuquerque Teste", matricula: 810030, membroDesde: null, diasDeMembro: null, completar: true };
  const FICHA = { matricula: 630, nascimento: "1980-05-04", congregacaoId: 7, formaAdmissao: "BATISMO", dataAdmissao: "2010-03-12" };
  const POSSE = ".sv.estrutura .posse", BOTAO = "Completar a ficha e pôr no cargo";
  const responderAqui = (caso) => (estado, metodo, u, corpo) => {
    const p = u.pathname.replace(/^\/api/, "");
    const guarda = (r, status) => { estado.pedidos.push({ caminho: p, metodo, corpo }); return { status: status || 200, corpo: r }; };
    if (p === "/estrutura/inicio") { const r = responder(estado, metodo, u, corpo); r.corpo = { ...r.corpo, hoje: "2026-12-30" }; return r; }
    if (p === "/estrutura/candidatos") return guarda({ sucesso: true, lista: [ANA, JOAO] });
    if (p === "/estrutura/candidatos/630") return guarda({ sucesso: true, jaTem: null, completar: caso.motivo ? { pode: false, motivo: caso.motivo } : { pode: true, ficha: { ...FICHA, ...caso.ficha } } });
    if (p === "/arrolamento/completar") return guarda({ sucesso: true, mensagem: "Arrolamento completado.", proxima: null });
    if (p === "/estrutura/mandatos") return caso.recusa ? guarda({ sucesso: false, mensagem: caso.recusa }, 409)
      : guarda({ sucesso: true, mandatoId: 9901, termoId: null, rotulo: "Tesoureiro", lugar: "a Geral", nome: JOAO.nome, inicio: corpo.inicio, fim: corpo.fim }, 201);
    return responder(estado, metodo, u, corpo);
  };
  const posts = (s) => s.estado.pedidos.filter((x) => x.metodo === "POST" && /^\/(arrolamento|estrutura)\//.test(x.caminho)).map((x) => x.caminho);
  const mostrar = async (s, nome) => { if (FOTOS) { await s.page.evaluate(() => { const q = document.querySelector(".conteudo"); if (q) q.scrollTop = 0; window.scrollTo(0, 0); });
    await s.page.setViewport({ ...s.page.viewport(), height: largura < 700 ? 1500 : 1000 }); await pausa(200); await s.page.screenshot({ path: `${FOTOS}/325-${nome}-${largura}.png` }); } };
  const naBusca = async (caso) => {
    const s = await abrir("geral", largura, { extra: { daGeral: true }, responder: responderAqui(caso) });
    await clicar(s.page, ".sv.estrutura .painel button.abre", "");
    await s.page.waitForSelector(".sv.estrutura .vagos", { timeout: 10000 }).catch(() => null);
    await clicar(s.page, largura >= 1000 ? ".sv.estrutura .vagos .tab .resolve" : ".sv.estrutura .vagos .lista-cel button", "");
    await s.page.waitForSelector("#posse-quem", { timeout: 10000 }).catch(() => null);
    await s.page.click("#posse-quem"); await s.page.keyboard.type("joao");
    await s.page.waitForSelector(`${POSSE} .achados button`, { timeout: 10000 }).catch(() => null);
    return s;
  };
  const escolhido = async (caso) => { const s = await naBusca(caso); await clicar(s.page, `${POSSE} .achados button`, "~João Batista"); return s; };
  const botao = (s) => s.page.evaluate((q, t) => { const b = [...document.querySelectorAll(`${q} button`)].find((x) => x.offsetParent !== null && x.textContent.trim() === t); return b ? !b.disabled : null; }, POSSE, BOTAO);
  const data = async (s, v) => { await s.page.evaluate((x) => { const i = document.querySelector("#quando"); i.value = x; i.dispatchEvent(new Event("input", { bubbles: true })); }, v); await calmo(s.page); };
  let rot = `completar no cargo ${largura}`;
  let s = await naBusca({});
  let t = limpo(await textoDaPosse(s.page));
  ok(t.includes("matrícula 810.030 · Vila Novafalta completar a ficha") && t.includes("matrícula 1.620 · Vila Nova · membro desde 01/02/2015"), `${rot}: a busca mostra a matrícula, a congregação e a situação de cada um`, t);
  await mostrar(s, "1-busca");
  ok(await clicar(s.page, `${POSSE} .achados button`, "~João Batista"), `${rot}: quem falta completar pode ser escolhido`);
  t = limpo(await textoDaPosse(s.page));
  ok(t.includes("Falta completar a ficha.") && t.includes("Batismo nas águas") && (await s.page.evaluate(() => document.querySelector("#quando").value)) === "2010-03-12", `${rot}: os campos abrem no quadro, com o que veio da planilha`, t);
  ok((await botao(s)) === true && !(await visivel(s.page, `${POSSE} button`, "Dar a posse")), `${rot}: um botão só`);
  ok((await s.page.evaluate(() => document.querySelector("#posse-inicio").value)) === "2027-01-01", `${rot}: "Começa em" continua com 01/01/2027`);
  await mostrar(s, "2-quadro");
  await clicar(s.page, `${POSSE} button`, BOTAO);
  const [c, m] = s.estado.pedidos.filter((x) => x.metodo === "POST" && /completar|mandatos/.test(x.caminho));
  ok(posts(s).join() === "/arrolamento/completar,/estrutura/mandatos" && JSON.stringify(c.corpo) === JSON.stringify({ matricula: 630, situacao: "EM_COMUNHAO", formaAdmissao: "BATISMO", dataAdmissao: "2010-03-12" })
    && m.corpo.membroId === 630 && m.corpo.inicio === "2027-01-01", `${rot}: completa e põe no cargo, nesta ordem, uma vez cada`, [posts(s), c && c.corpo, m && m.corpo]);
  ok((await s.page.evaluate(() => document.body.innerText)).includes("Ficha completa. Pronto: o João"), `${rot}: o aviso diz as duas coisas`);
  await fecha(s, rot);

  rot = `completar no cargo ${largura} (o cargo é recusado depois)`;
  s = await escolhido({ recusa: "Ana e João são cunhados: quem é parente de alguém da Diretoria não pode ser do Conselho Fiscal." });
  await clicar(s.page, `${POSSE} button`, BOTAO);
  t = limpo(await textoDaPosse(s.page));
  ok(t.includes("A ficha ficou completa, mas a pessoa não entrou no cargo. Ana e João são cunhados"), `${rot}: a tela diz as duas coisas`, t.slice(-500));
  ok((await botao(s)) === null && !(await visivel(s.page, `${POSSE} .completar`, "")), `${rot}: os campos da ficha saem`);
  await mostrar(s, "3-recusado");
  await clicar(s.page, `${POSSE} button`, "Dar a posse");
  ok(posts(s).join() === "/arrolamento/completar,/estrutura/mandatos,/estrutura/mandatos", `${rot}: a segunda vez só põe no cargo`, posts(s));
  await fecha(s, rot);

  rot = `completar no cargo ${largura} (quem não completa cadastro)`;
  s = await escolhido({ motivo: "Falta completar a ficha desta pessoa, e o seu acesso não completa fichas. Peça à secretaria de Vila Nova, à da área ou à Geral. Depois, ponha no cargo." });
  t = limpo(await textoDaPosse(s.page));
  ok(t.includes("Peça à secretaria de Vila Nova, à da área ou à Geral.") && (await botao(s)) === false && !(await visivel(s.page, "#quando", "")), `${rot}: vê a quem pedir, e o botão não vai`, t);
  await mostrar(s, "4-a-quem-pedir");
  await fecha(s, rot);

  rot = `completar no cargo ${largura} (o que não deixa ter cargo)`;
  s = await escolhido({ ficha: { formaAdmissao: null, dataAdmissao: "2026-12-01" } });
  t = limpo(await textoDaPosse(s.page));
  ok(t.includes("Com essa data de entrada, ainda não pode ter cargo: são 90 dias de membro. Pode a partir de 01/03/2027.") && (await botao(s)) === false, `${rot}: os 90 dias aparecem assim que se escolhe`, t);
  await mostrar(s, "5-noventa-dias");
  await data(s, "2020-01-05");
  ok((await botao(s)) === true, `${rot}: com a data certa, o botão volta`);
  await clicar(s.page, `${POSSE} button`, BOTAO);
  ok(limpo(await textoDaPosse(s.page)).includes("Escolha como a pessoa entrou.") && !posts(s).length, `${rot}: o campo vazio é cobrado, sem mandar nada`, posts(s));
  await clicar(s.page, `${POSSE} [role=radio]`, "Congregado");
  ok(limpo(await textoDaPosse(s.page)).includes("Só quem está em comunhão pode ter cargo.") && (await botao(s)) === false, `${rot}: o congregado não tem cargo`);
  await fecha(s, rot);

  // o banco devagar: até a resposta, a pessoa, as datas e a ficha não se trocam (o cargo é de quem estava no quadro na hora do toque)
  rot = `completar no cargo ${largura} (trocar durante o envio)`;
  s = await escolhido({});
  await s.page.evaluate(() => { const f = window.fetch; window.fetch = (u, i) => (String(u && u.url ? u.url : u).includes("/arrolamento/completar") ? new Promise((r) => setTimeout(r, 1500)).then(() => f(u, i)) : f(u, i)); });
  await s.page.evaluate((q, b) => [...document.querySelectorAll(`${q} button`)].find((x) => x.offsetParent !== null && x.textContent.trim() === b).click(), POSSE, BOTAO);
  await pausa(200);
  const preso = await s.page.evaluate((q) => { const b = [...document.querySelectorAll(`${q} button`)].find((x) => x.textContent.trim() === "Trocar"); const d = !!b && b.disabled; if (b) b.click();
    return { trocar: d, inicio: !!document.querySelector("#posse-inicio")?.disabled, fim: !!document.querySelector("#posse-fim")?.disabled, ficou: !!document.querySelector(`${q} .escolhido`) }; }, POSSE);
  ok(preso.trocar && preso.inicio && preso.fim && preso.ficou, `${rot}: "Trocar" e as datas esperam a resposta`, preso);
  await pausa(1800); await calmo(s.page);
  const doCargo = s.estado.pedidos.filter((x) => x.metodo === "POST" && x.caminho === "/estrutura/mandatos");
  ok(doCargo.length === 1 && doCargo[0].corpo.membroId === 630, `${rot}: o cargo vai para quem estava no quadro, uma vez só`, posts(s));
  await fecha(s, rot);
}
// o notebook dele (1366 px), uma vez só no grupo
const completarNoCargoNotebook = async (largura) => { if (largura === 390) await completarNoCargo(1366); };
// #242: a diretoria da Geral e o Conselho Fiscal, na mesma tela de pôr no cargo; o acesso deles, só para ler nos perfis
async function cargosDaGeral(largura) {
  const rot = `cargos da Geral ${largura}`;
  const noNotebook = largura >= 1000;
  const linha = noNotebook ? ".sv.estrutura .vagos .tab .resolve" : ".sv.estrutura .vagos .lista-cel button";
  const preencher = async (extra) => {
    const s = await abre("geral", largura, { daGeral: true, ...extra });
    await clicar(s.page, ".sv.estrutura .painel button.abre", "");
    await s.page.waitForSelector(".sv.estrutura .vagos", { timeout: 10000 }).catch(() => null);
    await clicar(s.page, ".sv.estrutura .vagos button.mais", "Ver todos (16)");
    return s;
  };
  const noTitular = async (s) => {
    const abriu = await s.page.evaluate((nb) => {
      const alvo = [...document.querySelectorAll(nb ? ".sv.estrutura .vagos .tab tr" : ".sv.estrutura .vagos .lista-cel button")]
        .find((x) => x.offsetParent !== null && /1º titular do conselho fiscal/i.test(x.textContent));
      const b = alvo && (nb ? alvo.querySelector(".resolve") : alvo);
      if (b) b.click();
      return !!b;
    }, noNotebook);
    await s.page.waitForSelector("#posse-quem", { timeout: 10000 }).catch(() => null);
    await s.page.click("#posse-quem"); await s.page.keyboard.type("Ana");
    await s.page.waitForFunction(() => /Ana Teste/.test(document.querySelector(".sv.estrutura .posse").textContent), { timeout: 10000 }).catch(() => null);
    const escolheu = await clicar(s.page, ".sv.estrutura .posse li button", "~Ana Teste") || await clicar(s.page, ".sv.estrutura .posse .achados button", "~Ana Teste");
    return abriu && escolheu;
  };
  let s = await preencher();
  ok(await linhasVisiveis(s.page, linha) >= 16, `${rot}: os 16 cargos da Geral aparecem, cada um com o caminho para pôr`, await linhasVisiveis(s.page, linha));
  await foto(s, "geral-242-vagos");
  ok(await noTitular(s), `${rot}: abre "Preencher o cargo" do 1º titular e escolhe a pessoa`);
  let t = limpo(await textoDaPosse(s.page));
  ok(t.includes("Os cargos da Geral dão o acesso da Geral: põe quem tem, na Geral, a Estrutura e as Permissões."), `${rot}: diz quem põe`, t.slice(0, 600));
  ok(t.includes("O cargo leva a cadeira na Geral e o acesso dele") && !t.includes("a chave do aparelho") && !t.includes("termo de posse"), `${rot}: diz o que o cargo leva (sem termo de posse)`, t.slice(-600));
  await foto(s, "geral-242-preencher");
  // "Começa em" 01/01 do ano que vem: a posse da virada
  const jan = `${new Date().getFullYear() + 1}-01-01`;
  await s.page.evaluate((d) => { const i = document.querySelector("#posse-inicio"); i.value = d; i.dispatchEvent(new Event("input", { bubbles: true })); }, jan);
  await calmo(s.page);
  t = limpo(await textoDaPosse(s.page));
  ok(/vira 1º titular do conselho fiscal em 01\/01/i.test(t) && t.includes("a partir de 01/01"), `${rot}: com "Começa em 01/01", diz que vale a partir de 01/01`, t.slice(-600));
  await rolarPara(s.page, ".sv.estrutura .posse button", "Dar a posse");
  await foto(s, "geral-242-janeiro");
  ok(await clicar(s.page, ".sv.estrutura .posse button", "Dar a posse"), `${rot}: "Dar a posse"`);
  const pedido = s.estado.pedidos.find((x) => x.caminho === "/estrutura/mandatos" && x.metodo === "POST");
  ok(!!pedido && pedido.corpo.cargoId === 70 && pedido.corpo.lugar.tipo === "GLOBAL" && pedido.corpo.membroId === 620 && pedido.corpo.inicio === jan, `${rot}: o pedido leva o cargo, a Geral, a pessoa e a data`, pedido && pedido.corpo);
  await foto(s, "geral-242-pronto");
  await fecha(s, `${rot} (pôr)`);
  // quem não tem as Permissões da Geral: a recusa do servidor aparece na tela, e nada se perde
  s = await preencher({ semPermissoes: true });
  await noTitular(s);
  await clicar(s.page, ".sv.estrutura .posse button", "Dar a posse");
  ok(await visivel(s.page, ".sv.estrutura .posse [role=alert]", "Os cargos da Geral dão o acesso da Geral: só põe"), `${rot}: sem as Permissões da Geral, a recusa aparece na tela`);
  await rolarPara(s.page, ".sv.estrutura .posse [role=alert]", "Os cargos");
  await foto(s, "geral-242-recusa");
  await fecha(s, `${rot} (recusa)`);
  // os perfis: o cargo da Geral é só para ler, e diz onde se muda
  s = await abre("geral", largura);
  ok(await menu(s.page, "Perfis de acesso"), `${rot}: o menu abre os perfis`);
  await s.page.waitForSelector(".sv.estrutura .perfis", { timeout: 10000 }).catch(() => null);
  for (const [nome, papel, texto] of [["Presidente", "Presidente", "Permissões › Papéis"], ["1º Titular do Conselho Fiscal", "Conselho Fiscal", "não lança nem paga"], ["1º Vice-Presidente", "Vice-Presidente", "Permissões › Papéis"]]) {
    ok(await clicar(s.page, ".sv.estrutura .perfis button", `~${nome}`), `${rot}: abre o perfil de ${nome}`);
    t = limpo(await textoTela(s.page));
    ok(t.includes(`O acesso deste cargo é o do papel “${papel}”, em Permissões › Papéis`) && t.includes(texto) && !(await visivel(s.page, ".sv.estrutura .perfis button", "Salvar o perfil")), `${rot}: ${nome}: diz o papel, sem o "Salvar"`, t.slice(-700));
    ok(await s.page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .perfis [role=switch]")].filter((x) => x.offsetParent !== null).every((x) => x.disabled)), `${rot}: ${nome}: os módulos não se mexem`);
    await foto(s, `geral-242-perfil-${papel.replace(/\W/g, "").toLowerCase()}`);
    if (!noNotebook) await clicar(s.page, ".sv.estrutura .perfis button.link", "~Voltar aos perfis");
  }
  await fecha(s, `${rot} (perfis)`);
}
async function mapaLocal(largura) {
  const rot = `mapa ${largura} (congregação, com os membros)`;
  const s = await abre("local", largura, { mapaComMembros: true });
  ok(await menu(s.page, "Mapa"), `${rot}: o menu abre o mapa`);
  await s.page.waitForSelector(".sv.estrutura .mapa .atalhos, .sv.estrutura .mapa .legenda", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("membro (o nome ao tocar)"), `${rot}: a legenda aparece`, t.slice(0, 600));
  ok(t.includes("Conferir os 2 do meio do bairro") && t.includes("Escolher o bairro de 1 ficha"), `${rot}: os dois atalhos aparecem`, t.slice(0, 800));
  await foto(s, "mapa-local-atalhos");
  await s.page.evaluate(() => { window.__membros = []; window.abrirMembrosCasca = (r) => window.__membros.push(r); });
  ok(await clicar(s.page, ".sv.estrutura .mapa .atalhos button", "~Abrir"), `${rot}: "Abrir" do meio do bairro`);
  ok(limpo(await textoTela(s.page)).includes("Movendo: Bruno Teste"), `${rot}: pega o 1º alfinete do meio do bairro`);
  const abrirSemBairro = await s.page.evaluate(() => {
    const bs = [...document.querySelectorAll(".sv.estrutura .mapa .atalhos button")].filter((b) => b.offsetParent !== null && /Abrir/.test(b.textContent || ""));
    const b = bs[bs.length - 1]; if (!b) return false; b.click(); return true;
  });
  await calmo(s.page);
  const foi = await s.page.evaluate(() => window.__membros);
  ok(abrirSemBairro && foi.length === 1 && foi[0].tela === "endereco" && foi[0].id === 604, `${rot}: "Abrir" do sem bairro leva ao endereço da ficha (Membros)`, foi);
  await fecha(s, rot);
}
async function mapaConta(largura) {
  for (const nivel of ["area", "geral"]) {
    const rot = `mapa ${largura} (${nivel === "area" ? "área" : "Geral"})`;
    const s = await abre(nivel, largura);
    ok(await menu(s.page, "Mapa"), `${rot}: o menu abre o mapa`);
    await s.page.waitForSelector(".sv.estrutura .mapa .legenda", { timeout: 10000 }).catch(() => null);
    const t = limpo(await textoTela(s.page));
    ok(t.includes("membros por bairro") && t.includes("ponto de culto"), `${rot}: a legenda aparece`, t.slice(0, 500));
    ok(await visivel(s.page, ".sv.estrutura button.pil", "Pontos de culto"), `${rot}: a camada "Pontos de culto" aparece`);
    if (nivel === "area") {
      // a lista do cartão "Membros por bairro" (não os nomes do desenho): os 5 mais perto e o mais longe, como no notebook
      const n = await s.page.evaluate(() => [...document.querySelectorAll(".sv.estrutura .mapa .lista li")].filter((x) => x.offsetParent !== null).length);
      ok(n === 6, `${rot}: os 5 bairros mais perto e o mais longe`, n);
    }
    await fecha(s, rot);
  }
}
async function pedidosAgenda(largura) {
  const rot = `pedidos ${largura} (Geral)`;
  const s = await abre("geral", largura);
  ok(await menu(s.page, "Agenda padrão"), `${rot}: o menu abre a agenda padrão`);
  ok(await clicar(s.page, ".sv.estrutura button", "Pedidos de mudança"), `${rot}: abre os pedidos de mudança`);
  await s.page.waitForSelector(".sv.estrutura .pedidos", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Cultos acrescentados nesta semana") && t.includes("Culto de jovens") && t.includes("Cidade Jardim"), `${rot}: os cultos acrescentados na semana aparecem`, t.slice(-600));
  await fecha(s, rot);
}

// ---------------------------------------------------------------- o endereço: fora da Geral, só o pedido (#222)
const END = ".sv.estrutura .end";
async function abreEndereco(nivel, largura, extra, peloAtalho) {
  const s = await abre(nivel, largura, extra);
  await menu(s.page, nivel === "area" ? "Congregações" : "Ficha da congregação");
  if (nivel === "area") await clicar(s.page, ".sv.estrutura button", "~Vila Nova");
  if (nivel === "geral") await escolherVendo(s.page, ".sv.estrutura", "Vila Nova");
  await s.page.waitForSelector(".sv.estrutura .ficha", { timeout: 10000 }).catch(() => null);
  if (peloAtalho) ok(await clicar(s.page, `.sv.estrutura .ficha button[aria-label*="endereço e do contato"], .sv.estrutura .ficha button[aria-label*="endereço e o contato"]`, peloAtalho),
    `ficha ${largura} (${nivel}): o cartão do endereço tem o atalho "${peloAtalho}"`);
  else await clicar(s.page, ".sv.estrutura .ficha button", largura >= 1000 ? "Endereço e site" : "Endereço");
  await s.page.waitForSelector(END, { timeout: 10000 }).catch(() => null);
  await calmo(s.page);
  return s;
}
const trocar = async (page, id, texto) => { await page.focus(`#${id}`); await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control"); await page.keyboard.type(texto); };
const mandou = (estado, rota) => estado.pedidos.filter((p) => p.metodo === "POST" && p.caminho === rota);
async function enderecoPedido(largura) {
  for (const nivel of ["local", "area"]) {
    const rot = `endereço ${largura} (${nivel === "local" ? "congregação" : "área"} pede)`;
    const s = await abreEndereco(nivel, largura, { recusaEndereco: true });
    let t = limpo(await textoTela(s.page));
    ok(t.includes("A Geral recusou o último pedido") && t.includes("O número está errado"), `${rot}: a última recusa mostra o motivo`, t.slice(0, 600));
    ok(!(await visivel(s.page, `${END} button`, "Guardar")), `${rot}: sem o "Guardar"`);
    ok(!(await visivel(s.page, `${END} label`, "~Por quê")), `${rot}: o porquê só aparece quando algo muda`);
    await trocar(s.page, "en-rua", "Avenida das Mangueiras, 1.250");
    ok(await s.page.evaluate((q) => [...document.querySelectorAll(q)].find((b) => /Mandar o pedido/.test(b.textContent))?.disabled, `${END} button`) === true, `${rot}: sem o porquê, o botão não manda`);
    ok(limpo(await s.page.evaluate(() => document.querySelector(".sv.estrutura .end .site").textContent)).includes("Rua Sete, 410"), `${rot}: a prévia do site continua com o de hoje`);
    await s.page.type("#en-motivo", "A congregação mudou de casa no sábado");
    if (nivel === "local") await foto(s, "endereco-pedir");
    ok(await clicar(s.page, `${END} button`, "~Mandar o pedido à Geral"), `${rot}: manda o pedido`);
    await s.page.waitForSelector(`${END} .hp`, { timeout: 10000 }).catch(() => null);
    const foi = mandou(s.estado, "/estrutura-agenda/pedir-endereco/7");
    ok(foi.length === 1 && foi[0].corpo && foi[0].corpo.endereco === "Avenida das Mangueiras, 1.250" && foi[0].corpo.motivo === "A congregação mudou de casa no sábado" && !("mapsUrl" in foi[0].corpo)
      && foi[0].corpo.visto?.endereco === "Rua Sete, 410", `${rot}: vai o pedido, com o porquê e a ficha que estava na tela, sem o link`, foi);
    ok(mandou(s.estado, "/estrutura-agenda/endereco/7").length === 0, `${rot}: nunca a gravação direta`);
    t = limpo(await textoTela(s.page));
    ok(t.includes("esperando a Geral") && t.includes("Avenida das Mangueiras, 1.250, ao lado") && t.includes("Rua Sete, 410") && t.includes("vale o de hoje"), `${rot}: o de hoje e o pedido, esperando a Geral`, t.slice(0, 700));
    if (nivel === "local") await foto(s, "endereco-esperando");
    await fecha(s, rot);
  }
}
async function enderecoGeral(largura) {
  const rot = `endereço ${largura} (a Geral responde)`;
  let s = await abreEndereco("geral", largura, { pedidoEndereco: true });
  ok(await visivel(s.page, `${END} button`, "Guardar"), `${rot}: a Geral guarda direto`);
  await foto(s, "endereco-geral-aviso");
  ok(await clicar(s.page, `${END} button`, "Ver o pedido ›"), `${rot}: a ficha avisa do pedido e leva a ele`);
  await s.page.waitForSelector(".sv.estrutura .pedidos .hp", { timeout: 10000 }).catch(() => null);
  let t = limpo(await textoTela(s.page));
  ok(t.includes("Hoje") && t.includes("Rua Sete, 410") && t.includes("Avenida das Mangueiras, 1.250") && t.includes("A congregação mudou de casa") && t.includes("Débora Teste, 1º secretário"),
    `${rot}: abre o de endereço (e não o dos cultos com o mesmo número), com o de hoje e o sugerido`, t.slice(0, 900));
  ok(t.includes("O lugar no mapa não muda junto"), `${rot}: avisa que o mapa não muda sozinho`);
  ok(t.includes("às 19h"), `${rot}: o pedido dos cultos continua na lista`);
  await foto(s, "pedidos-endereco");
  ok(await clicar(s.page, ".sv.estrutura .pedidos button", "Aceitar"), `${rot}: aceita`);
  await calmo(s.page);
  const foi = mandou(s.estado, "/estrutura-agenda/responder-endereco/71");
  ok(foi.length === 1 && foi[0].corpo.aceitar === true && mandou(s.estado, "/estrutura-agenda/responder/71").length === 0, `${rot}: a resposta vai ao pedido de endereço`, foi);
  await s.page.waitForFunction(() => !document.querySelector(".sv.estrutura .pedidos .hp"), { timeout: 10000 }).catch(() => null);
  t = limpo(await textoTela(s.page));
  ok(!t.includes("Avenida das Mangueiras") && t.includes("às 19h"), `${rot}: respondido, sai da lista; o dos cultos fica`, t.slice(0, 500));
  await fecha(s, `${rot} (aceitar)`);
  s = await abreEndereco("geral", largura, { pedidoEndereco: true });
  await clicar(s.page, `${END} button`, "Ver o pedido ›");
  await s.page.waitForSelector(".sv.estrutura .pedidos .hp", { timeout: 10000 }).catch(() => null);
  ok(await clicar(s.page, ".sv.estrutura .pedidos button", "Recusar"), `${rot}: "Recusar" pede o motivo`);
  await s.page.type("#pd-motivo", "Confira o número da casa");
  await clicar(s.page, ".sv.estrutura .pedidos button", "Recusar o pedido");
  const nao = mandou(s.estado, "/estrutura-agenda/responder-endereco/71");
  ok(nao.length === 1 && nao[0].corpo.aceitar === false && nao[0].corpo.motivo === "Confira o número da casa", `${rot}: recusa com o motivo`, nao);
  await fecha(s, `${rot} (recusar)`);
  // a ficha mudou depois do pedido: o primeiro "Aceitar" não vale; a tela traz o de hoje e a Geral decide de novo
  s = await abreEndereco("geral", largura, { pedidoEndereco: true, fichaMudou: false });
  await clicar(s.page, `${END} button`, "Ver o pedido ›");
  await s.page.waitForSelector(".sv.estrutura .pedidos .hp", { timeout: 10000 }).catch(() => null);
  await clicar(s.page, ".sv.estrutura .pedidos button", "Aceitar");
  await s.page.waitForFunction(() => /Rua Corrigida pela Geral/.test(document.querySelector(".sv.estrutura .pedidos .hp")?.textContent ?? ""), { timeout: 10000 }).catch(() => null);
  t = limpo(await s.page.evaluate(() => document.querySelector(".sv.estrutura .pedidos").textContent));
  ok(t.includes("Rua Corrigida pela Geral, 99") && t.includes("Avenida das Mangueiras, 1.250") && t.includes("A ficha mudou depois deste pedido: o endereço"), `${rot}: a ficha mudou depois: mostra o de hoje, o pedido e o aviso`, t.slice(0, 700));
  // o aviso fica junto dos botões, uma vez só: a faixa da casca repetia o texto por cima do "Aceitar" e do "Recusar"
  ok(!(await faixas(s.page)).length, `${rot}: a ficha mudou depois: nenhuma faixa por cima dos botões`, await faixas(s.page));
  await foto(s, "pedidos-endereco-mudou");
  await clicar(s.page, ".sv.estrutura .pedidos button", "Aceitar");
  await calmo(s.page);
  const duas = mandou(s.estado, "/estrutura-agenda/responder-endereco/71");
  ok(duas.length === 2 && duas[0].corpo.visto === undefined && duas[1].corpo.visto?.endereco === "Rua Corrigida pela Geral, 99", `${rot}: conferido, o segundo "Aceitar" leva o de hoje que ela viu`, duas);
  await fecha(s, `${rot} (a ficha mudou)`);
  // outra pessoa respondeu antes: o pedido sai da lista, e aí é a faixa que diz por quê
  s = await abreEndereco("geral", largura, { pedidoEndereco: true, jaRespondido: true });
  await clicar(s.page, `${END} button`, "Ver o pedido ›");
  await s.page.waitForSelector(".sv.estrutura .pedidos .hp", { timeout: 10000 }).catch(() => null);
  await clicar(s.page, ".sv.estrutura .pedidos button", "Aceitar");
  await s.page.waitForFunction(() => !document.querySelector(".sv.estrutura .pedidos .hp"), { timeout: 10000 }).catch(() => null);
  await calmo(s.page);
  const fx = await faixas(s.page);
  ok(fx.length === 1 && fx[0].includes("Este pedido já foi respondido"), `${rot}: já respondido: o pedido sai da lista e a faixa diz por quê, uma vez`, fx);
  await fecha(s, `${rot} (já respondido)`);
}
const faixas = (page) => page.evaluate(() => [...document.querySelectorAll("#toastContainer .toast")].map((x) => x.textContent.trim()));
// o atalho do cartão do endereço, no resumo da ficha (o notebook; no celular a aba é o caminho): a Geral edita, os outros pedem
async function enderecoAtalho(largura) {
  for (const [nivel, atalho, botao] of [["local", "Pedir mudança ›", "Mandar o pedido à Geral"], ["area", "Pedir mudança ›", "Mandar o pedido à Geral"], ["geral", "Editar ›", "Guardar"]]) {
    const s = await abreEndereco(nivel, largura, {}, atalho);
    ok(await visivel(s.page, `${END} button`, botao), `ficha ${largura} (${nivel}): o atalho abre o endereço com "${botao}"`);
    await fecha(s, `atalho do endereço ${largura} (${nivel})`);
  }
}

// ---------------------------------------------------------------- o meu acesso (Minha vida), a ficha da área e a área nova
async function meuAcesso(largura) {
  const rot = `meu acesso ${largura} (Minha vida)`;
  const s = await abre("local", largura);
  // a tela mora na Minha vida (a casca a monta em #mvTermo): aqui ela se monta no alto da página, pelo mesmo montarMeuAcesso da casca;
  // o "abrir o termo" da casca vira um espião
  const montou = await s.page.evaluate(async () => {
    window.__termos = [];
    window.abrirMeuTermoCasca = (id) => window.__termos.push(id);
    const alvo = document.createElement("div");
    alvo.id = "provaMeuAcesso";
    alvo.style.cssText = "position:relative;z-index:99999;background:#fff;padding:12px";
    document.body.prepend(alvo);
    const m = await carregarModuloSvelte("estrutura");
    m.montarMeuAcesso(alvo, ponteSvelteCasca("minhavida"), () => {});
    return true;
  }).catch((e) => String(e && e.message));
  ok(montou === true, `${rot}: a tela do meu acesso se monta`, montou);
  await s.page.waitForSelector("#provaMeuAcesso .meu-acesso .lista", { timeout: 10000 }).catch(() => null);
  await calmo(s.page);
  ok(await clicar(s.page, "#provaMeuAcesso button", "Ver os meus termos de posse"), `${rot}: "Ver os meus termos de posse" aparece e abre`);
  const t = limpo(await s.page.evaluate(() => (document.querySelector("#provaMeuAcesso") || {}).innerText || ""));
  ok(t.includes("Os meus termos de posse") && t.includes("Recepção do sistema"), `${rot}: a lista dos meus termos`, t.slice(-400));
  ok(await clicar(s.page, "#provaMeuAcesso button", "Ler e aceitar"), `${rot}: "Ler e aceitar" aparece`);
  ok((await s.page.evaluate(() => window.__termos)).includes(932), `${rot}: abre o termo para aceitar`);
  await fecha(s, rot);
}
async function fichaAreaCel(largura) {
  const rot = `ficha da área ${largura}`;
  const s = await abre("area", largura);
  ok(await menu(s.page, "Ficha da área"), `${rot}: o menu abre a ficha da área`);
  await s.page.waitForSelector(".sv.estrutura .ficha .lista-cel", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("A área") && t.includes("Pontos de culto 3, em 2 congregações") && t.includes("540 membros e 61 congregados"), `${rot}: o cartão "A área" aparece`, t.slice(-500));
  await fecha(s, rot);
}
// #284: a congregação nova que nasce de um ponto de culto diz, antes de confirmar, quem deixa o cargo que tem na mãe
async function congregacaoNova(largura) {
  const rot = `congregação nova ${largura} (Geral)`;
  const s = await abre("geral", largura);
  ok(await menu(s.page, "Áreas e números"), `${rot}: o menu abre as áreas e os números`);
  ok(await clicar(s.page, ".sv.estrutura .areas button", "Congregação nova"), `${rot}: abre a congregação nova`);
  await s.page.waitForSelector("#nova-ponto", { timeout: 10000 }).catch(() => null);
  const vai = async (ponto) => { await s.page.select("#nova-ponto", ponto); await calmo(s.page); return limpo(await textoTela(s.page)); };
  const semNinguem = await vai("52");
  ok(!semNinguem.includes("o cargo em Vila Nova") && !semNinguem.includes("dirigente de Vila Nova"), `${rot}: o ponto sem ninguém da diretoria não traz o aviso`);
  const t = await vai("51");
  ok(t.includes("Deixam o cargo em Vila Nova: Dc. Otávio Moreira dos Santos Teste, 2º secretário (2026); Ir. Joana Teste, 1º tesoureiro (2027). O cargo da área ou da Geral continua."),
    `${rot}: o aviso diz quem deixa o cargo, e qual`, t.slice(-700));
  ok(t.includes("Continua dirigente de Vila Nova: Ev. Jonas Teste, até outra pessoa ser posta no cargo."), `${rot}: e quem continua dirigente da mãe`, t.slice(-700));
  await rolarPara(s.page, ".sv.estrutura .nova *", "Deixam o cargo");
  await foto(s, "congregacao-nova-cargos");
  // o caminho inteiro: cadastrar com a senha; o fim fica na tela, com os nomes de quem deixou o cargo
  const cadastrar = async (ponto) => {
    await s.page.select("#nova-ponto", ponto);
    await s.page.type("#nova-nome", "Altamira Teste"); await s.page.type("#nova-senha", "senha-de-mentira");
    return clicar(s.page, ".sv.estrutura .nova button", "Cadastrar com a minha senha");
  };
  ok(await cadastrar("51"), `${rot}: cadastra com a senha`);
  const fimDaTela = limpo(await textoTela(s.page));
  ok(fimDaTela.includes("Altamira Teste (nº 41) cadastrada") && fimDaTela.includes("Deixaram o cargo em Vila Nova: Dc. Otávio Moreira dos Santos Teste, 2º secretário (2026); Ir. Joana Teste, 1º tesoureiro (2027); Lúcia Teste, 1º secretário (2026).")
    && fimDaTela.includes("Continua dirigente de Vila Nova: Ev. Jonas Teste"), `${rot}: o fim diz os nomes de quem deixou o cargo e do dirigente que continua`, fimDaTela.slice(-700));
  await foto(s, "congregacao-nova-feito");
  ok(await clicar(s.page, ".sv.estrutura .nova button", "Ver as áreas e os números") && await visivel(s.page, ".sv.estrutura .areas button", "Congregação nova"), `${rot}: e volta às áreas`);
  await clicar(s.page, ".sv.estrutura .areas button", "Congregação nova");
  await s.page.waitForSelector("#nova-ponto", { timeout: 10000 }).catch(() => null);
  ok(await cadastrar("52") && await visivel(s.page, ".sv.estrutura .areas button", "Congregação nova"), `${rot}: sem ninguém com cargo, vai direto às áreas, como antes`);
  await fecha(s, rot);
}
async function areaNova(largura) {
  const rot = `área nova ${largura} (Geral)`;
  const s = await abre("geral", largura);
  ok(await menu(s.page, "Áreas e números"), `${rot}: o menu abre as áreas e os números`);
  ok(await clicar(s.page, ".sv.estrutura .areas button", "Área nova"), `${rot}: abre a área nova`);
  await s.page.waitForSelector(".sv.estrutura .nova", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("O que vai acontecer") && t.includes("O mapa e o site mostram a área nova."), `${rot}: "O que vai acontecer" aparece antes de criar`, t.slice(-500));
  await fecha(s, rot);
}

// o painel, que é a 1ª tela de cada nível: nada cortado (o medidor achou "o cargo do Marcos Teste ac…" a 360 px)
async function painelInteiro(largura) {
  for (const nivel of ["local", "area", "geral"]) {
    const rot = `painel ${largura} (${nivel === "local" ? "congregação" : nivel === "area" ? "área" : "Geral"})`;
    const s = await abre(nivel, largura);
    await s.page.waitForSelector(".sv.estrutura .painel", { timeout: 10000 }).catch(() => null);
    await fecha(s, rot);
  }
}

// os domingos do mês (a Geral): a prévia "Como fica nos próximos meses"
async function domingosMes(largura) {
  const rot = `domingos do mês ${largura} (Geral)`;
  const s = await abre("geral", largura, { comoFica: true });
  ok(await menu(s.page, "Agenda padrão"), `${rot}: o menu abre a agenda padrão`);
  ok(await clicar(s.page, ".sv.estrutura .padrao button", "Mudar"), `${rot}: abre os domingos do mês`);
  await s.page.waitForSelector(".sv.estrutura .doms", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Como fica nos próximos meses") && t.includes("Novembro") && t.includes("Culto de missões"), `${rot}: a prévia dos próximos meses aparece`, t.slice(-500));
  await rolarPara(s.page, ".sv.estrutura .meses", "");
  await foto(s, "domingos-geral-meses");
  await fecha(s, rot);
}

// ---------------------------------------------------------------- o que só o notebook mostrava (#163, I-3 do portão)
async function viradaCel(largura) {
  const rot = `virada ${largura} (Geral, dezembro)`;
  const s = await abre("geral", largura, { dezembro: true });
  ok(await clicar(s.page, ".sv.estrutura .painel button.aviso", "~A diretoria geral de 2027"), `${rot}: o aviso do painel abre a virada`);
  await s.page.waitForSelector(".sv.estrutura .virada .nums", { timeout: 10000 }).catch(() => null);
  const ns = await nums(s.page, ".sv.estrutura .virada");
  ok(ns.length === 4 && ns.some((x) => x.startsWith("14 dias até a virada")), `${rot}: os 4 números do notebook (com os dias até a virada)`, ns);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("O que vai acontecer") && t.includes("Quem não continua perde o cargo e o acesso em 31/12"), `${rot}: "O que vai acontecer" antes do botão`, t.slice(-600));
  await foto(s, "virada-numeros");
  await fecha(s, rot);
}
async function painelDezembro(largura) {
  let rot = `painel ${largura} (congregação, dezembro)`;
  let s = await abre("local", largura, { dezembro: true });
  await s.page.waitForSelector(".sv.estrutura .painel", { timeout: 10000 }).catch(() => null);
  let t = limpo(await textoTela(s.page));
  ok(t.includes("Vencem em 31/12") && t.includes("Pr. Abel Teste") && t.includes("1ª secretária · desde 2025") && t.includes("Em janeiro, o dirigente põe a diretoria de 2027."),
    `${rot}: quem vence em 31/12, com o cargo, e a nota`, t.slice(-600));
  await rolarPara(s.page, ".sv.estrutura .painel .vencem", "");
  await foto(s, "painel-dezembro-local");
  await fecha(s, rot);
  rot = `painel ${largura} (Geral, dezembro)`;
  s = await abre("geral", largura, { dezembro: true });
  await s.page.waitForSelector(".sv.estrutura .painel .lista-cel", { timeout: 10000 }).catch(() => null);
  const LI = ".sv.estrutura .painel .lista-cel li";
  ok(await linhasVisiveis(s.page, LI) === 2, `${rot}: de início, as 2 áreas com coisa`, await linhasVisiveis(s.page, LI));
  ok(await clicar(s.page, ".sv.estrutura .painel button", "Ver todas as 3"), `${rot}: "Ver todas as 3 ›" aparece e abre`);
  ok(await linhasVisiveis(s.page, LI) === 3, `${rot}: as 3 áreas, também a que está em dia`, await linhasVisiveis(s.page, LI));
  t = limpo(await textoTela(s.page));
  ok(t.includes("1 sem dirigente") && t.includes("2027 pronta: 8 de 36") && t.includes("2027 pronta: 5 de 5"), `${rot}: o sem dirigente e o ano que vem de cada área`, t.slice(-600));
  await fecha(s, rot);
}
async function telasDoNotebook(largura) {
  let rot = `termos ${largura} (congregação): pôs no cargo`;
  let s = await abre("local", largura);
  ok(await menu(s.page, "Termos de posse"), `${rot}: o menu abre os termos`);
  await s.page.waitForSelector(".sv.estrutura .termos .lista-cel", { timeout: 10000 }).catch(() => null);
  ok(limpo(await textoTela(s.page)).includes("pôs no cargo: Pr. Abel Teste"), `${rot}: quem pôs no cargo, em cada termo`);
  await fecha(s, rot);
  rot = `ficha ${largura} (congregação): as pessoas e o fim do mandato`;
  s = await abre("local", largura);
  ok(await menu(s.page, "Ficha da congregação"), `${rot}: o menu abre a ficha`);
  await s.page.waitForSelector(".sv.estrutura .ficha", { timeout: 10000 }).catch(() => null);
  let t = limpo(await textoTela(s.page));
  ok(t.includes("312 membros (296 em comunhão)") && t.includes("58 crianças"), `${rot}: as crianças e os em comunhão`, t.slice(0, 700));
  ok(t.includes("até 31/12/2026"), `${rot}: o "até" do mandato de cada cargo`, t.slice(0, 700));
  await fecha(s, rot);
  rot = `mapa ${largura} (Geral): as escritas à mão`;
  s = await abre("geral", largura);
  ok(await menu(s.page, "Mapa"), `${rot}: o menu abre o mapa`);
  await s.page.waitForSelector(".sv.estrutura .mapa .aviso", { timeout: 10000 }).catch(() => null);
  ok(limpo(await textoTela(s.page)).includes("(4 fichas escritas à mão antes da lista)"), `${rot}: quantas fichas foram escritas à mão`);
  await fecha(s, rot);
  rot = `agenda padrão ${largura} (Geral): o que vai acontecer`;
  s = await abre("geral", largura);
  ok(await menu(s.page, "Agenda padrão"), `${rot}: o menu abre a agenda padrão`);
  await s.page.waitForSelector(".sv.estrutura .padrao", { timeout: 10000 }).catch(() => null);
  t = limpo(await textoTela(s.page));
  ok(t.includes("O que vai acontecer") && t.includes("O site de cada igreja mostra o tipo de cada domingo sozinho."), `${rot}: "O que vai acontecer"`, t.slice(-700));
  await fecha(s, rot);
  s = await abre("geral", largura, { semRascunho: true });
  ok(await menu(s.page, "Agenda padrão"), `${rot}: o menu abre a agenda sem nada a mandar`);
  await s.page.waitForSelector(".sv.estrutura .padrao", { timeout: 10000 }).catch(() => null);
  t = limpo(await textoTela(s.page));
  ok(t.includes("A agenda que vale foi mandada em 01/09/2026."), `${rot}: quando a agenda que vale foi mandada`, t.slice(-700));
  await fecha(s, rot);
  rot = `ficha da área ${largura}: ver no mapa`;
  s = await abre("area", largura);
  ok(await menu(s.page, "Ficha da área"), `${rot}: o menu abre a ficha da área`);
  await s.page.waitForSelector(".sv.estrutura .ficha", { timeout: 10000 }).catch(() => null);
  ok(await clicar(s.page, ".sv.estrutura .ficha button", "~Ver no mapa"), `${rot}: "Ver no mapa" aparece`);
  await calmo(s.page);
  ok(pediu(s.estado, "/estrutura-mapa/contagem"), `${rot}: abre o mapa da área`);
  await fecha(s, rot);
}

async function preencherJaTem(largura) {
  const rot = `pôr no cargo ${largura} (quem já tem cargo)`;
  const s = await abre("local", largura);
  ok(await menu(s.page, "Acessos dos cargos"), `${rot}: o menu abre os acessos`);
  ok(await clicar(s.page, ".sv.estrutura .acessos button", "Escolher"), `${rot}: "Escolher" abre o pôr no cargo`);
  await s.page.waitForSelector("#posse-quem", { timeout: 10000 }).catch(() => null);
  await s.page.click("#posse-quem");
  await s.page.keyboard.type("Ana");
  await s.page.waitForSelector(".sv.estrutura .posse .achados button", { timeout: 10000 }).catch(() => null);
  ok(await clicar(s.page, ".sv.estrutura .posse .achados button", "~Ana Teste"), `${rot}: escolhe a Ana Teste`);
  await calmo(s.page); await pausa(200);
  ok(pediu(s.estado, "/estrutura/candidatos/620"), `${rot}: pede o que ela já tem`);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Monte Sião e Vila Nova · hoje: só Monte Sião · pelo cargo de secretária e tesoureira") && t.includes("só Vila Nova · hoje: não entra"),
    `${rot}: "Hoje" e "Pelo cargo de" de cada módulo`, t.slice(-700));
  ok(t.includes("O que vai acontecer"), `${rot}: "O que vai acontecer" antes do botão`, t.slice(-700));
  await foto(s, "preencher-ja-tem");
  await fecha(s, rot);
}
async function pontoNovo(largura) {
  const rot = `ponto novo ${largura} (congregação)`;
  const s = await abre("local", largura);
  ok(await menu(s.page, "Cultos e pontos"), `${rot}: o menu abre os cultos e pontos`);
  ok(await clicar(s.page, ".sv.estrutura button", "Ver os 3"), `${rot}: "Ver os 3 ›" mostra os pontos`);
  ok(await clicar(s.page, ".sv.estrutura button", "+ Novo ponto"), `${rot}: "+ Novo ponto" abre o ponto novo`);
  await s.page.waitForSelector(".sv.estrutura .ponto", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("Os pontos de Vila Nova") && t.includes("Altamira · Quinta, 19h30") && t.includes("Liberdade"), `${rot}: os pontos que a congregação já tem`, t.slice(-600));
  await fecha(s, rot);
}
async function chegaramCel(largura) {
  const rot = `chegaram ${largura} (congregação)`;
  const s = await abre("local", largura, { chegaram: true });
  ok(await menu(s.page, "Ficha da congregação"), `${rot}: o menu abre a ficha`);
  await s.page.waitForSelector(".sv.estrutura .ficha", { timeout: 10000 }).catch(() => null);
  ok(await clicar(s.page, ".sv.estrutura button", "Ver quem chegou"), `${rot}: o aviso abre quem chegou`);
  await s.page.waitForSelector(".sv.estrutura .chegaram", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("O que muda para Vila Nova") && t.includes("O ponto de culto de Recanto agora é de Vila Nova."), `${rot}: "O que muda para Vila Nova"`, t.slice(-600));
  await fecha(s, rot);
}
async function modeloSalvo(largura) {
  const rot = `modelo salvo ${largura} (Geral)`;
  const s = await abre("geral", largura);
  ok(await menu(s.page, "Modelos do termo"), `${rot}: o menu abre os modelos`);
  ok(await clicar(s.page, ".sv.estrutura .modelos button", "+ Modelo novo"), `${rot}: abre o modelo novo`);
  await s.page.waitForSelector("#modelo-novo-nome", { timeout: 10000 }).catch(() => null);
  await s.page.click("#modelo-novo-nome");
  await s.page.keyboard.type("Recepção");
  ok(await clicar(s.page, ".sv.estrutura .novo button.chip", "Recepção do sistema"), `${rot}: escolhe o cargo`);
  await s.page.click(".sv.estrutura .novo .muda");
  await s.page.keyboard.type("recebe as pessoas e ajuda no cadastro do sistema");
  ok(await clicar(s.page, ".sv.estrutura .novo button", "Salvar o modelo"), `${rot}: salva o modelo`);
  await calmo(s.page); await pausa(200);
  ok(pediu(s.estado, "/termos-posse/modelos", "POST"), `${rot}: manda o modelo ao servidor`);
  const t = limpo(await textoTela(s.page));
  ok(t.includes("O que acontece agora") && t.includes("Os 2 termos desses cargos já aceitos em 2026"), `${rot}: "O que acontece agora", com os termos já aceitos`, t.slice(-700));
  await fecha(s, rot);
}

// ---------------------------------------------------------------- nomes do tamanho real (#163, I-4 do portão): nada cortado a 360 px
// As mesmas telas, com as respostas de nomes compridos (responderLongos, em dados-telas.js). Só a 360 px: a reticência não depende da
// largura, e o que quebra sem cortar na tela mais estreita também não corta nas outras.
const abreLongo = (nivel, extra) => abrir(nivel, 360, { responder: responderLongos, extra });
async function semCorte(s, rot, chegar) {
  if (chegar) ok(await chegar(), `nomes compridos, ${rot}: chega à tela`);
  await calmo(s.page); await pausa(150);
  const c = await cortes(s.page);
  ok(!c.length, `nomes compridos, ${rot}: nada cortado`, c);
}
const toca = (s, sel, texto) => () => clicar(s.page, `.sv.estrutura ${sel}`, texto);
async function longosTermos(largura) {
  if (largura !== 360) return;
  let s = await abreLongo("local");
  await semCorte(s, "termos (congregação)", () => menu(s.page, "Termos de posse"));
  await semCorte(s, "termos guardados (congregação)", toca(s, ".termos button", "Os termos guardados"));
  await fim(s, "nomes compridos, termos (congregação)");
  s = await abreLongo("geral", { presidente: true });
  await semCorte(s, "termos para assinar", () => menu(s.page, "Termos para assinar"));
  await foto(s, "longos-assinar");
  await semCorte(s, "termos para assinar, todos", toca(s, ".lote button", "Ver todos (8)"));
  await semCorte(s, "termos para assinar, esperando a pessoa", toca(s, ".lote .filtro button", "Esperando a pessoa"));
  await semCorte(s, "termos para assinar, já assinei", toca(s, ".lote .filtro button", "Já assinei"));
  await fim(s, "nomes compridos, termos para assinar");
  for (const nivel of ["geral", "area"]) {
    s = await abreLongo(nivel);
    ok(await menu(s.page, "Termos de posse"), `nomes compridos, guardados (${nivel}): o menu abre os termos`);
    await semCorte(s, `termos guardados (${nivel})`, toca(s, ".termos button", "Os termos guardados"));
    await fim(s, `nomes compridos, guardados (${nivel})`);
  }
}
async function longosAcessos(largura) {
  if (largura !== 360) return;
  let s = await abreLongo("local");
  await semCorte(s, "acessos (congregação)", () => menu(s.page, "Acessos dos cargos"));
  await semCorte(s, "preencher o cargo", toca(s, ".acessos button", "Escolher"));
  await fim(s, "nomes compridos, acessos (congregação)");
  s = await abreLongo("area");
  await semCorte(s, "acessos (área)", () => menu(s.page, "Acessos dos cargos"));
  await fim(s, "nomes compridos, acessos (área)");
  s = await abreLongo("geral");
  ok(await menu(s.page, "Perfis de acesso"), "nomes compridos, perfis: o menu abre os perfis");
  await semCorte(s, "perfis, o cargo", toca(s, ".perfis button.linha", "Secretário (1º e 2º)"));
  await semCorte(s, "perfis, quem tem este cargo", toca(s, ".perfis button", "Quem tem este cargo"));
  await fim(s, "nomes compridos, perfis");
  s = await abreLongo("geral");
  ok(await menu(s.page, "Perfis de acesso"), "nomes compridos, sem cargo: o menu abre os perfis");
  await semCorte(s, "acesso sem cargo", toca(s, ".perfis button", "Acesso sem cargo"));
  await semCorte(s, "acesso sem cargo, tirando", toca(s, ".sem-cargo .hoje button", "Tirar"));
  await fim(s, "nomes compridos, acesso sem cargo");
}
async function longosOutras(largura) {
  if (largura !== 360) return;
  // a virada do ano, com o "Pôr o novo ›" ao lado do nome, e quem chegou numa junção (#204, M-1 da reconferência do #190). Na virada, primeiro
  // com os nomes comuns: o "Pb. Caio Pereira dos Santos não continua · sai em 31/12" já cortava
  for (const [rot, abreVirada] of [["virada (nomes comuns)", () => abre("geral", 360, { dezembro: true })], ["virada", () => abreLongo("geral", { dezembro: true })]]) {
    const s = await abreVirada();
    await semCorte(s, rot, toca(s, ".painel button.aviso", "~A diretoria geral de 2027"));
    ok(limpo(await textoTela(s.page)).includes("não continua · sai em 31/12"), `nomes compridos, ${rot}: o "sai em 31/12" de quem não continua`);
    await rolarPara(s.page, ".sv.estrutura .virada h2", "Área 2");
    await foto(s, rot === "virada" ? "longos-virada" : "virada-lista");
    await semCorte(s, `${rot}, os pastores de área`, toca(s, ".virada .filtro button", "Pastores de área"));
    await fim(s, `nomes compridos, ${rot}`);
  }
  {
    const s = await abreLongo("local", { chegaram: true });
    ok(await menu(s.page, "Ficha da congregação"), "nomes compridos, quem chegou: o menu abre a ficha");
    await semCorte(s, "quem chegou", toca(s, "button", "Ver quem chegou"));
    await rolarPara(s.page, ".sv.estrutura .chegaram h2", "Os 2");
    await foto(s, "longos-chegaram");
    await fim(s, "nomes compridos, quem chegou");
  }
  const telas = [["geral", "cargos vagos (Geral)", (s) => toca(s, ".painel button.abre", "")()],
    ["geral", "áreas e números", (s) => menu(s.page, "Áreas e números")], ["area", "ficha da área", (s) => menu(s.page, "Ficha da área")],
    ["geral", "cultos (Geral)", (s) => menu(s.page, "Cultos e pontos")], ["area", "cultos (área)", (s) => menu(s.page, "Cultos e pontos")],
    ["local", "ficha da congregação", (s) => menu(s.page, "Ficha da congregação")]];
  for (const [nivel, rot, chegar] of telas) {
    const s = await abreLongo(nivel);
    await semCorte(s, rot, () => chegar(s));
    if (rot === "cargos vagos (Geral)") await foto(s, "longos-vagos");
    await fim(s, `nomes compridos, ${rot}`);
  }
  for (const nivel of ["local", "area", "geral"]) {
    const s = await abreLongo(nivel);
    await s.page.waitForSelector(".sv.estrutura .painel", { timeout: 10000 }).catch(() => null);
    await semCorte(s, `painel (${nivel})`);
    await fim(s, `nomes compridos, painel (${nivel})`);
  }
  const s = await abreLongo("local", { mapaComMembros: true });
  await semCorte(s, "mapa (congregação)", () => menu(s.page, "Mapa"));
  await fim(s, "nomes compridos, mapa (congregação)");
}

// ---------------------------------------------------------------- quem não pode não vê (#163, M-3 do portão)
// Os botões novos do celular seguem a mesma regra do notebook. Cada caso tem o seu positivo noutra cena (o "Escolher" em acessosLocal, os
// atalhos em mapaLocal, as pílulas da causa em vagosGeral, a caixa de marcar em assinar). Só a 360 px: a regra não depende da largura.
const trocando = (caminho, muda) => (estado, metodo, u, corpo) => {
  const r = responder(estado, metodo, u, corpo);
  if (r && r.corpo && caminho.test(u.pathname.replace(/^\/api/, ""))) r.corpo = muda(r.corpo);
  return r;
};
// #251: de 20 a 31/12 o "Começa em" já vem com 01/01 do ano que vem; com uma data deste ano, o aviso de quando o cargo acaba. O "hoje" é o do servidor.
async function fimDoAno(largura) {
  const LUGARES = {
    "congregação": async () => ["local", async (s) => { await menu(s.page, "Acessos dos cargos"); await clicar(s.page, ".sv.estrutura .acessos button", "Escolher"); }],
    "área": async () => ["geral", async (s) => {
      await clicar(s.page, ".sv.estrutura .painel button", "~Área 2");
      await s.page.waitForSelector(".sv.estrutura .ficha", { timeout: 10000 }).catch(() => null);
      await clicar(s.page, ".sv.estrutura .ficha button", "~Preencher");
    }],
    "Geral": async () => ["geral", async (s) => {
      await clicar(s.page, ".sv.estrutura .painel button.abre", "");
      await s.page.waitForSelector(".sv.estrutura .vagos", { timeout: 10000 }).catch(() => null);
      await clicar(s.page, largura >= 1000 ? ".sv.estrutura .vagos .tab .resolve" : ".sv.estrutura .vagos .lista-cel button", "");
    }]
  };
  const DIAS = [["2026-12-19", "2026-12-19"], ["2026-12-20", "2027-01-01"], ["2026-12-31", "2027-01-01"], ["2027-01-01", "2027-01-01"]];
  const datas = (page) => page.evaluate(() => ["#posse-inicio", "#posse-fim"].map((q) => (document.querySelector(q) || {}).value));
  const aviso = (page) => page.evaluate(() => { const a = document.querySelector(".sv.estrutura .posse .aviso-fim"); return a && a.offsetParent !== null ? a.textContent.trim() : ""; });
  const comeca = async (s, d) => {
    await s.page.evaluate((v) => { const i = document.querySelector("#posse-inicio"); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); }, d);
    await calmo(s.page);
  };
  for (const [lugar, comoAbre] of Object.entries(LUGARES)) {
    for (const [hoje, comeco] of DIAS) {
      const rot = `fim do ano ${largura} (${lugar}, ${hoje.slice(8)}/${hoje.slice(5, 7)})`;
      const [nivel, caminho] = await comoAbre();
      const s = await abrir(nivel, largura, { extra: { daGeral: lugar === "Geral" }, responder: trocando(/^\/estrutura\/inicio$/, (c) => ({ ...c, hoje })) });
      await caminho(s);
      await s.page.waitForSelector("#posse-inicio", { timeout: 10000 }).catch(() => null);
      ok((await datas(s.page)).join() === `${comeco},${comeco.slice(0, 4)}-12-31`, `${rot}: "Começa em" vem com ${comeco}`, await datas(s.page));
      ok((await aviso(s.page)) === "", `${rot}: sem aviso na data que vem escrita`, await aviso(s.page));
      const t = limpo(await textoDaPosse(s.page));
      ok(comeco > hoje ? /em 01\/01/.test(t) && !/ agora/.test(t) : / agora/.test(t), `${rot}: "O que vai acontecer" diz quando começa`, t.slice(-600));
      if (hoje === "2026-12-20") await foto(s, `251-${{ "congregação": "congregacao", "área": "area", "Geral": "geral" }[lugar]}-sugerido`);
      await comeca(s, hoje);
      const periodo = hoje === "2026-12-20" || hoje === "2026-12-31";
      ok((await aviso(s.page)) === (periodo ? "Este cargo acaba em 31/12/2026." : ""), `${rot}: escolhendo o próprio dia, ${periodo ? "o aviso diz quando acaba" : "nada de aviso"}`, await aviso(s.page));
      if (hoje === "2026-12-20") await foto(s, `251-${{ "congregação": "congregacao", "área": "area", "Geral": "geral" }[lugar]}-aviso`);
      if (periodo) { await comeca(s, "2027-01-01"); ok((await aviso(s.page)) === "" && (await datas(s.page))[1] === "2027-12-31", `${rot}: de volta a 01/01, o aviso sai`, await datas(s.page)); }
      await fecha(s, rot);
    }
  }
}
// #255: o cargo posto em dezembro para 01/01 aparece com quem começa e quando, no cargo vago e no de quem está até 31/12, sem corte com nome comprido.
// #242: o cargo da Geral que já existia: o aviso no painel, o "Confirmar" em dois toques e o que muda nas outras telas
async function confirmarCargo(largura) {
  const rot = `confirmar ${largura}`, notebook = largura >= 1000;
  const NOME = "Pr. João Batista dos Santos Albuquerque Teste";
  const aviso = (id, cargo, meu) => ({ chave: `confirmar:${id}`, icone: "chave", tom: "verm", titulo: `${cargo}: ${NOME}`, sub: "espera a confirmação de quem dá os acessos", meu,
    acao: meu ? { rotulo: "Confirmar", tela: "confirmar", mandatoId: id } : null, etiqueta: null, depois: "até confirmar, o cargo não dá o acesso nem a cadeira" });
  const responderAqui = (meu) => (estado, metodo, u, corpo) => {
    const p = u.pathname.replace(/^\/api/, "");
    if (p === "/estrutura/confirmar/9101" && metodo === "POST") {
      estado.pedidos.push({ caminho: p, metodo, corpo }); estado.confirmado = true;
      return { status: 200, corpo: { sucesso: true, mandatoId: 9101, rotulo: "Presidente", nome: NOME, inicio: "2026-01-01", fim: "2026-12-31" } };
    }
    const r = responder(estado, metodo, u, corpo);
    if (r && r.corpo && p === "/estrutura/painel") r.corpo = { ...r.corpo, precisa: [...(estado.confirmado ? [] : [aviso(9101, "Presidente", meu)]), aviso(9102, "1º Vice-Presidente", meu), ...r.corpo.precisa] };
    if (r && r.corpo && /^\/estrutura\/perfis\/\d+$/.test(p) && metodo === "GET") r.corpo = { ...r.corpo, pessoas: r.corpo.pessoas.map((x, i) => (i ? x : { ...x, valendo: false, espera: true })) };
    return r;
  };
  const linha = (page) => page.evaluate(() => { const b = [...document.querySelectorAll(".sv.estrutura .avisos .aviso")].find((x) => /^\s*Presidente:/.test(x.querySelector("strong").textContent));
    if (!b) return null;
    const cabe = [...b.querySelectorAll("strong, small, .acao")].every((e) => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= document.documentElement.clientWidth + 1);
    return { botao: b.tagName === "BUTTON", texto: b.textContent.replace(/\s+/g, " ").trim(), cabe }; });
  const pedidos = (s) => s.estado.pedidos.filter((x) => /^\/estrutura\/confirmar\//.test(x.caminho));
  let s = await abrir("geral", largura, { responder: responderAqui(true) });
  await s.page.waitForSelector(".sv.estrutura .avisos .aviso", { timeout: 10000 }).catch(() => null);
  let l = await linha(s.page);
  ok(l && l.botao && l.cabe && l.texto.includes("espera a confirmação de quem dá os acessos") && l.texto.includes("não dá o acesso nem a cadeira") && l.texto.endsWith(notebook ? "Confirmar ›" : "›"), `${rot}: o aviso está no alto, inteiro, com o caminho`, l);
  await foto(s, "242-confirmar");
  await clicar(s.page, ".sv.estrutura .avisos .aviso", "~Presidente: Pr. João"); await calmo(s.page);
  l = await linha(s.page);
  ok(l && l.cabe && l.texto.includes("Toque de novo para confirmar") && l.texto.endsWith(notebook ? "Sim, confirmar ›" : "Sim ›") && !pedidos(s).length, `${rot}: o 1º toque pergunta e não manda nada`, l);
  await foto(s, "242-confirmar-pergunta");
  await clicar(s.page, ".sv.estrutura .avisos .aviso", "~1º Vice-Presidente: Pr. João"); await calmo(s.page);
  l = await linha(s.page);
  ok(l && !l.texto.includes("Toque de novo") && !pedidos(s).length, `${rot}: tocar noutro cargo passa a pergunta para ele`, l);
  await clicar(s.page, ".sv.estrutura .avisos .aviso", "~Presidente: Pr. João"); await calmo(s.page);
  await clicar(s.page, ".sv.estrutura .avisos .aviso", "~Presidente: Pr. João");
  await s.page.waitForFunction(() => ![...document.querySelectorAll(".sv.estrutura .avisos .aviso strong")].some((x) => /^Presidente:/.test(x.textContent.trim())) && document.querySelector(".sv.estrutura .avisos"), { timeout: 10000 }).catch(() => null);
  ok(pedidos(s).length === 1 && pedidos(s)[0].caminho === "/estrutura/confirmar/9101" && (await linha(s.page)) === null, `${rot}: o 2º toque confirma, uma vez só, e o aviso sai do painel`, pedidos(s));
  await foto(s, "242-confirmado");
  await menu(s.page, "Perfis de acesso");
  await s.page.waitForSelector(".sv.estrutura .perfis", { timeout: 10000 }).catch(() => null);
  await clicar(s.page, ".sv.estrutura .perfis button", "~Presidente"); await calmo(s.page);
  await clicar(s.page, ".sv.estrutura .perfis button", "Quem tem este cargo"); await calmo(s.page);
  await rolarPara(s.page, ".sv.estrutura .perfis .quem", "~espera");
  ok(limpo(await textoTela(s.page)).includes("espera a confirmação"), `${rot}: em Perfis, quem tem o cargo aparece esperando a confirmação`);
  await foto(s, "242-confirmar-perfil");
  await fecha(s, rot);
  // quem não dá os acessos só vê o aviso, em "Tudo"
  s = await abrir("geral", largura, { responder: responderAqui(false) });
  await s.page.waitForSelector(".sv.estrutura .avisos .aviso", { timeout: 10000 }).catch(() => null);
  ok((await linha(s.page)) === null, `${rot}: quem não dá os acessos não o vê em "Só o que eu preciso resolver"`);
  await clicar(s.page, ".sv.estrutura .filtro button", notebook ? "Tudo do meu nível" : "Tudo"); await calmo(s.page);
  l = await linha(s.page);
  ok(l && !l.botao && l.cabe, `${rot}: e em "Tudo" vê o aviso, sem o botão`, l);
  await fecha(s, `${rot} (sem as Permissões)`);
}
// #271: "Tirar do cargo", das três entradas (a diretoria da ficha, "Quem tem este cargo" e o aviso do painel), com o motivo, a pergunta e a recusa.
async function tirarDoCargo(largura) {
  const notebook = largura >= 1000, NOME = "Pr. João Batista dos Santos Albuquerque Teste", MOTIVO = "Posto por engano: era outro irmão com o mesmo nome.";
  const telaDe = (id) => ({ sucesso: true, hoje: "2026-12-30", mandatoId: id, pessoa: NOME, rotulo: id === 9201 ? "1º secretário" : "Tesoureiro Geral",
    lugar: id === 9201 ? { tipo: "CONGREGACAO", id: 7, nome: "Vila Nova" } : { tipo: "GLOBAL", id: null, nome: "a Geral" }, situacao: id === 9201 ? "no cargo até 31/12/2026" : "espera a confirmação",
    vai: [{ icone: "fechar", forte: id === 9201 ? "O acesso que veio do cargo acaba na hora." : "O acesso e a cadeira que vieram do cargo acabam na hora.", texto: " Se a pessoa estiver com o sistema aberto, ela entra de novo." },
      { icone: "cadeado", forte: "O que foi dado à parte em Permissões não muda.", texto: " A senha e o cadastro também ficam." },
      { icone: "maleta", forte: "O cargo volta a ficar vago.", texto: " Outra pessoa pode entrar no mesmo dia." },
      { icone: "doc", forte: "Fica guardado quem tirou, quando e o motivo.", texto: " O termo já assinado e o histórico não se apagam." }] });
  const responderAqui = ({ pode = true, recusa = null } = {}) => (estado, metodo, u, corpo) => {
    const p = u.pathname.replace(/^\/api/, ""), t = /^\/estrutura\/tirar\/(\d+)$/.exec(p);
    if (t) {
      estado.pedidos.push({ caminho: p, metodo, corpo });
      if (metodo === "GET") return { status: 200, corpo: telaDe(Number(t[1])) };
      if (recusa) return { status: 409, corpo: { sucesso: false, mensagem: recusa } };
      estado.tirado = true;
      const x = telaDe(Number(t[1]));
      return { status: 200, corpo: { sucesso: true, mandatoId: x.mandatoId, rotulo: x.rotulo, lugar: x.lugar.nome, nome: NOME } };
    }
    const r = responder(estado, metodo, u, corpo);
    if (!r || !r.corpo || r.status !== 200) return r;
    if (p === "/estrutura/painel") r.corpo = { ...r.corpo, precisa: [...(estado.tirado ? [] : [{ chave: "confirmar:9101", icone: "chave", tom: "verm", titulo: `Tesoureiro Geral: ${NOME}`, sub: "espera a confirmação de quem dá os acessos", meu: true,
      acao: { rotulo: "Confirmar", tela: "confirmar", mandatoId: 9101 }, etiqueta: null, depois: "até confirmar, o cargo não dá o acesso nem a cadeira", tirar: 9101 }]), ...r.corpo.precisa] };
    if (/^\/estrutura\/(congregacoes|areas)\/\d+$/.test(p)) {
      let n = 0;
      r.corpo = { ...r.corpo, diretoria: { ...r.corpo.diretoria, linhas: r.corpo.diretoria.linhas.map((l) => (l.vago ? { ...l, proximo: { mandatoId: 9202, nome: NOME, inicio: "2027-01-01", texto: `${NOME} começa em 01/01/2027`, ...(pode ? { podeTirar: true } : {}) } }
        : { ...l, mandatoId: n ? 9300 + n : 9201, ...(n++ ? {} : { nome: NOME }), ...(pode ? { podeTirar: true } : {}) })) } };
    }
    if (/^\/estrutura\/perfis\/\d+$/.test(p) && metodo === "GET") r.corpo = { ...r.corpo, pessoas: [...r.corpo.pessoas.map((x, i) => ({ ...x, mandatoId: 9401 + i, ...(i ? {} : { podeTirar: true }) })),
      { mandatoId: 9450, nome: NOME, rotulo: "Presidente", lugar: "a Geral", numero: null, valendo: true, comeca: "2027-01-01", podeTirar: true }] };
    return r;
  };
  const pedidos = (s, metodo) => s.estado.pedidos.filter((x) => /^\/estrutura\/tirar\//.test(x.caminho) && x.metodo === metodo);
  const TELA = ".sv.estrutura .tirar";
  const abriu = (s) => s.page.waitForSelector("#tirar-motivo", { timeout: 10000 }).then(() => true).catch(() => false);
  const escrever = async (s, texto) => { await s.page.evaluate((v) => { const e = document.querySelector("#tirar-motivo"); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, texto); await calmo(s.page); };
  // o "Tirar ›" tem o nome de quem sai para o leitor de tela e, no celular, a altura do dedo
  const botoes = (page) => page.evaluate(() => [...document.querySelectorAll(".sv.estrutura button.tirar")].filter((b) => b.offsetParent !== null).map((b) => ({ rotulo: b.getAttribute("aria-label"), alto: Math.round(b.getBoundingClientRect().height), cabe: b.getBoundingClientRect().right <= document.documentElement.clientWidth + 1 })));

  // 1. a diretoria da congregação: quem está e quem ainda vai começar
  let rot = `tirar ${largura} (ficha)`;
  let s = await abrir("local", largura, { responder: responderAqui() });
  await menu(s.page, "Ficha da congregação");
  await s.page.waitForSelector(".sv.estrutura .ficha .linhas", { timeout: 10000 }).catch(() => null);
  const bs = await botoes(s.page);
  ok(bs.length > 1 && bs.every((b) => b.cabe && /^Tirar .+ do cargo \(.+\)$/.test(b.rotulo) && (notebook || b.alto >= 44)), `${rot}: o "Tirar ›" em cada um, inteiro, com o nome para o leitor de tela`, bs);
  await rolarPara(s.page, ".sv.estrutura .linhas li", "");
  await foto(s, "271-1-diretoria");
  await clicar(s.page, ".sv.estrutura .linhas button.tirar", "Tirar");
  ok(await abriu(s), `${rot}: abre a tela`);
  let t = limpo(await textoTela(s.page));
  ok(t.includes(NOME) && t.includes("1º secretário · Vila Nova") && t.includes("O que vai acontecer") && t.includes("não se apagam"), `${rot}: diz quem sai, de que cargo e o que vai acontecer`, t.slice(0, 500));
  await clicar(s.page, `${TELA} button`, "Tirar do cargo");
  ok(limpo(await textoTela(s.page)).includes("Escreva o motivo") && !pedidos(s, "POST").length, `${rot}: sem o motivo, não pergunta nem manda`);
  await escrever(s, MOTIVO);
  await foto(s, "271-2-tela");
  await clicar(s.page, `${TELA} button`, "Tirar do cargo");
  t = limpo(await textoTela(s.page));
  ok(t.includes(`Tirar ${NOME} do cargo (1º secretário, Vila Nova)?`) && !pedidos(s, "POST").length, `${rot}: o 1º toque pergunta e não manda nada`, t.slice(-300));
  await rolarPara(s.page, `${TELA} .pergunta button`, "Não");
  await foto(s, "271-3-pergunta");
  await clicar(s.page, `${TELA} button`, "Não");
  ok(!(await visivel(s.page, `${TELA} button`, "Sim, tirar")) && !pedidos(s, "POST").length, `${rot}: o "Não" desfaz a pergunta`);
  await clicar(s.page, `${TELA} button`, "Tirar do cargo"); await clicar(s.page, `${TELA} button`, "Sim, tirar do cargo");
  await s.page.waitForSelector(".sv.estrutura .ficha .linhas", { timeout: 10000 }).catch(() => null);
  const posts = pedidos(s, "POST");
  ok(posts.length === 1 && posts[0].caminho === "/estrutura/tirar/9201" && posts[0].corpo.motivo === MOTIVO && (await visivel(s.page, ".sv.estrutura .linhas li", "")), `${rot}: o "Sim" manda uma vez, com o motivo, e volta para a diretoria`, posts);
  await fim(s, rot, { medirCortes: true });

  // quem não põe o cargo não vê o "Tirar"
  s = await abrir("local", largura, { responder: responderAqui({ pode: false }) });
  await menu(s.page, "Ficha da congregação");
  await s.page.waitForSelector(".sv.estrutura .ficha .linhas", { timeout: 10000 }).catch(() => null);
  ok(!(await botoes(s.page)).length, `${rot}: quem não pode não vê o "Tirar"`);
  await fim(s, `${rot} (não pode)`);

  // 2. o aviso do painel de quem espera a confirmação, e a recusa do servidor
  rot = `tirar ${largura} (painel)`;
  s = await abrir("geral", largura, { responder: responderAqui({ recusa: "Este cargo já acabou." }) });
  await s.page.waitForSelector(".sv.estrutura .avisos .aviso", { timeout: 10000 }).catch(() => null);
  await foto(s, "271-4-painel");
  ok(await clicar(s.page, ".sv.estrutura .avisos button", "Não é esta pessoa? Tirar do cargo"), `${rot}: o aviso leva ao "Tirar do cargo"`);
  ok(await abriu(s) && limpo(await textoTela(s.page)).includes("espera a confirmação"), `${rot}: abre a tela com a situação`);
  ok(!s.estado.pedidos.some((x) => /confirmar/.test(x.caminho)), `${rot}: sem confirmar ninguém no caminho`);
  await escrever(s, MOTIVO);
  await clicar(s.page, `${TELA} button`, "Tirar do cargo"); await clicar(s.page, `${TELA} button`, "Sim, tirar do cargo");
  ok(limpo(await textoTela(s.page)).includes("Este cargo já acabou.") && (await s.page.evaluate(() => document.querySelector("#tirar-motivo").value)) === MOTIVO, `${rot}: a recusa aparece e o motivo escrito fica`);
  await fim(s, rot, { medirCortes: true });

  // 3. "Quem tem este cargo", com quem ainda vai começar
  rot = `tirar ${largura} (perfis)`;
  s = await abrir("geral", largura, { responder: responderAqui() });
  await menu(s.page, "Perfis de acesso");
  await s.page.waitForSelector(".sv.estrutura .perfis", { timeout: 10000 }).catch(() => null);
  await clicar(s.page, ".sv.estrutura .perfis button", "~Presidente");
  await clicar(s.page, ".sv.estrutura .perfis button", "Quem tem este cargo");
  t = limpo(await textoTela(s.page));
  ok(t.includes("Quem está no cargo hoje (2)") && t.includes("começa em 01/01/2027") && (await botoes(s.page)).length === 2, `${rot}: a conta é só de quem está hoje; quem vai começar vem com o dia; o "Tirar ›" só onde pode`, [t.slice(-400), await botoes(s.page)]);
  await rolarPara(s.page, ".sv.estrutura .perfis .quem li", "Pr. João");
  await foto(s, "271-5-quem-tem");
  await clicar(s.page, ".sv.estrutura .perfis button.tirar", "Tirar");
  ok(await abriu(s) && pedidos(s, "GET").some((x) => x.caminho === "/estrutura/tirar/9401"), `${rot}: abre a tela da pessoa tocada`);
  await fim(s, rot, { medirCortes: true });
}
async function anoSeguinte(largura) {
  const HOJE = "2026-12-30", notebook = largura >= 1000;
  const NOVO = "Pr. João Batista dos Santos Teste começa em 01/01/2027", DE_NOVO = "continua a partir de 01/01/2027";
  // nos cargos vagos, uma pessoa diferente em cada cargo (ninguém acumula na Geral)
  const outros = (i) => (i ? `${["Dc. André", "Ev. Paulo", "Pb. Lucas", "Dc. Marcos"][(i - 1) % 4]} Batista dos Santos Teste${i > 4 ? ` ${i}` : ""} começa em 01/01/2027` : NOVO);
  const proximo = (texto) => ({ nome: "Pr. João Batista dos Santos Teste", inicio: "2027-01-01", texto });
  const naLinha = (l, i) => (l.vago || l.situacao === "vago" || l.estado === "VAGO" ? { ...l, podePreencher: true, proximo: proximo(NOVO) } : i ? l : { ...l, proximo: proximo(DE_NOVO) });
  const muda = (p, c) => {
    if (p === "/estrutura/inicio") return { ...c, hoje: HOJE };
    if (/^\/estrutura\/(congregacoes|areas)\/\d+$/.test(p)) return { ...c, diretoria: { ...c.diretoria, linhas: c.diretoria.linhas.map(naLinha) } };
    if (p === "/estrutura/acessos") return c.tipo === "area" ? { ...c, hoje: HOJE, diretoria: c.diretoria.map(naLinha) } : { ...c, hoje: HOJE, linhas: c.linhas.map(naLinha) };
    if (p === "/estrutura/vagos") return { ...c, hoje: HOJE, linhas: c.linhas.map((l, i) => ({ ...l, depois: outros(i), oQueFalta: "pôr alguém até lá", oQueFaltaGeral: "pôr alguém até lá", ...(l.acao && l.acao.alvo ? { acao: { ...l.acao, alvo: { ...l.acao.alvo, jaPosto: true, ...(l.acao.alvo.lugarTipo === "GLOBAL" ? { proximo: { texto: outros(i), inicio: "2027-01-01" } } : {}) } } } : {}) })) };
    if (p === "/estrutura/painel") return { ...c, hoje: HOJE, precisa: c.precisa.map((a) => (/vag/i.test(a.titulo) ? { ...a, depois: NOVO } : a)) };
    return c;
  };
  const responderAqui = (estado, metodo, u, corpo) => {
    const r = responder(estado, metodo, u, corpo);
    if (r && r.corpo && r.status === 200) r.corpo = muda(u.pathname.replace(/^\/api/, ""), r.corpo);
    return r;
  };
  // o texto aparece inteiro (sem corte, em qualquer largura) tantas vezes
  const inteiros = (page, texto) => page.evaluate((x) => [...document.querySelectorAll(".sv.estrutura small")].filter((e) => e.offsetParent !== null && e.textContent.trim() === x
    && e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= document.documentElement.clientWidth + 1).length, texto);
  const confere = async (s, rot, novos, deNovo) => {
    const quantos = [];
    for (let i = 0; i < Math.max(novos, 1); i++) quantos.push(await inteiros(s.page, outros(i)));
    const total = quantos.reduce((a, b) => a + b, 0);
    ok(total === novos, `${rot}: o cargo vago diz quem começa e quando, inteiro`, quantos);
    ok((await inteiros(s.page, DE_NOVO)) === deNovo, `${rot}: quem está e foi posto de novo: continua`, await inteiros(s.page, DE_NOVO));
  };
  const comecaHoje = async (s, rot) => {
    await s.page.waitForSelector("#posse-inicio", { timeout: 10000 }).catch(() => null);
    ok((await s.page.evaluate(() => (document.querySelector("#posse-inicio") || {}).value)) === HOJE, `${rot}: o "Começa em" vem com hoje, porque 01/01 já é de alguém`);
  };
  const abreAqui = (nivel, extra = {}) => abrir(nivel, largura, { extra, responder: responderAqui });

  let rot = `ano seguinte ${largura} (ficha da congregação)`;
  let s = await abreAqui("local");
  await menu(s.page, "Ficha da congregação");
  await s.page.waitForSelector(".sv.estrutura .ficha .linhas", { timeout: 10000 }).catch(() => null);
  await confere(s, rot, 1, 1);
  ok(limpo(await textoTela(s.page)).includes("até 31/12/2026"), `${rot}: quem ocupa até 31/12 continua aparecendo`);
  await foto(s, "255-ficha");
  await clicar(s.page, ".sv.estrutura .ficha button", "~Preencher");
  await comecaHoje(s, rot);
  await fim(s, rot, { medirCortes: true });

  rot = `ano seguinte ${largura} (ficha da área)`;
  s = await abreAqui("geral");
  await clicar(s.page, ".sv.estrutura .painel button", "~Área 2");
  await s.page.waitForSelector(".sv.estrutura .ficha", { timeout: 10000 }).catch(() => null);
  await confere(s, rot, 1, 1);
  await foto(s, "255-area");
  await fim(s, rot, { medirCortes: true });

  rot = `ano seguinte ${largura} (acessos da congregação)`;
  s = await abreAqui("local");
  await menu(s.page, "Acessos dos cargos");
  await s.page.waitForSelector(".sv.estrutura .acessos", { timeout: 10000 }).catch(() => null);
  await confere(s, rot, 1, 1);
  await foto(s, "255-acessos");
  await clicar(s.page, ".sv.estrutura .acessos button", "Escolher");
  await comecaHoje(s, rot);
  await fim(s, rot);

  rot = `ano seguinte ${largura} (acessos da área)`;
  s = await abreAqui("area");
  await menu(s.page, "Acessos dos cargos");
  await s.page.waitForSelector(".sv.estrutura .acessos", { timeout: 10000 }).catch(() => null);
  await confere(s, rot, 0, 1);
  await fim(s, rot);

  for (const [nivel, extra, quantos] of [["geral", { daGeral: true }, 5], ["area", {}, 3]]) {
    rot = `ano seguinte ${largura} (cargos vagos, ${nivel === "geral" ? "Geral" : "área"})`;
    s = await abreAqui(nivel, extra);
    await clicar(s.page, ".sv.estrutura .painel button.abre", "");
    await s.page.waitForSelector(".sv.estrutura .vagos", { timeout: 10000 }).catch(() => null);
    await confere(s, rot, quantos, 0);
    await foto(s, `255-vagos-${nivel}`);
    if (nivel === "geral") {
      // #325: na Geral o cargo dá o acesso sem termo: o quadro mostra quem já foi posto, o começo é o dele (nunca hoje) e só outra data libera o botão
      await clicar(s.page, notebook ? ".sv.estrutura .vagos .tab .resolve" : ".sv.estrutura .vagos .lista-cel button", "");
      await s.page.waitForSelector("#posse-inicio", { timeout: 10000 }).catch(() => null);
      ok((await s.page.evaluate(() => (document.querySelector("#posse-inicio") || {}).value)) === "2027-01-01", `${rot}: o "Começa em" vem com o dia de quem já foi posto, e não com hoje`);
      ok(limpo(await textoDaPosse(s.page)).includes(`${NOVO}.`), `${rot}: o quadro diz quem já foi posto e quando começa`);
      await s.page.click("#posse-quem"); await s.page.keyboard.type("Ana");
      await s.page.waitForFunction(() => /Ana Teste/.test(document.querySelector(".sv.estrutura .posse").textContent), { timeout: 10000 }).catch(() => null);
      await clicar(s.page, ".sv.estrutura .posse .achados button", "~Ana Teste");
      await calmo(s.page);
      const travado = () => s.page.evaluate(() => { const b = [...document.querySelectorAll(".sv.estrutura .posse button")].find((x) => x.offsetParent !== null && /Dar a posse/.test(x.textContent)); return b ? b.disabled : null; });
      ok((await travado()) === true, `${rot}: com 01/01, que já é de alguém, o botão fica desligado`);
      await foto(s, "325-6-ja-posto");
      await s.page.evaluate((d) => { const i = document.querySelector("#posse-inicio"); i.value = d; i.dispatchEvent(new Event("input", { bubbles: true })); }, HOJE);
      await calmo(s.page);
      ok((await travado()) === false, `${rot}: com a data de hoje, escolhida de propósito, pode`);
    }
    await fim(s, rot, { medirCortes: true });
  }

  rot = `ano seguinte ${largura} (painel)`;
  s = await abreAqui("local");
  await s.page.waitForSelector(".sv.estrutura .painel", { timeout: 10000 }).catch(() => null);
  await confere(s, rot, 1, 0);
  await foto(s, "255-painel");
  await fim(s, rot, { medirCortes: true });
}
// #325: o cargo da Geral ocupado até 31/12 oferece pôr o nome do ano que vem, em "Quem tem este cargo"; e o já posto no painel da Geral
async function geralAnoSeguinte(largura) {
  const rot = `a Geral no ano seguinte ${largura}`;
  const alvo = { cargoId: 29, posicao: 1, lugarTipo: "GLOBAL", lugarId: null, rotulo: "Presidente", lugarNome: "a Geral", vagoDesde: null, inicio: "2027-01-01" };
  const muda = (estado, metodo, u, corpo) => {
    const r = responder(estado, metodo, u, corpo), p = u.pathname.replace(/^\/api/, "");
    if (!r || !r.corpo || r.status !== 200) return r;
    if (p === "/estrutura/inicio") r.corpo = { ...r.corpo, hoje: "2026-12-30" };
    if (p === "/estrutura/perfis/29") r.corpo = { cargo: { cargoId: 29, nome: "Presidente" }, pessoas: [{ mandatoId: 8900, nome: "Pr. João Batista dos Santos Teste", rotulo: "Presidente", lugar: "a Geral", numero: null, valendo: true, podeTirar: true, porONovo: alvo }] };
    if (p === "/estrutura/painel") r.corpo = { ...r.corpo, hoje: "2026-12-30", precisa: [{ chave: "vago:G:23:1", icone: "maleta", tom: "ouro", titulo: "Tesoureiro Geral: já posto", sub: "vago até lá",
      depois: "Pb. Abel Teste começa em 01/01/2027", meu: true, etiqueta: null, acao: { rotulo: "Preencher", tela: "preencher", alvo: { ...alvo, cargoId: 23, rotulo: "Tesoureiro Geral", inicio: undefined, jaPosto: true,
        proximo: { texto: "Pb. Abel Teste começa em 01/01/2027", inicio: "2027-01-01" } } } }] };
    return r;
  };
  const s = await abrir("geral", largura, { responder: muda });
  await s.page.waitForSelector(".sv.estrutura .painel", { timeout: 10000 }).catch(() => null);
  const painel = limpo(await textoTela(s.page));
  ok(painel.includes("Tesoureiro Geral: já posto") && painel.includes("Pb. Abel Teste começa em 01/01/2027"), `${rot}: o painel diz quem já foi posto`, painel.slice(0, 500));
  await foto(s, "325-7-painel-ja-posto");
  await menu(s.page, "Perfis de acesso");
  await s.page.waitForSelector(".sv.estrutura .perfis", { timeout: 10000 }).catch(() => null);
  await clicar(s.page, ".sv.estrutura .perfis button.linha", "~Presidente");
  await clicar(s.page, ".sv.estrutura .perfis button", "Quem tem este cargo");
  await calmo(s.page);
  await rolarPara(s.page, ".sv.estrutura .perfis button", "Pôr o nome de 2027");
  await foto(s, "325-8-nome-de-2027");
  ok(await clicar(s.page, ".sv.estrutura .perfis button", "~Pôr o nome de 2027"), `${rot}: o ocupado até 31/12 oferece pôr o nome de 2027`);
  await s.page.waitForSelector("#posse-inicio", { timeout: 10000 }).catch(() => null);
  ok((await s.page.evaluate(() => (document.querySelector("#posse-inicio") || {}).value)) === "2027-01-01", `${rot}: abre com o "Começa em" 01/01/2027`);
  await fim(s, rot, { medirCortes: true });
}
// #256: em dezembro, os termos do ano que vem já estão nas três listas, com o ano em cada linha; com um ano só, a tela é a de sempre.
async function termosDosDoisAnos(largura) {
  const HOJE = "2026-12-30";
  const doisAnos = trocando(/^\/(estrutura\/inicio|termos-posse\/(lista|assinar))$/, (c) => ({ ...c, hoje: HOJE, ...(c.lista ? { lista: c.lista.map((t, i) => (i === 0 || t.pessoa === "Paulo Teste" ? { ...t, ano: 2027 } : t)) } : {}) }));
  const anosNaTela = async (page, onde) => limpo(await page.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.offsetParent !== null).map((e) => e.textContent).join(" | "), onde));
  for (const misto of [true, false]) {
    const rot = `termos ${misto ? "dos dois anos" : "de um ano só"} ${largura}`;
    const opcoes = { responder: misto ? doisAnos : responder };
    let s = await abrir("local", largura, opcoes);
    await menu(s.page, "Termos de posse");
    await s.page.waitForSelector(".sv.estrutura .termos", { timeout: 10000 }).catch(() => null);
    let t = await anosNaTela(s.page, largura >= 1000 ? ".sv.estrutura .termos .tab small" : ".sv.estrutura .termos .lista-cel small");
    ok(misto ? t.includes("termo de 2027 · Vila Nova") && t.includes("termo de 2026 · Vila Nova") : !/termo de 20/.test(t) && t.includes("Vila Nova"), `${rot}: "Termos de posse" ${misto ? "diz o ano de cada um" : "sem o ano na linha"}`, t);
    if (largura >= 1000) {
      const tudo = limpo(await textoTela(s.page));
      ok(tudo.includes(misto ? "Os termos de 2026 e 2027 de Vila Nova" : "Os termos de 2026 de Vila Nova"), `${rot}: o título diz ${misto ? "os dois anos" : "o ano"}`, tudo.slice(0, 300));
    }
    if (misto) await foto(s, "256-termos");
    ok(await clicar(s.page, ".sv.estrutura .termos button", "Aceite no balcão"), `${rot}: abre o aceite no balcão`);
    await s.page.waitForSelector(".sv.estrutura .achados", { timeout: 10000 }).catch(() => null);
    t = await anosNaTela(s.page, ".sv.estrutura .achados small");
    ok(misto ? t === "termo de 2027 · 2º secretário · Vila Nova" : t === "2º secretário · Vila Nova", `${rot}: o balcão mostra quem ainda não aceitou${misto ? ", com o ano" : ""}`, t);
    if (misto) await foto(s, "256-balcao");
    await fim(s, rot, { medirCortes: true });
    s = await abrir("geral", largura, { ...opcoes, extra: { presidente: true } });
    await menu(s.page, "Termos para assinar");
    await s.page.waitForSelector(".sv.estrutura .lote", { timeout: 10000 }).catch(() => null);
    t = await anosNaTela(s.page, ".sv.estrutura .lote small");
    ok(misto ? t.includes("termo de 2027 · Congregação 901") && t.includes("termo de 2026 · Congregação 902") : !/termo de 20/.test(t) && t.includes("Congregação 901"), `${rot}: "Termos para assinar" ${misto ? "diz o ano de cada um" : "sem o ano na linha"}`, t);
    if (misto) await foto(s, "256-assinar");
    await fim(s, `${rot} (assinar)`, { medirCortes: true });
  }
}
async function negAcessos(largura) {
  if (largura !== 360) return;
  const rot = "quem não põe o cargo (acessos, congregação)";
  const s = await abrir("local", largura, { responder: trocando(/^\/estrutura\/acessos$/, (c) => ({ ...c, linhas: (c.linhas || []).map((l) => ({ ...l, podePreencher: false })) })) });
  ok(await menu(s.page, "Acessos dos cargos"), `${rot}: o menu abre os acessos`);
  await s.page.waitForSelector(".sv.estrutura .acessos", { timeout: 10000 }).catch(() => null);
  ok(await visivel(s.page, ".sv.estrutura .acessos button", "Lembrar"), `${rot}: a lista está na tela (o "Lembrar" de quem espera o termo)`);
  ok(!(await visivel(s.page, ".sv.estrutura .acessos button", "Escolher")), `${rot}: sem "Escolher" no cargo vago`);
  await fim(s, rot);
}
async function negMapa(largura) {
  if (largura !== 360) return;
  const rot = "quem não vê o cadastro (mapa, congregação)";
  const s = await abrir("local", largura, { extra: { mapaComMembros: true }, responder: trocando(/^\/estrutura-mapa\/congregacao\//, (c) => ({ ...c, membros: [], membrosOcultos: true })) });
  ok(await menu(s.page, "Mapa"), `${rot}: o menu abre o mapa`);
  await s.page.waitForSelector(".sv.estrutura .mapa .legenda", { timeout: 10000 }).catch(() => null);
  const t = limpo(await textoTela(s.page));
  ok(!(await visivel(s.page, ".sv.estrutura .mapa .atalhos button", "")), `${rot}: sem os atalhos dos membros`);
  ok(!t.includes("nome ao tocar"), `${rot}: a legenda não fala do membro`, t.slice(0, 300));
  ok(t.includes("só quem vê o cadastro"), `${rot}: a nota de quem vê o cadastro aparece`, t.slice(0, 600));
  await fim(s, rot);
}
async function negMenu(largura) {
  if (largura !== 360) return;
  for (const [nivel, itens] of [["local", ["Perfis de acesso", "Áreas e números", "Agenda padrão", "Modelos do termo", "Termos para assinar"]],
    ["area", ["Perfis de acesso", "Áreas e números", "Termos para assinar"]], ["geral", ["Termos para assinar"]]]) {
    const s = await abre(nivel, largura);
    for (const item of itens) ok(!(await menu(s.page, item)), `o menu do celular (${nivel}, sem ser Presidente nem Sec. Geral) não tem "${item}"`);
    await fim(s, `o menu do celular (${nivel})`);
  }
}
// #196: as abas antigas da Geral (Órgãos e Catálogos) só têm o que ainda não tem tela nova; o menu novo continua ali e é ele que leva de volta
async function abasAntigas(largura) {
  const rot = `abas antigas ${largura}`;
  const s = await abre("geral", largura, { presidente: true });
  // a tela antiga não é .sv.estrutura: o que passa da borda se mede aqui (as tabelas rolam por dentro)
  const passa = (aba) => s.page.evaluate((a) => [...document.querySelectorAll(`#${a} form, #${a} input, #${a} select, #${a} button, #${a} p, #${a} label`)]
    .filter((x) => x.offsetParent && !x.closest(".rolagem-tabela") && (x.getBoundingClientRect().right > document.documentElement.clientWidth + 1 || x.getBoundingClientRect().left < -1))
    .map((x) => x.id || x.textContent.trim().slice(0, 30)), aba);
  const aberta = (aba) => s.page.evaluate((a) => { const e = document.getElementById(a); return !!e && e.style.display !== "none"; }, aba);
  const marcados = () => s.page.evaluate(() => document.querySelectorAll("#estruturaMenuRaiz button.item.ativo").length);
  const antiga = (id) => s.page.evaluate((i) => document.getElementById(i).click(), id).then(async () => { await calmo(s.page); await pausa(200); await calmo(s.page); });

  await antiga("btnAbaOrgaos");
  ok(await aberta("abaOrgaos"), `${rot}: Órgãos abre`);
  ok(!(await s.page.$("#btnAbaEstrutura")), `${rot}: sem o botão antigo "Estrutura"`);
  ok(await s.page.evaluate(() => document.querySelectorAll("#estruturaMenuRaiz .menu-mod").length) === 1 && await marcados() === 0, `${rot}: o menu novo continua ali, uma vez só, sem item marcado`);
  ok(!(await s.page.$("#orgaosLocaisConteudo")), `${rot}: sem o editor dos órgãos locais`);
  ok(limpo(await s.page.evaluate(() => document.getElementById("resultadoListaAssentos").innerText)).includes("Conselho Técnico"), `${rot}: as cadeiras continuam`);
  ok(await s.page.evaluate(() => [...document.getElementById("assentoOrgao").options].map((o) => o.textContent).join("|")) === "Câmara de Liderança Institucional|Conselho Técnico",
    `${rot}: a cadeira em texto livre não oferece o Conselho Fiscal`);
  ok(!(await passa("abaOrgaos")).length, `${rot}: Órgãos, nada passa da borda`, await passa("abaOrgaos"));
  await foto(s, "antigas-orgaos");

  await antiga("btnAbaCatalogos");
  ok(await aberta("abaCatalogos") && await marcados() === 0, `${rot}: Catálogos abre, com o menu novo`);
  ok(await s.page.evaluate(() => document.querySelectorAll("#catalogosConteudo .cartao-perfil").length) === 7, `${rot}: os 7 catálogos continuam`);
  ok(!/Quadrante|Distrito|Região|Extens/.test(await s.page.evaluate(() => document.getElementById("abaCatalogos").innerText)), `${rot}: sem as regiões, os quadrantes, os distritos e as extensões`);
  ok(!s.estado.pedidos.some((p) => /catalogos\/(regioes|quadrantes|distritos|extensoes|orgaosLocais)/.test(p.caminho)), `${rot}: nem pede essas listas`);
  const passou = await passa("abaCatalogos");
  ok(!passou.length, `${rot}: Catálogos, nada passa da borda`, passou);
  const temForm = await s.page.$("#renCongregacao");
  ok(!!temForm, `${rot}: o nome da congregação muda aqui`);
  if (temForm) {
    await s.page.select("#renCongregacao", "7");
    ok(await s.page.evaluate(() => ["renCongNome", "renCongComoChegar", "renCongAno"].map((i) => document.getElementById(i).value).join("|")) === "Vila Nova|Entrada pela lateral|1998", `${rot}: escolher a congregação traz o que está gravado`);
    await foto(s, "antigas-catalogos");
    await s.page.evaluate(() => { document.getElementById("renCongNome").value = "Vila Nova do Rio"; });
    await clicar(s.page, "#abaCatalogos button", "Salvar a congregação");
    await s.page.select("#renArea", "2");
    await s.page.evaluate(() => { document.getElementById("renAreaNome").value = "Área Dois"; });
    await clicar(s.page, "#abaCatalogos button", "Salvar a área");
    const gravou = (c) => JSON.stringify((s.estado.pedidos.find((p) => p.caminho === c && p.metodo === "POST") || {}).corpo);
    ok(gravou("/catalogos/congregacoes") === JSON.stringify({ id: "7", nome: "Vila Nova do Rio", notaEndereco: "Entrada pela lateral", googleMapsPlaceQuery: null, fundacaoAno: "1998" }),
      `${rot}: salvar a congregação manda só o nome e os três campos`, gravou("/catalogos/congregacoes"));
    ok(gravou("/catalogos/areas") === JSON.stringify({ id: "2", nome: "Área Dois" }), `${rot}: salvar a área manda só o nome`, gravou("/catalogos/areas"));
  }
  // a volta: direto na tela escolhida, e o menu com o item do Presidente
  ok(await menu(s.page, "Áreas e números"), `${rot}: o menu novo responde nas abas antigas`);
  await s.page.waitForSelector(".sv.estrutura .areas", { timeout: 10000 }).catch(() => null);
  ok(await aberta("abaEstrutura") && !!(await s.page.$(".sv.estrutura .areas")), `${rot}: e abre a tela escolhida`);
  ok(await marcados() === 1, `${rot}: com o item marcado`);
  ok(await menu(s.page, "Termos para assinar"), `${rot}: o Presidente continua com "Termos para assinar"`);
  // entrar direto numa aba antiga (o aviso das cadeiras, em Membros) e sair do módulo logo depois: nada sobra nem aparece em dobro
  await s.page.evaluate(() => { sairDoModulo(); irParaBlocoPainel("orgaos"); });
  await calmo(s.page); await pausa(300); await calmo(s.page);
  ok(await aberta("abaOrgaos") && await s.page.evaluate(() => document.querySelectorAll("#estruturaMenuRaiz .menu-mod").length) === 1
    && !(await s.page.$("#estruturaRaiz .sv")), `${rot}: quem entra direto em Órgãos tem o menu, sem a tela nova por trás`);
  await s.page.evaluate(() => { mostrarAbaSecretaria("estrutura"); sairDoModulo(); });
  await calmo(s.page); await pausa(300); await calmo(s.page);
  ok(await s.page.evaluate(() => document.querySelectorAll("#estruturaMenuRaiz .menu-mod, #estruturaRaiz .sv").length) === 0, `${rot}: sair do módulo desmonta tudo`);
  await fim(s, rot);
}
async function negAssinar(largura) {
  if (largura !== 360) return;
  const rot = "termo que ainda espera a pessoa (assinar)";
  const s = await abre("geral", largura, { presidente: true });
  ok(await menu(s.page, "Termos para assinar"), `${rot}: o menu abre os termos para assinar`);
  ok(await clicar(s.page, ".sv.estrutura .lote .filtro button", "Esperando a pessoa"), `${rot}: escolhe "Esperando a pessoa"`);
  ok(await linhasVisiveis(s.page, ".sv.estrutura .lote .lista-cel li") === 2, `${rot}: os 2 que esperam a pessoa na tela`);
  ok(await linhasVisiveis(s.page, ".sv.estrutura .lote .lista-cel .cx") === 0, `${rot}: sem caixa de marcar (não está pronto)`);
  ok(!(await visivel(s.page, ".sv.estrutura .lote button", "Marcar todos")) && !(await visivel(s.page, ".sv.estrutura .lote button", "~com a minha senha")),
    `${rot}: sem "Marcar todos" e sem o botão de assinar`);
  await fim(s, rot);
}
async function negVagos(largura) {
  if (largura !== 360) return;
  const rot = "a área (cargos vagos)";
  const s = await abre("area", largura);
  ok(await clicar(s.page, ".sv.estrutura .painel button.abre", ""), `${rot}: o número dos vagos do painel abre os cargos vagos`);
  await s.page.waitForSelector(".sv.estrutura .vagos .lista-cel", { timeout: 10000 }).catch(() => null);
  ok(await linhasVisiveis(s.page, ".sv.estrutura .vagos .lista-cel li") === 3, `${rot}: os 3 vagos na tela`);
  ok(!(await visivel(s.page, ".sv.estrutura .vagos .lista-cel .acao", "")), `${rot}: sem o "Pôr ›" do que ela não põe`);
  ok(!(await visivel(s.page, ".sv.estrutura .vagos .filtro button", "")), `${rot}: sem as pílulas da causa (só a Geral)`);
  await fim(s, rot);
}

// ---------------------------------------------------------------- o notebook: o que já existia continua
async function notebook() {
  await abasAntigas(1280);
  const L = 1280;
  // as despesas no perfil (#137) também no notebook
  await perfisDespesas(L);
  // e os totais do Financeiro (#330)
  await perfisFinanceiro(L);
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
  // as peças que viraram trechos comuns ao celular e ao notebook continuam no notebook, no mesmo lugar
  s = await abre("local", L);
  ok(await menu(s.page, "Termos de posse"), "notebook (congregação): o menu abre os termos");
  await s.page.waitForSelector(".sv.estrutura .termos .tab", { timeout: 10000 }).catch(() => null);
  ok((await nums(s.page, ".sv.estrutura .termos")).length === 4, "notebook (termos): os 4 números continuam");
  ok(await clicar(s.page, ".sv.estrutura .termos .filtro button", "Outras funções"), "notebook (termos): as pílulas por grupo continuam");
  ok(await s.page.evaluate(() => document.querySelectorAll(".sv.estrutura .termos .tab tbody tr").length) === 1, "notebook (termos): a pílula filtra a tabela");
  await fim(s, "notebook (termos)");
  s = await abre("geral", L, { presidente: true });
  ok(await menu(s.page, "Termos para assinar"), "notebook (Presidente): o menu abre os termos para assinar");
  await s.page.waitForSelector(".sv.estrutura .lote .tab", { timeout: 10000 }).catch(() => null);
  ok((await nums(s.page, ".sv.estrutura .lote")).length === 4, "notebook (assinar): os 4 números continuam");
  ok(await clicar(s.page, ".sv.estrutura .lote .filtro button", "Já assinei"), "notebook (assinar): as pílulas da situação continuam");
  ok(await s.page.evaluate(() => document.querySelectorAll(".sv.estrutura .lote .tab tbody tr").length) === 1, "notebook (assinar): a pílula filtra a tabela");
  await fim(s, "notebook (assinar)");
  s = await abre("geral", L);
  ok(await menu(s.page, "Termos de posse"), "notebook (Geral): o menu abre os termos");
  ok(await clicar(s.page, ".sv.estrutura .termos button", "Termos guardados"), "notebook (Geral): abre os termos guardados");
  await s.page.waitForSelector(".sv.estrutura .guardados .tab", { timeout: 10000 }).catch(() => null);
  ok(await clicar(s.page, ".sv.estrutura .guardados .pils button", "Não aceitos"), "notebook (guardados): as pílulas da situação continuam");
  await calmo(s.page);
  ok(s.estado.pedidos.some((p) => p.caminho === "/termos-posse/guardados" && /situacao=NAO_ACEITOS/.test(p.busca)), "notebook (guardados): a pílula pede ao servidor");
  await fim(s, "notebook (guardados)");
  s = await abre("geral", L);
  ok(await menu(s.page, "Perfis de acesso"), "notebook (Geral): o menu abre os perfis");
  ok(await clicar(s.page, ".sv.estrutura .perfis button", "Acesso sem cargo"), "notebook (Geral): abre o acesso sem cargo");
  await s.page.waitForSelector(".sv.estrutura .sem-cargo .hoje", { timeout: 10000 }).catch(() => null);
  ok(await visivel(s.page, ".sv.estrutura .sem-cargo .hoje li", "~Lia Teste"), "notebook (sem cargo): a lista de hoje continua à direita");
  await fim(s, "notebook (sem cargo)");
  s = await abre("area", L);
  ok(await menu(s.page, "Acessos dos cargos"), "notebook (área): o menu abre os acessos");
  await s.page.waitForSelector(".sv.estrutura .acessos .tab", { timeout: 10000 }).catch(() => null);
  ok(limpo(await textoTela(s.page)).includes("Com cargo aqui e noutro nível"), "notebook (acessos da área): o cartão dos dois níveis continua");
  ok((await nums(s.page, ".sv.estrutura .acessos")).length === 4, "notebook (acessos da área): os 4 números continuam");
  await fim(s, "notebook (acessos da área)");
  s = await abre("geral", L);
  ok(await clicar(s.page, ".sv.estrutura .painel button.abre", ""), "notebook (Geral): o painel abre os cargos vagos");
  await s.page.waitForSelector(".sv.estrutura .vagos .tab", { timeout: 10000 }).catch(() => null);
  ok((await nums(s.page, ".sv.estrutura .vagos")).length === 4, "notebook (vagos): os 4 números continuam numa linha");
  ok(await clicar(s.page, ".sv.estrutura .vagos .filtro button", "Disciplina"), "notebook (vagos): as pílulas da causa continuam");
  ok(await s.page.evaluate(() => document.querySelectorAll(".sv.estrutura .vagos .tab tbody tr").length) === 1, "notebook (vagos): a pílula filtra a tabela");
  await fim(s, "notebook (vagos)");
  await geralPoe(L);
  await cargosDaGeral(L);
  await fimDoAno(L);
  await confirmarCargo(L);
  await tirarDoCargo(L);
  await anoSeguinte(L);
  await geralAnoSeguinte(L);
  await termosDosDoisAnos(L);
  s = await abre("area", L);
  await clicar(s.page, ".sv.estrutura .painel button.abre", "");
  await s.page.waitForSelector(".sv.estrutura .vagos .tab", { timeout: 10000 }).catch(() => null);
  ok(await s.page.evaluate(() => { const c = [...document.querySelectorAll(".sv.estrutura .vagos .tab td:last-child")];
    return c.length === 3 && c.every((x) => x.textContent.trim() === "o dirigente ou a Geral" && x.scrollWidth <= x.clientWidth); }), 'notebook (vagos da área): "o dirigente ou a Geral" inteiro em "Quem resolve"');
  await foto(s, "vagos-area");
  await fim(s, "notebook (vagos da área)");
  s = await abre("geral", L);
  ok(await menu(s.page, "Áreas e números"), "notebook (Geral): o menu abre as áreas");
  await s.page.waitForSelector(".sv.estrutura .areas .dois", { timeout: 10000 }).catch(() => null);
  ok(limpo(await textoTela(s.page)).includes("Sem área · 1 congregação"), "notebook (áreas): o cartão das sem área continua");
  await fim(s, "notebook (áreas)");
  await congregacaoNova(L);
  await enderecoPedido(L);
  await enderecoGeral(L);
  await enderecoAtalho(L);
  await tabletSeta();
}

// o tablet com o menu aberto (#319): os links do caminho não cabem na barra do alto, e a seta ← volta no lugar deles
async function tabletSeta() {
  const rot = "tablet 800";
  const topo = (s) => s.page.evaluate(() => { const vis = (e) => !!e && e.offsetParent !== null; return { seta: vis(document.getElementById("btnVoltarCelular")), link: [...document.querySelectorAll(".trilha-link")].some(vis),
    atual: (document.querySelector(".trilha-atual") || {}).textContent }; });
  const voltar = async (s) => { await s.page.evaluate(() => document.getElementById("btnVoltarCelular").click()); await calmo(s.page); await pausa(300); await calmo(s.page); };
  for (const [nivel, item, dentro, espera] of [["geral", "Áreas e números", "~Área nova", "Áreas e números"], ["geral", "Modelos do termo", "~odelo novo", "Modelos do termo"], ["area", "Cultos e pontos", null, null], ["local", "Ficha da congregação", null, null]]) {
    const s = await abre(nivel, 800);
    let t = await topo(s);
    ok(!t.seta, `${rot} (${nivel}): no Painel, sem seta`, t);
    ok(await menu(s.page, item), `${rot} (${nivel}): abre "${item}"`);
    await pausa(300);
    t = await topo(s);
    ok(t.seta && !t.link, `${rot} (${nivel}): em "${item}", a seta ← no lugar do caminho`, t);
    if (dentro) {
      ok(await clicar(s.page, ".sv.estrutura button", dentro), `${rot} (${nivel}): abre "${dentro}"`);
      await pausa(300);
      t = await topo(s);
      ok(t.seta && t.atual !== item, `${rot} (${nivel}): na tela de dentro, a seta`, t);
      await foto(s, `seta-${nivel}-${item.split(" ")[0].toLowerCase()}`);
      await voltar(s);
      t = await topo(s);
      ok(t.atual === espera, `${rot} (${nivel}): a seta volta a "${espera}"`, t);
    }
    await voltar(s);
    t = await topo(s);
    ok(t.atual === "Painel" && !t.seta, `${rot} (${nivel}): a seta volta ao Painel`, t);
    await fim(s, `${rot} (${nivel})`);
  }
}

rodar("prova-telas (a 2ª passada da Estrutura no celular, #163)", {
  cultos: [cultosLocal, cultosGeral, cultosArea],
  termos: [termosLocal, assinar, guardadosGeral, guardadosArea, modeloNovo],
  acessos: [acessosLocal, acessosArea, perfis, perfisDespesas, perfisFinanceiro, semCargo],
  geralPoe: [geralPoe],
  cargosDaGeral: [cargosDaGeral],
  completar: [completarNoCargo, completarNoCargoNotebook],
  confirmar: [confirmarCargo],
  tirar: [tirarDoCargo],
  fimDoAno: [fimDoAno],
  anoSeguinte: [anoSeguinte, geralAnoSeguinte, termosDosDoisAnos],
  outras: [areasNumeros, vagosGeral, mapaLocal, mapaConta, pedidosAgenda],
  reabrir: [reabrirFechada, async (L) => { if (L === 390) await reabrirFechada(1280); }, reabrirComCargos, async (L) => { if (L === 390) await reabrirComCargos(1280); }],
  fechadas: [fechadasSemExcluir, async (L) => { if (L === 390) await fechadasSemExcluir(1280); }],
  endereco: [enderecoPedido, enderecoGeral],
  resto: [meuAcesso, fichaAreaCel, areaNova, congregacaoNova, painelInteiro, domingosMes],
  longos: [longosTermos, longosAcessos, longosOutras],
  negativos: [negAcessos, negMapa, negMenu, negAssinar, negVagos],
  antigas: [abasAntigas],
  inventario: [viradaCel, painelDezembro, telasDoNotebook, preencherJaTem, pontoNovo, chegaramCel, modeloSalvo]
}, notebook);
