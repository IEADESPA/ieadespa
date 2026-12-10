// Prova em navegador da CHAVE DE ACESSO (passkey) da Geral no LOGIN NOVO (issue #120, 03/12/2026), com um AUTENTICADOR VIRTUAL
// (protocolo do navegador: WebAuthn.addVirtualAuthenticator) — o navegador cria e usa uma chave de verdade, sem aparelho.
// Roda contra a homologação (massa fictícia; a semeadura zera as chaves dos fictícios a cada deploy). A pessoa é da Geral (padrão: 900013, o
// secretário geral fictício). O que prova:
// 1) a senha certa, sem chave ainda: a entrada pede o cadastro da chave DESTE aparelho; o autenticador cadastra e a sessão abre (fator CHAVE);
// 2) sai e entra de novo: a senha certa abre a etapa da chave e o autenticador confirma sozinho (fator CHAVE);
// 3) a confirmação reforçada pela chave reassina a sessão; sem sessão, 401; bilhete inválido, 401; o código por e-mail acabou (410);
// 4) o aparelho lembrado: a aba fechada e aberta de novo entra SOZINHA, sem pedir a digital (decisão dele, 03/12/2026), com fator NENHUM;
// 5) "Sair" esquece o aparelho: a página aberta de novo mostra a tela de entrar;
// 6) remove a chave (Meu Perfil → Segurança); a próxima entrada pede o cadastro de novo.
// Uso: node tools/vd4/prova-chave-acesso.js [--base <url>] [--matricula 900013]   (NAVEGADOR = caminho do Chrome/Edge; padrão: Edge do Windows)
const path = require("path");
const puppeteer = (() => { try { return require("puppeteer-core"); } catch { return require(path.join(__dirname, "..", "csp-e2e", "node_modules", "puppeteer-core")); } })();
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const NAVEGADOR = process.env.NAVEGADOR || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const BASE = (arg("base", process.env.SISTEMA_URL || "https://white-grass-048208e0f-21.eastus2.6.azurestaticapps.net")).replace(/\/+$/, "");
const MATRICULA = Number(arg("matricula", 900013)), SENHA = process.env.SEED_SENHA || "Homolog@2026";
const checks = [];
const ok = (nome, cond, detalhe = "") => { checks.push(!!cond); console.log(`${cond ? "OK " : "FALHA"} ${nome}${detalhe ? "  — " + detalhe : ""}`); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Abre o navegador com as flags usuais de CI e tenta de novo uma vez (no runner do GitHub o Chrome às vezes não responde
// na primeira abertura: "Timed out ... waiting for the WS endpoint"); na segunda tentativa mostra a saída do próprio navegador.
async function abrirNavegador() {
  const args = ["--no-first-run", "--no-default-browser-check", "--disable-gpu", "--disable-dev-shm-usage", "--no-sandbox", "--lang=pt-BR"];
  let ultimoErro;
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    try {
      return await puppeteer.launch({ executablePath: NAVEGADOR, headless: true, args, timeout: 90000, dumpio: tentativa > 1 });
    } catch (e) {
      ultimoErro = e;
      console.log(`navegador não abriu (tentativa ${tentativa}): ${String(e.message || e).split("\n")[0]}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  throw ultimoErro;
}

(async () => {
  const browser = await abrirNavegador();
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    const erros = []; page.on("pageerror", (e) => erros.push(String(e)));
    const cdp = await page.createCDPSession();
    await cdp.send("WebAuthn.enable");
    const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    ok("autenticador virtual criado", !!authenticatorId);

    const painelAberto = () => page.evaluate(() => !!(document.querySelector("#cxPainelConteudo") && getComputedStyle(document.querySelector("#cxPainelConteudo")).display !== "none" && sessionStorage.getItem("authToken")));
    const estado = () => page.evaluate(() => ({
      entrou: !!(sessionStorage.getItem("authToken") && document.querySelector("#cxPainelConteudo").style.display !== "none"),
      etapaChave: document.querySelector("#cxSegundoFator").style.display === "block",
      cadastrar: document.querySelector("#btnCadastrarPrimeiraChave").style.display !== "none",
      texto: document.querySelector("#segundoFatorTexto").textContent, msg: document.querySelector("#resultadoLogin").textContent
    }));
    const abrir = async () => { await page.goto(BASE + "/", { waitUntil: "networkidle2", timeout: 120000 }); await dormir(2500); };
    const entrar = async () => {
      await page.waitForSelector("#matriculaPainel", { visible: true, timeout: 30000 });
      await page.$eval("#matriculaPainel", (el) => { el.value = ""; });
      await page.type("#matriculaPainel", String(MATRICULA)); await page.type("#senhaPainel", SENHA); await page.keyboard.press("Enter");
      // espera a resposta: a sessão, a etapa da chave ou uma mensagem que NÃO seja o "Entrando…" da espera (na homologação a entrada leva alguns segundos)
      await page.waitForFunction(() => { const m = document.querySelector("#resultadoLogin").textContent.trim();
        return sessionStorage.getItem("authToken") || document.querySelector("#cxSegundoFator").style.display === "block" || (m && !/^Entrando/.test(m)); }, { timeout: 60000 }).catch(() => {});
      // a chave (automática) e a abertura do painel, ou o pedido de cadastrar a chave: na homologação com as funções frias, a 2ª chamada (a chave) passou
      // dos 3 s de antes (a 2ª reconferência, 04/12) — espera até 45 s pelo fim da entrada, não por um tempo fixo
      await page.waitForFunction(() => (sessionStorage.getItem("authToken") && document.querySelector("#cxPainelConteudo").style.display !== "none")
        || (document.querySelector("#cxSegundoFator").style.display === "block" && document.querySelector("#btnCadastrarPrimeiraChave").style.display !== "none"),
      { timeout: 45000 }).catch(() => {});
      await dormir(500);
      return estado();
    };
    const minhasChaves = async () => page.evaluate(async () => { const r = await fetch("/api/chaves-acesso", { headers: { "x-auth-token": sessionStorage.getItem("authToken") } }); return r.json(); });

    // 1) a primeira entrada: o cadastro da chave na hora
    await abrir();
    const e1 = await entrar();
    ok("1) senha certa da Geral sem chave: a entrada pede o cadastro da chave deste aparelho", e1.etapaChave && e1.cadastrar && !e1.entrou, JSON.stringify(e1).slice(0, 200));
    await page.evaluate(() => cadastrarPrimeiraChaveAcao());
    await page.waitForFunction(() => !!sessionStorage.getItem("authToken"), { timeout: 60000 }).catch(() => {});
    await dormir(2500);
    let s = await minhasChaves();
    ok("   cadastrada, a sessão abre com fator CHAVE e uma chave", await painelAberto() && s.sucesso && s.fator && s.fator.via === "CHAVE" && Array.isArray(s.chaves) && s.chaves.length === 1, JSON.stringify(s).slice(0, 200));
    ok("   o autenticador virtual guardou a credencial", (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials.length === 1);

    // 3) a confirmação reforçada (antes do 2, com a sessão desta entrada)
    const antes = await page.evaluate(() => sessionStorage.getItem("authToken"));
    const confirmou = await page.evaluate(async () => { const r = await confirmarFatorAgora("CHAVE"); return { ok: r, token: sessionStorage.getItem("authToken") }; });
    ok("3) confirmação reforçada pela chave: sessão reassinada", confirmou.ok === true && confirmou.token && confirmou.token !== antes);
    const semSessao = await page.evaluate(async () => (await fetch("/api/chaves-acesso/confirmar/opcoes", { method: "POST" })).status);
    const bilheteRuim = await page.evaluate(async () => (await fetch("/api/auth/segundo-fator/chave/opcoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ bilhete: "F.lixo.lixo" }) })).status);
    const codigo = await page.evaluate(async () => (await fetch("/api/auth/segundo-fator/codigo/enviar", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status);
    ok("   sem sessão: 401; bilhete inválido: 401; o código por e-mail: 410", semSessao === 401 && bilheteRuim === 401 && codigo === 410, `${semSessao} ${bilheteRuim} ${codigo}`);

    // 4) o aparelho lembrado: a aba "fechada" (sem a sessão da aba) entra sozinha, sem pedir a digital
    const credAntes = (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials[0];
    await page.evaluate(() => sessionStorage.clear());
    await abrir();
    s = await minhasChaves().catch(() => ({}));
    const credDepois = (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials[0];
    ok("4) aparelho lembrado: a página aberta de novo entra sozinha, sem a digital (fator NENHUM)", await painelAberto() && s.fator && s.fator.via === "NENHUM"
      && credDepois.signCount === credAntes.signCount, JSON.stringify(s.fator || s).slice(0, 160));

    // 5) Sair esquece o aparelho
    await page.evaluate(() => sairDoPainel());
    await dormir(2000);
    await abrir();
    ok("5) depois de Sair, a página aberta de novo mostra a tela de entrar", !(await painelAberto()) && await page.$eval("#cxLoginPainel", (el) => el.style.display !== "none"));

    // 2) entra de novo: a etapa da chave, automática
    const e2 = await entrar();
    s = await minhasChaves();
    ok("2) senha certa COM chave: o autenticador confirma e a sessão abre (fator CHAVE)", e2.entrou && s.fator && s.fator.via === "CHAVE", JSON.stringify(e2).slice(0, 200));

    // 6) remove a chave; a próxima entrada pede o cadastro de novo
    const chaveId = s.chaves && s.chaves[0] ? s.chaves[0].chaveId : 0;
    await page.evaluate(() => { window.confirmarAcao = async () => true; });
    const remocao = await page.evaluate(async (id) => { await removerChaveAcessoAcao(id); await new Promise((r) => setTimeout(r, 1500)); const r = await fetch("/api/chaves-acesso", { headers: { "x-auth-token": sessionStorage.getItem("authToken") } }); return r.json(); }, chaveId);
    ok("6) chave removida pela tela", remocao.sucesso && Array.isArray(remocao.chaves) && remocao.chaves.length === 0, JSON.stringify(remocao).slice(0, 160));
    await page.evaluate(() => sairDoPainel());
    await dormir(2000);
    await abrir();
    const e3 = await entrar();
    ok("   sem chave de novo: a entrada pede o cadastro (e não abre sem ele)", e3.etapaChave && e3.cadastrar && !e3.entrou, JSON.stringify(e3).slice(0, 200));
    await page.evaluate(() => cancelarSegundoFatorAcao());

    ok("zero erro de JavaScript na página", erros.length === 0, erros.slice(0, 3).join(" | ").slice(0, 200));
    await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
  } finally { await browser.close(); }
  const falhas = checks.filter((c) => !c).length;
  console.log(`\n${checks.length - falhas}/${checks.length} verificações OK em ${BASE}`);
  process.exit(falhas ? 1 : 0);
})().catch((e) => { console.error("erro do roteiro:", e); process.exit(2); });
