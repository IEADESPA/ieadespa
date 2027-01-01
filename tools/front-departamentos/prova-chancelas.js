// prova-chancelas.js — a 2ª fatia das telas dos Departamentos (#194; r39-chancelas): a área confere ou corrige com o motivo e troca de congregação; a Geral do
// departamento confirma por área; a Secretaria Geral faz a conferência simples, aceita e trava, corrige, devolve e aceita de uma vez os que não têm nada
// para olhar; o relatório aceito só se lê e se imprime. Rodar pelo PowerShell, depois do `npm run build` (veja o README).
"use strict";
const { ok, abrir, achar, clicar, escrever, menu, texto, foto, limpa, fim, rodar, RAIZ_TELA } = require("./equipamento.js");
const M = require("./servidor-de-mentira.js");

const FEV = "2027-02", JAN = "2027-01";
const pedido = (e, acao) => e.pedidos.filter((p) => p.metodo === "POST" && p.caminho === `departamentos/${acao}`).at(-1);
const rel = (e, dep, cong) => e.relatorios.get(M.chaveDe(dep, cong, FEV));
const janeiro = (e, cong = 12, mais = {}) => M.por(e, 2, cong, JAN, { ...M.VILA_NOVA, valores: { ...M.VILA_NOVA.valores, casasVisitadas: 11, ...mais } }, "ACEITO", { conferido: true });
const corrigiu = { campo: "casasVisitadas", para: 10, motivo: "2 eram da Cidade Jardim, contadas em dobro" };

async function area(largura) {
  const e = M.novoEstado({ perfil: "tiago", hoje: "2027-03-12" }), rot = `área ${largura}`;
  janeiro(e);
  M.por(e, 2, 12, FEV, M.VILA_NOVA, "NA_AREA", { lider: "Lucas Moreira" });
  M.por(e, 2, 13, FEV, M.VILA_NOVA, "NA_AREA"); M.por(e, 2, 15, FEV, M.VILA_NOVA, "NA_AREA");
  const s = await abrir(e, largura);
  ok(await menu(s, "Para conferir"), `${rot}: abre`);
  if (!(await texto(s)).includes("40")) ok(false, `${rot}: abre o primeiro da fila direto`, (await texto(s)).slice(0, 300));
  // Vila Nova pela troca no alto
  ok(await clicar(s, "Congregação da Área 2"), `${rot}: abre a troca de congregação`);
  await foto(s, "chancelas-area-troca");
  ok(await clicar(s, "Vila Nova", `${RAIZ_TELA} button.cong`), `${rot}: escolhe Vila Nova`);
  let t = await texto(s);
  ok(s.celular || t.includes("Conferir · UMADESPA de Vila Nova") && t.includes("a área confere e pode corrigir até segunda, 15/03 · hoje, sexta, 12/03/2027"), `${rot}: o título e o prazo`, t.slice(0, 250));
  ok(await clicar(s, "Corrigir: Casas visitadas"), `${rot}: toca no número errado`);
  ok((await achar(s, `${RAIZ_TELA} button`, "Guardar a correção"))?.desligado, `${rot}: sem mudar nem dizer o motivo não guarda`);
  ok(await escrever(s, "Casas visitadas (era 12)", "10") && await escrever(s, "O motivo", corrigiu.motivo), `${rot}: o número novo e o motivo`);
  t = await texto(s);
  ok(t.includes("12 10") && t.includes("A sua correção") && t.includes("até 15/03"), `${rot}: o antigo riscado e o novo ao lado`, t.slice(0, 900));
  await limpa(s, `${rot} corrigindo`);
  await foto(s, "chancelas-area", s.celular);
  ok(await clicar(s, "Guardar a correção"), `${rot}: guarda a correção`);
  ok(pedido(e, "corrigir")?.corpo.motivo === corrigiu.motivo && pedido(e, "corrigir").corpo.valores.casasVisitadas === "10" && rel(e, 2, 12).valores.casasVisitadas === 10, `${rot}: vai com o motivo`, pedido(e, "corrigir")?.corpo);
  // o que não mudou nada: conferido
  const antes = rel(e, 2, 13).status === "NA_AREA" ? 13 : 15;
  if (rel(e, 2, 12).status === "NA_GERAL") ok(!(await texto(s)).includes("de Vila Nova"), `${rot}: passa ao seguinte`, (await texto(s)).slice(0, 200));
  await foto(s, "chancelas-area-seguinte", s.celular);
  ok(await clicar(s, "Conferido, está certo"), `${rot}: confere o seguinte sem mudança`);
  ok([13, 15].filter((c) => rel(e, 2, c).status === "NA_GERAL").length === 1 && antes, `${rot}: um a um vão à Geral`, [12, 13, 15].map((c) => rel(e, 2, c).status));
  await fim(s, rot);
}

async function semNada(largura) {
  const e = M.novoEstado({ perfil: "tiago", hoje: "2027-03-12" }), rot = `área sem fila ${largura}`;
  const s = await abrir(e, largura);
  await menu(s, "Para conferir");
  ok((await texto(s)).includes("Nada espera a sua conferência agora."), `${rot}: diz que nada espera`, (await texto(s)).slice(0, 300));
  await fim(s, rot);
}

async function geral(largura) {
  const e = M.novoEstado({ perfil: "daniel", hoje: "2027-03-17" }), rot = `Geral ${largura}`;
  janeiro(e);
  M.por(e, 2, 12, FEV, M.VILA_NOVA, "NA_GERAL", { conferido: true, corrigiu, lider: "Lucas Moreira" });
  M.por(e, 2, 14, FEV, M.VILA_NOVA, "NA_GERAL", { conferido: true, nivel: "AREA" });
  M.encher(e, FEV, "NA_GERAL", { so: (d, c) => d === 2 && c <= 30 });
  const s = await abrir(e, largura);
  ok(await menu(s, "Para conferir"), `${rot}: abre`);
  if (s.celular) ok(await clicar(s, "Área 2", ".abas button"), `${rot}: escolhe a Área 2`);
  else { ok(await clicar(s, "Área 1 · ", `${RAIZ_TELA} button[aria-haspopup=listbox]`), `${rot}: abre a escolha da área`); ok(await clicar(s, "Área 2", "[role=option]"), `${rot}: escolhe a Área 2`); }
  // no celular, a primeira da área já vem aberta, fora da lista dos outros
  let t = await texto(s);
  if (!t.includes("Vila Nova · o que aconteceu")) { ok(await clicar(s, "Vila Nova"), `${rot}: abre Vila Nova na lista`); t = await texto(s); }
  ok(t.includes("Vila Nova · o que aconteceu") && t.includes("Corrigiu: Casas visitadas 12 → 10 (“2 eram da Cidade Jardim, contadas em dobro”)"), `${rot}: lê o que a área mudou, com o motivo`, t.slice(0, 900));
  ok(t.includes("corrigido pela área · 1 mudança") || s.celular, `${rot}: a lista mostra quem foi corrigido`);
  ok(t.includes("O que o senhor não confirmar segue assim mesmo à Secretaria Geral."), `${rot}: diz o que acontece sem a confirmação`);
  await limpa(s, rot);
  await foto(s, "chancelas-geral", s.celular);
  ok(await clicar(s, "Confirmar"), `${rot}: confirma`);
  ok(rel(e, 2, 12).status === "NA_SECRETARIA", `${rot}: vai à Secretaria Geral`, rel(e, 2, 12).status);
  t = await texto(s);
  ok(!t.includes("Vila Nova · o que aconteceu"), `${rot}: passa ao seguinte`, t.slice(0, 300));
  await fim(s, rot);
}

async function secretaria(largura) {
  const e = M.novoEstado({ perfil: "miriam", hoje: "2027-03-22" }), rot = `Secretaria Geral ${largura}`;
  janeiro(e); janeiro(e, 16); M.por(e, 3, 15, JAN, { ...M.VILA_NOVA, valores: { ...M.VILA_NOVA.valores, casasVisitadas: 14 } }, "ACEITO", { conferido: true });
  M.por(e, 2, 12, FEV, M.VILA_NOVA, "NA_SECRETARIA", { conferido: true, corrigiu, lider: "Lucas Moreira" });
  M.por(e, 2, 16, FEV, M.VILA_NOVA, "NA_SECRETARIA", { conferido: true });
  M.por(e, 3, 15, FEV, { ...M.VILA_NOVA, valores: { ...M.VILA_NOVA.valores, casasVisitadas: 140 } }, "NA_SECRETARIA", { conferido: true });
  M.por(e, 2, 14, FEV, M.VILA_NOVA, "NA_SECRETARIA", { conferido: true, nivel: "AREA" });
  M.encher(e, FEV, "NA_SECRETARIA", { so: (d, c) => c <= 12 && d !== 2 });
  const s = await abrir(e, largura);
  ok(await menu(s, "Para conferir"), `${rot}: abre`);
  let t = await texto(s);
  ok(s.celular || t.includes("A conferência simples · fevereiro") && t.includes("Os 8 · a Igreja toda"), `${rot}: o título e o alcance`, t.slice(0, 300));
  ok(await clicar(s, "UMADESPA · Vila Nova"), `${rot}: abre UMADESPA de Vila Nova`);
  t = await texto(s);
  ok(t.includes("A conferência simples · Vila Nova") && t.includes("R$ 200,00 no mês; 25% (R$ 50,00) para a Geral") && t.includes("conferidos pela Tesouraria Geral em 11/03 e lançados") && t.includes("Nenhum número fora do comum perto de janeiro") && t.includes("1 correção da área, com o motivo; a Geral do departamento confirmou"), `${rot}: os 4 pontos da conferência`, t.slice(0, 1500));
  await limpa(s, rot);
  await foto(s, "chancelas-sg", s.celular);
  ok(await clicar(s, "Aceitar e travar"), `${rot}: aceita`);
  ok(rel(e, 2, 12).status === "ACEITO", `${rot}: travado`);
  // o que saiu do comum: 140 casas
  ok(await clicar(s, "USADESPA · Jardim Ipê"), `${rot}: abre o que tem um ponto`);
  t = await texto(s);
  ok(t.includes("Casas visitadas 140: em janeiro foram 14"), `${rot}: diz o que saiu do comum`, t.slice(0, 1200));
  ok(await clicar(s, "Corrigir: Casas visitadas") || (await clicar(s, "Corrigir")), `${rot}: vai corrigir`);
  ok(await escrever(s, "Casas visitadas (era 140)", "14") && await escrever(s, "O motivo (fica na trilha)", "Digitaram 140 no lugar de 14"), `${rot}: o número e o motivo`);
  t = await texto(s);
  ok(t.includes("Corrigir e travar · USADESPA · Jardim Ipê") && t.includes("Em janeiro") && t.includes("14 casas visitadas"), `${rot}: mostra o mês de antes`, t.slice(0, 1200));
  await limpa(s, `${rot} corrigindo`);
  await foto(s, "chancelas-sgcorr", s.celular);
  ok(await clicar(s, "Corrigir e travar"), `${rot}: corrige e trava`);
  ok(rel(e, 3, 15).status === "ACEITO" && rel(e, 3, 15).valores.casasVisitadas === 14, `${rot}: ficou 14 e travou`, rel(e, 3, 15).status);
  // devolver
  ok(await clicar(s, "UMADESPA · Monte Sião"), `${rot}: abre Monte Sião`);
  ok(await clicar(s, "Devolver à Geral"), `${rot}: devolver abre a janela`);
  ok((await achar(s, "dialog[open] button", "Devolver"))?.desligado, `${rot}: sem o motivo não devolve`);
  ok(await escrever(s, "O motivo", "Faltou o nome de quem se reconciliou", "dialog[open]"), `${rot}: escreve o motivo`);
  await foto(s, "chancelas-devolver");
  ok(await clicar(s, "Devolver", "dialog[open] .botoes button.perigo, dialog[open] button.perigo"), `${rot}: devolve`);
  ok(rel(e, 2, 16).status === "DEVOLVIDO" && rel(e, 2, 16).devolvidoAte === "2027-03-25", `${rot}: 3 dias à Geral`, [rel(e, 2, 16).status, rel(e, 2, 16).devolvidoAte]);
  // o resto de uma vez
  const lote = await achar(s, `${RAIZ_TELA} button`, "Aceitar os ");
  ok(!!lote && /^Aceitar os \d+ sem nada para olhar$/.test(lote.texto), `${rot}: o botão do lote diz quantos`, lote);
  ok(await clicar(s, "Aceitar os "), `${rot}: abre a janela do lote`);
  await foto(s, "chancelas-lote");
  ok(!pedido(e, "aceitar-lote"), `${rot}: nada antes do sim`);
  ok(await clicar(s, "Aceitar e travar", "dialog[open] button"), `${rot}: aceita todos`);
  const n = Number((lote?.texto || "").match(/\d+/)?.[0]);
  ok([...e.relatorios].filter(([k, r]) => k.endsWith(FEV) && r.status === "ACEITO").length === n + 2, `${rot}: os ${n} foram aceitos`);
  await fim(s, rot);
}

// depois de aceito: só leitura, com a trilha, e o papel para imprimir; e o devolvido à Geral
async function travado(largura) {
  const e = M.novoEstado({ perfil: "lucas", hoje: "2027-03-22" }), rot = `travado ${largura}`;
  janeiro(e); M.por(e, 2, 12, FEV, M.VILA_NOVA, "ACEITO", { conferido: true, corrigiu, lider: "Lucas Moreira" });
  const s = await abrir(e, largura);
  await menu(s, "Relatório do mês");
  const t = await texto(s);
  ok(t.includes("Aceito pela Secretaria Geral em 22/03, às 15h48. Ninguém muda mais.") && t.includes("12 10") && t.includes("Lucas Moreira"), `${rot}: aceito, com o antigo riscado e a trilha`, t.slice(0, 1400));
  ok(!(await s.page.$(`${RAIZ_TELA} input, ${RAIZ_TELA} textarea`)), `${rot}: nada para digitar`);
  await limpa(s, rot);
  await foto(s, "chancelas-travado", s.celular);
  if (!s.celular) {
    ok(await clicar(s, "Imprimir"), `${rot}: imprime`);
    const p = await s.page.evaluate(() => ({ n: window.__printou, t: window.__impresso || "", sobra: document.querySelectorAll("body > .sv-impressao").length }));
    ok(p.n === 1 && p.t.includes("UMADESPA") && p.t.includes("Casas visitadas"), `${rot}: o papel leva o relatório`, p);
  }
  await fim(s, rot);
  const g = M.novoEstado({ perfil: "daniel", hoje: "2027-03-23" }), r = M.por(g, 2, 12, FEV, M.VILA_NOVA, "NA_SECRETARIA", { conferido: true });
  Object.assign(r, { status: "DEVOLVIDO", devolvidoAte: "2027-03-25" }); r.trilha.push({ nivel: "SECRETARIA", acao: "DEVOLVEU", comentario: "Confira as ofertas", quando: M.utc("2027-03-22", "15:00"), quem: "Miriam Costa", correcoes: [] });
  const d = await abrir(g, largura);
  await menu(d, "Para conferir");
  const u = await texto(d);
  ok(u.includes("devolvido · até 25/03") && u.includes("Devolveu à Geral do departamento (“Confira as ofertas”)"), `devolvido ${largura}: a Geral vê o motivo e o prazo`, u.slice(0, 900));
  await foto(d, "chancelas-devolvido", d.celular);
  await fim(d, `devolvido ${largura}`);
}

rodar("prova-chancelas", { area, semNada, geral, secretaria, travado });
