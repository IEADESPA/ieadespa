// dados-aberturas.js — a API simulada dos saldos de abertura (financeiro/centros-custo) para o navegador.js e as fotos do construído. Os dados são
// os do desenho aprovado (r27-saldos-abertura), todos de mentira:
// - a Tesouraria Geral (terça, 05/01/2027, 10h00): o Tesouro Geral e a Convenção valem, nenhuma congregação tem saldo; pode lançar o de Vila Nova;
// - o Conselho Fiscal (terça, 05/01/2027, 19h00): as mesmas listas, só para ver, com Vila Nova lançada hoje;
// - a área (terça, 12/01/2027, 11h00): as 12 da Área 2, com Vila Nova, Monte Sião e Jardim das Oliveiras valendo.
// Os textos saem da REGRA DE VERDADE (api/shared/finAbertura.js); o formato das respostas é o de api/shared/finAberturaDb.js. Lançar (vale na hora, #313)
// e estornar mudam o estado da página (o que o servidor faria). opcoes.ataque: um nome e um arquivo com HTML (a tela escapa).
// Issue #86: os 8 centros gerais dos departamentos e das secretarias (a 3ª lista, ainda sem o saldo), um por vez, como os outros (#313).
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finAbertura.js"));
const centrosRegra = require(path.join(__dirname, "..", "..", "api", "shared", "finCentros.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const c = (reais) => Math.round(reais * 100);
/** "2027-01-05T13:05:00Z" (10h05 em Brasília) */
const em = (dia, hora = "13:00") => new Date(`${dia}T${hora}:00Z`);
const AGORA_ABERTURAS = { geral: "2027-01-05T13:00:00Z", conselho: "2027-01-05T22:00:00Z", area: "2027-01-12T14:00:00Z" };
// os 8 do catálogo (o centro, a sigla, o nome, o tipo)
const DEPARTAMENTOS = [[31, "UCADESPA", "União de Crianças", "DEPARTAMENTO"], [32, "UMADESPA", "União de Mocidade", "DEPARTAMENTO"],
  [33, "USADESPA", "União de Senhoras", "DEPARTAMENTO"], [34, "UHADESPA", "União de Homens", "DEPARTAMENTO"], [35, "SEMIADESPA", "Missões", "SECRETARIA"],
  [36, "ACAO_DA_FE", "Ação Social", "SECRETARIA"], [37, "EBD", "Escola Bíblica Dominical", "SECRETARIA"], [38, "FAMILIA", "Ministério de Família", "SECRETARIA"]];
const AREA2 = ["Vila Nova", "Cidade Jardim", "Bela Vista", "Jardim das Oliveiras", "Monte Sião", "Boa Esperança", "Getsêmani", "Nova Canaã", "Monte Moriá", "Esmirna",
  "Filadélfia", "Siloé"];

function apiAberturas(nivel, opcoes = {}) {
  const estado = { pedidos: [] };
  const nomeAtaque = (n) => (opcoes.ataque && n === "Bela Vista" ? `Bela ${ATAQUE}` : n);
  // os saldos de mentira: o centro, o tipo, o valor, a situação, o arquivo e quando foi lançado
  const saldos = [
    { id: 1, centro: 1, tipo: "GERAL", valor: c(48320), situacao: "VALE", arquivo: "extrato-cora-31-12-2026.pdf", lancadoEm: em("2027-01-03") },
    { id: 2, centro: 2, tipo: "GERAL", valor: c(-2150), situacao: "VALE", arquivo: opcoes.ataque ? `planilha ${ATAQUE}.pdf` : "planilha-fechamento-2026-convencao.pdf", lancadoEm: em("2027-01-04") }
  ];
  if (nivel === "conselho" || nivel === "localConselho") {
    saldos.push({ id: 3, centro: 12, tipo: "CONGREGACAO", valor: c(2450), situacao: "VALE", arquivo: "planilha-2026-vila-nova.pdf", lancadoEm: em("2027-01-05", "13:05") });
  }
  const congregacoes = AREA2.map((nome, i) => ({ centro: 12 + i, nome }));
  let proximoId = 10;
  const hoje = nivel === "area" ? "2027-01-12" : "2027-01-05";

  function linha(s) {
    if (!s) return null;
    const x = { id: s.id, situacao: s.situacao, valor: s.valor, arquivo: s.arquivo, lancadoEm: regra.diaEHora(s.lancadoEm).dia, devolvidoEm: null, estornadoEm: s.estornadoEm || null, motivo: s.motivo || null };
    return { ...x, ...regra.situacaoTexto(x) };
  }
  const doCentro = (centro) => saldos.filter((s) => s.centro === centro).sort((a, b) => regra.semSaldo(a) - regra.semSaldo(b) || b.id - a.id)[0] || null;

  function painelGeral() {
    const gerais = [{ centro: 1, codigo: "GERAL_TESOURO", nome: "Tesouro Geral" }, { centro: 2, codigo: "GERAL_CONVENCAO", nome: "Convenção" }]
      .map((g) => ({ ...g, tipo: "GERAL", saldo: linha(doCentro(g.centro)) }));
    const cong = congregacoes.map((x) => ({ centro: x.centro, codigo: null, tipo: "CONGREGACAO", nome: nomeAtaque(x.nome), saldo: linha(doCentro(x.centro)) }));
    const departamentos = departamentosGerais();
    return { sucesso: true, nivel: nivel === "geral" ? "geral" : "conselho", hoje, saldoEm: regra.SALDO_EM, gerais,
      congregacoes: cong.filter((x) => x.saldo).sort((a, b) => b.saldo.id - a.saldo.id),
      faltam: 33 + cong.filter((x) => !x.saldo).length,   // as 12 da Área 2 e mais 33 de outras áreas, todas sem o saldo
      opcoes: [...gerais, ...cong, ...departamentos].filter((x) => regra.semSaldo(x.saldo)).map((x) => ({ centro: x.centro, nome: x.nome, tipo: x.tipo })),
      departamentos };
  }
  // os 8 com o saldo de cada um, como departamentosGerais do servidor
  const departamentosGerais = () => DEPARTAMENTOS.map(([centro, sigla, nome, tipo]) => ({ centro, codigo: `DEP_${centro}`, tipo, ...centrosRegra.nomeDoCentro({ nome, sigla, tipo }), saldo: linha(doCentro(centro)) }));
  function painelArea() {
    const comecaram = { "Vila Nova": [c(2450), "2027-01-05"], "Monte Sião": [c(-380), "2027-01-05"], "Jardim das Oliveiras": [c(1720), "2027-01-11"] };
    let linhas = congregacoes.map((x, i) => {
      const k = comecaram[x.nome];
      const s = k ? { situacao: "VALE", valor: k[0], lancadoEm: k[1] } : null;
      const t = regra.situacaoTexto(s);
      return { id: 100 + i, nome: nomeAtaque(x.nome), noSistema: regra.noSistemaTexto(s), valor: s ? s.valor : null, situacao: s ? s.situacao : null,
        etiqueta: t.etiqueta, tom: t.tom, lancadoEm: s ? s.lancadoEm : null };
    });
    const comecou = (x) => x.situacao === "VALE";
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
      if (nivel !== "area") return { corpo: painelGeral() };
      return { corpo: painelArea() };
    }
    if (p === "/api/financeiro/centros-custo/comprovante" && metodo === "GET") {
      const s = saldos.find((x) => String(x.id) === u.searchParams.get("id"));
      return s ? { corpo: { sucesso: true, url: "about:blank", tipo: "application/pdf" } } : { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
    }
    if (p === "/api/financeiro/centros-custo/lancar" && metodo === "POST") {
      if (nivel !== "geral") return { status: 403, corpo: { sucesso: false, mensagem: "Quem lança e estorna o saldo de abertura é a Tesouraria Geral." } };
      const o = painelGeral().opcoes.find((x) => x.centro === corpo.centro);
      const v = typeof corpo.valor === "string" ? (corpo.valor.trim() === "0,00" ? 0 : Math.round(Number(corpo.valor.replace(/\./g, "").replace(",", ".")) * 100)) : NaN;
      if (!o) return { status: 409, corpo: { sucesso: false, mensagem: "Este centro de custo já tem o saldo de abertura lançado." } };
      if (!Number.isFinite(v)) return { status: 422, corpo: { sucesso: false, mensagem: `Digite quanto tinha em ${regra.SALDO_EM}, como 2.450,00.` } };
      const id = proximoId++;
      saldos.push({ id, centro: o.centro, tipo: o.tipo, valor: corpo.sinal === "NEGATIVO" ? -v : v, situacao: "VALE", arquivo: corpo.comprovante && corpo.comprovante.nome, lancadoEm: em("2027-01-05") });
      return { corpo: { sucesso: true, id, mensagem: `Lançado: o saldo de ${o.nome} já vale.` } };
    }
    if (p === "/api/financeiro/centros-custo/estornar-abertura" && metodo === "POST") {
      if (nivel !== "geral") return { status: 403, corpo: { sucesso: false, mensagem: "Quem lança e estorna o saldo de abertura é a Tesouraria Geral." } };
      const s = saldos.find((x) => x.id === corpo.id);
      const v = regra.validarEstorno(corpo, { saldo: s });
      if (v.naoExiste) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
      if (!v.ok) return { status: v.conflito ? 409 : 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      Object.assign(s, { situacao: "ESTORNADO", estornadoEm: hoje, motivo: v.motivo });
      return { corpo: { sucesso: true, id: s.id, mensagem: "Estornado: o saldo já não vale. Lance o saldo certo quando quiser." } };
    }
    return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
  }
  return { estado, responder };
}

module.exports = { apiAberturas, AGORA_ABERTURAS };
