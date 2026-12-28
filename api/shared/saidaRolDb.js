// shared/saidaRolDb.js (FASE 10, Membros, missão B: a saída com a carta, 26/11/2026) — a leitura da ficha para a fotografia da carta, num pedido só (regra 1
// do Banco: sem uma consulta por cargo). Chamada DENTRO da transação da saída e ANTES da vacância (shared/vacancia.js zera a função e encerra os cargos).
// As regras e a montagem são puras (shared/saidaMembro.js::montarConteudoDaCarta); aqui só se lê e se normaliza.
//
// O que é "cargo" na carta (proposta da missão B, pergunta 6, "para conferir"): o mesmo que a vacância encerra — os cargos com acesso (Lideranca, com o
// papel), os da Estrutura (EstruturaMandatos: dirigente, secretário, tesoureiro, a diretoria da área e a da Geral), os assentos nos órgãos, o professor de turma da EBD e o corpo docente do seminário. As funções eclesiásticas vêm do histórico do cargo
// ministerial (CargosMinisteriaisHistorico), com a data. O grau é o escopo do cargo (shared/nivelDoCargo.js::ordemDoCargo); o assento em órgão conta como
// geral; a turma da EBD, como a congregação.
const { ordemDoCargo } = require("./nivelDoCargo");
const { rotuloDoCargo, nomeComTitulo, CARGO_DIRIGENTE } = require("./estrutura");
const { somarDias } = require("./abandonoDigital");
const { ROTULO_CARGO } = require("./escada");
const { apresentacaoDaPessoa } = require("./saidaMembro");

const { diaBrasiliaSql: DIA_BR } = require("./dataBrasilia");
const DIA = (col) => `CONVERT(varchar(10), ${col}, 120)`;
const GRAU_LOCAL = ordemDoCargo("CONGREGACAO");
const GRAU_GERAL = ordemDoCargo("GLOBAL");

// a disciplina ativa (a mesma regra de shared/disciplina.js::CONDICAO_SQL_ATIVO), a mais recente — sem a exclusão julgada ANTES da última admissão (a
// readmissão da Trava 8-A, como em disciplina.membrosSobDisciplina): o readmitido não sai "em disciplina" por causa da exclusão antiga
const SQL_DISCIPLINA = `SELECT TOP 1 p.Status, p.Resultado, ${DIA("p.DataConclusao")} AS DataConclusao, ${DIA("p.DataTerminoPrevisao")} AS DataTerminoPrevisao,
         tp.Codigo AS Penalidade
  FROM ProcessosDisciplinares p LEFT JOIN TiposPenalidade tp ON tp.PenalidadeId = p.PenalidadeId
  WHERE p.MembroId = @id AND ${require("./disciplina").CONDICAO_SQL_ATIVO}
    AND NOT EXISTS (SELECT 1 FROM MembroReferencia mr WHERE mr.MembroId = p.MembroId AND ISNULL(p.Resultado, '') = 'EXCLUSAO'
                    AND ISNULL(p.DataConclusao, '99991231') < ISNULL(mr.DataAdmissao, '19000101'))
  ORDER BY p.DataAbertura DESC`;

// os cargos da Estrutura que a pessoa teve ou tem até o dia da saída. Fora: o posto por engano (ERRO), o acesso sem cargo (PerfilCargoId), o do ano que vem e o
// tirado antes de começar (acaba no próprio dia em que começaria: nunca foi exercido)
const SQL_MANDATOS = `SELECT ec.Nome AS Cargo, ec.Posicoes, em.Posicao, em.EscopoTipo,
         CASE em.EscopoTipo WHEN N'CONGREGACAO' THEN cg.Nome WHEN N'AREA' THEN ar.Nome END AS Escopo,
         ${DIA("em.Inicio")} AS Inicio, ${DIA("em.Fim")} AS Fim, ${DIA("em.EncerradoEm")} AS EncerradoEm
  FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId
  LEFT JOIN Congregacoes cg ON em.EscopoTipo = N'CONGREGACAO' AND cg.CongregacaoId = em.EscopoId
  LEFT JOIN Areas ar ON em.EscopoTipo = N'AREA' AND ar.AreaId = em.EscopoId
  WHERE em.MembroId = @id AND em.PerfilCargoId IS NULL AND ISNULL(em.Motivo, N'') <> N'ERRO' AND em.Inicio <= @dia
    AND (em.EncerradoEm IS NULL OR em.EncerradoEm > em.Inicio)`;

// o mesmo cargo nos dois cadastros: "Dirigente de Congregação (Vila Nova)" (o acesso antigo) é o "Dirigente (Vila Nova)" da Estrutura
const chaveDoCargo = (c) => c.nome.replace(/^Dirigente de Congregação/, CARGO_DIRIGENTE).toLowerCase();
/**
 * os cargos do acesso antigo com os da Estrutura: o mandato é por ano, e o mesmo cargo em anos seguidos vira um período só; o cargo de hoje que está nos dois
 * cadastros aparece uma vez, com o nome da Estrutura e o começo mais antigo.
 */
function juntarCargos(antigos, daEstrutura) {
  const juntos = [];
  for (const c of [...daEstrutura].sort((x, y) => String(x.inicio).localeCompare(String(y.inicio)))) {
    const antes = juntos.find((j) => j.nome === c.nome && j.fim && c.inicio && c.inicio <= somarDias(j.fim, 1));
    if (antes) Object.assign(antes, { fim: c.fim, ativo: c.ativo });
    else juntos.push({ ...c });
  }
  const restantes = antigos.filter((a) => {
    const mesmo = a.ativo && juntos.find((j) => j.ativo && chaveDoCargo(j) === chaveDoCargo(a));
    if (mesmo && a.inicio && a.inicio < mesmo.inicio) mesmo.inicio = a.inicio;
    return !mesmo;
  });
  return [...restantes, ...juntos];
}

/** as fontes da carta de uma pessoa, já normalizadas; null se a pessoa não existe. `executor`: a transação (ou o pool). `dia`: o dia da saída (Brasília) */
async function lerFontesDaCarta(executor, sql, membroId, dia) {
  const lotes = [
    `SELECT m.MembroId, m.Nome, m.Sexo, ${DIA("m.DataNascimento")} AS DataNascimento, m.Status, m.SituacaoMembro, m.CongregacaoId, c.Nome AS Congregacao,
            a.Nome AS Area, m.FormaAdmissao, ${DIA("m.DataAdmissao")} AS DataAdmissao, ${DIA("m.DataBatismo")} AS DataBatismo, m.EstadoCivil, m.CargoMinisterial,
            ${DIA("m.DataAfastamento")} AS DataAfastamento
     FROM MembroReferencia m LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId LEFT JOIN Areas a ON a.AreaId = c.AreaId
     WHERE m.MembroId = @id`,
    `SELECT TOP 1 t.Local FROM CandidatosBatismo cb JOIN TurmasBatismo t ON t.TurmaId = cb.TurmaId AND t.Status = N'REALIZADA'
     WHERE cb.MembroId = @id ORDER BY t.DataBatismo DESC`,
    `SELECT TOP 1 ${DIA("DataMarco")} AS DataMarco, DataAproximada FROM MarcosMembro WHERE MembroId = @id AND Tipo = N'BATISMO_ESPIRITO_SANTO' ORDER BY DataMarco`,
    `SELECT Cargo, ${DIA("Desde")} AS Desde FROM CargosMinisteriaisHistorico WHERE MembroId = @id`,
    `SELECT COALESCE(p.Nome, l.Tipo) AS Nome, l.EscopoTipo,
            CASE l.EscopoTipo WHEN N'CONGREGACAO' THEN cg.Nome WHEN N'AREA' THEN ar.Nome END AS Escopo,
            ${DIA_BR("l.CriadoEm")} AS Inicio, ${DIA("l.AtivoAte")} AS AtivoAte
     FROM Lideranca l LEFT JOIN Papeis p ON p.PapelId = l.PapelId
     LEFT JOIN Congregacoes cg ON l.EscopoTipo = N'CONGREGACAO' AND cg.CongregacaoId = l.EscopoId
     LEFT JOIN Areas ar ON l.EscopoTipo = N'AREA' AND ar.AreaId = l.EscopoId
     WHERE l.MembroId = @id`,
    `SELECT o.Nome AS Orgao, a.CargoOuFuncao, ${DIA("a.DataInicio")} AS Inicio, ${DIA("a.DataFim")} AS Fim
     FROM Assentos a JOIN Orgaos o ON o.OrgaoId = a.OrgaoId WHERE a.MembroId = @id`,
    `SELECT t.Nome AS Turma, c.Nome AS Congregacao, ${DIA_BR("p.DesignadoEm")} AS Inicio, ${DIA_BR("p.EncerradoEm")} AS Fim, p.Ativo
     FROM EbdTurmaProfessores p JOIN EbdTurmas t ON t.TurmaId = p.TurmaId LEFT JOIN Congregacoes c ON c.CongregacaoId = t.CongregacaoId WHERE p.MembroId = @id`,
    `IF OBJECT_ID(N'dbo.AFMCorpoDocente', N'U') IS NOT NULL
       SELECT Papel, ${DIA("DataInicio")} AS Inicio, ${DIA("DataFim")} AS Fim FROM AFMCorpoDocente WHERE MembroId = @id
     ELSE SELECT CAST(NULL AS NVARCHAR(8)) AS Papel, CAST(NULL AS varchar(10)) AS Inicio, CAST(NULL AS varchar(10)) AS Fim WHERE 1 = 0`,
    SQL_DISCIPLINA,
    // a congregação da chegada: a de origem da primeira transferência concluída; sem transferência, a de hoje
    `IF OBJECT_ID(N'dbo.TransferenciasCongregacao', N'U') IS NOT NULL
       SELECT TOP 1 co.Nome AS Origem FROM TransferenciasCongregacao t JOIN Congregacoes co ON co.CongregacaoId = t.CongregacaoOrigemId
       WHERE t.MembroId = @id AND t.Situacao = N'CONCLUIDA' ORDER BY t.DecididoEm
     ELSE SELECT CAST(NULL AS NVARCHAR(200)) AS Origem WHERE 1 = 0`,
    // a apresentação (a chegada do congregado, decisão de 02/12): a tabela não tem a matrícula da criança; vale a do pai ou da mãe da pessoa (o vínculo
    // PAI_FILHO, o mesmo de lerFamiliaDaSaida) com o mesmo nascimento. O nome se compara em JS, sem acento (saidaMembro.apresentacaoDaPessoa)
    `IF OBJECT_ID(N'dbo.ApresentacoesCrianca', N'U') IS NOT NULL
       SELECT a.NomeCrianca, ${DIA("a.DataApresentacao")} AS DataApresentacao, co.Nome AS Congregacao
       FROM ApresentacoesCrianca a JOIN MembroReferencia m ON m.MembroId = @id AND m.DataNascimento = a.DataNascimento
       LEFT JOIN Congregacoes co ON co.CongregacaoId = a.CongregacaoId
       WHERE EXISTS (SELECT 1 FROM VinculosFamiliares v JOIN TiposVinculoFamiliar t ON t.TipoVinculoId = v.TipoVinculoId AND t.Codigo = N'PAI_FILHO'
                     WHERE v.MembroParenteId = @id AND v.MembroId IN (a.MembroIdPai, a.MembroIdMae))
     ELSE SELECT CAST(NULL AS NVARCHAR(200)) AS NomeCrianca, CAST(NULL AS varchar(10)) AS DataApresentacao, CAST(NULL AS NVARCHAR(200)) AS Congregacao WHERE 1 = 0`,
    SQL_MANDATOS
  ];
  const r = await executor.request().input("id", sql.Int, membroId).input("dia", sql.Date, dia).query(lotes.join(";\n"));
  const rs = r.recordsets || [];
  const lido = (i) => rs[i] || [];
  const m = lido(0)[0];
  if (!m) return null;

  const ativoAte = (fim) => !fim || fim >= dia;
  const comLugar = (nome, lugar) => (lugar ? `${nome} (${lugar})` : nome);
  const mandatos = lido(11).map((e) => {
    const ativo = !e.EncerradoEm && ativoAte(e.Fim);
    return { nome: comLugar(rotuloDoCargo({ nome: e.Cargo, posicoes: e.Posicoes }, e.Posicao), e.Escopo), grau: ordemDoCargo(e.EscopoTipo), inicio: e.Inicio,
      fim: ativo ? null : e.EncerradoEm || e.Fim, ativo };
  });
  const cargos = [
    ...juntarCargos(lido(4).map((l) => ({ nome: comLugar(l.Nome, l.Escopo), grau: ordemDoCargo(l.EscopoTipo), inicio: l.Inicio, fim: l.AtivoAte, ativo: ativoAte(l.AtivoAte) })), mandatos),
    ...lido(5).map((a) => ({ nome: a.CargoOuFuncao ? `${a.CargoOuFuncao} (${a.Orgao})` : a.Orgao, grau: GRAU_GERAL, inicio: a.Inicio, fim: a.Fim, ativo: ativoAte(a.Fim) })),
    ...lido(6).map((p) => ({ nome: `Professor da turma ${p.Turma} (EBD${p.Congregacao ? `, ${p.Congregacao}` : ""})`, grau: GRAU_LOCAL, inicio: p.Inicio,
      fim: p.Ativo ? null : p.Fim, ativo: !!p.Ativo })),
    ...lido(7).map((d) => ({ nome: d.Papel === "REITOR" ? "Reitor do seminário" : "Docente do seminário", grau: GRAU_GERAL, inicio: d.Inicio, fim: d.Fim, ativo: ativoAte(d.Fim) }))
  ];
  const consagracoes = lido(3).map((h) => ({ nome: ROTULO_CARGO[h.Cargo] || h.Cargo, data: h.Desde }));
  if (consagracoes.length === 0 && m.CargoMinisterial) consagracoes.push({ nome: ROTULO_CARGO[m.CargoMinisterial] || m.CargoMinisterial, data: null });
  const d = lido(8)[0];
  const julgado = !!d && d.Status === "JULGADO";
  // ate nulo: sem data para terminar (a Disciplina Rigorosa vale até a Prova de Reintegração, sem prazo; o prazo indeterminado). exclusao: a exclusão julgada
  // de quem ainda está no rol — a carta só diz "em Observação" (shared/saidaMembro.js)
  const disciplina = d ? { julgado, exclusao: julgado && d.Resultado === "EXCLUSAO", inicio: julgado ? d.DataConclusao : null,
    ate: julgado && d.Penalidade !== "DISCIPLINA_RIGOROSA" ? d.DataTerminoPrevisao : null } : null;
  const espirito = lido(2)[0];
  const origem = lido(9)[0];

  return {
    membro: { membroId: m.MembroId, nome: m.Nome, sexo: m.Sexo || null, nascimento: m.DataNascimento, status: m.Status, situacaoMembro: m.SituacaoMembro,
      congregacaoId: m.CongregacaoId, congregacao: m.Congregacao || null, area: m.Area || null, formaAdmissao: m.FormaAdmissao || null,
      dataAdmissao: m.DataAdmissao, dataBatismo: m.DataBatismo, estadoCivil: m.EstadoCivil || null,
      // "sem comunhão desde" (resposta de 26/11): a data do afastamento que a secretaria lançou na ficha; sem ela, a carta não inventa uma
      semComunhaoDesde: m.DataAfastamento || null },
    localBatismo: (lido(1)[0] && lido(1)[0].Local) || null,
    espiritoSanto: espirito ? { data: espirito.DataMarco, aproximada: !!espirito.DataAproximada } : null,
    consagracoes, cargos, disciplina,
    chegadaCongregacao: (origem && origem.Origem) || m.Congregacao || null,
    apresentacao: apresentacaoDaPessoa(lido(10), m.Nome)
  };
}

// O rodapé da carta (resposta de 26/11): UM lugar só para quem assina. Primeiro a diretoria da Estrutura (EstruturaMandatos, desde 23/12/2026); sem ela, o cargo
// do acesso antigo (Lideranca).
//  - o pastor: o Dirigente vigente da congregação da pessoa (no acesso antigo, o mesmo critério de GestaoCongregacoes: o papel, o escopo e o mandato; o mais
//    recente quando há dois);
//  - a secretária: quem pediu no balcão (pedidoPorSecretariaId); no pedido da própria pessoa, o 1º secretário da Estrutura (ou o 2º); sem ele, a secretaria
//    local vigente mais antiga do acesso antigo — o cargo de nível da
//    congregação com a permissão "pessoas" na congregação inteira (shared/transferencias.js::secretariaLocalDe), que não é o Dirigente;
//  - nunca quem está saindo (a leitura vem antes da vacância, e a pessoa ainda está no cargo); só quem está ATIVO; vigente no dia da saída (`dia`, Brasília).
// Sem ninguém: null (a carta imprime só o cargo: shared/saidaMembro.js::assinaturasDaCarta). `executor`: a transação da saída (ou o pool).
const doMandato = (cargo) => `FROM EstruturaMandatos em JOIN EstruturaCargos ec ON ec.CargoId = em.CargoId AND ec.Nivel = N'CONGREGACAO' AND ec.Nome = N'${cargo}'
                    JOIN MembroReferencia m ON m.MembroId = em.MembroId
                    WHERE em.EscopoTipo = N'CONGREGACAO' AND em.EscopoId = @cong AND em.PerfilCargoId IS NULL AND em.EncerradoEm IS NULL AND em.Inicio <= @dia
                      AND em.Fim >= @dia AND em.MembroId <> @id AND m.Status = N'ATIVO'`;
const SQL_DIRIGENTE = `SELECT TOP 1 x.MembroId, x.Nome, x.Sexo, x.CargoMinisterial FROM (
              SELECT m.MembroId, m.Nome, m.Sexo, m.CargoMinisterial, 0 AS Vez, em.MandatoId AS Mais ${doMandato(CARGO_DIRIGENTE)}
              UNION ALL
              SELECT m.MembroId, m.Nome, m.Sexo, m.CargoMinisterial, 1, l.LiderancaId
              FROM Lideranca l JOIN Papeis p ON p.PapelId = l.PapelId AND p.Nome = N'Dirigente de Congregação'
              JOIN MembroReferencia m ON m.MembroId = l.MembroId
              WHERE l.EscopoTipo = N'CONGREGACAO' AND l.EscopoId = @cong AND (l.AtivoAte IS NULL OR l.AtivoAte >= @dia) AND l.MembroId <> @id AND m.Status = N'ATIVO') x
            ORDER BY x.Vez, x.Mais DESC`;
/** o dirigente de hoje da congregação, que não a própria pessoa: { membroId, nome (com o título: "Pr. Abel Nogueira") } ou null */
async function lerDirigente(executor, sql, { congregacaoId, membroId, dia }) {
  if (congregacaoId == null) return null;
  const r = await executor.request().input("cong", sql.Int, Number(congregacaoId)).input("id", sql.Int, Number(membroId)).input("dia", sql.Date, dia).query(SQL_DIRIGENTE);
  const d = (r.recordset || [])[0];
  return d ? { membroId: d.MembroId, nome: nomeComTitulo(d.Nome, d.CargoMinisterial) } : null;
}
async function lerAssinaturasDaCarta(executor, sql, { congregacaoId, membroId, pedidoPorSecretariaId = null, dia }) {
  const r = await executor.request()
    .input("cong", sql.Int, congregacaoId == null ? null : Number(congregacaoId)).input("id", sql.Int, Number(membroId))
    .input("por", sql.Int, pedidoPorSecretariaId == null ? null : Number(pedidoPorSecretariaId)).input("dia", sql.Date, dia)
    .query(`${SQL_DIRIGENTE};
            IF @por IS NOT NULL
              SELECT m.Nome, m.Sexo FROM MembroReferencia m WHERE m.MembroId = @por AND m.MembroId <> @id
            ELSE
              SELECT TOP 1 x.Nome, x.Sexo FROM (
                SELECT m.Nome, m.Sexo, 0 AS Vez, CAST(NULL AS DATETIME2) AS CriadoEm, CAST(em.Posicao AS INT) AS Ordem ${doMandato("Secretário")}
                UNION ALL
                SELECT m.Nome, m.Sexo, 1, l.CriadoEm, l.LiderancaId
                FROM Lideranca l JOIN Papeis p ON p.PapelId = l.PapelId AND p.Nome <> N'Dirigente de Congregação' AND p.Nivel = N'CONGREGACAO'
                  AND (',' + REPLACE(ISNULL(p.Permissoes, ''), ' ', '') + ',') LIKE '%,pessoas,%'
                JOIN MembroReferencia m ON m.MembroId = l.MembroId
                WHERE l.EscopoTipo = N'CONGREGACAO' AND l.EscopoId = @cong AND (l.AtivoAte IS NULL OR l.AtivoAte >= @dia) AND l.MembroId <> @id AND m.Status = N'ATIVO') x
              ORDER BY x.Vez, x.CriadoEm, x.Ordem`);
  const rs = r.recordsets || [];
  const pastor = (rs[0] || [])[0], secretaria = (rs[1] || [])[0];
  return {
    pastor: pastor ? { nome: pastor.Nome, sexo: pastor.Sexo || null, cargoMinisterial: pastor.CargoMinisterial || null } : null,
    secretaria: secretaria ? { nome: secretaria.Nome, sexo: secretaria.Sexo || null } : null
  };
}

// A família da saída (fatia 1, 02/12/2026), num pedido só: os filhos que podem sair junto e o cônjuge adulto (só para o aviso "ela pede a carta dela no
// celular dela": o cônjuge nunca sai junto). O filho é o MembroParenteId do vínculo PAI_FILHO em que a pessoa é o MembroId (o "Pai/Mãe de"), ATIVO, com
// menos de 18 anos no dia (o nascimento depois do mesmo dia de 18 anos antes: a mesma conta de saidaMembro.idadeNoDia) e sem saída aberta (o filho que já
// saiu com o outro pai não aparece). Sem a data de nascimento não há como saber se é menor: não aparece. `executor`: a transação da saída (ou o pool).
async function lerFamiliaDaSaida(executor, sql, membroId, dia) {
  const r = await executor.request().input("id", sql.Int, Number(membroId)).input("dia", sql.Date, dia)
    .query(`SELECT f.MembroId, f.Nome, f.Sexo, ${DIA("f.DataNascimento")} AS DataNascimento, f.SituacaoMembro
            FROM VinculosFamiliares v JOIN TiposVinculoFamiliar t ON t.TipoVinculoId = v.TipoVinculoId AND t.Codigo = N'PAI_FILHO'
            JOIN MembroReferencia f ON f.MembroId = v.MembroParenteId
            WHERE v.MembroId = @id AND f.Status = N'ATIVO' AND f.DataNascimento > DATEADD(YEAR, -18, @dia)
              AND NOT EXISTS (SELECT 1 FROM SaidasDoRol s WHERE s.MembroId = f.MembroId AND s.VoltouEm IS NULL)
            ORDER BY f.DataNascimento, f.MembroId;
            SELECT TOP 1 c.Nome, c.Sexo
            FROM VinculosFamiliares v JOIN TiposVinculoFamiliar t ON t.TipoVinculoId = v.TipoVinculoId AND t.Codigo = N'CONJUGE'
            JOIN MembroReferencia c ON c.MembroId = CASE WHEN v.MembroId = @id THEN v.MembroParenteId ELSE v.MembroId END
            WHERE (v.MembroId = @id OR v.MembroParenteId = @id) AND c.Status = N'ATIVO'
              AND (c.DataNascimento IS NULL OR c.DataNascimento <= DATEADD(YEAR, -18, @dia))
            ORDER BY v.VinculoId`);
  const rs = r.recordsets || [];
  const conjuge = (rs[1] || [])[0];
  return {
    filhos: (rs[0] || []).map((f) => ({ membroId: f.MembroId, nome: f.Nome, sexo: f.Sexo || null, nascimento: f.DataNascimento, situacaoMembro: f.SituacaoMembro })),
    conjuge: conjuge ? { nome: conjuge.Nome, sexo: conjuge.Sexo || null } : null
  };
}

// Quem saiu do rol com a carta e ainda pode entrar SÓ para baixá-la (D3; r29/r31: "até o 30º dia você ainda entra no aplicativo, só para baixar as cartas"):
// a ficha DESLIGADA com a própria saída aberta (não voltou), a carta viva (o conteúdo ainda não apagado) e dentro dos 30 dias. { MembroId, Nome, Email } ou
// null. A entrada por PIN e por código chamam isto só quando a ficha não está ATIVA (a consulta delas não muda); a sessão que nasce é restrita.
async function lerQuemSaiuComCartaViva(executor, sql, membroId, hoje) {
  const r = await executor.request().input("id", sql.Int, Number(membroId)).input("hoje", sql.Date, hoje)
    .query(`SELECT m.MembroId, m.Nome, m.Email, m.DataNascimento FROM MembroReferencia m WHERE m.MembroId = @id AND m.Status = N'DESLIGADO'
              AND EXISTS (SELECT 1 FROM SaidasDoRol s WHERE s.MembroId = m.MembroId AND s.VoltouEm IS NULL AND s.ConteudoApagadoEm IS NULL
                            AND s.DiaSaida >= DATEADD(DAY, -30, @hoje))`);
  return (r.recordset || [])[0] || null;
}

/**
 * As cartas vivas de quem saiu ("Minhas cartas"): a própria saída e as dos filhos que saíram junto (JuntoComSaidaId), só sem volta, com o conteúdo e nos 30
 * dias. A própria primeiro; depois a ordem da saída. O e-mail é o de quem pediu, ou o da própria pessoa quando foi a secretaria que
 * pediu por ela (para onde o aviso foi; a tela mostra mascarado).
 */
async function lerCartasVivas(executor, sql, membroId, hoje) {
  const r = await executor.request().input("id", sql.Int, Number(membroId)).input("hoje", sql.Date, hoje)
    .query(`SELECT s.SaidaId, s.MembroId, CONVERT(char(10), s.DiaSaida, 23) AS DiaSaida, s.Protocolo, s.AvisoPorEmail, s.ImpressaoDigital, s.Conteudo,
                   m.Email
              FROM SaidasDoRol s
              LEFT JOIN MembroReferencia m ON m.MembroId = CASE WHEN s.PedidoComo = N'SECRETARIA' THEN s.MembroId ELSE s.PedidoPorMembroId END
             WHERE s.VoltouEm IS NULL AND s.ConteudoApagadoEm IS NULL AND s.DiaSaida >= DATEADD(DAY, -30, @hoje)
               AND (s.MembroId = @id
                    OR s.JuntoComSaidaId IN (SELECT p.SaidaId FROM SaidasDoRol p WHERE p.MembroId = @id AND p.VoltouEm IS NULL))
             ORDER BY CASE WHEN s.MembroId = @id THEN 0 ELSE 1 END, s.SaidaId`);
  return r.recordset || [];
}

module.exports = { juntarCargos, lerFontesDaCarta, lerDirigente, lerAssinaturasDaCarta, lerFamiliaDaSaida, lerQuemSaiuComCartaViva, lerCartasVivas };
