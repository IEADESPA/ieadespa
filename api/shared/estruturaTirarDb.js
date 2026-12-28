// shared/estruturaTirarDb.js (#271, aprovado pelo responsável em 23/12/2026) — TIRAR DO CARGO: o cargo da congregação, da área ou da Geral, em exercício, à espera
// da confirmação ou do aceite, ou posto para depois (o de 01/01). O mandato acaba hoje (o motivo TIRADO; o de depois, no dia em que começaria, e nunca chega a
// valer), e com ele o acesso e a cadeira, que são lidos do mandato aberto (shared/acessoPeloCargo.js, shared/cargosDaGeral.js); as sessões da pessoa caem na
// mesma transação. O dado à parte em Permissões e em Órgãos, a senha, o cadastro, o termo já assinado e o histórico ficam. O porquê, com quem e quando, vai na trilha.
//
// Quem tira é quem pode PÔR aquele cargo (estruturaDb.prepararPosse), e ninguém tira a si mesmo. A pessoa não é conferida (comunhão, 90 dias, rol): quem já não
// podia estar no cargo é justamente quem precisa sair. O acesso sem cargo tem o "Tirar" dele (shared/estruturaSemCargoDb.js).
const auth = require("./auth");
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const regras = require("./estrutura");
const cargosDaGeral = require("./cargosDaGeral");
const estruturaDb = require("./estruturaDb");
const travaPermissoes = require("./travaPermissoes");
const { registrarAuditoriaNaTransacao } = require("./auditoria");

const recusa = (status, mensagem) => ({ erro: { status, body: { sucesso: false, mensagem } } });
const iso = (v) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const dataBr = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const NAO_ACHOU = recusa(404, "Cargo não encontrado.");
const JA_ACABOU = recusa(409, "Este cargo já acabou.");
const NINGUEM_SE_TIRA = "Ninguém tira a si mesmo do cargo. Peça a outra pessoa que possa pôr este cargo.";
const RECUSA_DO_ULTIMO = { OCUPADA: "Outra pessoa está tirando um acesso agora. Tente de novo em um instante.", ULTIMO: travaPermissoes.MENSAGEM_ULTIMO };

// O mandato e quem pode tirar: { m, rotulo, lugar } ou { erro }. Fora do alcance é o mesmo 404 de quem não existe.
async function preparar(pool, visao, mandatoId, hoje) {
  const x = (await pool.request().input("id", sql.Int, mandatoId).query(`
    SELECT em.MandatoId, em.CargoId, em.Posicao, em.EscopoTipo, em.EscopoId, em.MembroId, em.Inicio, em.Fim, em.EncerradoEm, em.PerfilCargoId,
           ec.Nome AS CargoDoMandato, ec.Posicoes, ec.TermoModelo, p.Nome, p.CargoMinisterial,
           (SELECT MAX(t.AceitoEm) FROM EstruturaTermos t WHERE t.MandatoId = em.MandatoId) AS AceitoEm,
           (SELECT COUNT(*) FROM EstruturaAcessosConfirmados ac WHERE ac.MandatoId = em.MandatoId) AS Confirmado
    FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId JOIN MembroReferencia p ON p.MembroId = em.MembroId
    WHERE em.MandatoId = @id`)).recordset[0];
  if (!x || x.PerfilCargoId != null || (x.EscopoTipo === "GLOBAL" && regras.nivelDaVisao(visao) !== "geral")) return NAO_ACHOU;
  const prep = await estruturaDb.prepararPosse(pool, visao, { cargoId: x.CargoId, posicao: Number(x.Posicao), lugarTipo: x.EscopoTipo, lugarId: x.EscopoId });
  if (prep.erro) return prep.erro.status === 403 ? prep : NAO_ACHOU;
  if (regras.poeASiMesmo(visao, x.MembroId)) return recusa(403, NINGUEM_SE_TIRA);
  const m = { ...x, Inicio: iso(x.Inicio), Fim: iso(x.Fim) };
  if (m.EncerradoEm || m.Fim < hoje) return JA_ACABOU;
  return { m, rotulo: regras.rotuloDoCargo(prep.cargo, Number(m.Posicao)), lugar: prep.lugar };
}

// GET estrutura/tirar/{mandatoId}: quem é, a situação do cargo e o que vai acontecer
async function tela(pool, visao, mandatoId, hoje) {
  const p = await preparar(pool, visao, mandatoId, hoje);
  if (p.erro) return p;
  const { m, rotulo, lugar } = p;
  const daGeral = lugar.tipo === "GLOBAL";
  const comCadeira = daGeral && !!(cargosDaGeral.doCargo(m.CargoDoMandato) || {}).cadeira;   // o líder geral de departamento (#194) não tem
  const comecou = m.Inicio <= hoje;
  const situacao = daGeral && !Number(m.Confirmado) ? "espera a confirmação" : !comecou ? `começa em ${dataBr(m.Inicio)}`
    : m.TermoModelo && !m.AceitoEm ? "falta aceitar o termo" : `no cargo até ${dataBr(m.Fim)}`;
  return { tela: {
    mandatoId: Number(m.MandatoId), pessoa: regras.nomeComTitulo(m.Nome, m.CargoMinisterial), rotulo, lugar: { tipo: lugar.tipo, id: lugar.id, nome: lugar.nome }, situacao,
    vai: [
      !comecou ? { icone: "fechar", forte: "O cargo não chega a começar.", texto: " O que ele daria à pessoa também não vem." }
        : { icone: "fechar", forte: comCadeira ? "O acesso e a cadeira que vieram do cargo acabam na hora." : "O acesso que veio do cargo acaba na hora.",
          texto: " Se a pessoa estiver com o sistema aberto, ela entra de novo." },
      { icone: "cadeado", forte: "O que foi dado à parte em Permissões não muda.", texto: " A senha e o cadastro também ficam." },
      { icone: "maleta", forte: "O cargo volta a ficar vago.", texto: " Outra pessoa pode entrar no mesmo dia." },
      { icone: "doc", forte: "Fica guardado quem tirou, quando e o motivo.", texto: " O termo já assinado e o histórico não se apagam." }
    ]
  } };
}

// POST estrutura/tirar/{mandatoId} { motivo }
async function tirar(pool, visao, mandatoId, motivo, hoje) {
  const p = await preparar(pool, visao, mandatoId, hoje);
  if (p.erro) return p;
  const { m, rotulo, lugar } = p;
  const membroId = Number(m.MembroId);
  const t = new sql.Transaction(pool);
  await t.begin();
  try {
    const rq = () => new sql.Request(t);
    let tirou = false;
    const encerrar = async () => {
      tirou = (await rq().input("id", sql.Int, m.MandatoId).input("hoje", sql.Date, hoje).input("por", sql.Int, visao.membroId || null).query(`
        UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > @hoje THEN Inicio ELSE @hoje END, Motivo = N'TIRADO', EncerradoPor = @por
        OUTPUT INSERTED.MandatoId WHERE MandatoId = @id AND EncerradoEm IS NULL`)).recordset.length > 0;
    };
    // só o cargo da Geral pode administrar os acessos
    const trava = lugar.tipo === "GLOBAL" ? await travaPermissoes.gravarSemZerarQuemAdministra(rq, sql, membroId, hoje, encerrar) : await encerrar();
    if (trava) { await desfazerTransacao(t); return recusa(409, RECUSA_DO_ULTIMO[trava]); }
    if (!tirou) { await desfazerTransacao(t); return JA_ACABOU; }   // outra pessoa tirou no mesmo instante
    if (m.Inicio <= hoje) await auth.revogarSessoesDoMembro({ request: rq }, sql, membroId);
    await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaMandatos", registroId: Number(m.MandatoId), acao: "UPDATE", usuarioId: visao.membroId || null,
      dadosAntes: { cargo: m.CargoDoMandato, posicao: Number(m.Posicao), escopoTipo: m.EscopoTipo, escopoId: m.EscopoId, membroId, inicio: m.Inicio, fim: m.Fim },
      dadosDepois: { tiradoDoCargo: true, encerradoEm: m.Inicio > hoje ? m.Inicio : hoje, motivo: "TIRADO", porque: motivo } });
    await t.commit();
  } catch (e) {
    await desfazerTransacao(t);
    throw e;
  }
  return { status: 200, body: { sucesso: true, mandatoId: Number(m.MandatoId), rotulo, lugar: lugar.nome, nome: regras.nomeComTitulo(m.Nome, m.CargoMinisterial) } };
}

module.exports = { tela, tirar };
