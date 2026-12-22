// prova-relatorio.js — a 1ª fatia das telas dos Departamentos (#194; r39-relatorio): o líder local preenche o mês (guarda sozinho), vê a conta do dinheiro só
// para ler, manda a foto do comprovante e envia; a superintendente da EBD lança domingo a domingo, com "Não teve EBD"; o comprovante que não bate volta.
// Rodar pelo PowerShell, depois do `npm run build` (veja o README): node tools/front-departamentos/prova-relatorio.js
"use strict";
const fs = require("fs");
const path = require("path");
const os = require("os");
const { ok, abrir, achar, clicar, escrever, menu, texto, foto, limpa, fim, rodar, pausa, calmo, RAIZ_TELA } = require("./equipamento.js");
const M = require("./servidor-de-mentira.js");

const FOTO = path.join(os.tmpdir(), "deptos-comprovante.png");
fs.writeFileSync(FOTO, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
const FEV = "2027-02";
const vilaNova = (e) => { M.por(e, 2, 12, "2027-01", { valores: { ...M.VILA_NOVA.valores, casasVisitadas: 11 } }, "ACEITO", { conferido: true, lider: "Lucas Moreira" }); };
const pedido = (e, acao) => e.pedidos.filter((p) => p.metodo === "POST" && p.caminho === `departamentos/${acao}`).at(-1);
async function mandarFoto(s, indice) {
  const entradas = await s.page.$$(`${RAIZ_TELA} input[type=file][aria-label="Foto do comprovante"]`);
  await entradas[indice].uploadFile(FOTO);
  await pausa(400); await calmo(s.page); await pausa(150);
}
const aba = (s, nome) => (s.celular ? clicar(s, nome, ".abas button") : true);

async function local(largura) {
  const e = M.novoEstado({ perfil: "lucas", hoje: "2027-03-09" }); vilaNova(e);
  const s = await abrir(e, largura), rot = `local ${largura}`;
  if (s.celular) ok(await s.page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /menu/i.test(x.getAttribute("aria-label") || "") && x.offsetParent); if (b) b.click(); return true; }), `${rot}: a gaveta`);
  ok(await menu(s, "Relatório do mês"), `${rot}: o menu abre o relatório`);
  let t = await texto(s);
  ok(s.celular || t.includes("Relatório de fevereiro · UMADESPA") && t.includes("Congregação Vila Nova · o prazo: quarta, 10/03"), `${rot}: abre direto o de fevereiro, com o prazo`, t.slice(0, 200));
  ok(t.includes("Total do local") && t.includes("40"), `${rot}: o cadastro vem pronto e somado (31 + 2 + 7 = 40)`);
  ok(!(await s.page.$$eval(`${RAIZ_TELA} label`, (ls) => ls.filter((l) => /Em comunhão/.test(l.textContent)).some((l) => document.getElementById(l.htmlFor)?.tagName === "INPUT"))), `${rot}: o número do cadastro não se digita`);
  await foto(s, "relatorio-pessoas");
  ok(await escrever(s, "Casas visitadas", "12") && await escrever(s, "Jovens evangelizados", "9") && await escrever(s, "Extras", "1"), `${rot}: digita as ações`);
  await aba(s, "Eventos");
  if (s.celular) { t = await texto(s); ok(t.includes("Reconciliação"), `${rot}: os eventos e a integração`); await limpa(s, `${rot} eventos`); await foto(s, "relatorio-eventos"); }
  ok(await escrever(s, "Local", "1") && await escrever(s, "Conversão", "2"), `${rot}: digita os eventos`);
  await aba(s, "Dinheiro");
  ok(await escrever(s, "Contribuintes", "14") && await escrever(s, "Ofertas de culto", "60"), `${rot}: digita o dinheiro`);
  t = await texto(s);
  ok(t.includes("R$ 140,00") && t.includes("R$ 200,00") && t.includes("R$ 50,00") && t.includes("R$ 150,00"), `${rot}: a conta sai sozinha: 140 + 60 = 200; 50 para a Geral; 150 no local`, t.slice(-900));
  ok(t.includes("14 contribuintes × R$ 10,00 = R$ 140,00") && t.includes("25% de R$ 200,00 = R$ 50,00"), `${rot}: "A conta do dinheiro", passo a passo`);
  await pausa(1700); await calmo(s.page);
  ok(pedido(e, "guardar")?.corpo.valores && e.relatorios.get("2/12/2027-02").valores.ofertas === 6000, `${rot}: guardou sozinho, sem botão`, pedido(e, "guardar")?.corpo);
  ok(await clicar(s, "na conta da igreja"), `${rot}: marca que o local está na conta da igreja`);
  ok(e.relatorios.get("2/12/2027-02").naConta === true, `${rot}: a chave ficou guardada`);
  await foto(s, "relatorio-dinheiro", true);
  await limpa(s, `${rot} dinheiro`);
  await aba(s, "Enviar");
  t = await texto(s);
  ok(t.includes("Falta a foto do comprovante da Geral e do que ficou no local.") && (await achar(s, `${RAIZ_TELA} button`, "Enviar o relatório"))?.desligado, `${rot}: sem as fotos não envia, e diz o que falta`, t.slice(-400));
  await aba(s, "Dinheiro");
  await mandarFoto(s, 0); await mandarFoto(s, 1);
  ok(pedido(e, "comprovante")?.corpo.destino === "LOCAL" && e.relatorios.get("2/12/2027-02").comprovantes.length === 2, `${rot}: as duas fotos subiram`, pedido(e, "comprovante")?.corpo?.destino);
  t = await texto(s);
  ok(t.includes("deptos-comprovante.png") && t.includes("Trocar a foto"), `${rot}: o comprovante aparece, com o "Ver" e o trocar`);
  await foto(s, "relatorio-fotos", true);
  await aba(s, "Enviar");
  if (s.celular) await foto(s, "relatorio-enviar", true);
  ok(await clicar(s, "Enviar o relatório"), `${rot}: agora envia`);
  const janela = await texto(s, "dialog[open]");
  ok(janela.includes("Enviar o relatório de fevereiro?") && janela.includes("40 (31 em comunhão, 2 sem comunhão, 7 congregados)") && janela.includes("Depois de enviar, você não edita mais.") && janela.includes("Os 2 comprovantes vão à Tesouraria Geral"), `${rot}: a janela resume e avisa`, janela);
  await foto(s, "relatorio-janela");
  ok(!e.pedidos.some((p) => p.caminho === "departamentos/enviar"), `${rot}: nada foi enviado antes do sim`);
  ok(await clicar(s, "Enviar", "dialog[open] .botoes button.ouro"), `${rot}: confirma`);
  t = await texto(s);
  ok(e.relatorios.get("2/12/2027-02").status === "NA_AREA" && t.includes("Enviado em 09/03, às 21h14, e o local não edita mais.") && t.includes("até 15/03"), `${rot}: enviado; a tela vira só leitura`, t.slice(0, 500));
  ok(!(await s.page.$(`${RAIZ_TELA} input[type=text]`)), `${rot}: nenhuma caixa para digitar`);
  await foto(s, "relatorio-enviado", true);
  await fim(s, rot);
}

async function ebd(largura) {
  const e = M.novoEstado({ perfil: "sara", hoje: "2027-03-09" }), rot = `ebd ${largura}`;
  M.por(e, 7, 12, "2027-01", { domingos: { 1: { alunosMatriculados: 80, alunosPresentes: 60, alunosAusentes: 20, ebdsRealizadas: 1 } }, naConta: false }, "ACEITO", { lider: "Sara Lima" });
  const dom = (m, p, v) => ({ alunosMatriculados: m, alunosPresentes: p, alunosAusentes: m - p, visitantes: v, alunosVisitados: 2, biblias: p - 10, revistas: p - 20, acaoSocial: 0, acaoProEbd: 1, acaoProIgreja: 0, ebdsRealizadas: 1 });
  M.por(e, 7, 12, FEV, { domingos: { 1: dom(84, 62, 3), 2: dom(85, 64, 5) }, naConta: false });
  const s = await abrir(e, largura);
  ok(await menu(s, "Relatório do mês"), `${rot}: abre`);
  let t = await texto(s);
  ok(t.includes("07/02") && t.includes("28/02"), `${rot}: os 4 domingos de fevereiro`);
  if (s.celular) {
    ok(t.includes("Domingo, 21/02") && t.includes("falta este"), `${rot}: abre no primeiro domingo que falta`, t.slice(0, 300));
    ok((await achar(s, `${RAIZ_TELA} button`, "Guardar o domingo"))?.desligado, `${rot}: sem os presentes não guarda`);
    ok(await escrever(s, "Alunos presentes", "66"), `${rot}: digita os presentes`);
    ok((await texto(s)).includes("Ausentes: 19"), `${rot}: 85 − 66 = 19 ausentes`, (await texto(s)).slice(0, 700));
    await foto(s, "ebd-domingo", true);
    ok(await clicar(s, "Guardar o domingo"), `${rot}: guarda`);
    ok(await clicar(s, "28/02"), `${rot}: vai ao último`);
    ok(await clicar(s, "Não teve EBD neste domingo"), `${rot}: marca que não teve`);
  } else {
    ok(await escrever(s, "Alunos presentes em 21/02", "66"), `${rot}: digita os presentes de 21/02`);
    ok(await s.page.evaluate(() => { const c = document.querySelector('.sv.departamentos input[aria-label="Não teve EBD em 28/02"]'); c?.click(); return !!c; }), `${rot}: marca que em 28/02 não teve`);
  }
  await pausa(1700); await calmo(s.page);
  const r = e.relatorios.get("7/12/2027-02");
  ok(r.domingos[3]?.alunosPresentes === 66 && r.domingos[3]?.alunosMatriculados === 85, `${rot}: o domingo 21/02 guardou os matriculados do de antes (85) e os 66 presentes`, r.domingos[3]);
  ok(r.domingos[4]?.ebdsRealizadas === 0, `${rot}: 28/02 ficou "não teve"`, r.domingos[4]);
  t = await texto(s);
  ok(t.includes("Matriculados no mês") && t.includes("85") && !t.includes("Falta o domingo"), `${rot}: o mês fecha com os matriculados do último domingo com aula`);
  await foto(s, "ebd-nao-teve", true);
  await fim(s, rot);
}

// o Pix da Geral veio com menos: o líder local corrige o que digitou, ou manda o que falta
async function naoBate(largura) {
  for (const jeito of ["numero", "foto"]) {
    const e = M.novoEstado({ perfil: "davi", hoje: "2027-03-09" }), rot = `não bate ${largura} (${jeito})`;
    const r = M.por(e, 2, 16, FEV, { valores: { ...M.VILA_NOVA.valores, contribuintes: 18, ofertas: 14000 } }, "NA_AREA", { dia: 8, lider: "Davi Araújo" });
    Object.assign(r.comprovantes[0], { situacao: "NAO_BATE", valorVisto: 7000, motivo: "o Pix é de R$ 70,00; a conta dá R$ 80,00", enviadoEm: M.utc("2027-03-08", "08:12") });
    const s = await abrir(e, largura);
    ok(await menu(s, "Relatório do mês"), `${rot}: abre`);
    let t = await texto(s);
    ok(t.includes("A Tesouraria Geral não achou R$ 80,00: o Pix de 08/03 é de R$ 70,00. Corrija até quarta, 10/03."), `${rot}: o aviso diz o que não bateu e o prazo`, t.slice(0, 400));
    if (jeito === "numero") {
      ok((await achar(s, `${RAIZ_TELA} button`, "Reenviar"))?.desligado, `${rot}: sem mudar nada não reenvia`);
      ok(await escrever(s, "Ofertas de culto", "100"), `${rot}: corrige as ofertas`);
      t = await texto(s);
      ok(t.includes("R$ 280,00") && t.includes("ofertas de culto: R$ 100,00, não R$ 140,00") && t.includes("R$ 210,00"), `${rot}: a conta muda na hora`, t.slice(0, 900));
      await foto(s, "nao-bate", true);
      ok(await clicar(s, "Reenviar"), `${rot}: reenvia`);
      ok(r.conta.geral === 7000 && r.comprovantes[0].situacao === "PENDENTE", `${rot}: agora bate e volta à Tesouraria Geral`, r.comprovantes[0]);
    } else {
      ok(await clicar(s, "Mandar o Pix que falta"), `${rot}: escolhe mandar o que falta`);
      ok(await achar(s, `${RAIZ_TELA} button`, "Mandar o Pix de R$ 10,00"), `${rot}: diz quanto falta`);
      await foto(s, "nao-bate-foto");
      const [escolha] = await Promise.all([s.page.waitForFileChooser({ timeout: 5000 }), clicar(s, "Mandar o Pix de R$ 10,00")]);
      await escolha.accept([FOTO]); await pausa(400); await calmo(s.page);
      ok(pedido(e, "comprovante")?.corpo.completa === true && r.comprovantes.length === 3, `${rot}: a foto completa a outra`, pedido(e, "comprovante")?.corpo?.completa);
    }
    await fim(s, rot);
  }
}

// quem tem os 8 (o dirigente) escolhe; antes de 2027, a tela diz quando começa
async function escolher(largura) {
  const e = M.novoEstado({ perfil: "abel", hoje: "2027-03-09" }), rot = `dirigente ${largura}`; vilaNova(e);
  const s = await abrir(e, largura);
  ok(await menu(s, "Relatório do mês"), `${rot}: abre`);
  const n = await s.page.$$eval(`${RAIZ_TELA} ul li button`, (l) => l.filter((x) => x.offsetParent).length);
  ok(n === 8, `${rot}: os 8 para escolher`, n);
  await foto(s, "escolher");
  ok(await clicar(s, "EBD"), `${rot}: abre a EBD`);
  ok((await texto(s)).includes("07/02"), `${rot}: domingo a domingo`);
  await fim(s, rot);
  const a = await abrir(M.novoEstado({ perfil: "lucas", hoje: "2026-12-22" }), largura);
  ok((await texto(a)).includes("começam em janeiro de 2027"), `${rot}: em 2026, diz quando começa`);
  ok(!a.e.pedidos.length, `${rot}: em 2026, nenhum pedido ao servidor`);
  await fim(a, `${rot} em 2026`);
}

rodar("prova-relatorio", { local, ebd, naoBate, escolher });
