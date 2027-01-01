// shared/universo.js
// Universo de "quem deveria estar presente" por órgão — mesma regra usada por
// RegistrarPresenca, EncerrarReuniao, ListarFrequencia e AbrirReuniao (pra
// detectar conflito de horário entre órgãos com gente em comum):
// - ASSEMBLEIA_GERAL: quem tem capacidade ativa (Art. 23 §1º) — calculado.
// - CLI: composição mista do Art. 15 — por Ordenação (CargoMinisterial =
//   PRESBITERO/EVANGELISTA/PASTOR, ATIVO) UNIÃO com Assentos por Função ativos
//   (Diretoria, Conselho Fiscal, CEI, Dirigente de Congregação, Líder Geral).
// - Demais órgãos centrais (Diretoria, Conselho Fiscal, CEI, Conselho
//   Consultivo...): quem ocupa cadeira valendo hoje NAQUELE órgão (aba
//   Órgãos → Cadeiras); na Diretoria e no Conselho Fiscal, também quem está no
//   cargo pela Estrutura (#227), cada pessoa uma vez. Sem ninguém valendo, a
//   lista é vazia, e AbrirReuniao pede que se ponham os nomes (#282).
// A reunião vale pela composição do DIA DELA (`opcoes.dia`, o DataSessao): as
// cadeiras, os cargos e os acessos daquele dia, mesmo que ela se encerre depois
// da meia-noite. Encerrada, os números dela são os da presença (quorumDaReuniao).
//
// v1.6 — Suspensão automática de direitos (Art. 11/23): Sem Comunhão ou sob
// processo disciplinar ativo tira a pessoa do universo de QUALQUER órgão, não
// só da Assembleia Geral. Não fecha Assento/Liderança (isso é shared/vacancia.js,
// reservado pra saída definitiva) — é só um filtro de leitura: assim que a
// Situação voltar a Em Comunhão, a pessoa reaparece sozinha, sem precisar
// recriar nada.
const { sql } = require("./db");
const estatuto = require("./estatuto");
const disciplina = require("./disciplina");
const escopo = require("./escopo");
const afmDb = require("./afmDb");
const cargosDaGeral = require("./cargosDaGeral");
const { investidosNoDia, linhasQueNaoValem } = require("./quemTemOCargo");
const { CARGO_DIRIGENTE, CARGO_PASTOR_DE_AREA } = require("./estrutura");
const { acessoVigente, cadeiraComecou, hojeBrasilia, HOJE_BRASILIA_SQL } = require("./dataBrasilia");

// #282 — a cadeira (Assentos a) que vale hoje, no dia de Belém: aberta, já começada e com o mandato por vencer.
// Com o dia (o da reunião), conta também a cadeira encerrada depois dele.
const noDia = (dia) => (dia ? "@dia" : HOJE_BRASILIA_SQL);
const cadeiraValendo = (dia) => `${dia ? "(a.DataFim IS NULL OR a.DataFim > @dia)" : "a.DataFim IS NULL"} AND ${cadeiraComecou("a", noDia(dia))}
      AND (a.DataTerminoPrevisao IS NULL OR a.DataTerminoPrevisao >= ${noDia(dia)})`;
const umaVez = (lista) => [...new Map(lista.map((m) => [Number(m.membroId), m])).values()];   // cada pessoa uma vez (fica a última linha dela)
const pedirNoDia = (pool, dia) => (dia ? pool.request().input("dia", sql.Date, dia) : pool.request());
// #227 — o pedido de quem lê o cadastro antigo (Lideranca l), com as linhas que não valem mais no dia
const pedirAntigos = async (pool, dia) => pedirNoDia(pool, dia).input("naoValem", sql.NVarChar(sql.MAX), await linhasQueNaoValem(pool.request(), { dia }));
const LINHA_QUE_VALE = "l.LiderancaId NOT IN (SELECT value FROM OPENJSON(@naoValem))";

// #227 — O SUPLENTE DO CONSELHO FISCAL E O DO CEI NA REUNIÃO, a regra num ponto só. `false`: ele só conta quando substitui um titular (pode registrar a presença e entra
// no quórum no lugar de quem faltou, mas não é esperado nem leva falta). `true`: é esperado em toda reunião, como o titular. O padrão vem do Estatuto, Art. 43
// §1º (bastam os titulares para o Conselho funcionar; o suplente ocupa a vaga), do voto do Financeiro, que é só dos titulares (finAberturaDb.js), e, no CEI, do
// Regimento, Art. 91 §2º (o suplente é convocado no impedimento ou na falta de um titular).
const REGRAS = { suplenteSempreConta: false };

// #227 — quem está hoje (ou no `dia`) num cargo da Diretoria ou do Conselho Fiscal pela Estrutura (sem a sigla, nos dois), com as colunas do universo e o `orgao`.
const pelaEstrutura = (sigla) => sigla === cargosDaGeral.DIRETORIA || sigla === cargosDaGeral.CONSELHO;
async function postosPelaEstrutura(pool, sigla, dia) {
  const postos = !sigla || pelaEstrutura(sigla) ? await cargosDaGeral.ocupantes(() => pool.request(), { orgao: sigla, ...(dia ? { de: dia, noDia: true } : {}) }) : [];
  if (!postos.length) return [];
  const r = await pool.request().query(`
    SELECT m.MembroId AS membroId, m.Nome AS nome, c.Nome AS congregacao, m.SituacaoMembro AS situacaoMembro
    FROM MembroReferencia m LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    WHERE m.MembroId IN (${postos.map((p) => p.membroId).join(",")})`);
  const posto = new Map(postos.map((p) => [p.membroId, p]));
  return r.recordset.map((m) => ({ ...m, cargoOuFuncao: posto.get(Number(m.membroId)).cadeira, orgao: posto.get(Number(m.membroId)).orgao }));
}

// FASE 10 (decisões dele de 24/11/2026 e 25/11/2026): quem está em ARROLAMENTO (veio do sistema pago e a secretaria ainda não completou) e o CONGREGADO
// (ainda não é membro) "não votam em nada e não contam em nada" — saem de todo universo, também da presença e do quórum das reuniões de todo órgão ("não
// consegue nem entrar nessas reuniões"; "o congregado fica fora de tudo, também das listas de votantes montadas nome por nome e dos órgãos"). É só um filtro
// de leitura: volta sozinho ao completar o arrolamento ou ao ser batizado (em comunhão).
const FORA_DE_TUDO = new Set(["SEM_COMUNHAO", "ARROLAMENTO", "CONGREGADO"]);
function emComunhaoAtiva(membro, idsSobDisciplina) {
  return !FORA_DE_TUDO.has(membro.situacaoMembro) && !idsSobDisciplina.has(membro.membroId);
}

// Reg. Art. 142, III — vedado à Assembleia quem já tem Carta de Mudança
// EMITIDA (trânsito eclesiástico em curso), mesmo ainda não recebido em outra
// igreja. Reaproveitada por GestaoElegiveisAssembleia (que monta a própria
// query, não passa por universoDoOrgao) pra não divergir da lista real.
async function membrosComCartaMudancaEmitida(pool) {
  const result = await pool.request().query(
    `SELECT DISTINCT MembroId AS membroId FROM CartasTransito WHERE Tipo = 'MUDANCA' AND Status = 'EMITIDA'`
  );
  return new Set(result.recordset.map(r => r.membroId));
}

// Composição mista da CLI (Art. 15) — usada pelo universo (quórum/presença)
// E pela tela de Composição da CLI (v2.3), por isso devolve enriquecido (como
// cada um entra) em vez de só {membroId, nome}. Só entra a cadeira que vale
// hoje, ou no `dia` da reunião (cadeiraValendo): a vencida para de contar mesmo sem alguém ter
// formalmente encerrado (ver GestaoAssentos — "vencimento calculado na leitura").
//
// Composição por Função entra na CLI de três formas: (a) os titulares da
// Diretoria, do Conselho Fiscal e do CEI (Art. 15 §1º, II; o suplente não é
// titular), pela cadeira em Órgãos ou pelo cargo posto na Estrutura (#227):
// entram por causa do cargo, sem cadastrar a MESMA pessoa de novo aqui; (b) cadeira
// aberta DIRETO na CLI via Assento manual (caso residual, sem escopo
// próprio); ou (c) calculado direto da Lideranca (Papeis.Nivel =
// 'CONGREGACAO' ou 'DEPARTAMENTO'), sem Assento — Dirigente de Congregação
// (v2.7 item 1) e Líder Geral de Departamento/Secretaria (v2.7 item 2): a
// Secretaria já mantém quem ocupa esses papéis pra dar acesso de login, então
// a CLI só lê essa mesma fonte, sem recadastro. O dirigente posto pela Estrutura
// entra também, só depois de aceitar o termo de posse (30/12/2026, #227).
async function composicaoCLI(pool, orgaoIdCLI, dia) {
  const porOrdenacao = await pool.request().query(`
    SELECT m.MembroId AS membroId, m.Nome AS nome, c.Nome AS congregacao, m.SituacaoMembro AS situacaoMembro,
           m.CargoMinisterial AS cargoMinisterial
    FROM MembroReferencia m
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    WHERE m.Status = 'ATIVO' AND m.CargoMinisterial IN ('PRESBITERO', 'EVANGELISTA', 'PASTOR')
  `);
  // v8.1 — obreiro com a matrícula da AFM inativa está com a credencial suspensa (Regimento Art. 69 §3º) e deixa de ser "devidamente credenciado" (Estatuto Art. 15 §1º, I): não
  // entra por Ordenação enquanto durar (mantém o cargo). Se também ocupa uma cadeira por Função, entra por ela.
  // Trava 8-B — "devidamente credenciados e sem restrições disciplinares" pela regra única (shared/habilitacao.js + afm.licencaLiturgica): a matrícula da AFM inativa
  // (v8.1), a reciclagem não renovada e a suspensão pelo exame (v8.6), o afastamento disciplinar e a Carência do Art. 77 tiram a pessoa da CLI por Ordenação
  const credenciados = await afmDb.idsComCredencialEmDia(pool, porOrdenacao.recordset.map(m => m.membroId));
  const ordenacaoValida = porOrdenacao.recordset.filter(m => credenciados.has(Number(m.membroId)));
  const idsPorOrdenacao = new Set(ordenacaoValida.map(m => m.membroId));
  const comOrdenacao = ordenacaoValida.map(m => Object.assign({}, m, {
    viaOrdenacao: true, viaFuncao: false, cargoOuFuncao: null, orgaoOrigemNome: null
  }));

  const porFuncao = await pedirNoDia(pool, dia).input("orgaoId", sql.Int, orgaoIdCLI).query(`
    SELECT DISTINCT m.MembroId AS membroId, m.Nome AS nome, c.Nome AS congregacao, m.SituacaoMembro AS situacaoMembro,
           a.CargoOuFuncao AS cargoOuFuncao, o2.Nome AS orgaoOrigemNome, o2.OrgaoId AS orgaoOrigemId, o2.Sigla AS orgaoOrigemSigla
    FROM Assentos a
    JOIN MembroReferencia m ON m.MembroId = a.MembroId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    JOIN Orgaos o2 ON o2.OrgaoId = a.OrgaoId
    WHERE ${cadeiraValendo(dia)}
      AND (
        a.OrgaoId = @orgaoId
        OR a.OrgaoId IN (SELECT OrgaoId FROM Orgaos WHERE Sigla IN ('DIRETORIA_EXECUTIVA', 'CONSELHO_FISCAL', 'CEI'))
      )
  `);
  const postos = await postosPelaEstrutura(pool, null, dia);
  const orgaos = postos.length ? await cargosDaGeral.orgaosDosCargos(() => pool.request()) : new Map();
  const daEstrutura = postos.map(({ orgao, ...m }) => ({ ...m, orgaoOrigemNome: (orgaos.get(orgao) || {}).nome || null, orgaoOrigemId: (orgaos.get(orgao) || {}).orgaoId || null, orgaoOrigemSigla: orgao }));
  // cada pessoa uma vez, mesmo com duas cadeiras ou nos dois cadastros
  const titulares = porFuncao.recordset.concat(daEstrutura)
    .filter(m => !idsPorOrdenacao.has(m.membroId) && !cargosDaGeral.ehSuplente(m.orgaoOrigemSigla, m.cargoOuFuncao));
  const comFuncao = umaVez(titulares)
    .map(m => Object.assign({}, m, { viaOrdenacao: false, viaFuncao: true, cargoMinisterial: null }));
  const idsPorFuncao = new Set(comFuncao.map(m => m.membroId));

  // Dirigente de Congregação e Líder Geral de Departamento/Secretaria (e
  // qualquer papel futuro do mesmo tipo) entram na CLI calculados a partir
  // da própria Lideranca — não precisa de um segundo cadastro (Assento) além
  // do acesso que a Secretaria já concede pra essa pessoa administrar a
  // congregação/departamento dela. Usa Papeis.Nivel (classificador
  // estrutural de escopo, não o nome do papel) pra não depender de string de
  // redação. Só um dos dois LEFT JOINs casa por linha (o EscopoTipo da
  // própria Lideranca decide qual). Mandato com prazo (Lideranca.AtivoAte,
  // GestaoLideranca) vence calculado na leitura, igual DataTerminoPrevisao
  // de Assentos — sem isso, quem já perdeu o acesso de login continuaria
  // aparecendo na composição da CLI.
  // v9.3 — Regimento Art. 6-A, III e IV: os Pastores Distritais, os Vice-Presidentes de Quadrante e os Superintendentes Regionais em exercício também são membros
  // natos (Cadeira Cativa), pelo papel com o escopo do próprio nível (o Interventor Distrital não: ele não é o Pastor Distrital). A "congregação" desses é a da pessoa.
  // #227 — a linha de quem saiu do cargo pela Estrutura, ou de quem ela já pôs no mesmo cargo, não conta (shared/quemTemOCargo.js).
  const porLiderancaEscopo = await (await pedirAntigos(pool, dia)).query(`
    SELECT DISTINCT m.MembroId AS membroId, m.Nome AS nome,
           COALESCE(cg.Nome, dep.Nome, propria.Nome) AS congregacao,
           m.SituacaoMembro AS situacaoMembro, p.Nome AS cargoOuFuncao,
           NULL AS orgaoOrigemNome, NULL AS orgaoOrigemId
    FROM Lideranca l
    JOIN Papeis p ON p.PapelId = l.PapelId
    JOIN MembroReferencia m ON m.MembroId = l.MembroId
    LEFT JOIN Congregacoes cg ON l.EscopoTipo = 'CONGREGACAO' AND cg.CongregacaoId = l.EscopoId
    LEFT JOIN Departamentos dep ON l.EscopoTipo = 'DEPARTAMENTO' AND dep.DepartamentoId = l.EscopoId
    LEFT JOIN Congregacoes propria ON l.EscopoTipo IN ('REGIAO', 'QUADRANTE', 'DISTRITO') AND propria.CongregacaoId = m.CongregacaoId
    WHERE (
      (p.Nivel = 'CONGREGACAO' AND l.EscopoTipo = 'CONGREGACAO')
      OR (p.Nivel = 'DEPARTAMENTO' AND l.EscopoTipo = 'DEPARTAMENTO')
      OR (p.Nome IN (N'Pastor Distrital', N'Vice-Presidente de Quadrante', N'Superintendente Regional') AND l.EscopoTipo = p.Nivel)
    )
    AND ${acessoVigente("l", noDia(dia))} AND ${LINHA_QUE_VALE}
  `);
  const dirigentes = (await investidosNoDia(pool.request(), { cargos: [CARGO_DIRIGENTE], dia })).map(m => ({ ...m, orgaoOrigemNome: null, orgaoOrigemId: null }));
  const comLiderancaPorEscopo = umaVez(dirigentes.concat(porLiderancaEscopo.recordset))
    .filter(m => !idsPorOrdenacao.has(m.membroId) && !idsPorFuncao.has(m.membroId))
    .map(m => Object.assign({}, m, { viaOrdenacao: false, viaFuncao: true, cargoMinisterial: null }));

  // v8.1 — excluído por 3 faltas seguidas (Estatuto Art. 27 §1º) sai da composição por QUALQUER caminho, sem perder cargo, cadeira ou acesso (essas providências são
  // humanas — ver shared/afm.js, providenciasDaExclusao). Volta com a readmissão (Regimento Art. 149 §1º) ou se a exclusão for anulada.
  const excluidos = await afmDb.idsExcluidosCLI(pool);
  // FASE 10 (decisão dele de 25/11/2026, volta 6): o congregado e quem está em arrolamento não têm cadeira em órgão nenhum, por isso nem aparecem na
  // composição (a tela, o universo e quem a reaproveita), por qualquer caminho; sem marca "não conta". O sem comunhão continua (a tela diz por que não conta).
  return comOrdenacao.concat(comFuncao).concat(comLiderancaPorEscopo)
    .filter(m => !excluidos.has(Number(m.membroId)) && m.situacaoMembro !== "CONGREGADO" && m.situacaoMembro !== "ARROLAMENTO");
}

// Art. 151 §2º — Colégio de Dirigentes Congregacionais: Pastores de Área
// (Papeis.Nivel = 'AREA') e Dirigentes de Congregação (Papeis.Nivel =
// 'CONGREGACAO'), composição CALCULADA a partir de Lideranca — mesmo
// mecanismo de "sem Assento manual" já usado pela CLI (porLiderancaEscopo),
// só que aqui é a composição INTEIRA do órgão, não um dos três caminhos.
// É consultivo (não delibera vinculante) — não precisa das camadas de
// Ordenação/Assento por Função que a CLI tem. Quem foi posto nesses cargos pela
// Estrutura entra só com o termo aceito, como na CLI: o do dirigente é condição
// da investidura (Estatuto, Art. 57); o Regimento não fala do termo do pastor de
// área, e a mesma regra para ele é escolha nossa (30/12/2026, #227).
async function composicaoColegioDirigentes(pool, dia) {
  const result = await (await pedirAntigos(pool, dia)).query(`
    SELECT DISTINCT m.MembroId AS membroId, m.Nome AS nome,
           COALESCE(cg.Nome, ar.Nome) AS congregacao, m.SituacaoMembro AS situacaoMembro,
           p.Nome AS cargoOuFuncao
    FROM Lideranca l
    JOIN Papeis p ON p.PapelId = l.PapelId
    JOIN MembroReferencia m ON m.MembroId = l.MembroId
    LEFT JOIN Congregacoes cg ON l.EscopoTipo = 'CONGREGACAO' AND cg.CongregacaoId = l.EscopoId
    LEFT JOIN Areas ar ON l.EscopoTipo = 'AREA' AND ar.AreaId = l.EscopoId
    WHERE (
      (p.Nivel = 'CONGREGACAO' AND l.EscopoTipo = 'CONGREGACAO')
      OR (p.Nivel = 'AREA' AND l.EscopoTipo = 'AREA')
    )
    AND ${acessoVigente("l", noDia(dia))} AND ${LINHA_QUE_VALE}
  `);
  return umaVez((await investidosNoDia(pool.request(), { cargos: [CARGO_DIRIGENTE, CARGO_PASTOR_DE_AREA], dia })).concat(result.recordset));
}

// v8.1 — `opcoes.magnaAFM`: na Sessão Magna da AFM (Regimento Art. 69, integrada à reunião da CLI) esperam-se duas turmas ao mesmo tempo — quem compõe a CLI E todo
// obreiro com matrícula ativa na Academia. Cada pessoa volta marcada com esperadoCLI/esperadoAFM: um único registro de presença vale para as duas (Art. 69 §1º, I) e a
// falta de quem está nas duas conta nas duas (falta dupla, §1º, II). Sem a opção, a CLI devolve só a composição (esperadoCLI = true) — é o que o quórum usa.
// #227 — `opcoes.comSuplentes`: também o suplente que não é esperado mas pode vir no lugar de um titular (a lista de quem registra a presença).
// `opcoes.dia`: o dia da reunião; sem ele, hoje.
async function universoDoOrgao(pool, orgao, opcoes = {}) {
  const idsSobDisciplina = await disciplina.membrosSobDisciplina(pool);

  if (!orgao) {
    const result = await pool.request().query(
      `SELECT MembroId AS membroId, Nome AS nome, SituacaoMembro AS situacaoMembro FROM MembroReferencia WHERE Status = 'ATIVO'`
    );
    // o universo geral (enquetes e votação do tema): o filtro comum (o arrolamento e o congregado saem de tudo, como nos órgãos)
    return result.recordset.filter(m => emComunhaoAtiva(m, idsSobDisciplina));
  }

  if (orgao.sigla === "ASSEMBLEIA_GERAL") {
    const result = await pool.request().query(`
      SELECT m.MembroId AS membroId, m.Nome AS nome, c.Nome AS congregacao,
             m.Status AS status, m.SituacaoMembro AS situacaoMembro,
             CONVERT(varchar(10), m.DataNascimento, 120) AS dataNascimento,
             CONVERT(varchar(10), m.DataAdmissao, 120) AS dataAdmissao,
             m.DizimistaFiel AS dizimistaFiel
      FROM MembroReferencia m
      LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    `);
    // Sempre real, nunca mascarado — mesma razão de GestaoElegiveisAssembleia: este é
    // o universo de quem realmente pode votar, não uma tela de exibição.
    const idsCartaMudanca = await membrosComCartaMudancaEmitida(pool);
    const comFlag = result.recordset.map(m => Object.assign({}, m, { processoDisciplinarAtivo: idsSobDisciplina.has(m.membroId) }));
    return comFlag.filter(m => !idsCartaMudanca.has(m.membroId) && estatuto.calcularCapacidadeEleitoral(m).capacidadeAtiva);
  }

  if (orgao.sigla === "CLI") {
    const composicao = (await composicaoCLI(pool, orgao.orgaoId, opcoes.dia)).filter(m => emComunhaoAtiva(m, idsSobDisciplina))
      .map(m => Object.assign({}, m, { esperadoCLI: true, esperadoAFM: false }));
    if (!opcoes.magnaAFM) return composicao;
    const porId = new Map(composicao.map(m => [Number(m.membroId), m]));
    for (const m of (await afmDb.universoAFM(pool)).filter(x => emComunhaoAtiva(x, idsSobDisciplina))) {
      const ja = porId.get(Number(m.membroId));
      if (ja) ja.esperadoAFM = true;
      else porId.set(Number(m.membroId), Object.assign({}, m, { esperadoCLI: false, esperadoAFM: true }));
    }
    return [...porId.values()];
  }

  if (orgao.sigla === "COLEGIO_DIRIGENTES") {
    const composicao = await composicaoColegioDirigentes(pool, opcoes.dia);
    return composicao.filter(m => emComunhaoAtiva(m, idsSobDisciplina));
  }

  // v3.6.2 — órgão territorial (OrgaosLocais): nunca tem Assento (Assentos só
  // referencia Orgaos), então pula direto pro fallback — mas ESCOPADO pela
  // hierarquia territorial (resolverEscopoCongregacoes), nunca "todo mundo
  // ATIVO do sistema inteiro" (senão uma reunião da JAI de 1 congregação
  // computaria falta pra denominação toda).
  // Trava 9-A — o CDE (Regimento Art. 126-L, II) é calculado: o Pastor Distrital (ou o Interventor), os Vice-Presidentes dos Quadrantes e os Superintendentes das
  // Regiões do Distrito — não todos os membros do território (antes a reunião do CDE esperava a metrópole inteira).
  if (orgao.orgaoLocalId && Number(orgao.nivel) === 5 && orgao.sigla === "CDE") {
    const { composicaoCDE } = require("./distritosDb");
    const cde = await composicaoCDE(() => pool.request(), Number(orgao.referenciaId), opcoes.dia || hojeBrasilia());
    const ids = [...new Set([...cde.pastor, ...cde.interventor, ...cde.vices, ...cde.superintendentes].map((p) => Number(p.membroId)))].filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length) return [];
    const result = await pool.request().query(`
      SELECT m.MembroId AS membroId, m.Nome AS nome, c.Nome AS congregacao, m.SituacaoMembro AS situacaoMembro
      FROM MembroReferencia m LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
      WHERE m.Status = 'ATIVO' AND m.MembroId IN (${ids.join(",")})`);
    return result.recordset.filter(m => emComunhaoAtiva(m, idsSobDisciplina));
  }
  if (orgao.orgaoLocalId) {
    const escopoTipo = escopo.NIVEL_PARA_ESCOPO_TIPO[orgao.nivel];
    const nomesOuTodas = await escopo.resolverEscopoCongregacoes(pool, escopoTipo, orgao.referenciaId);
    const request = pool.request();
    let where = "m.Status = 'ATIVO'";
    if (nomesOuTodas !== "TODAS") {
      if (nomesOuTodas.length === 0) return [];
      const nomesValidos = nomesOuTodas.map((n, i) => { request.input(`n${i}`, sql.NVarChar(150), n); return `@n${i}`; });
      where += ` AND c.Nome IN (${nomesValidos.join(",")})`;
    }
    const result = await request.query(`
      SELECT m.MembroId AS membroId, m.Nome AS nome, c.Nome AS congregacao, m.SituacaoMembro AS situacaoMembro
      FROM MembroReferencia m
      LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
      WHERE ${where}
    `);
    return result.recordset.filter(m => emComunhaoAtiva(m, idsSobDisciplina));
  }

  const { titulares, suplentes } = await lugaresDoOrgao(pool, orgao, opcoes.dia);
  return (opcoes.comSuplentes ? titulares.concat(suplentes) : titulares).filter(m => emComunhaoAtiva(m, idsSobDisciplina));
}

// Quem ocupa os lugares do órgão central no dia (as cadeiras de Órgãos e os cargos da Estrutura), cada pessoa uma vez: os titulares e, à parte, os suplentes
// que só contam no lugar de um deles (o titular num dos dois cadastros é titular).
async function lugaresDoOrgao(pool, orgao, dia) {
  const porAssento = await pedirNoDia(pool, dia).input("orgaoId", sql.Int, orgao.orgaoId).query(`
    SELECT m.MembroId AS membroId, m.Nome AS nome, c.Nome AS congregacao, m.SituacaoMembro AS situacaoMembro, a.CargoOuFuncao AS cargoOuFuncao
    FROM Assentos a
    JOIN MembroReferencia m ON m.MembroId = a.MembroId
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    WHERE a.OrgaoId = @orgaoId AND ${cadeiraValendo(dia)}
  `);
  const lugares = porAssento.recordset.concat(await postosPelaEstrutura(pool, orgao.sigla, dia));
  const suplente = (m) => !REGRAS.suplenteSempreConta && cargosDaGeral.ehSuplente(orgao.sigla, m.cargoOuFuncao);
  const titulares = umaVez(lugares.filter((m) => !suplente(m)));
  const ehTitular = new Set(titulares.map((m) => Number(m.membroId)));
  return { titulares, suplentes: umaVez(lugares.filter((m) => suplente(m) && !ehTitular.has(Number(m.membroId)))) };
}

// Os suplentes do órgão no dia da reunião ([] onde não há): [{ membroId, nome, congregacao, podeVir }]. `podeVir`: em comunhão e sem disciplina hoje.
async function suplentesDaReuniao(pool, orgao, dia) {
  if (!orgao || orgao.orgaoLocalId || !cargosDaGeral.ehSuplente(orgao.sigla, "SUPLENTE")) return [];
  const { suplentes } = await lugaresDoOrgao(pool, orgao, dia);
  if (!suplentes.length) return [];
  const idsSobDisciplina = await disciplina.membrosSobDisciplina(pool);
  return suplentes.map((m) => ({ membroId: Number(m.membroId), nome: m.nome, congregacao: m.congregacao, podeVir: emComunhaoAtiva(m, idsSobDisciplina) }));
}

// O quórum de uma reunião (a frequência e a minuta da ata): { esperados, presentes, suplentes }. `presencas`: as linhas da reunião; a turma que só a Academia
// esperava (esperadoCLI falso) não conta. Aberta, os esperados são os do órgão no dia dela; encerrada, os que ficaram com presença ou falta: quem sai ou entra
// no órgão depois não muda a reunião que já houve. O suplente presente entra no lugar de quem faltou, nunca além do número de esperados.
async function quorumDaReuniao(pool, orgao, { status, dia, presencas }) {
  const suplentes = await suplentesDaReuniao(pool, orgao, dia);
  const ehSuplente = new Set(suplentes.map((s) => s.membroId));
  const linhas = presencas.filter((p) => p.esperadoCLI !== false);
  const doOrgao = linhas.filter((p) => !ehSuplente.has(Number(p.membroId)));
  const esperados = status === "ENCERRADA" ? doOrgao.length : (await universoDoOrgao(pool, orgao, { dia })).length;
  const titulares = doOrgao.filter((p) => p.presente).length;
  const comSuplentes = linhas.filter((p) => p.presente).length;
  return { esperados, presentes: comSuplentes > titulares ? Math.max(titulares, Math.min(comSuplentes, esperados)) : titulares, suplentes };
}

module.exports = { REGRAS, pelaEstrutura, universoDoOrgao, lugaresDoOrgao, suplentesDaReuniao, quorumDaReuniao, membrosComCartaMudancaEmitida, composicaoCLI, composicaoColegioDirigentes };
