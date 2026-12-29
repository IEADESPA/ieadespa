// GestaoSaidas (v4.5, primeira parte; segunda parte adiciona duplicidade
// e 3 cotações)
// Solicitação de Pagamento → documentação obrigatória (nota fiscal, Reg.
// Art. 120 §2º) → aprovação por ALÇADA DE VALOR (AlcadasAprovacao: quanto
// maior o valor, mais aprovadores distintos e de nível territorial mais
// alto são exigidos) → pagamento → comprovante. Segregação de funções
// (princípio 2.7): quem solicita nunca aprova/rejeita a própria
// solicitação. Saldo do Centro de Custo (Local de uma congregação, ou
// Geral consolidado — v4.1.3) nunca fica negativo: o pagamento é
// bloqueado, não uma marcação manual (shared/tesouraria.js::saldoCentroCusto).
// Se a categoria for de fundo RESTRITO (v4.2), a Saída exige uma Campanha
// (v4.4) de origem e não pode gastar além do que ela arrecadou de fato
// (shared/tesouraria.js::saldoRestanteCampanha) — fecha o ciclo prometido
// em v4.2 ("a Saída correspondente só libera gasto na mesma finalidade").
// Cancelamento nunca é exclusão (mesmo princípio de v4.1.1) — mas uma
// Saída já PAGA não pode ser cancelada (dinheiro já saiu; corrige-se com
// um lançamento de ajuste auditado, não reescrevendo histórico).
// PAGAR roda numa transação sob a trava de aplicação "PagamentoSaida", com a linha da Saída travada, e usa as conferências compartilhadas
// (shared/conferenciaPagamento.js: fornecedor confirmado, Fundo PDQ, tutela, saldo do centro de custo já descontando o reservado em remessas, campanha) — as MESMAS que a
// geração da remessa bancária e o retorno do banco repetem na hora de o dinheiro sair (inclusive fornecedor ativo). Uma Saída que está numa remessa aguardando retorno não se paga na mão.
// Toda mudança de situação (APROVAR, REJEITAR, PAGAR, CANCELAR) leva o estado esperado no WHERE e confere as linhas afetadas: duas aprovações, aprovar × cancelar ou rejeitar × aprovar
// ao mesmo tempo nunca se sobrescrevem — quem chega depois recebe "a situação mudou". APROVAR (voto + virada para APROVADA) roda numa transação com a linha da Saída travada.
// v4.5 (segunda parte):
//  - "possivelDuplicidade" é CALCULADO NA LEITURA (mesmo fornecedor +
//    mesmo valor + janela de 7 dias, status ainda ativo) — vira um alerta
//    visível pra quem aprova, nunca um bloqueio automático (pode ser uma
//    parcela legítima repetida).
//  - Acima do valor de referência configurável (ParametrosSaida), a
//    solicitação exige 3 cotações anexadas (Reg. Art. 62) — sem isso nem
//    entra no sistema.
// Trava 7-C (decisão de 23/10/2026 — regras de dinheiro do voluntário: SÓ AVISAR, não bloquear): ao lançar a saída para pessoa física, o servidor confere
//  - o fornecedor está ligado a um membro que é voluntário ativo (Fornecedores.MembroId; termo de adesão vigente ou equipe de escala ativa): o serviço voluntário é gratuito
//    (Lei 9.608/98; Regimento Art. 135) e o serviço pago pede Ordem de Serviço prévia (Art. 133 §4º);
//  - pagamentos à mesma pessoa em semanas diferentes, acima do limite (Prazos TESOURARIA_HABITUAL_PAGAMENTOS e _JANELA_DIAS, padrão 3 em 60 dias): a "diarista disfarçada"
//    (Art. 135 §2º);
//  - cachê ou comissão na descrição, para voluntário (Art. 135 §3º).
//  Havendo aviso, a primeira tentativa NÃO grava: responde { sucesso:false, precisaConfirmarAvisos:true, avisos[{codigo,rotulo,texto}] }. A tela mostra os avisos e repete com
//  `confirmoAvisos: [códigos]`; se todos os avisos de AGORA estão confirmados, a saída e os avisos (texto mostrado, quem confirmou, quando) entram juntos numa transação
//  (SaidaAvisosVoluntario, que não se edita). O detalhe da saída mostra os avisos a quem aprova e paga. Regra pura: shared/voluntarioPagamento.js.
// GET  /api/saidas?congregacaoId=&status= -> lista dentro do escopo do usuário
// GET  /api/saidas/{id} -> detalhe + aprovações + cotações já registradas
// POST /api/saidas -> { congregacaoId, fornecedorId, tipo, descricao, valor, campanhaId?,
//        documentoFiscalBase64, mimeType, cotacoes?: [{fornecedorNome, valor, documentoBase64, mimeType}] }
// PUT  /api/saidas/{id} -> { acao: 'APROVAR'|'REJEITAR'|'PAGAR'|'CANCELAR', motivo?, comprovanteBase64?, mimeType? }
const auth = require("../shared/auth");
const { registrarAuditoria } = require("../shared/auditoria");
const { getPool, sql } = require("../shared/db");
const { desfazerTransacao } = require("../shared/transacao");
const storage = require("../shared/storage");
const tesouraria = require("../shared/tesouraria");
const antigo = require("../shared/finAntigo");
const compliance = require("../shared/compliance");
const psc = require("../shared/psc");
const conferencia = require("../shared/conferenciaPagamento");
const { obterTrava } = require("../shared/financeiroSeguro");
const { afetadas } = require("../shared/entradaFinanceira");
const { violouUnicidade } = require("../shared/violacaoUnica");
const vp = require("../shared/voluntarioPagamento");
const { condicaoSqlEscopoCongregacao } = require("../shared/escopoRotas");
const POR_PAGINA_PADRAO = 50;
const POR_PAGINA_MAX = 200;
const vpDb = require("../shared/voluntarioPagamentoDb");
const { hojeBrasilia } = require("../shared/dataBrasilia");

const MIME_PERMITIDOS = ["application/pdf", "image/jpeg", "image/png"];
const TAMANHO_MAXIMO_BYTES = 15 * 1024 * 1024;
const ACOES = ["APROVAR", "REJEITAR", "PAGAR", "CANCELAR"];

// Devolve { url } ou { erro: "texto" } — os chamadores olham `erro`. (Antes devolvia { sucesso: false, mensagem } e ninguém lia isso: um formato inválido seguia
// adiante com url indefinida e o pagamento era gravado SEM comprovante.)
async function validarEUpload(comprovanteBase64, mimeType, context) {
  if (!mimeType || !MIME_PERMITIDOS.includes(mimeType)) {
    return { erro: `Formato inválido. Use um de: ${MIME_PERMITIDOS.join(", ")}.` };
  }
  let buffer;
  try { buffer = Buffer.from(comprovanteBase64, "base64"); } catch (e) {
    return { erro: "Arquivo inválido." };
  }
  if (buffer.length === 0 || buffer.length > TAMANHO_MAXIMO_BYTES) {
    return { erro: "Arquivo vazio ou maior que 15 MB." };
  }
  try {
    const url = await storage.salvarDocumento(buffer, mimeType);
    return { url };
  } catch (erroUpload) {
    context.log.error("Falha ao salvar arquivo no Blob Storage:", erroUpload.message);
    return { erro: "Falha ao salvar o arquivo. Avise a equipe técnica." }; // o detalhe do erro fica só no log
  }
}

// v5.4 — sigla do departamento de quem só tem "tesouraria_departamental"
// (não "financeiro") — usada por `tesouraria.podeOperarCentroCusto` pra
// restringir Saídas à categoria do próprio departamento.
async function siglaDepartamentoDoUsuario(pool, usuario) {
  if (!usuario.departamentoId) return null;
  const r = await pool.request().input("id", sql.Int, usuario.departamentoId).query(`SELECT Sigla FROM Departamentos WHERE DepartamentoId = @id`);
  return r.recordset[0] ? r.recordset[0].Sigla : null;
}

module.exports = async function (context, req) {
  const id = context.bindingData.id;
  const usuario = auth.exigirAlgumaPermissao(req, context, ["financeiro", "tesouraria_departamental"]);
  if (!usuario) return;
  const pool = await getPool();
  const siglaDepartamentoUsuario = auth.temPermissao(usuario, "financeiro") ? null : await siglaDepartamentoDoUsuario(pool, usuario);

  const SELECT_BASE = `
    SELECT s.SaidaId AS saidaId, s.CongregacaoId AS congregacaoId, c.Nome AS congregacaoNome,
           s.FornecedorId AS fornecedorId, f.Nome AS fornecedorNome, s.Tipo AS tipo, cs.Nome AS categoriaNome,
           cs.CentroCusto AS centroCusto, s.Descricao AS descricao, s.Valor AS valor, s.CampanhaId AS campanhaId,
           camp.Nome AS campanhaNome, s.DocumentoFiscalUrl AS documentoFiscalUrl, s.ComprovantePagamentoUrl AS comprovantePagamentoUrl,
           s.Status AS status, s.SolicitadoPor AS solicitadoPor, ms.Nome AS solicitadoPorNome,
           CONVERT(varchar(33), s.SolicitadoEm, 126) AS solicitadoEm, s.MotivoRejeicao AS motivoRejeicao,
           s.PagoPor AS pagoPor, CONVERT(varchar(33), s.PagoEm, 126) AS pagoEm,
           s.MotivoCancelamento AS motivoCancelamento,
           CASE WHEN EXISTS (
             SELECT 1 FROM SaidasTesouraria s2
             WHERE s2.SaidaId <> s.SaidaId AND s2.FornecedorId = s.FornecedorId AND s2.Valor = s.Valor
               AND s2.Status NOT IN ('REJEITADA', 'CANCELADA')
               AND ABS(DATEDIFF(DAY, s2.SolicitadoEm, s.SolicitadoEm)) <= 7
           ) THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS possivelDuplicidade
    FROM SaidasTesouraria s
    JOIN Congregacoes c ON c.CongregacaoId = s.CongregacaoId
    JOIN Fornecedores f ON f.FornecedorId = s.FornecedorId
    JOIN CategoriasSaida cs ON cs.Codigo = s.Tipo
    JOIN MembroReferencia ms ON ms.MembroId = s.SolicitadoPor
    LEFT JOIN Campanhas camp ON camp.CampanhaId = s.CampanhaId
  `;

  if (req.method === "GET" && !id) {
    const { congregacaoId, status } = req.query || {};
    const paginada = req.query && req.query.pagina !== undefined && req.query.pagina !== "";
    const request = pool.request();
    let where = "1=1";
    // FASE 10 (raio-x de velocidade, 17/11/2026): o escopo de quem pede vai para o WHERE (antes lia todas as saídas da Igreja e filtrava na memória).
    // A regra do centro de custo (tesouraria departamental) continua na memória, linha a linha, junto com a segunda trava do escopo.
    const condEscopo = await condicaoSqlEscopoCongregacao(pool, usuario, request, "s.CongregacaoId");
    if (condEscopo === "") {
      context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: paginada ? { sucesso: true, itens: [], total: 0, pagina: 1, porPagina: POR_PAGINA_PADRAO } : [] };
      return;
    }
    if (condEscopo) where += ` AND ${condEscopo}`;
    if (congregacaoId) {
      const idCong = auth.idDeRota(congregacaoId);
      if (!idCong) { context.res = { status: 400, body: { sucesso: false, mensagem: "congregacaoId inválido." } }; return; }
      request.input("congregacaoId", sql.Int, idCong); where += " AND s.CongregacaoId = @congregacaoId";
    }
    if (status) { request.input("status", sql.NVarChar(20), String(status).slice(0, 20)); where += " AND s.Status = @status"; }
    // páginas só quando pedidas (?pagina=N&porPagina=M); sem elas, a lista inteira do escopo, como a tela de hoje espera.
    // Com a regra do centro de custo aplicada depois, a página da tesouraria departamental pode vir com menos itens que porPagina (o total é o do escopo).
    let pagina = 1, porPagina = POR_PAGINA_PADRAO, paginacao = "";
    if (paginada) {
      pagina = Math.min(Math.max(parseInt(req.query.pagina, 10) || 1, 1), 100000);
      porPagina = Math.min(Math.max(parseInt(req.query.porPagina, 10) || POR_PAGINA_PADRAO, 1), POR_PAGINA_MAX);
      request.input("pular", sql.Int, (pagina - 1) * porPagina).input("trazer", sql.Int, porPagina);
      paginacao = " OFFSET @pular ROWS FETCH NEXT @trazer ROWS ONLY";
    }
    const result = await request.query(`${paginada ? `SELECT COUNT(*) AS total FROM SaidasTesouraria s WHERE ${where};` : ""}${SELECT_BASE} WHERE ${where} ORDER BY s.SolicitadoEm DESC, s.SaidaId DESC${paginacao}`);
    const total = paginada ? Number((result.recordsets[0][0] || {}).total) || 0 : null;
    const linhas = paginada ? (result.recordsets[1] || []) : result.recordset;
    const saidas = linhas
      .filter(s => auth.estaNoEscopo(usuario, s.congregacaoNome) && tesouraria.podeOperarCentroCusto(usuario, s.centroCusto, siglaDepartamentoUsuario))
      .map(s => Object.assign({}, s, {
      documentoFiscalUrl: storage.urlDocumentoComSas(s.documentoFiscalUrl),
      comprovantePagamentoUrl: s.comprovantePagamentoUrl ? storage.urlDocumentoComSas(s.comprovantePagamentoUrl) : null
    }));
    context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: paginada ? { sucesso: true, itens: saidas, total, pagina, porPagina } : saidas };
    return;
  }

  if (req.method === "GET" && id) {
    const result = await pool.request().input("id", sql.Int, id).query(`${SELECT_BASE} WHERE s.SaidaId = @id`);
    if (result.recordset.length === 0) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Saída não encontrada." } };
      return;
    }
    const saida = result.recordset[0];
    if (!auth.estaNoEscopo(usuario, saida.congregacaoNome) || !tesouraria.podeOperarCentroCusto(usuario, saida.centroCusto, siglaDepartamentoUsuario)) {
      context.res = { status: 403, body: { sucesso: false, mensagem: "Fora do seu escopo de atuação." } };
      return;
    }
    const alcada = await pool.request().input("valor", sql.Decimal(10, 2), saida.valor)
      .query(`SELECT TOP 1 * FROM AlcadasAprovacao WHERE ValorMinimo <= @valor ORDER BY ValorMinimo DESC`);
    const aprovacoes = await pool.request().input("id", sql.Int, id).query(`
      SELECT a.AprovadoPor AS aprovadoPor, m.Nome AS aprovadoPorNome, CONVERT(varchar(33), a.AprovadoEm, 126) AS aprovadoEm
      FROM SaidaAprovacoes a JOIN MembroReferencia m ON m.MembroId = a.AprovadoPor WHERE a.SaidaId = @id
    `);
    const cotacoes = await pool.request().input("id", sql.Int, id).query(`
      SELECT CotacaoId AS cotacaoId, FornecedorNome AS fornecedorNome, Valor AS valor, DocumentoUrl AS documentoUrl
      FROM SaidaCotacoes WHERE SaidaId = @id ORDER BY Valor
    `);
    context.res = {
      status: 200, headers: { "Content-Type": "application/json" },
      body: Object.assign({}, saida, {
        documentoFiscalUrl: storage.urlDocumentoComSas(saida.documentoFiscalUrl),
        comprovantePagamentoUrl: saida.comprovantePagamentoUrl ? storage.urlDocumentoComSas(saida.comprovantePagamentoUrl) : null,
        aprovacoes: aprovacoes.recordset,
        cotacoes: cotacoes.recordset.map(c => Object.assign({}, c, { documentoUrl: storage.urlDocumentoComSas(c.documentoUrl) })),
        avisosVoluntario: await vpDb.avisosDaSaida(pool, id),
        alcada: alcada.recordset[0] ? { nivelMinimoAprovador: alcada.recordset[0].NivelMinimoAprovador, quantidadeAprovadores: alcada.recordset[0].QuantidadeAprovadores } : null
      })
    };
    return;
  }

  if (req.method === "POST") {
    const { congregacaoId, fornecedorId, tipo, descricao, valor, campanhaId, documentoFiscalBase64, mimeType, cotacoes, bemId, notaFiscalCnpjIgrejaConfirmado } = req.body || {};
    if (!congregacaoId || !fornecedorId || !tipo || !descricao || !descricao.trim() || !valor) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Campos obrigatórios: congregacaoId, fornecedorId, tipo, descricao, valor." } };
      return;
    }
    // Trava 7-C (achado do roteiro de lixo, e2e-45): identificador malformado ("abc", 2^40, lista) virava erro do driver (500); agora é 400, antes de qualquer consulta.
    if (!auth.idDeRota(congregacaoId) || !auth.idDeRota(fornecedorId)) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "congregacaoId e fornecedorId precisam ser identificadores válidos." } };
      return;
    }
    if (Number(valor) <= 0) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Valor deve ser maior que zero." } };
      return;
    }
    if (!documentoFiscalBase64 || !mimeType) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Anexe a nota fiscal/recibo — documentação obrigatória desde a solicitação (Reg. Art. 120 §2º)." } };
      return;
    }
    // v4.5 (segunda parte) — acima do valor de referência (configurável,
    // Reg. Art. 62), a solicitação exige 3 cotações já anexadas.
    const parametros = await pool.request().query(`SELECT ValorReferenciaCotacoes FROM ParametrosSaida WHERE ParametroId = 1`);
    const valorReferencia = parametros.recordset[0] ? Number(parametros.recordset[0].ValorReferenciaCotacoes) : Infinity;
    const cotacoesValidas = Array.isArray(cotacoes) ? cotacoes.filter(c => c && c.fornecedorNome && c.valor && c.documentoBase64 && c.mimeType) : [];
    if (Number(valor) >= valorReferencia && cotacoesValidas.length < 3) {
      context.res = { status: 400, body: { sucesso: false, mensagem: `Valores a partir de R$ ${valorReferencia.toFixed(2)} exigem 3 cotações anexadas (Reg. Art. 62) — anexe pelo menos 3.` } };
      return;
    }
    const congNome = await pool.request().input("id", sql.Int, congregacaoId).query(`SELECT Nome FROM Congregacoes WHERE CongregacaoId = @id`);
    if (congNome.recordset.length === 0 || !auth.estaNoEscopo(usuario, congNome.recordset[0].Nome)) {
      context.res = { status: 403, body: { sucesso: false, mensagem: "Fora do seu escopo de atuação." } };
      return;
    }
    // v9.4 — o sustento missionário só nasce da geração do mês, na tela de Missões (com a decisão do envio e o relatório de campo em dia): lançado à mão, ele não
    // passaria pela determinação do Pastor Presidente (Regimento, Art. 134 §6º, I) nem entraria nas contas da prestação de contas das Missões
    if (["SUSTENTO_MISSIONARIO", "SUSTENTO_MISSIONARIO_LOCAL"].includes(String(tipo || "").toUpperCase())) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "O sustento missionário é gerado pela Tesouraria Geral na tela de Missões (aba Expansão), nunca lançado à mão." } };
      return;
    }
    const categoria = await pool.request().input("codigo", sql.NVarChar(30), tipo).query(`SELECT * FROM CategoriasSaida WHERE Codigo = @codigo AND Ativa = 1`);
    if (categoria.recordset.length === 0) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Categoria de saída inválida ou inativa. Cadastre-a em Financeiro → Plano de Contas → Categorias de Saída." } };
      return;
    }
    if (!tesouraria.podeOperarCentroCusto(usuario, categoria.recordset[0].CentroCusto, siglaDepartamentoUsuario)) {
      context.res = { status: 403, body: { sucesso: false, mensagem: "Você só pode lançar despesa na categoria do seu próprio departamento." } };
      return;
    }
    const cat = categoria.recordset[0];
    // #317: a tela nova já recebe isto (shared/finAntigo.js)
    const recusa = antigo.recusaDaSaida(cat, tipo);
    if (recusa) {
      context.res = { status: 200, body: { sucesso: false, mensagem: recusa } };
      return;
    }
    // v7.1 (PSC, Art. 129 §3º, I) — o caixa local de uma Extensão da Tenda
    // (congregação rebaixada) é recolhido: nada de despesa nova no centro de
    // custo local nem no departamental dela.
    if (cat.CentroCusto === "LOCAL" || tesouraria.centroCustoDepartamental(cat.CentroCusto)) {
      const tutela = await psc.consultarTutela(pool, congregacaoId);
      if (tutela.sobTutela) {
        context.res = { status: 200, body: { sucesso: false, mensagem: tutela.mensagem } };
        return;
      }
    }
    if (cat.TipoFundo === "RESTRITO") {
      if (!campanhaId) {
        context.res = { status: 400, body: { sucesso: false, mensagem: "Esta categoria é de fundo restrito — informe a campanhaId de origem do dinheiro." } };
        return;
      }
      const campanha = await pool.request().input("id", sql.Int, campanhaId).query(`SELECT Status FROM Campanhas WHERE CampanhaId = @id`);
      if (campanha.recordset.length === 0 || campanha.recordset[0].Status !== "ATIVA") {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Campanha inválida ou não está ativa." } };
        return;
      }
      const saldoRestante = await tesouraria.saldoRestanteCampanha(pool, sql, campanhaId);
      if (Number(valor) > saldoRestante) {
        context.res = { status: 200, body: { sucesso: false, mensagem: `A campanha só tem R$ ${saldoRestante.toFixed(2)} disponível (considerando o que já está aprovado/pago) — reduza o valor ou aguarde mais arrecadação confirmada.` } };
        return;
      }
    } else if (campanhaId) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Esta categoria é de fundo livre — não vincule a uma campanha (isso é só pra categorias restritas)." } };
      return;
    }
    if (cat.CentroCusto === "PDQ") {
      const suspensao = await tesouraria.suspensaoAtivaFundoPdq(pool, sql);
      if (suspensao) {
        context.res = { status: 200, body: { sucesso: false, mensagem: `O Fundo de Execução Estratégica (PDQ) está suspenso pelo Pastor Presidente desde ${new Date(suspensao.SuspensoEm).toLocaleDateString("pt-BR")} — motivo: ${suspensao.MotivoSuspensao}.` } };
        return;
      }
    }
    // v4.23 (Art. 155 §3º): combustível só custeado para o veículo
    // presidencial, e só com nota fiscal confirmada no CNPJ da Igreja
    // (não reembolso pessoal) — bloqueio real, não aviso.
    if (tipo === "COMBUSTIVEL") {
      if (!bemId) {
        context.res = { status: 400, body: { sucesso: false, mensagem: "Custeio de combustível exige o veículo (bemId) vinculado — Art. 155 §3º, I." } };
        return;
      }
      const veiculo = await pool.request().input("bemId", sql.Int, bemId)
        .query(`SELECT v.EhVeiculoPresidencial FROM VeiculosFrota v JOIN BensPatrimoniais b ON b.BemId = v.BemId WHERE v.BemId = @bemId AND b.Tipo = 'VEICULO'`);
      if (veiculo.recordset.length === 0 || !veiculo.recordset[0].EhVeiculoPresidencial) {
        context.res = { status: 400, body: { sucesso: false, mensagem: "Custeio de combustível é exclusivo do veículo presidencial (Art. 155 §3º, I) — este veículo não está cadastrado como tal." } };
        return;
      }
      if (!notaFiscalCnpjIgrejaConfirmado) {
        context.res = { status: 400, body: { sucesso: false, mensagem: "Confirme que a nota fiscal foi emitida no CNPJ da Igreja — vedado reembolso de combustível pago pelo condutor (Art. 155 §3º, II-III)." } };
        return;
      }
    } else if (bemId) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "bemId só se aplica à categoria COMBUSTIVEL." } };
      return;
    }

    const fornecedor = await pool.request().input("id", sql.Int, fornecedorId).query(`SELECT * FROM Fornecedores WHERE FornecedorId = @id`);
    if (fornecedor.recordset.length === 0 || !fornecedor.recordset[0].Ativo) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Fornecedor não encontrado ou inativo." } };
      return;
    }
    if (!fornecedor.recordset[0].DadosBancariosConfirmados) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Os dados bancários deste fornecedor foram alterados recentemente e aguardam confirmação — peça pra outra pessoa da Tesouraria confirmar antes de solicitar pagamento." } };
      return;
    }

    // Verificação de pagamento duplicado (mesmo fornecedor + mesmo valor +
    // janela de 7 dias) — ALERTA, nunca bloqueio automático (pode ser uma
    // parcela legítima repetida, ex: aluguel mensal igual todo mês).
    const duplicidade = await pool.request().input("fornecedorId", sql.Int, fornecedorId).input("valor", sql.Decimal(10, 2), valor)
      .query(`SELECT COUNT(*) AS total FROM SaidasTesouraria
              WHERE FornecedorId = @fornecedorId AND Valor = @valor AND Status NOT IN ('REJEITADA', 'CANCELADA')
                AND SolicitadoEm >= DATEADD(DAY, -7, SYSUTCDATETIME())`);
    const avisoDuplicidade = duplicidade.recordset[0].total > 0
      ? " ⚠️ Atenção: já existe outra solicitação para este mesmo fornecedor e valor nos últimos 7 dias — confira antes de aprovar, pode ser pagamento em duplicidade."
      : "";

    // Trava 7-C — os avisos das regras de dinheiro do voluntário (só avisar): conferidos ANTES de subir o arquivo; sem a confirmação de cada um, nada é gravado.
    const avisos = await vpDb.avisosParaSaida(pool, { fornecedorId, descricao: descricao.trim(), hoje: hojeBrasilia() });
    if (avisos.length > 0 && !vp.todosConfirmados(avisos, (req.body || {}).confirmoAvisos)) {
      context.res = {
        status: 200, headers: { "Content-Type": "application/json" },
        body: {
          sucesso: false, precisaConfirmarAvisos: true,
          avisos: avisos.map((a) => ({ codigo: a.codigo, rotulo: vp.ROTULOS[a.codigo], texto: a.texto })),
          mensagem: "Leia os avisos sobre esta pessoa e confirme que leu para registrar a solicitação (o sistema avisa, não impede: a decisão é de quem lança)."
        }
      };
      return;
    }

    const { erro, url } = await validarEUpload(documentoFiscalBase64, mimeType, context);
    if (erro) { context.res = { status: 400, body: { sucesso: false, mensagem: erro } }; return; }

    // A saída e os avisos confirmados entram juntos (uma transação): não existe saída com aviso "perdido".
    const saidaId = await vpDb.inserirSaidaComAvisos(pool, {
      congregacaoId, fornecedorId, tipo, descricao: descricao.trim(), valor, campanhaId: campanhaId || null, documentoFiscalUrl: url,
      bemId: bemId || null, notaFiscalCnpj: notaFiscalCnpjIgrejaConfirmado ? 1 : (bemId ? 1 : null)
    }, avisos, usuario.membroId);

    for (const cot of cotacoesValidas) {
      const uploadCotacao = await validarEUpload(cot.documentoBase64, cot.mimeType, context);
      if (uploadCotacao.erro) continue; // não derruba a solicitação já criada por uma cotação com arquivo ruim
      await pool.request().input("saidaId", sql.Int, saidaId).input("fornecedorNome", sql.NVarChar(200), cot.fornecedorNome)
        .input("valor", sql.Decimal(10, 2), cot.valor).input("documentoUrl", sql.NVarChar(500), uploadCotacao.url)
        .query(`INSERT INTO SaidaCotacoes (SaidaId, FornecedorNome, Valor, DocumentoUrl) VALUES (@saidaId, @fornecedorNome, @valor, @documentoUrl)`);
    }

    await registrarAuditoria({
      tabela: "SaidasTesouraria", registroId: saidaId, acao: "Solicitou pagamento", usuarioId: usuario.membroId,
      dadosDepois: { congregacaoId, fornecedorId, tipo, descricao, valor, campanhaId: campanhaId || null, totalCotacoes: cotacoesValidas.length, avisosConfirmados: avisos.map((a) => a.codigo) }
    });
    const avisoVoluntario = avisos.length ? ` Os ${avisos.length} aviso(s) sobre esta pessoa ficaram registrados com a sua confirmação (aparecem a quem aprova e paga).` : "";
    context.res = { status: 201, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: `✅ Solicitação de pagamento registrada — aguardando aprovação.${avisoDuplicidade}${avisoVoluntario}`, saidaId } };
    return;
  }

  if (req.method === "PUT") {
    if (!id) {
      context.res = { status: 400, body: { sucesso: false, mensagem: "Informe o id na rota: /api/saidas/{id}" } };
      return;
    }
    const { acao, motivo, comprovanteBase64, mimeType } = req.body || {};
    if (!ACOES.includes(acao)) {
      context.res = { status: 400, body: { sucesso: false, mensagem: `Ação inválida. Use uma de: ${ACOES.join(", ")}.` } };
      return;
    }
    const atual = await pool.request().input("id", sql.Int, id).query(`
      SELECT s.*, c.Nome AS congregacaoNome, cs.CentroCusto AS centroCusto, cs.TipoFundo AS tipoFundo FROM SaidasTesouraria s
      JOIN Congregacoes c ON c.CongregacaoId = s.CongregacaoId
      JOIN CategoriasSaida cs ON cs.Codigo = s.Tipo
      WHERE s.SaidaId = @id
    `);
    if (atual.recordset.length === 0) {
      context.res = { status: 200, body: { sucesso: false, mensagem: "Saída não encontrada." } };
      return;
    }
    const registro = atual.recordset[0];
    if (!auth.estaNoEscopo(usuario, registro.congregacaoNome) || !tesouraria.podeOperarCentroCusto(usuario, registro.centroCusto, siglaDepartamentoUsuario)) {
      context.res = { status: 403, body: { sucesso: false, mensagem: "Fora do seu escopo de atuação." } };
      return;
    }

    if (acao === "APROVAR") {
      if (registro.Status !== "PENDENTE") {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Esta solicitação não está mais pendente de aprovação." } };
        return;
      }
      // #317: a tela nova já recebe isto (shared/finAntigo.js); a do pagamento e a da remessa são conferidas em shared/conferenciaPagamento.js
      const recusa = antigo.recusaDaSaidaPendente({ tipo: registro.Tipo, centroCusto: registro.centroCusto, tipoFundo: registro.tipoFundo });
      if (recusa) {
        context.res = { status: 200, body: { sucesso: false, mensagem: recusa } };
        return;
      }
      if (registro.SolicitadoPor === usuario.membroId) {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Quem solicitou o pagamento não pode aprovar a própria solicitação — segregação de funções." } };
        return;
      }
      const jaAprovou = await pool.request().input("saidaId", sql.Int, id).input("membroId", sql.Int, usuario.membroId)
        .query(`SELECT 1 FROM SaidaAprovacoes WHERE SaidaId = @saidaId AND AprovadoPor = @membroId`);
      if (jaAprovou.recordset.length > 0) {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Você já registrou sua aprovação para esta solicitação." } };
        return;
      }
      const alcada = await pool.request().input("valor", sql.Decimal(10, 2), registro.Valor)
        .query(`SELECT TOP 1 * FROM AlcadasAprovacao WHERE ValorMinimo <= @valor ORDER BY ValorMinimo DESC`);
      const tier = alcada.recordset[0];
      if (!tier) {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Nenhuma alçada de aprovação configurada para este valor — cadastre em Financeiro → Plano de Contas → Alçadas de Aprovação." } };
        return;
      }
      if (!auth.nivelAtingeMinimo(usuario.nivel, tier.NivelMinimoAprovador)) {
        context.res = { status: 200, body: { sucesso: false, mensagem: `Esta faixa de valor exige aprovador de nível ${tier.NivelMinimoAprovador} ou superior.` } };
        return;
      }
      // v4.12 — Princípio dos Quatro Olhos (dual control): acima do valor
      // crítico configurável, exige DUAS pessoas independentes aprovando
      // (não um substituindo o outro por hierarquia), mesmo que a alçada
      // por valor peça apenas 1.
      const criticoQuatroOlhos = await compliance.valorCriticoQuatroOlhos(pool, sql);
      const acimaCritico = Number(registro.Valor) >= criticoQuatroOlhos;
      const exigido = Math.max(Number(tier.QuantidadeAprovadores), acimaCritico ? 2 : 1);
      // vD.4 — acima do valor dos quatro olhos, aprovar exige confirmação recente de quem aprova (chave de acesso ou código)
      if (acimaCritico && !auth.exigirFatorRecente(req, context)) return;
      // O voto e a mudança de situação vão numa transação, com a linha da Saída travada (UPDLOCK, HOLDLOCK) — como o pagamento: duas aprovações simultâneas (duplo clique ou dois
      // aprovadores) entram uma de cada vez e a contagem é sempre a certa; um cancelamento/rejeição/pagamento simultâneo espera a vez e a aprovação enxerga o resultado dele. E o
      // estado esperado (PENDENTE) vai no WHERE do UPDATE, com as linhas afetadas conferidas: se, apesar da trava, a Saída já não estiver pendente, NADA é gravado (nem o voto) e
      // a resposta diz que a situação mudou. Antes o UPDATE não olhava o estado: uma aprovação que chegasse depois de um cancelamento ressuscitava a Saída cancelada como APROVADA.
      const transaction = new sql.Transaction(pool);
      const r = () => new sql.Request(transaction);
      const JA_APROVOU = { status: 200, body: { sucesso: false, mensagem: "Você já registrou sua aprovação para esta solicitação." } };
      const MUDOU = { status: 200, body: { sucesso: false, mensagem: "Esta solicitação mudou de situação (foi aprovada, rejeitada ou cancelada) enquanto você aprovava — atualize a lista. Sua aprovação NÃO foi registrada." } };
      let totalAprovacoes;
      await transaction.begin();
      try {
        const travada = await r().input("id", sql.Int, id).query(`SELECT Status FROM SaidasTesouraria WITH (UPDLOCK, HOLDLOCK) WHERE SaidaId = @id`);
        if (!travada.recordset[0] || travada.recordset[0].Status !== "PENDENTE") {
          await desfazerTransacao(transaction);
          context.res = MUDOU;
          return;
        }
        const votou = await r().input("saidaId", sql.Int, id).input("membroId", sql.Int, usuario.membroId)
          .query(`SELECT 1 FROM SaidaAprovacoes WHERE SaidaId = @saidaId AND AprovadoPor = @membroId`);
        if (votou.recordset.length > 0) {
          await desfazerTransacao(transaction);
          context.res = JA_APROVOU;
          return;
        }
        await r().input("saidaId", sql.Int, id).input("membroId", sql.Int, usuario.membroId)
          .query(`INSERT INTO SaidaAprovacoes (SaidaId, AprovadoPor) VALUES (@saidaId, @membroId)`);
        const contagem = await r().input("id", sql.Int, id).query(`SELECT COUNT(*) AS total FROM SaidaAprovacoes WHERE SaidaId = @id`);
        totalAprovacoes = contagem.recordset[0].total;
        if (totalAprovacoes >= exigido) {
          const aprovou = await r().input("id", sql.Int, id).query(`UPDATE SaidasTesouraria SET Status = 'APROVADA' WHERE SaidaId = @id AND Status = 'PENDENTE'`);
          if (afetadas(aprovou) === 0) {
            await desfazerTransacao(transaction);
            context.res = MUDOU;
            return;
          }
        }
        await transaction.commit();
      } catch (erroAprovacao) {
        await desfazerTransacao(transaction);
        // Rede do banco (UQ_SaidaAprovacao_Pessoa): o mesmo aprovador nunca vota duas vezes na mesma Saída, nem em duas requisições simultâneas.
        if (violouUnicidade(erroAprovacao)) { context.res = JA_APROVOU; return; }
        context.log.error("Falha ao registrar a aprovação da saída:", erroAprovacao.message);
        context.res = { status: 500, body: { sucesso: false, mensagem: "Não foi possível registrar a aprovação — nada foi gravado. Tente de novo ou avise a equipe técnica." } };
        return;
      }
      let mensagem = `✅ Aprovação registrada (${totalAprovacoes} de ${exigido} exigida(s)${acimaCritico ? " — quatro olhos" : ""}).`;
      if (totalAprovacoes >= exigido) mensagem = "✅ Última aprovação necessária registrada — solicitação APROVADA, pronta pra pagamento.";
      await registrarAuditoria({
        tabela: "SaidasTesouraria", registroId: Number(id), acao: "Aprovou solicitação de pagamento", usuarioId: usuario.membroId,
        dadosDepois: { totalAprovacoes, exigido, quatroOlhos: acimaCritico }
      });
      context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem } };
      return;
    }

    if (acao === "REJEITAR") {
      if (!motivo || !motivo.trim()) {
        context.res = { status: 400, body: { sucesso: false, mensagem: "Informe o motivo da rejeição." } };
        return;
      }
      if (registro.Status !== "PENDENTE") {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Esta solicitação não está mais pendente." } };
        return;
      }
      if (registro.SolicitadoPor === usuario.membroId) {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Quem solicitou o pagamento não pode rejeitar a própria solicitação — cancele em vez disso." } };
        return;
      }
      // O estado vai no WHERE: uma aprovação (ou cancelamento) que acabou de acontecer não é sobrescrita por esta rejeição.
      const rejeitou = await pool.request().input("id", sql.Int, id).input("motivo", sql.NVarChar(300), motivo.trim())
        .query(`UPDATE SaidasTesouraria SET Status = 'REJEITADA', MotivoRejeicao = @motivo WHERE SaidaId = @id AND Status = 'PENDENTE'`);
      if (afetadas(rejeitou) === 0) {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Esta solicitação mudou de situação (foi aprovada, rejeitada ou cancelada) enquanto você rejeitava — atualize a lista." } };
        return;
      }
      await registrarAuditoria({
        tabela: "SaidasTesouraria", registroId: Number(id), acao: "Rejeitou solicitação de pagamento", usuarioId: usuario.membroId,
        dadosAntes: registro, dadosDepois: { motivo }
      });
      context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "Solicitação rejeitada." } };
      return;
    }

    if (acao === "PAGAR") {
      if (registro.Status !== "APROVADA") {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Só é possível pagar uma solicitação já aprovada." } };
        return;
      }
      if (!comprovanteBase64 || !mimeType) {
        context.res = { status: 400, body: { sucesso: false, mensagem: "Anexe o comprovante de pagamento." } };
        return;
      }
      // O dinheiro só sai debaixo da trava "PagamentoSaida", numa transação: conferir o saldo e gravar o pagamento não podem ser separados por outro pagamento, por uma
      // geração de remessa ou pelo retorno do banco (cada um leria o mesmo saldo e gastaria duas vezes). As conferências (fornecedor confirmado, Fundo PDQ, tutela, saldo
      // do centro de custo, campanha) são as mesmas da remessa e do retorno: shared/conferenciaPagamento.js. Aqui o saldo já desconta o que está reservado em remessa.
      const transaction = new sql.Transaction(pool);
      const execucao = { request: () => new sql.Request(transaction) };
      await transaction.begin();
      try {
        if (!(await obterTrava(execucao.request, "PagamentoSaida"))) {
          await desfazerTransacao(transaction);
          context.res = { status: 409, body: { sucesso: false, mensagem: "Há outro pagamento ou uma remessa bancária em andamento — aguarde alguns segundos e tente de novo." } };
          return;
        }
        // A situação é lida DE NOVO, com a linha travada: duas pessoas pagando a mesma Saída ao mesmo tempo não pagam duas vezes.
        const travada = await conferencia.carregarSaida(execucao, sql, id, { travar: true });
        if (!travada || travada.status !== "APROVADA") {
          await desfazerTransacao(transaction);
          context.res = { status: 200, body: { sucesso: false, mensagem: "Só é possível pagar uma solicitação já aprovada." } };
          return;
        }
        const conferido = await conferencia.criarConferidor(execucao, sql, { reservas: "todas" }).conferir(travada, { dinheiroNovo: true, verificarRemessaPendente: true });
        if (!conferido.ok) {
          await desfazerTransacao(transaction);
          context.res = { status: 200, body: { sucesso: false, mensagem: conferido.motivos[0].mensagem, motivos: conferido.motivos } };
          return;
        }
        const { erro, url } = await validarEUpload(comprovanteBase64, mimeType, context);
        if (erro) {
          await desfazerTransacao(transaction);
          context.res = { status: 400, body: { sucesso: false, mensagem: erro } };
          return;
        }
        const pagou = await execucao.request().input("id", sql.Int, id).input("pagoPor", sql.Int, usuario.membroId).input("comprovanteUrl", sql.NVarChar(500), url)
          .query(`UPDATE SaidasTesouraria SET Status = 'PAGA', PagoPor = @pagoPor, PagoEm = SYSUTCDATETIME(), ComprovantePagamentoUrl = @comprovanteUrl WHERE SaidaId = @id AND Status = 'APROVADA'`);
        if (afetadas(pagou) === 0) {
          await desfazerTransacao(transaction);
          context.res = { status: 200, body: { sucesso: false, mensagem: "Só é possível pagar uma solicitação já aprovada." } };
          return;
        }
        await transaction.commit();
      } catch (erroPagamento) {
        await desfazerTransacao(transaction);
        context.log.error("Falha ao registrar o pagamento da saída:", erroPagamento.message);
        context.res = { status: 500, body: { sucesso: false, mensagem: "Não foi possível registrar o pagamento — nada foi gravado. Tente de novo ou avise a equipe técnica." } };
        return;
      }
      await registrarAuditoria({
        tabela: "SaidasTesouraria", registroId: Number(id), acao: "Efetuou pagamento", usuarioId: usuario.membroId,
        dadosAntes: registro, dadosDepois: { valor: registro.Valor }
      });
      context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "✅ Pagamento registrado." } };
      return;
    }

    if (acao === "CANCELAR") {
      if (!motivo || !motivo.trim()) {
        context.res = { status: 400, body: { sucesso: false, mensagem: "Informe o motivo do cancelamento." } };
        return;
      }
      if (registro.Status === "PAGA") {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Esta saída já foi paga — dinheiro já saiu, não pode ser cancelada (corrija com um lançamento de ajuste auditado)." } };
        return;
      }
      if (registro.Status === "CANCELADA") {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Esta saída já está cancelada." } };
        return;
      }
      // O estado vai no WHERE: um pagamento que acabou de ser feito (ou um cancelamento simultâneo) não é sobrescrito por este cancelamento.
      const cancelou = await pool.request().input("id", sql.Int, id).input("motivo", sql.NVarChar(300), motivo.trim()).input("canceladoPor", sql.Int, usuario.membroId)
        .query(`UPDATE SaidasTesouraria SET Status = 'CANCELADA', MotivoCancelamento = @motivo, CanceladoPor = @canceladoPor, CanceladoEm = SYSUTCDATETIME() WHERE SaidaId = @id AND Status IN ('PENDENTE', 'APROVADA')`);
      if (afetadas(cancelou) === 0) {
        context.res = { status: 200, body: { sucesso: false, mensagem: "Esta saída mudou de situação (foi paga ou cancelada) enquanto você cancelava — atualize a lista." } };
        return;
      }
      await registrarAuditoria({
        tabela: "SaidasTesouraria", registroId: Number(id), acao: "Cancelou solicitação de pagamento", usuarioId: usuario.membroId,
        dadosAntes: registro, dadosDepois: { motivo }
      });
      context.res = { status: 200, headers: { "Content-Type": "application/json" }, body: { sucesso: true, mensagem: "Saída cancelada." } };
      return;
    }
  }
};
