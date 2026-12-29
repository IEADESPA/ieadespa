// shared/batismo.js (vB.11 — Esteira de Batismo, Regimento Art. 80)
// Aptidão CALCULADA na leitura, nunca marcação manual (mesmo princípio do
// Art. 7º §1º já usado em todo o resto do sistema). O item IV (conclusão do
// Curso de Discipulado) era atestação manual até a v6.9; agora, quando uma
// trilha de formação está configurada como requisito (TrilhaRequisitos,
// contexto BATISMO_DISCIPULADO), o item é VERIFICADO pela conclusão real da
// trilha. Sem trilha configurada, continua a atestação manual — dita como
// tal no próprio retorno, não escondida atrás de um "ok" genérico.
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const estatuto = require("./estatuto");
const auditoria = require("./auditoria");
const { sha256 } = auditoria;
const trilhas = require("./trilhas");
const auth = require("./auth");
const { ehGeral } = require("./escopoRotas");
const { hojeBrasilia } = require("./dataBrasilia");

const IDADE_MINIMA_BATISMO = 12; // Art. 80 §2º, I

// Auditoria de escopo (02/10/2026): a turma é dado de CONGREGAÇÃO. `turma`: { congregacaoId, congregacaoNome }. Turma com congregação vale para quem alcança essa
// congregação; turma SEM congregação (da igreja toda) só para o nível geral.
function turmaNoEscopo(usuario, turma) {
  if (!turma || !turma.congregacaoId) return ehGeral(usuario);
  return auth.estaNoEscopo(usuario, turma.congregacaoNome);
}
const TIPOS_LOCAL_VEDADOS = ["RIO", "REPRESA"]; // Art. 80 §3º, II-III

// Texto fixo do aceite (Art. 80 §2º, V) — reaproveita a MESMA mecânica de
// hash/trilha de TermosAssinados (vB.6) sem entrar no catálogo de
// shared/termos.js: aquele catálogo gate-ia login de Lideranca
// (exigirLogin -> termosPendentes), e este aceite é sobre virar membro,
// não sobre acesso administrativo — não pode virar pendência de login pra
// quem não tem nada a ver com isso.
const VERSAO_ACEITE_ESTATUTO = "2026-1";
const TEXTO_ACEITE_ESTATUTO =
  "Declaro ter lido e aceito integralmente o Estatuto e o Regimento Interno da IEADESPA, " +
  "comprometendo-me a observá-los como condição do meu vínculo associativo (Regimento, Art. 80 §2º, V).";

// OS MESES DO BATISMO (#247, decisão do responsável de 22/12/2026): a Secretaria Geral escolhe na tela, e valem para todo ano até ela mudar
// (BatismoParametros, migração 227; começa em maio e outubro, os do Art. 80 §3º, I). `pedido`: o request do pool ou da transação.
const NOMES_DOS_MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
function textoDosMeses(meses) {
  const nomes = meses.map((m) => NOMES_DOS_MESES[m - 1]);
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}` : nomes[0];
}
async function lerMeses(pedido, trava = "") {
  const r = await pedido.query(`SELECT Meses FROM BatismoParametros ${trava} WHERE ParametroId = 1`);
  return r.recordset[0].Meses.split(",").map(Number);
}
// A lista que a tela manda: de 1 a 12 meses (números inteiros), em ordem e sem repetir. Lixo: null.
function mesesPedidos(valor) {
  if (!Array.isArray(valor) || !valor.length || valor.length > 12 || !valor.every((m) => Number.isInteger(m) && m >= 1 && m <= 12)) return null;
  return [...new Set(valor)].sort((a, b) => a - b);
}
function mesValidoParaTurma(dataBatismo, meses) {
  return meses.includes(new Date(dataBatismo).getUTCMonth() + 1);   // "AAAA-MM-DD" é lida em UTC: o dia 1º não vira o mês anterior
}
// As turmas abertas, de hoje em diante, em mês que a Geral não escolheu: mudar os meses não as move nem apaga; a tela só avisa.
async function turmasForaDosMeses(pool, meses) {
  const r = await pool.request().input("hoje", sql.Date, hojeBrasilia()).query(`SELECT CONVERT(varchar(10), DataBatismo, 120) AS dataBatismo, Local AS local FROM TurmasBatismo
    WHERE Status = 'ABERTA' AND DataBatismo >= @hoje ORDER BY DataBatismo, TurmaId`);
  return r.recordset.filter((t) => !mesValidoParaTurma(t.dataBatismo, meses));
}
async function mudarMeses(pool, meses, por) {
  const t = new sql.Transaction(pool);
  await t.begin();
  try {
    const antes = await lerMeses(new sql.Request(t), "WITH (UPDLOCK, ROWLOCK)");
    if (antes.join() !== meses.join()) {
      await new sql.Request(t).input("meses", sql.VarChar(30), meses.join()).query(`SET XACT_ABORT ON; UPDATE BatismoParametros SET Meses = @meses WHERE ParametroId = 1`);
      await auditoria.registrarAuditoriaNaTransacao(t, { tabela: "BatismoParametros", registroId: 1, acao: "Mudou os meses do batismo", usuarioId: por,
        dadosAntes: { meses: antes }, dadosDepois: { meses } });
    }
    await t.commit();
  } catch (erro) {
    await desfazerTransacao(t);
    throw erro;
  }
}

function localPermitido(tipoLocal) {
  return !TIPOS_LOCAL_VEDADOS.includes(String(tipoLocal || "").toUpperCase());
}

async function possuiCasamentoCivilRegistrado(pool, membroId) {
  const r = await pool.request().input("id", sql.Int, membroId).query(`
    SELECT 1 FROM Casamentos WHERE MembroId = @id AND (Modalidade = 'CIVIL_E_RELIGIOSO' OR RegistradoCartorio = 1)
  `);
  return r.recordset.length > 0;
}

// candidato: { membroId, dataNascimento, estadoCivil, parecerVidaPregressa, discipuladoConcluidoManual }
async function calcularAptidaoBatismo(pool, candidato) {
  const idade = estatuto.idadeEm(candidato.dataNascimento);
  const idadeOk = idade !== null && idade >= IDADE_MINIMA_BATISMO;

  const precisaCertidaoCivil = candidato.estadoCivil === "UNIAO_ESTAVEL";
  const certidaoCivilOk = !precisaCertidaoCivil || (await possuiCasamentoCivilRegistrado(pool, candidato.membroId));

  const parecerOk = candidato.parecerVidaPregressa === "FAVORAVEL";
  // v6.9 — com trilha configurada, vale a conclusão real (vigente); a
  // atestação manual só vale quando nenhuma trilha foi configurada.
  const formacao = await trilhas.avaliarRequisitos(pool, { contexto: "BATISMO_DISCIPULADO", membroId: candidato.membroId });
  const verificadoPorTrilha = formacao.temRequisitos;
  // Trava 8-B — Art. 70 §5º: o batismo de urgência (com o termo de compromisso do Discipulado Pós-Batismal) não espera o curso
  const urgencia = !!candidato.urgenciaTermoEm;
  const discipuladoOk = urgencia || (verificadoPorTrilha ? !formacao.bloqueado : !!candidato.discipuladoConcluidoManual);

  return {
    apto: idadeOk && certidaoCivilOk && parecerOk && discipuladoOk,
    itens: {
      idadeMinima: { ok: idadeOk, detalhe: idade !== null ? `${idade} anos (mínimo ${IDADE_MINIMA_BATISMO})` : "Data de nascimento ausente" },
      certidaoCivil: {
        ok: certidaoCivilOk,
        detalhe: !precisaCertidaoCivil ? "Não se aplica" : (certidaoCivilOk ? "Casamento civil registrado" : "Coabitante (união estável) sem certidão de casamento civil registrada")
      },
      parecerVidaPregressa: { ok: parecerOk, detalhe: candidato.parecerVidaPregressa || "Pendente" },
      discipulado: {
        ok: discipuladoOk,
        verificadoPorTrilha,
        urgencia,
        detalhe: urgencia
          ? `Batismo de urgência (Regimento, Art. 70 §5º) — termo de compromisso em ${String(candidato.urgenciaTermoEm).split("-").reverse().join("/")}: o Discipulado Pós-Batismal é obrigatório depois`
          : verificadoPorTrilha
          ? (discipuladoOk
              ? "Verificado pela trilha de formação" + (formacao.alertas.length ? ` (atenção: ${formacao.alertas.join("; ")})` : "")
              : formacao.mensagemBloqueio)
          : (discipuladoOk ? "Atestado manualmente (nenhuma trilha de discipulado configurada como requisito)" : "Pendente")
      }
    }
  };
}

async function registrarAceiteEstatuto(pool, membroId) {
  const hash = sha256(TEXTO_ACEITE_ESTATUTO);
  const inserido = await pool.request()
    .input("membroId", sql.Int, membroId)
    .input("tipo", sql.NVarChar(40), "ACEITE_ESTATUTO_MEMBRESIA")
    .input("versao", sql.NVarChar(20), VERSAO_ACEITE_ESTATUTO)
    .input("hash", sql.NVarChar(64), hash)
    .query(`INSERT INTO TermosAssinados (MembroId, TipoTermo, VersaoTermo, HashConteudo)
            OUTPUT INSERTED.TermoAssinadoId VALUES (@membroId, @tipo, @versao, @hash)`);
  return inserido.recordset[0].TermoAssinadoId;
}

// A DATA DE ENTRADA PELO BATISMO (decisão dele de 24/11/2026, volta 5): a admissão no rol é quando a pessoa se torna membro. Quem se converteu na nossa igreja
// (o congregado; e quem está com o arrolamento a completar, que ainda não é membro) é admitido no batismo nas águas: a data de entrada (DataAdmissao) passa a
// ser a data do batismo, também por cima de uma data anterior de congregado (ex.: veio em 2006, foi batizado em 2010: a admissão é 2010, e os 90 dias da
// Assembleia contam do batismo; a data de antes fica na trilha). Quem já entrou como membro por outro caminho — carta de mudança ou aclamação (veio de outra
// igreja: a data de entrada é a da chegada, que a secretaria registra) e reconciliação (a volta, com a data dela) — fica com a forma e a data dele.
// E quem JÁ é membro (em comunhão ou sem comunhão) com a data de entrada fica com a forma e a data dele, qualquer que seja a forma (menor 4 do portão da volta
// 5: a ficha antiga com a forma em branco perdia a data e os 90 dias). O membro sem data nenhuma segue como antes (a forma batismo e a data do batismo): não
// foi decidido (pergunta aberta da volta 6).
const FORMAS_DE_OUTRO_CAMINHO = ["CARTA_MUDANCA", "ACLAMACAO", "RECONCILIACAO"];
const JA_MEMBRO = ["EM_COMUNHAO", "SEM_COMUNHAO"];
function jaEraMembro(antes) {
  return !!antes && JA_MEMBRO.includes(antes.situacao);
}
// antes: { situacao, formaAdmissao, dataAdmissao } ("AAAA-MM-DD" ou null); dataBatismo: "AAAA-MM-DD". Devolve { formaAdmissao, dataAdmissao }.
function entradaPeloBatismo(antes, dataBatismo) {
  const a = antes || {};
  if (FORMAS_DE_OUTRO_CAMINHO.includes(a.formaAdmissao)) return { formaAdmissao: a.formaAdmissao, dataAdmissao: a.dataAdmissao || null };
  if (jaEraMembro(a) && a.dataAdmissao) return { formaAdmissao: a.formaAdmissao || null, dataAdmissao: a.dataAdmissao };
  return { formaAdmissao: "BATISMO", dataAdmissao: dataBatismo };
}

// AS DUAS DATAS (resposta dele de 25/11/2026, volta 6): a admissão (a que conta os 90 dias) é a do batismo; a ficha guarda TAMBÉM a data da conversão (desde
// quando a pessoa é congregada), só para a caminhada — a ficha 360 a lê do marco CONVERSAO (MarcosMembro, shared/linhaDoTempo.js) — sem contar para o rol nem
// para o voto. O batismo do CONGREGADO que tinha uma data de entrada anterior (a de quando chegou) guarda essa data como a conversão, em vez de deixá-la só na
// trilha. Só do congregado: a data que veio do sistema pago para quem está em arrolamento tem sentido desconhecido (pergunta aberta). Devolve a data
// ("AAAA-MM-DD") ou null. Quem grava confere que ainda não há conversão registrada (nunca por cima).
// Menor 2 do portão da volta 7: a conversão vem ANTES do batismo (no máximo no mesmo dia) e nunca no futuro (`hoje`: o dia de Brasília). A data de antes que
// fura isso (a ficha com data errada, a turma lançada com atraso) não vira conversão — a regra devolve null, nunca um erro: o batismo segue e a data fica na
// trilha. Sem a data do batismo não há como conferir: null.
function conversaoPeloBatismo(antes, entrada, dataBatismo, hoje) {
  const a = antes || {};
  if (a.situacao !== "CONGREGADO" || !a.dataAdmissao || !dataBatismo || !hoje) return null;
  if (a.dataAdmissao > dataBatismo || a.dataAdmissao > hoje) return null;
  return entrada && entrada.dataAdmissao !== a.dataAdmissao ? a.dataAdmissao : null;
}
// o texto vai para a ficha 360 ("data · texto"): curto, para a pessoa ler
const DESCRICAO_CONVERSAO = "Congregado desde esta data.";
// A MESMA regra para a conversão lançada ou corrigida à mão (RegistrarMarcoMembro, EditarMarcoMembro; volta 9, decisão de 25/11): nunca no futuro e nunca
// depois do batismo (no mesmo dia vale). `data` e `dataBatismo`: "AAAA-MM-DD" ou nulo; `hoje`: o dia de Brasília. Devolve a mensagem da recusa ou null.
const dataBR = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
function recusaDaConversao(data, dataBatismo, hoje) {
  if (!data) return null;
  const d = String(data).slice(0, 10);
  if (d > hoje) return "A data da conversão não pode ser no futuro.";
  if (dataBatismo && d > String(dataBatismo).slice(0, 10)) return `A conversão vem antes do batismo: esta pessoa foi batizada em ${dataBR(String(dataBatismo).slice(0, 10))}.`;
  return null;
}

// Efetivação (Art. 7º, II) — ao REALIZAR a turma, todo candidato já APROVADO nela vira Membro em Comunhão automaticamente: DataBatismo e FormaAdmissao vêm do
// próprio fluxo, "sem digitação posterior" (mesmo texto da versão), e a data de entrada pela regra acima. Quem não foi aprovado a tempo NÃO é efetivado — fica
// pra reatribuir numa turma seguinte (Status volta a AGUARDANDO_TURMA fora daqui, ação separada).
// Cada candidato numa TRANSAÇÃO própria (menor 6 da revisão do portão de 24/11/2026: antes a trilha ia depois do COMMIT): a ficha lida com trava, a situação, a
// forma e a data de entrada, a pendência ARROLAMENTO fechada como COMPLETADA (a ficha que veio do sistema pago e ainda não tinha sido completada), a trilha
// (com a forma e a data de antes: a data anterior de congregado só sobrevive nela, porque o banco não tem coluna de conversão) e o BATIZADO do candidato.
// Um erro desfaz só o candidato da vez (os anteriores já ficaram) e sobe. `por`: quem realizou a turma.
const NOTA_BATISMO = "Completada pelo batismo: em comunhão, a forma batismo e a data de entrada igual à do batismo.";
const NOME_DA_FORMA = { CARTA_MUDANCA: "carta de mudança", ACLAMACAO: "aclamação", RECONCILIACAO: "reconciliação" };
// A nota da pendência fechada diz o que ficou de verdade naquela ficha (a forma e a data do batismo, ou as de antes de quem entrou por outro caminho ou já
// era membro). Sem a data de entrada (ficha antiga com a forma e sem a data), a nota avisa: a data não se inventa. `dataBatismo` (opcional): sem ela, a forma
// batismo é lida como a do batismo de agora.
function notaDoBatismo(e, dataBatismo = null) {
  const forma = e && e.formaAdmissao;
  const nome = NOME_DA_FORMA[forma];
  if (nome) {
    if (!e.dataAdmissao) return `Completada pelo batismo: em comunhão; a forma de entrada (${nome}) fica, e a data de entrada está em branco: registre na ficha a data de entrada.`;
    return `Completada pelo batismo: em comunhão; a forma de entrada (${nome}) e a data de entrada de antes ficam.`;
  }
  if (forma === "BATISMO" && (!dataBatismo || e.dataAdmissao === dataBatismo)) return NOTA_BATISMO;
  if (forma === "BATISMO") return "Completada pelo batismo: em comunhão; a forma de entrada (batismo) e a data de entrada de antes ficam.";
  return "Completada pelo batismo: em comunhão; a data de entrada de antes fica.";
}
async function efetivarTurma(pool, turmaId, por = null) {
  const turma = (await pool.request().input("id", sql.Int, turmaId)
    .query(`SELECT CONVERT(varchar(10), DataBatismo, 120) AS DataBatismo FROM TurmasBatismo WHERE TurmaId = @id`)).recordset[0];
  if (!turma) return 0;
  const aprovados = (await pool.request().input("turmaId", sql.Int, turmaId).query(`
    SELECT CandidatoId, MembroId FROM CandidatosBatismo WHERE TurmaId = @turmaId AND Status = 'APROVADO'
  `)).recordset;
  const dataBatismo = turma.DataBatismo instanceof Date ? turma.DataBatismo.toISOString().slice(0, 10) : String(turma.DataBatismo).slice(0, 10);
  const hoje = hojeBrasilia();   // o dia da conferência da conversão (nada no futuro), um só para a turma inteira

  for (const candidato of aprovados) {
    const t = new sql.Transaction(pool);
    await t.begin();
    try {
      const rq = () => new sql.Request(t);
      const f = (await rq().input("id", sql.Int, candidato.MembroId).query(`SET XACT_ABORT ON;
        SELECT SituacaoMembro, FormaAdmissao, CONVERT(varchar(10), DataAdmissao, 120) AS DataAdmissao
        FROM MembroReferencia WITH (UPDLOCK, HOLDLOCK) WHERE MembroId = @id`)).recordset[0] || {};
      const antes = { situacaoMembro: f.SituacaoMembro || null, formaAdmissao: f.FormaAdmissao || null, dataAdmissao: f.DataAdmissao || null };
      const lida = { situacao: antes.situacaoMembro, formaAdmissao: antes.formaAdmissao, dataAdmissao: antes.dataAdmissao };
      const e = entradaPeloBatismo(lida, dataBatismo);
      const conversao = conversaoPeloBatismo(lida, e, dataBatismo, hoje);
      await rq().input("id", sql.Int, candidato.MembroId).input("dataBatismo", sql.Date, dataBatismo).input("forma", sql.NVarChar(30), e.formaAdmissao)
        .input("dataAdmissao", sql.Date, e.dataAdmissao)
        .query(`SET XACT_ABORT ON;
                UPDATE MembroReferencia SET SituacaoMembro = 'EM_COMUNHAO', DataBatismo = @dataBatismo, FormaAdmissao = @forma, DataAdmissao = @dataAdmissao WHERE MembroId = @id;`);
      const p = (await rq().input("id", sql.Int, candidato.MembroId).input("por", sql.Int, por).input("nota", sql.NVarChar(300), notaDoBatismo(e, dataBatismo))
        .query(`SET XACT_ABORT ON;
                UPDATE FichasPendencias SET Situacao = N'RESOLVIDA', Resolucao = N'COMPLETADA', ResolvidaEm = SYSUTCDATETIME(), ResolvidaPor = @por, Nota = @nota
                WHERE MembroId = @id AND Tipo = N'ARROLAMENTO' AND Situacao = N'ABERTA';
                SELECT @@ROWCOUNT AS resolvidas;`)).recordset[0];
      const completouArrolamento = Number(p && p.resolvidas) > 0;
      let conversaoGuardada = false;
      if (conversao) {
        const g = (await rq().input("id", sql.Int, candidato.MembroId).input("descricao", sql.NVarChar(500), DESCRICAO_CONVERSAO).input("data", sql.Date, conversao)
          .input("por", sql.Int, por)
          .query(`SET XACT_ABORT ON;
                  INSERT INTO MarcosMembro (MembroId, Tipo, Descricao, DataMarco, DataAproximada, CriadoPor)
                  SELECT @id, N'CONVERSAO', @descricao, @data, 0, @por
                  WHERE NOT EXISTS (SELECT 1 FROM MarcosMembro WITH (UPDLOCK, HOLDLOCK) WHERE MembroId = @id AND Tipo = N'CONVERSAO');
                  SELECT @@ROWCOUNT AS gravado;`)).recordset[0];
        conversaoGuardada = Number(g && g.gravado) > 0;
      }
      await auditoria.registrarAuditoriaNaTransacao(t, { tabela: "MembroReferencia", registroId: candidato.MembroId, usuarioId: por,
        acao: completouArrolamento ? "O batismo completou o arrolamento" : jaEraMembro(lida) ? "O batismo foi registrado na ficha de quem já era membro" : "O batismo admitiu o membro",
        dadosAntes: antes, dadosDepois: Object.assign({ situacaoMembro: "EM_COMUNHAO", formaAdmissao: e.formaAdmissao, dataAdmissao: e.dataAdmissao, turmaId },
          conversaoGuardada ? { conversao } : {}) });
      await rq().input("id", sql.Int, candidato.CandidatoId).query(`SET XACT_ABORT ON; UPDATE CandidatosBatismo SET Status = 'BATIZADO' WHERE CandidatoId = @id`);
      await t.commit();
    } catch (erro) {
      await desfazerTransacao(t);
      throw erro;
    }
  }
  return aprovados.length;
}

module.exports = {
  efetivarTurma, entradaPeloBatismo, conversaoPeloBatismo, recusaDaConversao, notaDoBatismo, FORMAS_DE_OUTRO_CAMINHO, turmaNoEscopo,
  IDADE_MINIMA_BATISMO, TIPOS_LOCAL_VEDADOS,
  textoDosMeses, lerMeses, mesesPedidos, turmasForaDosMeses, mudarMeses, mesValidoParaTurma, localPermitido, possuiCasamentoCivilRegistrado,
  calcularAptidaoBatismo, registrarAceiteEstatuto,
  TEXTO_ACEITE_ESTATUTO, VERSAO_ACEITE_ESTATUTO
};
