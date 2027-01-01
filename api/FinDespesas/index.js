// FinDespesas (FASE 10, Financeiro, a 2ª leva, issue #137, 18/12/2026) — AS DESPESAS DA CONGREGAÇÃO (migração 219; regra em shared/finDespesas.js,
// consultas e atos em shared/finDespesasDb.js). Desenho aprovado: rodada 38 (18/12/2026), as 5 telas, versão única.
//  GET  financeiro/despesas?congregacaoId=&mes=       (despesas, no escopo) a congregação: o caixa, as despesas do mês e as que andam, as que repetem e
//                                                     as que nasceram para conferir; a de quem tem uma só vem sozinha
//  GET  financeiro/despesas/area?mes=                 (despesas, no escopo) a área acompanha as congregações dela
//  ... ?minhas=1 (a congregação, a área, os tipos)    quem só VÊ a Geral e cadastra numa congregação lê a dele como a congregação lê
//  GET  financeiro/despesas/fila                      (só a Geral) para aceitar, no Presidente, para pagar ou repor, e as feitas no ano; e se é o Presidente
//  GET  financeiro/despesas/ver?id=                   (despesas, no escopo) uma despesa por inteiro, com a trilha
//  GET  financeiro/despesas/nota?id= | comprovante?id= (despesas, no escopo) o endereço curto da nota ou do comprovante
//  POST financeiro/despesas/cadastrar {congregacaoId?, tipoId, detalhe, valor, dia, quemPaga, repete, nota?}    (a congregação, ou a área por ela)
//  POST financeiro/despesas/conferir  {serieId, valor, dia?, repete?, nota?}   (a congregação, ou a área) a que nasceu, conferida e mandada
//  POST financeiro/despesas/nao-houve {serieId}  ·  anexar-nota {id, nota}  ·  tirar-repeticao {id}            (a congregação, ou a área)
//  POST financeiro/despesas/aceitar {id, jeito} · nao-aceitar {id, motivo} · pagar {id, dia?, de, comprovante?, nota?} (só a Tesouraria Geral; quem autorizou
//                                                     não paga; a comum sem a nota não se paga, #354: a nota vai junto quando a congregação não anexou)
//  POST financeiro/despesas/autorizar {id} (com a confirmação reforçada) · nao-autorizar {id, motivo}          (só o Presidente)
//  GET  financeiro/despesas/tipos                     (despesas, ou a Geral) a lista para escolher (a Geral: todos, com o uso no ano)
//  POST financeiro/despesas/tipo-novo {nome, exemplo?} · tipo-desligar {id, motivo} · tipo-ligar {id}          (só a Tesouraria Geral)
//  GET  financeiro/despesas/limite                    (só a Geral) o valor que leva a despesa ao Presidente, com as mudanças e se quem vê é o Presidente
//  POST financeiro/despesas/limite {valor}            (só o Presidente, com a confirmação reforçada)
// Fora do escopo e o que não existe têm a mesma resposta (404). O que é do contador não está aqui: só a Geral vê (a observação dele de 18/12).
// A congregação e a área entram com a permissão própria "despesas" (ou "despesas_ver", só ler; migração 507), que não abre o Financeiro; a Geral, com o Financeiro.
const auth = require("../shared/auth");
const { getPool, sql } = require("../shared/db");
const { ehGeral, congregacaoNoEscopo } = require("../shared/escopoRotas");
const { comConflito } = require("../shared/violacaoUnica");
const { ehPresidenteAtual } = require("../shared/diretoria");
const anexo = require("../shared/anexoSugestao");
const storage = require("../shared/storage");
const { nomeDoArquivo } = require("../shared/finAbertura");
const L = require("../shared/finLancamentos");
const lancamentos = require("../shared/finLancamentosDb");
const db = require("../shared/finDespesasDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const MSG = Object.freeze({
  SO_QUEM_CADASTRA: "Quem cadastra a despesa é a congregação (ou a área, por uma congregação dela); a Tesouraria Geral aceita e paga.",
  SO_GERAL: "Este ato é da Tesouraria Geral.",
  SO_PRESIDENTE: "Só o Presidente faz isto.",
  ESCOLHA_A_CONGREGACAO: "Escolha a congregação.",
  MES: "Confira o mês.",
  SEM_NOTA: "Anexe a foto da nota ou do boleto.",
  SEM_NOME: "O arquivo veio sem o nome: anexe de novo."
});
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const responder = (context, r, statusOk = 200) => {
  if (r.naoExiste) return erro(context, 404, "Registro não encontrado.");
  const { naoExiste, conflito, ...corpo } = r;
  context.res = { status: r.sucesso ? statusOk : conflito ? 409 : 422, headers: SEM_CACHE, body: corpo };
};
const corpoDe = (req) => (req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {});
/** o anexo do corpo conferido pelo conteúdo (foto ou PDF, até 5 MB) e o nome do arquivo: { anexo, arquivo } ou { recusa } */
function lerAnexo(valor, obrigatorio) {
  if (valor === undefined || valor === null) return obrigatorio ? { recusa: MSG.SEM_NOTA } : { anexo: null, arquivo: null };
  const v = anexo.validar(valor);
  if (!v.ok) return { recusa: v.mensagem };
  const arquivo = nomeDoArquivo(valor.nome);
  return arquivo ? { anexo: v, arquivo } : { recusa: MSG.SEM_NOME };
}
// o lugar do arquivo, lido na hora (o armazém de mentira dos roteiros e2e troca as funções depois de carregar a rota)
const guardarNota = () => ({ guardar: storage.salvarNotaDespesa, apagar: storage.excluirDocumento });
const guardarComprovante = () => ({ guardar: storage.salvarComprovanteDespesa, apagar: storage.excluirDocumento });

/** quem é a pessoa nas despesas: a leitura e o ato saem DAQUI (o I-1 do portão de 22/12/2026).
 *  - geral: vê o Financeiro da Geral (num GET, o "só ver" vale; num ato, só o Financeiro de verdade).
 *  - cadastro: a visão com que ela cadastra (a congregação, ou a área em nome de uma congregação dela), com a permissão de verdade (o "despesas_ver" só
 *    lê); a região, o quadrante e o distrito acompanham. Quem tem o Financeiro de verdade na Geral aceita e paga, e por isso não cadastra; quem só VÊ
 *    o Financeiro na Geral (o Secretário Geral) e é dirigente, tesoureiro ou secretário de uma congregação cadastra na dele.
 *  - leitura: a visão com que ela lê. Fora da Geral, o escopo é o da permissão das despesas (nunca o somado de outro cargo): o tesoureiro só com o
 *    Financeiro não entra aqui. */
function quemE(sessao) {
  const daGeral = auth.visaoDaPermissao(sessao, "financeiro");
  const geral = !!daGeral && ehGeral(daGeral);
  const financeiro = auth.visaoParaAgir(sessao, "financeiro");
  const despesas = financeiro && ehGeral(financeiro) ? null : auth.visaoParaAgir(sessao, "despesas");
  const cadastro = despesas && (despesas.nivel === "CONGREGACAO" || despesas.nivel === "AREA") ? despesas : null;
  return { geral, cadastro, leitura: geral ? daGeral : auth.visaoDaPermissao(sessao, "despesas") };
}

module.exports = comConflito(async function (context, req) {
  const acao = String((context.bindingData && context.bindingData.acao) || "");
  const metodo = String(req.method || "GET").toUpperCase();
  // a porta vem antes de tudo: sem sessão é 401 e sem a permissão é 403, mesmo numa ação que não existe (a rota não serve de sonda). Duas chaves: o
  // Financeiro da Geral (aceitar, pagar, os tipos, o valor do Presidente) e a permissão própria das despesas (a resposta de 18/12/2026: a Geral liga
  // "despesas" ou "despesas_ver" em cada cargo pela tela "Perfis de acesso"), que não abre o Financeiro. Num GET, o "só ver" de cada uma vale.
  const sessao = auth.exigirAlgumaPermissao(req, context, ["financeiro", "despesas"]);
  if (!sessao) return;
  const { geral, cadastro, leitura } = quemE(sessao);
  if (!leitura) return erro(context, 403, "Você não tem permissão para isso. Fale com quem administra as Permissões.");
  const pelaArea = !!cadastro && cadastro.nivel === "AREA";
  const por = Number(sessao.membroId);
  const q = req.query || {};
  // o ato da congregação sai da visão do cadastro; a leitura, com ?minhas=1, também (quem vê a Geral abre as despesas da congregação dele)
  const usuario = cadastro && (metodo === "POST" || q.minhas === "1") ? cadastro : leitura;
  const comoGeral = usuario === leitura && geral;
  /** ela cadastra nesta congregação? */
  const cadastraEm = async (pool, id) => !!cadastro && congregacaoNoEscopo(pool, cadastro, id);
  /** as congregações em que ela cadastra */
  const ondeCadastra = async (pool) => (cadastro ? lancamentos.congregacoesDoEscopo(pool, cadastro) : []);

  // a congregação pedida, no escopo (a de quem tem uma só vem sozinha); null quando há várias e nenhuma foi escolhida; false fora do escopo
  async function congregacaoPedida(pool, valor) {
    if (valor !== undefined && valor !== "") {
      const id = auth.idDeRota(valor);
      return id && (await congregacaoNoEscopo(pool, usuario, id)) ? id : false;
    }
    if (comoGeral) return null;
    const minhas = await lancamentos.congregacoesDoEscopo(pool, usuario);
    return minhas.length === 1 ? minhas[0].id : null;
  }
  /** o mês pedido ("AAAA-MM-01"), undefined (o de agora) ou false (lixo) */
  const mesPedido = (v) => (v === undefined || v === "" ? undefined : typeof v === "string" && L.dataValida(v) && L.mesDe(v) === v ? v : false);
  /** só o Presidente (o assento na Diretoria Executiva), que é da Geral */
  const ehPresidente = async (pool) => geral && (await ehPresidenteAtual(pool, sql, por));

  // ---------------------------------------------------------------- as leituras ----------------------------------------------------------------
  if (metodo === "GET") {
    if (!acao || acao === "area") {
      const mes = mesPedido(q.mes);
      if (mes === false) return erro(context, 422, MSG.MES);
      const pool = await getPool();
      if (acao === "area") {
        const r = await db.area(pool, await lancamentos.congregacoesDoEscopo(pool, usuario), mes);
        return responder(context, r.sucesso ? { ...r, cadastraEm: (await ondeCadastra(pool)).map((x) => x.id) } : r);
      }
      const congregacaoId = await congregacaoPedida(pool, q.congregacaoId);
      if (congregacaoId === false) return erro(context, 404, "Congregação não encontrada.");
      if (!congregacaoId) { context.res = { status: 200, headers: SEM_CACHE, body: { sucesso: true, congregacao: null, cadastra: false } }; return; }
      const r = await db.painel(pool, { congregacaoId, mes });
      return responder(context, r.sucesso ? { ...r, cadastra: await cadastraEm(pool, congregacaoId) } : r);
    }
    if (acao === "fila") {
      if (!geral) return erro(context, 403, MSG.SO_GERAL);
      // a tela do Presidente (as despesas para ele autorizar) e a da Tesouraria Geral leem a mesma fila; ela diz quem está vendo
      const pool = await getPool();
      const r = await db.fila(pool, { por });
      // quem só vê a Geral e cadastra numa congregação: o caminho para as despesas dela (?minhas=1)
      const minhas = cadastro ? { pelaArea, congregacoes: (await ondeCadastra(pool)).map(({ id, nome }) => ({ id, nome })) } : null;
      return responder(context, r.sucesso ? { ...r, ehPresidente: !!(await ehPresidente(pool)), minhas } : r);
    }
    if (acao === "ver" || acao === "nota" || acao === "comprovante") {
      const id = auth.idDeRota(q.id);
      if (!id) return erro(context, 404, "Registro não encontrado.");
      const pool = await getPool();
      return responder(context, acao === "ver" ? await db.ver(pool, usuario, id) : await db.arquivo(pool, usuario, id, acao));
    }
    if (acao === "tipos") return responder(context, await db.tipos(await getPool(), { todos: comoGeral }));
    if (acao === "limite") {
      if (!geral) return erro(context, 403, MSG.SO_GERAL);
      // a tela de Parâmetros: o Presidente muda o valor; a Tesouraria Geral só vê
      const pool = await getPool();
      const r = await db.limite(pool);
      return responder(context, r.sucesso ? { ...r, ehPresidente: !!(await ehPresidente(pool)) } : r);
    }
    return erro(context, 404, "Ação não encontrada.");
  }
  if (metodo !== "POST") return erro(context, 404, "Ação não encontrada.");
  const corpo = corpoDe(req);

  // ---------------------------------------------------------------- a congregação (e a área por ela) ----------------------------------------------------------------
  if (["cadastrar", "conferir", "nao-houve", "anexar-nota", "tirar-repeticao"].includes(acao)) {
    if (!cadastro) return erro(context, 403, MSG.SO_QUEM_CADASTRA);
    if (acao === "cadastrar") {
      const a = lerAnexo(corpo.nota, false);
      if (a.recusa) return erro(context, 422, a.recusa);
      const pool = await getPool();
      const congregacaoId = await congregacaoPedida(pool, corpo.congregacaoId);
      if (congregacaoId === false) return erro(context, 404, "Congregação não encontrada.");
      if (!congregacaoId) return erro(context, 422, MSG.ESCOLHA_A_CONGREGACAO);
      return responder(context, await db.cadastrar(pool, { congregacaoId, dados: corpo, por, pelaArea, nota: a.anexo, arquivo: a.arquivo, ...guardarNota() }), 201);
    }
    if (acao === "conferir" || acao === "nao-houve") {
      const serieId = auth.idDeRota(corpo.serieId);
      if (!serieId) return erro(context, 404, "Registro não encontrado.");
      if (acao === "nao-houve") return responder(context, await db.naoHouve(await getPool(), usuario, { serieId, por }));
      const a = lerAnexo(corpo.nota, false);
      if (a.recusa) return erro(context, 422, a.recusa);
      return responder(context, await db.conferir(await getPool(), usuario, { serieId, dados: corpo, por, pelaArea, nota: a.anexo, arquivo: a.arquivo,
        ...guardarNota() }), 201);
    }
    const id = auth.idDeRota(corpo.id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    if (acao === "tirar-repeticao") return responder(context, await db.tirarRepeticao(await getPool(), usuario, { id, por }));
    const a = lerAnexo(corpo.nota, true);
    if (a.recusa) return erro(context, 422, a.recusa);
    return responder(context, await db.anexarNota(await getPool(), usuario, { id, nota: a.anexo, arquivo: a.arquivo, por, ...guardarNota() }));
  }

  // ---------------------------------------------------------------- a Tesouraria Geral ----------------------------------------------------------------
  if (["aceitar", "nao-aceitar", "pagar"].includes(acao)) {
    if (!geral) return erro(context, 403, MSG.SO_GERAL);
    const id = auth.idDeRota(corpo.id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    if (acao === "aceitar") return responder(context, await db.aceitar(await getPool(), { id, dados: corpo, por }));
    if (acao === "nao-aceitar") return responder(context, await db.naoAceitar(await getPool(), { id, dados: corpo, por }));
    const a = lerAnexo(corpo.comprovante, false), n = lerAnexo(corpo.nota, false);
    if (a.recusa || n.recusa) return erro(context, 422, a.recusa || n.recusa);
    return responder(context, await db.pagar(await getPool(), { id, dados: corpo, por, comprovante: a.anexo, arquivo: a.arquivo, nota: n.anexo, notaArquivo: n.arquivo,
      ...guardarComprovante(), guardarNota: guardarNota().guardar }));
  }
  if (["tipo-novo", "tipo-desligar", "tipo-ligar"].includes(acao)) {
    if (!geral) return erro(context, 403, MSG.SO_GERAL);
    if (acao === "tipo-novo") return responder(context, await db.tipoNovo(await getPool(), { dados: corpo, por }), 201);
    const id = auth.idDeRota(corpo.id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    if (acao === "tipo-ligar") return responder(context, await db.tipoLigar(await getPool(), { id, por }));
    return responder(context, await db.tipoDesligar(await getPool(), { id, dados: corpo, por }));
  }

  // ---------------------------------------------------------------- o Presidente ----------------------------------------------------------------
  if (["autorizar", "nao-autorizar", "limite"].includes(acao)) {
    const pool = await getPool();
    if (!(await ehPresidente(pool))) return erro(context, 403, MSG.SO_PRESIDENTE);
    // autorizar e mudar o valor pedem a confirmação de quem é (o "com a minha senha" do desenho); não autorizar, não
    if (acao !== "nao-autorizar" && !auth.exigirFatorRecente(req, context)) return;
    if (acao === "limite") return responder(context, await db.mudarLimite(pool, { dados: corpo, por }));
    const id = auth.idDeRota(corpo.id);
    if (!id) return erro(context, 404, "Registro não encontrado.");
    if (acao === "autorizar") return responder(context, await db.autorizar(pool, { id, por }));
    return responder(context, await db.naoAutorizar(pool, { id, dados: corpo, por }));
  }
  return erro(context, 404, "Ação não encontrada.");
}, "Outra gravação igual chegou ao mesmo tempo (o tipo já está na lista, ou o mês desta série já foi mandado). Confira a lista e tente de novo.");
