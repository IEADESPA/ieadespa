// shared/disciplina.js
// Único lugar com a regra de "processo disciplinar ativo" (evita duplicar a lógica em
// GestaoPessoas, GestaoElegiveisAssembleia, ComposicaoCLI e universo.js).
// "Prazo indeterminado" não é uma coluna própria: é DataTerminoPrevisao NULL
// com Resultado=SANCAO (permanece ativo até alguém ajustar o prazo explicitamente,
// via EvoluirProcessoDisciplinar ação AJUSTAR_PRAZO).
//
// v3.4 — granularizado por TiposPenalidade (Art. 95 §2º): Advertência nunca
// suspende (não impede Ceia); Disciplina Rigorosa fica ativo indefinidamente
// até a Prova de Reintegração Ética ser APROVADA (Art. 77 — sem prazo fixo de
// dias, por isso ignora DataTerminoPrevisao); qualquer outro código (Suspensão
// Temporária) ou PenalidadeId NULL (dado incompleto — fail-safe, nunca libera
// sozinho) usa a regra de prazo por dias que já existia.
const { sql } = require("./db");

// Trava 8-A (migração 160): a decisão do TER que o CEI RECUSOU homologar (Art. 94, II) não tem efeito — CEIRecusouEm preenchido tira o processo daqui. Antes, a
// recusa gravava o mesmo 0 de "pendente" e a pessoa ficava sob disciplina para sempre.
const CONDICAO_SQL_ATIVO = `(CEIRecusouEm IS NULL AND (
  Status = 'EM_ANDAMENTO'
  OR Status = 'AFASTAMENTO_CAUTELAR'
  OR (Status = 'JULGADO' AND Resultado = 'EXCLUSAO')
  OR (Status = 'JULGADO' AND Resultado = 'SANCAO' AND (tp.Codigo IS NULL OR tp.Codigo <> 'ADVERTENCIA') AND (
        (tp.Codigo = 'DISCIPLINA_RIGOROSA' AND (ResultadoProvaReintegracao IS NULL OR ResultadoProvaReintegracao = 'REPROVADO'))
        OR (
          (tp.Codigo IS NULL OR tp.Codigo <> 'DISCIPLINA_RIGOROSA')
          AND (DataTerminoPrevisao IS NULL OR DataTerminoPrevisao >= CAST(SYSUTCDATETIME() AS DATE))
        )
      ))
))`;

// Decisão do responsável (29/10/2026) — Regimento Art. 77: "o cumprimento do tempo da pena disciplinar encerra a punição, mas não devolve automaticamente a
// função". Terminado o prazo de uma SUSPENSÃO (sanção que não é advertência nem Disciplina Rigorosa — essa já fica ativa até a prova), o obreiro entra na
// "Carência Administrativa" (§ 1º): a punição acabou (volta a ser membro em dia — Ceia, voto), mas ele continua FORA DAS FUNÇÕES até a aprovação na Prova de
// Reintegração Ética da AFM (§ 2º). Mesmas colunas sem alias do CONDICAO_SQL_ATIVO (precisa de TiposPenalidade como `tp`).
const CARENCIA_SQL = `(CEIRecusouEm IS NULL AND Status = 'JULGADO' AND Resultado = 'SANCAO'
  AND (tp.Codigo IS NULL OR tp.Codigo NOT IN ('ADVERTENCIA', 'DISCIPLINA_RIGOROSA'))
  AND DataTerminoPrevisao IS NOT NULL AND DataTerminoPrevisao < CAST(SYSUTCDATETIME() AS DATE)
  AND ISNULL(ResultadoProvaReintegracao, '') <> 'APROVADO')`;

// Trava 8-A (revisão): a exclusão julgada ANTES da última admissão (a readmissão, que só o nível geral registra — GestaoPessoas) já não conta. `m`: o alias de
// MembroReferencia na consulta de quem chama; as colunas do processo ficam sem alias, como no CONDICAO_SQL_ATIVO.
const foraDaReadmissao = (m) => `NOT (ISNULL(Resultado, '') = 'EXCLUSAO' AND ISNULL(DataConclusao, '99991231') < ISNULL(${m}.DataAdmissao, '19000101'))`;

// O que conta como disciplina na CARTA DE RECOMENDAÇÃO (#241), o único ponto desta escolha: o processo ainda não julgado também conta (resposta do responsável de
// 26/11/2026, confirmada em 22/12/2026), e a carta diz "Observação". Só a carta usa esta lista.
const STATUS_DO_PROCESSO_NA_CARTA = ["EM_ANDAMENTO", "AFASTAMENTO_CAUTELAR", "JULGADO"];

// A pessoa de alias `m` (MembroReferencia) está sob disciplina agora, para a carta? A mesma pergunta do membrosSobDisciplina, para uma pessoa só, dentro da consulta
// de quem chama.
const SOB_DISCIPLINA_SQL = (m) => `CASE WHEN EXISTS (SELECT 1 FROM ProcessosDisciplinares LEFT JOIN TiposPenalidade tp ON tp.PenalidadeId = ProcessosDisciplinares.PenalidadeId
  WHERE ProcessosDisciplinares.MembroId = ${m}.MembroId AND ProcessosDisciplinares.Status IN ('${STATUS_DO_PROCESSO_NA_CARTA.join("', '")}') AND ${CONDICAO_SQL_ATIVO} AND ${foraDaReadmissao(m)}) THEN 1 ELSE 0 END`;

// A pessoa de alias `m` foi excluída (a exclusão julgada que já produz efeito)? A votada pelo TER só vale depois da homologação do CEI (HomologadoPeloCEI = 0 é a
// pendente; NULL, a que não passa por ele), e a de antes da readmissão já não conta. Com recurso, o processo está EM_RECURSO e a exclusão não vale.
const EXCLUIDO_SQL = (m) => `CASE WHEN EXISTS (SELECT 1 FROM ProcessosDisciplinares WHERE ProcessosDisciplinares.MembroId = ${m}.MembroId
  AND ProcessosDisciplinares.Status = 'JULGADO' AND Resultado = 'EXCLUSAO' AND CEIRecusouEm IS NULL AND ISNULL(HomologadoPeloCEI, 1) = 1 AND ${foraDaReadmissao(m)}) THEN 1 ELSE 0 END`;

// As colunas que a regra da carta lê (shared/cartaSituacao.js), para a consulta de quem chama; nenhuma sai na resposta (comSituacaoDaCarta)
const COLUNAS_DA_CARTA = (m) => `${m}.Status AS statusNoRol, ${SOB_DISCIPLINA_SQL(m)} AS sobDisciplina, ${EXCLUIDO_SQL(m)} AS excluido`;

async function membrosSobDisciplina(pool) {
  const result = await pool.request().query(
    `SELECT DISTINCT ProcessosDisciplinares.MembroId AS MembroId
     FROM ProcessosDisciplinares
     LEFT JOIN TiposPenalidade tp ON tp.PenalidadeId = ProcessosDisciplinares.PenalidadeId
     WHERE ${CONDICAO_SQL_ATIVO}
       -- a readmissão (Trava 8-A), sem juntar MembroReferencia aqui: as colunas do CONDICAO_SQL_ATIVO não têm alias (Status ficaria ambíguo)
       AND NOT EXISTS (SELECT 1 FROM MembroReferencia mr WHERE mr.MembroId = ProcessosDisciplinares.MembroId AND ISNULL(ProcessosDisciplinares.Resultado, '') = 'EXCLUSAO'
                       AND ISNULL(ProcessosDisciplinares.DataConclusao, '99991231') < ISNULL(mr.DataAdmissao, '19000101'))`
  );
  return new Set(result.recordset.map(r => r.MembroId));
}

// Trava 9-B — os mesmos membros, com o mês (AAAA-MM) da abertura do processo mais antigo que conta: o Map responde a .has() como o Set acima e diz desde quando.
// Serve ao sustento missionário do envio encerrado pela vacância por disciplina — os meses em que o processo já corria ficam parados (não se pagam na saída).
async function membrosSobDisciplinaDesde(pool) {
  const result = await pool.request().query(
    `SELECT ProcessosDisciplinares.MembroId AS MembroId, CONVERT(char(7), MIN(ProcessosDisciplinares.DataAbertura), 120) AS Desde
     FROM ProcessosDisciplinares
     LEFT JOIN TiposPenalidade tp ON tp.PenalidadeId = ProcessosDisciplinares.PenalidadeId
     WHERE ${CONDICAO_SQL_ATIVO}
       AND NOT EXISTS (SELECT 1 FROM MembroReferencia mr WHERE mr.MembroId = ProcessosDisciplinares.MembroId AND ISNULL(ProcessosDisciplinares.Resultado, '') = 'EXCLUSAO'
                       AND ISNULL(ProcessosDisciplinares.DataConclusao, '99991231') < ISNULL(mr.DataAdmissao, '19000101'))
     GROUP BY ProcessosDisciplinares.MembroId`
  );
  return new Map(result.recordset.map(r => [r.MembroId, r.Desde]));
}

module.exports = { CONDICAO_SQL_ATIVO, CARENCIA_SQL, SOB_DISCIPLINA_SQL, COLUNAS_DA_CARTA, STATUS_DO_PROCESSO_NA_CARTA, foraDaReadmissao, membrosSobDisciplina, membrosSobDisciplinaDesde };
