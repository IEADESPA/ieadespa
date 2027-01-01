// worker.js — um processo = uma conexão própria. Espera o instante T0 e faz UMA chamada ao handler real, imprimindo { status, body }. Uso: node -r ./shim-mssql.js worker.js '<json>'
// `handler`: setores | vistorias | menores | escalas | habilitacao (as rotas HTTP); ou `funcao: { modulo: "ministerioMenoresDb", nome, args }` para chamar direto uma função de banco (a rotina diária).
// o relógio do roteiro (relogio.js, a issue #152): com E2E_RELOGIO_DESVIO no ambiente, a corrida anda no mesmo dia que ele, e o T0 é o mesmo
require("./relogio");
const L = require("./lib");
const { chamar, sessao, GERAL, LIDER, PIN, API, path, obterPool } = L;
const spec = JSON.parse(process.argv[2]);
const handlers = { setores: "GestaoSetoresTecnicos/index.js", vistorias: "GestaoVistoriasAntecedentes/index.js", menores: "GestaoMinisterioMenores/index.js", escalas: "GestaoEscalas/index.js", habilitacao: "GestaoHabilitacaoVoluntarios/index.js", protecao: "GestaoProtecaoMenores/index.js", ajuda: "ProtecaoAjuda/index.js", verificador: "ProtecaoVerificador/index.js", checkin: "GestaoCheckinInfantil/index.js", consentimento: "GestaoConsentimentoMenor/index.js", agendador: "NotificacoesAgendador/index.js", cuidado: "GestaoCuidadoPastoral/index.js",
  // Trava 7-C (decisões de 23/10/2026): o fornecedor ligado à matrícula e a saída com os avisos do voluntário (e2e-46)
  fornecedores: "GestaoFornecedores/index.js", saidas: "GestaoSaidas/index.js",
  // FASE 10, Financeiro (e2e-200): os blocos de recibo
  finBlocos: "FinBlocos/index.js",
  // FASE 10, Financeiro, incremento 3 (e2e-204): o lançamento
  finLancamentos: "FinLancamentos/index.js",
  // FASE 10, Financeiro, incremento 4 (e2e-206): o dízimo digital (ligar o Pix à folha)
  finDizimoDigital: "FinDizimoDigital/index.js",
  // FASE 10, Financeiro, parte 5 (e2e-207): o repasse (mandar e aceitar)
  finRepasses: "FinRepasses/index.js",
  // FASE 10, Financeiro, parte 6 (e2e-208): o caixa único (a espécie vira Pix)
  finCaixa: "FinCaixa/index.js",
  // FASE 10, Financeiro, parte 7 (e2e-209): os saldos de abertura (lançar e votar)
  finCentrosCusto: "FinCentrosCusto/index.js",
  // FASE 10, Financeiro, parte 8 (e2e-213): o rateio (ratear e estornar)
  finRateio: "FinRateio/index.js",
  finTesouro: "FinTesouro/index.js",
  // as despesas pela rota, com a nota e o comprovante (e2e-354)
  finDespesas: "FinDespesas/index.js",
  // a trava do último administrador dentro da transação (e2e-153, revisão de fora de 26/11/2026)
  medidas: "GestaoMedidasCautelares/index.js",
  // o login novo (e2e-500, issue #120): a entrada e o "crie a sua senha", rotas sem sessão (spec.publica)
  entrar: "AuthEntrar/index.js", criarSenha: "AuthCriarSenha/index.js",
  // a Estrutura (e2e-435): os dois "Confirmar" do 2º que passa a 1º ao mesmo tempo (spec.id é o mandato)
  estrutura: "Estrutura/index.js",
  // a transferência no mesmo instante da posse (e2e-2812)
  transferencias: "GestaoTransferencias/index.js",
  // a posse na Estrutura e a cadeira em Órgãos no mesmo instante (e2e-226b)
  assentos: "GestaoAssentos/index.js",
  // o termo de posse (e2e-436): dois "Salvar o modelo" ao mesmo tempo com o mesmo cargo
  termos: "EstruturaTermos/index.js",
  // a Carta de Recomendação (e2e-103, #241): os pedidos juntos da mesma pessoa
  minhasCartas: "SolicitarCarta/index.js",
  // a saída do rol pela secretaria (e2e-106, #78): dois pedidos juntos da mesma pessoa
  saidasDoRol: "SaidasDoRol/index.js",
  // o abandono (e2e-111, #78): dois pedidos juntos, dois registros da mesma reunião
  abandono: "Abandono/index.js",
  // a volta de quem saiu (e2e-113, #78): dois "Confirmar a volta" juntos, e a volta contra o apagamento
  preCadastros: "PreCadastros/index.js",
  // o departamento reativado ao mesmo tempo, com o centro de custo (e2e-212, #313): spec.catalogo
  catalogos: "GestaoCatalogos/index.js" };
(async () => {
  const pool = await obterPool();                      // a ponte já está de pé e conectada
  const espera = () => spec.t0 - Date.now();
  if (spec.funcao) {
    const mod = require(path.join(API, "shared", spec.funcao.modulo + ".js"));
    if (espera() > 0) await new Promise((r) => setTimeout(r, espera()));
    const resultado = await mod[spec.funcao.nome](pool, ...(spec.funcao.args || [{}]));
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ status: 200, resultado }) + "\n");
    L.shimEncerrar();
    return;
  }
  // a saída sobe a nota fiscal: no LocalDB o Blob não existe, então o armazenamento é de mentira (o mesmo do e2e-43)
  if (spec.handler === "saidas") { const st = require(path.join(API, "shared/storage.js")); st.salvarDocumento = async () => `https://blob.e2e/documentos/doc-${process.pid}-${Date.now()}`; st.urlDocumentoComSas = (u) => u; }
  // o caixa sobe a foto do comprovante: no LocalDB o Blob não existe (o mesmo armazém de mentira do e2e-208)
  // o saldo de abertura sobe o comprovante: o mesmo armazém de mentira do e2e-209
  if (spec.handler === "finCentrosCusto" || spec.handler === "finTesouro") { const st = require(path.join(API, "shared/storage.js")); st.salvarComprovanteAbertura = async () => `abr-${Date.now()}-w${process.pid}`; st.salvarComprovanteCentro = async () => `ccm-${Date.now()}-w${process.pid}`; st.excluirDocumento = async () => true; }
  if (spec.handler === "finDespesas") { const st = require(path.join(API, "shared/storage.js")); st.salvarNotaDespesa = async () => `dsn-${Date.now()}-w${process.pid}`; st.salvarComprovanteDespesa = async () => `dsc-${Date.now()}-w${process.pid}`; st.excluirDocumento = async () => true; }
  if (spec.handler === "finCaixa") { const st = require(path.join(API, "shared/storage.js")); st.salvarComprovanteCaixa = async () => `cxa-${Date.now()}-w${process.pid}`; st.excluirDocumento = async () => true; }
  const h = require(path.join(API, handlers[spec.handler]));
  // rotina agendada (segredo no cabeçalho, context.log chamável) e rota pública (sem token)
  if (spec.rotina || spec.publica) {
    if (espera() > 0) await new Promise((r) => setTimeout(r, espera()));
    const ctx = { bindingData: {}, log: Object.assign(() => { }, { error() { }, info() { }, warn() { }, verbose() { } }) };
    await h(ctx, { method: "POST", query: {}, body: spec.corpo || {}, headers: spec.headers || {} });
    const res = ctx.res || { status: 0, body: null };
    process.stdout.write("@@RESULTADO@@" + JSON.stringify({ status: res.status, mensagem: res.body && res.body.mensagem, body: res.body && res.body.sucesso !== undefined ? { sucesso: res.body.sucesso } : null }) + "\n");
    L.shimEncerrar();
    return;
  }
  const t = spec.token;
  const token = t.tipo === "SESSAO" ? sessao(t.membroId, t.dados) : t.tipo === "PIN" ? PIN(t.membroId) : t.tipo === "GERAL" ? GERAL(t.membroId, t.permissoes) : LIDER(t.membroId, t.permissoes, t.escopo, t.nivel);
  if (espera() > 0) await new Promise((r) => setTimeout(r, espera()));
  const r = await chamar(h, { acao: spec.acao, id: spec.id, catalogo: spec.catalogo, metodo: spec.metodo || "POST", token, corpo: spec.corpo, headers: spec.headers || {} });
  // `flags`: os indicadores que as corridas do check-in conferem (código errado, travada, divergente...), sem o resto da resposta (nunca o código).
  const flags = {}; for (const k of ["codigoErrado", "travada", "divergente", "aguardaLideranca", "retirada", "aprovada", "negada", "jaEstava", "termoMudou"]) if (r.body && r.body[k] !== undefined) flags[k] = r.body[k];
  process.stdout.write("@@RESULTADO@@" + JSON.stringify({ status: r.status, mensagem: r.body && r.body.mensagem, flags, body: r.body && r.body.sucesso !== undefined ? { sucesso: r.body.sucesso } : null }) + "\n");
  L.shimEncerrar();
})().catch((e) => { process.stdout.write("@@RESULTADO@@" + JSON.stringify({ status: 0, erro: String(e && e.message) }) + "\n"); try { L.shimEncerrar(); } catch { } process.exit(0); });
