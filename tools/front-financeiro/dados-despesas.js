// dados-despesas.js — a API simulada das despesas da congregação (financeiro/despesas/*, issue #137), para o navegador.js e as fotos do construído.
// Os dados são os do desenho aprovado (rodada 38: Vila Nova em fevereiro de 2027; a fila da Tesouraria Geral; a Área 2), todos de mentira, com o
// valor do Presidente de R$ 5.000,00 (a decisão dele de 18/12/2026; o desenho mostrava R$ 2.000,00). O formato das respostas é o de
// api/shared/finDespesasDb.js; os textos da situação saem da regra de verdade (api/shared/finDespesas.js). Cada pedido de gravação fica em estado.atos.
"use strict";
const path = require("path");
const regra = require(path.join(__dirname, "..", "..", "api", "shared", "finDespesas.js"));

const c = (reais) => Math.round(reais * 100);
const quando = (dia, hora = "12:00") => new Date(`${dia}T${hora}:00-03:00`).toISOString();
const TIPOS = [["Luz", "conta de janeiro"], ["Água", "conta de janeiro"], ["Aluguel", "salão de fevereiro"], ["Internet e telefone", "plano de fevereiro"], ["Gás", "botijão da cozinha"],
  ["Limpeza", "produtos de limpeza"], ["Manutenção", "conserto, pintura, reforma"], ["Material de escritório", "papel, tinta da impressora"], ["Som e instrumentos", "conserto da caixa de som"],
  ["Outras", "escreva o que foi"]].map(([nome, exemplo], i) => ({ id: i + 1, nome, exemplo }));
// a lista da Tesouraria Geral (o R38_TIPOS do desenho): todos, com quantas despesas no ano; o Combustível, desligado em 20/01, antes de "Outras"
const NO_ANO = [41, 33, 11, 12, 8, 27, 15, 9, 3, 6];
const COMBUSTIVEL = { id: 11, nome: "Combustível", exemplo: "a gasolina da van", ativo: false, noAno: 2, desligado: { em: quando("2027-01-20"), motivo: "a van foi vendida" } };
const tiposDaGeral = () => [...TIPOS.slice(0, -1).map((t, i) => ({ ...t, ativo: true, noAno: NO_ANO[i], desligado: null })), { ...COMBUSTIVEL },
  { ...TIPOS[TIPOS.length - 1], ativo: true, noAno: NO_ANO[NO_ANO.length - 1], desligado: null }];
const tipoId = (nome) => TIPOS.find((t) => t.nome === nome).id;

/** uma despesa no formato da lista (o daLinha do servidor) */
function despesa(o) {
  const d = { id: o.id, congregacaoId: o.congregacaoId || 11, congregacao: o.congregacao || "Vila Nova", area: o.area || "Área 2", tipoId: tipoId(o.tipo), tipo: o.tipo, detalhe: o.detalhe,
    valor: c(o.valor), dia: o.dia, mes: `${o.dia.slice(0, 7)}-01`, foraDoPrazo: !!o.foraDoPrazo, quemPaga: o.quemPaga || "GERAL", repete: !!o.repete, serieId: o.serieId || null,
    situacao: o.situacao, jeito: o.jeito || null, pelaArea: !!o.pelaArea, criadoEm: quando(o.criado || o.dia, o.hora || "08:40"), peloPresidente: !!o.peloPresidente,
    presidenteEm: o.presidenteEm || null, inteira: !!o.inteira, pagoDia: o.pagoDia || null, pagoDe: o.pagoDia ? "CONTA_GERAL" : null, motivo: o.motivo || null, temNota: o.nota !== false, temComprovante: !!o.pagoDia };
  d.faltaNota = regra.faltaNota(d);
  d.situacaoTexto = regra.situacaoTexto(d, { caixa: o.caixa === undefined ? 1 : c(o.caixa) });
  if (o.caixa !== undefined) d.caixa = c(o.caixa);
  return d;
}

// Vila Nova em fevereiro (o R38_VN do desenho; hoje, 16/02/2027)
const VILA_NOVA = [
  despesa({ id: 106, tipo: "Água", detalhe: "conta de janeiro", valor: 64.2, dia: "2027-02-15", situacao: "ESPERA" }),
  despesa({ id: 105, tipo: "Luz", detalhe: "conta de janeiro", valor: 180, dia: "2027-02-09", situacao: "PAGA", jeito: "COMUM", repete: true, serieId: 5, pagoDia: "2027-02-12",
    inteira: true }),
  despesa({ id: 104, tipo: "Limpeza", detalhe: "produtos de limpeza", valor: 50, dia: "2027-02-08", hora: "19:20", quemPaga: "CONGREGACAO", situacao: "PAGA", jeito: "COMUM", pagoDia: "2027-02-10",
    nota: false }),
  despesa({ id: 103, tipo: "Aluguel", detalhe: "salão de fevereiro", valor: 900, dia: "2027-02-05", situacao: "PAGA", jeito: "FIXA", repete: true, serieId: 3, pagoDia: "2027-02-05" }),
  despesa({ id: 102, tipo: "Manutenção", detalhe: "reforma do banheiro", valor: 6940, dia: "2027-02-01", situacao: "PAGA", jeito: "COMUM", peloPresidente: true, pagoDia: "2027-02-03",
    presidenteEm: "2027-02-02T14:10:00.000Z" })
];
const NASCERAM = [{ serieId: 7, serieMes: "2027-02-01", valor: c(99.9), dia: "2027-02-20", tipoId: tipoId("Internet e telefone"), tipo: "Internet e telefone", detalhe: "plano de fevereiro",
  quemPaga: "GERAL", ultimaId: 98 }];
const REPETEM = [{ id: 103, serieId: 3, tipo: "Aluguel", detalhe: "salão de fevereiro", valor: c(900), jeito: "FIXA" },
  { id: 105, serieId: 5, tipo: "Luz", detalhe: "conta de janeiro", valor: c(180), jeito: "COMUM" },
  { id: 98, serieId: 7, tipo: "Internet e telefone", detalhe: "plano de janeiro", valor: c(99.9), jeito: "COMUM" }];
const CAIXA_VN = { saldo: c(-30), aRecompor: c(30), ultimaDespesa: { dia: "2027-02-12", titulo: "A luz, paga inteira pela Geral", valor: c(180), antes: c(150), depois: c(-30) } };

// a Área 2 (o R38_AREA do desenho, com as 6 sem despesa)
const AREA = [["Vila Nova", 6, 1, 0, 1, -30], ["Cidade Jardim", 3, 0, 0, 0, 0], ["Bela Vista", 2, 0, 1, 0, 0], ["Jardim Ipê", 4, 0, 0, 2, 0], ["Monte Sião", 2, 1, 0, 0, 0],
  ["Nova Esperança", 1, 0, 0, 1, 0], ["Betel", 0, 0, 0, 0, 0], ["Canaã", 0, 0, 0, 0, 0], ["Peniel", 0, 0, 0, 0, 0], ["Jardim das Oliveiras", 0, 0, 0, 0, 0], ["Boas Novas", 0, 0, 0, 0, 0],
  ["Monte Moriá", 0, 0, 0, 0, 0]].map(([nome, noMes, esperando, noPresidente, semNota, caixa], i) => ({ id: i === 0 ? 11 : 20 + i, nome, area: "Área 2", noMes, esperando, noPresidente, semNota,
  caixa: c(caixa || 500), aRecompor: caixa < 0 ? c(-caixa) : 0 })).map((x) => (x.aRecompor ? { ...x, caixa: -x.aRecompor } : x));

// a fila da Tesouraria Geral (o R38_FILA e o R38_ACEITAS do desenho; hoje, 09/02/2027)
const LIMITE = c(5000);
const ACEITAR = [
  ["Vila Nova", "Área 2", "Luz", "conta de janeiro", 180, "GERAL", true, "2027-02-15", 150, "2027-02-09"], ["Cidade Jardim", "Área 2", "Água", "conta de janeiro", 96.4, "CONGREGACAO", true, "2027-02-05", 60, "2027-02-09"],
  ["Bela Vista", "Área 2", "Manutenção", "troca do telhado do salão", 6400, "GERAL", true, "2027-02-20", 8210, "2027-02-08"], ["Monte Sião", "Área 2", "Aluguel", "salão de fevereiro", 900, "GERAL", true, "2027-02-10", 2310, "2027-02-08"],
  ["Liberdade", "Área 4", "Limpeza", "produtos de limpeza", 62.9, "CONGREGACAO", false, "2027-02-06", 1180, "2027-02-08"], ["Primavera", "Área 5", "Internet e telefone", "plano de fevereiro", 99.9, "GERAL", true, "2027-02-20", 940, "2027-02-07"],
  ["Cristo Rei", "Área 1", "Gás", "botijão da cozinha", 120, "CONGREGACAO", true, "2027-02-05", 1630, "2027-02-07"]
].map(([congregacao, area, tipo, detalhe, valor, quemPaga, nota, dia, caixa, criado], i) => ({ ...despesa({ id: 201 + i, congregacao, area, tipo, detalhe, valor, quemPaga, nota, dia, caixa, criado,
  situacao: "ESPERA" }), vaiAoPresidente: c(valor) > LIMITE }));
const PAGAR = [
  ["Vila Nova", "Luz", "conta de janeiro", 180, "GERAL", "COMUM", 150, "2027-02-15"], ["Cidade Jardim", "Água", "conta de janeiro", 96.4, "CONGREGACAO", "COMUM", 60, "2027-02-05"],
  ["Monte Sião", "Aluguel", "salão de fevereiro", 900, "GERAL", "FIXA", 2310, "2027-02-10"], ["Cristo Rei", "Gás", "botijão da cozinha", 120, "CONGREGACAO", "COMUM", 1630, "2027-02-05"],
  ["Jardim Ipê", "Luz", "conta de janeiro", 132.5, "GERAL", "COMUM", 0, "2027-02-14"]
].map(([congregacao, tipo, detalhe, valor, quemPaga, jeito, caixa, dia], i) => ({ ...despesa({ id: 301 + i, congregacao, tipo, detalhe, valor, quemPaga, jeito, caixa, dia, situacao: "ACEITA" }),
  podePagar: regra.caixaPermite({ jeito, caixa: c(caixa) }).ok }));
const PRESIDENTE = [despesa({ id: 401, congregacao: "Bela Vista", tipo: "Manutenção", detalhe: "troca do telhado do salão", valor: 6400, dia: "2027-02-20", criado: "2027-02-08", situacao: "PRESIDENTE",
  jeito: "COMUM", caixa: 8210 })];
const FEITAS = [despesa({ id: 102, tipo: "Manutenção", detalhe: "reforma do banheiro", valor: 6940, dia: "2027-02-01", situacao: "PAGA", jeito: "COMUM", peloPresidente: true, pagoDia: "2027-02-02" }),
  despesa({ id: 90, congregacao: "Primavera", area: "Área 5", tipo: "Aluguel", detalhe: "salão novo, 1º mês", valor: 2400, dia: "2027-01-15", situacao: "PAGA", jeito: "FIXA", peloPresidente: true,
    pagoDia: "2027-01-15" })];

function inteira(d) {
  const pago = d.pagoDia ? { em: quando(d.pagoDia, "10:00"), por: "João da Silva", dia: d.pagoDia, de: "CONTA_GERAL" } : null;
  return { ...d, caixa: d.caixa ?? CAIXA_VN.saldo, comoFica: regra.contaDoCaixa({ caixa: d.caixa ?? CAIXA_VN.saldo, valor: d.valor }), serieMes: null,
    cadastrada: { em: d.criadoEm, ...(d.id === 104 ? { por: "Pr. Abel Nogueira", cargo: "dirigente" } : { por: "Rute Santos", cargo: "tesoureira" }) }, decidida: d.jeito ? { em: quando("2027-02-09", "09:30"), por: "João da Silva" } : null,
    presidente: d.peloPresidente ? { em: quando("2027-02-02", "11:00"), por: "Pr. Samuel Araújo" } : null, paga: pago,
    nota: d.temNota ? { arquivo: d.tipo === "Luz" ? "boleto-luz-janeiro.jpg" : d.tipo === "Manutenção" ? "orcamento-telhado.pdf" : "nota.jpg", em: d.criadoEm } : null,
    comprovante: d.temComprovante ? { arquivo: "comprovante-pagamento.jpg" } : null,
    serie: d.serieId ? { desde: d.serieId === 7 ? quando("2026-11-03", "10:15") : d.criadoEm, por: "Rute Santos" } : null };
}

/** perfil: "local" (a tesoureira ou o dirigente: Vila Nova), "area" (a Área 2) ou "geral" (a Tesouraria Geral; opcoes.presidente: o Presidente). opcoes.soVer: quem só vê;
 *  opcoes.minhas: "local" ou "area", onde cadastra quem só vê a Geral (o ?minhas=1 lê como a congregação ou a área); opcoes.caixa: outro caixa de Vila Nova, em reais;
 *  opcoes.autorizei: quem está vendo a fila da Geral autorizou a 1ª das "para pagar" (já não é o Presidente, e outra pessoa paga) */
function apiDespesas(perfil, opcoes = {}) {
  const estado = { atos: [] };
  const tipos = tiposDaGeral();
  // o valor do Presidente e as mudanças, da mais nova à primeira (a de partida, sem quem)
  const mudancas = [{ valor: LIMITE, em: quando("2027-01-05"), por: "Pr. Samuel Araújo", inicial: false }, { valor: c(1500), em: quando("2027-01-02"), por: null, inicial: true }];
  const todas = [...VILA_NOVA, ...ACEITAR, ...PAGAR, ...PRESIDENTE, ...FEITAS];
  const ok = (corpo, status = 200) => ({ status, corpo: { sucesso: true, ...corpo } });
  const nao = (status, mensagem) => ({ status, corpo: { sucesso: false, mensagem } });
  /** onde a pessoa cadastra: a congregação dela, as da área, ou nenhuma (a Geral, que aceita e paga) */
  const ondeCadastra = () => { const p = opcoes.minhas || perfil; return p === "local" ? [11] : p === "area" ? AREA.map((x) => x.id) : []; };
  const painel = (id) => ({ congregacao: { id, nome: id === 11 ? "Vila Nova" : (AREA.find((x) => x.id === id) || {}).nome || "Vila Nova" }, cadastra: !opcoes.soVer && ondeCadastra().includes(id), mes: "2027-02-01",
    limite: LIMITE, caixa: opcoes.caixa === undefined ? CAIXA_VN : { saldo: c(opcoes.caixa), aRecompor: 0, ultimaDespesa: null }, numeros: { faltaNota: 1, conferir: 1, esperando: 1 }, despesas: VILA_NOVA, repetem: REPETEM, nasceram: NASCERAM });
  const responder = (metodo, u, corpo) => {
    const p = u.pathname, q = u.searchParams;
    if (!p.startsWith("/api/financeiro/despesas")) return null;
    const acao = p.slice("/api/financeiro/despesas".length).replace(/^\//, "");
    if (metodo === "GET") {
      const perfilDaLeitura = q.get("minhas") === "1" && opcoes.minhas ? opcoes.minhas : perfil;
      if (acao === "") {
        const id = q.get("congregacaoId");
        if (perfilDaLeitura === "geral") return id ? ok(painel(Number(id))) : ok({ congregacao: null, cadastra: false });
        if (perfilDaLeitura === "area" && !id) return ok({ congregacao: null, cadastra: false });
        if (id && !AREA.some((x) => String(x.id) === id)) return nao(404, "Congregação não encontrada.");
        return ok(painel(id ? Number(id) : 11));
      }
      if (acao === "area") return ok({ mes: "2027-02-01", congregacoes: perfilDaLeitura === "local" ? AREA.slice(0, 1) : AREA, cadastraEm: opcoes.soVer ? [] : ondeCadastra() });
      if (acao === "fila") return perfil === "geral" ? ok({ limite: LIMITE, aceitar: ACEITAR, presidente: PRESIDENTE,
        pagar: PAGAR.map((x, i) => (opcoes.autorizei && !i ? { ...x, peloPresidente: true, autorizeiEu: true } : x)), feitas: FEITAS, ehPresidente: !!opcoes.presidente,
        minhas: opcoes.minhas ? { pelaArea: opcoes.minhas === "area", congregacoes: AREA.filter((x) => ondeCadastra().includes(x.id)).map(({ id, nome }) => ({ id, nome })) } : null })
        : nao(403, "Este ato é da Tesouraria Geral.");
      if (acao === "ver") {
        // a 98: a internet de janeiro (a última da série 7, a que nasceu em fevereiro)
        const d = q.get("id") === "98" ? despesa({ id: 98, tipo: "Internet e telefone", detalhe: "plano de janeiro", valor: 99.9, dia: "2027-01-20", situacao: "PAGA", jeito: "COMUM",
          repete: true, serieId: 7, pagoDia: "2027-01-20" }) : todas.find((x) => String(x.id) === q.get("id"));
        return d ? ok({ despesa: inteira(d) }) : nao(404, "Registro não encontrado.");
      }
      if (acao === "nota" || acao === "comprovante") return ok({ url: "about:blank", tipo: "image/png" });
      if (acao === "tipos") return ok({ tipos: perfilDaLeitura === "geral" && q.get("minhas") !== "1" ? tipos : TIPOS });
      if (acao === "limite") return perfil === "geral" ? ok({ valor: mudancas[0].valor, mudancas, ehPresidente: !!opcoes.presidente }) : nao(403, "Este ato é da Tesouraria Geral.");
      return nao(404, "Ação não encontrada.");
    }
    estado.atos.push({ acao, corpo });
    // os tipos e o valor do Presidente: gravam aqui, para a tela ler de novo (as recusas são as da regra; os textos, os do finDespesasDb)
    if (acao === "tipo-novo") {
      const v = regra.validarTipoNovo(corpo, { nomes: tipos.map((t) => t.nome) });
      if (!v.ok) return nao(422, v.mensagem);
      const id = 50 + tipos.length;
      tipos.splice(-1, 0, { id, nome: v.nome, exemplo: v.exemplo, ativo: true, noAno: 0, desligado: null });
      return ok({ mensagem: `“${v.nome}” entrou na lista das congregações.`, id }, 201);
    }
    if (acao === "tipo-desligar" || acao === "tipo-ligar") {
      const ligar = acao === "tipo-ligar";
      const t = tipos.find((x) => x.id === corpo.id);
      const motivo = ligar ? null : regra.lerMotivo(corpo.motivo);
      if (!t) return nao(404, "Registro não encontrado.");
      if (!ligar && !motivo) return nao(422, regra.MSG.MOTIVO);
      tipos[tipos.indexOf(t)] = { ...t, ativo: ligar, desligado: ligar ? null : { em: quando("2027-02-09"), motivo } };
      return ok({ mensagem: ligar ? `“${t.nome}” voltou à lista das congregações.` : `“${t.nome}” saiu da lista das congregações. As despesas que já o usaram ficam com ele.` });
    }
    if (acao === "limite") {
      const v = regra.validarLimite(corpo);
      if (!opcoes.presidente) return nao(403, "Só o Presidente decide isto.");
      if (!v.ok) return nao(422, v.mensagem);
      mudancas.unshift({ valor: v.valor, em: quando("2027-02-09"), por: "Pr. Samuel Araújo", inicial: false });
      return ok({ valor: v.valor, mensagem: "Guardado: o valor que vai ao Presidente mudou." });
    }
    // #354: a congregação anexou a nota enquanto a Geral anexava a dela (o 409 do servidor); a fila relida já vem com a nota
    if (acao === "pagar" && corpo.nota && opcoes.notaNaHora && !opcoes.notaNaHora.chegou) {
      opcoes.notaNaHora.chegou = true;
      return nao(409, "A congregação acabou de anexar a nota desta despesa: confira a nota e anote o pagamento de novo.");
    }
    const msg = { cadastrar: "Despesa cadastrada: está esperando a Tesouraria Geral.", conferir: "Mandada à Tesouraria Geral.", "nao-houve": "Anotado: não houve este mês.",
      "anexar-nota": "Nota guardada.", "tirar-repeticao": "A repetição foi tirada: o mês que vem não nasce mais.", aceitar: "Aceita.", "nao-aceitar": "Não aceita: a congregação vê o motivo.",
      pagar: "Pagamento anotado.", autorizar: "Autorizada: a Geral paga.", "nao-autorizar": "Não autorizada." }[acao];
    if (!msg) return nao(404, "Ação não encontrada.");
    if (acao === "cadastrar" && !(corpo && corpo.tipoId)) return nao(422, "Escolha o tipo da despesa.");
    return ok({ mensagem: msg, id: 900 + estado.atos.length }, acao === "cadastrar" || acao === "conferir" ? 201 : 200);
  };
  return { estado, responder };
}

module.exports = { apiDespesas, despesa, inteira };
