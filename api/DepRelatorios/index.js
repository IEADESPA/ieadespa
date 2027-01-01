// DepRelatorios (#194, 22/12/2026) — OS RELATÓRIOS DOS DEPARTAMENTOS E DAS SECRETARIAS, de janeiro de 2027 em diante (r39, aprovada em 18/12/2026).
// Regras em shared/depRelatorios.js, depDinheiro.js e depConsolidado.js; consultas em depFichaDb.js, depPainelDb.js, depRegrasDb.js e depComprovantesDb.js.
// A porta é a permissão "relatorios_departamentais"; o que cada um alcança e pode sai do cargo (depRelatorios.papeisDe), uma concessão por vez.
//
//  GET  departamentos/painel?mes=2027-02&departamento=&area=&congregacao=&itens=1   quem mandou, quem falta e o prazo
//  GET  departamentos/relatorio?departamento=&congregacao=&mes=                      um relatório, com o que quem pergunta pode fazer agora (`acoes`)
//  GET  departamentos/foto?id=                                                       o endereço assinado e curto de um comprovante
//  GET  departamentos/fila?mes=&departamento=&area=                                  o que espera quem confere, com os pontos para olhar
//  GET  departamentos/consolidado?mes=&departamento=&area=&congregacao=              só os aceitos, ao lado do mês anterior
//  GET  departamentos/meses?ate=&departamento=&area=&congregacao=                    o mês a mês (até 12)
//  GET  departamentos/regras                                                         os campos, o rateio e os prazos
//  POST departamentos/guardar     {departamento, congregacao, mes, valores, domingos, naContaDaIgreja}
//  POST departamentos/comprovante {departamento, congregacao, mes, destino: GERAL|LOCAL, completa, comprovante: {tipo, base64, nome}}
//  POST departamentos/enviar | confirmar | aceitar   {departamento, congregacao, mes}
//  POST departamentos/corrigir    {departamento, congregacao, mes, motivo, valores, domingos, naContaDaIgreja}
//  POST departamentos/devolver    {departamento, congregacao, mes, motivo}
//  POST departamentos/lembrar     {departamento, congregacao, mes}                   o aviso ao líder local, um por dia
//  POST departamentos/aceitar-lote {mes, departamento, area}
//  POST departamentos/campo | rateio {departamento, ...} e departamentos/prazos {local, area, geral, secretaria}   só a Secretaria Geral
// Quem não alcança o relatório recebe o mesmo 404 de um que não existe.
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { comConflito } = require("../shared/violacaoUnica");
const anexo = require("../shared/anexoSugestao");
const storage = require("../shared/storage");
const { nomeDoArquivo } = require("../shared/finAbertura");
const { papeisDe } = require("../shared/depRelatorios");
const ficha = require("../shared/depFichaDb");
const conjunto = require("../shared/depPainelDb");
const regras = require("../shared/depRegrasDb");
const { foto } = require("../shared/depComprovantesDb");

const SEM_CACHE = { "Cache-Control": "no-store" };
const erro = (context, status, mensagem) => { context.res = { status, headers: SEM_CACHE, body: { sucesso: false, mensagem } }; };
const naoExiste = (context) => erro(context, 404, "Registro não encontrado.");
const responder = (context, r) => {
  if (r.naoExiste) return naoExiste(context);
  const { conflito, ...corpo } = r;
  context.res = { status: r.sucesso ? 200 : conflito ? 409 : 422, headers: SEM_CACHE, body: corpo };
};
const objeto = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

/** os filtros da tela; null se algum veio com lixo (o mesmo 404) */
function filtrosDe(q) {
  const f = {};
  for (const k of ["departamento", "area", "congregacao"]) {
    if (q[k] === undefined || q[k] === null || q[k] === "") continue;
    f[k] = auth.idDeRota(q[k]);
    if (!f[k]) return null;
  }
  return f;
}
function chaveDe(q) {
  const departamentoId = auth.idDeRota(q.departamento), congregacaoId = auth.idDeRota(q.congregacao), mes = ficha.mesDaChave(q.mes);
  return departamentoId && congregacaoId && mes ? { departamentoId, congregacaoId, mes } : null;
}

const DE_UM = { guardar: ficha.guardar, enviar: ficha.enviar, confirmar: ficha.confirmar, corrigir: ficha.corrigir, devolver: ficha.devolver, aceitar: ficha.aceitar };
const DAS_REGRAS = ["campo", "rateio", "prazos"];
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

module.exports = comConflito(async function (context, req) {
  const acao = String((context.bindingData && context.bindingData.acao) || "");
  const metodo = String(req.method || "GET").toUpperCase();
  const usuario = auth.exigirPermissao(req, context, "relatorios_departamentais");
  if (!usuario) return;
  const papeis = papeisDe(auth.concessoesDaVisao(usuario));
  if (!papeis.length) return erro(context, 403, "O seu cargo não tem relatório de departamento.");
  const por = Number(usuario.membroId);

  if (metodo === "GET") {
    const q = objeto(req.query);
    if (acao === "relatorio") {
      const chave = chaveDe(q);
      return chave ? responder(context, await ficha.relatorio(await getPool(), papeis, chave)) : naoExiste(context);
    }
    if (acao === "foto") {
      const id = auth.idDeRota(q.id);
      return id ? responder(context, await foto(await getPool(), id, papeis, { urlAssinada: storage.urlDocumentoComSas })) : naoExiste(context);
    }
    if (acao === "regras") return responder(context, await regras.ler(await getPool(), papeis));
    if (!["painel", "fila", "consolidado", "meses"].includes(acao)) return naoExiste(context);
    const filtros = filtrosDe(q), mes = ficha.mesDaChave(acao === "meses" ? q.ate : q.mes);
    if (!filtros || !mes) return naoExiste(context);
    const pool = await getPool();
    if (acao === "painel") return responder(context, await conjunto.painel(pool, papeis, mes, { ...filtros, por, comItens: q.itens === "1" }));
    return responder(context, await conjunto[acao](pool, papeis, mes, filtros));
  }

  if (metodo !== "POST") return naoExiste(context);
  const corpo = objeto(req.body);
  if (acao === "aceitar-lote") {
    const filtros = filtrosDe(corpo), mes = ficha.mesDaChave(corpo.mes);
    return filtros && mes ? responder(context, await conjunto.aceitarEmLote(await getPool(), papeis, mes, filtros, { por })) : naoExiste(context);
  }
  if (DAS_REGRAS.includes(acao)) {
    if (!papeis.some((p) => p.papel === "SECRETARIA")) return erro(context, 403, "Quem muda as regras dos departamentos é a Secretaria Geral.");
    if (acao === "prazos") return responder(context, await regras.prazos(await getPool(), { dados: corpo, por }));
    const id = auth.idDeRota(corpo.departamento);
    return id ? responder(context, await regras[acao](await getPool(), id, { dados: corpo, por })) : naoExiste(context);
  }
  if (!["comprovante", "lembrar"].includes(acao) && !tem(DE_UM, acao)) return naoExiste(context);
  const chave = chaveDe(corpo);
  if (!chave) return naoExiste(context);
  const pool = await getPool();
  if (acao === "lembrar") return responder(context, await conjunto.lembrar(pool, papeis, chave, { por }));
  let r;
  if (acao === "comprovante") {
    // quem não alcança o relatório recebe o 404 antes de qualquer mensagem sobre a foto
    if (!(await ficha.alcanca(pool, papeis, chave))) return naoExiste(context);
    if (corpo.comprovante === undefined || corpo.comprovante === null) return erro(context, 422, "Anexe a foto do comprovante.");
    const v = anexo.validar(corpo.comprovante);
    if (!v.ok) return erro(context, 422, v.mensagem);
    const arquivo = nomeDoArquivo(corpo.comprovante.nome);
    if (!arquivo) return erro(context, 422, "O comprovante veio sem o nome do arquivo: anexe de novo.");
    r = await ficha.anexar(pool, papeis, chave, { destino: corpo.destino, completa: corpo.completa, por, comprovante: v, arquivo, guardarFoto: storage.salvarComprovanteCentro, apagarFoto: storage.excluirDocumento });
  } else r = await DE_UM[acao](pool, papeis, chave, { dados: corpo, por });
  // a tela já recebe o relatório como ficou (a conta, os limites e o que ainda pode fazer)
  if (r.sucesso) r = { ...r, relatorio: await ficha.relatorio(pool, papeis, chave) };
  return responder(context, r);
}, "Outra pessoa gravou este relatório agora. Abra de novo.");
