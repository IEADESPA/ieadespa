// MeusDadosLGPD (público — "Meu Painel", auto-atendimento por matrícula)
// Direito de acesso e portabilidade (LGPD Art. 18, I e V): devolve, num único
// pacote, todos os dados pessoais que o sistema guarda daquela matrícula.
// vB.8 — Correção de base legal: até aqui (v1.9) isso ficava travado atrás
// do consentimento 'DADOS_CONTATO' — base legal ERRADA. O direito de acesso
// do titular (Art. 18) nunca depende de consentimento; o dado básico de
// membresia em si é tratado sob Art. 11, II, "d" (exercício regular de
// direitos da associação religiosa com os seus membros — a Trava 7-C corrigiu
// a alínea "a" que estava aqui), que DISPENSA consentimento. Consentimento continua
// valendo só pra Foto (uso de imagem) e pro uso do telefone/e-mail pra
// contato (Tipo='DADOS_CONTATO', ver shared/consentimentoFoto.js) — nunca
// mais pra bloquear a própria pessoa de ver o próprio cadastro.
// GET /api/lgpd/meus-dados/{matricula}
const { getPool, sql } = require("../shared/db");
const { registrarAuditoria } = require("../shared/auditoria");
const storage = require("../shared/storage");
const auth = require("../shared/auth");
const voluntariadoDb = require("../shared/voluntariadoDb");
const setoresTecnicosDb = require("../shared/setoresTecnicosDb");
const mmDb = require("../shared/ministerioMenoresDb");
const vistoriaDb = require("../shared/vistoriaAntecedentesDb");
const menoresConsentimentoDb = require("../shared/menoresConsentimentoDb");
const checkinInfantilDb = require("../shared/checkinInfantilDb");
const cuidadoPastoralDb = require("../shared/cuidadoPastoralDb");
const comunicacaoDb = require("../shared/comunicacaoDb");
const identidadeDb = require("../shared/identidadeVisualDb");
const criseSegurancaDb = require("../shared/criseSegurancaDb");
const voluntarioPagamentoDb = require("../shared/voluntarioPagamentoDb");
const { rotuloDaOutra } = require("../shared/vinculosFamiliares");

module.exports = async function (context, req) {
  const matricula = context.bindingData.matricula;
  if (!matricula) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Informe a matrícula na rota." } };
    return;
  }

  // v7.5 (revisão de segurança) — o direito de acesso é do PRÓPRIO titular: exige sessão e só entrega a matrícula da sessão. Antes a rota era aberta a quem
  // soubesse o número da matrícula, e este pacote traz endereço, processos e (agora) o IP do aceite do voluntariado. Termos pendentes não bloqueiam: o
  // direito de acesso não depende de assinar nada.
  const usuario = auth.exigirLoginIgnorandoTermos(req, context);
  if (!usuario) return;
  const alvo = Number(matricula);
  if (!Number.isInteger(alvo) || alvo <= 0 || String(alvo) !== String(matricula)) {
    context.res = { status: 400, body: { sucesso: false, mensagem: "Matrícula inválida." } };
    return;
  }
  if (Number(usuario.membroId) !== alvo) {
    context.res = { status: 403, body: { sucesso: false, mensagem: "Você só pode ver os seus próprios dados." } };
    return;
  }

  const pool = await getPool();
  const membroResult = await pool.request().input("mat", sql.Int, matricula).query(`
    SELECT m.MembroId AS membroId, m.Nome AS nome, m.Funcao AS funcao, c.Nome AS congregacao,
           m.Status AS status, CONVERT(varchar(10), m.DataNascimento, 120) AS dataNascimento,
           CONVERT(varchar(10), m.DataAdmissao, 120) AS dataAdmissao,
           CONVERT(varchar(10), m.DataBatismo, 120) AS dataBatismo,
           m.FormaAdmissao AS formaAdmissao, m.Origem AS origem, m.IgrejaAnterior AS igrejaAnterior,
           CONVERT(varchar(10), m.DataRitoRecebimento, 120) AS dataRitoRecebimento,
           m.NomeLidoRito AS nomeLidoRito, m.MinistranteRito AS ministranteRito, m.Sexo AS sexo,
           m.DizimistaFiel AS dizimistaFiel,
           m.SituacaoMembro AS situacaoMembro, d.Nome AS departamento, m.CargoMinisterial AS cargoMinisterial,
           m.Telefone AS telefone, m.Email AS email, m.Endereco AS endereco, e.Nome AS extensao,
           m.FotoUrl AS fotoUrl,
           m.Cpf AS cpf, m.NomeMae AS nomeMae, m.NomePai AS nomePai, m.Escolaridade AS escolaridade,
           CONVERT(varchar(33), m.CriadoEm, 126) AS criadoEm
    FROM MembroReferencia m
    LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId
    LEFT JOIN Departamentos d ON d.DepartamentoId = m.DepartamentoId
    LEFT JOIN ExtensoesTenda e ON e.ExtensaoId = m.ExtensaoId
    WHERE m.MembroId = @mat`);
  const membro = membroResult.recordset[0];
  if (!membro) {
    context.res = { status: 200, body: { sucesso: false, mensagem: "Matrícula não encontrada." } };
    return;
  }

  // Container privado (LGPD — shared/storage.js): URL crua não abre sozinha,
  // precisa de link assinado (SAS) de validade curta, gerado na hora.
  membro.fotoUrl = storage.urlComSas(membro.fotoUrl);

  const [lideranca, assentos, processos, vinculos, consentimentos, solicitacoes, casamentos, licencasCandidatura] = await Promise.all([
    pool.request().input("mat", sql.Int, matricula).query(`
      SELECT p.Nome AS papel, l.EscopoTipo AS escopoTipo, CONVERT(varchar(33), l.CriadoEm, 126) AS desde
      FROM Lideranca l JOIN Papeis p ON p.PapelId = l.PapelId WHERE l.MembroId = @mat`),
    pool.request().input("mat", sql.Int, matricula).query(`
      SELECT o.Nome AS orgao, a.CargoOuFuncao AS cargoOuFuncao, CONVERT(varchar(10), a.DataInicio, 120) AS dataInicio,
             CONVERT(varchar(10), a.DataFim, 120) AS dataFim
      FROM Assentos a JOIN Orgaos o ON o.OrgaoId = a.OrgaoId WHERE a.MembroId = @mat`),
    pool.request().input("mat", sql.Int, matricula).query(`
      SELECT COALESCE(o.Nome, ol.Nome) AS orgaoResponsavel, p.Motivo AS motivo, CONVERT(varchar(10), p.DataAbertura, 120) AS dataAbertura,
             p.Status AS status, p.Resultado AS resultado, p.DiasSancao AS diasSancao,
             CONVERT(varchar(10), p.DataTerminoPrevisao, 120) AS dataTerminoPrevisao
      FROM ProcessosDisciplinares p
      LEFT JOIN Orgaos o ON o.OrgaoId = p.OrgaoResponsavelId
      LEFT JOIN OrgaosLocais ol ON ol.OrgaoLocalId = p.OrgaoLocalId
      WHERE p.MembroId = @mat`),
    pool.request().input("mat", sql.Int, matricula).query(`
      SELECT m2.Nome AS parente, v.ResponsavelLegal AS responsavelLegal,
             t.Codigo AS tipoCodigo, t.RotuloDireto AS rotuloDireto, t.RotuloInverso AS rotuloInverso, 1 AS donoEhMembro,
             DATEDIFF(DAY, m2.DataNascimento, dono.DataNascimento) AS maisVelha
      FROM VinculosFamiliares v
      JOIN MembroReferencia m2 ON m2.MembroId = v.MembroParenteId
      JOIN MembroReferencia dono ON dono.MembroId = v.MembroId
      JOIN TiposVinculoFamiliar t ON t.TipoVinculoId = v.TipoVinculoId
      WHERE v.MembroId = @mat`),
    pool.request().input("mat", sql.Int, matricula).query(`
      SELECT Tipo AS tipo, Concedido AS concedido, BaseLegal AS baseLegal, CONVERT(varchar(33), DataRegistro, 126) AS dataRegistro
      FROM ConsentimentosLGPD WHERE MembroId = @mat ORDER BY DataRegistro DESC`),
    pool.request().input("mat", sql.Int, matricula).query(`
      SELECT Tipo AS tipo, Status AS status, CONVERT(varchar(33), DataSolicitacao, 126) AS dataSolicitacao
      FROM SolicitacoesTitularLGPD WHERE MembroId = @mat ORDER BY DataSolicitacao DESC`),
    pool.request().input("mat", sql.Int, matricula).query(`
      SELECT c.CasamentoId AS casamentoId, COALESCE(mc.Nome, c.NomeConjuge) AS conjuge, c.Modalidade AS modalidade,
             c.Celebrante AS celebrante, CONVERT(varchar(10), c.DataCasamento, 120) AS dataCasamento,
             c.RegistradoCartorio AS registradoCartorio
      FROM Casamentos c LEFT JOIN MembroReferencia mc ON mc.MembroId = c.MembroConjugeId
      WHERE c.MembroId = @mat ORDER BY c.DataCasamento DESC`),
    pool.request().input("mat", sql.Int, matricula).query(`
      SELECT LicencaId AS licencaId, CONVERT(varchar(10), DataPleito, 120) AS dataPleito,
             CONVERT(varchar(10), DataInicioLicenca, 120) AS dataInicioLicenca, Status AS status
      FROM LicencasCandidatura WHERE MembroId = @mat ORDER BY DataPleito DESC`)
  ]);

  // v7.5 — voluntariado (adesão com IP e cabeçalhos, equipes, serviços, remoções): lido só aqui, a pedido do titular; nenhuma rotina exporta isto.
  const voluntariado = await voluntariadoDb.dadosDoTitular(pool, alvo);
  // v7.6 — Setores Técnicos (vínculos, Termo com IP, atos cautelares que a pessoa emitiu) e os Termos de Vistoria de antecedentes feitos sobre ela.
  const setoresTecnicos = await setoresTecnicosDb.dadosDoTitular(pool, alvo);
  const vistoriasAntecedentes = await vistoriaDb.dadosDoTitular(pool, alvo);
  // v7.7 — consentimento do responsável (LGPD art. 14, § 1º): o que a pessoa autorizou COMO RESPONSÁVEL (com o IP dela) e o que foi autorizado SOBRE ela quando era menor.
  const consentimentosMenores = await menoresConsentimentoDb.dadosDoTitular(pool, alvo);
  // v7.7 — ministério com menores: o aceite da política (com o IP dela), a ficha confirmada, as retiradas da escala e as comunicações que a própria pessoa fez à Diretoria.
  const ministerioMenores = await mmDb.dadosDoTitular(pool, alvo);
  // v7.10 — check-in infantil: quantas vezes a pessoa (como criança, como quem trouxe ou retirou, como autorizada) consta nos registros e se há dado de saúde dela guardado.
  const checkinInfantil = await checkinInfantilDb.dadosDoTitular(pool, alvo);
  // v7.11 — cuidado pastoral: os pedidos que a pessoa fez (com o texto: são dela) e QUANTAS notas e acompanhamentos existem sobre ela e de quando (o texto escrito pela
  // liderança sobre ela sai a pedido, pelo Encarregado: o mesmo critério da v7.5 para texto escrito por outros).
  const cuidadoPastoral = await cuidadoPastoralDb.dadosDoTitular(pool, alvo);
  // v7.12 — comunicação: o histórico de consentimento (canal, categoria, sim/não, origem, versão do texto) e quantos comunicados a pessoa recebeu.
  const comunicacao = await comunicacaoDb.dadosDoTitular(pool, alvo);
  // v7.14 — identidade visual: as sugestões de tema e as artes que a pessoa mandou (com a situação de cada uma)
  const identidadeVisual = await identidadeDb.dadosDoTitular(pool, alvo);
  // v7.15 — segurança e crise: a equipe de segurança (congregação, função, desde e até), as crises em que a pessoa foi o porta-voz e quantos registros dela há na crise.
  const criseSeguranca = await criseSegurancaDb.dadosDoTitular(pool, alvo);
  // v8.1 — AFM e CLI: as matrículas (com o nível), as desmatrículas, as exclusões da CLI por faltas e o corpo docente.
  const afmCli = await require("../shared/afmDb").dadosDoTitular(pool, alvo);
  // v8.6 — a educação continuada: as reciclagens, os exames (com a justificativa da própria pessoa) e o que está pendente
  afmCli.educacaoContinuada = await require("../shared/educacaoContinuadaDb").dadosDoTitular(pool, alvo);
  // v8.7 — o histórico escolar da AFM: as matrículas nos cursos, as turmas (nota, frequência, resultado), os aproveitamentos (com o parecer), os documentos emitidos e as turmas em que leciona
  afmCli.historicoEscolar = await require("../shared/seminarioDb").dadosDoTitular(pool, alvo);
  // v8.2 — escada ministerial: o histórico de cargos (de quando a quando, e por onde chegou).
  // v8.3 — os processos de consagração (parecer do CEI só com o resultado e a data; a fundamentação fica com o CEI), a taxa e a cerimônia.
  // v8.4 — as vias da credencial (sem o código de segurança do QR).
  // Trava 8-A — e as cerimônias em que a pessoa esteve na Comissão de Unção.
  const escada = { cargos: await require("../shared/escadaDb").historicoDe(pool, alvo), consagracoes: await require("../shared/consagracaoDb").dadosDoTitular(pool, alvo),
    credenciais: await require("../shared/credencialDb").dadosDoTitular(pool, alvo), comissaoUncao: await require("../shared/consagracaoDb").comissoesDoTitular(pool, alvo),
    // v8.5 — a caminhada na trilha de discipulado (o que está feito, de onde veio, e o próximo passo)
    discipulado: await require("../shared/discipuladoDb").dadosDoTitular(pool, alvo) };
  // Trava 7-C — tesouraria: o cadastro de fornecedor ligado à pessoa (quando ela presta serviço e recebe da Igreja) e os avisos registrados nos pagamentos a ela
  // (voluntário, pagamento habitual, cachê/comissão: o tesoureiro leu e confirmou), com a data.
  const tesouraria = await voluntarioPagamentoDb.dadosDoTitular(pool, alvo);
  // v9.1 — entidades vinculadas: as funções que a pessoa ocupa ou ocupou na direção de uma entidade e as intervenções em que foi o interventor
  const entidadesVinculadas = await require("../shared/entidadesVinculadasDb").dadosDoTitular(pool, alvo);
  // v9.2 — expansão: as Extensões da Tenda que a pessoa encarregou ou encarrega (Regimento Art. 109-A, I)
  const extensoesEncarregadas = await require("../shared/expansaoDb").dadosDoTitular(pool, alvo);
  // Trava 9-A — e os atos dela nos pedidos de expansão (pediu, deu o parecer, desistiu, registrou a decisão)
  const expansaoAtos = await require("../shared/expansaoDb").atosDoTitular(pool, alvo);
  // v9.3 — Distritos: os balanços anuais que a pessoa enviou ao NIF e as intervenções em que teve a função de Interventor
  const distritos = await require("../shared/distritosDb").dadosDoTitular(pool, alvo);
  // v9.4 — Missões: os envios da pessoa como missionária (o campo, as datas, o sustento e quantos relatórios chegaram) e os atos dela nos envios
  const missoes = await require("../shared/missoesDb").dadosDoTitular(pool, alvo);
  const missoesAtos = await require("../shared/missoesDb").atosDoTitular(pool, alvo);
  // v9.5 — Território: o endereço em linhas (o bairro da lista) e os atos da pessoa (bairros cadastrados, critérios, pontos de Extensão)
  const territorio = { endereco: await require("../shared/territorioDb").dadosDoTitular(pool, alvo), atos: await require("../shared/territorioDb").atosDoTitular(pool, alvo) };
  // FASE 10, Estrutura (o portão de 15/12/2026, I-5) — os cargos da pessoa (os mandatos, também os encerrados) e o termo de posse de cada um, com o texto aceito
  const estrutura = await require("../shared/estruturaTermoDb").dadosDoTitular(pool, alvo);

  await registrarAuditoria({ tabela: "MembroReferencia", registroId: Number(matricula), acao: "Acessou os próprios dados (LGPD)", usuarioId: Number(matricula) });

  context.res = {
    status: 200,
    headers: { "Content-Type": "application/json" },
    body: {
      sucesso: true,
      geradoEm: new Date().toISOString(),
      membro,
      liderancas: lideranca.recordset,
      assentos: assentos.recordset,
      processosDisciplinares: processos.recordset,
      vinculosFamiliares: vinculos.recordset.map((v) => ({ parente: v.parente, vinculo: rotuloDaOutra(v), responsavelLegal: v.responsavelLegal })),
      consentimentos: consentimentos.recordset,
      solicitacoesLgpd: solicitacoes.recordset,
      casamentos: casamentos.recordset,
      licencasCandidatura: licencasCandidatura.recordset,
      voluntariado,
      setoresTecnicos,
      vistoriasAntecedentes,
      consentimentosMenores,
      ministerioMenores,
      checkinInfantil,
      cuidadoPastoral,
      comunicacao,
      identidadeVisual,
      afmCli,
      escada,
      criseSeguranca,
      tesouraria,
      entidadesVinculadas,
      extensoesEncarregadas,
      expansaoAtos,
      distritos,
      missoes,
      missoesAtos,
      territorio,
      estrutura
    }
  };
};
