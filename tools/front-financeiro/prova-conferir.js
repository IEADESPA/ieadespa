// prova-conferir.js — a prova da página PÚBLICA dos papéis do Financeiro (conferir-financeiro.html; parte 10, issue #127) no Edge sem tela, com a CSP final.
// Chamada pelo navegador.js (SO=conferir), que passa as ferramentas. A API de mentira é a apiConferencia de dados-mural.js (a regra de verdade:
// lerCodigo, conferenciaDoRecibo, conferenciaDaFolha). Prova o QR da folha do mural (sem e com as contas), o do recibo (o que fechou o mês e o do
// meio), o código digitado (em minúsculas e com espaços), o que não existe, o formato errado (sem pedir ao servidor), o limite, a falha do servidor,
// que a página nunca mostra os nomes e que o texto com HTML fica texto.
"use strict";
const { apiConferencia, ATAQUE } = require("./dados-mural.js");

module.exports = async function provarConferir(f) {
  const { abrirPublica, fechar, ok, calmo, textoTela } = f;
  const P = "/conferir-financeiro.html";
  const selo = (page) => page.evaluate(() => ({ classe: document.getElementById("selo").className, titulo: document.getElementById("seloTitulo").textContent, texto: document.getElementById("seloTexto").textContent }));
  const lista = (page, id) => page.evaluate((id) => { const d = document.getElementById(id); return d.hidden ? null : d.innerText.replace(/\s+/g, " ").trim(); }, id);
  const formVisivel = (page) => page.evaluate(() => !document.getElementById("form").hidden);
  const codigos = (api) => api.estado.pedidos.map((p) => p.codigo);
  async function digitarEConferir(page, texto) {
    await page.click("#codigo", { clickCount: 3 });
    await page.keyboard.press("Backspace");
    await page.type("#codigo", texto);
    await page.click("#botao");
    await calmo(page);
  }

  // ================= o QR da folha 1 do mural (celular): sem as contas =================
  let api = apiConferencia();
  let s = await abrirPublica(`${P}?c=V3NB-H2NV-1`, "celular", api);
  let se = await selo(s.page);
  ok(se.classe === "selo ok" && se.titulo === "Folha do mural verdadeira" && se.texto === "Folha 1 de 3 · Vila Nova, novembro de 2026", "folha 1: o selo verde e o que ela é", se);
  ok((await lista(s.page, "dados")) === "Congregação Vila Nova Mês novembro de 2026 Folha 1 de 3 Linhas 50, da 70.063 à 70.112 Código V3NB-H2NV-1", "folha 1: o que comparar com o papel (as linhas e o código)", await lista(s.page, "dados"));
  ok((await lista(s.page, "contas")) === null && !(await formVisivel(s.page)), "folha 1: sem as contas (estão na última) e sem o campo do código");
  ok(JSON.stringify(codigos(api)) === JSON.stringify(["V3NB-H2NV-1"]), "folha 1: pede a conferência do código do QR", codigos(api));
  let t = await textoTela(s.page);
  ok(!/Samuel Teixeira|Rebeca Lima|Rute Santos|Daniel Matos|João da Silva/.test(t), "folha 1: nunca os nomes (os dizimistas nem quem assina)", t);
  await fechar(s, "conferir folha 1 celular");

  // ================= o código digitado da última folha (em minúsculas e com espaços): com as contas =================
  api = apiConferencia();
  s = await abrirPublica(`${P}?c=${encodeURIComponent("v3nb h2nv 3")}`, "notebook", api);
  se = await selo(s.page);
  ok(se.titulo === "Folha do mural verdadeira" && se.texto === "Folha 3 de 3 · Vila Nova, novembro de 2026" && JSON.stringify(codigos(api)) === JSON.stringify(["V3NB-H2NV-3"]),
    "folha 3: o código em minúsculas e com espaços vira V3NB-H2NV-3", { se, pedidos: codigos(api) });
  ok((await lista(s.page, "dados")) === "Congregação Vila Nova Mês novembro de 2026 Folha 3 de 3 Linhas 2, da 70.163 à 70.164 Código V3NB-H2NV-3", "folha 3: as 2 linhas", await lista(s.page, "dados"));
  const contas = await lista(s.page, "contas");
  ok(contas === "Total arrecadado (dízimos e ofertas) R$ 16.520,00 (−) Despesas congregacionais R$ 1.250,00 (=) Líquido, para dividir R$ 15.270,00 Geral (60%) R$ 9.162,00 Congregação (40%): vai para o centro de custo de Vila Nova R$ 6.108,00"
    && (await s.page.$eval("#contasTitulo", (e) => !e.hidden && e.textContent)) === "As contas de novembro", "folha 3: as contas do mês, como no papel", contas);
  await fechar(s, "conferir folha 3 notebook");
  // o mês refeito na reabertura (o I2 do portão da #159): as contas refeitas, com a marca do relatório no título
  s = await abrirPublica(`${P}?c=V3NB-H2NV-3`, "celular", apiConferencia({ refeito: true }));
  ok((await s.page.$eval("#contasTitulo", (e) => !e.hidden && e.textContent)) === "As contas de novembro · Refeito em 12/12/2026, depois da reabertura"
    && (await lista(s.page, "contas")).startsWith("Total arrecadado (dízimos e ofertas) R$ 16.420,00"), "folha 3 do mês refeito: a marca e as contas refeitas", await lista(s.page, "contas"));
  await fechar(s, "conferir folha 3 refeita celular");

  // ================= o QR do recibo: o que fechou o mês e o do meio =================
  api = apiConferencia();
  s = await abrirPublica(`${P}?c=V3NB-H2NV`, "celular", api);
  se = await selo(s.page);
  ok(se.classe === "selo ok" && se.titulo === "Recibo verdadeiro" && se.texto === "Recibo nº 2026-0412 · Vila Nova", "recibo: o selo verde, o número e a congregação", se);
  ok((await lista(s.page, "dados")) === "Congregação Vila Nova Mês novembro de 2026 Recibo nº 2026-0412 Aceito pela Tesouraria Geral em 03/12/2026 Espécie entregue R$ 1.250,00 Fecha o mês Sim: é o último repasse do mês Código V3NB-H2NV",
    "recibo: o mês, o aceite, a espécie e que fechou o mês", await lista(s.page, "dados"));
  ok(!(await formVisivel(s.page)), "recibo: conferido, o campo do código some (como na carteirinha)");
  await fechar(s, "conferir recibo celular");
  api = apiConferencia();
  s = await abrirPublica(P, "celular", api);
  await digitarEConferir(s.page, "v3nb-k7md");
  ok((await lista(s.page, "dados")).includes("Espécie entregue R$ 500,00 Fecha o mês Não: é um repasse do meio do mês Código V3NB-K7MD") && codigos(api)[0] === "V3NB-K7MD",
    "recibo do meio, digitado: não fecha o mês", await lista(s.page, "dados"));
  await fechar(s, "conferir recibo do meio");

  // ================= sem código, o que não existe e o formato errado =================
  api = apiConferencia();
  s = await abrirPublica(P, "celular", api);
  se = await selo(s.page);
  ok(se.titulo === "Conferir um papel do Financeiro" && se.texto === "Aponte a câmera para o QR do recibo do repasse ou da folha do mural, ou digite o código." && (await formVisivel(s.page)) && codigos(api).length === 0,
    "sem código: o convite e o campo, sem pedir nada", se);
  ok((await s.page.$eval("label[for=codigo]", (e) => e.textContent)) === "Código do papel", "sem código: o rótulo do campo");
  await digitarEConferir(s.page, "ZZZZ-ZZZZ");
  se = await selo(s.page);
  ok(se.titulo === "Papel não encontrado" && se.texto === "Confira o código. Se ele estiver certo e o papel disser que é desta Igreja, o papel pode não ser verdadeiro." && (await formVisivel(s.page))
    && (await lista(s.page, "dados")) === null, "o que não existe: o aviso e o campo de novo, sem dados", se);
  await digitarEConferir(s.page, "ABC-12");
  se = await selo(s.page);
  ok(se.titulo === "Código incompleto" && codigos(api).length === 1 && (await formVisivel(s.page)), "o formato errado: o aviso, sem pedir ao servidor", { se, pedidos: codigos(api) });
  await fechar(s, "conferir sem código");

  // ================= o limite, a falha do servidor e o texto com HTML =================
  s = await abrirPublica(`${P}?c=V3NB-H2NV-1`, "celular", apiConferencia({ limite: true }));
  se = await selo(s.page);
  ok(se.titulo === "Muitas leituras seguidas" && se.texto === "Aguarde um minuto e tente de novo.", "o limite (429): aguarde um minuto", se);
  s.erros.splice(0);
  await fechar(s, "conferir limite");
  s = await abrirPublica(`${P}?c=V3NB-H2NV-1`, "celular", apiConferencia({ falha: true }));
  se = await selo(s.page);
  ok(se.titulo === "O sistema não respondeu agora" && (await lista(s.page, "dados")) === null, "a falha do servidor (500 em HTML): o aviso, sem dados", se);
  s.erros.splice(0);
  await fechar(s, "conferir falha");
  s = await abrirPublica(`${P}?c=V3NB-H2NV-3`, "notebook", apiConferencia({ ataque: true }));
  ok((await lista(s.page, "dados")).startsWith(`Congregação ${ATAQUE} Mês`) && (await selo(s.page)).texto.includes(ATAQUE), "ataque: o nome com HTML aparece como texto");
  await fechar(s, "conferir ataque");
};
