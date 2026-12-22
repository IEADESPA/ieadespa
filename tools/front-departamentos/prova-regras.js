// prova-regras.js — a 4ª fatia (#194; r39-campos): a Secretaria Geral muda pela tela os campos de cada um dos 8, a mensalidade e o rateio e os quatro prazos; e lê
// quem faz cada passo. O que já começou não muda: a tela diz de que mês vale. Quem não é da Secretaria Geral não vê as Regras. Rodar pelo PowerShell (README).
"use strict";
const { ok, abrir, achar, clicar, escrever, menu, texto, foto, limpa, fim, rodar } = require("./equipamento.js");
const M = require("./servidor-de-mentira.js");

const ultimo = (e, acao) => e.pedidos.filter((p) => p.metodo === "POST" && p.caminho === `departamentos/${acao}`).at(-1);
const pilulas = (s) => s.page.evaluate(() => { const n = document.getElementById("pilulasCelular"); return !!n && n.offsetParent !== null; });
const marcar = (s, rotulo) => clicar(s, rotulo, `${s.raiz} fieldset label`);

async function campos(largura) {
  const e = M.novoEstado({ perfil: "miriam", hoje: "2027-03-09" }), rot = `campos ${largura}`;
  M.por(e, 2, 12, "2027-02", M.VILA_NOVA, "NA_AREA");
  const s = await abrir(e, largura);
  ok(await menu(s, "Campos dos departamentos"), `${rot}: abre`);
  ok(await clicar(s, s.celular ? "UMA" : "~UMADESPA", s.celular ? ".abas button" : ".oito button"), `${rot}: escolhe a UMADESPA`);
  let t = await texto(s);
  ok(t.includes("Os campos da UMADESPA 12") && t.includes("do cadastro") && t.includes("do mês anterior") && t.includes("anota todo mês") && t.includes("Iguais nos 8, não se mudam aqui:"), `${rot}: a lista`, t.slice(0, 900));
  ok(s.celular || t.includes("o que cada relatório pede; a Secretaria Geral muda pela tela, sem programador") && t.includes("12 campos · desde jan/2027"), `${rot}: o título e os 8`, t.slice(0, 500));
  ok(!(await achar(s, `${s.raiz} button`, "Mudar o campo: Mensalidades")) && !(await achar(s, `${s.raiz} button`, "Mudar o campo: Em comunhão")), `${rot}: o do cadastro e o da conta não se mudam`);
  await limpa(s, rot); await foto(s, "regras-campos", s.celular);
  // um campo novo
  ok(await clicar(s, "Campo novo"), `${rot}: campo novo`);
  ok(await clicar(s, "Guardar o campo") && !ultimo(e, "campo") && (await texto(s)).includes("Escreva o nome do campo."), `${rot}: sem o nome não guarda`);
  ok(await escrever(s, "Nome do campo", "Cultos de jovens") && await marcar(s, "Do mês anterior"), `${rot}: preenche`);
  t = await texto(s);
  ok(t.includes("Vale a partir do relatório de março de 2027. O de fevereiro fica como está; os meses antigos não mudam."), `${rot}: diz de que mês vale`, t.slice(-600));
  if (s.celular) ok(!(await pilulas(s)) && (await s.page.evaluate(() => document.querySelector("#tituloModulo")?.innerText || "")).includes("Campo novo · UMADESPA"), `${rot}: o formulário toma a tela, com o título no alto`, await s.page.evaluate(() => document.querySelector("#tituloModulo")?.innerText));
  await limpa(s, `${rot} novo`); await foto(s, "regras-campo-novo", s.celular);
  ok(await clicar(s, "Guardar o campo"), `${rot}: guarda`);
  ok(JSON.stringify(ultimo(e, "campo")?.corpo) === JSON.stringify({ departamento: 2, rotulo: "Cultos de jovens", grupo: "ACOES", vem: "MES_ANTERIOR", tipo: "NUMERO" }), `${rot}: vai com as escolhas`, ultimo(e, "campo")?.corpo);
  t = await texto(s);
  ok(t.includes("Os campos da UMADESPA 13") && t.includes("Cultos de jovens") && t.includes("Esta é a lista que vale a partir de março de 2027."), `${rot}: entra na lista, a partir de março`, t.slice(0, 900));
  // mudar e tirar
  ok(await clicar(s, "Mudar o campo: Casas visitadas") && await escrever(s, "Nome do campo", "Casas e hospitais visitados") && await clicar(s, "Guardar"), `${rot}: muda um nome`);
  ok(ultimo(e, "campo").corpo.campo === "casasVisitadas" && ultimo(e, "campo").corpo.vem === "ANOTA" && (await texto(s)).includes("Casas e hospitais visitados"), `${rot}: o nome novo`, ultimo(e, "campo").corpo);
  ok(await clicar(s, "Mudar o campo: Extras"), `${rot}: abre um campo`);
  await limpa(s, `${rot} mudar`); await foto(s, "regras-campo-mudar", s.celular);
  ok(await clicar(s, "Tirar do relatório") && (await texto(s)).includes("deixa de pedir “Extras” de março de 2027 em diante") && !ultimo(e, "campo").corpo.retirar, `${rot}: tirar pede a confirmação`);
  await limpa(s, `${rot} tirar`);
  ok(await clicar(s, "Tirar do relatório") && ultimo(e, "campo").corpo.retirar === true && (await texto(s)).includes("Os campos da UMADESPA 12"), `${rot}: tira`, ultimo(e, "campo").corpo);
  await fim(s, rot);
}

async function rateio(largura) {
  const e = M.novoEstado({ perfil: "miriam", hoje: "2027-03-09" }), rot = `rateio ${largura}`;
  e.rateios[8] = [];
  const s = await abrir(e, largura);
  await menu(s, "Campos dos departamentos");
  ok(await clicar(s, "O rateio de cada um"), `${rot}: abre`);
  let t = await texto(s);
  ok(s.celular ? t.includes("mensalidade R$ 10,00 · 25% do total") && !(await pilulas(s)) : t.includes("Mensalidade Vai para a Geral Exemplo: R$ 200,00") && t.includes("R$ 50,00 · R$ 150,00") && t.includes("O exemplo da USADESPA é com 12 contribuintes."), `${rot}: a tabela`, t.slice(0, 900));
  ok(t.includes("falta cadastrar") && t.includes("tudo fica no local") && t.includes("R$ 5,00 por contribuinte"), `${rot}: os três jeitos e o que falta`);
  await limpa(s, rot); await foto(s, "regras-rateio", s.celular);
  ok(await clicar(s, "Mudar o rateio: Família"), `${rot}: cadastra o da Família`);
  ok(await clicar(s, "Guardar") && !ultimo(e, "rateio") && (await texto(s)).includes("A porcentagem da Geral vai de 0,01% a 100%."), `${rot}: sem a porcentagem não guarda`);
  ok(await escrever(s, "A mensalidade de cada contribuinte", "5,00") && await escrever(s, "A porcentagem do total do mês", "25"), `${rot}: digita`);
  t = await texto(s);
  ok(t.includes("De R$ 200,00: R$ 50,00 para a Geral e R$ 150,00 no local.") && t.includes("Vale a partir do relatório de janeiro de 2027."), `${rot}: mostra a conta e desde quando`, t.slice(-500));
  await limpa(s, `${rot} mudar`); await foto(s, "regras-rateio-mudar", s.celular);
  ok(await marcar(s, "Um valor") && await escrever(s, "O valor de cada contribuinte", "2,00") && (await texto(s)).includes("com 12 contribuintes: R$ 24,00 para a Geral"), `${rot}: por contribuinte`, (await texto(s)).slice(-400));
  ok(await clicar(s, "Guardar") && JSON.stringify(ultimo(e, "rateio")?.corpo) === JSON.stringify({ departamento: 8, mensalidade: "5,00", tipo: "POR_CONTRIBUINTE", valorPorContribuinte: "2,00" }), `${rot}: guarda`, ultimo(e, "rateio")?.corpo);
  ok((await texto(s)).includes("R$ 2,00 por contribuinte"), `${rot}: aparece na lista`);
  await fim(s, rot);
}

async function prazos(largura) {
  const e = M.novoEstado({ perfil: "miriam", hoje: "2027-03-09" }), rot = `prazos ${largura}`, s = await abrir(e, largura);
  ok(await menu(s, "Prazos"), `${rot}: abre`);
  let t = await texto(s);
  ok(t.includes("Os limites do mês") && t.includes("Como fica o relatório de março") && t.includes("até 10/04") && t.includes("assim que chega") && t.includes("Quem não mandou até o dia 10: a área preenche, até o 15."), `${rot}: os limites e como fica`, t);
  if (s.celular) ok(!(await pilulas(s)), `${rot}: sem as pílulas da casca`);
  ok((await achar(s, `${s.raiz} button`, "Guardar"))?.desligado, `${rot}: sem mudar não se guarda`);
  await limpa(s, rot); await foto(s, "regras-prazos", s.celular);
  ok(await escrever(s, "O local preenche e envia até", "16") && await clicar(s, "Guardar") && !ultimo(e, "prazos") && (await texto(s)).includes("Os quatro dias vão de 1 a 28, um depois do outro."), `${rot}: fora da ordem não vai`);
  await escrever(s, "O local preenche e envia até", "8");
  t = await texto(s);
  ok(t.includes("até 08/04") && t.includes("Quem não mandou até o dia 8"), `${rot}: o exemplo acompanha`, t.slice(-700));
  ok(await clicar(s, "Guardar") && ultimo(e, "prazos")?.corpo.local === 8 && ultimo(e, "prazos").corpo.secretaria === 25, `${rot}: guarda`, ultimo(e, "prazos")?.corpo);
  await fim(s, rot);
}

async function passos(largura) {
  const e = M.novoEstado({ perfil: "miriam", hoje: "2027-03-09" }), rot = `passos ${largura}`, s = await abrir(e, largura);
  ok(await menu(s, "Quem faz cada passo"), `${rot}: abre`);
  const t = await texto(s);
  ok(t.includes("Conferência simples e trava") && t.includes("Cargo vago:") && t.includes("até o dia 15") && !/rodada/i.test(t) && (s.celular || t.includes("Superintendente local") && t.includes("Os cargos novos na Estrutura 24")), `${rot}: os cinco passos`, t);
  await limpa(s, rot); await foto(s, "regras-passos", s.celular);
  await clicar(s, "Abrir os perfis de acesso");
  await s.page.waitForSelector("#estruturaRaiz .sv", { timeout: 8000 }).catch(() => null);
  ok(await s.page.evaluate(() => !!document.querySelector("#estruturaRaiz .sv") && /erfis|perfil/.test(document.querySelector("#estruturaRaiz").innerText + document.querySelector("#tituloModulo").innerText)), `${rot}: leva aos perfis, na Estrutura`, await s.page.evaluate(() => document.querySelector("#estruturaRaiz")?.innerText.slice(0, 200)));
  await s.ctx.close();
}

async function semRegras(largura) {
  for (const perfil of ["lucas", "tiago", "daniel"]) {
    const s = await abrir(M.novoEstado({ perfil, hoje: "2027-03-09" }), largura);
    ok(!(await menu(s, "Prazos")), `${perfil} ${largura}: não vê as Regras`);
    await fim(s, `${perfil} ${largura}`);
  }
}

void rodar("prova-regras", { campos, rateio, prazos, passos, semRegras });
