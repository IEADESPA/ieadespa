// shared/estruturaMapaDb.js — as consultas do mapa da Estrutura (FASE 10, módulo 3, F9; desenho aprovado: r32-mapa e r33-mapa). As regras puras em
// shared/estruturaMapa.js; a rota em api/EstruturaMapa. Reusa o Território da v9.5 (shared/territorioDb.js: a tabela Bairros, a fila dos bairros escritos,
// a cobertura) sem duplicar.
//
// QUEM VÊ O QUÊ (a regra dele, 24/11): a congregação vê o ponto de cada membro dela; a área e a Geral veem só a CONTAGEM por bairro (nunca a pessoa). A
// lista dos bairros, os pedidos de bairro novo e os escritos à mão: só a Geral. O membro de fora do alcance e o que não existe: a MESMA resposta.
// Nada de consulta dentro de laço (api/CLAUDE.md, regra 1). Toda gravação numa transação curta, com a trilha. O lugar da casa NÃO vai para a trilha (é dado
// pessoal de localização: a LGPD apaga da ficha e não pode sobrar na auditoria).
const auth = require("./auth");
const { relogioBrasiliaSql } = require("./dataBrasilia");
const { sql } = require("./db");
const { desfazerTransacao } = require("./transacao");
const M = require("./estruturaMapa");
const tdb = require("./territorioDb");
const regras = require("./estrutura");
const tr = require("./territorio");
const { RAIO_PADRAO_KM } = tr;
const { registrarAuditoriaNaTransacao } = require("./auditoria");

// Só há congregações em Parauapebas (r33): a lista dos bairros é a dela
const CIDADE = "Parauapebas", UF = "PA";
const daCidade = (a = "") => `${a}Cidade = N'${CIDADE}' AND ${a}UF = N'${UF}'`;
const ESCRITO_DA_CIDADE = `m.EnderecoBairroTexto IS NOT NULL AND ISNULL(m.EnderecoCidade, N'${CIDADE}') COLLATE Latin1_General_CI_AI = N'${CIDADE}'`;
const num = (v) => (v === null || v === undefined ? null : Number(v));
const quando = (v) => (v instanceof Date ? v.toISOString() : v ? String(v) : null);
const recusa = (status, mensagem, extra = {}) => ({ erro: { status, body: { sucesso: false, mensagem, ...extra } } });
const NAO_ACHOU = recusa(404, "Não encontrado.");
const SO_DA_CONGREGACAO = "O mapa com cada membro é só da congregação. A área e a Geral veem a contagem por bairro.";
// O ponto, o nome e a casa de cada membro: só para quem VÊ o cadastro (Membros: "pessoas" ou "pessoas_ver") daquela congregação (o portão da Estrutura, I-4,
// decisão dele de 15/12/2026; LGPD: o dado pessoal só para o papel que precisa dele). Só a Estrutura: o mapa sem os membros (a contagem fica). Soltar o
// alfinete muda a ficha: "pessoas" de verdade (num POST o "pessoas_ver" não vale: auth.visaoDaPermissao só o conta na leitura).
const SO_QUEM_VE_O_CADASTRO = recusa(403, "O ponto de cada membro, só quem vê o cadastro (Membros) da congregação.");
const cadastro = (visao) => auth.visaoDaPermissao(visao, "pessoas");
const veOCadastro = (visao, congregacao) => { const v = cadastro(visao); return !!v && auth.estaNoEscopo(v, congregacao); };
const violouUnicidade = (e) => !!e && (e.number === 2601 || e.number === 2627);

async function naTransacao(pool, fn) {
  const t = new sql.Transaction(pool);
  await t.begin();
  try {
    const r = await fn(t);
    if (r && r.erro) { await desfazerTransacao(t); return r; }
    await t.commit();
    return r;
  } catch (e) {
    await desfazerTransacao(t);
    throw e;
  }
}

// ---------- o mapa da congregação (r33MapaLocal): cada membro com o ponto, os pontos de culto e o resumo ----------
async function mapaDaCongregacao(pool, visao, congregacaoId) {
  if (regras.nivelDaVisao(visao) !== "local") return recusa(403, SO_DA_CONGREGACAO);
  const id = auth.idDeRota(congregacaoId);
  if (!id) return NAO_ACHOU;
  const c = (await pool.request().input("id", sql.Int, id).query(`SELECT CongregacaoId, Nome, Ativa, Lat, Lng FROM Congregacoes WHERE CongregacaoId = @id`)).recordset[0];
  if (!c || !c.Ativa || !auth.estaNoEscopo(visao, c.Nome)) return NAO_ACHOU;
  const comMembros = veOCadastro(visao, c.Nome);
  const [membros, pontos, igrejas, raio, bairros] = await Promise.all([
    pool.request().input("id", sql.Int, id).query(`
      SELECT m.MembroId, m.Nome, m.Endereco, m.EnderecoLogradouro, m.EnderecoNumero, m.EnderecoBairroId, b.Nome AS BairroNome, b.Lat AS BairroLat, b.Lng AS BairroLng,
             m.PontoLat, m.PontoLng, m.PontoEndereco
      FROM MembroReferencia m LEFT JOIN Bairros b ON b.BairroId = m.EnderecoBairroId
      WHERE m.CongregacaoId = @id AND ${tdb.SO_MEMBROS}`),
    pool.request().input("id", sql.Int, id).query(`SELECT ExtensaoId, Nome, Bairro, Lat, Lng FROM ExtensoesTenda WHERE CongregacaoMaeId = @id AND Ativa = 1 AND EmancipadaEm IS NULL`),
    // as outras igrejas com o ponto (públicas: o site mostra), para o desenho mostrar as vizinhas em cinza
    pool.request().input("id", sql.Int, id).query(`SELECT CongregacaoId, Nome, Lat, Lng FROM Congregacoes WHERE Ativa = 1 AND CongregacaoId <> @id AND Lat IS NOT NULL AND Lng IS NOT NULL`),
    pool.request().query(`SELECT RaioCoberturaKm FROM TerritorioParametros WHERE Id = 1`),
    // os nomes dos bairros no lugar deles (o desenho do r33: só o nome e o meio, que são da cidade, sem ninguém)
    pool.request().query(`SELECT Nome, Lat, Lng FROM Bairros WHERE Ativo = 1 AND ${daCidade()} AND Lat IS NOT NULL AND Lng IS NOT NULL`)
  ]);
  const lista = membros.recordset.map((l) => {
    const p = M.pontoDoMembro({ endereco: l.Endereco, logradouro: l.EnderecoLogradouro, numero: l.EnderecoNumero, bairroId: l.EnderecoBairroId,
      bairroLat: l.BairroLat, bairroLng: l.BairroLng, pontoLat: l.PontoLat, pontoLng: l.PontoLng, pontoEndereco: l.PontoEndereco });
    const rua = l.EnderecoLogradouro ? [l.EnderecoLogradouro, l.EnderecoNumero].filter(Boolean).join(", ") : null;
    const casa = rua ? [rua, l.BairroNome].filter(Boolean).join(" · ") : l.Endereco || null;
    return { membroId: l.MembroId, nome: l.Nome, casa, bairro: l.BairroNome || null, lat: p.lat, lng: p.lng, origem: p.origem };
  }).sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));
  return {
    congregacao: { id, nome: c.Nome, lat: num(c.Lat), lng: num(c.Lng) },
    membros: comMembros ? lista : [],
    membrosOcultos: !comMembros,
    resumo: M.resumoDosPontos(lista),
    pontos: pontos.recordset.map((e) => ({ id: e.ExtensaoId, nome: e.Nome, bairro: e.Bairro || null, lat: num(e.Lat), lng: num(e.Lng) })),
    igrejas: igrejas.recordset.map((g) => ({ id: g.CongregacaoId, nome: g.Nome, lat: num(g.Lat), lng: num(g.Lng) })),
    raioKm: raio.recordset[0] ? Number(raio.recordset[0].RaioCoberturaKm) : RAIO_PADRAO_KM,
    bairros: bairros.recordset.map((b) => ({ nome: b.Nome, lat: num(b.Lat), lng: num(b.Lng) }))
  };
}

// ---------- a secretaria arrasta o alfinete até a casa (r33: "Salvar o lugar") ----------
async function porPonto(pool, visao, membroId, corpo) {
  if (regras.nivelDaVisao(visao) !== "local") return recusa(403, SO_DA_CONGREGACAO);
  if (!cadastro(visao)) return SO_QUEM_VE_O_CADASTRO;
  const id = auth.idDeRota(membroId);
  if (!id) return NAO_ACHOU;
  const lugar = M.validarLugar(corpo);
  if (lugar.erro) return recusa(400, lugar.erro);
  return naTransacao(pool, async (t) => {
    const m = (await new sql.Request(t).input("id", sql.Int, id).query(`
      SELECT m.MembroId, m.Endereco, m.EnderecoLogradouro, m.EnderecoNumero, m.Status, c.Nome AS CongNome
      FROM MembroReferencia m WITH (UPDLOCK, ROWLOCK) LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId WHERE m.MembroId = @id`)).recordset[0];
    if (!m || m.Status !== "ATIVO" || !m.CongNome || !auth.estaNoEscopo(visao, m.CongNome) || !veOCadastro(visao, m.CongNome)) return NAO_ACHOU;
    const casa = M.chaveDaCasa({ endereco: m.Endereco, logradouro: m.EnderecoLogradouro, numero: m.EnderecoNumero });
    if (!casa) return recusa(422, "Primeiro escreva o endereço na ficha da pessoa; depois o alfinete.");
    await new sql.Request(t).input("id", sql.Int, id).input("lat", sql.Decimal(9, 6), lugar.lat).input("lng", sql.Decimal(9, 6), lugar.lng)
      .input("casa", sql.NVarChar(300), casa.slice(0, 300)).input("por", sql.Int, visao.membroId || null)
      .query(`UPDATE MembroReferencia SET PontoLat = @lat, PontoLng = @lng, PontoEndereco = @casa, PontoEm = SYSUTCDATETIME(), PontoPor = @por WHERE MembroId = @id`);
    await registrarAuditoriaNaTransacao(t, { tabela: "MembroReferencia", registroId: id, acao: "UPDATE", usuarioId: visao.membroId || null,
      dadosDepois: { ato: "PONTO_DA_CASA" } });
    return { status: 200, body: { sucesso: true } };
  });
}

// ---------- a área e a Geral (r33MapaConta): a contagem pelo bairro da ficha, sem pessoa; onde falta igreja ----------
async function contagem(pool, visao) {
  const nivel = regras.nivelDaVisao(visao);
  const geral = nivel === "geral";
  const nossa = (nome) => geral || auth.estaNoEscopo(visao, nome);
  const [m, cidades, pontosDeCulto] = await Promise.all([
    tdb.mapa(pool, { alcance: { geral, cobreMae: (nome) => auth.estaNoEscopo(visao, nome) } }),
    // o desenho é de Parauapebas (a cidade da lista dos bairros): a igreja de outra cidade fica fora do desenho e conta no "das N congregações"
    pool.request().query(`SELECT CongregacaoId, Cidade FROM Congregacoes WHERE Ativa = 1`),
    pool.request().query(`SELECT Bairro FROM ExtensoesTenda WHERE Ativa = 1 AND EmancipadaEm IS NULL AND Bairro IS NOT NULL`)
  ]);
  const cidadeDe = new Map(cidades.recordset.map((c) => [c.CongregacaoId, c.Cidade]));
  const naCidade = (u) => { const cid = cidadeDe.get(u.chave.startsWith("C") ? u.id : null); return u.chave.startsWith("E") || !cid || M.normalizarNome(cid) === M.normalizarNome(CIDADE); };
  const congregacoes = m.unidades.filter((u) => u.tipo === "CONGREGACAO" && nossa(u.maeNome));
  // onde falta IGREJA (r32/r33: "a igreja mais perto a 3,4 km"; o bairro com ponto de culto e sem congregação perto entra, com o aviso): a distância é até a
  // congregação mais perto (as de todas as áreas: a igreja é a mesma para quem mora ali), não até o ponto de culto
  const igrejas = m.unidades.filter((u) => u.tipo === "CONGREGACAO");
  const comPonto = new Set(pontosDeCulto.recordset.map((e) => M.normalizarNome(e.Bairro)));
  const dentro = tr.cobertura(m.bairros.filter((b) => b.membros > 0).map((b) => ({ bairroId: b.bairroId, nome: b.nome, lat: b.lat, lng: b.lng, membros: b.membros })), igrejas, m.raioKm)
    .sort((a, b) => b.membros - a.membros || a.nome.localeCompare(b.nome, "pt-BR"));
  return {
    nivel,
    raioKm: m.raioKm,
    bairros: dentro.map((b) => ({ bairroId: b.bairroId, nome: b.nome, lat: b.lat, lng: b.lng, membros: b.membros, distanciaKm: b.distanciaKm,
      igrejaMaisPerto: b.maisPerto ? b.maisPerto.nome || null : null, longe: !!b.descoberto, temPonto: comPonto.has(M.normalizarNome(b.nome)) })),
    // as unidades são públicas (o site mostra): as congregações e os pontos de culto com o ponto, na cidade; "nossa" = da área (a Geral: todas)
    unidades: m.unidades.filter((u) => u.lat !== null && u.lng !== null && naCidade(u))
      .map((u) => ({ chave: u.chave, tipo: u.tipo, nome: u.nome, lat: u.lat, lng: u.lng, nossa: nossa(u.maeNome) })),
    congregacoes: { total: congregacoes.length, naCidade: congregacoes.filter(naCidade).length },
    semBairro: m.totais.semLocalizacao,
    escritos: m.totais.bairroEscritoNaFila,
    membros: m.totais.membros,
    ondeFalta: dentro.filter((b) => b.descoberto).map((b) => ({ nome: b.nome, membros: b.membros, distanciaKm: b.distanciaKm, temPonto: comPonto.has(M.normalizarNome(b.nome)) }))
  };
}

// ---------- a Geral cuida da lista (r33Lista): os bairros, os pedidos de bairro novo e os escritos à mão ----------
async function bairrosDaGeral(pool) {
  const [lista, pedidos, fila] = await Promise.all([
    pool.request().query(`
      SELECT b.BairroId, b.Nome, b.Lat, b.Lng, b.Versao, b.Rural, COUNT(m.MembroId) AS Membros
      FROM Bairros b LEFT JOIN MembroReferencia m ON m.EnderecoBairroId = b.BairroId AND ${tdb.SO_MEMBROS}
      WHERE b.Ativo = 1 AND ${daCidade("b.")}
      GROUP BY b.BairroId, b.Nome, b.Lat, b.Lng, b.Versao, b.Rural`),
    pool.request().query(`
      SELECT p.PedidoId, p.Nome, CONVERT(date, ${relogioBrasiliaSql("p.PedidoEm")}) AS PedidoDia, c.CongregacaoId, c.Nome AS CongNome
      FROM EstruturaBairroPedidos p JOIN Congregacoes c ON c.CongregacaoId = p.CongregacaoId WHERE p.Estado = N'PENDENTE' ORDER BY p.PedidoEm`),
    pool.request().query(`
      SELECT MIN(LTRIM(RTRIM(m.EnderecoBairroTexto))) AS Texto, COUNT(*) AS N FROM MembroReferencia m
      WHERE ${tdb.SO_MEMBROS} AND ${ESCRITO_DA_CIDADE}
      GROUP BY LTRIM(RTRIM(m.EnderecoBairroTexto)) COLLATE Latin1_General_CI_AI`)
  ]);
  const bairros = lista.recordset.map((l) => ({ bairroId: l.BairroId, nome: l.Nome, lat: num(l.Lat), lng: num(l.Lng), versao: l.Versao, rural: !!l.Rural, membros: Number(l.Membros) || 0,
    posto: l.Lat !== null && l.Lat !== undefined })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const abertos = pedidos.recordset.map((p) => ({ id: p.PedidoId, nome: p.Nome, congregacao: { id: p.CongregacaoId, nome: p.CongNome }, pedidoEm: (quando(p.PedidoDia) || "").slice(0, 10) || null,
    parece: M.sugerirBairro(p.Nome, bairros) }));
  // o escrito que é o nome de um pedido aberto fica no pedido (não aparece duas vezes)
  const pedidosNorm = new Set(abertos.map((p) => M.normalizarNome(p.nome)));
  const escritos = M.agruparEscritos(fila.recordset.filter((f) => !pedidosNorm.has(M.normalizarNome(f.Texto))).map((f) => ({ texto: f.Texto, fichas: Number(f.N) || 0 })), bairros);
  return {
    bairros, pedidos: abertos, escritos,
    totais: { naLista: bairros.length, pedidos: abertos.length, aMao: escritos.reduce((s, g) => s + g.fichas, 0), semPonto: bairros.filter((b) => !b.posto).length }
  };
}

// ---------- a congregação pede o bairro que não está na lista (r33: "O bairro não está na lista: pedir à Geral") ----------
async function pedirBairro(pool, visao, congregacaoId, corpo) {
  const id = auth.idDeRota(congregacaoId);
  if (!id) return NAO_ACHOU;
  const v = M.validarPedidoBairro(corpo);
  if (v.erro) return recusa(400, v.erro);
  const c = (await pool.request().input("id", sql.Int, id).query(`SELECT CongregacaoId, Nome, Ativa FROM Congregacoes WHERE CongregacaoId = @id`)).recordset[0];
  if (!c || !c.Ativa || !auth.estaNoEscopo(visao, c.Nome)) return NAO_ACHOU;
  try {
    return await naTransacao(pool, async (t) => {
      const existe = (await new sql.Request(t).input("nome", sql.NVarChar(150), v.nome)
        .query(`SELECT TOP 1 BairroId, Nome FROM Bairros WHERE Ativo = 1 AND ${daCidade()} AND Nome = @nome`)).recordset[0];
      if (existe) return recusa(409, `“${existe.Nome}” já está na lista: escolha na lista.`, { bairroId: existe.BairroId });
      // sem trava de intervalo aqui: duas leituras HOLDLOCK do mesmo nome que ainda não existe se travam uma à outra no INSERT (deadlock, visto no e2e-411);
      // o índice único UX_EstruturaBairroPedidos_Aberto decide quem fica, e o outro cai no "já pedido" abaixo
      const aberto = (await new sql.Request(t).input("nome", sql.NVarChar(150), v.nome)
        .query(`SELECT PedidoId FROM EstruturaBairroPedidos WHERE Estado = N'PENDENTE' AND Nome = @nome`)).recordset[0];
      if (aberto) return { status: 200, body: { sucesso: true, pedidoId: aberto.PedidoId, jaPedido: true } };
      const novo = (await new sql.Request(t).input("nome", sql.NVarChar(150), v.nome).input("c", sql.Int, id).input("por", sql.Int, visao.membroId || null)
        .query(`INSERT INTO EstruturaBairroPedidos (Nome, CongregacaoId, PedidoPor) OUTPUT INSERTED.PedidoId VALUES (@nome, @c, @por)`)).recordset[0];
      await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaBairroPedidos", registroId: novo.PedidoId, acao: "INSERT", usuarioId: visao.membroId || null,
        dadosDepois: { nome: v.nome, congregacaoId: id } });
      return { status: 201, body: { sucesso: true, pedidoId: novo.PedidoId, jaPedido: false } };
    });
  } catch (e) {
    // dois pedidos do mesmo nome ao mesmo tempo: o índice único deixa um; o outro é o mesmo pedido
    if (violouUnicidade(e)) return { status: 200, body: { sucesso: true, jaPedido: true } };
    throw e;
  }
}

// liga ao bairro os escritos à mão (os textos dados, da cidade) e refaz a linha única deles; dentro da transação
async function ligarEscritos(t, textos, bairro) {
  const r = await new sql.Request(t).input("textos", sql.NVarChar(sql.MAX), JSON.stringify(textos)).input("b", sql.Int, bairro.bairroId).query(`
    UPDATE m SET EnderecoBairroId = @b, EnderecoBairroTexto = NULL OUTPUT inserted.MembroId
    FROM MembroReferencia m
    WHERE ${ESCRITO_DA_CIDADE}
      AND LTRIM(RTRIM(m.EnderecoBairroTexto)) COLLATE Latin1_General_CI_AI IN (SELECT LTRIM(RTRIM(value)) COLLATE Latin1_General_CI_AI FROM OPENJSON(@textos))`);
  const n = r.recordset.length;
  if (n) await tdb.recomporMembrosDoBairro(() => new sql.Request(t), bairro);
  return n;
}

async function lerBairroAtivo(t, bairroId) {
  const b = (await new sql.Request(t).input("id", sql.Int, bairroId)
    .query(`SELECT BairroId, Nome, Cidade, UF, Lat, Lng FROM Bairros WITH (UPDLOCK, ROWLOCK) WHERE BairroId = @id AND Ativo = 1 AND ${daCidade()}`)).recordset[0];
  return b ? { bairroId: b.BairroId, nome: b.Nome, cidade: b.Cidade, uf: String(b.UF).trim(), lat: num(b.Lat), lng: num(b.Lng) } : null;
}

// ---------- a Geral responde o pedido: "Pôr na lista", "É o mesmo que…" ou recusa ----------
async function responderPedido(pool, visao, pedidoId, corpo) {
  const id = auth.idDeRota(pedidoId);
  if (!id) return NAO_ACHOU;
  const acao = corpo && corpo.acao;
  if (!["POR", "MESMO", "RECUSAR"].includes(acao)) return recusa(400, "Pedido inválido.");
  const destino = acao === "MESMO" ? auth.idDeRota(corpo.bairroId) : null;
  if (acao === "MESMO" && !destino) return recusa(400, "Escolha o bairro da lista que é o mesmo.");
  try {
    return await naTransacao(pool, async (t) => {
      const p = (await new sql.Request(t).input("id", sql.Int, id).query(`SELECT PedidoId, Nome, Estado FROM EstruturaBairroPedidos WITH (UPDLOCK, ROWLOCK) WHERE PedidoId = @id`)).recordset[0];
      if (!p) return NAO_ACHOU;
      if (p.Estado !== "PENDENTE") return recusa(409, "Este pedido já foi respondido. Atualize a tela.");
      const por = visao.membroId || null;
      let bairro = null, estado = "RECUSADO";
      if (acao === "POR") {
        const novo = (await new sql.Request(t).input("nome", sql.NVarChar(150), p.Nome).input("cid", sql.NVarChar(150), CIDADE).input("uf", sql.NChar(2), UF).input("por", sql.Int, por)
          .query(`INSERT INTO Bairros (Nome, Cidade, UF, CriadoPor) OUTPUT INSERTED.BairroId VALUES (@nome, @cid, @uf, @por)`)).recordset[0];
        bairro = { bairroId: novo.BairroId, nome: p.Nome, cidade: CIDADE, uf: UF };
        estado = "POSTO";
      } else if (acao === "MESMO") {
        bairro = await lerBairroAtivo(t, destino);
        if (!bairro) return recusa(404, "O bairro escolhido não está na lista.");
        estado = "MESMO";
      }
      const ligados = bairro ? await ligarEscritos(t, [p.Nome], bairro) : 0;
      await new sql.Request(t).input("id", sql.Int, id).input("e", sql.NVarChar(10), estado).input("b", sql.Int, bairro ? bairro.bairroId : null).input("por", sql.Int, por)
        .query(`UPDATE EstruturaBairroPedidos SET Estado = @e, BairroId = @b, RespondidoPor = @por, RespondidoEm = SYSUTCDATETIME() WHERE PedidoId = @id`);
      await registrarAuditoriaNaTransacao(t, { tabela: "EstruturaBairroPedidos", registroId: id, acao: "UPDATE", usuarioId: por,
        dadosAntes: { estado: "PENDENTE" }, dadosDepois: { estado, bairroId: bairro ? bairro.bairroId : null, fichasLigadas: ligados } });
      return { status: 200, body: { sucesso: true, estado, bairroId: bairro ? bairro.bairroId : null, fichasLigadas: ligados } };
    });
  } catch (e) {
    if (violouUnicidade(e)) return recusa(409, "Já existe um bairro com este nome na lista: use “É o mesmo que…”.");
    throw e;
  }
}

// ---------- a Geral passa os escritos à mão para um bairro da lista (r33: "Passar ›", "Juntar ao Jardim Ipê") ----------
async function passarEscritos(pool, visao, corpo) {
  const textos = corpo && Array.isArray(corpo.textos) ? corpo.textos : null;
  const destino = corpo ? auth.idDeRota(corpo.bairroId) : null;
  if (!textos || !textos.length || textos.length > 50 || !destino || textos.some((x) => typeof x !== "string" || !x.trim() || x.length > 150)) return recusa(400, "Pedido inválido.");
  return naTransacao(pool, async (t) => {
    const bairro = await lerBairroAtivo(t, destino);
    if (!bairro) return recusa(404, "O bairro escolhido não está na lista.");
    const ligados = await ligarEscritos(t, textos.map((x) => x.trim()), bairro);
    await registrarAuditoriaNaTransacao(t, { tabela: "Bairros", registroId: bairro.bairroId, acao: "UPDATE", usuarioId: visao.membroId || null,
      dadosDepois: { ato: "ESCRITOS_PASSADOS", textos, fichasLigadas: ligados } });
    return { status: 200, body: { sucesso: true, fichasLigadas: ligados } };
  });
}

// ---------- a Geral põe um bairro novo ou muda um (o nome e onde fica o meio): o Território da v9.5, na cidade da lista ----------
const respostaDoTerritorio = (r, ok = 200) => (r && r.sucesso
  ? { status: ok, body: r }
  : recusa(r && r.naoExiste ? 404 : r && r.proibido ? 403 : r && /mudou enquanto/.test(r.mensagem || "") ? 409 : r && /Já existe/.test(r.mensagem || "") ? 409 : 422, (r && r.mensagem) || "Não deu."));
// "vila da zona rural" (r33: "Vila Sansão · zona rural"): a marca do bairro, depois de o Território gravar o nome e o meio (a mesma pessoa, logo em seguida)
async function marcarRural(pool, visao, bairroId, rural, antes) {
  if (typeof rural !== "boolean" || rural === antes) return;
  await naTransacao(pool, async (t) => {
    await new sql.Request(t).input("id", sql.Int, bairroId).input("r", sql.Bit, rural).query(`UPDATE Bairros SET Rural = @r WHERE BairroId = @id`);
    await registrarAuditoriaNaTransacao(t, { tabela: "Bairros", registroId: bairroId, acao: "UPDATE", usuarioId: visao.membroId || null, dadosAntes: { rural: !!antes }, dadosDepois: { rural } });
  });
}
const temLugar = (c) => c.lat !== null && c.lat !== undefined;
async function bairroNovo(pool, visao, corpo) {
  if (corpo.rural !== undefined && typeof corpo.rural !== "boolean") return recusa(400, "Pedido inválido.");
  const lugar = temLugar(corpo) ? M.validarLugar({ lat: corpo.lat, lng: corpo.lng }) : { lat: null, lng: null };
  if (lugar.erro) return recusa(400, lugar.erro);
  const r = respostaDoTerritorio(await tdb.criarBairro(pool, { dados: { nome: corpo.nome, cidade: CIDADE, uf: UF, lat: lugar.lat, lng: lugar.lng }, por: visao.membroId || null, alcance: { geral: true } }), 201);
  if (!r.erro && corpo.rural === true) await marcarRural(pool, visao, r.body.bairroId, true, false);
  return r;
}
// muda o nome, o meio ou a marca; sem o lugar no pedido, o meio fica como está (o Território grava o que vier)
async function mudarBairro(pool, visao, corpo) {
  const bairroId = auth.idDeRota(corpo.bairroId);
  if (!bairroId || (corpo.rural !== undefined && typeof corpo.rural !== "boolean")) return recusa(400, "Pedido inválido.");
  const lugar = temLugar(corpo) ? M.validarLugar({ lat: corpo.lat, lng: corpo.lng }) : null;
  if (lugar && lugar.erro) return recusa(400, lugar.erro);
  const atual = (await pool.request().input("id", sql.Int, bairroId).query(`SELECT BairroId, Nome, Lat, Lng, Rural FROM Bairros WHERE BairroId = @id AND ${daCidade()}`)).recordset[0];
  if (!atual) return NAO_ACHOU;
  const nome = typeof corpo.nome === "string" ? corpo.nome : atual.Nome;
  const r = respostaDoTerritorio(await tdb.editarBairro(pool, { dados: { bairroId, versao: corpo.versao, nome, cidade: CIDADE, uf: UF,
    lat: lugar ? lugar.lat : num(atual.Lat), lng: lugar ? lugar.lng : num(atual.Lng) }, por: visao.membroId || null, alcance: { geral: true } }));
  if (!r.erro) await marcarRural(pool, visao, bairroId, corpo.rural, !!atual.Rural);
  return r;
}

// a lista para escolher na ficha do membro (r33: "Bairro · escolha na lista de Parauapebas"): os ativos da cidade, com a marca da zona rural; sem dado de ninguém
async function paraEscolher(pool) {
  const r = await pool.request().query(`SELECT BairroId, Nome, Rural FROM Bairros WHERE Ativo = 1 AND ${daCidade()}`);
  return { bairros: r.recordset.map((b) => ({ bairroId: b.BairroId, nome: b.Nome, rural: !!b.Rural })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), cidade: CIDADE };
}

// o alfinete de UM membro (r33Ficha, "O alfinete da casa": só a congregação vê): o ponto de agora, o meio do bairro e os bairros com o meio posto (o desenho)
async function pontoDoMembro(pool, visao, membroId) {
  if (regras.nivelDaVisao(visao) !== "local") return recusa(403, SO_DA_CONGREGACAO);
  if (!cadastro(visao)) return SO_QUEM_VE_O_CADASTRO;
  const id = auth.idDeRota(membroId);
  if (!id) return NAO_ACHOU;
  const [m, bairros] = await Promise.all([
    pool.request().input("id", sql.Int, id).query(`
      SELECT m.MembroId, m.Nome, m.Status, m.Endereco, m.EnderecoLogradouro, m.EnderecoNumero, m.EnderecoBairroId, b.Nome AS BairroNome, b.Lat AS BairroLat, b.Lng AS BairroLng,
             m.PontoLat, m.PontoLng, m.PontoEndereco, c.Nome AS CongNome
      FROM MembroReferencia m LEFT JOIN Bairros b ON b.BairroId = m.EnderecoBairroId LEFT JOIN Congregacoes c ON c.CongregacaoId = m.CongregacaoId WHERE m.MembroId = @id`),
    pool.request().query(`SELECT BairroId, Nome, Lat, Lng FROM Bairros WHERE Ativo = 1 AND Lat IS NOT NULL AND ${daCidade()}`)
  ]);
  const l = m.recordset[0];
  if (!l || l.Status !== "ATIVO" || !l.CongNome || !auth.estaNoEscopo(visao, l.CongNome) || !veOCadastro(visao, l.CongNome)) return NAO_ACHOU;
  const p = M.pontoDoMembro({ endereco: l.Endereco, logradouro: l.EnderecoLogradouro, numero: l.EnderecoNumero, bairroId: l.EnderecoBairroId,
    bairroLat: l.BairroLat, bairroLng: l.BairroLng, pontoLat: l.PontoLat, pontoLng: l.PontoLng, pontoEndereco: l.PontoEndereco });
  return {
    membro: { membroId: l.MembroId, nome: l.Nome, lat: p.lat, lng: p.lng, origem: p.origem },
    bairro: l.EnderecoBairroId ? { bairroId: l.EnderecoBairroId, nome: l.BairroNome, lat: num(l.BairroLat), lng: num(l.BairroLng) } : null,
    bairros: bairros.recordset.map((b) => ({ bairroId: b.BairroId, nome: b.Nome, lat: num(b.Lat), lng: num(b.Lng) }))
  };
}

module.exports = { mapaDaCongregacao, porPonto, contagem, bairrosDaGeral, pedirBairro, responderPedido, passarEscritos, bairroNovo, mudarBairro, paraEscolher, pontoDoMembro, CIDADE, UF,
  naTransacao, recusa, NAO_ACHOU };
