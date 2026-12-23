// Abandono (FASE 10, Membros, missão B, fatia 4, 23/12/2026, #78) — o abandono pela secretaria (r29-abandono e r31-abandono): a congregação pede, a pessoa tem 15
// dias para se manifestar, a Geral confere e a Câmara de liderança aprova na reunião; aqui fica só a data e o número da ata. A regra: shared/abandono.js.
//
// GET  /api/abandono                     -> os casos no escopo de quem olha e, para a secretaria da congregação, quem passou de 90 dias sem comunhão
// GET  /api/abandono/caso/{id}           -> um caso, com as tentativas de contato e o que fica vago
// GET  /api/abandono/previa/{matricula}  -> o que a secretaria vê antes de pedir
// POST /api/abandono/pedir     { membroId }                 -> a secretaria da congregação da pessoa; a pessoa recebe o aviso (o sino e o e-mail)
// POST /api/abandono/conferir  { id }                       -> a Geral, depois do prazo; quem pediu não confere
// POST /api/abandono/devolver  { id, motivo }               -> a Geral devolve, e a congregação vê o motivo
// POST /api/abandono/arquivar  { id }                       -> a Geral arquiva: a pessoa voltou a frequentar
// POST /api/abandono/reuniao   { data, ata, casos: [{ id, resultado }] } -> o registro da reunião (APROVADO, NAO_APROVADO ou OUTRA), tudo ou nada;
//                                                                           quem saiu é avisado (o sino e o e-mail); `semAviso`: quem o e-mail não alcançou
// Permissão: "pessoas" (quem só vê o cadastro não abre o abandono), no escopo de cada um; os atos da Geral, "disciplina" no nível geral. O caso e a pessoa de fora do escopo
// recebem a mesma resposta dos que não existem.
const { getPool } = require("../shared/db");
const auth = require("../shared/auth");
const banco = require("../shared/abandonoDb");
const regras = require("../shared/abandono");
const avisos = require("../shared/abandonoAvisos");
const estatuto = require("../shared/estatuto");
const { somarDias } = require("../shared/abandonoDigital");
const { ondePede } = require("../shared/saidasSecretaria");
const { secretariaLocalDe } = require("../shared/transferencias");
const { pessoaAlcancavel, exigirGeral, ehGeral } = require("../shared/escopoRotas");
const { hojeBrasilia } = require("../shared/dataBrasilia");

const PESSOA_NAO_ENCONTRADA = { sucesso: false, mensagem: "Matrícula não encontrada." };
const CASO_NAO_ENCONTRADO = { sucesso: false, mensagem: "Caso não encontrado." };
const json = (context, status, body) => { context.res = { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body }; };
const nao = (mensagem) => ({ sucesso: false, mensagem });

// quem pode pedir por esta pessoa: a secretaria da congregação dela, nunca a própria pessoa. { alvo } ou { recusa }
async function alvoDoPedido(pool, visao, matricula) {
  const alvo = await pessoaAlcancavel(pool, visao, matricula);
  if (!alvo) return { recusa: PESSOA_NAO_ENCONTRADA };
  if (alvo.membroId === Number(visao.membroId)) return { recusa: nao("Ninguém pede o próprio abandono. Para sair, use “Pedir a minha carta”, na Minha vida.") };
  if (!secretariaLocalDe(visao, alvo.congregacaoNome)) return { recusa: nao("Quem pede é a secretaria da congregação da pessoa.") };
  return { alvo };
}

async function pedir(context, req, corpo, hoje) {
  const visao = auth.exigirPermissaoParaAgir(req, context, "pessoas");
  if (!visao) return;
  const pool = await getPool();
  const { alvo, recusa } = await alvoDoPedido(pool, visao, corpo.membroId);
  if (recusa) return json(context, 200, recusa);
  const onde = ondePede(visao, { congregacao: alvo.congregacaoNome });
  const feito = await banco.pedir(pool, { alvo, quem: Number(visao.membroId), onde, hoje });
  if (!feito.ok) return json(context, 200, nao(feito.mensagem));
  return json(context, 201, { sucesso: true, id: feito.id, prazoAte: feito.prazoAte, aviso: await avisos.avisarPessoa(pool, { ...feito, onde }) });
}

async function atoDaGeral(context, req, acao, corpo, hoje) {
  const visao = exigirGeral(req, context, "disciplina");
  if (!visao) return;
  const quem = Number(visao.membroId);
  if (acao === "reuniao") {
    const reuniao = regras.validarReuniao(corpo, hoje);
    if (!reuniao.ok) return json(context, 200, nao(reuniao.mensagem));
    const pool = await getPool();
    const { ok, mensagem, aprovados, naoAprovados, sairam } = await banco.registrarReuniao(pool, { reuniao, quem, hoje });
    if (!ok) return json(context, 200, nao(mensagem));
    const semAviso = await avisos.avisarAprovacao(pool, { sairam, reuniao: reuniao.data, recursoAte: somarDias(hoje, estatuto.DIAS_RECURSO_ASSEMBLEIA) });
    return json(context, 200, { sucesso: true, aprovados, naoAprovados, semAviso });
  }
  const id = Number(auth.idDeRota(corpo.id));
  if (!id) return json(context, 200, CASO_NAO_ENCONTRADO);
  const motivo = acao === "devolver" && typeof corpo.motivo === "string" ? corpo.motivo.trim() : "";
  if (acao === "devolver" && !motivo) return json(context, 200, nao("Escreva o motivo: a congregação vai ver."));
  if (motivo.length > regras.MOTIVO_MAX) return json(context, 200, nao(`O motivo tem no máximo ${regras.MOTIVO_MAX} letras.`));
  const feito = await banco[acao](await getPool(), { id, quem, hoje, motivo });
  return json(context, 200, !feito ? CASO_NAO_ENCONTRADO : feito.ok ? { sucesso: true } : nao(feito.mensagem));
}

module.exports = async function (context, req) {
  const { acao: acaoBruta, id: idBruto } = (context && context.bindingData) || {};
  const acao = String(acaoBruta || "").toLowerCase();
  const metodo = String(req.method || "").toUpperCase();
  const hoje = hojeBrasilia();
  if (metodo === "POST") {
    const corpo = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    if (acao === "pedir") return pedir(context, req, corpo, hoje);
    if (["conferir", "devolver", "arquivar", "reuniao"].includes(acao)) return atoDaGeral(context, req, acao, corpo, hoje);
    if (!auth.exigirLogin(req, context)) return;
    return json(context, 404, nao("Ação não reconhecida."));
  }
  if (metodo !== "GET") return json(context, 405, nao("Método não suportado."));

  const visao = auth.exigirPermissaoParaAgir(req, context, "pessoas");
  if (!visao) return;
  const pool = await getPool();
  if (acao === "") {
    const daGeral = ehGeral(auth.visaoDaPermissao(auth.exigirLogin(req, context), "disciplina"));
    return json(context, 200, { sucesso: true, hoje, euId: Number(visao.membroId), decide: daGeral, ...(await banco.lerPainel(pool, visao, hoje)) });
  }
  if (acao === "previa") {
    const { alvo, recusa } = await alvoDoPedido(pool, visao, idBruto);
    if (recusa) return json(context, 200, recusa);
    const { ok, mensagem, ...previa } = await banco.lerPrevia(pool, alvo, hoje);
    return json(context, 200, ok ? { sucesso: true, ...previa, pedidoPor: { nome: visao.nome, onde: ondePede(visao, { congregacao: alvo.congregacaoNome }) } } : nao(mensagem));
  }
  if (acao !== "caso") return json(context, 404, nao("Ação não reconhecida."));
  const id = Number(auth.idDeRota(idBruto));
  const caso = id ? await banco.lerCaso(pool, visao, id, hoje) : null;
  return caso ? json(context, 200, { sucesso: true, hoje, caso }) : json(context, 404, CASO_NAO_ENCONTRADO);
};
