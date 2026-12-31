// prova-tabelas-celular.js — as tabelas das telas antigas no celular (#305): a 360 e a 390 px a tabela rola de lado e mostra a última coluna e o botão,
// sem a página inteira rolar; a 1280 px nada muda. Lê do próprio código TODAS as tabelas .tabela-frequencia (o index.html, o script.js e os módulos) e
// desenha cada uma, com o cabeçalho de verdade, na aba Órgãos; a tabela das cadeiras (o caso da issue) é a da função de verdade. As 6 tabelas do
// Território (Expansão), que são de outro tipo (.tabela-simples dentro de .tabela-rolavel), são as das telas de verdade, também no tablet (768 px).
// Prova a versão de antes com APP=<outra pasta app>. No notebook, SALVAR=<arquivo> grava as medidas e COMPARAR=<arquivo> confere que são as mesmas.
"use strict";
const fs = require("fs");
const path = require("path");
const { ok, abrir, limpo, calmo, pausa, semRolagemLado, rodar, foto } = require("./equipamento.js");
const { responder: base } = require("./dados-celular.js");
const PERMISSOES = [...require("../csp-e2e/modelo-respostas.json").permissoes, "expansao"];
const APP = process.env.APP ? path.resolve(process.env.APP) : path.join(__dirname, "..", "..", "app");

const cadeira = (assentoId, nome, cargoOuFuncao, situacaoEfetiva) => ({ assentoId, membroId: 1000 + assentoId, nome, orgaoNome: "Câmara de Liderança Institucional",
  tipoAssento: "FUNCAO", cargoOuFuncao, dataInicio: "2026-01-01", dataTerminoPrevisao: "2027-12-31", situacaoEfetiva });
const bairro = (bairroId, nome, mais) => ({ bairroId, nome, cidade: "Parauapebas", uf: "PA", membros: 12, distanciaKm: 7.4, lat: -6.07, lng: -49.9, ativo: true,
  maisPerto: { nome: "Congregação Teste Vila Nova", tipo: "CONGREGACAO" }, ...mais });
const TERRITORIO = {
  catalogos: { papeis: { geral: true }, mapa: { chave: null }, indicadores: [{ codigo: "MEMBROS", rotulo: "Membros em comunhão na Extensão" }] },
  mapa: { escopo: "TODOS", raioKm: 3, totais: { membros: 24, localizados: 24, semLocalizacao: 0, descobertos: 1, bairrosSemPonto: 0, unidadesSemPonto: 0 }, unidades: [], fila: [],
    bairros: [bairro(1, "Bairro Teste das Palmeiras", { descoberto: true }), bairro(2, "Bairro Teste do Lago")],
    densidade: [{ nome: "Congregação Teste Vila Nova", tipo: "CONGREGACAO", membrosLocalizados: 24, distanciaMediaKm: 2.5, maisPertoDeOutra: 3 }] },
  simulacao: { criterios: [{ indicador: "MEMBROS", operador: "MINIMO", valor: 30 }], extensoes: [{ extensaoId: 1, nome: "Extensão Teste", maeNome: "Vila Nova Teste", avaliacao: { situacao: "NAO_ATENDE", atendidos: 0, total: 1,
    itens: [{ indicador: "MEMBROS", operador: "MINIMO", valor: 30, medido: 12, resultado: "NAO_ATENDE" }] } }] },
  bairros: { bairros: [bairro(1, "Bairro Teste das Palmeiras"), bairro(2, "Bairro Teste do Lago")] },
  criterios: { raioKm: 3, versaoParametros: 1, criterios: [{ criterioId: 1, ordem: 1, indicador: "MEMBROS", operador: "MINIMO", valor: 30, ativo: true, observacao: "Conta quem está em comunhão" }] },
  extensoes: { extensoes: [{ extensaoId: 1, nome: "Extensão Teste das Palmeiras", maeNome: "Congregação Teste Vila Nova", endereco: "Rua de Teste, 100", lat: null, lng: null, podeMarcar: true }] }
};
// as congregações de onde a Expansão pode pedir uma Extensão: com elas aparece o "Pedir Extensão aqui" do bairro descoberto
const EXPANSAO = { sucesso: true, papeis: { geral: false }, maes: [{ congregacaoId: 1, nome: "Congregação Teste Vila Nova" }] };
const responder = (e, metodo, u, corpo) => /\/expansao\/catalogos$/.test(u.pathname) ? { status: 200, corpo: EXPANSAO } : /\/territorio\/\w+$/.test(u.pathname) ? { status: 200, corpo: { sucesso: true, ...TERRITORIO[u.pathname.split("/").pop()] } }
  : /\/assentos$/.test(u.pathname) ? { status: 200, corpo: [cadeira(1, "Otávio Teste da Silva", "1º Tesoureiro", "ATIVA"), cadeira(2, "Ana Teste de Souza", "Dirigente de Congregação", "ATIVA")] }
  : base(e, metodo, u, corpo);

/** tira os ${...} de um modelo de texto (as chaves de dentro também) */
function semExpressoes(t) {
  let saida = "";
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "$" && t[i + 1] === "{") { let n = 1; i += 2; while (i < t.length && n) { if (t[i] === "{") n++; else if (t[i] === "}") n--; if (n) i++; } saida += "Coluna"; }
    else saida += t[i];
  }
  return saida;
}
/** todas as tabelas da casca: { onde, classe, colunas } */
function tabelasDoCodigo() {
  const arquivos = ["index.html", "script.js", ...fs.readdirSync(path.join(APP, "modulos")).filter((a) => a.endsWith(".js")).map((a) => "modulos/" + a)];
  const achadas = [];
  for (const arquivo of arquivos) {
    const texto = fs.readFileSync(path.join(APP, arquivo), "utf8");
    for (const m of texto.matchAll(/(<table class=)?["'](tabela-frequencia[^"']*)["']/g)) {
      const resto = texto.slice(m.index, m.index + 4000), fimCab = resto.indexOf("</thead>");
      const cab = m[1] && fimCab > 0 ? semExpressoes(resto.slice(0, fimCab)) : "";
      const colunas = [...cab.matchAll(/<th[^>]*>([^<]*)/g)].map((c) => limpo(c[1]) || "Ações");
      achadas.push({ onde: `${arquivo}:${texto.slice(0, m.index).split("\n").length}`, classe: m[2], colunas });
    }
  }
  return achadas;
}

async function abrirOrgaos(s) {
  await s.page.evaluate(async () => { mostrarAbaSecretaria("orgaos"); await carregarAssentos(); });
  await calmo(s.page); await pausa(300);
}
async function orgaos(largura) {
  const s = await abrir("geral", largura, { responder });
  await abrirOrgaos(s);
  return s;
}
/** a tabela `sel`: as medidas, e se a última célula aparece inteira depois de rolar a tabela até o fim */
const medir = (page, sel) => page.evaluate((q) => {
  const t = document.querySelector(q), e = getComputedStyle(t), fora = t.closest(".rolagem-tabela");
  const antes = { rola: e.overflowX, sobra: t.scrollWidth - t.clientWidth };
  t.scrollLeft = 99999;
  const cel = [...t.querySelectorAll("tbody tr:first-child td")].pop(), alvo = cel.querySelector("button") || cel;
  const r = alvo.getBoundingClientRect(), c = t.getBoundingClientRect();
  return { ...antes, andou: Math.round(t.scrollLeft), vista: r.width > 0 && r.right <= Math.min(c.right, window.innerWidth) + 1 && r.left >= Math.max(c.left, 0) - 1,
    foraSobra: fora ? fora.scrollWidth - fora.clientWidth : 0 };
}, sel);

/** arrasta o dedo de verdade por cima da tabela (o scrollLeft do script anda até na tabela travada; o dedo, não) e diz quanto ela andou */
async function arrastar(page, sel) {
  const p = await page.evaluate((q) => { const t = document.querySelector(q); t.scrollLeft = 0; const r = t.getBoundingClientRect(); return { x: r.left + r.width * 0.8, y: r.top + r.height / 2 }; }, sel);
  const cdp = await page.createCDPSession();
  const toque = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === null ? [] : [{ x, y: p.y }] });
  await toque("touchStart", p.x);
  for (let i = 1; i <= 15; i++) { await toque("touchMove", p.x - i * 12); await pausa(16); }
  await toque("touchEnd", null);
  await pausa(400);
  return page.evaluate((q) => Math.round(document.querySelector(q).scrollLeft), sel);
}

/** o caso da issue: as cadeiras dos Órgãos */
async function cadeiras(largura) {
  const s = await orgaos(largura);
  await s.page.evaluate(() => document.getElementById("resultadoListaAssentos").scrollIntoView({ block: "center" }));
  await foto(s, "305-orgaos-comeco");
  const dedo = await arrastar(s.page, "#resultadoListaAssentos table");
  ok(dedo > 100, `a tabela anda com o dedo (${largura})`, dedo);
  const m = await medir(s.page, "#resultadoListaAssentos table");
  ok(m.rola === "auto" && m.sobra > 0 && m.andou > 0, `as cadeiras rolam de lado (${largura})`, m);
  ok(m.vista, `o "Encerrar" aparece inteiro no fim da tabela (${largura})`, m);
  ok(await s.page.evaluate(() => { const b = [...document.querySelectorAll("#resultadoListaAssentos button")][0], r = b.getBoundingClientRect();
    return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b; }), `o dedo alcança o "Encerrar" (${largura})`);
  ok(await semRolagemLado(s.page), `a página não rola de lado (${largura})`);
  ok(!s.erros.length, `nenhum erro de script (${largura})`, s.erros);
  await foto(s, "305-orgaos-fim");
  await s.ctx.close();
}

/** cada tabela do código, desenhada no lugar das cadeiras (dentro da .rolagem-tabela) e direto na aba (sem ela) */
async function desenhar(page, t) {
  await page.evaluate(({ classe, colunas }) => {
    let solta = document.getElementById("prova305");
    if (!solta) { solta = document.createElement("div"); solta.id = "prova305"; document.getElementById("abaOrgaos").append(solta); }
    const nomes = colunas.length ? colunas : ["Nome", "Congregação", "Situação", "Data", "Ações"];
    const html = `<table class="${classe}"><thead><tr>${nomes.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${[1, 2].map(() => `<tr>${nomes.map((c, i) =>
      i === nomes.length - 1 ? `<td data-rotulo="${c}"><button class="btn-link">Encerrar</button></td>` : `<td data-rotulo="${c}">Texto de teste ${i + 1}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    document.getElementById("resultadoListaAssentos").innerHTML = html;
    solta.innerHTML = html;
  }, t);
}
async function todas(largura) {
  const s = await orgaos(largura), lista = tabelasDoCodigo(), ruins = [];
  let rolaram = 0;
  for (const t of lista) {
    await desenhar(s.page, t);
    for (const sel of ["#resultadoListaAssentos table", "#prova305 table"]) {
      const m = await medir(s.page, sel);
      if (m.sobra > 0) rolaram++;
      if (m.rola !== "auto" || (m.sobra > 0 && !m.andou) || !m.vista || m.foraSobra > 1 || !(await semRolagemLado(s.page))) ruins.push({ onde: t.onde, ...m });
    }
  }
  console.log(`  ${lista.length} tabelas do código, cada uma em 2 lugares; ${rolaram} são mais largas que a tela; sem o cabeçalho no código: ${lista.filter((t) => !t.colunas.length).map((t) => t.onde).join(", ") || "nenhuma"}`);
  ok(lista.length > 200, "leu as tabelas do código", lista.length);
  ok(!ruins.length, `todas as tabelas mostram a última coluna, sem a página rolar (${largura}): ${ruins.length} de ${lista.length * 2} falham`, ruins.slice(0, 3));
  ok(!s.erros.length, `nenhum erro de script (${largura})`, s.erros);
  await s.ctx.close();
}

/** as 6 tabelas do Território, cada uma na sua parte da tela: [nome, a parte, a caixa] */
const DO_TERRITORIO = [["por bairro", "mapa", "terTabelaBairros"], ["por unidade", "mapa", "terDensidade"], ["a simulação", "simulacao", "terSimulacao"], ["os bairros", "bairros", "terBairros"],
  ["os critérios", "criterios", "terCriterios"], ["os pontos das Extensões", "pontos", "terPontos"]];
async function abrirTerritorio(s) {
  await s.page.evaluate(() => mostrarAbaSecretaria("expansao"));
  await calmo(s.page); await pausa(300);
  await s.page.evaluate(() => expMostrarSecaoAcao("territorio"));
  await calmo(s.page); await pausa(300);
}
async function parteDoTerritorio(s, parte, caixa) {
  await s.page.evaluate((p) => terMostrarSubAcao(p), parte);
  await calmo(s.page); await pausa(200);
  await s.page.evaluate((c) => { const el = document.querySelector(`#${c} .tabela-rolavel`); if (el) el.scrollIntoView({ block: "center" }); }, caixa);
}
async function territorio(largura) {
  const s = await abrir("geral", largura, { responder, permissoes: PERMISSOES });
  await abrirTerritorio(s);
  for (const [nome, parte, caixa] of DO_TERRITORIO) {
    await parteDoTerritorio(s, parte, caixa);
    const sel = `#${caixa} .tabela-rolavel`;
    const m = await s.page.evaluate((q) => { const c = document.querySelector(q); return c && c.offsetParent !== null ? { rola: getComputedStyle(c).overflowX, sobra: c.scrollWidth - c.clientWidth } : null; }, sel);
    ok(m && m.rola === "auto", `Território, ${nome}: a caixa da tabela rola (${largura})`, m);
    if (!m) continue;
    if (m.sobra > 1 && largura < 700) { const dedo = await arrastar(s.page, sel); ok(dedo >= Math.min(m.sobra, 100) - 1, `Território, ${nome}: anda com o dedo (${largura})`, { dedo, ...m }); }
    const v = await s.page.evaluate((q) => {
      const c = document.querySelector(q); c.scrollLeft = 99999;
      const cel = [...c.querySelectorAll("tbody tr:first-child td")].pop(), alvo = [...cel.querySelectorAll("button")].pop() || cel, r = alvo.getBoundingClientRect(), k = c.getBoundingClientRect();
      return { texto: alvo.textContent.trim(), direita: Math.round(r.right), caixa: Math.round(k.right), tela: window.innerWidth, vista: r.width > 0 && r.right <= Math.min(k.right, window.innerWidth) + 1 };
    }, sel);
    ok(v.vista, `Território, ${nome}: a última coluna aparece inteira (${largura})`, v);
    ok(await semRolagemLado(s.page), `Território, ${nome}: a página não rola de lado (${largura})`);
    await foto(s, `305-territorio-${caixa}`);
  }
  ok(!s.erros.length, `Território: nenhum erro de script (${largura})`, s.erros);
  await s.ctx.close();
}

/** o notebook: as medidas e o estilo de cada tabela, para comparar com a versão de antes */
async function notebook() {
  const s = await abrir("geral", 1280, { responder, permissoes: PERMISSOES }), medidas = [];
  await abrirOrgaos(s);
  await foto(s, "305-orgaos");
  const retrato = () => s.page.evaluate(() => ["#resultadoListaAssentos table", "#prova305 table"].map((q) => document.querySelector(q)).filter(Boolean).map((t) => {
    const r = t.getBoundingClientRect(), e = getComputedStyle(t), doc = document.documentElement;
    return [e.display, e.overflowX, e.overflowY, e.maxWidth, e.minWidth, e.borderRadius, r.left, r.width, r.height, doc.scrollWidth, ...[...t.rows[0].cells].map((c) => c.offsetWidth)].join("|");
  }));
  medidas.push({ onde: "as cadeiras", m: await retrato() });
  for (const t of tabelasDoCodigo()) { await desenhar(s.page, t); medidas.push({ onde: t.onde, m: await retrato() }); }
  await abrirTerritorio(s);
  for (const [nome, parte, caixa] of DO_TERRITORIO) {
    await parteDoTerritorio(s, parte, caixa);
    medidas.push({ onde: `Território, ${nome}`, m: await s.page.evaluate((q) => { const c = document.querySelector(q), t = c.firstElementChild, k = c.getBoundingClientRect(), r = t.getBoundingClientRect();
      return [k.left, k.width, k.height, r.width, r.height, ...[...t.rows[0].cells].map((x) => x.offsetWidth)].join("|"); }, `#${caixa} .tabela-rolavel`) });
  }
  ok(medidas.length > 200, "mediu as tabelas a 1280 px", medidas.length);
  ok(await semRolagemLado(s.page), "a página não rola de lado (1280)");
  if (process.env.SALVAR) fs.writeFileSync(process.env.SALVAR, JSON.stringify(medidas));
  if (process.env.COMPARAR) {
    const antes = JSON.parse(fs.readFileSync(process.env.COMPARAR, "utf8"));
    const mudou = medidas.filter((x, i) => JSON.stringify(x) !== JSON.stringify(antes[i]));
    ok(antes.length === medidas.length && !mudou.length, `a 1280 px as ${medidas.length} medidas são as da versão de antes`, mudou.slice(0, 2));
  }
  await s.ctx.close();
}

rodar("As tabelas antigas no celular (#305)", { cadeiras: [cadeiras], todas: [todas], territorio: [territorio] }, async () => { await notebook(); await territorio(768); });
