// prova-painel.js — a 3ª fatia das telas dos Departamentos (#194; r39-painel): o painel do mês em cada nível. O líder local vê o que falta e o dinheiro pela
// regra; o dirigente, os 8 da congregação, e lembra ou preenche; a área, as congregações dela; a Geral do departamento, as áreas; a Secretaria Geral escolhe
// primeiro qual dos 8. Rodar pelo PowerShell, depois do `npm run build` (veja o README).
"use strict";
const { ok, abrir, achar, clicar, texto, foto, limpa, fim, rodar, RAIZ_TELA } = require("./equipamento.js");
const M = require("./servidor-de-mentira.js");

const FEV = "2027-02", JAN = "2027-01";
const titulo = (s) => s.page.evaluate(() => (document.querySelector(innerWidth < 700 ? ".topo-titulo, #tituloMovel, .barra-topo" : ".sv.departamentos h1") || document.body).innerText.replace(/\s+/g, " ").trim());
const semFoto = (r, destino = "GERAL") => { r.comprovantes = r.comprovantes.filter((c) => c.destino !== destino); return r; };
const vilaNova = (e) => {
  M.por(e, 2, 12, JAN, { valores: { ...M.VILA_NOVA.valores, casasVisitadas: 11, contribuintes: 12 }, extras: { eventosLocal: 2, integracaoConversao: 1 } }, "ACEITO", { conferido: true, lider: "Lucas Moreira" });
  return semFoto(M.por(e, 2, 12, FEV, M.VILA_NOVA, "rascunho", { lider: "Lucas Moreira" }));
};
/** fevereiro a caminho em toda a igreja: 31 de 45 enviados em cada um, uns em rascunho e uns sem começar */
const aCaminho = (e) => M.encher(e, FEV, (d, c) => (c % 7 === 3 ? "rascunho" : "NA_AREA"), { so: (d, c) => !(d === 2 && c === 12) && (c + d) % 6 !== 0 });

async function local(largura) {
  const e = M.novoEstado({ perfil: "lucas" }), rot = `local ${largura}`;
  vilaNova(e);
  const s = await abrir(e, largura);
  let t = await texto(s);
  if (s.celular) ok(t.includes("O prazo é amanhã, quarta, 10/03. Falta a foto do comprovante da Geral."), `${rot}: o aviso do prazo no alto`, t.slice(0, 300));
  else {
    ok(await titulo(s) === "A UMADESPA de Vila Nova · fevereiro" && t.includes("o seu relatório do mês · hoje, terça, 09/03/2027"), `${rot}: o título`, t.slice(0, 200));
    ok(/O seu prazo Amanhã, 10\/03 depois, a área confere Jovens 40 .*\(do cadastro\)|O seu prazo Amanhã, 10\/03 depois, a área confere Jovens 40/.test(t) && t.includes("Entradas do mês R$ 200,00 janeiro: R$ 180,00") && t.includes("Integrações 3 janeiro: 1"), `${rot}: os 4 números`, t.slice(0, 500));
    ok(t.includes("Local até 10/03"), `${rot}: o caminho do mês`);
  }
  ok(t.includes("Fevereiro: falta só 1 coisa") && t.includes("40 jovens, do cadastro") && t.includes("12 casas visitadas · 9 jovens evangelizados") && t.includes("2 eventos · 3 integrações") && t.includes("falta a foto do Pix da Geral"), `${rot}: o que já está e o que falta`, t.slice(0, 900));
  ok(t.includes("R$ 200,00 (mensalidades R$ 140,00 · ofertas de culto R$ 60,00)") && t.includes("R$ 50,00 (25% do total)") && t.includes("R$ 150,00, na conta da igreja"), `${rot}: o dinheiro pela regra`, t.slice(400, 1400));
  ok(t.includes("Os seus jovens") && t.includes("Mudou alguém? A secretaria acerta no cadastro de Membros."), `${rot}: os jovens do cadastro`);
  ok(t.includes("Janeiro de 2027 aceito pela Secretaria Geral em 22/02 · o primeiro no sistema"), `${rot}: o mês de antes`, t.slice(-500));
  await limpa(s, rot); await foto(s, "painel-lucas", s.celular);
  ok(await clicar(s, "Ver janeiro"), `${rot}: vê janeiro`);
  t = await texto(s); ok(e.pedidos.some((p) => p.caminho === "departamentos/relatorio" && p.q.mes === JAN) && /aceito/i.test(t), `${rot}: abre o de janeiro`, t.slice(0, 200));
  await fim(s, rot);
  const s2 = await abrir(e, largura);
  ok(await clicar(s2, "Pôr a foto do Pix e enviar"), `${rot}: o botão dourado leva ao relatório`);
  ok(!!(await achar(s2, "input", "~")) || (await texto(s2)).includes("Vai para a Geral"), `${rot}: abre o relatório`, (await texto(s2)).slice(0, 200));
  await fim(s2, `${rot} no relatório`);
}

/** quem ainda não começou, e quem já enviou */
async function localSemNada(largura) {
  for (const [passo, frase, botao] of [[null, "Fevereiro: ainda não começou", "Começar o relatório"], ["NA_AREA", "Fevereiro: enviado", "Ver o relatório"]]) {
    const e = M.novoEstado({ perfil: "davi" }), rot = `local ${passo || "vazio"} ${largura}`;
    if (passo) M.por(e, 2, 16, FEV, M.VILA_NOVA, passo);
    const s = await abrir(e, largura), t = await texto(s);
    ok(t.includes(frase) && !!(await achar(s, `${RAIZ_TELA} button`, botao)), `${rot}: "${frase}" e "${botao}"`, t.slice(0, 700));
    ok(t.includes("Mudou alguém?"), `${rot}: mostra as pessoas`);
    await fim(s, rot);
  }
}

async function oito(largura) {
  const e = M.novoEstado({ perfil: "abel" }), rot = `dirigente ${largura}`;
  vilaNova(e);
  for (const d of [1, 3, 5, 6]) M.por(e, d, 12, FEV, { valores: { casasVisitadas: 4, ofertas: 3000, contribuintes: 2 } }, "NA_AREA", { dia: 2 + d });
  const ebd = M.por(e, 7, 12, FEV, { domingos: {} }); for (const i of [1, 2, 3]) ebd.domingos[i] = { alunosMatriculados: 42, alunosPresentes: 35, ebdsRealizadas: 1 };
  const s = await abrir(e, largura);
  let t = await texto(s);
  if (!s.celular) {
    ok(await titulo(s) === "Os relatórios de fevereiro · Vila Nova" && t.includes("os 4 departamentos e as 4 secretarias · o prazo é amanhã · hoje, terça, 09/03/2027"), `${rot}: o título e o prazo`, t.slice(0, 250));
    ok(t.includes("O prazo do local Quarta, 10/03 falta 1 dia") && t.includes("Em rascunho 2 UMADESPA e EBD") && t.includes("Não começaram 2 UHADESPA e Família"), `${rot}: os números e os nomes`, t.slice(150, 600));
  }
  ok(t.includes("Enviados 4 de 8") && t.includes("falta o comprovante") && t.includes("3 de 4 domingos") && t.includes("enviado em 03/03"), `${rot}: a situação de cada um`, t.slice(0, 1200));
  await limpa(s, rot); await foto(s, "painel-abel", s.celular);
  ok(await clicar(s, "Lembrar Lucas Moreira"), `${rot}: lembra o Lucas`);
  ok(e.pedidos.some((p) => p.caminho === "departamentos/lembrar" && p.corpo.departamento === 2 && p.corpo.mes === FEV), `${rot}: o lembrete vai`);
  ok(s.celular ? await clicar(s, "Família") : await clicar(s, "Preencher · Família"), `${rot}: preenche o da Família, sem líder`);
  ok(e.pedidos.at(-1).q.departamento === "8", `${rot}: abre o relatório da Família`, e.pedidos.at(-1));
  await fim(s, rot);
}

async function area(largura) {
  const e = M.novoEstado({ perfil: "tiago" }), rot = `área ${largura}`;
  vilaNova(e); aCaminho(e);
  const s = await abrir(e, largura);
  const t = await texto(s);
  if (!s.celular) ok(await titulo(s) === "A UMADESPA da Área 2 · fevereiro" && t.includes("as 12 · confira assim que cada uma envia, até 15/03 · quem não mandar até 10/03, a área preenche"), `${rot}: o título e a regra`, t.slice(0, 300));
  else ok(t.includes("Confira até 15/03, sem esperar"), `${rot}: a regra no pé`, t.slice(-250));
  ok(M.CONGS.filter((c) => c.areaId === 2).every((c) => t.includes(c.nome)) && t.includes("sem líder local"), `${rot}: as 12 congregações, e quem não tem líder`, t.slice(0, 900));
  await limpa(s, rot); await foto(s, "painel-tiago", s.celular);
  ok(await clicar(s, "Vila Nova") && e.pedidos.at(-1).q.congregacao === "12", `${rot}: abre a congregação`, e.pedidos.at(-1));
  await fim(s, rot);
}

async function geral(largura) {
  const e = M.novoEstado({ perfil: "daniel" }), rot = `Geral do departamento ${largura}`;
  vilaNova(e); aCaminho(e);
  const s = await abrir(e, largura);
  let t = await texto(s);
  if (!s.celular) {
    ok(await titulo(s) === "A UMADESPA na Igreja toda · fevereiro" && t.includes("as 45 congregações, por área"), `${rot}: o título`, t.slice(0, 200));
    ok(t.includes("Quem mais falta: Área") && t.includes("O dinheiro de cada relatório só entra na UMADESPA (Geral) depois que a Tesouraria Geral confere o comprovante."), `${rot}: os dois avisos`, t.slice(-600));
    ok(/Área 1 11 \d+ \d+ \d+ R\$/.test(t) && /Total 45 \d+/.test(t), `${rot}: a tabela por área`, t.slice(300, 900));
  }
  ok(t.includes("O seu limite") && t.includes("até 20/03"), `${rot}: o limite dele`);
  await limpa(s, rot); await foto(s, "painel-daniel", s.celular);
  ok(await clicar(s, "Área 2"), `${rot}: abre a Área 2`);
  t = await texto(s); ok(t.includes("Vila Nova") && t.includes("Vitória") === false, `${rot}: só as da Área 2`, t.slice(0, 300));
  await fim(s, rot);
}

async function secretaria(largura) {
  const e = M.novoEstado({ perfil: "miriam" }), rot = `Secretaria Geral ${largura}`;
  vilaNova(e); aCaminho(e);
  const s = await abrir(e, largura);
  let t = await texto(s);
  if (!s.celular) ok(await titulo(s) === "Os relatórios de fevereiro · escolha qual ver" && t.includes("quantos são, quem entrou, quem saiu") && t.includes("o que fizeram no mês") && t.includes("os 8 nas 45 congregações"), `${rot}: escolhe primeiro`, t.slice(0, 500));
  ok(/\d+ de 360/.test(t) && !e.pedidos.some((p) => p.q.itens), `${rot}: sem baixar os 360 um a um`, t.slice(0, 200));
  await limpa(s, rot); await foto(s, "painel-miriam", s.celular);
  ok(await clicar(s, s.celular ? "UMADESPA" : "UMA"), `${rot}: escolhe a UMADESPA`);
  t = await texto(s);
  if (!s.celular) ok(await titulo(s) === "UMADESPA · a Igreja toda · fevereiro" && t.includes("um dos 4 departamentos") && t.includes("do cadastro, nas 45"), `${rot}: a UMADESPA por área`, t.slice(0, 500));
  await limpa(s, `${rot} UMADESPA`); await foto(s, "painel-sguma", s.celular);
  if (s.celular) {
    // r39-painel, "sguma": quatro siglas e o "mais", numa fileira, nenhuma cortada
    const abas = () => s.page.evaluate(() => { const f = document.querySelector(".abas"), r = f.getBoundingClientRect(), b = [...f.querySelectorAll("button")];
      return { t: b.map((x) => x.firstChild.textContent.trim()), cabe: b.every((x) => { const y = x.getBoundingClientRect(); return y.left >= r.left - 1 && y.right <= r.right + 1; }) && f.scrollWidth <= f.clientWidth }; });
    let a = await abas();
    ok(a.t.join() === "UCA,UMA,USA,UHA,mais" && a.cabe, `${rot}: as quatro siglas e o "mais", sem cortar`, a);
    ok(await clicar(s, "mais", ".abas button"), `${rot}: abre o "mais"`);
    a = await abas();
    ok(a.t.join() === "UCA,UMA,USA,UHA,SEMI,AF,EBD,FAM" && a.cabe, `${rot}: os 8 à vista, sem cortar`, a);
    await limpa(s, `${rot} mais`); await foto(s, "painel-sguma-mais", true);
  }
  ok(await clicar(s, "EBD", ".abas button"), `${rot}: troca para a EBD na pílula`);
  if (s.celular) { const t2 = await s.page.evaluate(() => [...document.querySelectorAll(".abas button")].map((x) => x.firstChild.textContent.trim()).join()); ok(t2 === "UCA,UMA,USA,EBD,mais", `${rot}: a escolhida fica à vista`, t2); }
  t = await texto(s); ok(s.celular || await titulo(s) === "EBD · a Igreja toda · fevereiro" && t.includes("uma das 4 secretarias") && t.includes("Para a Geral"), `${rot}: a secretaria não reúne pessoas`, t.slice(0, 400));
  ok(await clicar(s, s.celular ? "Área 3" : "Ver as congregações da Área 3"), `${rot}: abre a Área 3`);
  t = await texto(s); ok(t.includes("Peniel"), `${rot}: as congregações da Área 3`, t.slice(0, 300));
  await limpa(s, `${rot} área`);
  if (!s.celular) { await clicar(s, "As áreas"); ok(await titulo(s) === "EBD · a Igreja toda · fevereiro", `${rot}: volta às áreas`, await titulo(s)); await clicar(s, "Os 8"); ok((await titulo(s)).includes("escolha qual ver"), `${rot}: volta aos 8`); }
  await fim(s, rot);
}

/** o pastor de área vê os 8 da área dele; e o erro do servidor tem o "tentar de novo" */
async function pastorDeArea(largura) {
  const e = M.novoEstado({ perfil: "jonas", hoje: "2027-04-02" }), rot = `pastor de área ${largura}`;
  aCaminho(e);
  const s = await abrir(e, largura);
  let t = await texto(s);
  ok(/\d+ de 96/.test(t) && !t.includes("falta 1 dia"), `${rot}: os 8 nas 12`, t.slice(0, 400));
  await limpa(s, rot); await foto(s, "painel-jonas", s.celular);
  await clicar(s, s.celular ? "USADESPA" : "USA");
  t = await texto(s); ok(t.includes("Shalom") && !t.includes("Lembrar"), `${rot}: as congregações da área, só para ver`, t.slice(0, 300));
  await fim(s, rot);
}

rodar("prova-painel", { local, localSemNada, oito, area, geral, secretaria, pastorDeArea });
