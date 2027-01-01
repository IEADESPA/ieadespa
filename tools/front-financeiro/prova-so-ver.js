// prova-so-ver.js — quem só VÊ o Financeiro (issue #142, decisões dele de 09/12/2026: o Secretário Geral, ou quem tiver só o "financeiro_ver") no Edge
// sem tela, com a CSP final. Chamada pelo navegador.js (SO=sover), que passa as ferramentas. Para cada tela em que a Tesouraria Geral grava, a mesma
// tela, com os mesmos dados de mentira, aberta duas vezes: pela Geral (o botão de gravar aparece: prova que o rótulo procurado é o de verdade) e por
// quem só vê (o perfil "soVer": a Geral com "financeiro_ver" e sem "financeiro"). Quem só vê abre o módulo e cada tela, sem nenhum botão de lançar,
// fechar ou pagar, sem nenhum pedido que grava e sem erro de script. O servidor recusa de novo (api/shared/__tests__/financeiroVer.test.js).
"use strict";
const { AGORA_DEPARTAMENTOS } = require("./dados-departamentos.js");
const { AGORA_RATEIO } = require("./dados-rateio.js");
const { AGORA_FECHAMENTO } = require("./dados-fechamento.js");
const { AGORA_CAIXA } = require("./dados-caixa.js");
const { AGORA_SALDOS } = require("./dados-saldos.js");

module.exports = async function provarSoVer(f) {
  const { abrir, fechar, ok, calmo, espera, textoTela } = f;
  const LANC = "/api/financeiro/lancamentos";
  const REP = "/api/financeiro/repasses";

  // ---- as ferramentas ----
  async function abrirGrupo(page, grupo) {
    await page.evaluate((g) => {
      const b = [...document.querySelectorAll("button.cab[aria-expanded]")].find((x) => x.textContent.includes(g));
      if (b && b.getAttribute("aria-expanded") === "false") b.click();
    }, grupo);
    await calmo(page);
  }
  async function irItem(s, grupo, rotulo) {
    await abrirGrupo(s.page, grupo);
    const achou = await s.page.evaluate((r) => {
      const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === r);
      if (b) b.click();
      return !!b;
    }, rotulo);
    await calmo(s.page);
    await espera(250);
    await calmo(s.page);
    return achou;
  }
  async function clicarNaTela(page, texto) {
    const achou = await page.evaluate((x) => {
      const b = [...document.querySelectorAll("#financeiroRaiz button, #financeiroRaiz a")].find((e) => e.textContent.replace(/\s+/g, " ").trim() === x && e.offsetParent !== null);
      if (b) b.click();
      return !!b;
    }, texto);
    await calmo(page);
    await espera(200);
    await calmo(page);
    return achou;
  }
  /** a congregação Vila Nova no seletor (o "Lançando por", o "Recebendo de" ou o "Vendo") */
  async function escolherVilaNova(s, caminho) {
    await s.page.evaluate(() => { const b = document.querySelector("#financeiroRaiz button.troca"); if (b) b.click(); });
    await calmo(s.page);
    const antes = s.api.estado.pedidos.filter((p) => p.caminho === caminho).length;
    await s.page.keyboard.type("Vila");
    await calmo(s.page);
    await s.page.keyboard.press("Enter");
    for (let i = 0; i < 30 && s.api.estado.pedidos.filter((p) => p.caminho === caminho).length <= antes; i++) await espera(100);
    await calmo(s.page);
  }
  async function abrirCentro(s, nome) {
    await s.page.evaluate((n) => { const b = [...document.querySelectorAll("#financeiroRaiz .centro")].find((x) => x.textContent.includes(n)); if (b) b.click(); }, nome);
    await calmo(s.page);
    await espera(200);
    await calmo(s.page);
  }
  /** os botões e links à vista no módulo: o texto e o nome para o leitor de tela */
  const rotulos = (page) => page.evaluate(() => [...document.querySelectorAll("#financeiroRaiz button, #financeiroRaiz a")].filter((b) => b.offsetParent !== null)
    .flatMap((b) => [b.textContent.replace(/\s+/g, " ").trim(), (b.getAttribute("aria-label") || "").trim()]).filter(Boolean));
  const gravacoes = (api) => api.estado.pedidos.filter((p) => p.metodo !== "GET" && p.metodo !== "HEAD");
  const achados = (lista, padroes) => lista.filter((x) => padroes.some((p) => p.test(x)));

  // ---- as telas: como chegar, os botões que gravam, e o que a tela diz (para a Geral e para quem só vê) ----
  const TELAS = [
    { nome: "Lançamentos", opcoes: {}, ir: async (s) => { await irItem(s, "Tesouraria do dia a dia", "Lançamentos"); await escolherVilaNova(s, LANC); },
      grava: [/^Salvar \(Ctrl \+ S\)$/, /^Linha de lançar$/], geral: ["Lançando por"], soVer: ["Vendo", "só consulta"], soVerNao: ["Lançando por", "fica registrado que a Geral lançou"] },
    { nome: "Dízimos por Pix (a trava)", opcoes: { pix: "trava" }, ir: async (s) => { await irItem(s, "Tesouraria do dia a dia", "Lançamentos"); await escolherVilaNova(s, LANC); },
      grava: [/^Ligar agora$/, /^Salvar: ligue antes$/] },
    { nome: "Blocos de recibo", opcoes: {}, ir: (s) => irItem(s, "Tesouraria do dia a dia", "Blocos de recibo"), grava: [/^Cadastrar lote da gráfica$/] },
    { nome: "Folhas do bloco", opcoes: {}, ir: async (s) => { await irItem(s, "Tesouraria do dia a dia", "Blocos de recibo"); await clicarNaTela(s.page, "Folhas do bloco"); },
      grava: [/^Registrar$/], geral: ["A folha que você clicou"], soVerNao: ["A folha que você clicou", "só escolha o que aconteceu"] },
    { nome: "Livro de entrada e saída", opcoes: {}, ir: async (s) => { await irItem(s, "Tesouraria do dia a dia", "Blocos de recibo"); await clicarNaTela(s.page, "Livro de entrada e saída"); },
      grava: [/^Registrar entrada$/, /^Registrar saída$/], soVer: ["Entrada e saída de blocos quem registra é a Tesouraria Geral."] },
    { nome: "Fechamento do mês", opcoes: { fechamento: "pedido", agora: AGORA_FECHAMENTO.pedido }, ir: (s) => irItem(s, "Tesouraria do dia a dia", "Fechamento do mês"),
      grava: [/^Pedir correção$/, /^Corrigir ›$/, /^Corrigido: volta para a conferência$/] },
    { nome: "Deptos. e secretarias (o painel)", opcoes: { agora: AGORA_DEPARTAMENTOS }, ir: (s) => irItem(s, "Contas e bancos", "Deptos. e secretarias"),
      grava: [], geral: ["Toque num centro para lançar."], soVerNao: ["Toque num centro para lançar."] },
    { nome: "Deptos. e secretarias (o livro de um centro)", opcoes: { agora: AGORA_DEPARTAMENTOS },
      ir: async (s) => { await irItem(s, "Contas e bancos", "Deptos. e secretarias"); await abrirCentro(s, "União de Mocidade"); },
      grava: [/^Lançar a entrada$/, /^estornar$/], soVer: ["Quem lança no livro dos departamentos e das secretarias é a Tesouraria Geral."] },
    { nome: "Saldo das congregações (#339)", opcoes: { saldos: "r339", agora: AGORA_SALDOS.r339, entradas: [{ id: 8001, congregacao: 12, tipo: "ENTRADA", categoria: "ANTERIOR", dia: "2027-01-25", titulo: "Saldo anterior", valor: 85000 }] },
      ir: (s) => irItem(s, "Contas e bancos", "Saldo das congregações"), grava: [/^Lançar uma entrada$/, /^estornar$/], geral: ["Saldo anterior"], soVer: ["Saldo anterior"] },
    { nome: "Caixa único", opcoes: { caixa: "p3", agora: AGORA_CAIXA.p3 }, ir: (s) => irItem(s, "Pessoas e repasses", "Caixa único"),
      grava: [/^Anotar: virou Pix$/], soVer: ["O fim do dia"] },
    { nome: "Repasses", opcoes: { repasse: "fim", agora: "2026-12-03T13:20:00Z" }, ir: async (s) => { await irItem(s, "Pessoas e repasses", "Repasses"); await escolherVilaNova(s, REP); },
      grava: [/^Aceitar/, /^Mandar para a Geral conferir$/], geral: ["Recebendo de"], soVer: ["Vendo"], soVerNao: ["Recebendo de", "Receber o repasse"] },
    { nome: "Rateio geral", opcoes: { agora: AGORA_RATEIO }, ir: (s) => irItem(s, "Pessoas e repasses", "Rateio geral"), grava: [/^Ratear o repasse$/, /^Ratear os \d+ repasses$/, /^Marque o que vai ratear$/] },
    { nome: "Para o contador", opcoes: {}, ir: (s) => irItem(s, "Relatórios", "Para o contador"),
      grava: [/^Mandar o pacote/, /^Trocar o escritório/, /^Cadastrar o escritório/, /^Anotar:/] }
  ];

  for (const tela of TELAS) {
    // a Geral (quem lança): o rótulo procurado é o de verdade
    let s = await abrir("geral", "notebook", tela.opcoes);
    await tela.ir(s);
    let r = await rotulos(s.page);
    let t = await textoTela(s.page);
    if (tela.grava.length) ok(achados(r, tela.grava).length > 0, `${tela.nome}: a Geral vê o botão de gravar (o rótulo da prova é o da tela)`, r.slice(0, 30));
    for (const x of tela.geral || []) ok(t.includes(x), `${tela.nome}: a Geral lê "${x}"`, t.slice(0, 300));
    await fechar(s, `${tela.nome}, a Geral`);

    // quem só vê: a mesma tela, sem gravar
    s = await abrir("soVer", "notebook", tela.opcoes);
    await tela.ir(s);
    r = await rotulos(s.page);
    t = await textoTela(s.page);
    ok(t.length > 40 && !/Você não tem acesso|Sem permissão/.test(t), `${tela.nome}: quem só vê abre a tela`, t.slice(0, 200));
    ok(achados(r, tela.grava).length === 0, `${tela.nome}: quem só vê não tem botão de lançar, fechar nem pagar`, achados(r, tela.grava));
    for (const x of tela.soVer || []) ok(t.includes(x), `${tela.nome}: quem só vê lê "${x}"`, t.slice(0, 300));
    for (const x of tela.soVerNao || []) ok(!t.includes(x), `${tela.nome}: quem só vê não lê "${x}"`, t.slice(0, 300));
    ok(gravacoes(s.api).length === 0, `${tela.nome}: quem só vê não manda nada que grava ao servidor`, gravacoes(s.api));
    await fechar(s, `${tela.nome}, quem só vê`);
  }

  // ---- o Contador no celular (#168, o n3 da reconferência da 2ª leva): o 036b1b5f levou ao celular o que o notebook tem (mandar o pacote, o
  // escritório e o ano passado), com o mesmo soVe. Em cada largura de celular, a Geral vê cada botão de gravar (o rótulo procurado é o de verdade)
  // e quem só vê não vê nenhum, nem manda nada que grava. O layout é o do celular (sem as duas colunas do notebook).
  const CONTADOR_GRAVA = [/^Mandar o pacote/, /^Trocar o escritório/, /^Cadastrar o escritório/, /^Anotar:/, /^Mandar ao contador$/];
  const CONTADOR_DA_GERAL = [/^Mandar o pacote/, /^Trocar o escritório/, /^Anotar:/];
  const doNotebook = (page) => page.evaluate(() => document.querySelector("#financeiroRaiz .dois") !== null);
  for (const largura of [360, 390, 412]) {
    const nome = `Para o contador, celular de ${largura} px`;
    let s = await abrir("geral", `celular-${largura}`);
    await irItem(s, "Relatórios", "Para o contador");
    let r = await rotulos(s.page);
    ok(!(await doNotebook(s.page)), `${nome}: a tela é a do celular`);
    for (const p of CONTADOR_DA_GERAL) ok(achados(r, [p]).length > 0, `${nome}: a Geral vê "${p.source.slice(1)}" (o rótulo da prova é o da tela)`, r.slice(0, 30));
    await fechar(s, `${nome}, a Geral`);

    s = await abrir("soVer", `celular-${largura}`);
    await irItem(s, "Relatórios", "Para o contador");
    r = await rotulos(s.page);
    const t = await textoTela(s.page);
    ok(!(await doNotebook(s.page)), `${nome}: quem só vê também abre a tela do celular`);
    ok(t.length > 40 && !/Você não tem acesso|Sem permissão/.test(t), `${nome}: quem só vê abre a tela`, t.slice(0, 200));
    ok(achados(r, CONTADOR_GRAVA).length === 0, `${nome}: quem só vê não tem botão de mandar, de trocar o escritório nem de anotar`, achados(r, CONTADOR_GRAVA));
    ok(gravacoes(s.api).length === 0, `${nome}: quem só vê não manda nada que grava ao servidor`, gravacoes(s.api));
    await fechar(s, `${nome}, quem só vê`);
  }
};
