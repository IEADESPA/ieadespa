// shared/finLancamentos.js (FASE 10, Financeiro, incremento 3, 26/11/2026) — a REGRA PURA de LANÇAR DÍZIMOS E OFERTAS (migração 204). As
// consultas estão em shared/finLancamentosDb.js. Tela aprovada: rodada 24, "r24-lancamento", opção 1 (a planilha, a linha de lançar, o celular e
// a área), sem "marcada em novembro" (a resposta dele de 22/11 e a decisão de 26/11).
//
// - Cada folha do bloco é uma linha, na ordem do papel. Ao lançar só existem "Este mês" e "Mês posterior"; ninguém marca "mês anterior".
// - A folha marcada "mês posterior" soma no mês seguinte: no mês em que foi entregue fica só com a linha "referente ao mês posterior" (sem nome e
//   sem valor); a planilha do mês seguinte começa nela, com o nome e o valor obrigatórios. As que somaram no mês anterior vêm com a tarja
//   "referente ao mês anterior", sozinhas, e ninguém digita nada.
// - O dia do lançamento: o mês de agora ou o anterior, nunca depois de hoje; o anterior só enquanto a congregação não mandou aquele relatório.
// - O dinheiro anda em centavos inteiros (nada de número quebrado); o banco guarda DECIMAL(14,2).

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
// tabelas de escolhas sem protótipo: só vale o que está nelas (o texto que vem da tela nunca acha uma propriedade que todo objeto tem)
const TIPOS = Object.freeze({ __proto__: null, DIZIMO: "Dízimo", OFERTA_CULTO: "Oferta de culto", OFERTA_VOLUNTARIA: "Oferta voluntária" });
const FORMAS = Object.freeze({ __proto__: null, PIX: "Pix", ESPECIE: "Espécie" });
const REFERENTES = ["ESTE_MES", "MES_POSTERIOR"];
const MAX_CENTAVOS = 9999999999;   // R$ 99.999.999,99: muito acima de qualquer folha, e cabe com folga no DECIMAL(14,2)
const MAX_NOME = 120;
const MAX_MOTIVO = 300;
const MAX_ID = 2147483647;        // o INT do banco: o número do membro maior que isso nunca chega ao SQL (o CAST daria erro 500)
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const VALOR_TEXTO = /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/;

const milhar = (x) => Number(x).toLocaleString("pt-BR");
const tem = (v) => v !== undefined && v !== null && v !== "";

// ---- o dinheiro ----

/** o valor digitado ("250,00", "1.454,00", "R$ 486,50" ou um número com até 2 casas) em centavos; null quando não vale (zero, negativo, lixo) */
function lerValor(v) {
  let centavos = null;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return null;
    const c = Math.round(v * 100);
    if (Math.abs(v * 100 - c) > 1e-6) return null;
    centavos = c;
  } else if (typeof v === "string") {
    const t = v.trim().replace(/^R\$\s*/, "");
    if (!VALOR_TEXTO.test(t)) return null;
    const [inteiro, frac = ""] = t.split(",");
    centavos = Number(inteiro.replace(/\./g, "")) * 100 + Number(frac.padEnd(2, "0"));
  } else return null;
  return centavos > 0 && centavos <= MAX_CENTAVOS ? centavos : null;
}
/** centavos → o sinal ("-" ou ""), os reais e os 2 algarismos dos centavos, com a conta no valor SEM sinal (o C1 do portão de 10/12/2026: com o
 *  negativo, o resto da divisão também é negativo e −245050 virava "-2450.-50", que o driver grava como −2.450,00) */
function partes(c) {
  const v = Math.abs(c);
  return { sinal: c < 0 ? "-" : "", inteiro: Math.trunc(v / 100), centavos: String(v % 100).padStart(2, "0") };
}
/** centavos → o texto que o DECIMAL do banco recebe ("1454.00", "-2450.50"), sem passar por número quebrado */
const decimalDoBanco = (c) => { const p = partes(c); return `${p.sinal}${p.inteiro}.${p.centavos}`; };
/** o DECIMAL que o banco devolve (número ou texto) → centavos */
const centavosDoBanco = (v) => (v === null || v === undefined ? null : Math.round(Number(v) * 100));
/** centavos → como a tela mostra ("1.454,00", "-2.450,50") */
const reais = (c) => { const p = partes(c); return `${p.sinal}${milhar(p.inteiro)},${p.centavos}`; };

// ---- o mês ----

/** o dia 1 do mês da data ("2026-12-02" → "2026-12-01") */
const mesDe = (dia) => `${dia.slice(0, 7)}-01`;
function mesSomado(mes, n) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}
const mesSeguinte = (mes) => mesSomado(mes, 1);
const mesAnterior = (mes) => mesSomado(mes, -1);
/** o mês em que a folha soma: o do dia ("Este mês") ou o seguinte ("Mês posterior") */
const mesSoma = (dia, referente) => (referente === "MES_POSTERIOR" ? mesSeguinte(mesDe(dia)) : mesDe(dia));
const nomeDoMes = (mes) => MESES[Number(mes.slice(5, 7)) - 1];

function dataValida(s) {
  if (typeof s !== "string" || !DATA.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// ---- a virada: o sistema começa em 01/01/2027, com os saldos de abertura de 31/12/2026 (shared/finAbertura.js) ----

/** o dia em que o saldo de abertura entra no extrato e o sistema começa (o 1º do ano novo) */
const DIA_DA_ABERTURA = "2027-01-01";
const NO_SALDO_DE_ABERTURA = "O que é de 2026 não se lança aqui: lance a partir de 01/01/2027.";
/** o dia é de 2026, que já está no saldo de abertura? Na PRODUÇÃO, sempre: também em dezembro de 2026 (o código chega antes da virada e o de 2026
 *  entraria duas vezes, no extrato e no saldo de abertura). Na HOMOLOGAÇÃO (o banco "homolog", shared/ambiente.js), antes da virada o de 2026 vale,
 *  para ele testar em dezembro; depois dela, a mesma regra. Uma regra só para o livro dos departamentos (o I1 do portão de 03/12/2026), o lançar, o
 *  Pix do membro e o repasse (o F1 do portão de 10/12/2026). */
const jaNoSaldoDeAbertura = (dia, hoje, { homologacao = false } = {}) => dia < DIA_DA_ABERTURA && (!homologacao || hoje >= DIA_DA_ABERTURA);
/** o dia em que se começa a lançar, quando ainda não chegou (#187): se hoje mesmo não vale (na PRODUÇÃO antes da virada), a virada; senão null.
 *  A planilha manda à tela, que avisa antes da digitação sem adivinhar o ambiente */
const lancaAPartirDe = (hoje, { homologacao = false } = {}) => (jaNoSaldoDeAbertura(hoje, hoje, { homologacao }) ? DIA_DA_ABERTURA : null);
/** o 1º mês que ainda se lança (`desde`: o mais antigo sem o relatório, o anterior ou o de agora) sem voltar ao que já está no saldo de abertura
 *  (#202): em janeiro de 2027 o anterior é dezembro de 2026, que o salvar recusa; a planilha começa na virada (o "Dia do lançamento" não deixa
 *  escolher dia de 2026, e a planilha de dezembro abre só para consulta) */
const lancaDesdeNaVirada = (desde, hoje, { homologacao = false } = {}) => (jaNoSaldoDeAbertura(desde, hoje, { homologacao }) ? DIA_DA_ABERTURA : desde);

/** o dia do lançamento (sem dia = hoje): o mês de agora ou o anterior, nunca depois de hoje, nunca de 2026 (a virada); o anterior só se aquele
 *  relatório não foi mandado */
function diaDoLancamento(dia, hoje, mandouOAnterior, abertoDesde = null, { homologacao = false } = {}) {
  const d = tem(dia) ? dia : hoje;
  if (!dataValida(d)) return { ok: false, mensagem: "Confira o dia do lançamento." };
  if (d > hoje) return { ok: false, mensagem: "Depois de hoje: confira a data." };
  if (jaNoSaldoDeAbertura(d, hoje, { homologacao })) return { ok: false, mensagem: NO_SALDO_DE_ABERTURA };
  const agora = mesDe(hoje), antes = mesAnterior(agora), mes = mesDe(d);
  // "todo mês tem de vir" (o I3 do portão de 03/12/2026): o mês mais antigo ainda sem o relatório, antes do anterior, continua recebendo
  // lançamento (o servidor recusa depois o mês que já tem o relatório)
  if (abertoDesde && abertoDesde < antes) {
    if (mes < abertoDesde) return { ok: false, mensagem: `Só se lança de ${nomeDoMes(abertoDesde)} (o relatório ainda não foi mandado) ao mês de agora.` };
    return { ok: true, dia: d, mes };
  }
  if (mes !== agora && mes !== antes) return { ok: false, mensagem: `Só se lança no mês de agora ou no anterior (${nomeDoMes(antes)}).` };
  if (mes === antes && mandouOAnterior) return { ok: false, mensagem: `O relatório de ${nomeDoMes(antes)} já foi mandado: lance em ${nomeDoMes(agora)}.` };
  return { ok: true, dia: d, mes };
}

/** o mês mais antigo ainda sem o relatório, do 1º movimento da congregação (`inicio`) até o mês anterior ao de agora; null quando todos foram
 * mandados (ou a congregação começou no mês de agora). "Todo mês tem de vir": o mês sem movimento depois do começo também (o relatório zerado). */
function primeiroMesAberto({ hoje, inicio, fechados }) {
  const agora = mesDe(hoje);
  if (!inicio || inicio >= agora) return null;
  const f = new Set(fechados);
  for (let m = inicio; m < agora; m = mesSeguinte(m)) if (!f.has(m)) return m;
  return null;
}

/** "a 70.052" / "as 70.052 e 70.053": as folhas, por extenso */
const folhasTexto = (folhas) => {
  const n = folhas.map(milhar);
  return n.length === 1 ? n[0] : `${n.slice(0, -1).join(", ")} e ${n[n.length - 1]}`;
};
/** a planilha do mês sem as folhas que vieram marcadas "mês posterior" (o mês começa nelas; o nome e o valor são obrigatórios: a regra de 20/11) */
function recusaDasMarcadas(folhas, mes) {
  const um = folhas.length === 1;
  return `${um ? "A" : "As"} ${folhasTexto(folhas)}, ${um ? "marcada" : "marcadas"} “mês posterior” em ${nomeDoMes(mesAnterior(mes))}, ${um ? "vem" : "vêm"} primeiro: o nome e o valor são obrigatórios.`;
}
/** o último repasse do mês com uma folha marcada ainda sem o nome e o valor (o I1 do portão de 03/12/2026: ela ficaria presa) */
function recusaDoUltimoComMarcadas(folhas, mes) {
  const um = folhas.length === 1;
  return `Antes do último repasse de ${nomeDoMes(mes)}, preencha o nome e o valor ${um ? "da" : "das"} ${folhasTexto(folhas)} (${um ? "marcada" : "marcadas"} “mês posterior” em ${nomeDoMes(mesAnterior(mes))}).`;
}

/** o mês pedido pela tela ("2026-11"; vazio = o de agora) → "2026-11-01"; null quando não vale (lixo, mês que não existe, depois de agora) */
function mesDaTela(v, hoje) {
  const agora = mesDe(hoje);
  if (!tem(v)) return agora;
  if (typeof v !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) return null;
  const mes = `${v}-01`;
  return mes >= "2020-01-01" && mes <= agora ? mes : null;
}

/** o último dia do mês ("2026-11-01" → "2026-11-30"): o dia que a tela propõe para lançar no mês anterior */
const ultimoDia = (mes) => new Date(Date.parse(`${mesSeguinte(mes)}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);

// ---- a linha ----

/** quem deu: o membro do cadastro ({ membroId }) ou o nome digitado ({ nome }), nunca os dois; nada = sem nome */
function lerPessoa(p) {
  if (!tem(p)) return { ok: true, membroId: null, nome: null };
  if (typeof p !== "object" || Array.isArray(p)) return { ok: false, mensagem: "quem deu não confere." };
  if (tem(p.nome) && typeof p.nome !== "string") return { ok: false, mensagem: "quem deu não confere." };
  const nome = tem(p.nome) ? p.nome.trim().replace(/\s+/g, " ") : "";
  const comId = tem(p.membroId);
  if (comId && nome) return { ok: false, mensagem: "escolha o membro do cadastro ou digite o nome, não os dois." };
  if (comId) return Number.isInteger(p.membroId) && p.membroId > 0 && p.membroId <= MAX_ID ? { ok: true, membroId: p.membroId, nome: null } : { ok: false, mensagem: "o membro escolhido não confere." };
  if (nome.length > MAX_NOME) return { ok: false, mensagem: `o nome tem no máximo ${MAX_NOME} letras.` };
  return { ok: true, membroId: null, nome: nome || null };
}

/** os campos preenchidos (tipo, forma, valor, voluntária e quem deu) de uma linha "este mês", da folha que se preenche ou da correção */
function lerCampos(l, preencher) {
  if (!TIPOS[l.tipo]) return { ok: false, mensagem: "escolha o tipo (dízimo, oferta de culto ou oferta voluntária)." };
  if (!FORMAS[l.forma]) return { ok: false, mensagem: "escolha a forma (Pix ou espécie)." };
  const valor = lerValor(l.valor);
  if (valor === null) return { ok: false, mensagem: "informe o valor." };
  let voluntaria = null;
  if (tem(l.voluntaria)) {
    if (l.tipo !== "DIZIMO") return { ok: false, mensagem: "a oferta voluntária junto só vai com o dízimo." };
    voluntaria = lerValor(l.voluntaria);
    if (voluntaria === null) return { ok: false, mensagem: "o valor da oferta voluntária não confere." };
  }
  const p = lerPessoa(l.pessoa);
  if (!p.ok) return p;
  const semNome = !p.membroId && !p.nome;
  if (semNome && preencher) return { ok: false, mensagem: "informe quem deu (a folha veio marcada do mês anterior)." };
  if (semNome && l.tipo === "DIZIMO") return { ok: false, mensagem: "o dízimo precisa de quem deu (do cadastro ou o nome digitado)." };
  return { ok: true, campos: { tipo: l.tipo, forma: l.forma, valor, voluntaria, membroId: p.membroId, nome: p.nome } };
}

/**
 * Confere uma linha da planilha. { preencher: true } é a folha que veio marcada "mês posterior" do mês anterior: o "Referente a" já está decidido
 * e o nome e o valor são obrigatórios. Devolve a linha limpa (valores em centavos) ou a mensagem com o número da folha.
 */
function validarLinha(l, { preencher = false } = {}) {
  if (!l || typeof l !== "object" || !Number.isInteger(l.folha) || l.folha <= 0) return { ok: false, mensagem: "Confira o número da folha." };
  const pre = `Folha ${milhar(l.folha)}: `;
  const erro = (m) => ({ ok: false, mensagem: pre + m });
  const vazia = { tipo: null, forma: null, valor: null, voluntaria: null, membroId: null, nome: null };
  if (!preencher && !REFERENTES.includes(l.referente)) return erro("escolha “Este mês” ou “Mês posterior”.");
  if (!preencher && l.referente === "MES_POSTERIOR") {
    const algo = tem(l.tipo) || tem(l.forma) || tem(l.valor) || tem(l.voluntaria) || (tem(l.pessoa) && (tem(l.pessoa.membroId) || tem(l.pessoa.nome)));
    if (algo) return erro("a folha do mês posterior fica sem nome e sem valor; eles entram na planilha do mês seguinte.");
    return { ok: true, linha: { folha: l.folha, referente: "MES_POSTERIOR", ...vazia } };
  }
  const c = lerCampos(l, preencher);
  if (!c.ok) return erro(c.mensagem);
  return { ok: true, linha: { folha: l.folha, referente: preencher ? "MES_POSTERIOR" : "ESTE_MES", ...c.campos } };
}

// A decisão 4 corrigida (26/11/2026): a cancelada, a arrancada e a inexistente se marcam na própria planilha, com o motivo; a aba Folhas continua
// marcando também, e as duas gravam pela mesma regra do servidor (finBlocosDb.marcarExcecaoNaTransacao: o mesmo histórico e o mesmo desfazer da
// r30). A extraviada fica só na aba Folhas. O motivo é a observação da folha (a mesma coluna, até 300 letras).
const EXCECOES_NA_PLANILHA = Object.freeze({ __proto__: null, cancelada: "CANCELADA", arrancada: "ARRANCADA", inexistente: "INEXISTENTE" });
const MAX_OBSERVACAO = 300;

/** a linha da planilha que marca a folha: { folha, excecao: { oQueAconteceu, observacao } } → { folha, destino, observacao } */
function excecaoNaPlanilha(l) {
  if (!l || typeof l !== "object" || !Number.isInteger(l.folha) || l.folha <= 0) return { ok: false, mensagem: "Confira o número da folha." };
  const erro = (m) => ({ ok: false, mensagem: `Folha ${milhar(l.folha)}: ${m}` });
  const e = l.excecao;
  const escolha = "escolha o que aconteceu: cancelada, arrancada ou inexistente.";
  if (!e || typeof e !== "object" || Array.isArray(e)) return erro(escolha);
  if (tem(l.referente) || tem(l.tipo) || tem(l.forma) || tem(l.valor) || tem(l.voluntaria) || tem(l.pessoa)) {
    return erro("a folha marcada fica sem tipo, sem valor e sem quem deu.");
  }
  const o = typeof e.oQueAconteceu === "string" ? e.oQueAconteceu.trim().toLowerCase() : "";
  if (o === "extraviada") return erro("a extraviada se marca na aba Folhas do bloco.");
  const destino = EXCECOES_NA_PLANILHA[o];
  if (!destino) return erro(escolha);
  const observacao = typeof e.observacao === "string" ? e.observacao.trim() : "";
  if (!observacao) return erro("escreva o motivo (o que aconteceu com a folha).");
  if (observacao.length > MAX_OBSERVACAO) return erro(`o motivo tem no máximo ${MAX_OBSERVACAO} letras.`);
  return { ok: true, excecao: { folha: l.folha, destino, observacao } };
}

/** a correção (a regra da r27: a linha muda e a trilha guarda o antes, o depois, o motivo e quem): os campos novos e o motivo, obrigatório */
function validarCorrecao(d) {
  if (!d || typeof d !== "object") return { ok: false, mensagem: "Confira a correção." };
  const motivo = typeof d.motivo === "string" ? d.motivo.trim().replace(/\s+/g, " ") : "";
  if (!motivo) return { ok: false, mensagem: "Escreva o motivo da correção." };
  if (motivo.length > MAX_MOTIVO) return { ok: false, mensagem: `O motivo tem no máximo ${MAX_MOTIVO} letras.` };
  const c = lerCampos(d, false);
  if (!c.ok) return { ok: false, mensagem: c.mensagem.charAt(0).toUpperCase() + c.mensagem.slice(1) };
  return { ok: true, campos: c.campos, motivo };
}

/** o que mudou entre o lançamento de agora e a correção (só os campos que a correção alcança); vazio = nada mudou */
function mudancas(antes, depois) {
  return ["tipo", "forma", "valor", "voluntaria", "membroId", "nome"].filter((k) => (antes[k] ?? null) !== (depois[k] ?? null));
}

// ---- a planilha do mês ----

const comparado = (m, mes) => (m < mes ? "antes" : m === mes ? "mes" : "depois");

/** #316 (o I1 do portão): o bloco em que se lança, entre os que têm recibo em branco: o que a tesouraria escolheu (`escolhido`: o primeiro recibo dele);
 *  senão, o usado por último pela congregação (`uso`: o lançamento mais novo nele); sem uso, o de menor número. `blocos` na ordem dos recibos. */
const blocoDeAgora = (blocos, escolhido = null) => blocos.find((b) => b.blocoDe === escolhido)
  || blocos.reduce((a, b) => (!a || b.uso > a.uso ? b : a), null);

/**
 * A planilha de um mês de uma congregação.
 * - faixas: as folhas de cada entrega à congregação (uma por saída do livro): { blocoId, bloco, de, ate, saidaId, aberta }; a fechada pela
 *   devolução parcial vai até a folha antes da primeira em branco.
 * - lancamentos: { folha, dia, referente, mesSoma, tipo, forma, valor (centavos), voluntaria, ... }; excecoes: { folha, destino, observacao, dia };
 *   lancadasSemDados: as folhas lançadas antes da migração 204, sem o lançamento (a semeadura e os roteiros antigos).
 * Em cada faixa, as linhas vão da primeira à última folha que importa para o mês (o que soma nele, o que foi entregue nele, a exceção marcada
 * nele, a folha sem destino que ficou para trás); as do meio que não importam vêm com a tarja (anterior, posterior) para a sequência do papel.
 * A folha sem destino ("pendente") de uma entrega que já voltou vem com `voltou` (#211): ainda se lança, mas o bloco não está mais com a congregação.
 * `blocos`: as entregas em curso com folha em branco, cada uma com a próxima (a primeira livre depois da última usada); a `proxima` da planilha é a
 * do bloco de agora (blocoDeAgora).
 */
function montarPlanilha({ faixas, lancamentos, excecoes, lancadasSemDados, mes, escolhido = null }) {
  const porFolha = new Map();
  for (const f of lancadasSemDados) porFolha.set(f, { natureza: "antiga" });
  for (const x of excecoes) porFolha.set(x.folha, { natureza: "excecao", ...x });
  for (const l of lancamentos) porFolha.set(l.folha, { natureza: "lancamento", ...l });
  const ordenadas = [...faixas].sort((a, b) => a.de - b.de);
  const ultimaUsada = (fx) => { let u = fx.de - 1; for (let f = fx.de; f <= fx.ate; f++) if (porFolha.has(f)) u = f; return u; };

  const blocos = ordenadas.filter((x) => x.aberta).map((fx) => ({ ...fx, uso: fx.uso || 0, folha: ultimaUsada(fx) + 1 })).filter((x) => x.folha <= x.ate);
  const agora = blocoDeAgora(blocos, escolhido);
  const proxima = agora ? { folha: agora.folha, blocoId: agora.blocoId, bloco: agora.bloco, saidaId: agora.saidaId } : null;

  const importa = (f, fx, u) => {
    const x = porFolha.get(f);
    if (!x) return !fx.aberta || f < u;                         // a folha sem destino que ficou para trás (ou de entrega que já voltou)
    if (x.natureza === "lancamento") return x.mesSoma === mes || mesDe(x.dia) === mes;
    if (x.natureza === "excecao") return !!x.dia && mesDe(x.dia) === mes;
    return false;
  };
  const linhas = [];
  for (const fx of ordenadas) {
    const u = ultimaUsada(fx);
    let de = null, ate = null;
    for (let f = fx.de; f <= fx.ate; f++) if (importa(f, fx, u)) { if (de === null) de = f; ate = f; }
    if (de === null) continue;
    for (let f = de; f <= ate; f++) {
      const x = porFolha.get(f), base = { folha: f, blocoId: fx.blocoId, bloco: fx.bloco, saidaId: fx.saidaId };
      if (!x) linhas.push({ ...base, situacao: "pendente", ...(fx.aberta ? {} : { voltou: true }) });
      else if (x.natureza === "antiga") linhas.push({ ...base, situacao: "anterior", mesSoma: null });
      else if (x.natureza === "excecao") linhas.push({ ...base, situacao: "excecao", destino: x.destino, observacao: x.observacao ?? null, dia: x.dia ?? null });
      else {
        const { natureza, ...l } = x;
        const posterior = l.referente === "MES_POSTERIOR";
        let situacao;
        if (l.mesSoma === mes) situacao = posterior && l.valor === null ? "preencher" : "lancada";
        else if (l.mesSoma > mes) situacao = posterior ? "posterior" : "depois";
        else situacao = "anterior";
        linhas.push({ ...l, ...base, situacao, veioDoMesAnterior: posterior && l.mesSoma === mes });
      }
    }
  }
  const marcadasNoAnterior = lancamentos.filter((l) => l.referente === "MES_POSTERIOR" && l.mesSoma === mes).map((l) => l.folha).sort((a, b) => a - b);
  return { mes, comeca: linhas.length ? linhas[0].folha : proxima ? proxima.folha : null, proxima, blocos, linhas, marcadasNoAnterior };
}

/** os totais do mês (o que soma nele, em centavos): os quadros da planilha; "adiantado" é o que entrou no mês anterior marcado "mês posterior" */
function totaisDoMes(lancamentos, mes) {
  const t = { dizimos: 0, ofertaCulto: 0, ofertaVoluntaria: 0, voluntariasJunto: 0, voluntariasSozinhas: 0, total: 0, pix: 0, especie: 0, adiantado: 0, folhas: 0 };
  for (const l of lancamentos) {
    if (l.mesSoma !== mes || l.valor === null || l.valor === undefined) continue;
    const vol = l.voluntaria || 0, soma = l.valor + vol;
    if (l.tipo === "DIZIMO") t.dizimos += l.valor;
    else if (l.tipo === "OFERTA_CULTO") t.ofertaCulto += l.valor;
    else if (l.tipo === "OFERTA_VOLUNTARIA") { t.ofertaVoluntaria += l.valor; t.voluntariasSozinhas++; }
    if (vol) { t.ofertaVoluntaria += vol; t.voluntariasJunto++; }
    if (l.forma === "PIX") t.pix += soma; else t.especie += soma;
    if (l.referente === "MES_POSTERIOR") t.adiantado += soma;
    t.total += soma;
    t.folhas++;
  }
  return t;
}

/** as posições do bloco por extenso, como a legenda do desenho: [1..10, 13, 14] → "1ª a 10ª, 13ª e 14ª" */
function posicoesEmTexto(lista) {
  const p = [...lista].sort((a, b) => a - b), itens = [];
  for (let i = 0; i < p.length;) {
    let j = i;
    while (j + 1 < p.length && p[j + 1] === p[j] + 1) j++;
    if (j - i >= 2) itens.push(`${p[i]}ª a ${p[j]}ª`); else for (let k = i; k <= j; k++) itens.push(`${p[k]}ª`);
    i = j + 1;
  }
  return itens.length <= 1 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

/**
 * A tira do bloco (os 50 quadradinhos do desenho) vista de um mês: cada posição "antes" (somou num mês anterior), "posterior" (marcada "mês
 * posterior" e ainda não somou num mês que passou), "mes", "depois" (só na planilha de um mês que passou), "proxima" ou "livre" (a folha sem
 * destino, também a que ficou para trás). Com a legenda escrita. #316: antes do `comecaEm`, as usadas "antes-do-sistema".
 */
function tiraDoBloco({ bloco, lancamentos, excecoes, lancadasSemDados, proxima, mes, comecaEm = Infinity }) {
  const estado = new Map(), mesDoAntes = new Map();
  for (const f of lancadasSemDados) { estado.set(f, "antes"); mesDoAntes.set(f, null); }
  for (const x of excecoes) if (x.dia) { const e = comparado(mesDe(x.dia), mes); estado.set(x.folha, e); if (e === "antes") mesDoAntes.set(x.folha, mesDe(x.dia)); }
  for (const l of lancamentos) {
    const e = l.referente === "MES_POSTERIOR" && l.mesSoma >= mes ? "posterior" : comparado(l.mesSoma, mes);
    estado.set(l.folha, e);
    if (e === "antes") mesDoAntes.set(l.folha, l.mesSoma);
  }
  const usadaAntes = (f) => Number.isFinite(comecaEm) && f < comecaEm;
  const posicoes = [], grupos = { "antes-do-sistema": [], antes: [], posterior: [], mes: [], depois: [] };
  for (let f = bloco.primeiraFolha; f <= bloco.ultimaFolha; f++) {
    const e = proxima && proxima.folha === f ? "proxima" : estado.get(f) || (usadaAntes(f) ? "antes-do-sistema" : "livre");
    posicoes.push(e);
    if (grupos[e]) grupos[e].push(f - bloco.primeiraFolha + 1);
  }
  const legenda = [];
  if (grupos["antes-do-sistema"].length) legenda.push({ estado: "antes-do-sistema", texto: `usados antes do sistema: ${posicoesEmTexto(grupos["antes-do-sistema"])}` });
  if (grupos.antes.length) {
    const anterior = mesAnterior(mes);
    const todosNoAnterior = [...mesDoAntes.entries()].filter(([f]) => estado.get(f) === "antes" && f >= bloco.primeiraFolha && f <= bloco.ultimaFolha).every(([, m]) => m === anterior);
    legenda.push({ estado: "antes", texto: `${todosNoAnterior ? nomeDoMes(anterior) : `antes de ${nomeDoMes(mes)}`}: ${posicoesEmTexto(grupos.antes)}` });
  }
  if (grupos.posterior.length) legenda.push({ estado: "posterior", texto: `mês posterior: ${posicoesEmTexto(grupos.posterior)}` });
  if (grupos.mes.length) {
    const m = grupos.mes, posProxima = proxima ? proxima.folha - bloco.primeiraFolha + 1 : null;
    const corrida = m[m.length - 1] - m[0] + 1 === m.length && (posProxima === null || posProxima === m[m.length - 1] + 1 || posProxima < 1 || posProxima > posicoes.length);
    legenda.push({ estado: "mes", texto: `${nomeDoMes(mes)}: ${corrida && m.length > 1 ? `da ${m[0]}ª` : posicoesEmTexto(m)}` });
  }
  if (grupos.depois.length) legenda.push({ estado: "depois", texto: `depois de ${nomeDoMes(mes)}: ${posicoesEmTexto(grupos.depois)}` });
  if (posicoes.includes("proxima")) legenda.push({ estado: "proxima", texto: `a próxima: ${milhar(proxima.folha)}` });
  // na ordem do papel: cada grupo pela primeira posição dele (dezembro: novembro, mês posterior, dezembro, a próxima)
  legenda.sort((x, y) => posicoes.indexOf(x.estado) - posicoes.indexOf(y.estado));
  return { blocoId: bloco.blocoId, numero: bloco.numero, primeiraFolha: bloco.primeiraFolha, ultimaFolha: bloco.ultimaFolha, posicoes, legenda };
}

module.exports = {
  TIPOS, FORMAS, REFERENTES, MAX_CENTAVOS, MAX_NOME, MAX_MOTIVO,
  lerValor, decimalDoBanco, centavosDoBanco, reais,
  DIA_DA_ABERTURA, NO_SALDO_DE_ABERTURA, jaNoSaldoDeAbertura, lancaAPartirDe, lancaDesdeNaVirada,
  mesDe, mesSeguinte, mesAnterior, mesSoma, nomeDoMes, dataValida, diaDoLancamento, primeiroMesAberto, recusaDasMarcadas, recusaDoUltimoComMarcadas, mesDaTela, ultimoDia,
  lerPessoa, validarLinha, excecaoNaPlanilha, validarCorrecao, mudancas,
  blocoDeAgora, montarPlanilha, totaisDoMes, posicoesEmTexto, tiraDoBloco
};
