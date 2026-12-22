// prova-resultados.js — a 3ª fatia das telas dos Departamentos (#194; r39-consolidado): o consolidado da congregação, da área e do campo, com o mês × o mês
// passado no centro, o gráfico que cada um monta e o mês a mês com a planilha. Rodar pelo PowerShell, depois do `npm run build` (veja o README).
"use strict";
const { ok, abrir, clicar, menu, texto, foto, limpa, fim, rodar, calmo, RAIZ_TELA } = require("./equipamento.js");
const M = require("./servidor-de-mentira.js");

const HOJE = "2027-03-26", MESES = ["2027-01", "2027-02"];
/** janeiro e fevereiro aceitos em toda a igreja (menos os que `fora` disser, em fevereiro) */
const aceitos = (e, meses = MESES, fora = () => false) => { for (const m of meses) M.encher(e, m, "ACEITO", { so: (d, c) => m !== meses.at(-1) || !fora(d, c) }); };
const escolher = async (s, chip, opcao) => (await clicar(s, chip, `${RAIZ_TELA} button[aria-haspopup=listbox]`)) && clicar(s, opcao, "[role=option]");
const aba = (s, nome) => clicar(s, nome, ".abas button");

/** num gráfico de barras, todas começam na mesma linha */
const alinhadas = async (s, rot) => ok(await s.page.evaluate((r) => [...document.querySelectorAll(`${r} ul`)].every((u) => new Set([...u.querySelectorAll(":scope > li .barra")].filter((x) => x.offsetParent).map((x) => Math.round(x.getBoundingClientRect().left))).size <= 1), RAIZ_TELA), `${rot}: as barras começam na mesma linha`);

async function campo(largura) {
  const e = M.novoEstado({ perfil: "miriam", hoje: HOJE }), rot = `campo ${largura}`;
  aceitos(e);
  const s = await abrir(e, largura);
  ok(await menu(s, "Consolidado"), `${rot}: abre`);
  if (e.pedidos.at(-1).q.mes === "2027-03") ok(await escolher(s, "Março de 2027", "Fevereiro de 2027"), `${rot}: escolhe fevereiro`);
  let t = await texto(s);
  ok((s.celular || t.includes("Consolidado de fevereiro · o campo todo")) && t.includes("45 congregações, os 8 juntos · os 360 aceitos · comparado com janeiro"), `${rot}: o título e quantos`, t.slice(0, 400));
  ok(/Pessoas [\d.]+ .{2,12}sobre janeiro|Pessoas [\d.]+ igual a janeiro/.test(t) && /Fevereiro (cresceu|caiu|ficou)/.test(t) && t.includes("constante crescimento"), `${rot}: o mês × o mês passado e a chamada`, t.slice(300, 1500));
  ok(t.includes("Pessoas por departamento") && t.includes("As secretarias contam") && t.includes("no discipulado") && t.includes("cestas") && !t.includes("2026"), `${rot}: as pessoas, as secretarias, e nada de 2026`, t.slice(900, 2600));
  await limpa(s, rot); await alinhadas(s, rot); await foto(s, "resultado-campo", true);
  ok(await clicar(s, "Ver o dinheiro de cada um") && (await texto(s)).includes("Entradas Para a Geral No local"), `${rot}: o dinheiro de cada um`);
  await limpa(s, `${rot} dinheiro`);
  ok(await aba(s, "Cultos e ações"), `${rot}: cultos e ações`);
  t = await texto(s); ok(t.includes("Cultos realizados por departamento") && t.includes("Secretarias") && t.includes("Os 8") && t.includes("As ações uma a uma") && t.includes("Idas a eventos"), `${rot}: as ações`, t.slice(0, 900));
  await limpa(s, `${rot} ações`); await alinhadas(s, `${rot} ações`); await foto(s, "resultado-acoes", true);
  ok(await aba(s, "As áreas"), `${rot}: as áreas`);
  t = await texto(s); ok(t.includes("Em comunhão por área") && /O campo 45 /.test(t) && t.includes("“Por congregação” = os cultos da área divididos pelas congregações dela."), `${rot}: as 4 lado a lado`, t.slice(0, 900));
  await limpa(s, `${rot} áreas`); await foto(s, "resultado-areas", true);
  ok(await clicar(s, "Área 2", `${RAIZ_TELA} table button`) && e.pedidos.at(-1).q.area === "2", `${rot}: toca na Área 2`, e.pedidos.at(-1));
  t = await texto(s); ok(t.includes("Pessoas por congregação") && t.includes("Vila Nova") && !t.includes("Peniel"), `${rot}: a área por congregação`, t.slice(0, 700));
  await limpa(s, `${rot} área 2`); await alinhadas(s, `${rot} área 2`); await foto(s, "resultado-area", true);
  ok(await escolher(s, "Os 8", "UMADESPA") && e.pedidos.at(-1).q.departamento === "2" && e.pedidos.at(-1).q.area === "2", `${rot}: só a UMADESPA`, e.pedidos.at(-1));
  await limpa(s, `${rot} área 2 UMADESPA`);
  ok(await escolher(s, "Área 2", "Vila Nova") && (await texto(s)).includes("o relatório aceito"), `${rot}: um relatório só`, (await texto(s)).slice(0, 400));
  await limpa(s, `${rot} um relatório`);
  ok(await escolher(s, "UMADESPA", "EBD"), `${rot}: a EBD, que não reúne pessoas`);
  t = await texto(s); ok(!t.includes("Pessoas por") && t.includes("matriculados"), `${rot}: sem pessoas, com os matriculados`, t.slice(0, 900));
  await limpa(s, `${rot} EBD`);
  if (!s.celular) { ok(await clicar(s, "Imprimir") && await s.page.evaluate(() => window.__printou === 1 && /Consolidado de fevereiro/.test(window.__impresso)), `${rot}: imprime o que se vê`); }
  await fim(s, rot);
}

/** com menos relatórios que em janeiro, ninguém diz que caiu; e o mês sem nada */
async function emConstrucao(largura) {
  const e = M.novoEstado({ perfil: "miriam", hoje: HOJE }), rot = `poucos aceitos ${largura}`;
  aceitos(e, MESES, (d, c) => c > 30);
  const s = await abrir(e, largura);
  await menu(s, "Consolidado");
  ok((await texto(s)).includes("Nenhum relatório de março") || (await texto(s)).includes("Março ainda não tem relatório aceito"), `${rot}: março ainda vazio`, (await texto(s)).slice(0, 400));
  await limpa(s, `${rot} março`);
  await escolher(s, "Março de 2027", "Fevereiro de 2027");
  const t = await texto(s);
  ok(t.includes("Fevereiro ainda tem 240 relatórios aceitos; janeiro teve 360") && !/caiu/.test(t), `${rot}: não diz que caiu`, t.slice(300, 1200));
  await limpa(s, rot); await foto(s, "resultado-poucos", s.celular);
  ok(await clicar(s, "Ver o que falta") && (await texto(s)).includes("enviados"), `${rot}: vai ao painel`);
  await fim(s, rot);
}

async function congregacao(largura) {
  const e = M.novoEstado({ perfil: "abel", hoje: HOJE }), rot = `congregação ${largura}`;
  aceitos(e);
  const s = await abrir(e, largura);
  await menu(s, "Consolidado"); await escolher(s, "Março de 2027", "Fevereiro de 2027");
  const t = await texto(s);
  ok((s.celular || t.includes("Consolidado de fevereiro · Vila Nova")) && t.includes("os 8 aceitos · comparado com janeiro") && t.includes("Pessoas por departamento") && t.includes("Cultos realizados por departamento") && t.includes("As ações"), `${rot}: tudo numa aba`, t.slice(0, 600));
  ok(!t.includes("Cultos e ações") && t.includes("Monte o seu gráfico"), `${rot}: só duas abas`);
  await limpa(s, rot); await foto(s, "resultado-local", true);
  await fim(s, rot);
}

async function grafico(largura) {
  const e = M.novoEstado({ perfil: "miriam", hoje: HOJE }), rot = `gráfico ${largura}`;
  aceitos(e);
  const s = await abrir(e, largura);
  await menu(s, "Consolidado"); await escolher(s, "Março de 2027", "Fevereiro de 2027");
  ok(await aba(s, "Monte o seu gráfico"), `${rot}: abre`);
  ok((await texto(s)).includes("Cultos realizados · por departamento"), `${rot}: começa pelos cultos`, (await texto(s)).slice(0, 500));
  await limpa(s, rot);
  ok(await escolher(s, "Cultos realizados", "Entradas") && await escolher(s, "Departamento", "Congregação"), `${rot}: as entradas por congregação`);
  let t = await texto(s); ok(t.includes("Entradas · por congregação") && t.includes("Ver todas as 45") && /R\$ [\d.]+,\d\d [+−]R\$/.test(t), `${rot}: as 15 primeiras, em reais`, t.slice(0, 700));
  await limpa(s, `${rot} entradas`); await foto(s, "resultado-grafico-barras", true);
  ok(await clicar(s, "Ver todas as 45") && (await texto(s)).includes("Só as 15 primeiras"), `${rot}: vê todas`);
  ok(await escolher(s, "Barras", "Colunas"), `${rot}: em colunas`); await limpa(s, `${rot} colunas`); await foto(s, "resultado-grafico-colunas", s.celular);
  ok(await clicar(s, "Comparar com janeiro") && !(await texto(s)).includes("Janeiro"), `${rot}: sem comparar`, (await texto(s)).slice(0, 500));
  ok(await escolher(s, "Congregação", "Mês a mês") && await escolher(s, "Colunas", "Linha"), `${rot}: o mês a mês em linha`);
  t = await texto(s); ok(t.includes("Entradas · mês a mês") && e.pedidos.at(-1).caminho === "departamentos/meses", `${rot}: lê os meses`, e.pedidos.at(-1));
  await limpa(s, `${rot} linha`); await foto(s, "resultado-grafico-linha", s.celular);
  await menu(s, "Mês a mês"); await menu(s, "Consolidado");
  ok((await texto(s)).includes("Entradas · mês a mês"), `${rot}: a escolha fica guardada`, (await texto(s)).slice(0, 400));
  await fim(s, rot);
}

async function meses(largura) {
  const e = M.novoEstado({ perfil: "daniel", hoje: "2027-07-15" }), rot = `mês a mês ${largura}`, seis = ["2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"];
  for (const m of seis) M.encher(e, m, "ACEITO", { so: (d, c) => d === 2 && !(m === "2027-04" && c === 9) });
  const s = await abrir(e, largura);
  await s.page.evaluate(() => { window.XLSX = { utils: { book_new: () => ({}), aoa_to_sheet: (l) => { window.__linhas = l; return {}; }, book_append_sheet: () => {} }, writeFile: (_, n) => { window.__arquivo = n; } }; });
  ok(await menu(s, "Mês a mês"), `${rot}: abre`);
  const t = await texto(s);
  if (!s.celular) ok(t.includes("Mês a mês · UMADESPA · a Igreja toda") && t.includes("janeiro a junho de 2027 · só os aceitos · emitido na quinta, 15/07/2027"), `${rot}: o título e o período`, t.slice(0, 300));
  else ok(t.includes("Integração em junho") && t.includes("para a Geral"), `${rot}: os 2 números`, t.slice(0, 300));
  ok(t.includes("O dinheiro, mês a mês") && t.includes("jan/2027") && t.includes("Relatórios aceitos 45 45 45 44 45 45") && t.includes("Jovens ") && t.includes("Abril: 44 de 45 aceitos (conta em abril quando for aceito)."), `${rot}: os gráficos, a tabela e a nota`, t.slice(200, 1500));
  await limpa(s, rot); await foto(s, "resultado-meses", true);
  ok(await clicar(s, "Baixar a planilha") && await s.page.evaluate(() => /Mês a mês - UMADESPA - a Igreja toda\.xlsx/.test(window.__arquivo) && window.__linhas.length === 10 && typeof window.__linhas[9][1] === "number"), `${rot}: baixa a planilha`, await s.page.evaluate(() => [window.__arquivo, window.__linhas]));
  await fim(s, rot);
}

/** o líder local de um departamento só, em janeiro (o primeiro mês), e o erro do servidor */
async function umSo(largura) {
  const e = M.novoEstado({ perfil: "lucas", hoje: "2027-02-26" }), rot = `líder local ${largura}`;
  M.por(e, 2, 12, "2027-01", M.VILA_NOVA, "ACEITO", { conferido: true });
  const s = await abrir(e, largura);
  await menu(s, "Consolidado"); await escolher(s, "Fevereiro de 2027", "Janeiro de 2027");
  let t = await texto(s);
  ok(t.includes("Janeiro ainda não tem com o que comparar") && t.includes("sem dezembro para comparar") && !t.includes("Ver o dinheiro de cada um"), `${rot}: sem mês de antes`, t.slice(0, 900));
  await limpa(s, rot); await foto(s, "resultado-um-so", s.celular);
  e.falhar = "meses"; await menu(s, "Mês a mês"); await calmo(s.page);
  t = await texto(s); ok(t.includes("Não deu para ler agora."), `${rot}: o erro tem o tentar de novo`, t.slice(0, 200));
  e.falhar = null; await clicar(s, "Tentar"); ok((await texto(s)).includes("O dinheiro, mês a mês"), `${rot}: tenta de novo`, (await texto(s)).slice(0, 300));
  await limpa(s, `${rot} um mês`); await foto(s, "resultado-meses-um", s.celular);
  await fim(s, rot);
}

rodar("prova-resultados", { campo, emConstrucao, congregacao, grafico, meses, umSo });
