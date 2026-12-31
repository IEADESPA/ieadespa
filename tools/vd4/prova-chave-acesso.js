// prova-chave-acesso.js — no navegador de verdade (Edge sem tela), a regra da issue #320 (29/12/2026): A SENHA SEMPRE ENTRA e sempre confirma; a chave de
// acesso é um atalho que só se chama quando a pessoa toca no botão dela. Roda contra o sistema local (servidor-local.js), com as rotas e o banco de verdade.
//   A) o APARELHO EMPRESTADO, sem autenticador nenhum, no notebook e no celular, com a pessoa da Geral que fez a chave noutro aparelho: entra, vê o aviso do
//      aparelho novo, faz um ato que pede confirmação (só com a senha, mesmo depois de tocar na chave sem querer), sai e entra de novo. O navegador só é
//      chamado para a chave no toque do botão: nunca na entrada (era o QR Code sem saída);
//   B) o Conselho Fiscal e o membro, no mesmo aparelho;
//   C) quem QUER a chave: cadastra em Meu Perfil, com um autenticador virtual, e confirma um ato com ela; num segundo aparelho, sem a chave, entra
//      igual, só com a senha.
// Uso: node prova-chave-acesso.js [--base http://localhost:4280]   (FOTOS=<pasta> guarda as telas; NAVEGADOR = o caminho do Chrome ou do Edge)
// Contra a homologação (o fluxo "Sistema - prova em navegador"; --base <endereço>) roda só a parte C, com a pessoa fictícia da Geral (--matricula 900013).
const fs = require("fs"), path = require("path");
const puppeteer = require(process.env.PUPPETEER_CORE || path.join(__dirname, "..", "csp-e2e", "node_modules", "puppeteer-core"));
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://localhost:4280").replace(/\/+$/, "");
const LOCAL = /^http:\/\/localhost\b/.test(BASE);
const NAVEGADOR = process.env.NAVEGADOR || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const SENHA = process.env.SENHA_PROVA || (LOCAL ? "Jabuticabeira da prova local" : process.env.SEED_SENHA || "Homolog@2026");
const DA_CHAVE = Number(arg("matricula", LOCAL ? 5051002 : 900013));
const FOTOS = process.env.FOTOS || "";
if (FOTOS) fs.mkdirSync(FOTOS, { recursive: true });
const checks = [];
const ok = (c, nome, det) => { checks.push(!!c); console.log(`${c ? "OK   " : "FALHA"} ${nome}${c || det === undefined ? "" : ` — ${JSON.stringify(det).slice(0, 300)}`}`); };
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const LARGURAS = { notebook: { width: 1366, height: 768 }, celular: { width: 390, height: 800, isMobile: true, hasTouch: true } };

async function abrirAparelho(nav, qual) {
  const ctx = await nav.createBrowserContext();   // um aparelho novo: sem cookie nem nada guardado
  const page = await ctx.newPage();
  await page.setViewport(LARGURAS[qual]);
  if (qual === "celular") await page.setUserAgent("Mozilla/5.0 (Linux; Android 15; Pixel) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36");
  const erros = []; page.on("pageerror", (e) => erros.push(String(e.message)));
  // conta cada vez que a página chama a chave (navigator.credentials): na entrada, tem de ser zero
  await page.evaluateOnNewDocument(() => {
    window.__chave = { get: 0, create: 0 };
    for (const f of ["get", "create"]) { const original = navigator.credentials[f].bind(navigator.credentials); navigator.credentials[f] = (...a) => { window.__chave[f] += 1; return original(...a); }; }
  });
  const T = {
    page, ctx, erros,
    foto: (nome) => (FOTOS ? page.screenshot({ path: path.join(FOTOS, `${qual}-${nome}.png`) }) : null),
    abrir: async () => { await page.goto(BASE + "/", { waitUntil: "networkidle2", timeout: 90000 }); await pausa(600); },
    estado: () => page.evaluate(() => ({ token: !!sessionStorage.getItem("authToken"), painel: getComputedStyle(document.querySelector("#cxPainelConteudo")).display !== "none", msg: document.querySelector("#resultadoLogin").textContent.trim(), chave: window.__chave })),
    entrar: async (matricula, senha = SENHA) => {
      await page.waitForSelector("#matriculaPainel", { visible: true, timeout: 30000 });
      await page.$eval("#matriculaPainel", (el) => { el.value = ""; }); await page.$eval("#senhaPainel", (el) => { el.value = ""; });
      await page.type("#matriculaPainel", String(matricula)); await page.type("#senhaPainel", senha); await page.keyboard.press("Enter");
      await page.waitForFunction(() => { const m = document.querySelector("#resultadoLogin").textContent.trim(); return sessionStorage.getItem("authToken") || (m && !/^Entrando/.test(m)); }, { timeout: 40000 }).catch(() => {});
      await pausa(1200);
      return T.estado();
    },
    // o aparelho lembrado abre sozinho, sem valer como confirmação (o mesmo que passar dos 10 minutos)
    reabrir: async () => { await page.evaluate(() => sessionStorage.clear()); await T.abrir(); await page.waitForFunction(() => sessionStorage.getItem("authToken") && getComputedStyle(document.querySelector("#cxPainelConteudo")).display !== "none", { timeout: 20000 }).catch(() => {}); await pausa(1500); },
    api: (rota) => page.evaluate(async (r) => (await fetch(r, { headers: { "x-auth-token": sessionStorage.getItem("authToken") } })).json(), rota),
    seguranca: async () => { await page.evaluate(() => mostrarSubAbaMeupainel("seguranca")); await page.waitForFunction(() => /Remover|Nenhuma chave|Cadastrar/.test(document.querySelector("#resultadoChavesAcesso").textContent), { timeout: 20000 }).catch(async () => { throw new Error("Meu Perfil > Segurança não abriu: " + JSON.stringify(await page.evaluate(() => [document.querySelector("#resultadoChavesAcesso").textContent, document.querySelector("#tituloModulo").textContent, !!sessionStorage.getItem("authToken")]))); }); await page.evaluate(() => document.querySelector("#resultadoChavesAcesso").scrollIntoView({ block: "center" })); },
    tocar: (seletor) => page.$eval(seletor, (el) => el.click()),
    sair: async () => { await page.evaluate(() => sairDoPainel()); await pausa(1200); await T.abrir(); }
  };
  return T;
}
const avisosDe = async (t) => { const d = await t.api("/api/notificacoes?status=abertas"); return (Array.isArray(d) ? d : d.notificacoes || d.itens || []).filter((n) => /aparelho novo/.test(n.titulo || "")); };

(async () => {
  const nav = await puppeteer.launch({ executablePath: NAVEGADOR, headless: true, args: ["--disable-gpu", "--no-first-run", "--disable-dev-shm-usage", "--no-sandbox", "--lang=pt-BR"], timeout: 90000 });
  try {
    for (const [qual, matricula] of LOCAL ? [["notebook", 5051001], ["celular", 5051004]] : []) {
      console.log(`== A. o aparelho emprestado, no ${qual}, sem autenticador ==`);
      const t = await abrirAparelho(nav, qual);
      await t.abrir();
      const errada = await t.entrar(matricula, "esta nao e a senha");
      ok(!errada.token && /incorret/i.test(errada.msg), "a senha errada não entra", errada);
      const e = await t.entrar(matricula);
      await t.foto("1-entrou");
      ok(e.token && e.painel && !e.chave.get && !e.chave.create, "a Geral com a chave noutro aparelho: a senha entra direto, e o navegador não é chamado para a chave", e);
      if (!e.token) { await t.ctx.close(); continue; }
      const av = await avisosDe(t);
      ok(av.length === 1 && av[0].mensagem.includes(qual === "celular" ? "celular Android" : "computador"), "o sino traz o aviso do aparelho novo, com o tipo dele", av);
      await t.page.evaluate(() => { const b = document.querySelector("#btnSino, [data-on-click='alternarPainelNotificacoes'], .sino-notificacoes"); if (b) b.click(); }); await pausa(900); await t.foto("2-aviso");
      await t.reabrir();
      const r = await t.estado();
      ok(r.token && !r.chave.get, "aberto de novo, o aparelho lembrado entra sozinho, sem chamar a chave", r);
      // o ato que pede confirmação: tirar a chave antiga, em Meu Perfil
      await t.seguranca(); await t.foto("3-seguranca");
      ok(await t.page.$eval("#resultadoChavesAcesso", (el) => /Celular de casa/.test(el.textContent)), "a chave antiga continua dela, na lista de Meu Perfil");
      await t.tocar("#resultadoChavesAcesso .btn-link-perigo"); await t.page.waitForSelector("#modalConfirmar", { visible: true }); await t.tocar("#modalConfirmar");
      await t.page.waitForSelector("#modalSenha", { visible: true, timeout: 20000 });
      await t.page.waitForFunction(() => !document.querySelector("#modalUsarChave").hidden, { timeout: 10000 }).catch(() => {});
      const j = await t.page.evaluate(() => ({ foco: document.activeElement.id, botao: !document.querySelector("#modalUsarChave").hidden, chamadas: window.__chave.get }));
      await t.foto("4-confirmacao");
      ok(j.foco === "modalSenha" && j.botao && j.chamadas === 0, "a janela abre no campo da senha; a chave é só um botão, e o navegador não foi chamado", j);
      await t.tocar("#modalUsarChave"); await pausa(2500);
      const k = await t.page.evaluate(() => ({ aberta: !!document.querySelector("#modalSenha") && !document.querySelector("#modalOverlay").classList.contains("escondido"), chamadas: window.__chave.get, aviso: document.querySelector("#modalChaveAviso").textContent }));
      await t.foto("5-chave-tocada");
      ok(k.aberta && k.chamadas === 1, "tocou na chave que não está aqui: a janela continua aberta, com o campo da senha", k);
      await t.page.type("#modalSenha", SENHA); await t.page.keyboard.press("Enter");
      await t.page.waitForFunction(() => /Nenhuma chave/.test(document.querySelector("#resultadoChavesAcesso").textContent), { timeout: 20000 }).catch(() => {});
      await t.foto("6-ato-feito");
      ok((await t.api("/api/chaves-acesso")).chaves.length === 0, "com a senha, o ato foi feito");
      await t.sair();
      ok(!(await t.estado()).token, "Sair esquece o aparelho");
      const e2 = await t.entrar(matricula);
      ok(e2.token && !e2.chave.get && (await avisosDe(t)).length === 1, "entra de novo com a senha; o aparelho já é conhecido, sem outro aviso", e2);
      ok(!t.erros.length, "nenhum erro na página", t.erros);
      await t.ctx.close();
    }

    if (LOCAL) console.log("== B. o Conselho Fiscal e o membro, no celular ==");
    for (const [rotulo, matricula] of LOCAL ? [["o Conselho Fiscal, sem chave", 5051002], ["o membro", 5051003]] : []) {
      const t = await abrirAparelho(nav, "celular");
      await t.abrir(); const e = await t.entrar(matricula);
      ok(e.token && !e.chave.get && !e.chave.create && !t.erros.length, `${rotulo}: a senha entra direto`, [e, t.erros]);
      await t.ctx.close();
    }

    console.log("== C. quem quer a chave (autenticador virtual) ==");
    const t = await abrirAparelho(nav, "notebook");
    const cdp = await t.page.createCDPSession();
    await cdp.send("WebAuthn.enable");
    const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    await t.abrir(); await t.entrar(DA_CHAVE); await t.seguranca();
    await t.tocar("#resultadoChavesAcesso .btn-confirmar"); await t.page.waitForSelector("#modalTexto", { visible: true }); await t.page.type("#modalTexto", "Notebook da prova"); await t.tocar("#modalConfirmar");
    await t.page.waitForFunction(() => /Notebook da prova/.test(document.querySelector("#resultadoChavesAcesso").textContent), { timeout: 20000 }).catch(() => {});
    ok((await t.api("/api/chaves-acesso")).chaves.length === 1 && (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials.length === 1, "cadastra a chave deste aparelho, em Meu Perfil");
    const outro = await abrirAparelho(nav, "celular");
    await outro.abrir(); const e0 = await outro.entrar(DA_CHAVE);
    ok(e0.token && !e0.chave.get && !e0.chave.create, "com a chave feita ali, entra noutro aparelho só com a senha", e0);
    await outro.ctx.close();
    await t.reabrir(); await t.seguranca();
    await t.tocar("#resultadoChavesAcesso .btn-link-perigo"); await t.page.waitForSelector("#modalConfirmar", { visible: true }); await t.tocar("#modalConfirmar");
    await t.page.waitForFunction(() => { const b = document.querySelector("#modalUsarChave"); return b && !b.hidden; }, { timeout: 20000 });
    await t.tocar("#modalUsarChave");
    await t.page.waitForFunction(() => /Nenhuma chave/.test(document.querySelector("#resultadoChavesAcesso").textContent), { timeout: 20000 }).catch(() => {});
    const fim = await t.api("/api/chaves-acesso");
    ok(fim.chaves.length === 0 && fim.fator.via === "CHAVE", "confirma o ato com a chave, sem digitar a senha", fim);
    await t.sair(); const e3 = await t.entrar(DA_CHAVE);
    ok(e3.token && !e3.chave.get, "e a entrada continua sendo a senha", e3);
    ok(!t.erros.length, "nenhum erro na página", t.erros);
  } finally { await nav.close(); }
  const falhas = checks.filter((c) => !c).length;
  console.log(`\n${checks.length - falhas}/${checks.length} verificações OK em ${BASE}`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error("erro do roteiro:", e); process.exit(2); });
