// worker.js — um processo = uma conexão própria. Espera o instante T0 e faz UMA chamada ao handler real, imprimindo { status, body }. Uso: node -r ./shim-mssql.js worker.js '<json>'
// `handler`: setores | vistorias | menores | escalas | habilitacao (as rotas HTTP); ou `funcao: { modulo: "ministerioMenoresDb", nome, args }` para chamar direto uma função de banco (a rotina diária).
const L = require("./lib");
const { chamar, GERAL, LIDER, PIN, API, path, obterPool } = L;
const spec = JSON.parse(process.argv[2]);
const handlers = { setores: "GestaoSetoresTecnicos/index.js", vistorias: "GestaoVistoriasAntecedentes/index.js", menores: "GestaoMinisterioMenores/index.js", escalas: "GestaoEscalas/index.js", habilitacao: "GestaoHabilitacaoVoluntarios/index.js", protecao: "GestaoProtecaoMenores/index.js", ajuda: "ProtecaoAjuda/index.js", verificador: "ProtecaoVerificador/index.js", checkin: "GestaoCheckinInfantil/index.js", consentimento: "GestaoConsentimentoMenor/index.js", agendador: "NotificacoesAgendador/index.js", cuidado: "GestaoCuidadoPastoral/index.js",
  // Trava 7-C (decisões de 23/10/2026): o fornecedor ligado à matrícula e a saída com os avisos do voluntário (e2e-46)
  fornecedores: "GestaoFornecedores/index.js", saidas: "GestaoSaidas/index.js",
  // a trava do último administrador dentro da transação (e2e-153, revisão de fora de 26/11/2026)
  medidas: "GestaoMedidasCautelares/index.js",
  // o login novo (e2e-500, issue #120): a entrada e o "crie a sua senha", rotas sem sessão (spec.publica)
  entrar: "AuthEntrar/index.js", criarSenha: "AuthCriarSenha/index.js",
  // a Estrutura (e2e-435): os dois "Confirmar" do 2º que passa a 1º ao mesmo tempo (spec.id é o mandato)
  estrutura: "Estrutura/index.js",
  // o termo de posse (e2e-436): dois "Salvar o modelo" ao mesmo tempo com o mesmo cargo
  termos: "EstruturaTermos/index.js" };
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
  const token = t.tipo === "PIN" ? PIN(t.membroId) : t.tipo === "GERAL" ? GERAL(t.membroId, t.permissoes) : LIDER(t.membroId, t.permissoes, t.escopo, t.nivel);
  if (espera() > 0) await new Promise((r) => setTimeout(r, espera()));
  const r = await chamar(h, { acao: spec.acao, id: spec.id, metodo: spec.metodo || "POST", token, corpo: spec.corpo, headers: spec.headers || {} });
  // `flags`: os indicadores que as corridas do check-in conferem (código errado, travada, divergente...), sem o resto da resposta (nunca o código).
  const flags = {}; for (const k of ["codigoErrado", "travada", "divergente", "aguardaLideranca", "retirada", "aprovada", "negada", "jaEstava", "termoMudou"]) if (r.body && r.body[k] !== undefined) flags[k] = r.body[k];
  process.stdout.write("@@RESULTADO@@" + JSON.stringify({ status: r.status, mensagem: r.body && r.body.mensagem, flags, body: r.body && r.body.sucesso !== undefined ? { sucesso: r.body.sucesso } : null }) + "\n");
  L.shimEncerrar();
})().catch((e) => { process.stdout.write("@@RESULTADO@@" + JSON.stringify({ status: 0, erro: String(e && e.message) }) + "\n"); try { L.shimEncerrar(); } catch { } process.exit(0); });
