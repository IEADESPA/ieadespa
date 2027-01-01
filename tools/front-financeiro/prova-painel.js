// A prova do Painel de Finanças (issue #323): a primeira tela do módulo em cada nível, no notebook (1366), no tablet (800) e no celular (390).
// SO=painel; com FOTOS=<pasta>, as fotos do construído. Os dados de cada leitura estão em dados-painel.js.
const path = require("path");
const fs = require("fs");
const { respostasDoPainel, AGORA_PAINEL } = require("./dados-painel.js");

const TELAS = [["celular-1366", "notebook"], ["celular-800", "tablet"], ["celular-390", "celular"]];
const FALHA = { status: 500, corpo: { sucesso: false, mensagem: "O servidor teve um problema agora." } };
/** perfil, nível das respostas, o principal dos atalhos, o título do cartão e o que tem de aparecer no meio do mês e no primeiro dia */
const CASOS = [
  ["local", "local", "Lançar dízimo e oferta", "O que falta fazer", ["R$ 11.870,40", "Repasse a mandar: R$ 2.460,50", "1 dízimo por Pix para ligar", "Só 8 recibos em branco"],
    ["R$ 10.098,00", "Nenhum lançamento em janeiro ainda", "comece pelo recibo 70.051"]],
  ["area", "area", "Lançamentos da área", "O que está pendente em cada congregação", ["Monte Sião", "sem bloco de recibo", "2 folhas sem destino · 1 dízimo por Pix para ligar", "Ver as 8 congregações"],
    ["Cidade Jardim", "Filadélfia", "sem bloco de recibo"]],
  ["geral", "geral", "Receber repasse", "O que falta fazer", ["Repasse de Betel para conferir", "Repasse de Cidade Jardim para conferir", "2 congregações sem bloco de recibo", "2 despesas para aceitar", "1 despesa para pagar"],
    ["3 congregações sem bloco de recibo"]],
  ["soVer", "geral", "Repasses", "O que está pendente", ["Repasse de Betel para conferir"], ["3 congregações sem bloco de recibo"]],
  // quem também é do Conselho Fiscal: o que espera por ele entra na mesma lista
  ["localConselho", "local", "Lançar dízimo e oferta", "O que falta fazer", ["Repasse a mandar: R$ 2.460,50", "3 notas de janeiro para conferir", "1 pedido de correção para votar"], ["comece pelo recibo 70.051"]],
  ["areaConselho", "area", "Lançamentos da área", "O que está pendente em cada congregação", ["Monte Sião", "3 notas de janeiro para conferir"], ["Cidade Jardim"]],
  ["conselho", "conselho", "Fechamento do mês", "O que falta fazer", ["3 notas de janeiro para conferir", "1 pedido de correção para votar"], ["Tudo em dia: nada esperando por você agora."]]
];

module.exports = async function provarPainel({ abrir: abrirTela, fechar, ok, calmo, pedidos, textoTela, clicar }) {
  const foto = async (page, nome) => {
    if (!process.env.FOTOS) return;
    fs.mkdirSync(process.env.FOTOS, { recursive: true });
    await page.screenshot({ path: path.join(process.env.FOTOS, `${nome}.png`) });
  };
  // com o computador ocupado, o "calmo" pode chegar antes de a tela montar ou dos números: espera até 6 s; o que ficar carregando para sempre falha nas conferências
  const abrir = async (perfil, disp, opcoes) => {
    const s = await abrirTela(perfil, disp, opcoes);
    for (let i = 0; i < 60 && await s.page.evaluate(() => !document.querySelector("#financeiroRaiz .num") || !!document.querySelector("#financeiroRaiz .espera, #financeiroRaiz .esqueleto")); i++) await new Promise((r) => setTimeout(r, 100));
    return s;
  };
  const caminho = (page) => page.evaluate(() => [...document.querySelectorAll(".menu-mod .item")].map((b) => ({ texto: b.textContent.trim(), ativo: b.getAttribute("aria-current") === "page" })));

  for (const [perfil, nivel, principal, titulo, noMeio, noZero] of CASOS) {
    for (const [disp, nome] of TELAS) {
      for (const quando of ["meio", "zerado"]) {
        const n = `${perfil}, ${nome}, ${quando}`;
        const respostas = { ...respostasDoPainel(nivel, quando), ...(perfil.endsWith("Conselho") ? respostasDoPainel("conselho", quando) : {}) };
        const s = await abrir(perfil, disp, { painel: true, agora: AGORA_PAINEL[quando], respostas });
        const t = await textoTela(s.page);
        ok(t.includes(titulo), `${n}: o cartão "${titulo}"`, t.slice(0, 300));
        for (const x of quando === "meio" ? noMeio : noZero) ok(t.includes(x), `${n}: "${x}"`, t.slice(0, 900));
        ok(!/undefined|NaN|null|\b[Cc]apa\b/.test(t), `${n}: nenhum texto quebrado, nem número da capa`, t.slice(0, 900));
        ok(await s.page.evaluate((p) => document.querySelector("#financeiroRaiz .principal")?.textContent.trim() === p, principal), `${n}: o atalho principal é "${principal}"`);
        ok(!/saldos? de abertura/i.test(await s.page.evaluate(() => document.body.textContent)), `${n}: nada fala do saldo de abertura (nem o menu)`);
        const menu = await caminho(s.page);
        ok(menu[0]?.texto === "Painel de Finanças" && menu[0].ativo, `${n}: o Painel é o 1º item do menu, marcado`, menu.slice(0, 2));
        ok(!s.api.estado.pedidos.some((p) => p.metodo !== "GET"), `${n}: abrir o Painel não grava nada`);
        ok(s.api.estado.pedidos.length <= 4, `${n}: no máximo 4 leituras`, s.api.estado.pedidos.map((p) => p.caminho));
        const baixos = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz button")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 28).map((b) => b.textContent.trim()));
        ok(!baixos.length, `${n}: os botões têm altura para o toque`, baixos);
        const cortados = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .num strong, #financeiroRaiz .num span, #financeiroRaiz .atalho span, #financeiroRaiz .principal span")]
          .filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map((e) => e.textContent));
        ok(!cortados.length, `${n}: nenhum número nem atalho cortado`, cortados);
        await foto(s.page, `${perfil}-${nome}-${quando}`);
        await fechar(s, n);
      }
    }
  }

  // o "Finanças" do caminho volta ao Painel; o atalho e a tarefa abrem a tela certa
  let s = await abrir("local", "celular-1366", { painel: true, agora: AGORA_PAINEL.meio, respostas: respostasDoPainel("local", "meio") });
  ok(await clicar(s.page, "Blocos de recibo"), "congregação: o atalho dos blocos");
  ok(!(await textoTela(s.page)).includes("O que falta fazer"), "congregação: o atalho saiu do Painel");
  const voltou = await s.page.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.trim() === "Finanças" && x.offsetParent && !x.closest(".sidebar") && !x.closest("#financeiroRaiz")); b?.click(); return !!b; });
  await calmo(s.page);
  ok(voltou && (await textoTela(s.page)).includes("O que falta fazer"), "congregação: o \"Finanças\" do caminho volta ao Painel");
  await fechar(s, "congregação, o caminho");

  // a Geral: a tarefa do repasse abre direto a congregação dela
  s = await abrir("geral", "celular-1366", { painel: true, agora: AGORA_PAINEL.meio, respostas: respostasDoPainel("geral", "meio") });
  await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .aviso")].find((b) => b.textContent.includes("Repasse de Cidade Jardim")).click());
  await calmo(s.page);
  ok(pedidos(s.api, "/api/financeiro/repasses").some((p) => p.busca.congregacaoId === "7"), "geral: a tarefa abre o repasse de Cidade Jardim", pedidos(s.api, "/api/financeiro/repasses"));
  await fechar(s, "geral, a tarefa");

  // a área: a linha abre os lançamentos da congregação dela; todas, a pedido
  s = await abrir("area", "celular-1366", { painel: true, agora: AGORA_PAINEL.meio, respostas: respostasDoPainel("area", "meio") });
  ok(!(await textoTela(s.page)).includes("Filadélfia"), "área: a congregação em dia não aparece na lista do que está pendente");
  await clicar(s.page, "Ver as 8 congregações ›");
  ok((await textoTela(s.page)).includes("Filadélfia"), "área: \"Ver as 8\" mostra também as em dia");
  ok(await clicar(s.page, "Rosa de Saron"), "área: o nome da congregação se clica");
  ok(pedidos(s.api, "/api/financeiro/lancamentos").some((p) => p.busca.congregacaoId === "5"), "área: abre a planilha de Rosa de Saron", pedidos(s.api, "/api/financeiro/lancamentos"));
  await fechar(s, "área, a linha");

  // uma leitura que falha não derruba as outras, e o "Tentar de novo" lê só ela
  const respostas = respostasDoPainel("geral", "meio"), boa = respostas["/api/financeiro/despesas/fila"];
  respostas["/api/financeiro/despesas/fila"] = FALHA;
  s = await abrir("geral", "celular-1366", { painel: true, agora: AGORA_PAINEL.meio, respostas });
  let t = await textoTela(s.page);
  ok(t.includes("Não deu para ler as despesas agora.") && t.includes("Repasse de Betel para conferir") && t.includes("—"), "a falha das despesas: o aviso, o traço e o resto no lugar", t.slice(0, 700));
  await foto(s.page, "geral-notebook-falha");
  respostas["/api/financeiro/despesas/fila"] = boa;
  s.api.estado.pedidos.length = 0;
  await clicar(s.page, "Tentar de novo");
  t = await textoTela(s.page);
  ok(t.includes("2 despesas para aceitar") && !t.includes("Não deu para ler"), "a falha das despesas: \"Tentar de novo\" completa o Painel");
  ok(s.api.estado.pedidos.length === 1, "a falha das despesas: só ela é lida de novo", s.api.estado.pedidos.map((p) => p.caminho));
  await fechar(s, "a falha");

  // sem nenhum recibo em branco e com os valores abaixo de zero: o zero é número, e o negativo se escreve como no Caixa da congregação
  const limites = respostasDoPainel("local", "meio");
  limites["/api/financeiro/blocos"].corpo.resumo.folhasLivres = 0;
  Object.assign(limites["/api/financeiro/repasses"].corpo, { naGeral: -5000, comEla: -10001 });
  for (const disp of ["celular-1366", "celular-390"]) {
    s = await abrir("local", disp, { painel: true, agora: AGORA_PAINEL.meio, respostas: limites });
    const ns = await s.page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz .num")].map((x) => x.innerText.replace(/\s+/g, " ").trim()));
    ok(ns[0] === "− R$ 50,00 no caixa da congregação" && ns[2] === "R$ 100,01 falta acertar, do dinheiro com a congregação" && ns[3] === "0 recibos em branco", `os limites (${disp}): o zero e os negativos`, ns);
    ok(!(await s.page.$("#financeiroRaiz .espera")), `os limites (${disp}): nenhum número fica à espera`);
    await foto(s.page, `local-${disp}-limites`);
    await fechar(s, `os limites (${disp})`);
  }

  // a virada do ano com dezembro ainda aberto: a coluna do repasse diz de que mês é
  const virada = respostasDoPainel("area", "zerado"), dez = virada["/api/financeiro/repasses/area"].corpo;
  dez.mes = "2026-12-01";
  dez.congregacoes[0].situacao = { texto: "falta o último", tom: "azul" };
  s = await abrir("area", "celular-1366", { painel: true, agora: AGORA_PAINEL.zerado, respostas: virada });
  t = await textoTela(s.page);
  ok(t.includes("Repasse de dezembro") && t.includes("Vila Nova o último repasse de dezembro") && t.includes("lançado em janeiro"), "a virada: cada mês pelo nome", t.slice(0, 500));
  await foto(s.page, "area-notebook-virada");
  await fechar(s, "a virada");

  // a sessão que perdeu o cargo: as três leituras recusadas, o aviso e os três nomes
  const negado = { status: 403, corpo: { sucesso: false, mensagem: "Você não tem permissão para isso." } };
  s = await abrir("local", "celular-1366", { painel: true, agora: AGORA_PAINEL.meio, respostas: Object.fromEntries(Object.keys(limites).map((k) => [k, negado])) });
  ok((await textoTela(s.page)).includes("Não deu para ler os lançamentos, os repasses e os blocos de recibo agora."), "recusadas: os três nomes");
  const avisos = await s.page.evaluate(() => [...document.querySelectorAll("#toastContainer .toast")].map((x) => x.textContent.trim()));
  ok(avisos.length >= 1 && new Set(avisos).size === 1, "recusadas: o aviso da recusa", avisos);
  await fechar(s, "recusadas");

  // quem só tem as despesas continua abrindo nelas, sem o Painel
  s = await abrir("dirigente", "celular-1366", { painel: true });
  const menu = await caminho(s.page);
  ok(menu.length === 1 && menu[0].texto === "Saídas" && menu[0].ativo, "só despesas: abre em Saídas, sem o Painel no menu", menu);
  await fechar(s, "só despesas");
};
