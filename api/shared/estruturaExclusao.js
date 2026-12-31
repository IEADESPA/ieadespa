// shared/estruturaExclusao.js — as regras de EXCLUIR A CONGREGAÇÃO desativada e vazia (issue #333, pedido do responsável de 30/12/2026).
//  - só a Geral, com a senha, e só a congregação VAZIA: sem pessoas, cargos ou acessos de hoje, ponto de culto, dinheiro, blocos de recibo com ela, pedidos
//    esperando resposta nem outros registros. Com alguma coisa, a tela diz o que há e aponta para "Fechar ou juntar";
//  - o que o próprio sistema cria para toda congregação (o órgão JAI, o centro de custo, a área e o número de cada época) NÃO é "ter alguma coisa": é
//    desligado na exclusão e religado na volta;
//  - a história já acabada (a transferência concluída, o cargo que venceu, o ponto que parou) também não segura a exclusão: continua no banco;
//  - nada se apaga: a excluída fica com Ativa = 0, ExcluidaEm e ExcluidaPor (migração 512), e a Geral pode trazê-la de volta;
//  - as outras DESCEM um número, na hora e sem buraco (resposta dele de 30/12/2026), também a FECHADA, que guarda o número dela ("Fechar ou juntar" não
//    faz ninguém descer: só a exclusão faz); a que volta entra no fim da lista, com o próximo número.
// O banco em shared/estruturaExclusaoDb.js; a rota em api/EstruturaIgrejas; a numeração em shared/estruturaIgrejas.js (renumeracao).
const { sql } = require("./db");
const { numeroDaCongregacao } = require("./estruturaIgrejas");

const qtd = (um, varios) => (n) => (n === 1 ? `1 ${um}` : `${n.toLocaleString("pt-BR")} ${varios}`);

// O que conta como "ter alguma coisa": cada fonte é [tabela, coluna da congregação, filtro]. `extras`: as contas que não são uma tabela com a congregação.
// Os parâmetros: @c (a congregação) e @hoje. A guarda (estruturaExclusao.test.js) exige que toda tabela ligada a uma congregação esteja aqui ou em NAO_CONTA.
const GRUPOS = [
  { chave: "pessoas", texto: qtd("pessoa no cadastro", "pessoas no cadastro"), fontes: [["MembroReferencia", "CongregacaoId"]] },
  { chave: "cargos", texto: qtd("cargo ou acesso", "cargos ou acessos"), fontes: [], extras: [
    "SELECT COUNT(*) FROM EstruturaMandatos WHERE EscopoTipo = N'CONGREGACAO' AND EscopoId = @c AND EncerradoEm IS NULL AND Fim >= @hoje",
    "SELECT COUNT(*) FROM Lideranca WHERE EscopoTipo = 'CONGREGACAO' AND EscopoId = @c AND (AtivoAte IS NULL OR AtivoAte >= @hoje)"] },
  { chave: "pontos", texto: qtd("ponto de culto", "pontos de culto"), fontes: [["ExtensoesTenda", "CongregacaoMaeId", "Ativa = 1 AND EmancipadaEm IS NULL"]] },
  { chave: "dinheiro", texto: () => "dinheiro lançado no Financeiro", fontes: [
    ["FinLancamentos", "CongregacaoId"], ["FinDespesas", "CongregacaoId"], ["FinRepasses", "CongregacaoId"], ["FinDizimosDigitais", "CongregacaoId"],
    ["FinRelatoriosMes", "CongregacaoId"], ["FinRateioRepasses", "CongregacaoId"], ["FinMesesRelatorios", "CongregacaoId"], ["FinMesesAcertos", "CongregacaoId"],
    ["Dizimistas", "CongregacaoId"], ["LancamentosTesouraria", "CongregacaoId"], ["FechamentosTesouraria", "CongregacaoId"],
    ["ConciliacoesTesouraria", "CongregacaoId"], ["SaidasTesouraria", "CongregacaoId"], ["ContasAReceber", "CongregacaoId"], ["FundosFixosCaixa", "CongregacaoId"],
    ["PrestacoesContas", "CongregacaoId"], ["RateioGeralItens", "CongregacaoId"], ["ReceitasAcessorias", "CongregacaoId"], ["Doacoes", "CongregacaoId"],
    ["CampanhaMetas", "CongregacaoId"], ["EnvioSustentoValores", "CongregacaoFonteId"], ["EbdLancamentosFinanceiros", "CongregacaoId"]], extras: [
    // o livro do centro de custo dela: qualquer movimento, menos o saldo de abertura já estornado (o par soma zero: não ficou nada)
    `SELECT COUNT(*) FROM FinCentrosCusto cc WHERE cc.CongregacaoId = @c AND (ISNULL((SELECT SUM(m.Valor) FROM FinMovimentosCentro m WHERE m.CentroCustoId = cc.CentroCustoId), 0) <> 0
       OR EXISTS (SELECT 1 FROM FinMovimentosCentro m WHERE m.CentroCustoId = cc.CentroCustoId AND m.Tipo NOT IN ('ABERTURA', 'ESTORNO')))`] },
  { chave: "blocos", texto: qtd("bloco de recibo entregue", "blocos de recibo entregues"), fontes: [["FinBlocos", "CongregacaoId", "Situacao = 'ENTREGUE'"]] },
  { chave: "pedidos", texto: qtd("pedido esperando resposta", "pedidos esperando resposta"), fontes: [
    ["TransferenciasCongregacao", "CongregacaoOrigemId", "Situacao = N'PENDENTE'"], ["TransferenciasCongregacao", "CongregacaoDestinoId", "Situacao = N'PENDENTE'"],
    ["PreCadastros", "CongregacaoId", "Situacao IN (N'PENDENTE', N'CORRECAO')"], ["CasosCadastroGeral", "CongregacaoQuePediuId", "Situacao = N'ABERTO'"],
    ["EstruturaAgendaPedidos", "CongregacaoId", "Estado = N'PENDENTE'"], ["EstruturaEnderecoPedidos", "CongregacaoId", "Estado = N'PENDENTE'"],
    ["EstruturaBairroPedidos", "CongregacaoId", "Estado = N'PENDENTE'"], ["PedidosExpansao", "CongregacaoMaeId", "Status IN (N'EM_PARECER', N'AGUARDANDO_CLI')"],
    ["FluxoInstancias", "CongregacaoId", "Status NOT IN ('CONCLUIDO', 'REJEITADO')"]] },
  { chave: "importacao", texto: qtd("pessoa na planilha que espera a importação", "pessoas na planilha que espera a importação"), fontes: [], extras: [   // sem chave declarada no banco
    `SELECT COUNT(*) FROM ImportacoesMembrosLinhas l JOIN ImportacoesMembros i ON i.ImportacaoId = l.ImportacaoId
     WHERE l.CongregacaoId = @c AND l.Estado = N'PENDENTE' AND i.Situacao IN (N'PREVIA', N'IMPORTANDO')`] },
  { chave: "marcada", texto: () => "uma mudança marcada (desmarque antes)", fontes: [
    ["EstruturaMudancas", "CongregacaoId", "AplicadaEm IS NULL"], ["EstruturaMudancas", "RecebeId", "AplicadaEm IS NULL"]] },
  { chave: "outros", texto: () => "outros registros (como patrimônio, escola bíblica, escalas ou eventos)", fontes: [
    ["ApresentacoesCrianca", "CongregacaoId"], ["AssistenciaSocialFamilias", "CongregacaoId"], ["BensPatrimoniais", "CongregacaoId"], ["CalendarioEventos", "CongregacaoId"],
    ["CalendarioPresencasDirigente", "CongregacaoId"], ["CamposMissionarios", "CongregacaoMantenedoraId"], ["CanaisOficiaisComunicacao", "CongregacaoId"],
    ["CasaPastoralOcupacoes", "CongregacaoId"], ["CessoesTemplo", "CongregacaoId"], ["CheckinInfantilRegistros", "CongregacaoId"], ["CongregacaoTransmissao", "CongregacaoId"],
    ["Congregacoes", "TutelaCongregacaoMaeId"], ["CuidadoItens", "CongregacaoId"], ["EbdFechamentosTrimestrais", "CongregacaoId"], ["EbdLicoes", "CongregacaoId"],
    ["EbdPlanosAula", "CongregacaoId"], ["EbdTurmas", "CongregacaoId"], ["EnviosMissionarios", "CongregacaoFonteId"], ["EscalasEquipes", "CongregacaoId"],
    ["EscalasRodizios", "CongregacaoId"], ["EscalasServicos", "CongregacaoId"], ["IncidentesProtecao", "CongregacaoId"], ["InventariosAnuais", "CongregacaoId"],
    ["ObrasTemplo", "CongregacaoId"], ["PedidosOracao", "CongregacaoId"], ["PscAvaliacoes", "CongregacaoId"], ["PscReclassificacoes", "CongregacaoId"],
    ["PscReclassificacoes", "CongregacaoMaeId"], ["RelatoriosDepartamentais", "CongregacaoId"], ["SegurancaEquipe", "CongregacaoId"], ["SegurancaPlanos", "CongregacaoId"],
    ["SegurancaSimulados", "CongregacaoId"], ["SegurancaVistorias", "CongregacaoId"], ["SetoresTecnicosIntervencoes", "CongregacaoId"], ["TurmasBatismo", "CongregacaoId"],
    ["VoluntariosHabilitacao", "CongregacaoId"]], extras: [
    "SELECT COUNT(*) FROM Sessoes s JOIN OrgaosLocais o ON o.OrgaoLocalId = s.OrgaoLocalId WHERE o.Nivel = 1 AND o.ReferenciaId = @c",
    "SELECT COUNT(*) FROM ProcessosDisciplinares p JOIN OrgaosLocais o ON o.OrgaoLocalId = p.OrgaoLocalId WHERE o.Nivel = 1 AND o.ReferenciaId = @c"] }
];

// O que aponta para a congregação e NÃO segura a exclusão, com o porquê
const NAO_CONTA = {
  "VinculoCongregacaoArea.CongregacaoId": "o sistema cria: a área de cada época (fecha na exclusão, reabre na volta)",
  "EstruturaNumeroPeriodos.CongregacaoId": "o sistema cria: o número de cada época (fecha na exclusão, reabre na volta)",
  "FinCentrosCusto.CongregacaoId": "o sistema cria: o centro de custo (desliga e religa); o dinheiro nele conta pelos movimentos",
  "EstruturaCultosAcrescentados.CongregacaoId": "a agenda dela: some junto e volta junto",
  "SaidasDoRol.CongregacaoId": "história: de onde a pessoa saiu do rol",
  "FinLivroBlocos.CongregacaoId": "história: o livro de entrega dos blocos; o que está com ela conta em FinBlocos",
  "ExtensoesTenda.CongregacaoEmancipadaId": "história: o ponto de culto de onde ela veio",
  "PedidosExpansao.CongregacaoCriadaId": "história: o pedido que a criou",
  "Congregacoes.JuntadaAId": "história: outra que fechou e se juntou a ela"
};

/** a conta de cada grupo -> o que a tela diz: [{ chave, texto }], só do que há */
function oQueTem(contas) {
  return GRUPOS.map((g) => ({ g, n: Number((contas || {})[g.chave]) || 0 })).filter((x) => x.n > 0).map(({ g, n }) => ({ chave: g.chave, texto: g.texto(n) }));
}

/** "12 pessoas no cadastro, dinheiro lançado no Financeiro e 3 blocos de recibo entregues" */
function frase(tem) {
  const t = tem.map((x) => x.texto);
  return t.length < 2 ? t.join("") : `${t.slice(0, -1).join(", ")} e ${t.at(-1)}`;
}

/** a Sede (a nº 1, ou a de endereço "sede" no site; a mesma regra da agenda) não se exclui */
const ehSede = (c) => numeroDaCongregacao(c) === 1 || String(c.slug || "").toLowerCase() === "sede";

/** dentro da transação de quem põe uma pessoa ou um cargo na congregação: ela foi excluída? A linha fica travada até o fim: a exclusão no mesmo instante
 *  espera e vê o que foi gravado (ou já valeu, e aqui se recusa) */
async function congregacaoExcluida(rq, congregacaoId) {
  const r = await rq().input("cgExc", sql.Int, congregacaoId).query("SELECT 1 AS excluida FROM Congregacoes WITH (HOLDLOCK, ROWLOCK) WHERE CongregacaoId = @cgExc AND ExcluidaEm IS NOT NULL");
  return !!((r && r.recordset) || [])[0] && r.recordset[0].excluida === 1;
}

module.exports = { GRUPOS, NAO_CONTA, oQueTem, frase, ehSede, congregacaoExcluida };
