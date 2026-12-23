// shared/finFechamentoMes.js (FASE 10, Financeiro, parte 11b, issue #135, 08/12/2026) — a REGRA PURA do FECHAMENTO DO MÊS PELO CONSELHO FISCAL
// (migração 215; as consultas em shared/finFechamentoMesDb.js, a rota FinFechamento). Telas aprovadas: rodada 28, "r28-fechamento" (23/11/2026),
// com o "reabrir" da r27; rodada 37, "r37-relatorio" (08/12/2026).
//
// - A auditoria ao vivo: o Conselho Fiscal confere cada nota logo que ela entra; a nota conferida por 2 dos 3 conselheiros TRAVA. As notas: os
//   repasses aceitos (as entradas de cada congregação) e as entradas, as saídas e os estornos da Geral. Quem lançou não confere a própria nota.
// - A despesa da congregação (#218, a r38 "depois"): entra na fila quando é paga (ou reposta), no mês em que foi paga. Sem a nota, espera: só é
//   conferida quando a nota chegar; se não chegar, não segura o mês, que fecha com advertência. Quem cadastrou, aceitou ou pagou não confere.
// - "Tem um problema", com o motivo: a nota fica com problema e a tesouraria corrige direto (antes de travar); a resposta dela abre uma rodada nova
//   da conferência, com os votos zerados (a trilha guarda os de antes).
// - A nota travada só muda pelo pedido de correção (o valor de uma entrada ou de uma saída da Geral), com a justificativa; o Conselho confere de
//   novo (2 de 3); sem estorno: a própria nota fica corrigida, e a trilha guarda o antes, o depois, o motivo, quem pediu e quem aceitou.
// - O fechamento final: o voto da maioria, depois do fim do mês, com o mês de antes fechado e tudo conferido. Fechado, nada mais entra no mês.
// - A congregação que não fechou o relatório não segura o fechamento (regra 2 de 08/12): o repasse dela vai com o mês seguinte aberto.
// - Reabrir: a maioria do Conselho Fiscal e a autorização do Ministério, com a data; só o último mês fechado. Depois, o Conselho fecha de novo,
//   pelo voto (outra rodada). A diferença da parte da Geral entra no próprio mês reaberto, com o acerto no novo fechamento (regra 1 de 08/12).
// Valores em centavos; dias "AAAA-MM-DD"; meses "AAAA-MM".
const L = require("./finLancamentos");
const RP = require("./finRepasses");

/** quantos conselheiros têm de concordar (a maioria dos 3 titulares) */
const MAIORIA = 2;
const CONSELHEIROS = 3;
/** o 1º mês no sistema novo */
const PRIMEIRO_MES = "2027-01";
const MAX_TEXTO = 300;

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeDoMes = (mes) => MESES[Number(String(mes).slice(5, 7)) - 1] || "";
const mesDe = (dia) => String(dia).slice(0, 7);
/** a linha da despesa na fila: o detalhe que já diz o tipo não o repete ("aluguel do salão"); o que não diz, leva o tipo ("Luz, conta de janeiro") */
function tituloDaDespesa({ congregacao, tipo, detalhe }) {
  const palavras = (t) => ` ${String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  return `${congregacao} · ${palavras(detalhe).includes(palavras(tipo)) ? detalhe : `${tipo}, ${detalhe}`}`;
}
function proximoMes(mes) {
  const a = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7));
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
}
function mesAnterior(mes) {
  const a = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7));
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}
/** o mês acabou: hoje já é do mês seguinte (ou depois) */
const mesAcabou = (mes, hoje) => mesDe(hoje) > mes;
const ehConselheiro = (eu, conselheiros) => conselheiros.some((c) => c.id === eu);
const textoLimpo = (v) => (typeof v === "string" ? v.trim() : "");
function lerTexto(v, vazio, comprido = "O texto passa de 300 letras.") {
  const t = textoLimpo(v);
  if (!t) return { ok: false, mensagem: vazio };
  if (t.length > MAX_TEXTO) return { ok: false, mensagem: comprido };
  return { ok: true, texto: t };
}

/** "18/02/2027" ou "2027-02-18" → "2027-02-18" (null: não é um dia que existe) */
function lerDia(v) {
  const t = textoLimpo(v);
  let a, m, d;
  let x = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  if (x) [d, m, a] = [x[1], x[2], x[3]];
  else if ((x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) [a, m, d] = [x[1], x[2], x[3]];
  else return null;
  const dia = `${a}-${m}-${d}`;
  const dt = new Date(`${dia}T00:00:00Z`);
  return Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== dia ? null : dia;
}

// ---- a nota ----

/** o mês em que a nota é auditada: o movimento, o do dia dele; o repasse, o do fechamento que retratou o relatório dele (retratoMes) ou, ainda
 *  sem retrato, o mês dele ou o seguinte aberto (a congregação que não fechou não segura: a regra 2 de 08/12) */
function mesDaAuditoria(nota, fechados) {
  if (nota.tipo !== "REPASSE") return mesDe(nota.dia);
  if (nota.retratoMes) return nota.retratoMes;
  let m = nota.mes;
  while (fechados.has(m)) m = proximoMes(m);
  return m;
}

/** a situação de uma nota pelos votos da rodada de agora: travada (2 de 3 conferiram), com problema ou em conferência */
function situacaoDaNota({ rodada, votos }) {
  const daRodada = votos.filter((v) => (v.rodada || 1) === rodada);
  const conf = daRodada.filter((v) => v.voto === "CONFERE").sort((a, b) => String(a.em).localeCompare(String(b.em)));
  if (conf.length >= MAIORIA) return { estado: "travada", confere: conf.length, travadaEm: conf[MAIORIA - 1].em, problema: null };
  const p = daRodada.find((v) => v.voto === "PROBLEMA");
  if (p) return { estado: "problema", confere: conf.length, travadaEm: null, problema: { membro: p.membro, motivo: p.motivo, em: p.em } };
  return { estado: "conferencia", confere: conf.length, travadaEm: null, problema: null };
}

/** o conselheiro confere a nota: está certa, ou tem um problema (com o motivo) */
function validarConferencia(d, { nota, eu, conselheiros, mesFechado }) {
  if (!ehConselheiro(eu, conselheiros)) return { ok: false, proibido: true, mensagem: "Só os titulares do Conselho Fiscal conferem as notas." };
  if (mesFechado) return { ok: false, conflito: true, mensagem: "O mês desta nota já foi fechado pelo Conselho Fiscal." };
  if (nota.estado === "travada") return { ok: false, conflito: true, mensagem: "Esta nota já está travada: 2 conselheiros conferiram." };
  if (nota.estado === "problema") return { ok: false, conflito: true, mensagem: "Esta nota está com problema: espera a tesouraria corrigir." };
  if ([].concat(nota.lancadoPor).includes(eu)) return { ok: false, mensagem: "Quem lançou a nota não confere o próprio lançamento." };
  if (nota.votos.some((v) => v.membro === eu)) return { ok: false, conflito: true, mensagem: "Você já conferiu esta nota." };
  if (nota.semNota) return { ok: false, conflito: true, mensagem: "Falta a nota desta despesa: ela só é conferida quando a nota chegar." };
  if (d.voto === "CONFERE") return { ok: true, voto: "CONFERE", motivo: null };
  if (d.voto !== "PROBLEMA") return { ok: false, mensagem: "Diga se a nota está certa ou se tem um problema." };
  const t = lerTexto(d.motivo, "Escreva qual é o problema: a tesouraria corrige antes de travar.", "O problema passa de 300 letras.");
  return t.ok ? { ok: true, voto: "PROBLEMA", motivo: t.texto } : t;
}

/** a tesouraria responde ao problema: o que fez (a nota volta para a conferência) */
function validarResposta(d, { nota, mesFechado }) {
  if (mesFechado) return { ok: false, conflito: true, mensagem: "O mês desta nota já foi fechado pelo Conselho Fiscal." };
  if (nota.estado !== "problema") return { ok: false, conflito: true, mensagem: "Esta nota não está com problema." };
  const t = lerTexto(d.texto, "Escreva o que foi corrigido.", "O que foi corrigido passa de 300 letras.");
  return t.ok ? { ok: true, texto: t.texto } : t;
}

// ---- o pedido de correção ----

/** a tesouraria pede a correção de uma nota travada: o valor certo de uma entrada ou de uma saída da Geral, com a justificativa */
function validarPedidoCorrecao(d, { nota, mesFechado, pendente }) {
  if (mesFechado) return { ok: false, conflito: true, mensagem: "O mês desta nota já foi fechado pelo Conselho Fiscal: só reabrindo." };
  if (nota.estado !== "travada") return { ok: false, conflito: true, mensagem: "A nota ainda não travou: corrija direto, e ela volta para a conferência." };
  if (nota.tipo !== "MOVIMENTO" || !["ENTRADA", "SAIDA"].includes(nota.tipoMovimento)) {
    return { ok: false, mensagem: "Só o valor de uma entrada ou de uma saída da Tesouraria Geral se corrige por pedido." };
  }
  if (nota.estornada) return { ok: false, conflito: true, mensagem: "Esta nota foi estornada: não se corrige." };
  if (pendente) return { ok: false, conflito: true, mensagem: "Esta nota já tem um pedido de correção esperando o Conselho Fiscal." };
  if (d.campo !== "VALOR") return { ok: false, mensagem: "Escolha o que está errado: o valor." };
  const depois = L.lerValor(d.valor);
  if (!depois) return { ok: false, mensagem: "Digite o valor certo, como 1.284,60." };
  if (depois === nota.valor) return { ok: false, mensagem: "O valor certo é igual ao de agora." };
  const t = lerTexto(d.justificativa, "Escreva a justificativa: o Conselho Fiscal confere por ela.", "A justificativa passa de 300 letras.");
  if (!t.ok) return t;
  return { ok: true, antes: nota.valor, depois, diferenca: depois - nota.valor, justificativa: t.texto };
}

/** o conselheiro confere o pedido de correção: aceita, ou não aceita com o motivo */
function validarVotoCorrecao(d, { correcao, eu, conselheiros, votos, mesFechado }) {
  if (!ehConselheiro(eu, conselheiros)) return { ok: false, proibido: true, mensagem: "Só os titulares do Conselho Fiscal conferem o pedido de correção." };
  if (mesFechado) return { ok: false, conflito: true, mensagem: "O mês desta nota já foi fechado pelo Conselho Fiscal." };
  if (correcao.situacao !== "PEDIDA") return { ok: false, conflito: true, mensagem: "Este pedido de correção já foi decidido." };
  if (correcao.pedidaPor === eu) return { ok: false, mensagem: "Quem pediu a correção não confere o próprio pedido." };
  // a mesma barra do conferir: quem lançou a nota não aprova a mudança do valor dela (a mesma pessoa não lança e aprova)
  if ([].concat(correcao.lancadoPor ?? []).includes(eu)) return { ok: false, mensagem: "Quem lançou a nota não confere a correção dela." };
  if (votos.some((v) => v.membro === eu)) return { ok: false, conflito: true, mensagem: "Você já conferiu este pedido." };
  if (d.voto === "ACEITA") return { ok: true, voto: "ACEITA", motivo: null };
  if (d.voto !== "RECUSA") return { ok: false, mensagem: "Diga se aceita a correção ou não." };
  const t = lerTexto(d.motivo, "Escreva por que não aceita a correção.", "O motivo passa de 300 letras.");
  return t.ok ? { ok: true, voto: "RECUSA", motivo: t.texto } : t;
}

/** 2 aceitam: a nota fica corrigida; 2 recusam: fica como está; senão, esperando */
function apurarCorrecao(votos) {
  if (votos.filter((v) => v.voto === "ACEITA").length >= MAIORIA) return "ACEITA";
  if (votos.filter((v) => v.voto === "RECUSA").length >= MAIORIA) return "RECUSADA";
  return "PEDIDA";
}

// ---- o mês ----

/** o estado do mês pelas rodadas do fechamento (a mais nova vale): aberto, fechado ou reaberto (aberto de novo; a próxima rodada é outra) */
function estadoDoMes(rodadas) {
  const r = [...rodadas].sort((a, b) => b.rodada - a.rodada)[0];
  if (!r) return { estado: "aberto", rodada: 1, fechadoEm: null, fechamentoId: null };
  if (r.reabertoEm) return { estado: "reaberto", rodada: r.rodada + 1, fechadoEm: null, fechamentoId: null };
  if (r.fechadoEm) return { estado: "fechado", rodada: r.rodada, fechadoEm: r.fechadoEm, fechamentoId: r.id };
  return { estado: "aberto", rodada: r.rodada, fechadoEm: null, fechamentoId: r.id };
}

const lista = (nomes) => (nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`);
/** a lista do voto final (r28): as notas (só as que contam: a da congregação que não fechou vai com o mês seguinte), os relatórios e os pedidos; a
 *  despesa sem a nota não segura, e vai na linha da advertência (r38) */
function listaDoFechamento({ mes, notas, correcoes, relatorios }) {
  const semNota = notas.filter((n) => n.semNota).length;
  const contam = notas.filter((n) => n.conta !== false && !n.semNota);
  const travadas = contam.filter((n) => n.estado === "travada").length;
  const nome = nomeDoMes(mes);
  const notasOk = travadas === contam.length;
  const itemNotas = !contam.length ? { ok: true, titulo: `As notas de ${nome}`, detalhe: "nenhuma nota no mês" }
    : contam.length === 1 ? { ok: notasOk, titulo: `A nota de ${nome}`, detalhe: notasOk ? "conferida e travada" : "falta conferir" }
    : { ok: notasOk, titulo: `As ${contam.length} notas de ${nome}`, detalhe: notasOk ? "todas conferidas e travadas" : `${travadas} travadas · faltam ${contam.length - travadas}` };
  const faltam = relatorios.faltam || [];
  const atrasados = faltam.length ? ` · ${lista(faltam)} ${faltam.length === 1 ? "atrasado: vai" : "atrasados: vão"} com ${nomeDoMes(proximoMes(mes))}` : "";
  const itemRel = { ok: true, titulo: "Os relatórios de dízimos e ofertas", detalhe: `${relatorios.fechados} de ${relatorios.total}${atrasados}` };
  const esperando = correcoes.filter((c) => c.situacao === "PEDIDA").length;
  const aceitos = correcoes.filter((c) => c.situacao === "ACEITA").length;
  const recusados = correcoes.filter((c) => c.situacao === "RECUSADA").length;
  const itemCorr = !correcoes.length ? { ok: true, titulo: "Os pedidos de correção", detalhe: "nenhum pedido" }
    : esperando ? { ok: false, titulo: correcoes.length === 1 ? "O pedido de correção" : `Os ${correcoes.length} pedidos de correção`, detalhe: `${esperando} esperando o Conselho Fiscal` }
      : { ok: true, titulo: correcoes.length === 1 ? "O pedido de correção" : `Os ${correcoes.length} pedidos de correção`,
        detalhe: `decididos: ${[aceitos ? `${aceitos} aceito${aceitos > 1 ? "s" : ""}` : "", recusados ? `${recusados} não aceito${recusados > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ")}` };
  const itemSemNota = semNota ? [{ ok: true, alerta: true, titulo: semNota === 1 ? "1 despesa sem a nota" : `${semNota} despesas sem a nota`, detalhe: "o mês fecha assim mesmo, com advertência" }] : [];
  return { itens: [itemNotas, itemRel, itemCorr, ...itemSemNota], pronto: itemNotas.ok && itemCorr.ok };
}

/** o voto final do conselheiro: pelo fechamento (com tudo pronto), ou ainda não (com o motivo) */
function validarVotoFechamento(d, { eu, conselheiros, mes, hoje, estado, anteriorFechado, pronto, corrigiuNaReabertura = false }) {
  if (!ehConselheiro(eu, conselheiros)) return { ok: false, proibido: true, mensagem: "Só os titulares do Conselho Fiscal votam o fechamento do mês." };
  if (estado === "fechado") return { ok: false, conflito: true, mensagem: `${nomeDoMes(mes).replace(/^./, (c) => c.toUpperCase())} já foi fechado pelo Conselho Fiscal.` };
  // #159 (o I1 do portão): o voto do novo fechamento é o controle da correção feita no mês reaberto; a mesma pessoa não corrige e aprova
  if (corrigiuNaReabertura) return { ok: false, mensagem: `Você corrigiu folha de ${nomeDoMes(mes)} na reabertura: o novo fechamento é votado pelos outros conselheiros.` };
  if (!mesAcabou(mes, hoje)) return { ok: false, mensagem: `${nomeDoMes(mes).replace(/^./, (c) => c.toUpperCase())} ainda não acabou: o voto final é depois do fim do mês.` };
  if (mes > PRIMEIRO_MES && !anteriorFechado) return { ok: false, mensagem: `Feche ${nomeDoMes(mesAnterior(mes))} antes de ${nomeDoMes(mes)}.` };
  if (d.voto === "FECHAR") {
    if (!pronto) return { ok: false, mensagem: "Ainda falta conferir: o mês só fecha com todas as notas travadas e os pedidos de correção decididos." };
    return { ok: true, voto: "FECHAR", motivo: null };
  }
  if (d.voto !== "AINDA_NAO") return { ok: false, mensagem: "Vote pelo fechamento ou escreva por que ainda não." };
  const t = lerTexto(d.motivo, "Escreva por que ainda não fechar.", "O motivo passa de 300 letras.");
  return t.ok ? { ok: true, voto: "AINDA_NAO", motivo: t.texto } : t;
}
const apurarFechamento = (votos) => votos.filter((v) => v.voto === "FECHAR").length >= MAIORIA;

/** a data da prestação de contas do mês: depois do fim do mês, no máximo um ano depois */
function validarPrestacao(d, { mes }) {
  const dia = lerDia(d.prestacao);
  if (!dia) return { ok: false, mensagem: "Escreva a data da prestação de contas como 18/02/2027." };
  const depois = `${proximoMes(mes)}-01`;
  const limite = `${Number(mes.slice(0, 4)) + 1}${depois.slice(4)}`;
  if (dia < depois || dia > limite) return { ok: false, mensagem: `A prestação de contas de ${nomeDoMes(mes)} é depois do fim do mês.` };
  return { ok: true, dia };
}

/** os relatórios fechados que entram no fechamento do mês: os dele e os atrasados de antes que ainda não entraram em outro fechamento */
const relatoriosDoFechamento = ({ mes, relatorios, jaRetratados }) => relatorios.filter((r) => r.mes <= mes && !jaRetratados.has(r.repasseId));

/** o acerto da reabertura: a diferença da parte da Geral de cada relatório entre o retrato antigo e o novo. Sem diferença, nada; o relatório com
 *  folha corrigida na reabertura (`corrigidos`: "congregacaoId|mes") sai mesmo assim, com a diferença zero: ele foi refeito (#159) */
function acertosDaReabertura(antigo, novo, corrigidos = new Set()) {
  const chave = (x) => `${x.congregacaoId}|${x.mes}`;
  const antes = new Map(antigo.map((x) => [chave(x), x.parteGeral]));
  return novo.filter((x) => antes.has(chave(x)) && (antes.get(chave(x)) !== x.parteGeral || corrigidos.has(chave(x))))
    .map((x) => ({ congregacaoId: x.congregacaoId, mes: x.mes, antes: antes.get(chave(x)), depois: x.parteGeral, diferenca: x.parteGeral - antes.get(chave(x)) }));
}

// ---- o mês reaberto (#159, 16/12/2026) ----

/** a folha que já foi num repasse aceito: o recibo dado não muda, e ela só se corrige pela Tesouraria Geral com o mês em que o relatório dela entrou
 *  (`retrato`: { mes, estado } do fechamento que o retratou; null: ainda sem fechamento) reaberto pelo Conselho Fiscal */
function corrigirFolhaDoRepasse({ geral, folha, retrato, aceito = true }) {
  if (!geral) return { ok: false, mensagem: `A folha ${folha} já foi num repasse à Tesouraria Geral: ela não se corrige mais por aqui.` };
  // o M6 do portão: o repasse só mandado (`aceito` false) ainda espera a conferência da Geral
  if (!aceito) return { ok: false, mensagem: `A folha ${folha} está num repasse que ainda espera o aceite da Tesouraria Geral: confira no aceite; depois, ela só se corrige com o mês reaberto pelo Conselho Fiscal.` };
  if (!retrato || retrato.estado !== "reaberto") return { ok: false, mensagem: `A folha ${folha} já foi num repasse aceito: ela só se corrige com o mês reaberto pelo Conselho Fiscal.` };
  return { ok: true, mes: retrato.mes };
}

/** o resto do I1 (a reconferência de 16/12/2026): a correção de uma folha no mês reaberto zera os votos já dados no novo fechamento dele (todos
 *  votam de novo, vendo a correção). A frase que vai depois de "Folha N corrigida." (n: quantos votos foram zerados; nenhum, nada) */
function avisoDosVotosZerados(mes, n) {
  if (!n) return "";
  const nome = nomeDoMes(mes);
  return n === 1 ? ` O voto já dado no novo fechamento de ${nome} foi zerado: o Conselho Fiscal vota de novo, vendo a correção.`
    : ` Os ${n} votos já dados no novo fechamento de ${nome} foram zerados: o Conselho Fiscal vota de novo, vendo a correção.`;
}

/** o relatório refeito pelas folhas no novo fechamento: a mesma conta do último repasse (finRepasses.fechamento: o líquido e os 60% da Geral). O que
 *  saiu do mês antes de dividir continua (#217); se o mês refeito ficou menor que isso, vai só até o arrecadado, e a `volta` espera o próximo repasse */
function relatorioRefeito({ dizimos, ofertaCulto, ofertaVoluntaria, despesas }) {
  const arrecadado = dizimos + ofertaCulto + ofertaVoluntaria, cabem = Math.min(despesas, arrecadado);
  return { dizimos, ofertaCulto, ofertaVoluntaria, ...RP.fechamento({ arrecadado, despesas: cabem }), volta: despesas - cabem };
}

/** "Refeito em 20/02/2027, depois da reabertura" (o dia do novo fechamento, "AAAA-MM-DD") */
const marcaRefeito = (dia) => `Refeito em ${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}, depois da reabertura`;

// ---- a reabertura ----

/** o conselheiro pede a reabertura do último mês fechado, com o motivo */
function validarPedidoReabertura(d, { eu, conselheiros, estado, ultimoFechado, pendente }) {
  if (!ehConselheiro(eu, conselheiros)) return { ok: false, proibido: true, mensagem: "Só os titulares do Conselho Fiscal pedem a reabertura de um mês." };
  if (estado !== "fechado") return { ok: false, conflito: true, mensagem: "Este mês não está fechado." };
  if (pendente) return { ok: false, conflito: true, mensagem: "Este mês já tem um pedido de reabertura esperando." };
  if (!ultimoFechado) return { ok: false, mensagem: "Só o último mês fechado se reabre." };
  const t = lerTexto(d.motivo, "Escreva o motivo da reabertura.", "O motivo passa de 300 letras.");
  return t.ok ? { ok: true, motivo: t.texto } : t;
}

/** o voto da reabertura: reabrir ou não */
function validarVotoReabertura(d, { eu, conselheiros, reabertura, votos }) {
  if (!ehConselheiro(eu, conselheiros)) return { ok: false, proibido: true, mensagem: "Só os titulares do Conselho Fiscal votam a reabertura." };
  if (reabertura.situacao !== "PEDIDA") return { ok: false, conflito: true, mensagem: "Este pedido de reabertura já foi decidido." };
  if (votos.some((v) => v.membro === eu)) return { ok: false, conflito: true, mensagem: "Você já votou a reabertura." };
  if (d.voto === "REABRIR" || d.voto === "NAO") return { ok: true, voto: d.voto };
  return { ok: false, mensagem: "Vote pela reabertura ou por não reabrir." };
}

/** a autorização do Ministério: a data da reunião, entre o dia do fechamento e hoje (a ata, opcional, vem à parte) */
function validarMinisterio(d, { eu, conselheiros, hoje, fechadoNoDia, reabertura }) {
  if (!ehConselheiro(eu, conselheiros)) return { ok: false, proibido: true, mensagem: "Quem registra a autorização do Ministério é o Conselho Fiscal." };
  if (reabertura.situacao !== "PEDIDA") return { ok: false, conflito: true, mensagem: "Este pedido de reabertura já foi decidido." };
  if (reabertura.ministerio) return { ok: false, conflito: true, mensagem: "A autorização do Ministério já foi registrada." };
  const data = lerDia(d.data);
  if (!data) return { ok: false, mensagem: "Escreva a data da reunião do Ministério como 15/12/2026." };
  if (data > hoje) return { ok: false, mensagem: "A reunião do Ministério não pode ser depois de hoje." };
  if (data < fechadoNoDia) return { ok: false, mensagem: "A reunião do Ministério é depois do fechamento do mês." };
  return { ok: true, data };
}

/** com a maioria pela reabertura e a autorização do Ministério, o mês reabre; com a maioria contra, o pedido é negado */
function apurarReabertura({ votos, ministerio }) {
  if (votos.filter((v) => v.voto === "NAO").length >= MAIORIA) return "NEGADA";
  if (votos.filter((v) => v.voto === "REABRIR").length >= MAIORIA && ministerio) return "REABERTA";
  return "PEDIDA";
}

module.exports = {
  MAIORIA, CONSELHEIROS, PRIMEIRO_MES, nomeDoMes, mesDe, proximoMes, mesAnterior, mesAcabou, lerDia,
  tituloDaDespesa, mesDaAuditoria, situacaoDaNota, validarConferencia, validarResposta,
  validarPedidoCorrecao, validarVotoCorrecao, apurarCorrecao,
  estadoDoMes, listaDoFechamento, validarVotoFechamento, apurarFechamento, validarPrestacao, relatoriosDoFechamento, acertosDaReabertura,
  corrigirFolhaDoRepasse, avisoDosVotosZerados, relatorioRefeito, marcaRefeito,
  validarPedidoReabertura, validarVotoReabertura, validarMinisterio, apurarReabertura
};
