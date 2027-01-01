// Varredura de TODAS as rotas HTTP do sistema (cada api/*/function.json): chamada SEM sessão. Toda rota que não está na lista de rotas públicas aprovadas precisa recusar
// com 401 (ou com a recusa própria da rotina agendada). Nasceu de uma lição cara: a matrícula na URL valia como identidade em ~15 rotas "meus dados" e, mesmo depois de
// fechá-las, uma rota de enquetes (que aceitava a matrícula no CORPO) escapou da busca por "handler sem login" porque tinha login em OUTRAS ações. Rota nova que for pública
// por desenho precisa entrar na lista abaixo, com o motivo — é uma decisão consciente, não um esquecimento.
const fs = require("fs");
const path = require("path");

let mockLinhas = [];
jest.mock("../db", () => ({
  getPool: async () => ({ request: () => { const r = { input: () => r, query: async () => ({ recordset: [], rowsAffected: [0] }), batch: async () => ({ recordset: [] }) }; return r; } }),
  sql: new Proxy({}, { get: () => () => undefined })
}));
jest.mock("../auditoria", () => ({ registrarAuditoria: jest.fn(async () => true), sha256: () => "" }));
jest.mock("../storage", () => ({ urlComSas: (u) => u, urlDocumentoComSas: (u) => u, salvarFoto: jest.fn(), salvarDocumento: jest.fn() }));
jest.mock("../notificacaoEmail", () => ({ enviarEmailNotificacao: jest.fn(async () => {}) }));

const RAIZ = path.join(__dirname, "..", "..");

// Rotas que PODEM responder sem sessão, e por quê.
const PUBLICAS = {
  AgendaPublica: "agenda pública da igreja (cultos e eventos)",
  CongregacoesPublico: "lista pública de congregações e dirigentes (site)",
  ConsultarProtocoloOuvidoria: "consulta do próprio protocolo (o código é o segredo)",
  VerificarCertificado: "verificação pública de certificado (o código é o segredo; com limitador)",
  VerificarCredencial: "v8.4: leitura pública do QR da credencial (Regimento Art. 76 §1º; o código é o segredo; só o mínimo — nome, membro/obreiro, congregação, ativa/inativa; com limitador)",
  ConferirCarteirinha: "FASE 10, passo 8: leitura pública do QR fixo da carteirinha (o código é o segredo; só o mínimo — nome, situação calculada agora e, de quem está no rol, a foto; do membro em comunhão, cargo, função, congregação; com limitador)",
  ConferirCarta: "FASE 10, Membros (#78): a página pública que o QR da carta de mudança abre (r31-qr, aprovada): o selo longo do QR ou o código do rodapé é o segredo; só nos 30 dias da carta; limitador por origem, freio por rede e teto por hora no código curto (conferirCarta.test.js)",
  ConferirTermo: "FASE 10, Estrutura F4: a página pública que o QR do termo de posse abre (o código de conferência é o segredo, ~45 bits; só a situação, o protocolo, o nome, o cargo, o mandato e as quatro assinaturas — nunca o CPF, o endereço nem o texto; com limitador)",
  ConferirDocumentoFin: "FASE 10, Financeiro, parte 10 (#127): leitura pública do código do recibo do repasse e da folha do mural (o código é o segredo; só o mínimo — a congregação, o mês, a folha N de M, quantas linhas e as contas do mês, nunca os nomes; com limitador)",
  CompletarCadastro: "FASE 10, as sobras: a própria pessoa completa o pré-cadastro pelo link do e-mail (o código é o segredo, vale 7 dias e uma vez só; só o primeiro nome e o que falta; a resposta não revela se já é da Igreja; com limitador)",
  VerificarContaMembro: "chamada servidor a servidor do site; só devolve um booleano; limitador por origem + chave combinada com o site (CHAVE_SITE_SISTEMA, ver chaveSiteSistema.test.js)",
  AuthEntrar: "login novo (#120): a porta única do membro e da liderança (matrícula + senha própria; limitador, freio da conexão e bloqueio por pessoa; a mesma resposta para quem existe e quem não existe)",
  AuthCriarSenha: "login novo (#120): criar a senha própria, só com o bilhete assinado (5 min, fase \"senha\") que a credencial certa abriu; limitador",
  AuthAcesso: "o acesso por e-mail (#356): só lê de quem é o botão, pelo número sorteado de 32 bytes que veio no e-mail; a mesma resposta para o que não vale; limitador",
  AuthRenovar: "login novo (#120): o aparelho lembrado, só com o cookie HttpOnly/SameSite=Strict de segredo rotativo (shared/aparelhoLembrado.js); limitador",
  LoginSecretaria: "aposentada pelo login novo (#120): responde 410 \"o jeito de entrar mudou\" a qualquer pedido, sem tocar o banco (shared/rotaAposentada.js)",
  SegundoFator: "aposentada (#320, 29/12/2026: a senha basta): responde 410, sem tocar o banco (shared/rotaAposentada.js)",
  LogoutSecretaria: "encerrar a própria sessão",
  MembroEntrar: "aposentada pelo login novo (#120): responde 410, sem tocar o banco (shared/rotaAposentada.js)",
  MembroPin: "aposentada pelo login novo (#120): responde 410, sem tocar o banco (shared/rotaAposentada.js)",
  SolicitarCodigoAcessoMembro: "o \"esqueci a senha\": pedir o código por e-mail (resposta genérica, com limites)",
  ConfirmarCodigoAcessoMembro: "o \"esqueci a senha\": confirmar o código por e-mail; devolve só o bilhete de criar a senha, nunca sessão (com limites)",
  RegistrarPresenca: "check-in da Portaria: matrícula + senha da reunião dita na sala (com limitador)",
  InscricaoPush: "GET devolve só a chave pública VAPID; o resto exige sessão",
  GestaoDocumentos: "GET sem login devolve só os documentos marcados como PÚBLICOS (documentosVisibilidade.test.js); registrar, mudar e apagar exigem sessão",
  GestaoTextoMestre: "GET sem login devolve só a versão vigente do texto mestre (normativo público)",
  CuidadoPastoralSite: "v7.11.1: o mural de oração do site, servidor a servidor; FALHA FECHADA sem a chave combinada CHAVE_SITE_SISTEMA (401), limitador por origem e teto por hora no banco; só guarda o confidencial e o com sinal de risco e devolve só sim/não",
  ComunicacaoSair: "v7.12: o link \"não quero mais receber\" do e-mail de comunicado, sem login por desenho (a saída tem de ser fácil, LGPD art. 8º, § 5º): o link assinado (HMAC, por pessoa e categoria) é a prova; GET só lê, POST grava o não; limitador por origem",
  PreCadastroSite: "v10.1b passo 4: o \"Quero me cadastrar\" do site, servidor a servidor; FALHA FECHADA sem a chave combinada CHAVE_SITE_SISTEMA (401); limitador por origem, 3 por hora por visitante e 200 por hora no total (no banco); resposta sempre igual para um envio válido (nunca revela se o CPF já tem cadastro)",
  ProtecaoAjuda:"v7.8: canal de ajuda da criança e do adolescente — SEM login por desenho (a criança pode não ter conta); só grava um pedido de ajuda, sem perguntas, sem IP guardado; limitador por origem (5/hora) e teto global (40/hora) no banco",
  Saude: "vD.5: 'está no ar?' para o teste de disponibilidade (GitHub Actions a cada 5 min); não toca no banco e só devolve ok + hora"
};
// Rotinas agendadas: protegidas por segredo (x-cron-secret), não por sessão.
const ROTINAS = new Set(["NotificacoesAgendador", "EbdFechamentoAutomatico", "FluxosEscalonador", "AvaliarNotificacoes", "ProtecaoVerificador", "ComunicacaoFila", "EstruturaRotina"]);

function rotas() {
  const saida = [];
  for (const dir of fs.readdirSync(RAIZ)) {
    const fj = path.join(RAIZ, dir, "function.json");
    if (!fs.existsSync(fj) || !fs.existsSync(path.join(RAIZ, dir, "index.js"))) continue;
    const cfg = JSON.parse(fs.readFileSync(fj, "utf8"));
    const gatilho = (cfg.bindings || []).find(b => b.type === "httpTrigger");
    if (!gatilho || gatilho.authLevel !== "anonymous") continue;
    saida.push({ dir, route: gatilho.route || "", metodos: (gatilho.methods || ["get"]).map(m => m.toUpperCase()) });
  }
  return saida;
}
// Parâmetros de rota ({id?}, {acao?}, {sigla?}, {matricula}...): cada rota decide o que fazer conforme a combinação (a Comissões só aceita sigla CCJ/PMO, a Enquetes só conhece
// algumas ações). Por isso a varredura experimenta várias combinações realistas em vez de uma só: a rota é "fechada" se NENHUMA devolve sucesso sem sessão e se ao menos uma
// chega ao 401 (prova de que a porta de sessão existe e está acessível).
// O Azure Functions entrega o segmento numérico da URL como NÚMERO (`/comissoes/1` chega como 1, não "1"): os dois formatos entram, senão um handler que chama .toUpperCase()
// no valor passa no teste e dá 500 em produção (aconteceu em GestaoComissoes).
const VALORES = [undefined, "1", 1, "x", "CCJ", "votar", "responder", "congregacoes"];
function combinacoes(route) {
  // #99 (09/12/2026): o parâmetro pode vir com restrição ({membroId:int?}, {acao:regex(...)?}); o nome é o que vem antes do ":"
  const nomes = [...route.matchAll(/\{\*?([a-zA-Z]+)[^}]*\}/g)].map(m => m[1]);
  let todas = [{}];
  for (const n of nomes) {
    const prox = [];
    for (const base of todas) for (const v of VALORES) prox.push(v === undefined ? base : { ...base, [n]: v });
    todas = prox;
  }
  return todas;
}

const TODAS = rotas();

test("a varredura enxerga as rotas (se vier vazia, o teste não protege nada)", () => {
  expect(TODAS.length).toBeGreaterThan(100);
  for (const nome of Object.keys(PUBLICAS)) expect(TODAS.some(r => r.dir === nome)).toBe(true);      // a lista de públicas não aponta para rota que não existe mais
});

describe.each(TODAS.filter(r => !PUBLICAS[r.dir] && !ROTINAS.has(r.dir)).map(r => [r.dir, r]))("%s sem sessão", (_nome, r) => {
  test.each(r.metodos)("%s: nunca dá sucesso sem sessão, e chega ao 401", async (metodo) => {
    const handler = require(path.join(RAIZ, r.dir, "index.js"));
    const status = new Set();
    for (const ligado of combinacoes(r.route)) {
      const context = { bindingData: ligado, log: { error() {}, info() {}, warn() {}, verbose() {} } };
      await handler(context, { method: metodo, query: {}, body: {}, headers: {} });
      status.add(context.res && context.res.status);
    }
    expect([...status].filter(s => !(s >= 400))).toEqual([]);          // nenhuma combinação devolveu sucesso (ou ficou sem resposta)
    expect(status.has(401)).toBe(true);                                // e a porta de sessão responde
  });
});

describe.each([...ROTINAS].filter(n => TODAS.some(r => r.dir === n)))("rotina agendada %s", (nome) => {
  test("sem o segredo da rotina: 401", async () => {
    const handler = require(path.join(RAIZ, nome, "index.js"));
    const r = TODAS.find(x => x.dir === nome);
    const context = { bindingData: {}, log: { error() {}, info() {}, warn() {}, verbose() {} } };
    await handler(context, { method: r.metodos[0], query: {}, body: {}, headers: {} });
    expect(context.res && context.res.status).toBe(401);
  });
});

describe("as rotas públicas que ainda têm ação protegida", () => {
  test("GestaoDocumentos: registrar, mudar a visibilidade e apagar sem sessão é 401", async () => {
    const handler = require(path.join(RAIZ, "GestaoDocumentos", "index.js"));
    for (const metodo of ["POST", "PUT", "DELETE"]) {
      const context = { bindingData: { id: "1" }, log: { error() {} } };
      await handler(context, { method: metodo, query: {}, body: {}, headers: {} });
      expect(context.res.status).toBe(401);
    }
  });
  test("GestaoTextoMestre: publicar nova versão sem sessão é 401", async () => {
    const handler = require(path.join(RAIZ, "GestaoTextoMestre", "index.js"));
    for (const metodo of ["POST", "PUT"]) {
      const context = { bindingData: { id: "1" }, log: { error() {} } };
      await handler(context, { method: metodo, query: {}, body: {}, headers: {} });
      expect(context.res.status).toBe(401);
    }
  });
  test("InscricaoPush: inscrever/remover sem sessão é 401", async () => {
    const handler = require(path.join(RAIZ, "InscricaoPush", "index.js"));
    for (const metodo of ["POST", "DELETE"]) {
      const context = { bindingData: {}, log: { error() {} } };
      await handler(context, { method: metodo, query: {}, body: {}, headers: {} });
      expect(context.res.status).toBe(401);
    }
  });
});
