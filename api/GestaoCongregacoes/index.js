// GestaoCongregacoes
// Leitura resolvida do catálogo de congregações — usada por quem só precisa
// consultar (ex: dropdown do cadastro de pessoa). Exige a permissão
// "pessoas" (é dado de apoio ao cadastro de pessoas). Quem cria/edita/
// desativa/exclui congregação é api/GestaoCatalogos (catálogo "congregacoes"
// — é quem também cria o órgão JAI automático de toda congregação nova,
// ver ORGAOS_AUTOMATICOS_POR_CATALOGO lá); não duplicar essa escrita aqui.
// Desde a v075 (vC.2) devolve também endereço/bairro/cidade/estado/mapa —
// campos que não existem em nenhum outro lugar do sistema, trazidos da
// coleção "congregacoes" do Directus (site institucional) pra virar fonte
// única. Quem é o dirigente atual NÃO é uma coluna: é calculado na leitura,
// pela Estrutura e pelo cadastro antigo (shared/quemTemOCargo.js, a #238).
// Nunca gravar como coluna: já dessincroniza no primeiro dia em que alguém
// trocar de dirigente. Ler essa lista sem
// login (site institucional) é feito por api/CongregacoesPublico (só os
// campos públicos, sem exigir a permissão "pessoas" daqui).
// GET /api/congregacoes -> lista (inclusive as fechadas; a excluída, #333, não), com dirigenteAtual calculado
const auth = require("../shared/auth");
const { getPool } = require("../shared/db");
const { dirigentesDeHoje } = require("../shared/quemTemOCargo");
const { ordemPorNumero } = require("../shared/ordemCongregacoes");

module.exports = async function (context, req) {
  const usuario = auth.exigirPermissao(req, context, "pessoas");
  if (!usuario) return;

  if (req.method !== "GET") {
    context.res = { status: 405, body: { sucesso: false, mensagem: "Método não suportado. A congregação se cria, muda e fecha pelo módulo Estrutura." } };
    return;
  }

  const pool = await getPool();
  const result = await pool.request().query(
    `SELECT c.CongregacaoId AS congregacaoId, c.Nome AS nome, c.Ativa AS ativa, c.AreaId AS areaId,
            c.Slug AS slug, c.Endereco AS endereco, c.Bairro AS bairro, c.Cidade AS cidade, c.Estado AS estado,
            c.Cep AS cep, c.NotaEndereco AS notaEndereco, c.Horarios AS horarios, c.MapsUrl AS mapsUrl,
            c.Lat AS lat, c.Lng AS lng, c.GoogleMapsPlaceQuery AS googleMapsPlaceQuery, c.FundacaoAno AS fundacaoAno
     FROM Congregacoes c
     WHERE c.ExcluidaEm IS NULL
     ORDER BY ${ordemPorNumero("c")}`
  );
  const dirigentes = await dirigentesDeHoje(pool);
  context.res = { status: 200, headers: { "Content-Type": "application/json" },
    body: result.recordset.map((c) => ({ ...c, dirigenteAtual: dirigentes.get(Number(c.congregacaoId)) || null })) };
};
