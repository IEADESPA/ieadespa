// prova-saidas.js — issue #78, fatias 3 e 5 (22 e 23/12/2026): as saídas do rol na secretaria (r29-saida, r31-pedido e r31-carta). Abre a casca de app/ e o build de
// app/svelte no Edge sem tela (sempre com --disable-gpu), com a CSP final, no notebook (1280 px) e no celular (360, 390 e 412 px), e prova cada nível: a
// congregação, a área, a Geral e quem só vê; o pedido da carta por alguém, da busca à impressão; quem pediu; a carta de uma saída; o falecimento, a ficha
// guardada de quem faleceu e os cargos vagos (r29-falecimento e r29-vagos); o que fica guardado de quem saiu e a volta (r29-guardado e r31-volta). Os dados são os do desenho
// (nomes inventados), nos formatos da api/SaidasDoRol; a carta sai da regra de verdade (shared/cartaEntrega.js). Em cada tela: os textos, nenhum erro de script
// e nada rolando para o lado.
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook), depois do `npm run build` do front:
//   node tools/front-membros/prova-saidas.js   (PUPPETEER_CORE = a pasta do puppeteer-core; EDGE = o navegador; FOTOS=<pasta>; LISTA=1 mostra cada caso)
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
const { cartaParaATela } = require("../../api/shared/cartaEntrega.js");
const RAIZ = path.join(__dirname, "..", "..", "app");
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const FOTOS = process.env.FOTOS || "";
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });

let total = 0, falhas = 0;
const ok = (c, d, det) => {
  total++;
  if (!c) { falhas++; console.log(`  ✗ ${d}${det !== undefined ? ` — ${JSON.stringify(det).slice(0, 700)}` : ""}`); }
  else if (process.env.LISTA) console.log(`  ✓ ${d}`);
};
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- os dados do desenho ----------
const HOJE = "2026-11-25";
const COMO = { APLICATIVO: "carta pelo aplicativo", SECRETARIA: "carta pedida pela secretaria", JUNTO: "junto com o pai", FALECIMENTO: "faleceu", ABANDONO: "abandono confirmado" };
let n = 0;
const s = (nome, sexo, congregacao, dia, como, sub, carta = true) => ({ membroId: 2000 + ++n, nome, sexo, congregacao, area: "Área 2", dia: `2026-11-${dia}`, como, texto: COMO[como], sub,
  pelaSecretaria: como === "SECRETARIA", cartaId: carta ? 100 + n : null, guardado: como !== "FALECIMENTO" });
const DE_VILA_NOVA = [s("Carlos Moreira", "M", "Vila Nova", "25", "APLICATIVO", "com os 2 filhos menores"), s("Beatriz Moreira", "F", "Vila Nova", "25", "JUNTO", "15 anos"),
  s("Lucas Moreira", "M", "Vila Nova", "25", "JUNTO", "8 anos"), s("Ana Paula Moreira", "F", "Vila Nova", "25", "APLICATIVO", ""), s("Rute Almeida", "F", "Vila Nova", "18", "APLICATIVO", ""),
  s("José Ribeiro", "M", "Vila Nova", "18", "FALECIMENTO", "a ficha fica por 1 ano", false), s("Maria José Cardoso", "F", "Vila Nova", "12", "SECRETARIA", "não usa o aplicativo")];
const DA_AREA = [...DE_VILA_NOVA, s("Sílvia Matos", "F", "Cidade Jardim", "16", "APLICATIVO", ""), s("Gérson Lima", "M", "Monte Sião", "10", "ABANDONO", "sem carta", false)];
const LISTAS = {
  local: { numeros: { total: 7, aplicativo: 5, secretaria: 1, abandono: null, falecimento: 1 }, itens: DE_VILA_NOVA, congregacoes: [{ nome: "Vila Nova", area: "Área 2" }],
    vagos: ["Tesoureiro de Vila Nova", "Professor dos Jovens (EBD)"].map((cargo) => ({ cargo, de: "Carlos Moreira", congregacao: "Vila Nova", dia: HOJE })) },
  area: { numeros: { total: 9, aplicativo: 6, secretaria: 1, abandono: 1, falecimento: 1 }, itens: DA_AREA, vagos: [],
    congregacoes: ["Cidade Jardim", "Monte Sião", "Vila Nova"].map((nome) => ({ nome, area: "Área 2" })) },
  geral: { numeros: { total: 27, aplicativo: 20, secretaria: 3, abandono: 1, falecimento: 3 },
    areas: [["Área 1", 9, 1, 0, 1], ["Área 2", 11, 2, 1, 2]].map(([nome, aplicativo, secretaria, abandono, falecimento]) => ({ nome, aplicativo, secretaria, abandono, falecimento,
      total: aplicativo + secretaria + abandono + falecimento })) }
};
// quem só vê o cadastro não recebe a carta nem o que fica guardado
LISTAS.sover = { ...LISTAS.local, itens: DE_VILA_NOVA.map((i) => ({ ...i, cartaId: null, guardado: false })) };
const PEDIDAS = [["Sebastião Freitas", "Monte Sião", "Canaã dos Carajás - PA", "Elias Prado · Área 2", "2026-11-25 15:40", "EMAIL"], ["Osvaldo Brito", "Boa Esperança", "Marabá - PA", "Rosa Melo · Boa Esperança",
  "2026-11-14 16:20", "SEM_EMAIL"]].map(([nome, congregacao, cidade, pedidaPor, quando, aviso], i) => ({ saidaId: 50 + i, nome, congregacao, area: "Área 2", cidade, pedidaPor, quando, aviso, cartaId: i ? null : 50 }));
const PREVIA = { pessoa: { membroId: 1208, nome: "Maria José Cardoso", sexo: "F", congregacaoId: 7, congregacao: "Vila Nova", area: "Área 2", departamento: "Senhoras", idade: 79 },
  situacao: { codigo: "COMUNHAO", rotulo: "membro em comunhão" }, filhos: [], conjuge: null, historico: { chegada: null, batismoAguas: null, batismoEspirito: null, consagracoes: [], cargos: [] },
  vagos: [], funcao: null, credencial: false, emailMascarado: "c••••@exemplo.org", dia: HOJE, ultimoDia: "2026-12-25", pedidoPor: { nome: "Débora Lima", onde: "secretaria de Vila Nova" } };
const CONTEUDO = { v: 1, documento: "CARTA_MUDANCA", protocolo: "CARTA-2026-0287", codigo: "M3D-8R2", emitidaEm: HOJE, tratamento: "a irmã", destino: "Belém - PA", junto: null,
  pessoa: { nome: "Maria José Cardoso", matricula: 1208, sexo: "F", menor: false }, situacao: { codigo: "COMUNHAO", membro: true, texto: "em Comunhão" }, congregacao: "Vila Nova", area: "Área 2",
  pedido: { como: "SECRETARIA", por: "Débora Lima", onde: "secretaria de Vila Nova" },
  historico: { chegada: { data: "1991-01-06", forma: "BATISMO", congregacao: "Vila Nova" }, batismoAguas: { data: "1991-01-06", local: "Congregação Vila Nova" }, batismoEspirito: { data: "1992-07-19" },
    consagracoes: [], cargos: [{ nome: "Dirigente do Círculo de Oração de Vila Nova", grau: 2, inicio: "2010-02-01", fim: "2019-12-01", ativo: false }], estadoCivil: "VIUVO", saida: { dia: HOJE } },
  curto: { funcao: null, cargos: [] }, assinaturas: { pastor: { nome: "Pr. Abel Nogueira", rotulo: "pastor da congregação" }, secretaria: { nome: "Débora Lima", rotulo: "secretária" } } };
const CARTA = { ...cartaParaATela({ SaidaId: 9, MembroId: 1208, Protocolo: CONTEUDO.protocolo, ImpressaoDigital: "a".repeat(64), Conteudo: JSON.stringify(CONTEUDO) }),
  pedida: { por: "Débora Lima, secretaria de Vila Nova", quando: "2026-11-25 10:12", pelaSecretaria: true } };

// o falecimento e a ficha guardada (api/shared/falecimento.js)
const JOSE = { membroId: 1044, nome: "José Ribeiro", sexo: "M", congregacao: "Vila Nova", area: "Área 2", departamento: "Varões", idade: 81 };
const PREVIA_FALECIMENTO = { hoje: HOJE, pessoa: JOSE, situacao: { codigo: "COMUNHAO", rotulo: "membro em comunhão" }, cargos: ["Vice-dirigente de Vila Nova"], conjuge: { membroId: 1045, nome: "Zélia Ribeiro", sexo: "F" } };
const FALECIDO = { hoje: HOJE, inteiraAte: "2027-11-19", pessoa: { ...JOSE, faleceuEm: "2026-11-18" }, falecimentoId: 31, temCertidao: false,
  fatos: [["Família", "a Zélia (viúva), 4 filhos, 9 netos"], ["Batismo", "1979, em Marabá - PA"], ["Cargo", "presbítero, desde 1998"], ["Informou", "Zélia Ribeiro (esposa), em 19/11/2026"]],
  linha: [["1979", "Batismo nas águas, em Marabá - PA"], ["1985", "Admitido por transferência"], ["1991", "Consagrado a diácono"], ["1998", "Consagrado a presbítero"], ["18/11/2026", "Falecimento"]].map(([quando, texto]) => ({ quando, texto })) };
// os cargos vagos (api/shared/estruturaVago.js): [lugarTipo, lugarId, "número · nome", cargo, tipo, desde, você preenche, quem saiu (só a Geral)]
const LUGARES = [[7, "Vila Nova", 2], [8, "Monte Sião", 2], [9, "Cidade Jardim", 2], [10, "Boa Esperança", 1], [11, "Canaã", 1]].map(([id, nome, a]) => ({ id, nome, area: `Área ${a}` }));
const VAGOS = [["GLOBAL", null, "a Geral", "2º tesoureiro geral", "geral", "2026-11-10", "geral", "Hélio Prado"], ["CONGREGACAO", 8, "8 · Monte Sião", "Dirigente", "dirigente", "2026-11-02", "area geral", "Gérson Lima"],
  ["AREA", 2, "Área 2", "Secretário da área", "outro", "2026-11-20", "area", "Nilza Costa"], ["CONGREGACAO", 7, "7 · Vila Nova", "1º tesoureiro", "subir", HOJE, "local", "Carlos Moreira"],
  ["CONGREGACAO", 7, "7 · Vila Nova", "2º secretário", "novo2", null, "local", null], ["CONGREGACAO", 10, "10 · Boa Esperança", "Vice-dirigente", "outro", "2026-10-01", "", "Rui Teles"]];
const vagosDe = (perfil) => {
  const local = perfil === "local" || perfil === "sover", lugares = LUGARES.filter((l) => perfil === "geral" || (local ? l.id === 7 : l.area === "Área 2"));
  const linhas = VAGOS.filter(([tipo, id]) => perfil === "geral" || (tipo === "AREA" ? perfil === "area" && id === 2 : tipo === "CONGREGACAO" && lugares.some((l) => l.id === id)))
    .map(([lugarTipo, lugarId, congregacao, cargo, tipo, desde, quem, saiu], i) => ({ chave: `${i}`, tipo, lugarTipo, lugarId, congregacao, cargo, desde, oQueFalta: "pôr outro", quemResolve: "o dirigente ou a Geral",
      voce: quem.split(" ").includes(perfil), daGeral: false, acao: null, ...(perfil === "geral" ? { quemSaiu: saiu, causa: null } : {}) }));
  return { hoje: HOJE, nivel: local ? "local" : perfil, onde: local ? "de Vila Nova" : perfil === "area" ? "da Área 2" : "a igreja toda", numeros: { vagos: linhas.length }, linhas, areaCompleta: null, lugares };
};

// o que fica guardado (api/shared/saidaGuardada.js): o Carlos dentro dos 30 dias, o Valter depois dos 30 dias, o Gérson com o recurso, o Paulo depois de 1 ano (só o nome e a matrícula)
const leva = (feita, dia) => ({ feita, dia });
const g = (membroId, nome, sexo, congregacao, saiuEm, etapa, leva1, leva2, extra = {}) => ({ hoje: HOJE, pessoa: { membroId, nome, sexo }, congregacao, saiuEm, como: "CARTA", filhos: 0, etapa,
  esperaRecurso: false, leva1, leva2, cartaId: null, tesouraria: null, ...extra });
const GUARDADOS = [g(2001, "Carlos Moreira", "M", "Vila Nova", "2026-11-25", 0, leva(false, "2026-12-25"), leva(false, "2027-11-25"), { filhos: 2, cartaId: 101, tesouraria: { de: 2019, ate: 2026, nomeSaiEm: "2032-01-01" } }),
  g(900, "Gérson Lima", "M", "Monte Sião", "2026-11-10", 0, leva(false, "2026-12-10"), leva(false, "2027-11-10"), { como: "ABANDONO", esperaRecurso: true }),
  g(901, "Valter Nunes", "M", "Bela Vista", "2026-09-03", 1, leva(true, "2026-10-03"), leva(false, "2027-09-03")),
  // o prazo passou e nada foi apagado (o apagamento desligado, ou que não terminou)
  g(903, "Nilson Prado", "M", "Bela Vista", "2026-10-15", 0, leva(false, "2026-11-14"), leva(false, "2027-10-15")),
  g(904, "Célia Prado", "F", "Bela Vista", "2025-11-01", 1, leva(true, "2025-12-02"), leva(false, "2026-11-01"))];
const APAGADO = { hoje: HOJE, etapa: 2, pessoa: { membroId: 3977, nome: "Paulo Henrique Rocha" }, tesouraria: { de: 2015, ate: 2024, nomeSaiEm: "2030-01-01" } };
// a volta (api/shared/voltaRol.js), a partir do pré-cadastro da fila: dentro dos 30 dias e depois de anos
const VOLTA = { preCadastroId: 71, versao: "9001", congregacao: "Vila Nova", origem: "SITE", criadoEm: "2026-12-05T12:00:00Z", pessoa: { membroId: 2317, nome: "Carlos Moreira", sexo: "M", idade: 48, saiuEm: "2026-11-25" },
  dias: 10, como: "com carta", etapa: 0, inteira: true, situacao: "EM_COMUNHAO", entrada: "2026-12-05", cargos: ["Tesoureiro", "Professor dos Jovens", "Diácono"], vieram: ["Telefone"],
  filhos: [{ membroId: 30641, nome: "Beatriz Moreira", sexo: "F", idade: 15, situacao: "congregada" }, { membroId: 30642, nome: "Lucas Moreira", sexo: "M", idade: 8, situacao: "congregado" }] };
const VOLTAS = { 71: VOLTA, 72: { ...VOLTA, preCadastroId: 72, pessoa: { membroId: 3402, nome: "Marcos Antunes", sexo: null, idade: null, saiuEm: null }, dias: null, como: null, etapa: 2, inteira: false,
    situacao: "ARROLAMENTO", cargos: [], filhos: [], vieram: ["Nascimento", "Telefone", "E-mail"] },
  73: { ...VOLTA, preCadastroId: 73, dias: 70, etapa: 1, inteira: false, filhos: [], cargos: [], pessoa: { ...VOLTA.pessoa, saiuEm: "2026-09-26" } },
  // #370: a congregação do cadastro fechou
  74: { ...VOLTA, preCadastroId: 74, fechada: true } };
const NA_FILA = { preCadastroId: 71, origem: "SITE", congregacaoId: 7, congregacao: "Vila Nova", nome: "Carlos Moreira", dataNascimento: "1978-04-02", situacao: "CORRECAO", criadoEm: "2026-12-05T12:00:00Z", versao: "9001", podeResolver: true,
  pendencias: [{ codigo: "NOME_REPETIDO", rotulo: "Já existe uma ficha com este nome", quem: "secretaria" }], repetido: { matricula: 2317, nome: "Carlos Moreira", congregacao: "Vila Nova", volta: true } };

const PERMISSOES = modelo.permissoes, SO_VE = [...PERMISSOES.filter((p) => p !== "pessoas"), "pessoas_ver"];
const PERFIS = {
  geral: ["João da Silva", PERMISSOES, "GLOBAL", "1"], area: ["Elias Prado", PERMISSOES, "AREA", "0"], local: ["Débora Lima", PERMISSOES, "CONGREGACAO", "0"], sover: ["Silas Teste", SO_VE, "CONGREGACAO", "0"]
};
let nav, srv;
const calmo = (page) => page.evaluate(() => window.__reg.esperarCalmo(6000, 80)).catch(() => null);

async function abrir(perfil, largura, rota) {
  const ctx = await nav.createBrowserContext();
  const page = await ctx.newPage();
  const v = { ctx, page, erros: [], pedidos: [] }, estado = novoEstado();
  await page.setViewport({ width: largura, height: Number(process.env.ALTURA) || 800, isMobile: largura < 700, hasTouch: largura < 700 });
  page.on("pageerror", (e) => v.erros.push(String(e.message)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) v.erros.push(m.text()); });
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = new URL(req.url()), p = u.pathname;
    let r = null;
    if (p.startsWith("/api/saidas-do-rol")) {
      const corpo = req.postData() ? JSON.parse(req.postData()) : null;
      v.pedidos.push({ metodo: req.method(), p: p.replace("/api/saidas-do-rol", ""), q: u.search, corpo });
      if (p.endsWith("/pedir")) r = { corpo: { sucesso: true, dia: HOJE, aviso: "EMAIL", saidas: [{ saidaId: 9, membroId: 1208, nome: "Maria José Cardoso", papel: "a sua", situacao: "membro em comunhão", protocolo: "CARTA-2026-0287" }] } };
      else if (p.endsWith("/pedidas")) r = { corpo: { sucesso: true, hoje: HOJE, mes: "2026-11", itens: PEDIDAS } };
      else if (p.endsWith("/falecimento")) r = { corpo: { sucesso: true, falecimentoId: 31, viuvez: null } };
      else if (p.includes("/previa-falecimento/")) r = { corpo: { sucesso: true, ...PREVIA_FALECIMENTO } };
      else if (p.includes("/falecido/")) r = { corpo: { sucesso: true, ...FALECIDO } };
      else if (p.includes("/guardado/")) { const f = [...GUARDADOS, APAGADO].find((x) => p.endsWith(`/${x.pessoa.membroId}`)); r = { corpo: f ? { sucesso: true, ...f } : { sucesso: false, mensagem: "Matrícula não encontrada." } }; }
      else if (p.endsWith("/guardados")) r = { corpo: { sucesso: true, hoje: HOJE, area: perfil === "area" ? "Área 2" : null, total: 61, pagina: Number(u.searchParams.get("pagina")), porPagina: 50,
        itens: GUARDADOS.filter((x) => perfil !== "local" || x.congregacao === "Vila Nova").map(({ pessoa, ...x }) => ({ ...x, membroId: pessoa.membroId, nome: pessoa.nome })) } };
      else if (p.includes("/previa/")) r = { corpo: { sucesso: true, ...PREVIA } };
      else if (p.includes("/carta/")) r = u.searchParams.get("formato") === "pdf" ? { texto: "%PDF-1.4", tipo: "application/pdf" } : { corpo: { sucesso: true, ...CARTA } };
      else r = { corpo: { sucesso: true, hoje: HOJE, mes: u.searchParams.get("mes") || "2026-11", ...LISTAS[perfil] } };
    } else if (p === "/api/pre-cadastros") r = { corpo: { sucesso: true, total: u.searchParams.get("caixa") === "fila" ? 1 : 0, itens: u.searchParams.get("caixa") === "fila" ? [NA_FILA] : [] } };
    else if (/^\/api\/pre-cadastros\/\d+\/volta$/.test(p)) {
      const x = VOLTAS[p.split("/")[3]], corpo = req.postData() ? JSON.parse(req.postData()) : null;
      v.pedidos.push({ metodo: req.method(), p: p.replace("/api", ""), q: u.search, corpo });
      // o primeiro "Confirmar" da volta 73 encontra o cadastro mudado
      if (req.method() !== "POST") r = { corpo: { sucesso: true, volta: x } };
      else if (x.preCadastroId === 73) r = { status: 409, corpo: { sucesso: false, mensagem: "Este cadastro mudou. Confira de novo." } };
      else r = { corpo: { sucesso: true, matricula: x.pessoa.membroId, mensagem: "Carlos Moreira voltou ao rol com a mesma matrícula: 2317.", filhos: [] } };
    } else if (p === "/api/transferencias") r = { corpo: { sucesso: true, itens: [], total: 0, congregacoes: [{ congregacaoId: 8, nome: "Monte Sião", areaNome: "Área 2" }, { congregacaoId: 9, nome: "Cidade Jardim", areaNome: "Área 2" }] } };
    else if (p === "/api/estrutura/vagos") r = { corpo: { sucesso: true, ...vagosDe(perfil) } };
    // a Estrutura tem a prova dela: aqui basta saber que o "Preencher ›" chega à ficha da congregação certa
    else if (p.startsWith("/api/estrutura/")) { v.pedidos.push({ metodo: req.method(), p: p.replace("/api", ""), q: u.search });
      r = p.endsWith("/inicio") ? { corpo: { sucesso: true, hoje: HOJE, nivel: "local", escopo: "Congregação Vila Nova", congregacoes: [{ id: 7, nome: "Vila Nova" }], areas: [] } }
        : { corpo: { sucesso: false, mensagem: "Fora desta prova." }, status: 404 }; }
    else if (p === "/api/anexos") { v.pedidos.push({ metodo: req.method(), p: "/anexos", q: u.search, corpo: req.postData() ? JSON.parse(req.postData()) : null }); r = { corpo: { sucesso: true } }; }
    else if (p.startsWith("/api/")) r = responder(estado, req.method(), u, null);
    if (!r) return req.continue();
    return req.respond({ status: r.status || 200, contentType: r.tipo || "application/json; charset=utf-8", headers: { "Cache-Control": "no-store" }, body: r.texto !== undefined ? r.texto : JSON.stringify(r.corpo) });
  });
  const [authNome, permissoes, authNivel, authGeral] = PERFIS[perfil];
  await page.evaluateOnNewDocument(instrumento, { modelo });
  await page.evaluateOnNewDocument((x) => {
    localStorage.setItem("ieadespaTema", "claro"); localStorage.setItem("primeiroAcessoVisto", "1");
    for (const k in x) sessionStorage.setItem(k, x[k]);
  }, { authToken: `tok-${perfil}-simulado`, authNome, authPermissoes: JSON.stringify(permissoes), authMatricula: "700004", authNivel, authGeral });
  await page.goto(`${srv.url}/index.html`, { waitUntil: "load" });
  await calmo(page);
  await page.evaluate(() => entrarModulo("membresia"));
  await calmo(page);
  await page.evaluate((r) => abrirMembrosCasca(r), rota);
  await calmo(page); await pausa(400); await calmo(page);
  return v;
}
const texto = (page) => page.evaluate(() => (document.getElementById("membrosRaiz") || document.body).innerText.replace(/\s+/g, " "));
async function clicar(page, comeco) {
  const achou = await page.evaluate((c) => {
    // a tela primeiro: o menu também tem "Abandono"
    const b = [...document.querySelectorAll("#membrosRaiz button"), ...document.querySelectorAll(".modmenu button, aside button, nav button")].find((x) => x.offsetParent !== null && (x.textContent || "").replace(/\s+/g, " ").trim().startsWith(c));
    if (b) b.click();
    return !!b;
  }, comeco);
  await calmo(page); await pausa(250); await calmo(page);
  return achou;
}
async function conferir(v, rot, nome, largura, tem, naoTem = []) {
  const t = await texto(v.page);
  for (const x of tem) ok(t.includes(x), `${rot}: "${x.slice(0, 70)}"`, t);
  for (const x of naoTem) ok(!t.includes(x), `${rot}: sem "${x}"`, t);
  const m = await v.page.evaluate(() => ({ lado: document.documentElement.scrollWidth - innerWidth,
    fora: [...document.querySelectorAll("#membrosRaiz *")].filter((e) => e.offsetParent && !e.closest(".pilulas-topo, .encolhido, svg, .oculto") && e.getBoundingClientRect().width > 2 && e.getBoundingClientRect().right > innerWidth + 1).map((e) => `${e.tagName}.${e.className}`).slice(0, 4),
    toque: innerWidth < 700 ? [...document.querySelectorAll("#membrosRaiz .tela button")].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 36).map((e) => e.textContent.trim().slice(0, 30)) : [] }));
  ok(m.lado <= 1 && !m.fora.length, `${rot}: nada rola nem vaza para o lado`, m);
  ok(!m.toque.length, `${rot}: os botões com altura de toque`, m.toque);
  ok(!v.erros.length, `${rot}: nenhum erro de script`, v.erros);
  if (FOTOS) await v.page.screenshot({ path: path.join(FOTOS, `saidas-${nome}-${largura}.png`), fullPage: false });
}
async function com(perfil, largura, rota, rot, fn) {
  let v;
  try { v = await abrir(perfil, largura, rota); await fn(v); } catch (e) { total++; falhas++; console.log(`  ✗ ${rot}: ERRO no roteiro: ${e && e.message}`); } finally { if (v) await v.ctx.close(); }
}

async function prova(largura) {
  const cel = largura < 700, L = `${largura} px`;
  await com("local", largura, { tela: "saidas" }, `${L} local`, async (v) => {
    await conferir(v, `${L} local`, "local", largura, cel
      ? ["Hoje: o Carlos Moreira saiu com carta, com os 2 filhos; a Ana Paula Moreira saiu com carta. 2 cargos ficaram vagos.", "saídas · nov", "cargos vagos", "carta pelo aplicativo · 25/11", "Carta ›", "Pedir a carta por alguém"]
      : ["Saídas de Vila Nova", "pelo aplicativo, na hora; aqui você acompanha · 25/11/2026", "Hoje, 25/11: o Carlos Moreira saiu com carta, levando os filhos Beatriz e Lucas; a Ana Paula Moreira saiu com carta.",
        "Os cargos de tesoureiro de Vila Nova e professor dos Jovens (EBD) ficaram vagos.", "7 saídas em novembro", "2 cargos vagos", "com os 2 filhos menores", "junto com o pai", "15 anos", "a ficha fica por 1 ano",
        "Ficaram vagos", "Ver os cargos vagos ›", "Registrar um falecimento", "Pedir a carta por alguém"], ["Desligamentos"]);
    ok(await clicar(v.page, "Carta ›"), `${L} local: a carta abre`);
    await conferir(v, `${L} carta`, "carta", largura, cel ? ["Baixar", "Compartilhar", "CARTA DE MUDANÇA", "Belém - PA"]
      : ["CARTA DE MUDANÇA", "Pedida por", "Débora Lima, secretaria de Vila Nova", "25/11/2026, às 10:12", "CARTA-2026-0287 · código M3D-8R2", "Imprimir de novo", "Baixar o PDF", "O que a carta leva", "diz no rodapé quem pediu"]);
  });
  await com("area", largura, { tela: "saidas" }, `${L} área`, async (v) => {
    await conferir(v, `${L} área`, "area", largura, ["9", "pelo aplicativo", "pela secretaria", "Como saiu: todas", "As 3 da Área 2", "Novembro de 2026", "Sílvia Matos", "Gérson Lima", "Pedir a carta por alguém"]
      .concat(cel ? ["pela secretaria · Vila Nova · 12/11"] : ["Saídas da Área 2", "a área acompanha as 3 congregações; ninguém confirma · 25/11/2026", "+ 2 filhos menores", "sem carta"]), ["Beatriz Moreira"]);
    await clicar(v.page, "Como saiu: todas"); await clicar(v.page, "Abandono");
    const t = await texto(v.page);
    ok(t.includes("Gérson Lima") && !t.includes("Sílvia Matos"), `${L} área: o filtro do jeito`, t);
    await clicar(v.page, "Novembro de 2026"); await clicar(v.page, "Outubro de 2026");
    ok(v.pedidos.some((p) => p.q === "?mes=2026-10"), `${L} área: o mês vai ao servidor`, v.pedidos);
  });
  await com("geral", largura, { tela: "saidas" }, `${L} Geral`, async (v) => {
    await conferir(v, `${L} Geral`, "geral", largura, ["27", "Área 1", "Área 2", "Cartas pedidas pela secretaria", "Ver quem pediu ›", "O abandono é o único caso em que alguém confirma"]
      .concat(cel ? ["11 pelo aplicativo · 2 pela secretaria · 1 abandono"] : ["Saídas da Igreja toda", "ninguém confirma: a Geral acompanha por área · 25/11/2026", "Falecimento"]));
    ok(await clicar(v.page, "Ver quem pediu"), `${L} Geral: abre quem pediu`);
    await conferir(v, `${L} quem pediu`, "pedidas", largura, ["Sebastião Freitas", "Osvaldo Brito", "Pedir a carta por alguém"].concat(cel
      ? ["Canaã dos Carajás - PA · Elias Prado", "sem e-mail"] : ["em novembro · a congregação, a área ou a Geral pediu", "Elias Prado · Área 2", "25/11 15:40", "sem e-mail na ficha", "Sem prova, mas com trilha"]));
  });
  await com("local", largura, { tela: "pedirPorAlguem", membroId: null }, `${L} pedir`, async (v) => {
    const { page } = v;
    await page.type('#membrosRaiz input[type="search"]', "Maria");
    await pausa(400); await calmo(page); await pausa(200);
    await page.evaluate(() => document.querySelector("#membrosRaiz .busca li button").click());
    await calmo(page); await pausa(300);
    await conferir(v, `${L} pedir`, "pedir", largura, ["Maria José Cardoso", "matrícula 1.208 · 79 anos · Senhoras · não usa o aplicativo", "Ela pediu pessoalmente, aqui na secretaria", "não precisa de papel nem de prova",
      "Para qual cidade ela vai?", "Ela sai do rol de membros de Vila Nova hoje, 25/11/2026", "Não tinha cargo: nada fica vago", "Ela recebe um aviso no e-mail da ficha", "Pedir a carta e imprimir"].concat(cel
      ? ["Fica registrado: Débora Lima, 25/11/2026, às"] : ["para quem não sabe usar o aplicativo · Congregação Vila Nova · ela veio à secretaria · 25/11/2026", "membro em comunhão", "Quem pediu", "fica registrado sozinho",
        "Débora Lima, secretaria de Vila Nova", "Filhos menores que saem junto: nenhum.", "A partir de 25/12/2026, os dados começam a ser apagados, sozinhos; com 1 ano, ficam só o nome e a matrícula", "Ela leva a carta impressa, com o histórico"]));
    await page.type("#cidade-da-carta", "Lugar que não existe");
    await clicar(page, "Pedir a carta e imprimir");
    ok(!v.pedidos.some((p) => p.metodo === "POST") && (await texto(page)).includes("Escolha a cidade e o estado da lista"), `${L} pedir: a cidade fora da lista não pede`);
    await page.evaluate(() => { const c = document.getElementById("cidade-da-carta"); c.value = ""; });
    await page.type("#cidade-da-carta", "belem - pa");
    await pausa(200);
    await clicar(page, "Pedir a carta e imprimir");
    await pausa(400); await calmo(page);
    const post = v.pedidos.filter((p) => p.metodo === "POST");
    ok(post.length === 1 && JSON.stringify(post[0].corpo) === JSON.stringify({ membroId: 1208, destino: "Belém - PA", filhos: [] }), `${L} pedir: um pedido só, com a cidade certa`, post);
    ok(v.pedidos.some((p) => p.p === "/carta/9" && p.q === "?formato=pdf"), `${L} pedir: o PDF para imprimir`, v.pedidos);
    ok((await texto(page)).includes("CARTA DE MUDANÇA"), `${L} pedir: a carta abre`);
    ok(!v.erros.length, `${L} pedir: nenhum erro de script`, v.erros);
  });
  await com("sover", largura, { tela: "saidas" }, `${L} só vê`, async (v) => {
    const t = await texto(v.page);
    ok(t.includes("Carlos Moreira") && !t.includes("Pedir a carta por alguém") && !t.includes("Registrar um falecimento"), `${L} só vê: a lista, sem os botões de agir`, t);
    ok(!t.includes("Carta ›") && !t.includes("o que fica guardado") && !(await clicar(v.page, "Carlos Moreira")), `${L} só vê: nem a carta nem o que fica guardado`, t);
  });
  await com("local", largura, { tela: "saidas" }, `${L} falecimento`, async (v) => {
    const { page } = v;
    ok(await clicar(page, "Registrar um falecimento"), `${L} falecimento: abre das Saídas`);
    await page.type('#membrosRaiz input[type="search"]', "Maria");
    await pausa(400); await calmo(page); await pausa(200);
    await page.evaluate(() => document.querySelector("#membrosRaiz .busca li button").click());
    await calmo(page); await pausa(300);
    await conferir(v, `${L} falecimento`, "falecimento", largura, ["José Ribeiro", "matrícula 1.044 · 81 anos · Varões", "Data do falecimento", "Quem informou", "Certidão de óbito · não é obrigatória", "Anexar, só se a família entregar",
      "A ficha fica inteira por 1 ano; depois ficam só o nome e a matrícula", "Sai das contagens de membros e do grupo dos Varões", "A carteirinha deixa de valer", "Fica vago na hora: vice-dirigente de Vila Nova",
      "A Zélia Ribeiro (nº 1.045) era casada com o José. Passar o estado civil dela para viúva?", "Sim, passar", "Agora não", "Confirmar o falecimento"].concat(cel ? [] : ["Registrar um falecimento", "Congregação Vila Nova · 25/11/2026",
      "A data e quem informou bastam; a certidão é opcional, porque a família nem sempre entrega.", "o sistema faz sozinho, ao confirmar", "a família não recebe mensagem automática", "Entra na linha do tempo da ficha: “Falecimento”"]));
    await clicar(page, "Confirmar o falecimento");
    ok(!v.pedidos.some((p) => p.metodo === "POST") && (await texto(page)).includes("Informe a data do falecimento."), `${L} falecimento: sem a data não registra`);
    await page.evaluate(() => { const c = document.querySelector('#membrosRaiz input[type="date"]'); c.value = "2026-11-18"; c.dispatchEvent(new Event("input", { bubbles: true })); });
    await clicar(page, "Confirmar o falecimento");
    ok(!v.pedidos.some((p) => p.metodo === "POST") && (await texto(page)).includes("Informe quem avisou do falecimento."), `${L} falecimento: sem quem informou não registra`);
    await page.type('#membrosRaiz input[placeholder="O nome e o parentesco"]', "Zélia Ribeiro (esposa)");
    await page.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(["%PDF-1.4"], "certidao.pdf", { type: "application/pdf" }));
      const c = document.querySelector('#membrosRaiz input[type="file"]'); c.files = d.files; c.dispatchEvent(new Event("change", { bubbles: true })); });
    await pausa(200);
    await clicar(page, "Sim, passar");
    if (FOTOS) await page.screenshot({ path: path.join(FOTOS, `saidas-falecimento-cheio-${largura}.png`), fullPage: false });
    await clicar(page, "Confirmar o falecimento");
    await pausa(300); await calmo(page);
    const post = v.pedidos.filter((p) => p.metodo === "POST");
    ok(post.length === 2 && JSON.stringify(post[0].corpo) === JSON.stringify({ membroId: 1044, data: "2026-11-18", informadoPor: "Zélia Ribeiro (esposa)", viuvez: true }), `${L} falecimento: um registro só, com a viuvez`, post);
    ok(post[1] && post[1].corpo.tabela === "Falecimentos" && post[1].corpo.registroId === 31 && post[1].corpo.nomeArquivo === "certidao.pdf", `${L} falecimento: a certidão vai ao registro`, post);
    await conferir(v, `${L} a ficha guardada`, "falecido", largura, ["José Ribeiro", "matrícula 1.044 · Vila Nova · faleceu em 18/11/2026, aos 81 anos", "A linha do tempo", "Consagrado a presbítero", "A ficha fica inteira até 19/11/2027. Depois se apaga sozinha, e ficam só o nome e a matrícula, na lista do rol.", "a Zélia (viúva), 4 filhos, 9 netos",
      "Zélia Ribeiro (esposa), em 19/11/2026"].concat(cel ? [] : ["A ficha de quem faleceu", "fica inteira até 19/11/2027 · Congregação Vila Nova · 25/11/2026"]), ["memória da igreja"]);
  });
  await com("local", largura, { tela: "saidas" }, `${L} o nome de quem faleceu`, async (v) => {
    ok(await clicar(v.page, "José Ribeiro"), `${L} o nome de quem faleceu é um botão`);
    ok((await texto(v.page)).includes("A linha do tempo"), `${L} o nome de quem faleceu abre a ficha guardada`);
  });
  await com("sover", largura, { tela: "falecido", id: 1044 }, `${L} só vê a ficha guardada`, async (v) => {
    const t = await texto(v.page);
    ok(t.includes("José Ribeiro") && !t.includes("Anexar, só se a família entregar"), `${L} só vê a ficha guardada, sem anexar`, t);
  });
  // ---------- o que fica guardado (r29-guardado) ----------
  await com("local", largura, { tela: "saidas" }, `${L} guardado`, async (v) => {
    ok(await clicar(v.page, "Carlos Moreira"), `${L} guardado: o nome abre`);
    await conferir(v, `${L} guardado`, "guardado", largura, ["Carlos Moreira", "A saída", "30 dias", "1 ano", "Depois de 1 ano", "25/12/2026", "25/11/2027", "A ficha inteira, só para consulta", "Função e consagração", "Escalas", "Telefone, e-mail e endereço",
      "A família", "CPF e nascimento", "Batismo e casamento", "Cargos que ocupou", "Linha do tempo, EBD e cursos", "Data da saída", "O resto da ficha", "Nome", "Matrícula", "só o nome e a matrícula", "Abrir a carta ›",
      cel ? "Na tesouraria" : "Na tesouraria, fora da ficha", "a lei manda guardar 5 anos", "de 2019 a 2026", "só a tesouraria vê", "em 01/01/2032"].concat(cel
      ? ["Até 25/12/2026 a ficha está inteira: se ele voltar, encontra tudo, menos os cargos."] : ["O que fica guardado de quem saiu", "a ficha do Carlos Moreira · Vila Nova · 25/11/2026", "matrícula 2.001 · saiu em 25/11/2026 com carta, com os 2 filhos",
        "fora do rol desde 25/11/2026", "a primeira parte é apagada", "todo o resto é apagado", "porque a lista do rol de membros precisa deles", "Hoje, a ficha está inteira, só para consulta. Até 25/12/2026, se ele voltar, encontra tudo, menos os cargos (que ficaram vagos).",
        "O apagamento começa sozinho: ninguém precisa mandar."]), ["para sempre", "Admissão", "Regimento"]);
    ok(await clicar(v.page, "Abrir a carta") && (await texto(v.page)).includes("CARTA DE MUDANÇA"), `${L} guardado: a carta abre daqui`);
  });
  await com("area", largura, { tela: "saidas" }, `${L} quem saiu`, async (v) => {
    ok(await clicar(v.page, "Quem saiu e o que fica guardado"), `${L} quem saiu: abre das Saídas`);
    await conferir(v, `${L} quem saiu`, "quem-saiu", largura, ["Carlos Moreira", "em 25/12", "espera o recurso", "venceu em 14/11", "1 de 2 · 61 pessoas"].concat(cel ? ["O apagamento é sozinho: em 30 dias e em 1 ano. Depois ficam só o nome e a matrícula. A área só acompanha.", "Vila Nova · saiu em 25/11/2026", "feito em 03/10"]
      : ["Quem saiu da Área 2", "o apagamento é sozinho: em 30 dias e em 1 ano; depois ficam só o nome e a matrícula, porque a lista do rol precisa deles · 25/11/2026", "Saiu em", "em 25/11/2027", "feito em 03/10", "em 03/09/2027", "venceu em 01/11/2026"]), ["para sempre", "Paulo Henrique Rocha"]);
    await clicar(v.page, "Mais antigas");
    ok(v.pedidos.some((p) => p.p === "/guardados" && p.q === "?pagina=2"), `${L} quem saiu: a página vai ao servidor`, v.pedidos);
    await clicar(v.page, "Valter Nunes");
    const t = await texto(v.page);
    ok(t.includes("A primeira parte já foi apagada. Até 03/09/2027, se ele voltar, ainda encontra o resto da ficha. Depois, ficam só o nome e a matrícula.") && t.includes("feito em 03/10/2026") && !t.includes("Abrir a carta"), `${L} quem saiu: depois dos 30 dias`, t);
  });
  await com("geral", largura, { tela: "guardado", id: 3977 }, `${L} depois de 1 ano`, async (v) => conferir(v, `${L} depois de 1 ano`, "guardado-depois", largura, ["O que ficou", "Paulo Henrique Rocha", "3.977",
    "Ficam só os dois, porque a lista do rol de membros precisa deles. Se a pessoa voltar, recebe a mesma matrícula.", cel ? "Na tesouraria" : "Na tesouraria, fora da ficha", "a lei manda guardar 5 anos", "de 2015 a 2024", "só a tesouraria vê", "em 01/01/2030",
    "O que já foi apagado", "CPF e nascimento", "Batismo e casamento", "Cargos que ocupou", "A carta e a data da saída"].concat(cel ? [] : ["Quem saiu há mais de 1 ano", "Paulo Henrique Rocha · a ficha já foi apagada · 25/11/2026"]), ["para sempre", "Bela Vista", "2024-"]));
  await com("area", largura, { tela: "guardado", id: 903 }, `${L} venceu`, async (v) => ok((await texto(v.page)).includes("O prazo de 30 dias já passou, mas a ficha ainda está inteira: nada foi apagado. O sistema tenta de novo todo dia. Se ele voltar, encontra tudo, menos os cargos.")
    && (await texto(v.page)).includes("venceu em 14/11/2026"), `${L} o prazo passou e nada foi apagado: a tela diz`, await texto(v.page)));
  await com("area", largura, { tela: "guardado", id: 904 }, `${L} venceu 1 ano`, async (v) => ok((await texto(v.page)).includes("O prazo de 1 ano já passou, mas o resto da ficha ainda não saiu: o sistema tenta de novo todo dia."), `${L} o prazo de 1 ano passou: a tela diz`, await texto(v.page)));
  await com("area", largura, { tela: "guardado", id: 900 }, `${L} recurso`, async (v) => ok((await texto(v.page)).includes("O recurso ainda espera resposta: até lá, nada é apagado."), `${L} o recurso sem resposta: nada se apaga`));
  await com("local", largura, { tela: "guardado", id: 1 }, `${L} fora`, async (v) => ok((await texto(v.page)).includes("Matrícula não encontrada."), `${L} guardado de quem não alcança`));
  // ---------- a volta (r31-volta e r29-volta) ----------
  await com("local", largura, { tela: "fila" }, `${L} volta`, async (v) => {
    await clicar(v.page, "Carlos Moreira");
    ok((await texto(v.page)).includes("É uma volta: Carlos Moreira (matrícula 2317, Vila Nova) saiu do rol."), `${L} volta: a fila diz`, await texto(v.page));
    ok(await clicar(v.page, "Ver a volta"), `${L} volta: abre da fila`);
    await conferir(v, `${L} volta`, "volta30", largura, ["Como ele volta", "2.317, a mesma de antes", "membro em comunhão", "05/12/2026, a data nova", "Reconciliação", "nenhum: não voltam", "passa de novo", "Os filhos que saíram com ele", "Beatriz Moreira",
      "filha · 15 anos · congregada", "Lucas Moreira", "filho · 8 anos · congregado", "Voltam junto, se ele marcar.", "Confirmar a volta"].concat(cel ? ["O sistema reconheceu: é o Carlos Moreira, que saiu há 10 dias. A ficha ainda está inteira."]
      : ["Uma volta dentro dos 30 dias", "Congregação Vila Nova · chegou pelo “Quero me cadastrar” · 05/12/2026", "Não é ele", "fora do rol há 10 dias", "matrícula 2.317 · 48 anos · saiu em 25/11/2026 com carta", "A ficha dele",
        "O sistema reconheceu: este cadastro do site é do Carlos Moreira, matrícula 2.317, que saiu em 25/11/2026 com carta. Faz 10 dias: a ficha ainda está inteira.", "Estava guardado: volta tudo, como era", "Não voltam: ele perdeu na saída", "Tesoureiro",
        "Quem sai perde os cargos. Para ter um cargo de novo, ele faz o caminho inteiro, como qualquer membro (o protocolo da função)."]));
    await v.page.evaluate(() => [...document.querySelectorAll("#membrosRaiz label.pessoa")].find((x) => x.textContent.includes("Lucas")).click());
    await clicar(v.page, "Confirmar a volta");
    const post = v.pedidos.filter((p) => p.metodo === "POST");
    ok(post.length === 1 && JSON.stringify(post[0].corpo) === JSON.stringify({ versao: "9001", filhos: [30641] }), `${L} volta: um pedido só, com a filha marcada e a versão lida`, post);
    ok(!(await texto(v.page)).includes("Confirmar a volta") && !v.erros.length, `${L} volta: abre a ficha, sem erro`, v.erros);
  });
  await com("geral", largura, { tela: "volta", id: 72 }, `${L} volta depois de anos`, async (v) => conferir(v, `${L} volta depois de anos`, "volta-anos", largura, ["3.402, a mesma de antes", "ficha a completar", "Confirmar a volta"].concat(cel ? ["Pode ser uma volta: o nome é o mesmo de Marcos Antunes, matrícula 3.402, que saiu há mais de 1 ano. Confira com a pessoa."]
    : ["Uma volta depois de 1 ano", "Pode ser uma volta: este cadastro do site tem o mesmo nome de Marcos Antunes, matrícula 3.402, que saiu há mais de 1 ano. Só o nome e a matrícula ficaram: confira com a pessoa antes de confirmar.",
      "Não é a mesma pessoa", "Estava na lista do rol", "Veio agora, do cadastro do site", "Preencher de novo: foi apagado com o tempo", "Batismo", "Casamento", "CPF", "O resto da ficha"]), ["Os filhos que", "não voltam", "para sempre"]));
  await com("local", largura, { tela: "volta", id: 73 }, `${L} volta que mudou`, async (v) => {
    await clicar(v.page, "Confirmar a volta");
    const t = await texto(v.page);
    ok(t.includes("Este cadastro mudou. Confira de novo.") && t.includes("Confirmar a volta") && v.pedidos.filter((p) => p.metodo === "GET" && p.p.endsWith("/volta")).length === 2, `${L} volta: o cadastro mudou, a tela lê de novo e diz`, t);
  });
  await com("geral", largura, { tela: "volta", id: 74 }, `${L} volta de congregação fechada`, async (v) => {
    const posts = () => v.pedidos.filter((p) => p.metodo === "POST" && p.p.endsWith("/volta"));
    await conferir(v, `${L} volta de congregação fechada`, "volta-fechada", largura, ["A congregação fechou: escolha outra.", "Escolha a congregação", "Confirmar a volta"]);
    const foto = async (nome) => { if (!FOTOS) return;
      await v.page.evaluate(() => [...document.querySelectorAll("#membrosRaiz button")].find((b) => b.textContent.includes("Confirmar a volta")).scrollIntoView({ block: "center" }));
      await v.page.screenshot({ path: path.join(FOTOS, `saidas-volta-fechada-${nome}-${largura}.png`) }); };
    await clicar(v.page, "Confirmar a volta");
    const RECADO = "A congregação deste cadastro fechou. Escolha outra congregação.";
    ok(!posts().length && (await texto(v.page)).includes(RECADO), `${L} volta de congregação fechada: sem escolher, nada se envia, e o recado aparece`, posts());
    await foto("recado");
    await clicar(v.page, "Escolha a congregação");
    ok(await v.page.evaluate(() => { const o = [...document.querySelectorAll("#membrosRaiz [role=option], #membrosRaiz li button")].find((x) => x.textContent.includes("Cidade Jardim")); if (o) (o.querySelector("button") || o).click(); return !!o; }), `${L} volta de congregação fechada: a lista traz as abertas`);
    await calmo(v.page);
    ok(!(await texto(v.page)).includes(RECADO), `${L} volta de congregação fechada: escolhida, o recado some`);
    await foto("escolhida");
    await clicar(v.page, "Confirmar a volta");
    ok(JSON.stringify(posts().map((p) => p.corpo)) === JSON.stringify([{ versao: "9001", filhos: [30641, 30642], congregacaoId: 9 }]), `${L} volta de congregação fechada: vai com a escolhida`, posts());
  });
  const nota = cel ? "Preencher abre o cargo na Estrutura" : "Preencher abre o cargo na Estrutura, onde ficam cadastrados a diretoria e os cargos.";
  await com("local", largura, { tela: "cargosVagos" }, `${L} vagos local`, async (v) => {
    await conferir(v, `${L} vagos local`, "vagos-local", largura, ["Cargos vagos", "1º tesoureiro de Vila Nova", "desde 25/11", "2º secretário de Vila Nova", "ainda sem ninguém", "Preencher ›", nota, "Quem saiu e voltar não recebe o cargo de volta"]
      .concat(cel ? [] : ["Cargos vagos de Vila Nova", "quem sai deixa o cargo vago na hora; a diretoria da congregação, o dirigente preenche · 25/11/2026"]), ["Carlos Moreira", "Monte Sião"]);
    ok(await clicar(v.page, "Preencher ›"), `${L} vagos local: preencher`);
    await pausa(300);
    ok(v.pedidos.some((p) => p.p === "/estrutura/congregacoes/7"), `${L} vagos local: preencher vai à congregação certa`, v.pedidos);
    ok(await v.page.evaluate(() => moduloAtual === "territorio"), `${L} vagos local: preencher abre a Estrutura`);
    ok(!v.erros.length, `${L} vagos local: nenhum erro ao abrir a Estrutura`, v.erros);
  });
  await com("area", largura, { tela: "cargosVagos" }, `${L} vagos área`, async (v) => conferir(v, `${L} vagos área`, "vagos-area", largura, ["Os que você preenche", "Secretário da Área 2", "Dirigente de Monte Sião", "desde 02/11",
    "dirigente, desde 02/11 (você ou a Geral põe)", "1º tesoureiro, desde 25/11", "Cidade Jardim", nota].concat(cel ? [] : ["Cargos vagos da Área 2", "As congregações da área", "O mais antigo", "a área acompanha."]), ["Gérson Lima", "Nilza Costa", "Boa Esperança"]));
  await com("geral", largura, { tela: "cargosVagos" }, `${L} vagos Geral`, async (v) => conferir(v, `${L} vagos Geral`, "vagos-geral", largura, ["Os que a Geral pode preencher", "2º tesoureiro geral", "Dirigente de Monte Sião (Área 2)",
    "desde 02/11 · Gérson Lima deixou o cargo", "O dirigente que falta, a Geral ou o pastor da área põe, direto.", nota].concat(cel ? ["4 vagos · 0 há mais de 30 dias", "1 vago · 1 há mais de 30 dias"]
    : ["Cargos vagos da Igreja toda", "Por área (os das congregações e das áreas)", "Há mais de 30 dias"])));
}

(async () => {
  srv = await criarServidor({ raiz: RAIZ, csp: true, permissoes: modelo.permissoes });
  nav = await puppeteer.launch({ executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "prova-saidas-")), args: ["--disable-gpu", "--no-first-run"] });
  try { for (const l of (process.env.LARGURAS || "1280,360,390,412").split(",").map(Number)) await prova(l); } finally { await nav.close(); await srv.fechar(); }
  console.log(`\nprova-saidas (as saídas na secretaria, #78): ${total - falhas}/${total} casos ok${falhas ? ` — ${falhas} FALHA(S)` : ""}`);
  process.exitCode = falhas ? 1 : 0;
})();
