// shared/cartaMudanca.js (FASE 10, Membros, missão B, fatia 1, 02/12/2026) — os textos da carta de mudança nova, tirados SÓ do conteúdo guardado na saída
// (SaidasDoRol.Conteudo, shared/saidaMembro.js::montarConteudoDaCarta): a carta sai sempre igual nos 30 dias, mesmo depois da vacância. Puro (sem banco): o
// PDF (shared/cartaMudancaPdf.js) desenha estes textos, e a tela "Minhas cartas" mostra os mesmos.
//
// O desenho aprovado é a r31 (a carta do Carlos e a do Lucas), com o ajuste dele à r31 (24/11): a carta impressa é CURTA — a última consagração e o último
// cargo, ou os do maior grau com mais de 2 ativos (D9) —, e o histórico inteiro fica na página do QR. O ajuste não tem tela redesenhada: os rótulos do
// quadro são os da r31, com a seleção curta ("para conferir"). Sem assinatura: os nomes impressos do pastor e da secretária, o QR e o código curto.
const { dataBr } = require("./saidaMembro");
const { FORMA_ADMISSAO } = require("./linhaDoTempo");
const { urlPublicaBase } = require("./certificados");

const ESTADO_CIVIL = { SOLTEIRO: "Solteiro(a)", CASADO: "Casado", VIUVO: "Viúvo(a)", DIVORCIADO: "Divorciado(a)", UNIAO_ESTAVEL: "União estável" };
const ESTADO_CIVIL_F = { SOLTEIRO: "Solteira", CASADO: "Casada", VIUVO: "Viúva", DIVORCIADO: "Divorciada", UNIAO_ESTAVEL: "União estável" };
const ESTADO_CIVIL_M = { SOLTEIRO: "Solteiro", CASADO: "Casado", VIUVO: "Viúvo", DIVORCIADO: "Divorciado", UNIAO_ESTAVEL: "União estável" };
const TRACO = "—";

/** 2317 → "2.317" (a matrícula como a carta aprovada mostra) */
const matriculaPorExtenso = (n) => String(n == null ? "" : n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const mesAno = (iso) => (iso ? `${iso.slice(5, 7)}/${iso.slice(0, 4)}` : null);
const porSexo = (sexo, m, f, nenhum) => (sexo === "M" ? m : sexo === "F" ? f : nenhum);
const juntarComE = (lista) => (lista.length <= 1 ? lista.join("") : `${lista.slice(0, -1).join(", ")} e ${lista[lista.length - 1]}`);
const oPaiOuAMae = (sexo) => porSexo(sexo, "o pai", "a mãe", "o responsável");
const doPaiOuDaMae = (sexo) => porSexo(sexo, "do pai", "da mãe", "do responsável");

/** o endereço da página do QR (app/carta.html, servida em /carta pelo app/staticwebapp.config.json): a URL que o QR leva (com o selo longo) e o endereço curto do rodapé */
function enderecoPadrao() {
  const base = urlPublicaBase();
  return { url: (protocolo, selo) => `${base}/carta?p=${encodeURIComponent(protocolo)}&s=${encodeURIComponent(selo)}`,
    curto: `${base.replace(/^https?:\/\//, "")}/carta` };
}

function linhaDoCargo(c) {
  if (c.inicio && c.fim) return `${c.nome}, de ${mesAno(c.inicio)} a ${dataBr(c.fim)}`;
  if (c.inicio) return `${c.nome}, desde ${mesAno(c.inicio)}`;
  if (c.fim) return `${c.nome}, até ${dataBr(c.fim)}`;
  return c.nome;
}

/**
 * Os textos da carta. `conteudo`: o JSON guardado; `selo`: o começo da impressão digital (saidaMembro.seloDoQr); `endereco`: { url(protocolo, selo), curto }.
 * A apresentação vem em pedaços (texto, ou { forte } para o que sai em negrito).
 */
function textosDaCarta(conteudo, { selo, endereco = enderecoPadrao() }) {
  const c = conteudo, p = c.pessoa, h = c.historico || {};
  const portador = porSexo(p.sexo, "o portador", "a portadora", "o(a) portador(a)");
  const daCongregacao = c.congregacao ? `, da Congregação ${c.congregacao}${c.area ? `, ${c.area}` : ""}` : "";
  const situacao = c.situacao || {};
  const arrolamento = situacao.codigo === "ARROLAMENTO";
  const com = c.junto && c.junto.com, filhos = (c.junto && c.junto.filhos) || [];

  // a chegada do congregado é a apresentação (decisão de 02/12; r31-carta: "14/05/2018, apresentado na Congregação Vila Nova")
  const chegada = !h.chegada ? TRACO : h.chegada.forma === "APRESENTACAO"
    ? `${dataBr(h.chegada.data)}, ${porSexo(p.sexo, "apresentado", "apresentada", "apresentado(a)")}${h.chegada.congregacao ? ` na Congregação ${h.chegada.congregacao}` : ""}`
    : [dataBr(h.chegada.data), FORMA_ADMISSAO[h.chegada.forma], h.chegada.congregacao ? `na Congregação ${h.chegada.congregacao}` : null].filter(Boolean).join(", ");
  const aguas = h.batismoAguas ? [dataBr(h.batismoAguas.data), h.batismoAguas.local].filter(Boolean).join(", ") : TRACO;
  const espirito = h.batismoEspirito ? `${h.batismoEspirito.aproximada ? "por volta de " : ""}${dataBr(h.batismoEspirito.data)}` : TRACO;
  const funcao = c.curto && c.curto.funcao ? (c.curto.funcao.data ? `${c.curto.funcao.nome}, em ${dataBr(c.curto.funcao.data)}` : c.curto.funcao.nome) : TRACO;
  const cargos = c.curto && c.curto.cargos && c.curto.cargos.length ? c.curto.cargos.map(linhaDoCargo).join("\n") : TRACO;
  const civil = h.estadoCivil ? (porSexo(p.sexo, ESTADO_CIVIL_M, ESTADO_CIVIL_F, ESTADO_CIVIL)[h.estadoCivil] || TRACO) : TRACO;
  const dia = (h.saida && h.saida.dia) || c.emitidaEm;

  let acompanham = null;
  if (filhos.length === 1) {
    const f = filhos[0];
    acompanham = `Acompanha ${portador} ${porSexo(f.sexo, "o filho menor", "a filha menor", "o(a) filho(a) menor")} ${f.nome} (nº ${matriculaPorExtenso(f.matricula)}), com a sua carta.`;
  } else if (filhos.length > 1) {
    const todasFilhas = filhos.every((f) => f.sexo === "F");
    acompanham = `Acompanham ${portador} ${todasFilhas ? "as filhas menores" : "os filhos menores"} ${juntarComE(filhos.map((f) => `${f.nome} (nº ${matriculaPorExtenso(f.matricula)})`))}, `
      + `${todasFilhas ? "cada uma" : "cada um"} com a sua carta.`;
  } else if (com) {
    acompanham = `Acompanha ${oPaiOuAMae(com.sexo)}, ${com.nome} (nº ${matriculaPorExtenso(com.matricula)}), que pediu esta carta.`;
  }
  const pedidoPor = c.pedido && c.pedido.como === "SECRETARIA" ? `a pedido ${porSexo(p.sexo, "dele", "dela", "da própria pessoa")}, pela ${c.pedido.onde}${c.pedido.por ? ` (${c.pedido.por})` : ""}`
    : c.pedido && c.pedido.como === "RESPONSAVEL" && com ? `a pedido ${doPaiOuDaMae(com.sexo)}, ${com.nome}, ${c.pedido.onde ? `pela ${c.pedido.onde}` : "pelo aplicativo"}` : "a pedido do próprio membro, pelo aplicativo";

  return {
    cabecalho: { igreja: "IEADESPA · Secretaria", congregacao: c.congregacao ? `Congregação ${c.congregacao}${c.area ? ` · ${c.area}` : ""}` : "", protocolo: c.protocolo },
    titulo: "CARTA DE MUDANÇA",
    local: `Parauapebas, PA, ${dataBr(c.emitidaEm)}.`,
    saudacao: "Saudações no SENHOR JESUS.",
    apresentacao: [`Apresentamos ${portador} desta carta, ${c.tratamento} `, { forte: p.nome },
      ` (Cartão de Membro nº ${matriculaPorExtenso(p.matricula)})${daCongregacao}, que se muda para a cidade de `, { forte: c.destino }, "."],
    situacao: { membro: situacao.membro === true, congregado: situacao.membro === false, texto: arrolamento ? null : situacao.texto || null,
      frase: arrolamento ? situacao.frase || null : null },
    recomendacao: porSexo(p.sexo, "Nós o recomendamos que o recebais no Senhor, como usam os Santos.", "Nós a recomendamos que a recebais no Senhor, como usam os Santos.",
      "Nós o(a) recomendamos que o(a) recebais no Senhor, como usam os Santos."),
    historico: [
      ["Chegada", chegada], ["Batismo nas águas", aguas], ["Batismo no Espírito Santo", espirito], ["Consagrações", funcao], ["Cargos e funções", cargos],
      ["Estado civil", civil], ["Saída", `${dataBr(dia)}, com esta carta${com ? `, junto com ${oPaiOuAMae(com.sexo)}` : ""}`]
    ],
    acompanham,
    emitida: `Emitida pelo sistema da IEADESPA em ${dataBr(c.emitidaEm)}, ${pedidoPor}.`,
    valeSemAssinatura: "Vale sem assinatura: confira pelo QR.",
    assinaturas: [c.assinaturas.pastor, c.assinaturas.secretaria].map((a) => ({ nome: (a && a.nome) || null, rotulo: (a && a.rotulo) || "" })),
    qr: { url: endereco.url(c.protocolo, selo),
      texto: `Confira se esta carta é verdadeira: aponte a câmera do celular para o código. Ou abra ${endereco.curto} e digite ${c.codigo}.`,
      pedacos: ["Confira se esta carta é verdadeira: aponte a câmera do celular para o código. Ou abra ", { forte: endereco.curto }, " e digite ",
        { forte: c.codigo }, "."] },
    codigo: c.codigo
  };
}

/** "carta-carlos-moreira.pdf" (o nome sem acento, como no desenho aprovado) */
function nomeDoArquivo(conteudo) {
  const base = String((conteudo && conteudo.pessoa && conteudo.pessoa.nome) || "carta").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `carta-${base || "pessoa"}.pdf`;
}

module.exports = { textosDaCarta, nomeDoArquivo, matriculaPorExtenso, enderecoPadrao };
