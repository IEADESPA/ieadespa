// SaidasDoRol (FASE 10, Membros, missão B, fatia 3, 22/12/2026, #78) — as saídas do rol pela secretaria (r29-saida e r31-pedido): acompanhar, e pedir a carta por
// quem não sabe usar o aplicativo. A saída é a mesma do aplicativo (shared/saidaRol.js); aqui fica registrado quem pediu, sem papel nem prova, e a pessoa recebe
// o aviso no e-mail da ficha.
//
// GET  /api/saidas-do-rol?mes=2026-11                 -> as saídas do mês no escopo (a Geral recebe por área)
// GET  /api/saidas-do-rol/pedidas?mes=2026-11         -> as cartas pedidas pela secretaria: quem pediu, quando e para onde foi o aviso
// GET  /api/saidas-do-rol/previa/{matricula}          -> o que vai acontecer (shared/saidaRol.js::lerPrevia), para quem age
// GET  /api/saidas-do-rol/carta/{saidaId}[?formato=pdf] -> a carta (os textos e o QR, ou o PDF), nos 30 dias
// POST /api/saidas-do-rol/pedir { membroId, destino, filhos } -> a saída na hora, com a carta para imprimir
// GET  /api/saidas-do-rol/previa-falecimento/{matricula} -> o que vai acontecer ao registrar o falecimento, para quem age (r29-falecimento)
// GET  /api/saidas-do-rol/falecido/{matricula}        -> a ficha guardada de quem faleceu
// GET  /api/saidas-do-rol/guardado/{matricula}        -> o que fica guardado de quem saiu e quando cada leva do apagamento acontece, para quem age (r29-guardado)
// GET  /api/saidas-do-rol/guardados?pagina=1          -> quem saiu, no escopo, com as mesmas datas
// POST /api/saidas-do-rol/falecimento { membroId, data, informadoPor, viuvez } -> o registro; a certidão vai depois, por /api/anexos (tabela Falecimentos)
// Permissão "pessoas" (ver, para as listas e a ficha guardada; agir, para a prévia, o pedido e a carta), no escopo de cada um: a congregação, a área ou a Geral. A pessoa de
// fora do escopo e a que não existe dão a mesma resposta. Quem tem cargo de liderança só sai do rol por aqui pela secretaria do nível do cargo ou de cima, com
// a confirmação recente (shared/nivelDoCargo.js); a disciplina de quem está no rol só aparece a quem tem essa permissão sobre a pessoa; a saída que o próprio membro pede (api/MinhaSaida) não passa por essa regra.
const { getPool, sql } = require("../shared/db");
const auth = require("../shared/auth");
const saidaRol = require("../shared/saidaRol");
const depois = require("../shared/saidaRolDepois");
const falecimento = require("../shared/falecimentoDb");
const secretaria = require("../shared/saidasSecretaria");
const guardada = require("../shared/saidaGuardada");
const { cartaParaATela, pdfDaCarta, lerConteudo } = require("../shared/cartaEntrega");
const { conferirSaidaDeLideranca } = require("../shared/nivelDoCargo");
const { veDisciplinaDe } = require("../shared/escadaDb");
const { pessoaAlcancavel, ehGeral } = require("../shared/escopoRotas");
const { hojeBrasilia, minutoBrasilia } = require("../shared/dataBrasilia");
const { dataBr } = require("../shared/saidaMembro");
const { matriculaPorExtenso } = require("../shared/cartaMudanca");

const NAO_ENCONTRADA = { sucesso: false, mensagem: "Matrícula não encontrada." };
const CARTA_NAO_ENCONTRADA = { sucesso: false, mensagem: "Carta não encontrada." };
const PROPRIA = { sucesso: false, mensagem: "A sua própria carta você pede em “Pedir a minha carta”, na Minha vida." };
const A_PROPRIA = { sucesso: false, mensagem: "Esta é a sua matrícula. Confira a pessoa." };
// a recusa pela disciplina, para quem não a vê: sem dizer a causa
const NAO_SAI = { sucesso: false, motivo: "NAO_SAI", mensagem: "Esta carta não saiu por aqui. Procure a Secretaria Geral." };
const PELA_DISCIPLINA = ["EXCLUSAO", "DISCIPLINA_SEM_INICIO"];
const json = (context, status, body) => { context.res = { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body }; };

// o aviso a quem teve a carta pedida por outra pessoa (r31-pedido): procurar a Secretaria Geral, e não responder o e-mail
function avisoDaPessoa({ titular, pessoa, onde, protocolo }) {
  const [dia, hora] = minutoBrasilia(new Date()).split(/[T ]/);
  return {
    email: titular.email,
    titulo: `A carta de mudança de ${titular.nome} foi pedida`,
    mensagem: `A paz do Senhor.\n\nA ${onde} pediu hoje, ${dataBr(dia)}, às ${hora.slice(0, 5)}, a carta de mudança de ${titular.nome} (matrícula ${matriculaPorExtenso(pessoa.membroId)}), `
      + `${pessoa.sexo === "M" ? "a pedido dele" : pessoa.sexo === "F" ? "a pedido dela" : "a pedido da própria pessoa"}. A carta tem o protocolo ${protocolo} e foi entregue impressa.\n\n`
      + "Não foi a pessoa quem pediu, ou quer saber mais? Entre em contato com a Secretaria Geral da IEADESPA: lá se fica sabendo de tudo e, se for o caso, a pessoa é reintegrada. "
      + "Fica registrado quem pediu e quando.\n\nIEADESPA · este aviso vai para o e-mail que está na ficha. Não precisa responder."
  };
}

const corpoDe = (req) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});

async function registrarFalecimento(context, req, pool, visao) {
  const corpo = corpoDe(req);
  const alvo = await pessoaAlcancavel(pool, visao, corpo.membroId);
  if (!alvo) return json(context, 200, NAO_ENCONTRADA);
  if (alvo.membroId === Number(visao.membroId)) return json(context, 200, A_PROPRIA);
  if (!(await conferirSaidaDeLideranca(pool, sql, req, context, visao, alvo.membroId))) return;
  const r = await falecimento.registrar(pool, visao, { membroId: alvo.membroId, data: corpo.data, informadoPor: corpo.informadoPor, viuvez: corpo.viuvez === true, hoje: hojeBrasilia() });
  return json(context, 200, r.ok ? { sucesso: true, falecimentoId: r.falecimentoId, viuvez: r.viuvez } : { sucesso: false, mensagem: r.mensagem });
}

async function pedir(context, req, pool, visao) {
  const corpo = corpoDe(req);
  const alvo = await pessoaAlcancavel(pool, visao, corpo.membroId);
  if (!alvo) return json(context, 200, NAO_ENCONTRADA);
  if (alvo.membroId === Number(visao.membroId)) return json(context, 200, PROPRIA);
  const dia = hojeBrasilia();
  const veDisciplina = veDisciplinaDe(auth.exigirLogin(req, context), alvo);
  const previa = await saidaRol.lerPrevia(pool, alvo.membroId, dia, { pelaSecretaria: true, veDisciplina });
  if (!previa.ok) return json(context, 200, { sucesso: false, motivo: previa.motivo, mensagem: previa.mensagem });
  // a pessoa e os filhos da lista que saem junto (o que não é da lista a transação recusa)
  const pedidos = saidaRol.filhosPedidos(corpo.filhos) || [];
  for (const id of [alvo.membroId, ...previa.filhos.map((f) => f.membroId).filter((f) => pedidos.includes(f))]) {
    if (!(await conferirSaidaDeLideranca(pool, sql, req, context, visao, id))) return;
  }
  const onde = secretaria.ondePede(visao, previa.pessoa);
  const feito = await saidaRol.sairDoRol(pool, { membroId: alvo.membroId, filhos: corpo.filhos, destino: corpo.destino, dia, via: visao.via || null,
    secretaria: { membroId: Number(visao.membroId), nome: visao.nome, onde, congregacaoId: previa.pessoa.congregacaoId } });
  if (!feito.ok && !veDisciplina && PELA_DISCIPLINA.includes(feito.motivo)) return json(context, 200, NAO_SAI);
  if (!feito.ok) return json(context, 200, { sucesso: false, motivo: feito.motivo, mensagem: feito.mensagem });
  const avisou = await depois.mandarEmail(avisoDaPessoa({ titular: feito.titular, pessoa: previa.pessoa, onde, protocolo: feito.saidas[0].protocolo }));
  await depois.marcarAvisoPorEmail(pool, feito.saidas[0].saidaId, avisou);
  return json(context, 200, { sucesso: true, dia, aviso: avisou === null ? "SEM_EMAIL" : avisou ? "EMAIL" : "NAO_SAIU",
    saidas: feito.saidas.map((s) => ({ saidaId: s.saidaId, membroId: s.membroId, nome: s.nome, papel: s.papel, situacao: s.situacao, protocolo: s.protocolo })) });
}

module.exports = async function (context, req) {
  const { acao: acaoBruta, id: idBruto } = (context && context.bindingData) || {};
  const acao = String(acaoBruta || "").toLowerCase();
  const metodo = String(req.method || "").toUpperCase();
  if (metodo !== "GET" && metodo !== "POST") return json(context, 405, { sucesso: false, mensagem: "Método não suportado." });
  const agir = metodo === "POST" || ["previa", "previa-falecimento", "carta", "guardado", "guardados"].includes(acao);
  const visao = agir ? auth.exigirPermissaoParaAgir(req, context, "pessoas") : auth.exigirPermissao(req, context, "pessoas");
  if (!visao) return;
  if (!(metodo === "POST" ? ["pedir", "falecimento"] : ["", "pedidas", "previa", "carta", "previa-falecimento", "falecido", "guardado", "guardados"]).includes(acao)) return json(context, 404, { sucesso: false, mensagem: "Ação não reconhecida." });
  const pool = await getPool();
  if (metodo === "POST") return (acao === "pedir" ? pedir : registrarFalecimento)(context, req, pool, visao);

  const hoje = hojeBrasilia(), query = req.query || {};
  const mes = secretaria.mesValido(query.mes, hoje), sessao = auth.exigirLogin(req, context);
  const visaoAgir = auth.visaoParaAgir(sessao, "pessoas");
  if (acao === "") {
    const visaoDisciplina = auth.visaoDaPermissao(sessao, "disciplina");
    return json(context, 200, { sucesso: true, hoje, ...(await secretaria.lerSaidasDoMes(pool, sql, visao, { mes, hoje, visaoDisciplina, visaoAgir })) });
  }
  if (acao === "pedidas") return json(context, 200, { sucesso: true, hoje, mes, itens: await secretaria.lerPedidasNoMes(pool, sql, visao, { mes, hoje, visaoAgir }) });
  if (acao === "guardados") {
    // a área pelo nome, quando todas as congregações de quem olha são dela ("Quem saiu da Área 2")
    const areas = ehGeral(visao) ? [] : [...new Set((await secretaria.congregacoesDe(pool, visao)).map((c) => c.area))];
    return json(context, 200, { sucesso: true, hoje, area: areas.length === 1 ? areas[0] : null, ...(await guardada.lerGuardados(pool, visao, { pagina: query.pagina })) });
  }
  if (acao === "guardado") {
    const alvo = await pessoaAlcancavel(pool, visao, idBruto);
    const ficha = alvo ? await guardada.lerGuardado(pool, { membroId: alvo.membroId, hoje }) : null;
    return json(context, 200, ficha ? { sucesso: true, hoje, ...ficha } : NAO_ENCONTRADA);
  }
  if (acao === "previa") {
    const alvo = await pessoaAlcancavel(pool, visao, idBruto);
    if (!alvo) return json(context, 200, NAO_ENCONTRADA);
    if (alvo.membroId === Number(visao.membroId)) return json(context, 200, PROPRIA);
    const previa = await saidaRol.lerPrevia(pool, alvo.membroId, hoje, { pelaSecretaria: true, veDisciplina: veDisciplinaDe(sessao, alvo) });
    if (!previa.ok) return json(context, 200, { sucesso: false, motivo: previa.motivo, mensagem: previa.mensagem });
    const { ok: _ok, ...dados } = previa;
    return json(context, 200, { sucesso: true, ...dados, pedidoPor: { nome: visao.nome, onde: secretaria.ondePede(visao, previa.pessoa) } });
  }
  if (acao === "previa-falecimento" || acao === "falecido") {
    const alvo = await pessoaAlcancavel(pool, visao, idBruto);
    if (!alvo) return json(context, 200, NAO_ENCONTRADA);
    if (acao === "falecido") {
      const ficha = await falecimento.lerFichaGuardada(pool, visao, { membroId: alvo.membroId, hoje });
      return json(context, 200, ficha ? { sucesso: true, ...ficha } : NAO_ENCONTRADA);
    }
    if (alvo.membroId === Number(visao.membroId)) return json(context, 200, A_PROPRIA);
    const { ok, ...dados } = await falecimento.lerPrevia(pool, visao, { membroId: alvo.membroId, hoje, veDisciplina: veDisciplinaDe(sessao, alvo) });
    return json(context, 200, { sucesso: ok, ...dados });
  }
  const saidaId = auth.idDeRota(idBruto);
  const linha = saidaId ? await secretaria.lerCartaDaSecretaria(pool, sql, visao, { saidaId: Number(saidaId), hoje }) : null;
  if (!linha) return json(context, 404, CARTA_NAO_ENCONTRADA);
  if (String(query.formato || "").toLowerCase() === "pdf") { context.res = await pdfDaCarta(linha); return; }
  const { pedido } = lerConteudo(linha);
  return json(context, 200, { sucesso: true, ...cartaParaATela(linha),
    pedida: { por: secretaria.pedidaPor(pedido), quando: linha.Quando, pelaSecretaria: !!pedido && pedido.como === "SECRETARIA" } });
};
