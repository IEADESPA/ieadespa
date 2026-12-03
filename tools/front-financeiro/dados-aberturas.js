// dados-aberturas.js — a API simulada dos saldos de abertura (financeiro/centros-custo) para o navegador.js e as fotos do construído. Os dados são
// os do desenho aprovado (r27-saldos-abertura), todos de mentira:
// - a Tesouraria Geral (terça, 05/01/2027, 10h00): o Tesouro Geral vale, a Convenção espera o Conselho Fiscal (1 de 3), nenhuma congregação
//   começou; pode lançar o de Vila Nova;
// - o Conselho Fiscal (terça, 05/01/2027, 19h00; Paulo Mendes é o conselheiro da sessão): a Convenção (a Ana Lúcia confirmou) e Vila Nova
//   (lançado hoje, 10h05) esperam; o Tesouro Geral já vale;
// - a área (terça, 12/01/2027, 11h00): as 12 da Área 2, com Vila Nova e Monte Sião valendo e Jardim das Oliveiras no Conselho Fiscal.
// Os textos saem da REGRA DE VERDADE (api/shared/finAbertura.js); o formato das respostas é o de api/shared/finAberturaDb.js. Lançar e votar
// mudam o estado da página (o que o servidor faria). opcoes.ataque: um nome e um arquivo com HTML (a tela escapa).
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finAbertura.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const c = (reais) => Math.round(reais * 100);
/** "2027-01-05T13:05:00Z" (10h05 em Brasília) */
const em = (dia, hora = "13:00") => new Date(`${dia}T${hora}:00Z`);
const AGORA_ABERTURAS = { geral: "2027-01-05T13:00:00Z", conselho: "2027-01-05T22:00:00Z", area: "2027-01-12T14:00:00Z" };
const CONSELHEIROS = [{ id: 701, nome: "Ana Lúcia Ramos" }, { id: 702, nome: "Paulo Mendes" }, { id: 703, nome: "Sérgio Lopes" }];
const EU = 702;
const AREA2 = ["Vila Nova", "Cidade Jardim", "Bela Vista", "Jardim das Oliveiras", "Monte Sião", "Boa Esperança", "Getsêmani", "Nova Canaã", "Monte Moriá", "Esmirna",
  "Filadélfia", "Siloé"];

function apiAberturas(nivel, opcoes = {}) {
  const estado = { pedidos: [] };
  const nomeAtaque = (n) => (opcoes.ataque && n === "Bela Vista" ? `Bela ${ATAQUE}` : n);
  // os saldos de mentira: o centro, o código, o tipo, o nome, o valor, a situação, o arquivo, quando foi lançado e os votos
  const saldos = [
    { id: 1, centro: 1, codigo: "GERAL_TESOURO", tipo: "GERAL", nome: "Tesouro Geral", valor: c(48320), situacao: "VALE", arquivo: "extrato-cora-31-12-2026.pdf",
      lancadoEm: em("2027-01-03"), lancadoPor: 900, votos: [{ membro: 701, voto: "CONFIRMA", em: "2027-01-04" }, { membro: 703, voto: "CONFIRMA", em: "2027-01-04" }], valeEm: "2027-01-04" },
    { id: 2, centro: 2, codigo: "GERAL_CONVENCAO", tipo: "GERAL", nome: "Convenção", valor: c(-2150), situacao: "CONSELHO",
      arquivo: opcoes.ataque ? `planilha ${ATAQUE}.pdf` : "planilha-fechamento-2026-convencao.pdf", lancadoEm: em("2027-01-04"), lancadoPor: 900,
      votos: [{ membro: 701, voto: "CONFIRMA", em: "2027-01-05" }] }
  ];
  if (nivel === "conselho" || nivel === "localConselho") {
    saldos.push({ id: 3, centro: 12, codigo: null, tipo: "CONGREGACAO", nome: "Vila Nova", valor: c(2450), situacao: "CONSELHO", arquivo: "planilha-2026-vila-nova.pdf",
      lancadoEm: em("2027-01-05", "13:05"), lancadoPor: 900, votos: [] });
  }
  const congregacoes = AREA2.map((nome, i) => ({ centro: 12 + i, nome }));
  let proximoId = 10;
  const hoje = nivel === "area" ? "2027-01-12" : "2027-01-05";

  const confirmacoes = (s) => s.votos.filter((v) => v.voto === "CONFIRMA").length;
  function linha(s) {
    if (!s) return null;
    const x = { id: s.id, situacao: s.situacao, valor: s.valor, arquivo: s.arquivo, confirmacoes: confirmacoes(s), lancadoEm: regra.diaEHora(s.lancadoEm).dia,
      valeEm: s.valeEm || null, devolvidoEm: s.devolvidoEm || null, motivo: s.motivo || null };
    return { ...x, ...regra.situacaoTexto(x) };
  }
  const doCentro = (centro) => saldos.filter((s) => s.centro === centro).sort((a, b) => (a.situacao === "DEVOLVIDO") - (b.situacao === "DEVOLVIDO") || b.id - a.id)[0] || null;

  function painelGeral() {
    const gerais = [{ centro: 1, codigo: "GERAL_TESOURO", nome: "Tesouro Geral" }, { centro: 2, codigo: "GERAL_CONVENCAO", nome: "Convenção" }]
      .map((g) => ({ ...g, tipo: "GERAL", saldo: linha(doCentro(g.centro)) }));
    const cong = congregacoes.map((x) => ({ centro: x.centro, codigo: null, tipo: "CONGREGACAO", nome: nomeAtaque(x.nome), saldo: linha(doCentro(x.centro)) }));
    const livre = (x) => !x.saldo || x.saldo.situacao === "DEVOLVIDO";
    return { sucesso: true, nivel: "geral", hoje, saldoEm: regra.SALDO_EM, gerais,
      congregacoes: cong.filter((x) => x.saldo).sort((a, b) => b.saldo.id - a.saldo.id),
      faltam: 33 + cong.filter((x) => !x.saldo).length,   // as 12 da Área 2 e mais 33 de outras áreas, todas sem o saldo
      opcoes: [...gerais, ...cong].filter(livre).map((x) => ({ centro: x.centro, nome: x.nome, tipo: x.tipo })) };
  }
  function painelConselho() {
    const souConselheiro = CONSELHEIROS.some((x) => x.id === EU);
    const paraConferir = saldos.filter((s) => s.situacao === "CONSELHO").map((s) => {
      const nome = nomeAtaque(s.nome);
      return { id: s.id, nome, tipo: regra.tipoTexto(s), lancado: regra.lancadoTexto(s.lancadoEm, hoje), valor: s.valor, arquivo: s.arquivo,
        quem: regra.quemConferiu({ votos: s.votos, eu: EU, conselheiros: CONSELHEIROS }), confirmacoes: confirmacoes(s), sinal: regra.sinalTexto({ valor: s.valor, codigo: s.codigo, nome }),
        votos: regra.votosDoCartao({ votos: s.votos, eu: EU, conselheiros: CONSELHEIROS }), possoVotar: souConselheiro && s.lancadoPor !== EU && !s.votos.some((v) => v.membro === EU) };
    });
    const jaValem = saldos.filter((s) => s.situacao === "VALE").map((s) => { const l = linha(s); return { id: s.id, nome: s.nome, arquivo: s.arquivo, valor: s.valor, detalhe: l.detalhe }; });
    return { sucesso: true, nivel: "conselho", hoje, saldoEm: regra.SALDO_EM, maioria: regra.MAIORIA, conselheiros: regra.CONSELHEIROS, souConselheiro, paraConferir, jaValem };
  }
  function painelArea() {
    const comecaram = { "Vila Nova": [c(2450), "VALE", "2027-01-05", 2], "Monte Sião": [c(-380), "VALE", "2027-01-05", 2], "Jardim das Oliveiras": [c(1720), "CONSELHO", "2027-01-11", 1] };
    let linhas = congregacoes.map((x, i) => {
      const k = comecaram[x.nome];
      const s = k ? { id: 20 + i, situacao: k[1], valor: k[0], arquivo: "planilha.pdf", confirmacoes: k[3], lancadoEm: k[2], valeEm: k[1] === "VALE" ? k[2] : null, devolvidoEm: null, motivo: null } : null;
      const t = regra.situacaoTexto(s);
      return { id: 100 + i, nome: nomeAtaque(x.nome), noSistema: regra.noSistemaTexto(s), valor: s ? s.valor : null, situacao: s ? s.situacao : null, confirmacoes: s ? s.confirmacoes : 0,
        etiqueta: t.etiqueta, tom: t.tom, lancadoEm: s ? s.lancadoEm : null };
    });
    const comecou = (x) => x.situacao === "VALE" || x.situacao === "CONSELHO";
    linhas = linhas.sort((a, b) => (comecou(a) !== comecou(b) ? (comecou(a) ? -1 : 1)
      : comecou(a) && a.lancadoEm !== b.lancadoEm ? (a.lancadoEm < b.lancadoEm ? -1 : 1) : a.nome.localeCompare(b.nome, "pt-BR")));
    return { sucesso: true, nivel: "area", hoje, saldoEm: regra.SALDO_EM, area: "Área 2", numeros: regra.numerosDaArea(linhas), lista: linhas,
      congregacoes: linhas.map((x) => ({ id: x.id, nome: x.nome, area: "Área 2" })) };
  }

  function responder(metodo, u, corpo) {
    const p = u.pathname;
    if (!p.startsWith("/api/financeiro/centros-custo")) return null;
    estado.pedidos.push({ metodo, caminho: p, busca: Object.fromEntries(u.searchParams.entries()), corpo });
    if (opcoes.aberturasFalha) return { status: 500, corpo: { sucesso: false, mensagem: "Falha simulada." } };
    if (p === "/api/financeiro/centros-custo" && metodo === "GET") {
      if (nivel === "geral") return { corpo: painelGeral() };
      if (nivel === "conselho" || nivel === "localConselho") return { corpo: painelConselho() };
      return { corpo: painelArea() };
    }
    if (p === "/api/financeiro/centros-custo/comprovante" && metodo === "GET") {
      const s = saldos.find((x) => String(x.id) === u.searchParams.get("id"));
      return s ? { corpo: { sucesso: true, url: "about:blank", tipo: "application/pdf" } } : { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
    }
    if (p === "/api/financeiro/centros-custo/lancar" && metodo === "POST") {
      if (nivel !== "geral") return { status: 403, corpo: { sucesso: false, mensagem: "Quem lança o saldo de abertura é a Tesouraria Geral." } };
      const o = painelGeral().opcoes.find((x) => x.centro === corpo.centro);
      const v = typeof corpo.valor === "string" ? (corpo.valor.trim() === "0,00" ? 0 : Math.round(Number(corpo.valor.replace(/\./g, "").replace(",", ".")) * 100)) : NaN;
      if (!o) return { status: 409, corpo: { sucesso: false, mensagem: "Este centro de custo já tem o saldo de abertura lançado." } };
      if (!Number.isFinite(v)) return { status: 422, corpo: { sucesso: false, mensagem: `Digite quanto tinha em ${regra.SALDO_EM}, como 2.450,00.` } };
      const id = proximoId++;
      const cong = congregacoes.find((x) => x.centro === o.centro);
      saldos.push({ id, centro: o.centro, codigo: null, tipo: o.tipo, nome: cong ? cong.nome : o.nome, valor: corpo.sinal === "NEGATIVO" ? -v : v, situacao: "CONSELHO",
        arquivo: corpo.comprovante && corpo.comprovante.nome, lancadoEm: em("2027-01-05"), lancadoPor: 900, votos: [] });
      return { corpo: { sucesso: true, id, mensagem: `Lançado: o saldo de ${o.nome} foi ao Conselho Fiscal. Só vale depois que a maioria confirmar.` } };
    }
    if (p === "/api/financeiro/centros-custo/votar" && metodo === "POST") {
      const s = saldos.find((x) => x.id === corpo.id && x.situacao === "CONSELHO");
      if (!s) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
      if (corpo.voto === "DEVOLVE" && !(corpo.motivo || "").trim()) return { status: 422, corpo: { sucesso: false, mensagem: "Diga o motivo para devolver à Tesouraria Geral." } };
      s.votos.push({ membro: EU, voto: corpo.voto, em: hoje });
      const nova = regra.apurar(s.votos);
      s.situacao = nova;
      if (nova === "VALE") s.valeEm = hoje;
      if (nova === "DEVOLVIDO") { s.devolvidoEm = hoje; s.motivo = corpo.motivo; }
      const msg = { VALE: "Confirmado: o saldo vale e entra no livro do centro de custo.", CONSELHO: "Confirmado. Falta 1 voto para o saldo valer.", DEVOLVIDO: "Devolvido à Tesouraria Geral, com o motivo." };
      return { corpo: { sucesso: true, id: s.id, situacao: nova, mensagem: msg[nova] } };
    }
    return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
  }
  return { estado, responder };
}

module.exports = { apiAberturas, AGORA_ABERTURAS };
