// dados-aberturas.js — a API simulada dos saldos de abertura (financeiro/centros-custo) para o navegador.js e as fotos do construído. Os dados são
// os do desenho aprovado (r27-saldos-abertura), todos de mentira:
// - a Tesouraria Geral (terça, 05/01/2027, 10h00): o Tesouro Geral vale, a Convenção espera o Conselho Fiscal (1 de 3), nenhuma congregação
//   começou; pode lançar o de Vila Nova;
// - o Conselho Fiscal (terça, 05/01/2027, 19h00; Paulo Mendes é o conselheiro da sessão): a Convenção (a Ana Lúcia confirmou) e Vila Nova
//   (lançado hoje, 10h05) esperam; o Tesouro Geral já vale;
// - a área (terça, 12/01/2027, 11h00): as 12 da Área 2, com Vila Nova e Monte Sião valendo e Jardim das Oliveiras no Conselho Fiscal.
// Os textos saem da REGRA DE VERDADE (api/shared/finAbertura.js); o formato das respostas é o de api/shared/finAberturaDb.js. Lançar e votar
// mudam o estado da página (o que o servidor faria). opcoes.ataque: um nome e um arquivo com HTML (a tela escapa).
// Issue #86: os 8 centros gerais dos departamentos e das secretarias (a 3ª lista da Geral, ainda sem o saldo: lançam juntos, em lancar-grupo, com um
// comprovante); opcoes.grupo: no Conselho Fiscal, o grupo dos 8 espera, numa conferência só (o voto vale para o grupo inteiro).
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finAbertura.js"));
const centrosRegra = require(path.join(__dirname, "..", "..", "api", "shared", "finCentros.js"));

const ATAQUE = '<img src=x onerror="__xss(1)">';
const c = (reais) => Math.round(reais * 100);
/** "2027-01-05T13:05:00Z" (10h05 em Brasília) */
const em = (dia, hora = "13:00") => new Date(`${dia}T${hora}:00Z`);
const AGORA_ABERTURAS = { geral: "2027-01-05T13:00:00Z", conselho: "2027-01-05T22:00:00Z", area: "2027-01-12T14:00:00Z" };
const CONSELHEIROS = [{ id: 701, nome: "Ana Lúcia Ramos" }, { id: 702, nome: "Paulo Mendes" }, { id: 703, nome: "Sérgio Lopes" }];
const EU = 702;
// os 8 do catálogo (o centro, a sigla, o nome, o tipo) e o que cada um tinha em 31/12/2026 (de mentira; o zero vale)
const DEPARTAMENTOS = [[31, "UCADESPA", "União de Crianças", "DEPARTAMENTO", 850], [32, "UMADESPA", "União de Mocidade", "DEPARTAMENTO", 3400.5],
  [33, "USADESPA", "União de Senhoras", "DEPARTAMENTO", 2100], [34, "UHADESPA", "União de Homens", "DEPARTAMENTO", -150], [35, "SEMIADESPA", "Missões", "SECRETARIA", 12800],
  [36, "ACAO_DA_FE", "Ação Social", "SECRETARIA", 1950], [37, "EBD", "Escola Bíblica Dominical", "SECRETARIA", 600], [38, "FAMILIA", "Ministério de Família", "SECRETARIA", 0]];
const dep = (id) => DEPARTAMENTOS.find((x) => x[0] === id);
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
  if (opcoes.grupo && (nivel === "conselho" || nivel === "localConselho")) {
    DEPARTAMENTOS.forEach(([centro, , nome, tipo, valor], i) => saldos.push({ id: 20 + i, centro, codigo: `DEP_${centro}`, tipo, nome, valor: c(valor), situacao: "CONSELHO",
      arquivo: "planilha-departamentos-2026.pdf", lancadoEm: em("2027-01-05", "13:20"), lancadoPor: 900, votos: [], grupo: 20 }));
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
    const deps = departamentosDoGrupo();
    return { sucesso: true, nivel: "geral", hoje, saldoEm: regra.SALDO_EM, gerais,
      congregacoes: cong.filter((x) => x.saldo).sort((a, b) => b.saldo.id - a.saldo.id),
      faltam: 33 + cong.filter((x) => !x.saldo).length,   // as 12 da Área 2 e mais 33 de outras áreas, todas sem o saldo
      opcoes: [...gerais, ...cong].filter(livre).map((x) => ({ centro: x.centro, nome: x.nome, tipo: x.tipo })),
      departamentos: deps.map(({ livre: _l, ...x }) => x), livresDoGrupo: deps.filter((x) => x.livre).map((x) => ({ centro: x.centro, nome: x.nome, sub: x.sub })) };
  }
  // os 8 com o saldo de cada um (livre: ainda sem o saldo, ou devolvido), como departamentosDoGrupo do servidor
  function departamentosDoGrupo() {
    return DEPARTAMENTOS.map(([centro, sigla, nome, tipo]) => {
      const s = linha(doCentro(centro));
      return { centro, codigo: `DEP_${centro}`, tipo, ...centrosRegra.nomeDoCentro({ nome, sigla, tipo }), saldo: s, livre: !s || s.situacao === "DEVOLVIDO" };
    });
  }
  function painelConselho() {
    const souConselheiro = CONSELHEIROS.some((x) => x.id === EU);
    const cartao = (s) => ({ lancado: regra.lancadoTexto(s.lancadoEm, hoje), arquivo: s.arquivo, quem: regra.quemConferiu({ votos: s.votos, eu: EU, conselheiros: CONSELHEIROS }),
      confirmacoes: confirmacoes(s), votos: regra.votosDoCartao({ votos: s.votos, eu: EU, conselheiros: CONSELHEIROS }),
      possoVotar: souConselheiro && s.lancadoPor !== EU && !s.votos.some((v) => v.membro === EU) });
    // o grupo é UMA conferência (um cartão), como painelConselho do servidor
    const grupos = new Map();
    const paraConferir = [];
    for (const s of saldos.filter((x) => x.situacao === "CONSELHO")) {
      if (!s.grupo) { paraConferir.push(umSaldo(s)); continue; }
      if (!grupos.has(s.grupo)) {
        const g = { id: s.grupo, grupo: true, nome: "Os departamentos e as secretarias", tipo: "", valor: 0, sinal: "", itens: [], ...cartao(s) };
        grupos.set(s.grupo, g);
        paraConferir.push(g);
      }
      const g = grupos.get(s.grupo);
      g.itens.push({ nome: s.nome, valor: s.valor });
      g.valor += s.valor;
    }
    for (const g of grupos.values()) {
      g.tipo = `${g.itens.length} ${g.itens.length === 1 ? "centro geral" : "centros gerais"} · uma conferência só`;
      g.sinal = regra.sinalDoGrupo(g.itens);
    }
    function umSaldo(s) {
      const nome = nomeAtaque(s.nome);
      return { id: s.id, nome, tipo: regra.tipoTexto(s), lancado: regra.lancadoTexto(s.lancadoEm, hoje), valor: s.valor, arquivo: s.arquivo,
        quem: regra.quemConferiu({ votos: s.votos, eu: EU, conselheiros: CONSELHEIROS }), confirmacoes: confirmacoes(s), sinal: regra.sinalTexto({ valor: s.valor, codigo: s.codigo, nome }),
        votos: regra.votosDoCartao({ votos: s.votos, eu: EU, conselheiros: CONSELHEIROS }), possoVotar: souConselheiro && s.lancadoPor !== EU && !s.votos.some((v) => v.membro === EU) };
    }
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
    if (p === "/api/financeiro/centros-custo/lancar-grupo" && metodo === "POST") {
      if (nivel !== "geral") return { status: 403, corpo: { sucesso: false, mensagem: "Quem lança o saldo de abertura é a Tesouraria Geral." } };
      if (!corpo.comprovante) return { status: 422, corpo: { sucesso: false, mensagem: "Anexe o comprovante (a planilha do fechamento de 2026 dos departamentos e das secretarias)." } };
      const livres = departamentosDoGrupo().filter((x) => x.livre).map((x) => ({ id: x.centro, nome: x.nome }));
      const v = regra.validarGrupo(corpo, { livres });
      if (!v.ok) return { status: v.conflito ? 409 : 422, corpo: { sucesso: false, mensagem: v.mensagem } };
      const grupo = proximoId;
      for (const it of v.itens) {
        const [centro, , nome, tipo] = dep(it.centro);
        saldos.push({ id: proximoId++, centro, codigo: `DEP_${centro}`, tipo, nome, valor: it.valor, situacao: "CONSELHO", arquivo: corpo.comprovante.nome, lancadoEm: em("2027-01-05"),
          lancadoPor: 900, votos: [], grupo });
      }
      const n = v.itens.length;
      return { corpo: { sucesso: true, id: grupo, mensagem: `Lançado: ${n === 1 ? "o saldo foi" : `os saldos dos ${n} departamentos e secretarias foram`} ao Conselho Fiscal, numa conferência só. Só ${n === 1 ? "vale" : "valem"} depois que a maioria confirmar.` } };
    }
    if (p === "/api/financeiro/centros-custo/votar" && metodo === "POST") {
      const s = saldos.find((x) => x.id === corpo.id && x.situacao === "CONSELHO");
      if (!s) return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
      if (corpo.voto === "DEVOLVE" && !(corpo.motivo || "").trim()) return { status: 422, corpo: { sucesso: false, mensagem: "Diga o motivo para devolver à Tesouraria Geral." } };
      // o grupo: o voto vale para cada saldo do grupo, e todos valem ou voltam juntos
      const doGrupo = s.grupo ? saldos.filter((x) => x.grupo === s.grupo && x.situacao === "CONSELHO") : [s];
      for (const x of doGrupo) x.votos.push({ membro: EU, voto: corpo.voto, em: hoje });
      const nova = regra.apurar(s.votos);
      for (const x of doGrupo) {
        x.situacao = nova;
        if (nova === "VALE") x.valeEm = hoje;
        if (nova === "DEVOLVIDO") { x.devolvidoEm = hoje; x.motivo = corpo.motivo; }
      }
      if (s.grupo) {
        const MSG_GRUPO = { VALE: "Confirmado: os saldos do grupo valem e entram no livro de cada centro de custo.", CONSELHO: "Confirmado. Falta 1 voto para os saldos do grupo valerem.",
          DEVOLVIDO: "Devolvido à Tesouraria Geral, com o motivo: o grupo inteiro volta." };
        return { corpo: { sucesso: true, id: s.id, situacao: nova, mensagem: MSG_GRUPO[nova] } };
      }
      const msg = { VALE: "Confirmado: o saldo vale e entra no livro do centro de custo.", CONSELHO: "Confirmado. Falta 1 voto para o saldo valer.", DEVOLVIDO: "Devolvido à Tesouraria Geral, com o motivo." };
      return { corpo: { sucesso: true, id: s.id, situacao: nova, mensagem: msg[nova] } };
    }
    return { status: 404, corpo: { sucesso: false, mensagem: "Registro não encontrado." } };
  }
  return { estado, responder };
}

module.exports = { apiAberturas, AGORA_ABERTURAS };
