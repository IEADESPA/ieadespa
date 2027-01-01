// prova-carta-qr.js — issue #78, fatia 2 (22/12/2026): a página PÚBLICA que o QR da carta de mudança abre (app/carta.html, no endereço /carta; rodada 31, "A
// página que o QR abre"). Abre a página de verdade no Edge sem tela (sempre com --disable-gpu), com a CSP final, no notebook (1280 px) e no celular (360, 390
// e 412 px). As respostas saem da regra de verdade (api/shared/cartaConferencia.js) sobre uma carta de mentira. Prova, em cada situação: os textos do desenho
// (os do notebook e os do celular), nada rolando para o lado, nenhum erro de script, e que depois do apagamento não há nome nenhum na tela.
// Rodar (pelo PowerShell; pelo Bash o Edge sem tela não abre neste notebook):
//   node tools/front-membros/prova-carta-qr.js   (PUPPETEER_CORE = a pasta do puppeteer-core; EDGE = o navegador; FOTOS=<pasta>; LISTA=1 mostra cada caso)
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const EQUIP = path.join(__dirname, "..", "csp-e2e");
const puppeteer = require(process.env.PUPPETEER_CORE || path.join(EQUIP, "node_modules", "puppeteer-core"));
const { criarServidor } = require(path.join(EQUIP, "servidor.js"));
const saida = require("../../api/shared/saidaMembro.js");
const { lerPedido, conferirCarta } = require("../../api/shared/cartaConferencia.js");
const RAIZ = path.join(__dirname, "..", "..", "app");
const CSP = JSON.parse(fs.readFileSync(path.join(RAIZ, "staticwebapp.config.json"), "utf8")).globalHeaders["Content-Security-Policy"].replace("; upgrade-insecure-requests", "");
const EDGE = process.env.EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const FOTOS = process.env.FOTOS || "";
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });

let total = 0, falhas = 0;
const ok = (c, d, det) => {
  total++;
  if (!c) { falhas++; console.log(`  ✗ ${d}${det !== undefined ? ` — ${JSON.stringify(det).slice(0, 600)}` : ""}`); }
  else if (process.env.LISTA) console.log(`  ✓ ${d}`);
};

// a carta do desenho (nomes inventados)
const cargo = (nome, inicio, fim, ativo) => ({ nome, grau: 1, inicio, fim, ativo });
const CONTEUDO = {
  v: 1, documento: "CARTA_MUDANCA", protocolo: "CARTA-2026-0318", codigo: "K7P-4M2", emitidaEm: "2026-11-25", tratamento: "o irmão", destino: "Marabá - PA",
  pessoa: { nome: "Carlos Moreira", matricula: 2317, sexo: "M", menor: false }, situacao: { codigo: "COMUNHAO", membro: true, texto: "em Comunhão" },
  congregacao: "Vila Nova", area: "Área 2", pedido: { como: "PROPRIO" }, junto: null,
  historico: {
    chegada: { data: "2009-03-12", forma: "BATISMO" }, batismoAguas: { data: "2009-03-12" }, batismoEspirito: { data: "2010-09-20" },
    consagracoes: [{ nome: "Auxiliar", data: "2014-04-16" }, { nome: "Diácono", data: "2017-12-10" }],
    cargos: [cargo("Secretário da Mocidade", "2012-02-01", "2015-12-31", false), cargo("Professor dos Jovens", "2016-02-01", "2026-11-25", true),
      cargo("Tesoureiro de Vila Nova", "2021-01-10", "2026-11-25", true)]
  },
  curto: { funcao: { nome: "Diácono", data: "2017-12-10" }, cargos: [cargo("Tesoureiro de Vila Nova", "2021-01-10", "2026-11-25", true)] }
};
const SAL = "0123456789abcdef0123456789abcdef";
const IMPRESSAO = saida.impressaoDigital(CONTEUDO, SAL), SELO = saida.seloDoQr(IMPRESSAO);
const LINHA = { Protocolo: CONTEUDO.protocolo, CodigoCurto: "K7P4M2", Sal: SAL, ImpressaoDigital: IMPRESSAO, Conteudo: JSON.stringify(CONTEUDO), DiaSaida: "2026-11-25",
  VoltouEm: null, Congregacao: "Vila Nova", Area: "Área 2" };

async function responder(query, hoje) {
  const pedido = lerPedido(query);
  const achou = pedido && (pedido.codigo ? pedido.codigo === LINHA.CodigoCurto : pedido.protocolo === LINHA.Protocolo);
  const req = { input: () => req, query: async () => ({ recordset: achou ? [hoje >= "2027-02-01" ? { ...LINHA, Conteudo: null } : LINHA] : [] }) };
  const r = pedido && await conferirCarta({ request: () => req }, new Proxy({}, { get: () => () => undefined }), pedido, hoje);
  return r ? { status: 200, corpo: { sucesso: true, ...r } } : { status: 404, corpo: { sucesso: false, situacao: "NAO_ENCONTRADA" } };
}

const doQr = (s = SELO, p = LINHA.Protocolo) => `/carta?p=${p}&s=${s}`;
const NOMES = /Carlos|Moreira|2\.317|Marabá|Tesoureiro/i;
// [nome, endereço, hoje, o código a digitar, os textos do notebook, os textos do celular, o que não pode aparecer]
const CASOS = [
  ["antes", doQr(), "2026-12-02", null,
    ["Esta carta é verdadeira", "A impressão digital confere com a carta guardada em 25/11/2026. Confira se os dados abaixo são os mesmos do papel.", "Os dados da carta",
      "25/11/2026, a pedido do próprio membro", "Carlos Moreira", "2.317", "Congregação Vila Nova · Área 2", "Marabá - PA", "Comunhão", "O histórico da carta", "12/03/2009, por batismo",
      "nas águas em 12/03/2009", "no Espírito Santo em 20/09/2010", "auxiliar em 16/04/2014", "diácono em 10/12/2017", "secretário da Mocidade, de 2012 a 2015",
      "professor dos Jovens, de 2016 a 2026", "tesoureiro de Vila Nova, de 2021 a 2026", "Se algo no papel estiver diferente destes dados, a carta foi alterada: não a aceite.",
      "Até 25/12/2026 a página mostra os dados da carta. Depois, eles são apagados, e a página diz só se a carta é verdadeira, até 1 ano depois da saída."],
    ["Esta carta é verdadeira", "Confira se os dados são os mesmos do papel.", "Carlos Moreira", "Marabá - PA", "Comunhão", "águas em 2009 · Espírito Santo em 2010",
      "auxiliar em 2014 · diácono em 2017", "secretário da Mocidade, 2012 a 2015", "tesoureiro de Vila Nova, 2021 a 2026", "Algo diferente no papel? A carta foi alterada: não a aceite.",
      "Até 25/12/2026. Depois, os dados são apagados."], null],
  ["depois", doQr(), "2027-02-01", null,
    ["Esta carta é verdadeira", "O protocolo existe, e a impressão digital deste QR é a da carta guardada no dia da emissão.", "O que ainda dá para conferir", "CARTA-2026-0318",
      "secretaria de Vila Nova · Área 2", "Os dados da pessoa já foram apagados, como manda a lei de proteção de dados. Por isso a página não mostra mais o nome nem o histórico: confira esses dados no papel.",
      "O que esta página confere", "O protocolo existe e foi emitido pela IEADESPA", "A impressão digital do QR é a da carta guardada no dia: o QR não foi trocado",
      "Os dados da pessoa não aparecem mais: saíram com o apagamento, 30 dias depois da saída", "Precisa confirmar com a igreja? Fale com a Secretaria Geral da IEADESPA, com o protocolo da carta."],
    ["Esta carta é verdadeira", "O protocolo e a impressão digital conferem.", "O que ainda dá para conferir", "secretaria de Vila Nova · Área 2",
      "Os dados da pessoa já foram apagados, como manda a lei. Confira o nome e o histórico no papel.", "Precisa confirmar com a igreja? Fale com a Secretaria Geral da IEADESPA, com o protocolo da carta."], NOMES],
  ["vencida", doQr(), "2027-01-10", null,
    ["Esta carta é verdadeira", "Os dados da pessoa já não aparecem aqui, como manda a lei de proteção de dados.", "Os dados da pessoa não aparecem mais: a página só os mostra enquanto a carta vale"],
    ["Esta carta é verdadeira", "Os dados da pessoa já não aparecem aqui, como manda a lei. Confira o nome e o histórico no papel."], NOMES],
  ["codigo", "/carta", "2026-12-02", "K7P4M9",
    ["Conferir sem a câmera", "Digite o código que está no rodapé do documento, ao lado do QR.", "Código do documento",
      "Nenhum documento tem o código K7P-4M9. Confira as letras e os números no rodapé do papel.", "O código tem 3 letras ou números, um traço e mais 3, como K7P-4M2."],
    ["Conferir sem a câmera", "Código do documento", "Nenhum documento tem esse código. Confira no rodapé.", "O código tem 3 letras ou números, um traço e mais 3, como K7P-4M2."], NOMES],
  ["codigo-certo", "/carta", "2026-12-02", "k7p-4m2", ["Esta carta é verdadeira", "Carlos Moreira", "diácono em 10/12/2017"], ["Esta carta é verdadeira", "diácono em 2017"], /auxiliar em|secretário da/],
  ["codigo-curto-demais", "/carta", "2026-12-02", "K7", ["O código tem 6 letras ou números, como K7P-4M2. Confira no rodapé do papel."], ["O código tem 6 letras ou números, como K7P-4M2. Confira no rodapé do papel."], NOMES],
  ["falsa", doQr("f".repeat(32)), "2026-12-02", null,
    ["Esta carta não confere", "O protocolo CARTA-2026-0318 existe, mas a impressão digital deste QR não é a da carta guardada.", "O que fazer",
      "Não aceite a carta: o papel pode ter sido alterado", "Peça à pessoa a carta original, em PDF ou impressa", "Na dúvida, fale com a Secretaria Geral da IEADESPA"],
    ["Esta carta não confere", "A impressão digital deste QR não é a da carta.", "O que fazer", "Não aceite a carta: o papel pode ter sido alterado"], NOMES],
  ["sem-protocolo", doQr(SELO, "CARTA-2026-9999"), "2026-12-02", null, ["Esta carta não confere", "Nenhuma carta guardada tem o protocolo deste QR. As cartas com mais de 1 ano já saíram do sistema: se esta é mais antiga, pergunte à Secretaria Geral da IEADESPA."], ["Esta carta não confere"], NOMES]
];

(async () => {
  const srv = await criarServidor({ raiz: RAIZ, csp: true });
  const nav = await puppeteer.launch({ executablePath: EDGE, headless: true, userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "edge-front-carta-qr-")),
    args: ["--disable-gpu", "--no-first-run", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"] });
  try {
    for (const largura of [1280, 360, 390, 412]) {
      const cel = largura < 700;
      for (const [nome, endereco, hoje, digitar, textosNote, textosCel, proibido] of CASOS) {
        const rot = `${nome} · ${largura} px`;
        const ctx = await nav.createBrowserContext();
        try {
          const page = await ctx.newPage();
          await page.setViewport({ width: largura, height: cel ? 844 : 800, isMobile: cel, hasTouch: cel });
          const erros = [];
          page.on("pageerror", (e) => erros.push(String(e.message)));
          page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) erros.push(m.text()); });
          await page.setRequestInterception(true);
          page.on("request", async (req) => {
            const u = new URL(req.url());
            // /carta: o que o rewrite do staticwebapp.config.json faz
            if (u.pathname === "/carta") return req.respond({ status: 200, contentType: "text/html; charset=utf-8", headers: { "Content-Security-Policy": CSP }, body: fs.readFileSync(path.join(RAIZ, "carta.html"), "utf8") });
            if (u.pathname !== "/api/conferir-carta") return req.continue();
            const r = await responder(Object.fromEntries(u.searchParams), hoje);
            return req.respond({ status: r.status, contentType: "application/json; charset=utf-8", body: JSON.stringify(r.corpo) });
          });
          await page.goto(`${srv.url}${endereco}`, { waitUntil: "networkidle0" });
          if (digitar) {
            await page.type("#codigo", digitar);
            await page.click("#botao");
            await page.waitForFunction(() => document.getElementById("erro").textContent || !document.getElementById("cartaoDados").hidden, { timeout: 5000 });
          }
          const r = await page.evaluate(() => ({ texto: document.body.innerText.replace(/\s+/g, " "), sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            toque: [...document.querySelectorAll("button, input")].filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().height)) }));
          for (const t of cel ? textosCel : textosNote) ok(r.texto.includes(t), `${rot}: "${t.slice(0, 60)}"`, r.texto);
          if (proibido) ok(!proibido.test(r.texto), `${rot}: não mostra o que não pode`, r.texto);
          if (cel && nome === "antes") ok(!r.texto.includes("2.317"), `${rot}: sem a matrícula, como no desenho`);
          ok(r.sobra <= 0, `${rot}: nada rola para o lado`, r.sobra);
          ok(r.toque.every((h) => h >= 44), `${rot}: o campo e o botão com 44 px ou mais`, r.toque);
          ok(erros.length === 0, `${rot}: nenhum erro de script`, erros);
          if (FOTOS) await page.screenshot({ path: path.join(FOTOS, `carta-qr-${nome}-${largura}.png`), fullPage: cel });
        } catch (e) { falhas++; total++; console.log(`  ✗ ${rot}: ERRO no roteiro: ${e && e.message}`); } finally { await ctx.close(); }
      }
    }
  } finally {
    await nav.close();
    await srv.fechar();
  }
  console.log(`\nprova-carta-qr (a página do QR da carta de mudança, #78): ${total - falhas}/${total} casos ok${falhas ? ` — ${falhas} FALHA(S)` : ""}`);
  process.exitCode = falhas ? 1 : 0;
})();
