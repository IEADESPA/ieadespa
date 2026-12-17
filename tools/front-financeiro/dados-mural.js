// dados-mural.js — a API simulada da FOLHA DO MURAL (parte 10, issue #127; tela da rodada 26, "r26-folha-mural", opção 1; financeiro/mural) para o
// navegador.js (prova-mural.js) e as fotos do construído. Tudo de mentira, as folhas do desenho aprovado: Vila Nova em novembro (70.063 a 70.164, 3
// folhas: a 70.063 e a 70.064 vieram marcadas de outubro, a 70.065 somou em outubro, a 70.161 e a 70.162 são de dezembro), Vila Nova em dezembro
// (70.161 a 70.224, 2 folhas) e Boa Esperança (Área 2, 69.913 a 69.924, 1 folha). O mural sai da REGRA DE VERDADE (api/shared/finMural.js, com o QR
// de verdade de certificadoQr.js); o formato da resposta é o da rota FinMural. Só GET; a tesouraria no escopo e o Conselho Fiscal (os outros: 403).
// opcoes.muralMes: "dez" (Vila Nova em dezembro); opcoes.muralVazio: nenhum mês fechado; opcoes.muralFalha: a falha do servidor; opcoes.muralProvisorio:
// o fechamento provisório (as despesas ainda fora do sistema); opcoes.muralRefeito: o mês refeito na reabertura (a #159, com a marca);
// opcoes.ataque: um nome com HTML (a tela escapa).
"use strict";
const path = require("path");
const API = path.join(__dirname, "..", "..", "api", "shared");
const regra = require(path.join(API, "finMural.js"));
const { gerarMatriz, caminhoDoQr } = require(path.join(API, "certificadoQr.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const c = (reais) => Math.round(reais * 100);
const RAIZ = "/api/financeiro/mural";
const BASE_URL = "https://app.ieadespa.org.br";
const ENDERECO = "app.ieadespa.org.br/conferir-financeiro.html";
const NEGADO = { status: 403, corpo: { sucesso: false, mensagem: "Você não tem permissão para isso. Fale com quem administra as Permissões." } };
const NAO_EXISTE = { status: 404, corpo: { sucesso: false, mensagem: "Congregação não encontrada." } };

// os nomes do desenho (R18_NOMES, de mentira) e as folhas como o desenho as monta (r20MNomes, r20MBloco, r23Seq)
const NOMES = ["Ana Beatriz Moreira", "Carlos Eduardo Souza", "Débora Cristina Alves", "Elias Ferreira Lima", "Fernanda Rocha", "Gabriel Nunes", "Helena Prado", "Isaque Martins",
  "Joana Pereira", "José Carvalho", "Lúcia Fernandes", "Marcos Antônio Reis", "Maria Oliveira", "Natália Gomes", "Otávio Pinheiro", "Paula Regina Dias", "Rafael Lima", "Sara Monteiro",
  "Tiago Moura", "Vera Lúcia Batista", "Wesley Ramos", "Adriana Costa", "Benedito Araújo", "Cláudia Mendes", "Daniel Teixeira", "Eliane Barbosa", "Francisco Rezende", "Graça Vieira",
  "Hugo Cardoso", "Ivone Rocha", "Jair Nascimento", "Kátia Freitas", "Leonardo Pires", "Marta Sales", "Neide Cunha", "Orlando Matos", "Priscila Duarte", "Raimundo Brito",
  "Silvia Lopes", "Valdir Campos", "Zélia Moraes", "Abner Silva", "Bruna Farias", "Cícero Gomes", "Dalva Ribeiro", "Edson Mota", "Flávia Antunes", "Geraldo Sena", "Hilda Paiva",
  "Ícaro Dantas", "Joel Barreto", "Laura Teles"];
const nomes = (n, ini, sn) => Array.from({ length: n }, (_, i) => { const j = ini + i; return i === sn ? "OFERTA" : j === 23 ? "cancelada" : j === 61 ? "arrancada" : NOMES[(j * 7) % NOMES.length]; });
const bloco = (b, de, n, ini, sn = -1) => nomes(n, ini, sn).map((nome, i) => ({ bloco: b, folha: de + i, nome, marca: "" }));
const trocar = (base, trocas) => { for (const [i, nome, marca] of trocas) base[i] = { ...base[i], nome: nome || "", marca: marca || "" }; return base; };
// a linha do desenho → a linha da planilha (finLancamentos.montarPlanilha), como a rota lê
function daPlanilha(l) {
  const base = { folha: l.folha, bloco: l.bloco };
  if (l.marca === "ant") return { ...base, situacao: "anterior" };
  if (l.marca === "pos") return { ...base, situacao: "posterior", referente: "MES_POSTERIOR" };
  if (l.nome === "cancelada" || l.nome === "arrancada") return { ...base, situacao: "excecao", destino: l.nome.toUpperCase() };
  if (l.nome === "OFERTA") return { ...base, situacao: "lancada", tipo: "OFERTA_CULTO", membro: null, nome: null };
  return { ...base, situacao: "lancada", tipo: "DIZIMO", membro: l.nome, nome: null, veioDoMesAnterior: l.marca === "veio" };
}

// na ordem do servidor (finLancamentosDb.congregacoesDoEscopo: a área, depois o nome); sem escolher, vem a 1ª (a Geral: a Sede, que não tem mês fechado)
const CONGREGACOES = [
  { id: 1, nome: "Congregação Sede", area: "Área 1" },
  { id: 11, nome: "Boa Esperança", area: "Área 2" }, { id: 10, nome: "Monte Sião", area: "Área 2" }, { id: 2, nome: "Vila Nova", area: "Área 2" }
];
const DO_ESCOPO = { geral: CONGREGACOES, conselho: CONGREGACOES, area: CONGREGACOES.filter((x) => x.area === "Área 2"), local: CONGREGACOES.filter((x) => x.id === 2) };
const MURAIS = {
  nov: () => ({ mes: "2026-11-01", codigo: "V3NB-H2NV", congregacao: "Vila Nova",
    linhas: trocar(bloco(1401, 70063, 38, 12, 5).concat(bloco(1402, 70101, 50, 50), bloco(1403, 70151, 14, 100)),
      [[0, "Samuel Teixeira", "veio"], [1, "Rebeca Lima", "veio"], [2, "", "ant"], [98, "", "pos"], [99, "", "pos"], [100, "Isaque Martins"], [101, "Joana Pereira"]]),
    fechamento: { arrecadado: c(16520), despesas: c(1250), liquido: c(15270), parteGeral: c(9162), provisorio: false },
    assinaturas: { tesoureiroGeral: { nome: "João da Silva" }, tesourariaLocal: { nome: "Rute Santos", sexo: "F" }, dirigente: { nome: "Daniel Matos", cargoMinisterial: "PASTOR" } } }),
  dez: () => ({ mes: "2026-12-01", codigo: "V3NB-H2DZ", congregacao: "Vila Nova",
    linhas: trocar(bloco(1403, 70161, 40, 60, 5).concat(bloco(1404, 70201, 24, 100)),
      [[0, "Carlos Eduardo Souza", "veio"], [1, "Lídia Martins", "veio"], [2, "", "ant"], [3, "", "ant"], [4, "Maria Oliveira"], [6, "Ana Beatriz Moreira"], [7, "arrancada"],
        [8, "Débora Cristina Alves"], [9, "Paulo Henrique Dias"]]),
    fechamento: { arrecadado: c(17340), despesas: c(1250), liquido: c(16090), parteGeral: c(9654), provisorio: false },
    assinaturas: { tesoureiroGeral: { nome: "João da Silva" }, tesourariaLocal: { nome: "Rute Santos", sexo: "F" }, dirigente: { nome: "Daniel Matos", cargoMinisterial: "PASTOR" } } }),
  boa: () => ({ mes: "2026-11-01", codigo: "B5ES-H2ON", congregacao: "Boa Esperança",
    linhas: bloco(1398, 69913, 5, 70, 3).concat(bloco(1398, 69918, 7, 82, 4)),
    fechamento: { arrecadado: c(2460), despesas: 0, liquido: c(2460), parteGeral: c(1476), provisorio: false },
    assinaturas: { tesoureiroGeral: { nome: "João da Silva" }, tesourariaLocal: { nome: "Marta Silva", sexo: "F" }, dirigente: { nome: "Natanael Costa", cargoMinisterial: "PRESBITERO" } } })
};

// o mês refeito na reabertura (opcoes.muralRefeito; a #159): a folha corrigida de R$ 100,00 a menos, o novo fechamento em 12/12/2026
const REFEITO_NOV = { arrecadado: c(16420), despesas: c(1250), liquido: c(15170), parteGeral: c(9102), provisorio: false, refeitoEm: "2026-12-12" };

function apiMural(perfil, opcoes = {}) {
  const estado = { pedidos: [] };
  const lista = DO_ESCOPO[perfil === "localConselho" ? "local" : perfil] || null;

  function mural(congregacao) {
    const qual = congregacao.id === 11 ? "boa" : congregacao.id === 2 ? (opcoes.muralMes === "dez" ? "dez" : "nov") : null;
    if (!qual || opcoes.muralVazio) return null;
    const m = MURAIS[qual]();
    if (opcoes.muralProvisorio) m.fechamento = { arrecadado: m.fechamento.arrecadado, despesas: 0, liquido: m.fechamento.arrecadado, parteGeral: Math.floor((m.fechamento.arrecadado * 60 + 50) / 100), provisorio: true };
    if (opcoes.muralRefeito) m.fechamento = REFEITO_NOV;
    if (opcoes.ataque) m.linhas[3] = { ...m.linhas[3], nome: ATAQUE, marca: "" };
    const pronto = regra.montarMural({ congregacao: m.congregacao, mes: m.mes, linhas: m.linhas.map(daPlanilha), fechamento: m.fechamento, codigo: m.codigo, assinaturas: m.assinaturas });
    return { mes: m.mes, mural: { ...pronto, folhas: pronto.folhas.map((f) => { const url = `${BASE_URL}/conferir-financeiro.html?c=${encodeURIComponent(f.codigo)}`; return { ...f, url, qr: caminhoDoQr(gerarMatriz(url)) }; }) } };
  }

  function responder(metodo, u) {
    const p = u.pathname, q = u.searchParams;
    if (p !== RAIZ && !p.startsWith(`${RAIZ}/`)) return null;
    estado.pedidos.push({ metodo, caminho: p, busca: Object.fromEntries(q.entries()) });
    if (opcoes.muralFalha) return { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada." } };
    if (!lista) return NEGADO;
    if (metodo !== "GET" || p !== RAIZ) return { status: 405, corpo: { sucesso: false, mensagem: "Método não permitido." } };
    const pedida = q.get("congregacaoId");
    const congregacao = pedida ? lista.find((x) => String(x.id) === pedida) : lista[0];
    if (!congregacao) return NAO_EXISTE;
    const m = mural(congregacao);
    return { corpo: { sucesso: true, congregacao, congregacoes: lista.length > 1 ? lista : [], vazio: !m, mes: m ? m.mes : null, mural: m ? m.mural : null, endereco: ENDERECO } };
  }
  return { estado, responder };
}

module.exports = { apiMural, ATAQUE, ENDERECO };

// ---- a conferência pública (conferir-financeiro.html → GET /api/conferencia-financeira/{codigo}, a rota ConferirDocumentoFin) ----
// O recibo que fechou novembro em Vila Nova ("V3NB-H2NV"), um recibo do meio do mês ("V3NB-K7MD") e as 3 folhas do mural de novembro ("V3NB-H2NV-1" a "-3"),
// lidos pela regra de verdade (lerCodigo, conferenciaDoRecibo, conferenciaDaFolha); o resto, o 404 de verdade. opcoes.limite: 429; opcoes.falha: a página
// de erro do Azure (500, em HTML); opcoes.ataque: o nome da congregação com HTML.
const NAO_ENCONTRADO = { sucesso: false, situacao: "NAO_ENCONTRADO", mensagem: "Documento não encontrado. Confira o código e se o papel é desta Igreja." };
const RECIBOS = {
  "V3NB-H2NV": { numero: "2026-0412", mes: "2026-11-01", aceitoEm: "2026-12-03", entregue: c(1250), ultimo: true },
  "V3NB-K7MD": { numero: "2026-0398", mes: "2026-11-01", aceitoEm: "2026-11-20", entregue: c(500), ultimo: false }
};
function apiConferencia(opcoes = {}) {
  const estado = { pedidos: [] };
  const PRE = "/api/conferencia-financeira/";
  function responder(metodo, u) {
    if (!u.pathname.startsWith(PRE)) return null;
    const bruto = decodeURIComponent(u.pathname.slice(PRE.length));
    estado.pedidos.push({ metodo, caminho: u.pathname, codigo: bruto });
    if (opcoes.limite) return { status: 429, corpo: { sucesso: false, mensagem: "Muitas leituras seguidas. Aguarde um minuto e tente de novo." } };
    if (opcoes.falha) return { status: 500, html: "<!doctype html><title>Erro</title><h1>O servidor falhou</h1>" };
    const lido = regra.lerCodigo(bruto);
    const rec = lido && RECIBOS[lido.codigo];
    if (!rec) return { status: 404, corpo: NAO_ENCONTRADO };
    const congregacao = opcoes.ataque ? ATAQUE : "Vila Nova";
    let r;
    if (lido.folha === null) r = regra.conferenciaDoRecibo({ ...rec, congregacao });
    else {
      if (!rec.ultimo) return { status: 404, corpo: NAO_ENCONTRADO };
      const m = MURAIS.nov();
      if (opcoes.refeito) m.fechamento = REFEITO_NOV;
      r = regra.conferenciaDaFolha(regra.montarMural({ congregacao, mes: m.mes, linhas: m.linhas.map(daPlanilha), fechamento: m.fechamento, codigo: m.codigo, assinaturas: m.assinaturas }), lido.folha);
      if (!r) return { status: 404, corpo: NAO_ENCONTRADO };
    }
    return { corpo: { sucesso: true, codigo: lido.folha ? `${lido.codigo}-${lido.folha}` : lido.codigo, ...r, consultadoEm: "2026-12-08T13:00:00.000Z" } };
  }
  return { estado, responder };
}

module.exports.apiConferencia = apiConferencia;
