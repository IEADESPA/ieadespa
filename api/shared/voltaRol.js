// shared/voltaRol.js (FASE 10, Membros, missão B, r29-volta e r31-volta) — a VOLTA ao rol de quem saiu. A saída não se desfaz: a pessoa volta como qualquer um que
// volta, com a mesma matrícula, a data de entrada nova, por reconciliação e sem os cargos (decidido em 24/11 e 02/12/2026). O apagamento da saída para na hora.
//
// O sistema reconhece na Fila de cadastros: o pré-cadastro parado por repetição cuja ficha está fora do rol, com o mesmo CPF ou com o mesmo nome e o mesmo
// nascimento. Quem confirma é quem resolve o pré-cadastro (a secretaria da congregação ou a Geral) e alcança a ficha.
// Depois de 1 ano só o nome e a matrícula ficaram (shared/apagamentoSaida.js): o mesmo nome basta para perguntar, e quem confere com a pessoa e confirma é a Geral, a
// única que alcança a ficha sem congregação. A pessoa volta com a ficha a completar (ARROLAMENTO), com o que veio no cadastro.
//
// A saída por decisão disciplinar, ou com um processo que ainda vale, não volta por aqui: é a readmissão, da Secretaria Geral, pela ficha. A resposta não diz a causa.
// Ninguém volta numa congregação que fechou (#370): a Secretaria Geral escolhe outra.
// Travas, sempre nesta ordem: a congregação (como em toda a Fila), a escada de cada pessoa (em ordem de matrícula, como na saída), o pré-cadastro, a ficha e,
// por último, a saída.
const { sql } = require("./db");
const { emTransacao } = require("./transacaoCurta");
const { obterTrava } = require("./financeiroSeguro");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { diasDesde } = require("./estatuto");
const disciplina = require("./disciplina");
const dadosUnicos = require("./dadosUnicos");
const { idadeNoDia } = require("./saidaMembro");
const { ehGeral, noEscopoDaPessoa } = require("./escopoRotas");
const { congregacaoAberta } = require("./congregacaoAberta");
const { MSG: MSG_DA_FILA } = require("./preCadastro");

const DIA = (col) => `CONVERT(char(10), ${col}, 23)`;
const MSG = Object.freeze({
  NAO_E_VOLTA: "Este cadastro não é de alguém que saiu do rol.",
  SO_GERAL: "Esta volta é feita pela Secretaria Geral, na ficha da pessoa.",
  MUDOU: "Isto mudou enquanto você olhava. Atualize a tela.",
  OCUPADA: "Outra alteração desta pessoa está em andamento. Tente de novo em instantes.",
  FILHO: "Escolha só os filhos da lista: os que saíram junto e ainda estão fora do rol."
});

// ---------- o que é puro ----------
/** a linha do pré-cadastro (preCadastroDb.COLUNAS) é de alguém que saiu e está voltando? */
function reconhece(l) {
  if (!l || l.Situacao !== "CORRECAO" || !l.MembroIdRepetido || l.RepetidoStatus !== "DESLIGADO") return false;
  const pendencias = String(l.Pendencias || "").split(",");
  return pendencias.includes("CPF_REPETIDO") || (pendencias.includes("NOME_REPETIDO") && (Number(l.RepetidoApagado) === 1 || (!!l.DataNascimento && l.DataNascimento === l.RepetidoNascimento)));
}
/** quem é batizado volta em comunhão; depois de 1 ano o batismo saiu da ficha, e a secretaria a completa */
const situacaoDaVolta = ({ dataBatismo, etapa = 0 }) => (etapa === 2 ? "ARROLAMENTO" : dataBatismo ? "EM_COMUNHAO" : "CONGREGADO");
const comoSaiu = (motivo) => (/^CARTA_MUDANCA$/.test(motivo || "") ? "com carta" : /^ABANDONO/.test(motivo || "") ? "por abandono" : null);
function montarVolta({ pre, ficha, saida, cargos, filhos, hoje }) {
  const etapa = saida ? saida.etapa : 0;
  const veio = [["Nascimento", etapa === 2 && pre.nascimento], ["CPF", etapa === 2 && pre.temCpf], ["Telefone", pre.telefone], ["E-mail", pre.email], ["Estado civil", pre.estadoCivil]];
  return {
    preCadastroId: pre.preCadastroId, versao: pre.versao, congregacao: pre.congregacao, fechada: !!pre.fechada, origem: pre.origem, criadoEm: pre.criadoEm,
    pessoa: { membroId: ficha.membroId, nome: ficha.nome, sexo: ficha.sexo, idade: idadeNoDia(ficha.nascimento, hoje), saiuEm: ficha.dataSaida },
    dias: ficha.dataSaida ? diasDesde(ficha.dataSaida, hoje) : null, como: comoSaiu(ficha.motivoSaida), etapa, inteira: etapa === 0,
    situacao: situacaoDaVolta({ ...ficha, etapa }), entrada: hoje, cargos, vieram: veio.filter(([, v]) => v).map(([nome]) => nome),
    filhos: filhos.map((f) => ({ membroId: f.membroId, nome: f.nome, sexo: f.sexo, idade: idadeNoDia(f.nascimento, hoje),
      situacao: situacaoDaVolta(f) === "CONGREGADO" ? (f.sexo === "F" ? "congregada" : "congregado") : null }))
  };
}
const listaDeNomes = (json) => { try { const v = JSON.parse(json); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } };
// a carta guarda os cargos do dia da saída; os ativos são os que ficaram vagos
function cargosDaCarta(json) {
  try { return (JSON.parse(json).historico.cargos || []).filter((c) => c.ativo).map((c) => c.nome); } catch { return []; }
}

// ---------- o que as duas portas usam (a fila e a edição da ficha) ----------
/** fecha a saída aberta (a carta e o abandono aprovado) e tira a pessoa da fila do apagamento: nada mais se apaga. `executor`: a transação que muda a ficha */
async function fecharSaidas(executor, membroId, dia) {
  await executor.request().input("m", sql.Int, Number(membroId)).input("dia", sql.Date, dia)
    .query(`UPDATE SaidasDoRol SET VoltouEm = CASE WHEN DiaSaida > @dia THEN DiaSaida ELSE @dia END WHERE MembroId = @m AND VoltouEm IS NULL;
            UPDATE ProcedimentosAbandono SET VoltouEm = CASE WHEN DataHomologacao > @dia THEN DataHomologacao ELSE @dia END
             WHERE MembroId = @m AND Status = N'HOMOLOGADO' AND VoltouEm IS NULL;
            DELETE FROM ApagamentoDoRol WHERE MembroId = @m`);
}

// ---------- a leitura ----------
// a ficha, a disciplina que ainda vale, a saída aberta (a carta ou o abandono; depois de 1 ano, só a marca do apagamento) e os filhos que saíram junto e continuam fora, com a ficha inteira
async function lerFontes(executor, membroId, { travar = false } = {}) {
  const r = await executor.request().input("m", sql.Int, Number(membroId)).query(`
    SELECT m.MembroId, m.Nome, m.Sexo, m.Status, ${DIA("m.DataNascimento")} AS DataNascimento, ${DIA("m.DataSaida")} AS DataSaida, m.MotivoSaida, ${DIA("m.DataBatismo")} AS DataBatismo,
           m.CongregacaoId, ${disciplina.SOB_DISCIPLINA_SQL("m")} AS Disciplina
      FROM MembroReferencia m ${travar ? "WITH (UPDLOCK, HOLDLOCK)" : ""} WHERE m.MembroId = @m;
    SELECT TOP 1 x.SaidaId, x.Dia, x.Etapa, x.Conteudo, x.Cargos FROM (
      SELECT s.SaidaId, ${DIA("s.DiaSaida")} AS Dia, s.EtapaApagamento AS Etapa, s.Conteudo, CAST(NULL AS NVARCHAR(MAX)) AS Cargos FROM SaidasDoRol s WHERE s.MembroId = @m AND s.VoltouEm IS NULL
      UNION ALL
      SELECT NULL, ${DIA("a.DataHomologacao")}, a.EtapaApagamento, NULL, a.CargosNaSaida FROM ProcedimentosAbandono a WHERE a.MembroId = @m AND a.Status = N'HOMOLOGADO' AND a.VoltouEm IS NULL
      UNION ALL
      SELECT NULL, NULL, 2, NULL, NULL FROM ApagamentoDoRol p WHERE p.MembroId = @m AND p.ApagadoEm IS NOT NULL) x
     ORDER BY x.Dia DESC;
    SELECT f.MembroId, f.Nome, f.Sexo, ${DIA("f.DataNascimento")} AS DataNascimento, ${DIA("f.DataBatismo")} AS DataBatismo, c.Nome AS Congregacao, e.Nome AS Extensao
      FROM SaidasDoRol p JOIN SaidasDoRol s ON s.JuntoComSaidaId = p.SaidaId AND s.VoltouEm IS NULL AND s.EtapaApagamento = 0
      JOIN MembroReferencia f ON f.MembroId = s.MembroId AND f.Status = N'DESLIGADO'
      LEFT JOIN Congregacoes c ON c.CongregacaoId = f.CongregacaoId LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = f.ExtensaoId
     WHERE p.MembroId = @m AND p.VoltouEm IS NULL ORDER BY f.DataNascimento, f.MembroId`);
  const rs = r.recordsets || [];
  const f = (rs[0] || [])[0], s = (rs[1] || [])[0];
  if (!f) return null;
  return {
    ficha: { membroId: f.MembroId, nome: f.Nome, sexo: f.Sexo ? String(f.Sexo).trim() : null, status: f.Status, nascimento: f.DataNascimento, dataSaida: f.DataSaida, motivoSaida: f.MotivoSaida,
      dataBatismo: f.DataBatismo, congregacaoId: f.CongregacaoId },
    soGeral: f.MotivoSaida === "EXCLUSAO" || Number(f.Disciplina) === 1,
    saida: s ? { saidaId: s.SaidaId, dia: s.Dia, etapa: Number(s.Etapa) } : null,
    cargos: s ? (s.Conteudo ? cargosDaCarta(s.Conteudo) : listaDeNomes(s.Cargos)) : [],
    filhos: (rs[2] || []).map((x) => ({ membroId: x.MembroId, nome: x.Nome, sexo: x.Sexo ? String(x.Sexo).trim() : null, nascimento: x.DataNascimento, dataBatismo: x.DataBatismo,
      congregacao: x.Congregacao, extensao: x.Extensao }))
  };
}
const aoAlcance = (visao) => (f) => ehGeral(visao) || noEscopoDaPessoa(visao, f.congregacao, f.extensao);

/** a prévia da tela "Uma volta". `l`: a linha do pré-cadastro, já conferida (à vista, por resolver e com a ficha ao alcance). Devolve { ok, volta } ou { ok: false, mensagem } */
async function lerVolta(pool, visao, l, hoje) {
  if (!reconhece(l)) return { ok: false, mensagem: MSG.NAO_E_VOLTA };
  const f = await lerFontes(pool, l.MembroIdRepetido);
  if (!f || f.ficha.status !== "DESLIGADO") return { ok: false, mensagem: MSG.NAO_E_VOLTA };
  if (f.soGeral) return { ok: false, mensagem: MSG.SO_GERAL };
  const pre = { preCadastroId: Number(l.PreCadastroId), versao: l.Versao, congregacao: l.CongregacaoNome, fechada: !l.CongregacaoAtiva, origem: l.Origem, criadoEm: l.CriadoEm, telefone: l.Telefone, email: l.Email,
    estadoCivil: l.EstadoCivil, nascimento: l.DataNascimento, temCpf: !!l.CpfMascarado };
  return { ok: true, volta: montarVolta({ pre, ficha: f.ficha, saida: f.saida, cargos: f.cargos, filhos: f.filhos.filter(aoAlcance(visao)), hoje }) };
}

// ---------- o ato ----------
/**
 * Confirma a volta: a ficha volta ao rol na congregação do pré-cadastro, os filhos escolhidos voltam junto, as saídas se fecham e o pré-cadastro fica aceito com a
 * matrícula de sempre. `congregacaoId`: a congregação que a Geral escolheu no lugar da que fechou. Os contatos do pré-cadastro só entram onde a ficha está vazia. Devolve { ok, matricula, nome, filhos } ou { ok: false, mensagem, conflito }.
 */
async function voltar(pool, visao, { id, versao, filhos = [], congregacaoId = null, papel, por, hoje, lerPreCadastro }) {
  try {
    return await emTransacao(pool, async ({ rq, executor, transacao, desistir }) => {
      const nao = async (mensagem, conflito = false) => { await desistir(); return { ok: false, mensagem, conflito }; };
      const antes = await lerPreCadastro(rq, id);
      if (!antes || !antes.MembroIdRepetido) return nao(MSG.MUDOU, true);
      // a congregação vem primeiro: quem a fecha no mesmo instante espera esta volta, e leva a pessoa junto
      const destino = await congregacaoAberta(rq, congregacaoId || Number(antes.CongregacaoId), { travar: true });
      const mudouDeFila = (x) => !x || Number(x.CongregacaoId) !== Number(antes.CongregacaoId);
      if (!destino) return nao(mudouDeFila(await lerPreCadastro(rq, id)) ? MSG.MUDOU : MSG_DA_FILA.CONGREGACAO_FECHADA, true);
      // a trava da pessoa antes da linha do pré-cadastro, a mesma ordem do apagamento (shared/apagamentoSaida.js), que também grava em PreCadastros
      const matricula = Number(antes.MembroIdRepetido);
      for (const m of [matricula, ...filhos].sort((a, b) => a - b)) if (!(await obterTrava(rq, `escada_${m}`))) return nao(MSG.OCUPADA, true);
      await rq().input("id", sql.Int, id).query("SELECT PreCadastroId FROM PreCadastros WITH (UPDLOCK, HOLDLOCK) WHERE PreCadastroId = @id");
      const l = await lerPreCadastro(rq, id);
      if (mudouDeFila(l) || Number(l.MembroIdRepetido) !== matricula || (versao && String(l.Versao) !== String(versao))) return nao(MSG.MUDOU, true);
      if (!reconhece(l)) return nao(MSG.NAO_E_VOLTA, true);
      const f = await lerFontes(executor, matricula, { travar: true });
      if (!f || f.ficha.status !== "DESLIGADO") return nao(MSG.MUDOU, true);
      if (f.soGeral) return nao(MSG.SO_GERAL);
      const daLista = new Map(f.filhos.filter(aoAlcance(visao)).map((x) => [x.membroId, x]));
      if (filhos.some((m) => !daLista.has(m))) return nao(MSG.FILHO);

      const etapa = f.saida ? f.saida.etapa : 0;
      const voltam = [{ membroId: matricula, dataBatismo: f.ficha.dataBatismo, etapa }, ...filhos.map((m) => ({ ...daLista.get(m), etapa: 0 }))];
      for (const p of voltam) {
        const eTitular = p.membroId === matricula;
        const u = await rq().input("m", sql.Int, p.membroId).input("c", sql.Int, destino.CongregacaoId).input("dia", sql.Date, hoje)
          .input("sit", sql.NVarChar(30), situacaoDaVolta(p)).input("pre", sql.Int, eTitular ? id : null)
          .query(`UPDATE m SET Status = N'ATIVO', SituacaoMembro = @sit, DataAdmissao = @dia, FormaAdmissao = N'RECONCILIACAO', DataAfastamento = NULL,
                    CargoMinisterial = NULL, DepartamentoId = NULL, Funcao = NULL,
                    ExtensaoId = CASE WHEN m.CongregacaoId = @c THEN m.ExtensaoId END, CongregacaoId = @c,
                    Telefone = COALESCE(m.Telefone, p.Telefone), Email = COALESCE(m.Email, p.Email), Cpf = COALESCE(m.Cpf, p.Cpf),
                    DataNascimento = COALESCE(m.DataNascimento, p.DataNascimento), Sexo = COALESCE(m.Sexo, p.Sexo), EstadoCivil = COALESCE(m.EstadoCivil, p.EstadoCivil)
                  FROM MembroReferencia m LEFT JOIN PreCadastros p ON p.PreCadastroId = @pre
                  WHERE m.MembroId = @m AND m.Status = N'DESLIGADO'`);
        if (!u.rowsAffected || !u.rowsAffected[u.rowsAffected.length - 1]) return nao(MSG.MUDOU, true);
        await fecharSaidas(executor, p.membroId, hoje);
        // a ficha que só tinha o nome e a matrícula entra na lista das que faltam completar
        if (p.etapa === 2) {
          await rq().input("m", sql.Int, p.membroId).input("por", sql.Int, por)
            .query("INSERT INTO FichasPendencias (MembroId, Tipo, Origem, Situacao, AbertaPor) VALUES (@m, N'ARROLAMENTO', N'CADASTRO', N'ABERTA', @por)");
        }
        await registrarAuditoriaNaTransacao(transacao, { tabela: "MembroReferencia", registroId: p.membroId, acao: "Voltou ao rol de membros", usuarioId: por,
          dadosDepois: { preCadastroId: id, congregacaoId: destino.CongregacaoId, saiuEm: f.ficha.dataSaida, etapaApagamento: p.etapa, ...(eTitular ? {} : { juntoCom: matricula }) } });
      }
      await rq().input("id", sql.Int, id).input("m", sql.Int, matricula).input("por", sql.Int, por).input("como", sql.NVarChar(12), papel).input("c", sql.Int, destino.CongregacaoId)
        .query(`UPDATE PreCadastros SET Situacao = N'ACEITO', CongregacaoId = @c, Pendencias = NULL, MembroIdResultado = @m, MembroIdRepetido = NULL, PreCadastroRepetidoId = NULL,
                  DecididoEm = SYSUTCDATETIME(), DecididoPor = @por, DecididoComo = @como, AtualizadoEm = SYSUTCDATETIME() WHERE PreCadastroId = @id;
                UPDATE CasosCadastroGeral SET Situacao = N'RESOLVIDO', ResolvidoEm = SYSUTCDATETIME(), ResolvidoPor = @por, Nota = N'A pessoa voltou ao rol com a mesma matrícula.'
                 WHERE PreCadastroId = @id AND Situacao = N'ABERTO'`);
      return { ok: true, matricula, nome: f.ficha.nome, filhos: filhos.map((m) => daLista.get(m).nome) };
    });
  } catch (e) {
    // o contato ou o CPF do pré-cadastro já está em outra ficha: nada mudou
    const campo = dadosUnicos.campoRepetidoDoErro(e);
    if (campo) return { ok: false, mensagem: `${dadosUnicos.CAMPOS[campo].este} do cadastro já está em outra ficha. Corrija o cadastro antes de confirmar a volta.` };
    throw e;
  }
}

module.exports = { MSG, reconhece, situacaoDaVolta, montarVolta, fecharSaidas, lerVolta, voltar };
