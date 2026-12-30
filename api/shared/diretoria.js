// shared/diretoria.js (v2.5)
// Diretoria Executiva — Art. 29 (composição), Art. 32 (vacância/sucessão),
// Art. 38 §3º, II (incompatibilidade com CEI/Conselho Fiscal). Reaproveita
// Assentos (mandato via duracaoMeses já calculado — Art. 30) e o padrão de
// prazo calculado na leitura (estatuto.diasDesde), sem tabela nova.
const { sql } = require("./db");
const estatuto = require("./estatuto");
const cargosDaGeral = require("./cargosDaGeral");
const { cadeiraComecou } = require("./dataBrasilia");
const { existeParentescoAte2Grau } = require("./parentesco");

// Art. 29 — 10 cargos de preenchimento obrigatório, 1 ocupante ativo por vez
// cada. ordemSucessao só existe pros 4 Vice-Presidentes (Art. 32).
const CARGOS_DIRETORIA = {
  PRESIDENTE: { rotulo: "Presidente", ordemSucessao: null },
  VICE_PRESIDENTE_1: { rotulo: "1º Vice-Presidente", ordemSucessao: 1 },
  VICE_PRESIDENTE_2: { rotulo: "2º Vice-Presidente", ordemSucessao: 2 },
  VICE_PRESIDENTE_3: { rotulo: "3º Vice-Presidente", ordemSucessao: 3 },
  VICE_PRESIDENTE_4: { rotulo: "4º Vice-Presidente", ordemSucessao: 4 },
  SECRETARIO_1: { rotulo: "1º Secretário", ordemSucessao: null },
  SECRETARIO_2: { rotulo: "2º Secretário", ordemSucessao: null },
  SECRETARIO_3: { rotulo: "3º Secretário", ordemSucessao: null },
  TESOUREIRO_1: { rotulo: "1º Tesoureiro", ordemSucessao: null },
  TESOUREIRO_2: { rotulo: "2º Tesoureiro", ordemSucessao: null }
};

// Art. 43 §1º — 3 titulares + até 3 suplentes, mandato coincide com o da
// Diretoria. Mesmo padrão "1 titular por cargo fixo" da Diretoria.
const CARGOS_CONSELHO_FISCAL = {
  TITULAR_1: { rotulo: "1º Titular" },
  TITULAR_2: { rotulo: "2º Titular" },
  TITULAR_3: { rotulo: "3º Titular" },
  SUPLENTE_1: { rotulo: "1º Suplente" },
  SUPLENTE_2: { rotulo: "2º Suplente" },
  SUPLENTE_3: { rotulo: "3º Suplente" }
};

// Art. 88 §1º — 7 titulares + 2 suplentes, tratamento "Conselheiro Superior".
const CARGOS_CEI = {
  TITULAR_1: { rotulo: "1º Conselheiro Titular" },
  TITULAR_2: { rotulo: "2º Conselheiro Titular" },
  TITULAR_3: { rotulo: "3º Conselheiro Titular" },
  TITULAR_4: { rotulo: "4º Conselheiro Titular" },
  TITULAR_5: { rotulo: "5º Conselheiro Titular" },
  TITULAR_6: { rotulo: "6º Conselheiro Titular" },
  TITULAR_7: { rotulo: "7º Conselheiro Titular" },
  SUPLENTE_1: { rotulo: "1º Conselheiro Suplente" },
  SUPLENTE_2: { rotulo: "2º Conselheiro Suplente" }
};

// Art. 31 — Conselho Consultivo Técnico: 3 a 5 membros. Diferente dos outros
// (sem numeração fixa de "1º/2º"), mas o catálogo de 5 vagas segue o mesmo
// padrão de cargo fixo — o mínimo de 3 não é imposto na criação (o
// Regimento não diz o que acontece abaixo disso; fica visível no painel
// como composição incompleta, não como bloqueio de cadastro).
const CARGOS_CONSELHO_CONSULTIVO = {
  MEMBRO_1: { rotulo: "Membro 1" },
  MEMBRO_2: { rotulo: "Membro 2" },
  MEMBRO_3: { rotulo: "Membro 3" },
  MEMBRO_4: { rotulo: "Membro 4" },
  MEMBRO_5: { rotulo: "Membro 5" }
};

// Catálogo de cargos fixos por órgão — usado genericamente em GestaoAssentos
// pra validar cargoOuFuncao e o cap de 1 ocupante ativo por cargo.
const CATALOGOS_CARGOS_POR_ORGAO = {
  DIRETORIA_EXECUTIVA: CARGOS_DIRETORIA,
  CONSELHO_FISCAL: CARGOS_CONSELHO_FISCAL,
  CEI: CARGOS_CEI,
  CONSELHO_CONSULTIVO_TECNICO: CARGOS_CONSELHO_CONSULTIVO
};

// Vedação de parentesco até 2º grau com a Diretoria Executiva — Conselho
// Fiscal (Art. 43 §3º, I) e CEI (Estatuto Art. 38 §2º) já tinham essa regra;
// vB.14 estende o MESMO mecanismo (shared/parentesco.js, sem alteração) pro
// Conselho Consultivo Técnico (Art. 31) — é reaproveitar, não criar.
const ARTIGOS_VEDACAO_PARENTESCO_DIRETORIA = {
  CONSELHO_FISCAL: "Art. 43 §3º, I",
  CEI: "Estatuto Art. 38 §2º",
  CONSELHO_CONSULTIVO_TECNICO: "Art. 31"
};

// Art. 38 §3º, II — "é vedado o acúmulo de cargos entre o CEI, a Diretoria
// Executiva e o Conselho Fiscal". Incompatibilidade de 3 vias, só entre
// esses 3 — nenhum outro órgão é afetado.
const ORGAOS_INCOMPATIVEIS = ["DIRETORIA_EXECUTIVA", "CONSELHO_FISCAL", "CEI"];

// #242: a cadeira também vem do MANDATO da Estrutura (shared/cargosDaGeral.js). As conferências das duas telas enxergam os dois cadastros, e contam também o
// mandato que ainda espera a confirmação; quem exerce a cadeira (o Presidente, a sucessão) é só o confirmado, com a pessoa ativa.
const mandatosAbertos = (pool, orgao) => cargosDaGeral.ocupantes(() => pool.request(), { orgao, ate: cargosDaGeral.SEM_FIM, todos: true });
const recusaDoAcumulo = (sigla) => ({
  bloqueado: true,
  mensagem: `Não é possível: essa pessoa já tem assento ativo em ${sigla} — é vedado o acúmulo de cargos entre CEI, Diretoria Executiva e Conselho Fiscal (Art. 38 §3º, II).`
});

const DIAS_INDICACAO_CIADSETA = 90; // Art. 32 §2º
const DIAS_AGE_APOS_PRAZO = 30;     // Art. 32 §3º

// Retorna { bloqueado, mensagem } — chamado de GestaoAssentos antes de criar
// um Assento em qualquer um dos 3 órgãos incompatíveis.
async function validarIncompatibilidadeExecutiva(pool, sql, membroId, orgaoSiglaAlvo) {
  if (!ORGAOS_INCOMPATIVEIS.includes(orgaoSiglaAlvo)) return { bloqueado: false };
  const outros = ORGAOS_INCOMPATIVEIS.filter(s => s !== orgaoSiglaAlvo);
  const result = await pool.request().input("membroId", sql.Int, membroId).query(`
    SELECT o.Sigla AS sigla
    FROM Assentos a
    JOIN Orgaos o ON o.OrgaoId = a.OrgaoId
    WHERE a.MembroId = @membroId AND a.DataFim IS NULL
      AND o.Sigla IN ('${outros.join("','")}')
  `);
  if (result.recordset.length > 0) return recusaDoAcumulo(result.recordset[0].sigla);
  const peloMandato = (await mandatosAbertos(pool)).find((x) => x.membroId === Number(membroId) && x.orgao !== orgaoSiglaAlvo);
  return peloMandato ? recusaDoAcumulo(peloMandato.orgao) : { bloqueado: false };
}

// Art. 29 — cargo único ativo por vez na Diretoria. Com a sigla do órgão, conta também quem foi posto nele pela Estrutura (#242).
async function cargoJaOcupado(pool, sql, orgaoIdDiretoria, cargoSigla, orgaoSigla) {
  const result = await pool.request()
    .input("orgaoId", sql.Int, orgaoIdDiretoria)
    .input("cargo", sql.NVarChar(50), cargoSigla)
    .query(`SELECT TOP 1 AssentoId FROM Assentos WHERE OrgaoId = @orgaoId AND CargoOuFuncao = @cargo AND DataFim IS NULL`);
  if (result.recordset.length > 0) return true;
  return !!orgaoSigla && (await mandatosAbertos(pool, orgaoSigla)).some((x) => x.cadeira === cargoSigla);
}

// #242 — pôr alguém num cargo da Geral pela Estrutura é ocupar uma cadeira: valem as regras das cadeiras, contra os dois cadastros (as abertas em Órgãos que
// não acabam antes de `de` e os mandatos que se cruzam com o período de `de` a `ate`): uma pessoa por cadeira; ninguém acumula a Diretoria, o Conselho Fiscal e o CEI; e o parente até o 2º
// grau de quem está na Diretoria não entra no Conselho (nem o contrário: a ordem em que os dois são postos não muda a regra). Devolve a frase da recusa, ou
// null. Roda dentro da transação da posse, com a trava dos cargos da Geral (`pedirSql` dá um pedido novo dela).
const ROTULO_DO_ORGAO = { DIRETORIA_EXECUTIVA: "na Diretoria", CONSELHO_FISCAL: "no Conselho Fiscal", CEI: "no Conselho de Ética e Integridade", CONSELHO_CONSULTIVO_TECNICO: "no Conselho Consultivo Técnico" };
async function recusaDaCadeira(pedirSql, { cargo, membroId, nome, de, ate }) {
  const alvo = cargosDaGeral.doCargo(cargo);
  if (!alvo) return null;
  const abertas = (await pedirSql().input("de", sql.Date, de).query(`
    SELECT a.MembroId AS membroId, m.Nome AS nome, o.Sigla AS sigla, a.CargoOuFuncao AS cargo
    FROM Assentos a JOIN Orgaos o ON o.OrgaoId = a.OrgaoId JOIN MembroReferencia m ON m.MembroId = a.MembroId
    WHERE a.DataFim IS NULL AND (a.DataTerminoPrevisao IS NULL OR a.DataTerminoPrevisao >= @de) AND o.Sigla IN ('${Object.keys(ROTULO_DO_ORGAO).join("','")}')`)).recordset.map((x) => ({ ...x, membroId: Number(x.membroId) }));
  const naCadeira = abertas.find((x) => x.sigla === alvo.orgao && x.cargo === alvo.cadeira && x.membroId !== membroId);
  if (naCadeira) return `Em Órgãos, a cadeira de ${CATALOGOS_CARGOS_POR_ORGAO[alvo.orgao][alvo.cadeira].rotulo} ainda está com ${naCadeira.nome}. Encerre a cadeira lá antes de pôr outra pessoa.`;

  const todos = [...abertas, ...(await cargosDaGeral.ocupantes(pedirSql, { de, ate, todos: true })).map((x) => ({ membroId: x.membroId, nome: x.nome, sigla: x.orgao }))];
  const outroOrgao = todos.find((x) => x.membroId === membroId && x.sigla !== alvo.orgao && ORGAOS_INCOMPATIVEIS.includes(x.sigla));
  if (outroOrgao) return `${nome} já está ${ROTULO_DO_ORGAO[outroOrgao.sigla]}: ninguém acumula a Diretoria, o Conselho Fiscal e o Conselho de Ética e Integridade.`;

  const doOutroLado = alvo.orgao === cargosDaGeral.DIRETORIA ? (x) => x.sigla in ARTIGOS_VEDACAO_PARENTESCO_DIRETORIA : (x) => x.sigla === cargosDaGeral.DIRETORIA;
  const outros = todos.filter((x) => x.membroId !== membroId && doOutroLado(x));
  if (!outros.length) return null;
  const parente = await existeParentescoAte2Grau({ request: pedirSql }, null, membroId, new Set(outros.map((x) => x.membroId)));
  if (!parente.encontrado) return null;
  const quem = outros.find((x) => x.membroId === parente.comMembroId);
  return `${nome} é parente até o 2º grau de ${quem.nome}, que está ${ROTULO_DO_ORGAO[quem.sigla]}: parente de um não entra no outro.`;
}

// Os membros da Diretoria de agora (as cadeiras abertas em Órgãos e os mandatos da Estrutura), para a vedação de parentesco.
async function idsDaDiretoria(pool) {
  const r = await pool.request().query(`
    SELECT a.MembroId AS membroId FROM Assentos a JOIN Orgaos o ON o.OrgaoId = a.OrgaoId
    WHERE o.Sigla = 'DIRETORIA_EXECUTIVA' AND a.DataFim IS NULL
  `);
  return new Set([...r.recordset.map((x) => x.membroId), ...(await mandatosAbertos(pool, cargosDaGeral.DIRETORIA)).map((x) => x.membroId)]);
}

// Art. 32 — vacância/sucessão presidencial. Busca o Assento de PRESIDENTE mais
// recente: se ativo, não há vacância; se encerrado, calcula quem assume
// interinamente (próximo Vice ativo, na ordem; sem nenhum, cai pro CEI) e os
// prazos (90 dias indicação CIADSETA, +30 dias AGE) a partir da DataFim —
// mesmo princípio de prazo calculado na leitura já usado em Abandono/Cartas.
async function calcularSucessaoPresidencial(pool, sql, orgaoIdDiretoria, orgaoIdCEI) {
  const peloMandato = await cargosDaGeral.ocupantes(() => pool.request(), { orgao: cargosDaGeral.DIRETORIA });
  const posto = peloMandato.find((x) => x.cadeira === "PRESIDENTE");
  if (posto) return { vago: false, presidente: { membroId: posto.membroId, nome: posto.nome } };
  const presidenteResult = await pool.request().input("orgaoId", sql.Int, orgaoIdDiretoria).query(`
    SELECT TOP 1 a.AssentoId AS assentoId, a.MembroId AS membroId, m.Nome AS nome,
           CONVERT(varchar(10), a.DataFim, 120) AS dataFim, a.DataFim AS dataFimRaw
    FROM Assentos a JOIN MembroReferencia m ON m.MembroId = a.MembroId
    WHERE a.OrgaoId = @orgaoId AND a.CargoOuFuncao = 'PRESIDENTE' AND ${cadeiraComecou("a")}
    ORDER BY a.DataInicio DESC
  `);
  const presidente = presidenteResult.recordset[0];

  if (presidente && !presidente.dataFimRaw) {
    return { vago: false, presidente: { membroId: presidente.membroId, nome: presidente.nome } };
  }

  // Sem ninguém jamais cadastrado como Presidente, ou o último foi encerrado: vago.
  const vicesResult = await pool.request().input("orgaoId", sql.Int, orgaoIdDiretoria).query(`
    SELECT a.CargoOuFuncao AS cargo, a.MembroId AS membroId, m.Nome AS nome
    FROM Assentos a JOIN MembroReferencia m ON m.MembroId = a.MembroId
    WHERE a.OrgaoId = @orgaoId AND a.DataFim IS NULL AND ${cadeiraComecou("a")}
      AND a.CargoOuFuncao IN ('VICE_PRESIDENTE_1','VICE_PRESIDENTE_2','VICE_PRESIDENTE_3','VICE_PRESIDENTE_4')
  `);
  const vicesPorOrdem = [...vicesResult.recordset, ...peloMandato.filter((x) => /^VICE_/.test(x.cadeira)).map((x) => ({ cargo: x.cadeira, membroId: x.membroId, nome: x.nome }))]
    .map(v => Object.assign({}, v, { ordem: CARGOS_DIRETORIA[v.cargo].ordemSucessao }))
    .sort((a, b) => a.ordem - b.ordem);

  let interino = vicesPorOrdem[0] || null;
  let viaCEI = false;
  if (!interino) {
    const ceiResult = await pool.request().input("orgaoId", sql.Int, orgaoIdCEI).query(`
      SELECT TOP 1 a.MembroId AS membroId, m.Nome AS nome
      FROM Assentos a JOIN MembroReferencia m ON m.MembroId = a.MembroId
      WHERE a.OrgaoId = @orgaoId AND a.DataFim IS NULL AND ${cadeiraComecou("a")}
      ORDER BY a.DataInicio
    `);
    interino = ceiResult.recordset[0] || null;
    viaCEI = true;
  }

  const dataFim = presidente ? presidente.dataFim : null;
  const diasDesdeVacancia = dataFim ? estatuto.diasDesde(dataFim) : null;
  const prazoIndicacaoVencido = diasDesdeVacancia !== null && diasDesdeVacancia > DIAS_INDICACAO_CIADSETA;
  const diasAposPrazoIndicacao = prazoIndicacaoVencido ? diasDesdeVacancia - DIAS_INDICACAO_CIADSETA : null;
  const prazoAgeVencido = diasAposPrazoIndicacao !== null && diasAposPrazoIndicacao > DIAS_AGE_APOS_PRAZO;

  return {
    vago: true,
    dataVacancia: dataFim,
    diasDesdeVacancia,
    interino: interino ? { membroId: interino.membroId, nome: interino.nome, viaCEI } : null,
    prazoIndicacaoCiadseta: { dias: DIAS_INDICACAO_CIADSETA, vencido: prazoIndicacaoVencido },
    prazoAge: prazoIndicacaoVencido ? { dias: DIAS_AGE_APOS_PRAZO, vencido: prazoAgeVencido } : null
  };
}

// v4.8 (segunda parte) — verifica se `membroId` é de fato o Presidente
// (Pastor Presidente) em exercício, checando o Assento real na Diretoria
// Executiva (não uma permissão genérica) — usado pra suspender/reativar o
// Fundo de Execução Estratégica do PDQ (Art. 27), ação "excepcional" que
// só o próprio Presidente pode tomar.
async function ehPresidenteAtual(pool, sql, membroId) {
  const daEstrutura = await cargosDaGeral.ocupantes(() => pool.request(), { orgao: cargosDaGeral.DIRETORIA });
  // com um Presidente pela Estrutura, é só ele: a cadeira do anterior pode continuar aberta em Órgãos depois do fim do mandato
  const posto = daEstrutura.find((x) => x.cadeira === "PRESIDENTE");
  if (posto) return posto.membroId === Number(membroId);
  const orgao = await pool.request().query(`SELECT TOP 1 OrgaoId FROM Orgaos WHERE Sigla = 'DIRETORIA_EXECUTIVA'`);
  if (!orgao.recordset[0]) return false;
  const result = await pool.request().input("orgaoId", sql.Int, orgao.recordset[0].OrgaoId).input("membroId", sql.Int, membroId).query(`
    SELECT TOP 1 AssentoId FROM Assentos WHERE OrgaoId = @orgaoId AND CargoOuFuncao = 'PRESIDENTE' AND MembroId = @membroId AND DataFim IS NULL
      AND ${cadeiraComecou("Assentos")}
  `);
  return result.recordset.length > 0;
}

module.exports = {
  CARGOS_DIRETORIA,
  CARGOS_CONSELHO_FISCAL,
  CARGOS_CEI,
  CARGOS_CONSELHO_CONSULTIVO,
  CATALOGOS_CARGOS_POR_ORGAO,
  ORGAOS_INCOMPATIVEIS,
  ARTIGOS_VEDACAO_PARENTESCO_DIRETORIA,
  validarIncompatibilidadeExecutiva,
  cargoJaOcupado,
  recusaDaCadeira,
  idsDaDiretoria,
  calcularSucessaoPresidencial,
  ehPresidenteAtual
};
