// prova-alcance-telas.js — no celular (360 px), nenhuma tabela esconde coluna nem botão e nenhuma tela anda para o lado (#305). Abre TODAS as telas da
// casca como Geral, com a API simulada (listas cheias), e aperta cada botão uma vez; nas telas novas (Membros, Finanças e Estrutura), abre cada item
// do menu. Depois de cada passo mede todas as tabelas à vista (alcance.js). Tela ou tabela nova entra sozinha: nada aqui tem lista de telas.
// Roda no CI (.github/workflows/sistema-testes-tela.yml). APP=<outra pasta app> prova outra versão; TELAS=reunioes,orgaos roda só essas.
"use strict";
const { ok, abrir, calmo, rodar } = require("./equipamento.js");
const { responder } = require("./dados-celular.js");
const medirAlcance = require("./alcance.js");
const PERMISSOES = [...require("../csp-e2e/modelo-respostas.json").permissoes, "expansao"];
const ABAS_DO_NAVEGADOR = 3, BOTOES_POR_TELA = 45;
const SO_TELAS = process.env.TELAS ? process.env.TELAS.split(",") : null;
// o que sai da tela ou do sistema em vez de abrir alguma coisa nela
const SAI_DA_TELA = /sair|logout|entrarModulo|mostrarTelaPainelInicial|MenuRecolhido|alternarTema/i;

/** todas as telas que existem no index.html: { f: a função que abre, nome, aba } */
const telasDaCasca = (page) => page.evaluate(() => {
  const nomes = (prefixo, classe) => [...document.querySelectorAll(`[id^="${prefixo}"].${classe}`)].map((x) => x.id.slice(prefixo.length).toLowerCase());
  const subs = (modulo, f) => nomes(`sub${modulo}`, "sub-aba-secretaria").map((nome) => ({ f, nome, aba: modulo.toLowerCase() }));
  return [...nomes("aba", "aba-secretaria").map((nome) => ({ f: "", nome, aba: nome })),
    ...subs("Meupainel", "mostrarSubAbaMeupainel"), ...subs("Pessoas", "mostrarSubAbaPessoas"), ...subs("Financeiro", "mostrarSubAbaFinanceiro")];
});

async function telas(largura) {
  if (largura !== 360) return;   // a largura mais apertada; as outras são de prova-tabelas-celular.js
  const nova = () => abrir("geral", largura, { responder, permissoes: PERMISSOES, pelosCartoes: true });
  const s0 = await nova();
  const todas = (await telasDaCasca(s0.page)).filter((t) => !SO_TELAS || SO_TELAS.includes(t.nome));
  await s0.ctx.close();
  const fila = [...todas], tabelas = new Set(), defeitos = new Map(), semAbrir = [], erros = [];
  let passos = 0;

  async function medir(s, onde) {
    passos++;
    const m = await s.page.evaluate(medirAlcance);
    for (const t of m.tabelas) {
      const chave = [t.dono, t.tabela, t.cabecalho].join(" ");
      tabelas.add(chave);
      if (t.ruins.length && !defeitos.has(chave)) defeitos.set(chave, { onde, tabela: `${t.dono} ${t.tabela}`, quantos: t.ruins.length, ex: t.ruins[0] });
    }
    if (m.pagina > 1 && !defeitos.has(`página ${onde.split(" > ")[0]}`)) defeitos.set(`página ${onde.split(" > ")[0]}`, { onde, pagina: `anda ${m.pagina} px para o lado` });
  }
  async function ir(s, t) {
    await s.page.evaluate(({ f, nome, aba }) => {
      localStorage.clear();   // o que o passo de antes guardou no aparelho (a turma baixada da EBD) não entra neste
      document.getElementById("modalOverlay").classList.add("escondido");
      for (const d of document.querySelectorAll("dialog[open]")) d.close();
      const modulo = Object.keys(MODULOS).find((k) => MODULOS[k].abas.includes(aba));
      if (modulo) entrarModulo(modulo);
      mostrarAbaSecretaria(aba);
      if (f) ({ mostrarSubAbaMeupainel, mostrarSubAbaPessoas, mostrarSubAbaFinanceiro })[f](nome);
    }, t);
    await calmo(s.page);
  }
  /** as telas novas: cada item do menu do módulo (os grupos fechados abrem antes) */
  async function pelosMenus(s, t, rotulo) {
    const itens = () => s.page.evaluate(() => {
      const raiz = [...document.querySelectorAll(".menu-svelte")].find((x) => x.querySelector("button.item, button.cab"));
      if (!raiz) return [];
      for (const c of raiz.querySelectorAll("button.cab[aria-expanded=false]")) c.click();
      return new Promise((r) => setTimeout(() => r([...raiz.querySelectorAll("button.item")].map((b) => b.textContent.replace(/\s+/g, " ").trim())), 60));
    });
    for (const item of await itens()) {
      await itens();
      await s.page.evaluate((i) => { const b = [...document.querySelectorAll(".menu-svelte button.item")].find((x) => x.textContent.replace(/\s+/g, " ").trim() === i); if (b) b.click(); }, item);
      await calmo(s.page);
      await medir(s, `${rotulo} > ${item}`);
    }
  }
  async function botoes(s, t, rotulo) {
    const feitos = new Set();
    for (const c of await s.page.evaluate(() => window.__reg.controles())) {
      const evento = ["click", "submit", "change"].find((e) => c.eventos.includes(e));
      const acao = evento && JSON.stringify(c.codigo[evento]).replace(/["'\\[\]]/g, "").slice(0, 60);
      if (!evento || feitos.has(acao) || SAI_DA_TELA.test(acao)) continue;
      feitos.add(acao);
      if (feitos.size > BOTOES_POR_TELA) break;
      await ir(s, t);
      await s.page.evaluate((alvo, e) => { window.__reg.preencher(); window.__reg.agir(alvo, e); }, { tag: c.tag, rotulo: c.rotulo, ord: c.ord }, evento);
      await calmo(s.page);
      await medir(s, `${rotulo} > ${c.rotulo.slice(0, 40)}`);
    }
  }

  await Promise.all(Array.from({ length: ABAS_DO_NAVEGADOR }, async () => {
    let s = await nova();
    for (let t = fila.shift(); t; t = fila.shift()) {
      const rotulo = t.f ? `${t.aba}:${t.nome}` : t.nome;
      try {
        await ir(s, t);
        await medir(s, rotulo);
        await pelosMenus(s, t, rotulo);
        await botoes(s, t, rotulo);
      } catch (e) {   // um botão que recarrega a página derruba a visita: a tela conta como não aberta, à vista na saída
        semAbrir.push(`${rotulo}: ${String(e.message).slice(0, 120)}`);
        await s.ctx.close().catch(() => null);
        s = await nova();
      }
    }
    erros.push(...s.erros);
    await s.ctx.close();
  }));
  console.log(`  ${todas.length} telas, ${passos} passos, ${tabelas.size} tabelas diferentes`);
  for (const d of defeitos.values()) console.log(`    - ${JSON.stringify(d)}`);
  ok(SO_TELAS || (todas.length > 100 && tabelas.size > 150), "abriu as telas e achou as tabelas", { telas: todas.length, tabelas: tabelas.size });
  ok(!semAbrir.length, "toda tela foi percorrida até o fim", semAbrir);
  ok(!defeitos.size, `nenhuma tabela esconde coluna ou botão e nenhuma tela anda para o lado (${largura}): ${defeitos.size} defeito(s)`, [...defeitos.values()].slice(0, 3));
  if (erros.length) console.log(`  (avisos de script, com a API simulada: ${erros.length})`, erros.slice(0, 2));
}

rodar("O alcance das tabelas em todas as telas, no celular (#305)", { telas: [telas] });
