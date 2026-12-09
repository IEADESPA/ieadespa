// shared/congregacoesPublicas.js — a lista de congregações que o site institucional mostra (vC.2; F2 da FASE 10, 04/12/2026).
// Uma fonte só para a rota pública (api/CongregacoesPublico) e para a versão da agenda pública (calendarioDb.pacotePublicoCompleto: quando o que o site
// mostra de uma congregação muda, o site reconstrói). Só dado público por natureza (endereço, bairro, cidade, mapa, horário, nome do dirigente); nunca
// dado pessoal do dirigente. Só congregação Ativa = 1.
// Os HORÁRIOS (F2): o texto que a tela dos cultos mostra em "No site", montado da agenda da Estrutura (shared/estruturaAgendaDb.agendaDasIgrejas: o
// padrão que a Geral mandou, as mudanças aceitas, os acrescentados, a ceia geral e os pontos de culto). A igreja sem agenda mandada valendo continua com
// o texto antigo dela (Congregacoes.Horarios); se a agenda não puder ser lida, o site também fica com o texto antigo, e o erro vai para o log.
const { sql } = require("./db");
const { hojeBrasilia } = require("./dataBrasilia");
const agendaDb = require("./estruturaAgendaDb");

// O catálogo interno numera pra ordenar a administração ("11 - Nova Jerusalém"); esse número não tem sentido para o visitante do site.
const removerPrefixoNumerico = (nome) => String(nome || "").replace(/^\d+\s*-\s*/, "");

const SELECT_PUBLICO = `
  SELECT c.CongregacaoId AS congregacaoId, c.Nome AS nome, c.Slug AS slug, c.Numero AS numero,
         c.Endereco AS endereco, c.Bairro AS bairro, c.Cidade AS cidade, c.Estado AS estado,
         c.Cep AS cep, c.NotaEndereco AS notaEndereco, c.Horarios AS horarios, c.MapsUrl AS mapsUrl,
         c.Lat AS lat, c.Lng AS lng, c.GoogleMapsPlaceQuery AS googleMapsPlaceQuery, c.FundacaoAno AS fundacaoAno,
         dirigente.Nome AS dirigenteAtual
  FROM Congregacoes c
  OUTER APPLY (
    SELECT TOP 1 m.Nome
    FROM Lideranca l
    JOIN Papeis p ON p.PapelId = l.PapelId AND p.Nome = 'Dirigente de Congregação'
    JOIN MembroReferencia m ON m.MembroId = l.MembroId
    WHERE l.EscopoTipo = 'CONGREGACAO' AND l.EscopoId = c.CongregacaoId
      AND (l.AtivoAte IS NULL OR l.AtivoAte >= CAST(SYSUTCDATETIME() AS DATE))
    ORDER BY l.LiderancaId DESC
  ) dirigente
  WHERE c.Ativa = 1
`;

// a Sede é a nº 1 (ou a de slug "sede"), a mesma regra da agenda (estruturaAgendaDb.ehSede)
const ehSede = (c) => Number(c.numero) === 1 || c.slug === "sede";

async function comHorarios(pool, linhas, hoje) {
  let agenda = new Map();
  if (linhas.length) {
    try {
      agenda = await agendaDb.agendaDasIgrejas(pool, linhas.map((c) => ({ id: c.congregacaoId, nome: c.nome, ehSede: ehSede(c) })), hoje);
    } catch (e) {
      console.error("[CongregacoesPublicas] a agenda não pôde ser lida; o site fica com o texto antigo:", e && e.message);
    }
  }
  return linhas.map(({ numero, ...c }) => {
    void numero;
    const daAgenda = agenda.get(Number(c.congregacaoId));
    return { ...c, nome: removerPrefixoNumerico(c.nome), horarios: (daAgenda && daAgenda.texto) || c.horarios || null };
  });
}

// Todas as ativas, pela ordem de cadastro (o Nome começa com o número como texto: "10 -" viria antes de "2 -").
async function listar(pool, { hoje = hojeBrasilia() } = {}) {
  const r = await pool.request().query(`${SELECT_PUBLICO} ORDER BY c.CongregacaoId`);
  return comHorarios(pool, r.recordset || [], hoje);
}

// Uma por slug; null quando não há (ou não está ativa).
async function porSlug(pool, slug, { hoje = hojeBrasilia() } = {}) {
  const r = await pool.request().input("slug", sql.NVarChar(150), slug).query(`${SELECT_PUBLICO} AND c.Slug = @slug`);
  const linhas = r.recordset || [];
  if (!linhas.length) return null;
  return (await comHorarios(pool, linhas.slice(0, 1), hoje))[0];
}

module.exports = { listar, porSlug, removerPrefixoNumerico };
