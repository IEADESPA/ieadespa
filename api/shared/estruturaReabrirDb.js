// shared/estruturaReabrirDb.js — REABRIR uma congregação fechada (#277, decisões dele de 30/12/2026). Só a Geral (a rota passa por exigirGeral), com a senha.
// Congregação não se exclui: a fechada guarda o nome e o número, e volta com os dois, em outra área e outro endereço se for o caso. Ela volta SEM NINGUÉM de
// antes: os membros que saíram ficam onde estão, e os cargos começam vagos. O ponto de culto de onde ela vem faz o mesmo que na congregação nova
// (estruturaIgrejasDb.pontoVirou). O passado fica como estava: a área e o número de cada época (VinculoCongregacaoArea, EstruturaNumeroPeriodos) ganham uma
// linha nova, e o que o fechamento guardou (EstruturaMudancas, EstruturaMembrosJuntados e a trilha) continua.
// A congregação que não está fechada e a que não existe recebem a MESMA resposta (404).
const auth = require("./auth");
const { sql } = require("./db");
const R = require("./estruturaIgrejas");
const igrejas = require("./estruturaIgrejasDb");
const { naTransacao, recusa, NAO_ACHOU } = require("./estruturaMapaDb");
const { moverDeArea } = require("./estruturaAreasDb");
const { criarDaCongregacao } = require("./finCentrosDb");
const { confirmarCredencial, respostaDaRecusa } = require("./credencialPessoa");
const { registrarAuditoriaNaTransacao } = require("./auditoria");
const { TERRITORIO_PARADO, congregacaoPresa } = require("./distritoIntervencao");

const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ? String(v).slice(0, 10) : null);
const violouUnicidade = (e) => !!e && (e.number === 2601 || e.number === 2627);
// ainda não há tela que troque o número de uma congregação: a saída de hoje é a congregação nova
const NUMERO_EM_USO = (n) => `O número ${n} já é de outra congregação, e por isso esta não pode voltar com ele. Para abrir hoje, use “Congregação nova”, com outro nome: ela recebe o próximo número.`;

async function fechada(rq, id, { travar = false } = {}) {
  return (await rq().input("id", sql.Int, id).query(`
    SELECT CongregacaoId, Nome, Numero, AreaId, FechadaEm, JuntadaAId, Slug, Endereco, BairroId, Bairro, Cep, Telefone, Horarios, MapsUrl, Lat, Lng,
      (SELECT MAX(v.DataFim) FROM VinculoCongregacaoArea v WHERE v.CongregacaoId = @id) AS AreaAte
    FROM Congregacoes ${travar ? "WITH (UPDLOCK, ROWLOCK)" : ""} WHERE CongregacaoId = @id AND Ativa = 0 AND ExcluidaEm IS NULL`)).recordset[0] || null;
}
const numeroDela = (c) => R.numeroDaCongregacao({ numero: c.Numero, nome: c.Nome });

// o formulário: o lugar de antes vem preenchido (a área, só se continua aberta), e a Geral muda o que for preciso
async function formReabrir(pool, idRota, hoje) {
  const id = auth.idDeRota(idRota);
  if (!id) return NAO_ACHOU;
  const [c, lugares] = await Promise.all([fechada(() => pool.request(), id), igrejas.areasEPontos(pool)]);
  if (!c) return NAO_ACHOU;
  return {
    hoje,
    congregacao: { id: c.CongregacaoId, nome: c.Nome, numero: numeroDela(c), fechadaEm: iso(c.FechadaEm) },
    antes: { areaId: lugares.areas.some((a) => a.id === c.AreaId) ? c.AreaId : null, endereco: c.Endereco || "", bairroId: c.BairroId || null },
    ...lugares
  };
}

async function reabrir(pool, visao, idRota, corpo, hoje) {
  const id = auth.idDeRota(idRota);
  if (!id) return NAO_ACHOU;
  const antes = await fechada(() => pool.request(), id);
  if (!antes) return NAO_ACHOU;
  const v = R.validarReabrir(corpo, { hoje, fechadaEm: iso(antes.FechadaEm), areaAte: iso(antes.AreaAte) });
  if (!v.ok) return recusa(400, v.mensagem);
  const conferida = await confirmarCredencial(pool, visao.membroId, corpo.senha);
  if (!conferida.ok) return { erro: respostaDaRecusa(conferida.motivo) };
  const d = v.dados;
  const por = visao.membroId || null;
  try {
    return await naTransacao(pool, async (t) => {
      const rq = () => new sql.Request(t);
      // a fila da numeração vem antes de qualquer outra trava (igual na congregação nova): duas ao mesmo tempo esperam uma pela outra, sem trava cruzada
      const ocupados = await igrejas.numerosOcupados(rq, { travar: true, menos: id });
      const c = await fechada(rq, id, { travar: true });
      if (!c) return NAO_ACHOU;   // outra pessoa reabriu no caminho
      const area = (await rq().input("a", sql.Int, d.areaId).query(`SELECT AreaId, Nome FROM Areas WHERE AreaId = @a AND Ativa = 1`)).recordset[0];
      if (!area) return recusa(400, "Escolha uma área da lista.");
      if (await congregacaoPresa(rq, [id], area.AreaId)) return recusa(409, TERRITORIO_PARADO);   // #233
      const bairro = (await rq().input("b", sql.Int, d.bairroId)
        .query(`SELECT BairroId, Nome, Cidade, UF, Lat, Lng FROM Bairros WHERE BairroId = @b AND Ativo = 1`)).recordset[0];
      if (!bairro) return recusa(400, "Escolha o bairro da lista.");
      const ponto = d.pontoId ? await igrejas.pontoQueVira(rq, d.pontoId) : null;
      if (d.pontoId && !ponto) return recusa(409, igrejas.PONTO_SAIU);
      // o mesmo número, e ninguém pode estar com ele
      const numero = numeroDela(c);
      if (numero !== null && ocupados.includes(numero)) return recusa(409, NUMERO_EM_USO(numero));
      let slug = c.Slug;
      if (!slug) {
        const usados = (await rq().query(`SELECT Slug FROM Congregacoes WHERE Slug IS NOT NULL`)).recordset;
        slug = R.slugDe(R.nomeSemNumero(c.Nome), new Set(usados.map((x) => String(x.Slug).toLowerCase())));
      }

      // em outro endereço, o CEP, o telefone, o horário escrito e o lugar no mapa de antes não valem mais (o site os mostra): ela volta no meio do bairro, e a
      // Geral confere na ficha. A agenda que a Geral mandou continua valendo (congregacoesPublicas.js)
      const mesmoLugar = c.BairroId === bairro.BairroId && String(c.Endereco || "").trim() === d.endereco;
      await rq().input("id", sql.Int, id).input("num", sql.Int, numero).input("slug", sql.NVarChar(150), slug).input("end", sql.NVarChar(300), d.endereco)
        .input("bid", sql.Int, bairro.BairroId).input("bai", sql.NVarChar(150), bairro.Nome).input("cid", sql.NVarChar(150), bairro.Cidade)
        .input("uf", sql.NVarChar(2), bairro.UF).input("lat", sql.Decimal(9, 6), bairro.Lat).input("lng", sql.Decimal(9, 6), bairro.Lng)
        .query(`UPDATE Congregacoes SET Ativa = 1, FechadaEm = NULL, JuntadaAId = NULL, Numero = @num, Slug = @slug, DadosConferidosEm = NULL, DadosConferidosPor = NULL,
                  Endereco = @end, BairroId = @bid, Bairro = @bai, Cidade = @cid, Estado = @uf
                  ${mesmoLugar ? "" : ", Cep = NULL, Telefone = NULL, Horarios = NULL, NotaEndereco = NULL, MapsUrl = NULL, GoogleMapsPlaceQuery = NULL, Lat = @lat, Lng = @lng"}
                WHERE CongregacaoId = @id`);
      // a área de antes acaba na véspera (o fechamento a deixa até o próprio dia): nunca duas áreas no mesmo dia
      await rq().input("id", sql.Int, id).input("em", sql.Date, d.em).query(`
        DELETE FROM VinculoCongregacaoArea WHERE CongregacaoId = @id AND DataInicio >= @em;
        UPDATE VinculoCongregacaoArea SET DataFim = DATEADD(DAY, -1, @em) WHERE CongregacaoId = @id AND DataFim >= @em;`);
      await moverDeArea(rq, [id], area.AreaId, d.em);
      // o número de agora em diante; e nenhum cargo nem acesso de antes volta com ela (a inativa de antes da tela de fechar pode ter ficado com algum aberto)
      await rq().input("id", sql.Int, id).input("num", sql.Int, numero).input("em", sql.Date, d.em).input("hoje", sql.Date, hoje).input("por", sql.Int, por).query(`
        UPDATE EstruturaNumeroPeriodos SET Ate = CASE WHEN Desde > @em THEN Desde ELSE @em END WHERE CongregacaoId = @id AND Ate IS NULL;
        IF @num IS NOT NULL INSERT INTO EstruturaNumeroPeriodos (CongregacaoId, Numero, Desde) VALUES (@id, @num, @em);
        UPDATE EstruturaMandatos SET EncerradoEm = CASE WHEN Inicio > @hoje THEN Inicio ELSE @hoje END, Motivo = N'FECHAMENTO', EncerradoPor = @por
        WHERE EscopoTipo = N'CONGREGACAO' AND EscopoId = @id AND EncerradoEm IS NULL AND Fim >= @hoje;
        UPDATE Lideranca SET AtivoAte = DATEADD(DAY, -1, @hoje) WHERE EscopoTipo = 'CONGREGACAO' AND EscopoId = @id AND (AtivoAte IS NULL OR AtivoAte >= @hoje);`);
      await criarDaCongregacao(rq, id);
      await igrejas.garantirJai(rq, id, c.Nome);
      const membrosDoPonto = ponto ? await igrejas.pontoVirou(rq, ponto, id, { hoje, por }) : 0;
      await registrarAuditoriaNaTransacao(t, { tabela: "Congregacoes", registroId: id, acao: "CONGREGACAO_REABERTA", usuarioId: por,
        dadosAntes: { fechadaEm: iso(c.FechadaEm), juntadaAId: c.JuntadaAId || null, areaId: c.AreaId || null, endereco: c.Endereco || null, bairro: c.Bairro || null,
          cep: c.Cep || null, telefone: c.Telefone || null, horarios: c.Horarios || null, mapsUrl: c.MapsUrl || null },
        dadosDepois: { nome: c.Nome, numero, areaId: area.AreaId, em: d.em, endereco: d.endereco, bairroId: bairro.BairroId, motivo: d.motivo, via: conferida.via,
          ...(ponto ? { pontoId: ponto.ExtensaoId, mae: ponto.CongregacaoMaeId, membrosDoPonto } : {}) } });
      // o bilhete de cada sessão guarda os nomes das congregações do escopo: todas caem, menos a de quem reabriu (o pastor da área tem de ver a que voltou)
      await auth.revogarTodasAsSessoes({ request: rq }, sql, { exceto: visao.sid });
      return { status: 200, body: { sucesso: true, congregacaoId: id, nome: c.Nome, numero, area: area.Nome, membrosDoPonto } };
    });
  } catch (e) {
    if (violouUnicidade(e)) return recusa(409, "Outra congregação foi cadastrada ou reaberta agora mesmo com esse número. Abra o formulário de novo.");
    throw e;
  }
}

module.exports = { formReabrir, reabrir };
