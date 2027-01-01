// shared/cartaConferencia.js (FASE 10, Membros, missão B, fatia 2, #78) — o que a página pública do QR da carta de mudança mostra (r31-qr).
//
// Dois caminhos: o QR leva o protocolo e o selo longo (128 bits da impressão digital); sem a câmera, o código curto do rodapé. Regras:
//  - até o 30º dia, os dados da carta, tirados SÓ do conteúdo guardado, para comparar com o papel. O QR mostra o histórico inteiro (o ajuste dele à r31: "a carta
//    impressa curta, o histórico inteiro na página do QR"); o código curto, que é mais fraco, só a seleção que está no papel;
//  - vencida, apagada ou de quem voltou: só que a carta é verdadeira (o protocolo, o dia e a congregação que emitiu), sem nada da pessoa. `apagados` diz se os dados já
//    saíram do sistema (shared/apagamentoSaida.js) ou se só não aparecem mais aqui;
//  - o selo que não é o da carta, ou o conteúdo que não bate com a impressão: não confere, e não se diz mais nada;
//  - o que não existe e o lixo: null, sem diferença entre um e outro.
const saida = require("./saidaMembro");
const { FORMA_ADMISSAO } = require("./linhaDoTempo");
const { matriculaPorExtenso } = require("./cartaMudanca");

const PROTOCOLO = /^CARTA-\d{4}-\d{4,8}$/;
const SELO = /^[0-9a-f]{32}$/i;
const TRACO = "—";
const DOCUMENTO = "Carta de mudança";
const ano = (iso) => iso.slice(0, 4);
// "Diácono" → "diácono", mas a sigla fica ("EBD")
const minuscula = (t) => (/^\p{Lu}\p{Ll}/u.test(t || "") ? t.charAt(0).toLowerCase() + t.slice(1) : t || "");
const fato = (rotulo, valor, celular = valor) => ({ rotulo, valor, celular });
const lugar = (congregacao, area) => [congregacao, area].filter(Boolean).join(" · ");

/** o pedido da página: { protocolo, selo } (o QR) ou { codigo } (à mão); null para qualquer outra coisa */
function lerPedido(query) {
  const { p, s, c } = query || {};
  if (typeof c === "string") return c.length <= 20 && saida.codigoCurtoValido(c) ? { codigo: saida.normalizarCodigoCurto(c) } : null;
  return typeof p === "string" && typeof s === "string" && PROTOCOLO.test(p) && SELO.test(s) ? { protocolo: p, selo: s } : null;
}

// quem pediu, sem o nome de quem trabalha na secretaria
function quemPediu({ como, onde } = {}, sexo) {
  if (como === "SECRETARIA") return `${sexo === "M" ? "dele" : sexo === "F" ? "dela" : "da própria pessoa"}, pela ${onde}`;
  return como === "RESPONSAVEL" ? "do responsável" : "do próprio membro";
}

function dadosDaCarta(c) {
  const dia = saida.dataBr(c.emitidaEm);
  const s = c.situacao || {};
  return [fato("Documento", DOCUMENTO), fato("Protocolo", c.protocolo), fato("Emitida em", `${dia}, a pedido ${quemPediu(c.pedido || undefined, c.pessoa.sexo)}`, dia), fato("Nome", c.pessoa.nome),
    fato("Matrícula", matriculaPorExtenso(c.pessoa.matricula), null), fato("Saiu de", c.congregacao ? `Congregação ${lugar(c.congregacao, c.area)}` : TRACO),
    fato("Vai para", c.destino), fato("Situação", s.texto ? s.texto.replace(/^em /, "") : s.frase || TRACO)];
}

function periodo(c, de) {
  if (c.inicio && c.fim) return `, ${de}${ano(c.inicio)} a ${ano(c.fim)}`;
  if (c.inicio) return `, desde ${ano(c.inicio)}`;
  return c.fim ? `, até ${ano(c.fim)}` : "";
}

function historicoDaCarta(c, inteiro) {
  const h = c.historico || {}, curto = c.curto || {};
  const consagracoes = (inteiro ? h.consagracoes : curto.funcao ? [curto.funcao] : []) || [];
  const cargos = (inteiro ? h.cargos : curto.cargos) || [];
  const linha = (rotulo, linhas, celular) => ({ rotulo, linhas: linhas.length ? linhas : [TRACO], celular: celular.length ? celular : [TRACO] });
  const juntas = (lista) => (lista.length ? [lista.join(" · ")] : []);

  const forma = h.chegada && (h.chegada.forma === "APRESENTACAO" ? "por apresentação" : FORMA_ADMISSAO[h.chegada.forma]);
  const chegada = h.chegada ? saida.dataBr(h.chegada.data) : null;
  const espirito = h.batismoEspirito, porVolta = espirito && espirito.aproximada ? "por volta de " : "";
  const batismos = [], batismosCel = [];
  if (h.batismoAguas) { batismos.push(`nas águas em ${saida.dataBr(h.batismoAguas.data)}`); batismosCel.push(`águas em ${ano(h.batismoAguas.data)}`); }
  if (espirito) {
    batismos.push(`no Espírito Santo ${porVolta || "em "}${saida.dataBr(espirito.data)}`);
    batismosCel.push(`Espírito Santo ${porVolta || "em "}${ano(espirito.data)}`);
  }
  return [
    linha("Chegada", chegada ? [[chegada, forma].filter(Boolean).join(", ")] : [], chegada ? [chegada] : []),
    linha("Batismos", batismos, juntas(batismosCel)),
    linha("Consagrações", consagracoes.map((x) => minuscula(x.nome) + (x.data ? ` em ${saida.dataBr(x.data)}` : "")),
      juntas(consagracoes.map((x) => minuscula(x.nome) + (x.data ? ` em ${ano(x.data)}` : "")))),
    linha("Cargos", cargos.map((x) => minuscula(x.nome) + periodo(x, "de ")), cargos.map((x) => minuscula(x.nome) + periodo(x, "")))
  ];
}

function lerConteudo(texto) { try { return JSON.parse(texto); } catch (_) { return null; } }

/** a resposta da página para a linha achada (dbo.SaidasDoRol) */
function montarResposta(l, pedido, hoje) {
  const naoConfere = { situacao: "NAO_CONFERE", protocolo: l.Protocolo };
  if (pedido.selo && !saida.conferirSelo(l.ImpressaoDigital, pedido.selo)) return naoConfere;
  const conteudo = l.Conteudo ? lerConteudo(l.Conteudo) : null;
  if (l.Conteudo && (!conteudo || saida.impressaoDigital(conteudo, l.Sal) !== l.ImpressaoDigital)) return naoConfere;
  if (!conteudo || l.VoltouEm || saida.cartaVencida(l.DiaSaida, hoje)) {
    const onde = lugar(l.Congregacao, l.Area);
    return { situacao: "APAGADA", apagados: !conteudo, dados: [fato("Documento", DOCUMENTO), fato("Protocolo", l.Protocolo), fato("Emitida em", saida.dataBr(l.DiaSaida)),
      fato("Por", onde ? `secretaria de ${onde}` : "Secretaria Geral")] };
  }
  return { situacao: "VERDADEIRA", protocolo: l.Protocolo, emitidaEm: saida.dataBr(l.DiaSaida), ate: saida.dataBr(saida.ultimoDiaDaCarta(l.DiaSaida)),
    dados: dadosDaCarta(conteudo), historico: historicoDaCarta(conteudo, !!pedido.selo) };
}

/** a conferência: a resposta da página, ou null quando a carta não existe */
async function conferirCarta(executor, sql, pedido, hoje) {
  const req = executor.request();
  if (pedido.codigo) req.input("codigo", sql.Char(6), pedido.codigo); else req.input("protocolo", sql.NVarChar(30), pedido.protocolo);
  const r = await req.query(`SELECT s.Protocolo, s.Sal, s.ImpressaoDigital, s.Conteudo, CONVERT(char(10), s.DiaSaida, 23) AS DiaSaida, s.VoltouEm,
             c.Nome AS Congregacao, a.Nome AS Area
        FROM SaidasDoRol s
        LEFT JOIN Congregacoes c ON c.CongregacaoId = s.CongregacaoId
        LEFT JOIN Areas a ON a.AreaId = c.AreaId
       WHERE ${pedido.codigo ? "s.CodigoCurto = @codigo" : "s.Protocolo = @protocolo"}`);
  return r.recordset[0] ? montarResposta(r.recordset[0], pedido, hoje) : null;
}

module.exports = { lerPedido, conferirCarta };
