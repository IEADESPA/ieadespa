// prova-abandono.js — issue #78, fatia 4 (23/12/2026): o abandono (r29-abandono e r31-abandono). Abre a casca de app/ e o build de app/svelte no Edge sem tela
// (sempre com --disable-gpu), com a CSP final, no notebook (1280 px) e no celular (360, 390 e 412 px), e prova cada nível: a congregação pede, a área acompanha,
// a Geral confere, devolve, arquiva e registra a reunião da Câmara de liderança; o caso aprovado; quem só vê; e o membro que recebe o aviso, do sino à resposta.
// Os dados são os do desenho (nomes inventados); os casos saem da regra de verdade (api/shared/abandono.js). Em cada tela: os textos, nenhum erro de script e
// nada rolando para o lado.
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:
//   node tools/front-membros/prova-abandono.js   (PUPPETEER_CORE = a pasta do puppeteer-core; EDGE = o navegador; FOTOS=<pasta>; LISTA=1 mostra cada caso)
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const EQUIP = path.join(__dirname, "..", "csp-e2e");
const puppeteer = require(process.env.PUPPETEER_CORE || path.join(EQUIP, "node_modules", "puppeteer-core"));
const { criarServidor } = require(path.join(EQUIP, "servidor.js"));
const { instrumento } = require(path.join(EQUIP, "instrumento.js"));
const modelo = require(path.join(EQUIP, "modelo-respostas.json"));
const { novoEstado, responder } = require("./dados-celular.js");
const { montarCaso } = require("../../api/shared/abandono.js");
const RAIZ = path.join(__dirname, "..", "..", "app");
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const FOTOS = process.env.FOTOS || "";
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });

let total = 0, falhas = 0;
const ok = (c, d, det) => {
  total++;
  if (!c) { falhas++; console.log(`  ✗ ${d}${det !== undefined ? ` — ${JSON.stringify(det).slice(0, 900)}` : ""}`); }
  else if (process.env.LISTA) console.log(`  ✓ ${d}`);
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- os dados do desenho ----------
const HOJE = "2026-11-25";
let n = 0;
const caso = (Nome, Sexo, Departamento, Congregacao, Area, DataAfastamento, pedido, Status, mais = {}) => montarCaso({ ProcedimentoId: ++n, MembroId: 4100 + n, Tipo: "MATERIAL", Status, DataNotificacao: pedido,
  AbertoEm: pedido, PrazoDias: 15, AbertoPor: 900, PedidoPor: "Sandra Reis", PedidoOnde: `secretaria de ${Congregacao}`, Nome, Sexo, StatusMembro: Status === "HOMOLOGADO" ? "DESLIGADO" : "ATIVO",
  SituacaoMembro: "SEM_COMUNHAO", DataAfastamento, Congregacao, Area, Departamento, ...mais }, HOJE);
const CONFERIDO = { ConferidoPor: "João da Silva", ConferidoEm: "2026-11-24" }, APROVADO = { ...CONFERIDO, DataHomologacao: "2026-11-18", HomologadoPor: "João da Silva", AtaNumero: "46", ConferidoEm: "2026-11-10", CargosNaSaida: '["Recepção"]' };
const C = {
  neide: caso("Neide Costa", "F", "Senhoras", "Cidade Jardim", "Área 2", "2026-04-02", "2026-10-20", "NOTIFICADO"),
  arlindo: caso("Arlindo Reis", "M", "Varões", "Esperança", "Área 7", "2026-05-10", "2026-11-03", "NOTIFICADO", { AbertoPor: 700004, PedidoPor: "João da Silva", PedidoOnde: "Secretaria Geral" }),
  tiago: caso("Tiago Barros", "M", "Jovens", "Liberdade", "Área 4", "2026-05-20", "2026-11-05", "NOTIFICADO", { RespostaMembro: "PASTOR", RespondidoEm: "2026-11-12" }),
  jonas: caso("Jonas Ferreira", "M", "Varões", "Vila Nova", "Área 2", "2026-03-12", "2026-11-25", "NOTIFICADO", { PedidoPor: "Débora Lima" }),
  edson: caso("Edson Paiva", "M", "Varões", "Vila Nova", "Área 2", "2026-05-14", "2026-10-06", "CONFERIDO", { ...CONFERIDO, PedidoPor: "Débora Lima" }),
  luis: caso("Luís Barbosa", "M", "Varões", "Vila Nova", "Área 2", "2026-04-20", "2026-10-01", "HOMOLOGADO", APROVADO),
  gerson: caso("Gérson Lima", "M", "Varões", "Monte Sião", "Área 2", "2026-01-18", "2026-10-01", "HOMOLOGADO", APROVADO),
  kleber: caso("Kleber Assis", "M", "Varões", "Bela Vista", "Área 2", "2026-05-05", "2026-10-02", "ARQUIVADO", { MotivoEncerramento: "VOLTOU", EncerradoEm: "2026-10-12" }),
  rita: caso("Rita Sales", "F", "Senhoras", "Vila Nova", "Área 2", "2026-06-09", "2026-11-02", "ARQUIVADO", { MotivoEncerramento: "CARTA", EncerradoEm: "2026-11-12" }),
  otavio: caso("Otávio Prado", "M", "Varões", "Vila Nova", "Área 2", "2026-06-09", "2026-10-02", "DEVOLVIDO", { MotivoDevolucao: "Falta registrar a visita à família.", EncerradoEm: "2026-11-05" })
};
const RADAR = [["Jonas Ferreira", "Varões", "2026-03-12", 258], ["Kátia Rocha", "Senhoras", "2026-07-20", 128], ["Wesley Pinto", "Jovens", "2026-08-01", 116]].map(([nome, departamento, desde, dias], i) =>
  ({ membroId: 3001 + i, nome, departamento, congregacao: "Vila Nova", desde, dias, quisVoltarEm: i === 2 ? "2026-10-14" : null }));
const congs = (...nomes) => nomes.map((nome) => ({ nome, area: "Área 2" }));
const DE_VILA_NOVA = [C.edson, C.luis, C.rita, C.otavio];
const PAINEIS = {
  geral: { decide: true, casos: [C.tiago, C.arlindo, C.neide, C.edson, C.luis], congregacoes: [], radar: [] },
  area: { decide: false, casos: [C.jonas, { ...C.neide }, C.edson, C.gerson, C.luis, C.kleber, C.rita], congregacoes: congs("Bela Vista", "Cidade Jardim", "Monte Sião", "Vila Nova"), radar: [] },
  local: { decide: false, casos: DE_VILA_NOVA, congregacoes: congs("Vila Nova"), radar: RADAR }
};
const TENTATIVAS = [{ canal: "Telefone institucional", dia: "2026-09-15" }, { canal: "WhatsApp institucional", dia: "2026-10-02" }];
const previa = (id) => { const r = RADAR.find((x) => x.membroId === id); return { sucesso: true, pessoa: { membroId: id, nome: r.nome, sexo: id === 3002 ? "F" : "M", departamento: r.departamento, congregacao: "Vila Nova" },
  semComunhaoDesde: r.desde, dias: r.dias, tentativas: id === 3001 ? TENTATIVAS : [], cargos: [], prazoAte: "2026-12-10", pedidoPor: { nome: "Débora Lima", onde: "secretaria de Vila Nova" } }; };

const PERMISSOES = modelo.permissoes, SO_VE = [...PERMISSOES.filter((p) => p !== "pessoas" && p !== "disciplina"), "pessoas_ver"];
const PERFIS = { geral: ["João da Silva", PERMISSOES, "GLOBAL", "1"], area: ["Elias Prado", PERMISSOES.filter((p) => p !== "disciplina"), "AREA", "0"], local: ["Débora Lima", PERMISSOES.filter((p) => p !== "disciplina"), "CONGREGACAO", "0"],
  sover: ["Silas Teste", SO_VE, "CONGREGACAO", "0"], membro: ["Jonas Ferreira", [], "", "0"] };
let nav, srv;
const calmo = (page) => page.evaluate(() => window.__reg.esperarCalmo(6000, 80)).catch(() => null);

async function abrir(perfil, largura, rota) {
  const ctx = await nav.createBrowserContext();
  const page = await ctx.newPage();
  const v = { ctx, page, erros: [], pedidos: [], raiz: perfil === "membro" ? "#mvFicha" : "#membrosRaiz", reuniao: null, aviso: { congregacao: "Vila Nova", prazoAte: "2026-12-10", resposta: null, respondidoEm: null, pastor: "Pr. Abel Nogueira" } }, estado = novoEstado();
  await page.setViewport({ width: largura, height: 800, isMobile: largura < 700, hasTouch: largura < 700 });
  page.on("pageerror", (e) => v.erros.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) v.erros.push(m.text()); });
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = new URL(req.url()), p = u.pathname, corpo = req.postData() ? JSON.parse(req.postData()) : null;
    let r = null;
    if (p.startsWith("/api/abandono")) {
      const acao = p.replace("/api/abandono", "");
      v.pedidos.push({ metodo: req.method(), p: acao, corpo });
      // quem só vê pessoas não vê o abandono: o servidor recusa
      if (perfil === "sover") return req.respond({ status: 403, contentType: "application/json; charset=utf-8", body: JSON.stringify({ erro: "Sem permissão." }) });
      const todos = [...Object.values(C)];
      if (acao === "") r = { sucesso: true, hoje: HOJE, euId: 700004, ...PAINEIS[perfil] };
      else if (acao.startsWith("/previa/")) r = previa(Number(acao.slice(8)));
      else if (acao.startsWith("/caso/")) {
        let c = todos.find((x) => x.id === Number(acao.slice(6)));
        if (v.reuniao && c.id === C.edson.id) c = { ...c, onde: "APROVADO", reuniao: v.reuniao.data, ata: v.reuniao.ata, registradoPor: "João da Silva", cienciaEm: "2026-11-25", recursoAte: "2026-12-25", cargos: ["Porteiro de Vila Nova"] };
        r = { sucesso: true, hoje: HOJE, caso: { ...c, tentativas: TENTATIVAS, cargosDeHoje: [] } };
      } else if (acao === "/pedir") r = { sucesso: true, id: C.jonas.id, prazoAte: "2026-12-10", aviso: "EMAIL" };
      else if (acao === "/reuniao") { v.reuniao = corpo; r = { sucesso: true, aprovados: corpo.casos.filter((c) => c.resultado === "APROVADO").length, naoAprovados: 0, semAviso: ["Edson Paiva"] }; }
      else r = { sucesso: true };
    } else if (p.startsWith("/api/meu-aviso-abandono")) {
      v.pedidos.push({ metodo: req.method(), p: p.replace("/api/", ""), corpo });
      r = req.method() === "GET" ? { sucesso: true, hoje: HOJE, aviso: v.aviso } : { sucesso: true };
    } else if (p === "/api/notificacoes" && req.method() === "GET") {
      r = [{ notificacaoId: 77, titulo: "Um aviso da sua congregação", mensagem: "A congregação Vila Nova pediu o registro de abandono.", categoria: "MEMBROS", lida: false, arquivada: false, criadaEm: "2026-11-25T12:00:00Z", regraChave: "ABANDONO_AVISO" }];
    } else if (p.startsWith("/api/")) { const x = responder(estado, req.method(), u, null); if (x) return req.respond({ status: 200, contentType: x.tipo || "application/json; charset=utf-8", body: x.texto !== undefined ? x.texto : JSON.stringify(x.corpo) }); }
    if (!r) return req.continue();
    return req.respond({ status: 200, contentType: "application/json; charset=utf-8", headers: { "Cache-Control": "no-store" }, body: JSON.stringify(r) });
  });
  const [authNome, permissoes, authNivel, authGeral] = PERFIS[perfil];
  await page.evaluateOnNewDocument(instrumento, { modelo });
  await page.evaluateOnNewDocument((x) => {
    localStorage.setItem("ieadespaTema", "claro"); localStorage.setItem("primeiroAcessoVisto", "1");
    for (const k in x) if (x[k]) sessionStorage.setItem(k, x[k]);
  }, { authToken: `tok-${perfil}-simulado`, authNome, authPermissoes: JSON.stringify(permissoes), authMatricula: "700004", authNivel, authGeral });
  await page.goto(`${srv.url}/index.html`, { waitUntil: "load" });
  await calmo(page);
  if (rota) {
    await page.evaluate(() => entrarModulo("membresia"));
    await calmo(page);
    await page.evaluate((r) => abrirMembrosCasca(r), rota);
  }
  await calmo(page); await pausa(400); await calmo(page);
  return v;
}
const texto = (v) => v.page.evaluate((r) => (document.querySelector(r) || document.body).innerText.replace(/\s+/g, " "), v.raiz);
async function clicar(v, comeco) {
  const achou = await v.page.evaluate((c, r) => {
    const b = [...document.querySelectorAll(`${r} button, ${r} label, .modmenu button, aside button, nav button`)].find((x) => x.offsetParent !== null && (x.textContent || "").replace(/\s+/g, " ").trim().startsWith(c));
    if (b) b.click();
    return !!b;
  }, comeco, v.raiz);
  await calmo(v.page); await pausa(250); await calmo(v.page);
  return achou;
}
// a linha de uma pessoa: o círculo das iniciais vem antes do nome
const pessoa = async (v, nome) => {
  const achou = await v.page.evaluate((x, r) => { const b = [...document.querySelectorAll(`${r} button`)].find((e) => e.offsetParent && e.querySelector("strong") && e.querySelector("strong").textContent === x); if (b) b.click(); return !!b; }, nome, v.raiz);
  await calmo(v.page); await pausa(250); await calmo(v.page);
  return achou;
};
const posts = (v) => v.pedidos.filter((p) => p.metodo === "POST");
async function conferir(v, rot, nome, largura, tem, naoTem = []) {
  const t = await texto(v);
  for (const x of tem) ok(t.includes(x), `${rot}: "${x.slice(0, 70)}"`, t);
  for (const x of naoTem) ok(!t.includes(x), `${rot}: sem "${x}"`, t);
  const m = await v.page.evaluate((r) => ({ lado: document.documentElement.scrollWidth - innerWidth,
    fora: [...document.querySelectorAll(`${r} *`)].filter((e) => e.offsetParent && !e.closest(".pilulas-topo, .encolhido, svg, .oculto") && e.getBoundingClientRect().width > 2 && e.getBoundingClientRect().right > innerWidth + 1).map((e) => `${e.tagName}.${e.className}`).slice(0, 4),
    toque: innerWidth < 700 ? [...document.querySelectorAll(`${r} button, ${r} label.opcao`)].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 36).map((e) => e.textContent.trim().slice(0, 30)) : [] }), v.raiz);
  ok(m.lado <= 1 && !m.fora.length, `${rot}: nada rola nem vaza para o lado`, m);
  ok(!m.toque.length, `${rot}: os botões com altura de toque`, m.toque);
  ok(!v.erros.length, `${rot}: nenhum erro de script`, v.erros);
  if (FOTOS) await v.page.screenshot({ path: path.join(FOTOS, `abandono-${nome}-${largura}.png`), fullPage: false });
}
async function com(perfil, largura, rota, rot, fn) {
  let v;
  try { v = await abrir(perfil, largura, rota); await fn(v); } catch (e) { total++; falhas++; console.log(`  ✗ ${rot}: ERRO no roteiro: ${e && e.message}`); } finally { if (v) await v.ctx.close(); }
}

async function prova(largura) {
  const cel = largura < 700, L = `${largura} px`, A = { tela: "abandono" };
  await com("local", largura, A, `${L} local`, async (v) => {
    await conferir(v, `${L} local`, "local", largura, ["Passaram de 90 dias sem comunhão", "sem comunhão desde 12/03/2026 · 258 dias", "Pedir ›", "em 14/10 disse que quer voltar", "Pedir o abandono do Jonas",
      "O Jonas recebe o aviso e tem 15 dias, até 10/12/2026, para se manifestar", "Se ele voltar a frequentar ou pedir a carta, o pedido é arquivado", "Os pedidos de Vila Nova", "aguardando a Câmara",
      "aprovado na reunião de 18/11/2026, ata nº 46", "recurso até 18/12", "pediu a carta em 12/11"].concat(cel ? ["Passo 1 de 5: A congregação pede"]
      : ["90 dias sem comunhão: a congregação pede, a Geral confere e a Câmara de liderança aprova · Vila Nova · 25/11/2026", "quem pediu não confere", "Pedir o abandono do Jonas Ferreira", "você pede", "12/03/2026 (258 dias)",
        "2 vezes: Telefone institucional em 15/09 e WhatsApp institucional em 02/10", "Débora Lima, secretaria de Vila Nova", "A lista sai sozinha"]));
    ok(await pessoa(v, "Kátia Rocha"), `${L} local: escolhe outra pessoa`);
    ok((await texto(v)).includes("Pedir o abandono da Kátia") && (cel || (await texto(v)).includes("nenhum contato registrado")), `${L} local: o pedido é da Kátia`);
    ok(await clicar(v, "Pedir o abandono da Kátia"), `${L} local: pede`);
    ok(posts(v).length === 1 && posts(v)[0].p === "/pedir" && posts(v)[0].corpo.membroId === 3002, `${L} local: um pedido só, da pessoa certa`, posts(v));
    ok(await pessoa(v, "Edson Paiva"), `${L} local: abre o caso do Edson`);
    await conferir(v, `${L} local, o caso`, "local-caso", largura, ["Edson Paiva · abandono", "aguardando a Câmara", "14/05/2026 (195 dias)", "Débora Lima, secretaria de Vila Nova, em 06/10", "em 06/10; prazo vencido em 21/10, sem resposta",
      "pela Secretaria Geral em 24/11", "vai para a próxima reunião da Câmara de liderança", "Até a Câmara aprovar, ele continua no rol de Vila Nova.", "avise a Secretaria Geral: o pedido é arquivado."], ["Conferido: levar", "Devolver", "Arquivar o pedido"]);
  });
  await com("local", largura, { tela: "casoAbandono", id: C.otavio.id }, `${L} devolvido`, async (v) => {
    await conferir(v, `${L} devolvido`, "devolvido", largura, ["devolvido", "Falta registrar a visita à família.", "pela Secretaria Geral em 05/11"]);
  });
  await com("area", largura, A, `${L} área`, async (v) => {
    await conferir(v, `${L} área`, "area", largura, ["Jonas Ferreira", "Neide Costa", "Kleber Assis", "aguardando a Câmara", "aprovados"].concat(cel ? ["Vila Nova · desde 12/03/2026", "15 dias correndo", "na Geral", "Geral/Câmara", "arquivado"]
      : ["Abandono na Área 2", "a área acompanha; a congregação pede, a Geral confere e a Câmara de liderança aprova · 25/11/2026", "As 4 da Área 2", "na Geral ou na Câmara", "15 dias correndo, até 10/12", "a Geral está conferindo",
        "aprovado na reunião de 18/11/2026, ata nº 46", "arquivado: voltou a frequentar", "arquivado: pediu a carta em 12/11"]), ["Pedir ›", "Registrar a reunião"]);
    if (!cel) {
      await clicar(v, "As 4 da Área 2"); await clicar(v, "Vila Nova");
      const t = await texto(v);
      ok(t.includes("Edson Paiva") && !t.includes("Neide Costa"), `${L} área: o filtro da congregação`, t);
    }
    ok(await pessoa(v, "Luís Barbosa"), `${L} área: abre o caso aprovado`);
    ok((await texto(v)).includes("Abandono aprovado na reunião da Câmara de liderança de 18/11/2026, ata nº 46."), `${L} área: o caso aprovado`);
  });
  await com("geral", largura, A, `${L} Geral`, async (v) => {
    await conferir(v, `${L} Geral`, "geral", largura, ["Para a Geral conferir", "Arlindo Reis", "Tiago Barros", "Aguardando a Câmara", "Registrar a reunião da Câmara", "Aprovados, com o prazo do recurso"].concat(cel
      ? ["Passo 3 de 5: A Geral confere", "Área 2 · Cidade Jardim · venceu em 04/11", "Abrir ›", "A Geral confere e leva à Câmara de liderança. Só vale depois de aprovado na reunião."]
      : ["Secretaria Geral · Igreja toda · a Geral confere, e a Câmara de liderança aprova · 25/11/2026", "Área 2 · Cidade Jardim · prazo vencido em 04/11", "Quem pediu não confere. Devolver: escreva o motivo, e a congregação vê."]), ["Pedir ›"]);
    if (cel) await pessoa(v, "Neide Costa");
    await conferir(v, `${L} Geral, o caso`, "geral-caso", largura, ["Neide Costa · abandono", "para você conferir", "02/04/2026 (237 dias)", "Sandra Reis, secretaria de Cidade Jardim, em 20/10", "em 20/10; prazo vencido em 04/11, sem resposta",
      "O caso vai para a próxima reunião da Câmara de liderança: fica “aguardando a Câmara”", "Até a Câmara aprovar, ela continua no rol de Cidade Jardim", "Conferido: levar à Câmara", "Devolver"]);
    await clicar(v, "Devolver"); await clicar(v, "Devolver");
    ok(!posts(v).length && (await texto(v)).includes("Escreva o motivo"), `${L} Geral: devolver sem motivo não vai`, posts(v));
    await v.page.type(`${v.raiz} textarea`, "Falta a visita.");
    await clicar(v, "Devolver");
    ok(posts(v).length === 1 && posts(v)[0].p === "/devolver" && posts(v)[0].corpo.motivo === "Falta a visita.", `${L} Geral: devolve com o motivo`, posts(v));
    await pessoa(v, "Arlindo Reis");
    let t = await texto(v);
    ok(t.includes("Quem pediu não confere: outra pessoa da Secretaria Geral confere este caso.") && !t.includes("Conferido: levar à Câmara"), `${L} Geral: quem pediu não confere`, t);
    if (cel) await v.page.evaluate(() => abrirMembrosCasca({ tela: "abandono" }));
    await pausa(300); await calmo(v.page);
    await pessoa(v, "Tiago Barros");
    t = await texto(v);
    ok(t.includes("em 12/11, pediu para conversar com o pastor"), `${L} Geral: a resposta da pessoa aparece`, t);
    await clicar(v, "Voltou a frequentar? Arquivar o pedido"); await clicar(v, "Arquivar o pedido");
    ok(posts(v).at(-1).p === "/arquivar" && posts(v).at(-1).corpo.id === C.tiago.id, `${L} Geral: arquiva`, posts(v));
    ok(!v.erros.length, `${L} Geral: nenhum erro de script`, v.erros);
  });
  await com("geral", largura, { tela: "reuniaoCamara" }, `${L} reunião`, async (v) => {
    const { page } = v;
    await clicar(v, "Registrar a reunião");
    ok(!posts(v).length && (await texto(v)).includes("Marque o resultado de cada caso."), `${L} reunião: sem marcar, não registra`);
    await clicar(v, "Aprovado");
    await page.evaluate((r) => { const d = document.querySelector(`${r} input[type="date"]`); d.value = "2026-11-25"; d.dispatchEvent(new Event("input", { bubbles: true })); }, v.raiz);
    await page.type(`${v.raiz} .campos input[type="text"]`, "47");
    await conferir(v, `${L} reunião`, "reuniao", largura, ["Aguardando a Câmara", "Edson Paiva", "Área 2 · Vila Nova · conferido 24/11", "Aprovado", "Não aprovado", "Outra reunião", "Data da reunião", "Ata nº", "1 aprovado", "Registrar a reunião"].concat(cel ? []
      : ["Secretaria Geral · o resultado de cada caso, a data e o número da ata · 25/11/2026", "João da Silva · Secretaria Geral (quem está entrando)", "Só o registro: a pauta e a ata ficam com a Câmara."]));
    await clicar(v, "Registrar a reunião");
    ok(posts(v).length === 1 && JSON.stringify(posts(v)[0].corpo) === JSON.stringify({ data: "2026-11-25", ata: "47", casos: [{ id: C.edson.id, resultado: "APROVADO" }] }), `${L} reunião: o registro certo, uma vez só`, posts(v));
    const aviso = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
    ok(aviso.includes("Reunião de 25/11/2026 registrada: 1 abandono aprovado. O e-mail não chegou a Edson Paiva: avise por outro meio."), `${L} reunião: o recado`, aviso.slice(-300));
    await conferir(v, `${L} aprovado`, "aprovado", largura, ["Abandono aprovado na reunião da Câmara de liderança de 25/11/2026, ata nº 47.", "O caminho do caso", "pedido por Débora Lima, secretaria de Vila Nova", "o prazo do aviso venceu, sem resposta",
      "conferido por João da Silva, Secretaria Geral", "aprovado na Câmara (ata nº 47); registrou João da Silva", "O que aconteceu"].concat(cel ? ["Saiu do rol de Vila Nova em 25/11", "Recurso à Assembleia até 25/12/2026"]
      : ["Secretaria Geral · o caso depois da reunião da Câmara · 25/11/2026", "aprovado na Câmara", "Ele saiu do rol de membros de Vila Nova em 25/11/2026", "O cargo que tinha ficou vago: porteiro de Vila Nova", "Não há carta: a volta é pela secretaria",
        "Cabe recurso à Assembleia até 25/12/2026", "A partir de 25/12/2026, os dados começam a ser apagados, sozinhos; com 1 ano, ficam só o nome e a matrícula"]));
  });
  await com("sover", largura, A, `${L} só vê`, async (v) => {
    const t = await texto(v), menu = await v.page.evaluate(() => [...document.querySelectorAll(".modmenu button, aside button, nav button")].map((b) => b.textContent.replace(/\s+/g, " ").trim()));
    ok(!t.includes("Jonas Ferreira") && !t.includes("Edson Paiva") && !t.includes("Pedir ›"), `${L} só vê: nenhum caso aparece`, t);
    ok(menu.some((x) => x.startsWith("Saídas")) && !menu.some((x) => x.startsWith("Abandono")), `${L} só vê: o menu não tem o Abandono`, menu);
  });
  await com("membro", largura, null, `${L} membro`, async (v) => {
    await v.page.evaluate(async () => { await carregarPainelNotificacoes(); await abrirNotificacao(77); });
    await pausa(500); await calmo(v.page); await pausa(200);
    await conferir(v, `${L} membro`, "membro", largura, ["Um aviso da sua congregação", "até 10/12/2026", "A congregação Vila Nova pediu o registro de abandono, porque você está há mais de 90 dias sem comunhão. Você tem 15 dias, até 10/12/2026, para se manifestar. Sentimos a sua falta.",
      "Quero voltar a frequentar", "o pedido é arquivado, e a secretaria fala com você", "Quero conversar com o pastor", "o Pr. Abel Nogueira recebe o seu recado", "Quero a minha carta de mudança", "você sai na hora, com a carta, como qualquer membro", "Responder", "não há carta"]);
    await clicar(v, "Quero conversar com o pastor"); await clicar(v, "Responder");
    ok(posts(v).length === 1 && posts(v)[0].corpo.resposta === "PASTOR" && (await texto(v)).includes("o seu recado foi enviado"), `${L} membro: a resposta vai uma vez`, posts(v));
  });
  await com("membro", largura, null, `${L} membro pede a carta`, async (v) => {
    await v.page.evaluate(() => abrirAvisoDoAbandonoCasca());
    await pausa(500); await calmo(v.page);
    await clicar(v, "Quero a minha carta de mudança"); await clicar(v, "Responder"); await pausa(400);
    ok(!posts(v).length && (await v.page.evaluate(() => !!document.querySelector("#mvFicha .pedir-carta"))), `${L} membro: a carta abre o pedido da carta`);
  });
}

(async () => {
  srv = await criarServidor({ raiz: RAIZ, csp: true, permissoes: modelo.permissoes });
  nav = await puppeteer.launch({ executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "prova-abandono-")), args: ["--disable-gpu", "--no-first-run"] });
  try { for (const l of (process.env.LARGURAS || "1280,360,390,412").split(",").map(Number)) await prova(l); } finally { await nav.close(); await srv.fechar(); }
  console.log(`\nprova-abandono (o abandono, #78): ${total - falhas}/${total} casos ok${falhas ? ` — ${falhas} FALHA(S)` : ""}`);
  process.exitCode = falhas ? 1 : 0;
})();
