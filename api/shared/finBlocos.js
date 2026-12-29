// shared/finBlocos.js (FASE 10, Financeiro, incremento 1a, 21/11/2026) — a REGRA PURA dos blocos de recibo (migração 200). As consultas estão em
// shared/finBlocosDb.js. Tela aprovada: rodada 17, "Blocos de recibo" (os blocos, as folhas e o livro), opção 1 de cada.
//
// - O lote da gráfica: a primeira folha, a última e as folhas por bloco (50). O sistema numera os blocos: o número sai da primeira folha
//   (70.051 → bloco 1.401; 68.001 → 1.360), a conta do desenho aprovado. A série nunca repete número de folha.
// - A situação que a tela mostra: "Na Tesouraria Geral" (não foi entregue), "Esperando" (entregue, nenhuma folha usada), "Em uso" (entregue, com
//   folha usada) e "Fechado" (devolvido). Só "na Geral", "entregue" e "devolvido" se guardam; esperando e em uso saem do uso das folhas.
// - A folha tem um destino só: lançada na planilha, cancelada, arrancada, extraviada ou inexistente (as quatro últimas com a observação). A
//   inexistente (decisão dele de 24/11/2026) é a folha que a gráfica não imprimiu: a numeração não pode pular, então ela se cataloga como as outras.

const FOLHAS_POR_BLOCO = 50;
const MAX_BLOCOS_POR_LOTE = 1000;        // 50.000 folhas num lote: a gráfica manda uns 200 blocos por ano
const MAX_FOLHA = 999999999;             // cabe no INT da tabela, com folga
const POR_PAGINA = 40;                   // a lista dos blocos, como no desenho
const SITUACOES_FILTRO = ["todos", "em-uso", "esperando", "fechado", "na-geral"];
// tabela de escolhas sem protótipo: só vale o que está nela (o texto que vem da tela nunca acha uma propriedade que todo objeto tem)
const DESTINOS_EXCECAO = Object.freeze({ __proto__: null, cancelada: "CANCELADA", arrancada: "ARRANCADA", extraviada: "EXTRAVIADA", inexistente: "INEXISTENTE" });

// #155, m5 do portão (11/12/2026): o número com zero à esquerda ("060001") é engano de digitação, não uma folha
const zeroNaFrente = (v) => typeof v === "string" && /^0\d/.test(v.trim());
const inteiro = (v) => {
  if (typeof v === "number") return Number.isInteger(v) ? v : null;
  if (typeof v === "string" && /^\d{1,10}$/.test(v.trim())) return Number(v.trim());
  return null;
};

/** o número do bloco pela primeira folha (a conta do desenho aprovado) */
function numeroDoBloco(primeiraFolha, folhasPorBloco = FOLHAS_POR_BLOCO) {
  return Math.floor((primeiraFolha - 1) / folhasPorBloco);
}

/** #316: o bloco para quem lê é a faixa dos recibos dele ("70.051 a 70.100"): o número calculado não está em papel nenhum ("não confio no número do
 *  bloco, só no número do recibo"). O número continua nas telas do lote da gráfica, que explicam a conta */
const faixaDoBloco = (numero) => `${milhar(Number(numero) * FOLHAS_POR_BLOCO + 1)} a ${milhar((Number(numero) + 1) * FOLHAS_POR_BLOCO)}`;

/** confere o lote da gráfica e devolve os blocos que ele cria (ou a mensagem do que não confere) */
function blocosDoLote(dados) {
  const d = dados && typeof dados === "object" ? dados : {};
  const serie = inteiro(d.serie);
  const primeira = zeroNaFrente(d.primeiraFolha) ? null : inteiro(d.primeiraFolha);
  const porBloco = d.folhasPorBloco === undefined || d.folhasPorBloco === null || d.folhasPorBloco === "" ? FOLHAS_POR_BLOCO : inteiro(d.folhasPorBloco);
  const total = inteiro(d.totalFolhas);
  if (serie === null || serie < 2000 || serie > 2100) return { erro: "Informe a série do lote (o ano, por exemplo 2027)." };
  if (primeira === null || primeira < 1 || primeira > MAX_FOLHA) return { erro: "Informe o número da primeira folha do lote." };
  if (porBloco === null || porBloco < 1 || porBloco > 500) return { erro: "O número de folhas por bloco não confere." };
  // o número do bloco sai da primeira folha, de 50 em 50 (70.051 → 1.401): um lote com blocos de outro tamanho repetiria números de blocos já
  // cadastrados, então o bloco tem sempre 50 folhas
  if (porBloco !== FOLHAS_POR_BLOCO) return { erro: `Os blocos de recibo têm ${FOLHAS_POR_BLOCO} folhas: o número de cada bloco sai da primeira folha, contando de ${FOLHAS_POR_BLOCO} em ${FOLHAS_POR_BLOCO}.` };
  if (total === null || total < porBloco) return { erro: `Informe quantas folhas vieram no lote (pelo menos um bloco de ${porBloco}).` };
  if (total % porBloco !== 0) return { erro: `O total de folhas tem de ser blocos inteiros de ${porBloco} (por exemplo, ${(porBloco * 200).toLocaleString("pt-BR")} = 200 blocos).` };
  const nBlocos = total / porBloco;
  if (nBlocos > MAX_BLOCOS_POR_LOTE) return { erro: `Um lote tem no máximo ${MAX_BLOCOS_POR_LOTE.toLocaleString("pt-BR")} blocos. Cadastre em partes.` };
  const ultima = primeira + total - 1;
  if (ultima > MAX_FOLHA) return { erro: "O número da última folha passou do limite." };
  // #155: o lote começa na 1ª folha de um bloco (a regra da r28): senão os blocos dele não batem com as faixas da chegada
  if (primeira % FOLHAS_POR_BLOCO !== 1) return { erro: naoComecaBloco(primeira) };
  if (primeira <= FOLHAS_POR_BLOCO) return { erro: BLOCO_0 };
  const blocos = [];
  for (let i = 0; i < nBlocos; i++) {
    const p = primeira + i * porBloco;
    blocos.push({ numero: numeroDoBloco(p, porBloco), primeiraFolha: p, ultimaFolha: p + porBloco - 1 });
  }
  return { lote: { serie, primeiraFolha: primeira, ultimaFolha: ultima, folhasPorBloco: porBloco, totalFolhas: total }, blocos };
}

/** a posição da folha dentro do bloco (70.090 no bloco 70.051 a 70.100 = 40ª); null se a folha não é do bloco */
function posicaoDaFolha(folha, bloco) {
  const f = inteiro(folha);
  if (f === null || !bloco || f < bloco.primeiraFolha || f > bloco.ultimaFolha) return null;
  return f - bloco.primeiraFolha + 1;
}

/** a situação que a tela mostra, pelo que se guarda e pelo uso das folhas */
function situacaoDoBloco(guardada, usadas) {
  if (guardada === "NA_GERAL") return "na-geral";
  if (guardada === "DEVOLVIDO") return "fechado";
  return Number(usadas) > 0 ? "em-uso" : "esperando";
}

/** o filtro da lista: um dos da tela (todos, em uso, esperando, fechado) ou "na-geral" (só a Tesouraria Geral vê); outro valor vira "todos" */
function filtroDaLista(v) {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return SITUACOES_FILTRO.includes(s) ? s : "todos";
}

/** a procura "Nº do bloco ou de uma folha": só números (o ponto do milhar é aceito); vazio = sem procura */
function procuraDaLista(v) {
  if (typeof v !== "string") return null;
  const s = v.trim().replace(/\./g, "");
  if (!s) return null;
  return /^\d{1,9}$/.test(s) ? Number(s) : undefined;   // undefined = procura que não é número (nada acha)
}

/** a página pedida (1, 2, 3...); lixo vira 1 */
function paginaDaLista(v) {
  const n = inteiro(typeof v === "number" ? v : String(v ?? ""));
  return n !== null && n >= 1 && n <= 100000 ? n : 1;
}

/** a exceção de uma folha: o que aconteceu (cancelada, arrancada, extraviada, inexistente) e a observação, obrigatória */
function excecaoDaFolha(dados) {
  const d = dados && typeof dados === "object" ? dados : {};
  const destino = typeof d.oQueAconteceu === "string" ? DESTINOS_EXCECAO[d.oQueAconteceu.trim().toLowerCase()] : undefined;
  if (!destino) return { erro: "Escolha o que aconteceu: cancelada, arrancada, extraviada ou inexistente." };
  const obs = typeof d.observacao === "string" ? d.observacao.trim() : "";
  if (!obs) return { erro: "Escreva a observação: o que aconteceu com a folha." };
  if (obs.length > 300) return { erro: "A observação passou de 300 letras." };
  const folha = inteiro(d.folha);
  if (folha === null || folha < 1 || folha > MAX_FOLHA) return { erro: "Escolha a folha." };   // 2^40 não cabe no INT (o lixo do e2e-201 pegou)
  return { folha, destino, observacao: obs };
}

// ---- incremento 2 (22/11/2026): as folhas de um bloco e o livro de entrada e saída (r17-blocos-folhas e r17-blocos-livro, opção 1) ----

const DESTINO_TELA = { LANCADA: "lancada", CANCELADA: "cancelada", ARRANCADA: "arrancada", EXTRAVIADA: "extraviada", INEXISTENTE: "inexistente" };
/** o livro mostra 5 registros por página no notebook e 3 no celular (o desenho) */
const POR_PAGINA_LIVRO = [5, 3];

/** o destino guardado como a tela o chama (lancada, cancelada, arrancada, extraviada, inexistente); outro valor = null */
const destinoDaTela = (d) => DESTINO_TELA[d] || null;

/** quantas folhas do bloco têm cada destino e quantas estão livres (a lista vem de FinFolhas: [{Destino}] ou [{Destino, N}]) */
function contagemDasFolhas(linhas, totalFolhas) {
  const c = { lancadas: 0, canceladas: 0, arrancadas: 0, extraviadas: 0, inexistentes: 0, livres: 0 };
  const chave = { LANCADA: "lancadas", CANCELADA: "canceladas", ARRANCADA: "arrancadas", EXTRAVIADA: "extraviadas", INEXISTENTE: "inexistentes" };
  let usadas = 0;
  for (const l of linhas || []) {
    const k = chave[l.Destino];
    if (!k) continue;
    const n = l.N === undefined ? 1 : Number(l.N) || 0;
    c[k] += n;
    usadas += n;
  }
  c.livres = Math.max(0, Number(totalFolhas) - usadas);
  return c;
}

/** a pessoa do livro (quem levou o bloco ou quem o devolveu): alguém do cadastro (membroId) ou o nome escrito */
function pessoaDoLivro(pessoa, rotulo) {
  const p = pessoa && typeof pessoa === "object" && !Array.isArray(pessoa) ? pessoa : {};
  const semMembro = p.membroId == null || p.membroId === "";
  // só número ou texto de dígitos: [1], true e objeto não viram pessoa
  const membroId = semMembro ? null : typeof p.membroId === "number" || typeof p.membroId === "string" ? inteiro(p.membroId) : null;
  const nome = typeof p.nome === "string" ? p.nome.trim() : "";
  if (!semMembro && (!membroId || membroId < 1 || membroId > 2147483647)) return { erro: "A pessoa escolhida não confere." };
  if (membroId === null && !nome) return { erro: rotulo };
  if (nome.length > 200) return { erro: "O nome passou de 200 letras." };
  return { membroId, nome: membroId === null ? nome : null };
}

/** o nome do destino guardado, na frase da tela ("A folha 64.440 já está lançada: …", a r30) */
const NOME_DO_DESTINO = { LANCADA: "lançada", CANCELADA: "cancelada", ARRANCADA: "arrancada", EXTRAVIADA: "extraviada", INEXISTENTE: "inexistente" };
function nomeDoDestino(guardado) {
  return NOME_DO_DESTINO[guardado] || String(guardado || "").toLowerCase();
}

/** quantos registros por página o livro devolve (5 ou 3); outro valor = 5 */
function porPaginaDoLivro(v) {
  const n = inteiro(typeof v === "number" ? v : String(v ?? ""));
  return POR_PAGINA_LIVRO.includes(n) ? n : POR_PAGINA_LIVRO[0];
}

/** os blocos "agora" de quem não é a Geral (o livro da área e da congregação): esperando (nenhuma folha usada), em uso (alguma, mas não todas)
 *  e a devolver (todas as folhas com destino; o bloco volta para a Tesouraria Geral) */
function blocosAgora(linhas) {
  const r = { emUso: 0, esperando: 0, aDevolver: 0 };
  for (const l of linhas || []) {
    const usadas = Number(l.Usadas) || 0, total = Number(l.Total) || 0;
    if (usadas === 0) r.esperando++;
    else if (usadas >= total) r.aDevolver++;
    else r.emUso++;
  }
  return r;
}

// ---- a revisão de 23/11/2026: a regra dele de desfazer a exceção da folha e o "levado pela área" ----

/** "levado pela área" na saída: true = sim; false ou sem o campo = não; qualquer outra coisa (o texto "true", 1...) = null, recusado, para
 *  nunca virar "não" calado */
function levadoPelaArea(v) {
  if (v === undefined || v === null || v === false) return false;
  return v === true ? true : null;
}

/** desfazer a exceção de uma folha (só a Tesouraria Geral, regra dele de 23/11/2026): a folha e o motivo, obrigatório */
function desfazimentoDaFolha(dados) {
  const d = dados && typeof dados === "object" ? dados : {};
  const folha = inteiro(d.folha);
  if (folha === null || folha < 1 || folha > MAX_FOLHA) return { erro: "Escolha a folha." };
  const m = lerMotivo(d.motivo, "Escreva o motivo para desfazer.");
  return m.erro ? m : { folha, motivo: m.motivo };
}

/** o motivo escrito, obrigatório (`falta` = o que dizer quando está vazio) */
function lerMotivo(v, falta) {
  const motivo = typeof v === "string" ? v.trim() : "";
  if (!motivo) return { erro: falta };
  if (motivo.length > 300) return { erro: "O motivo passou de 300 letras." };
  return { motivo };
}

// ---- a regra dele de 24/11/2026 (no lugar da "devolução só de bloco cheio" de 23/11), com o detalhe da r30: a devolução é COMPLETA ou PARCIAL ----
// Completa: o bloco fecha (o recibo ainda não lançado passa normalmente). Parcial: a tesouraria informa a primeira folha em branco (o sistema
// sugere); dela até a última folha do bloco, as folhas voltam livres e o bloco fica na Tesouraria Geral, para sair de novo só com elas. A folha sem
// destino antes da primeira em branco continua com a congregação. Nada se recusa por folha livre.

/** "parcial" na devolução: true = parcial; false ou sem o campo = completa; qualquer outra coisa = null, recusado (nunca vira "completa" calada) */
function devolucaoParcial(v) {
  if (v === undefined || v === null || v === false) return false;
  return v === true ? true : null;
}

const milhar = (x) => Number(x).toLocaleString("pt-BR");
const menosPorExtenso = (menos) => {
  if (!menos || !menos.length) return "";
  if (menos.length === 1) return ` (menos a ${milhar(menos[0])}, inexistente)`;
  return ` (menos as ${menos.slice(0, -1).map(milhar).join(", ")} e ${milhar(menos[menos.length - 1])}, inexistentes)`;
};
const livresPorExtenso = (de, ate, menos) =>
  (Number(de) === Number(ate) ? `a folha ${milhar(de)} está livre` : `as folhas ${milhar(de)} a ${milhar(ate)}${menosPorExtenso(menos)} estão livres`);

/** as folhas que voltam livres na devolução parcial (resposta dele, 24/11/2026: a primeira em branco é procurada ignorando as inexistentes): da
 *  primeira em branco ao fim do bloco, sem as inexistentes do fim ("as folhas 40 a 49 voltam livres e a 50ª continua inexistente"); as do meio
 *  vão em `menos`, para a mensagem dizer quais não estão livres. A primeira em branco nunca é inexistente (a devolução recusa antes). */
function faixaLivre(de, ate, inexistentes) {
  const fora = new Set((inexistentes || []).map(Number));
  let fim = Number(ate);
  while (fim > Number(de) && fora.has(fim)) fim--;
  const menos = [...fora].filter((f) => f >= Number(de) && f < fim).sort((a, b) => a - b);
  return { de: Number(de), ate: fim, menos };
}

/** a mensagem da devolução parcial: as folhas que voltam livres, da primeira em branco ao fim do bloco (menos as inexistentes) */
function mensagemDaParcial(numero, de, ate, menos) {
  return `Bloco ${faixaDoBloco(numero)} de volta, parcial: ${livresPorExtenso(de, ate, menos)} para outra entrega.`;
}

/** a recusa da devolução do bloco que já voltou em parte e está na Geral (revisão m3): ele só volta de novo depois de sair; data em aaaa-mm-dd */
function mensagemJaVoltouParcial(numero, data, de, ate, menos) {
  const dia = String(data).slice(0, 10).split("-").reverse().join("/");
  return `O bloco ${faixaDoBloco(numero)} já voltou, parcial, em ${dia}: ${livresPorExtenso(de, ate, menos)} na Tesouraria Geral para outra entrega.`;
}

// ---- o histórico da folha (r30-blocos-desfazer): quem marcou, quem desfez, quando e por quê ----

/** a hora do histórico em Brasília (UTC-3, sem horário de verão; o banco guarda UTC): "aaaa-mm-ddThh:mm" (a tela escreve "12/11 09h40") */
function horaBrasilia(d) {
  if (!d) return null;
  return new Date(new Date(d).getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

/** o papel de quem marcou ou desfez, entre parênteses no histórico, como fica gravado NA HORA do ato (portão da parte 2, I2): a sessão da
 *  Tesouraria Geral (ou a liderança no nível geral) é a "Tesouraria Geral"; fora dela, o papel da liderança da pessoa (uma por pessoa) na
 *  congregação ("tesoureiro de Vila Nova") ou na área ("tesoureiro da Área 2"). Sem liderança, nenhum papel (null): o histórico mostra só o
 *  nome, nunca a Tesouraria Geral por suposição. Cabe nas 260 letras da coluna (migração 205). */
function papelNoHistorico({ geral, escopoTipo, papel, congregacao, area } = {}) {
  if (geral || escopoTipo === "GLOBAL") return "Tesouraria Geral";
  const nome = papel ? String(papel).toLowerCase() : "liderança";
  if (escopoTipo === "CONGREGACAO" && congregacao) return `${nome} de ${congregacao}`.slice(0, 260);
  if (escopoTipo === "AREA" && area) return `${nome} da ${area}`.slice(0, 260);
  return null;
}

/** a recusa da saída do bloco que já está entregue (portão da parte 2, M3): a saída registrada há menos de 10 minutos é a corrida de duas
 *  pessoas registrando a mesma saída (409, o texto da r30); a antiga, ou sem a hora no livro, diz com quem o bloco está e desde quando (422).
 *  A data da entrega em aaaa-mm-dd. */
const MINUTOS_DA_CORRIDA = 10;
function recusaDaSaidaEntregue({ numero, congregacao, entregueEm, minutosDesdeASaida }) {
  if (typeof minutosDesdeASaida === "number" && minutosDesdeASaida < MINUTOS_DA_CORRIDA) {
    return { conflito: true, mensagem: "Este bloco acabou de sair por outra pessoa. Confira o livro." };
  }
  const desde = String(entregueEm).slice(0, 10).split("-").reverse().join("/");
  return { conflito: false, mensagem: `O bloco ${faixaDoBloco(numero)} já saiu: está com ${congregacao} desde ${desde}.` };
}

// ---- a folha digitada (portão da parte 2, I1): a saída e a entrada vão pela primeira folha do bloco, e a tela manda junto a folha que a pessoa
// digitou. Se ela não é do bloco que a primeira folha aponta, a tela estava com a resposta de um número anterior: o servidor recusa e diz por quê ----

/** a folha digitada que vem no pedido: ausente (pedido antigo) não muda nada; presente, só número inteiro positivo */
function folhaDigitada(v) {
  if (v === undefined || v === null || v === "") return { folha: null, erro: null };
  if (typeof v !== "number" || !Number.isInteger(v) || v <= 0 || v > 2147483647) return { folha: null, erro: "A folha digitada não confere." };
  return { folha: v, erro: null };
}

/** a recusa quando a folha digitada não é do bloco ({numero, primeiraFolha, ultimaFolha}); null quando é (ou quando não veio) */
function folhaForaDoBloco(folha, { numero, primeiraFolha, ultimaFolha }) {
  if (folha === null || folha === undefined) return null;
  if (folha >= Number(primeiraFolha) && folha <= Number(ultimaFolha)) return null;
  return `A folha ${milhar(folha)} não é do bloco ${faixaDoBloco(numero)}: confira o número.`;
}

// ---- #155 (10/12/2026): a chegada do lote com os números pulados (rodada 28, "r28-lote-chegada", aprovada sem mudança) ----
// A Tesouraria Geral digita o que veio de verdade, uma faixa para cada sequência ("da folha … até a folha …"), em blocos inteiros: a faixa começa
// na 1ª folha de um bloco (terminada em 001 ou 051) e termina na última (050 ou 000). O que estava no pedido e não veio são os números pulados.
const MAX_FAIXAS = 10;
const FAIXA_VAZIA = "Informe as folhas que vieram: da folha, até a folha.";
const FAIXA_TORTA = "Confira os números da faixa: da folha e até a folha.";
// a numeração dos blocos começa no 1 (a folha 51): as folhas 1 a 50 dariam o bloco 0, que não existe (m5 do portão)
const BLOCO_0 = `As folhas 1 a ${FOLHAS_POR_BLOCO} seriam o bloco 0, que não existe: o bloco 1 começa na folha ${FOLHAS_POR_BLOCO + 1}.`;

/** "70.000 não começa um bloco": em que bloco ela está e onde começa o seguinte (o aviso da r28) */
function naoComecaBloco(folha) {
  const bloco = numeroDoBloco(folha);
  const posicao = folha - (bloco * FOLHAS_POR_BLOCO + 1) + 1;
  return `A folha ${milhar(folha)} não começa um bloco: é a ${posicao}ª folha do bloco ${milhar(bloco)}. O bloco ${milhar(bloco + 1)} começa na ${milhar((bloco + 1) * FOLHAS_POR_BLOCO + 1)}.`;
}

/** o número da folha vindo da tela: inteiro de 1 até o limite; o texto aceita o ponto do milhar ("60.001") */
function folhaDaFaixa(v) {
  if (zeroNaFrente(v)) return null;
  const t = typeof v === "string" && /^\d{1,3}(\.\d{3}){1,2}$/.test(v.trim()) ? v.trim().replace(/\./g, "") : v;
  const n = inteiro(t);
  return n !== null && n >= 1 && n <= MAX_FOLHA ? n : null;
}

/** confere as faixas da chegada e devolve as faixas (em ordem) e os blocos que elas trazem, ou a mensagem do que não confere */
function faixasDaChegada(lista) {
  if (!Array.isArray(lista) || !lista.length) return { erro: FAIXA_VAZIA };
  if (lista.length > MAX_FAIXAS) return { erro: `Uma chegada tem no máximo ${MAX_FAIXAS} faixas.` };
  const faixas = [];
  for (const f of lista) {
    const de = f && typeof f === "object" ? folhaDaFaixa(f.primeiraFolha) : null;
    const ate = f && typeof f === "object" ? folhaDaFaixa(f.ultimaFolha) : null;
    if (de === null || ate === null) return { erro: FAIXA_TORTA };
    if (de > ate) return { erro: `Na faixa ${milhar(de)} a ${milhar(ate)}, a primeira folha vem depois da última.` };
    if (de % FOLHAS_POR_BLOCO !== 1) return { erro: naoComecaBloco(de) };
    if (de <= FOLHAS_POR_BLOCO) return { erro: BLOCO_0 };
    if (ate % FOLHAS_POR_BLOCO !== 0) return { erro: `A folha ${milhar(ate)} não fecha um bloco: o bloco ${milhar(numeroDoBloco(ate))} vai até a ${milhar((numeroDoBloco(ate) + 1) * FOLHAS_POR_BLOCO)}.` };
    faixas.push({ primeiraFolha: de, ultimaFolha: ate });
  }
  faixas.sort((a, b) => a.primeiraFolha - b.primeiraFolha);
  for (let i = 1; i < faixas.length; i++) {
    const a = faixas[i - 1], b = faixas[i];
    if (b.primeiraFolha <= a.ultimaFolha) return { erro: `As faixas ${milhar(a.primeiraFolha)} a ${milhar(a.ultimaFolha)} e ${milhar(b.primeiraFolha)} a ${milhar(b.ultimaFolha)} se cruzam: cada folha entra numa faixa só.` };
  }
  const total = faixas.reduce((s, f) => s + (f.ultimaFolha - f.primeiraFolha + 1) / FOLHAS_POR_BLOCO, 0);
  if (total > MAX_BLOCOS_POR_LOTE) return { erro: `Uma chegada tem no máximo ${milhar(MAX_BLOCOS_POR_LOTE)} blocos. Marque em partes.` };
  const blocos = [];
  for (const f of faixas) {
    for (let p = f.primeiraFolha; p < f.ultimaFolha; p += FOLHAS_POR_BLOCO) blocos.push({ numero: numeroDoBloco(p), primeiraFolha: p, ultimaFolha: p + FOLHAS_POR_BLOCO - 1 });
  }
  return { faixas, blocos };
}

/**
 * A trava do pedido (decisão dele de 11/12/2026, "travar e ter o desfazer"; o I2 do portão). Com o que o lote já tinha recebido antes desta chegada
 * (chegaram: os blocos que chegaram; chegaramNoPedido: os deles dentro do pedido), a chegada é recusada:
 * - antes do pedido: nenhuma folha antes da primeira do pedido;
 * - acima da quantidade pedida: tudo o que chegou no lote não passa dos blocos pedidos;
 * - longe do pedido: o que vem fora dele (a faixa azul da r28) só continua logo depois do pedido, até a última folha dele mais as folhas que a
 *   gráfica pulou (o caso real: pedido 60.001 a 70.000, 5.000 folhas puladas, o que veio fora vai até a 75.000). Um zero a mais fica longe.
 * Os números que a gráfica pulou numa chegada anterior entram depois como os outros (a nota (2) da r28), dentro desta mesma conta: o lote nunca
 * passa do pedido. A data antes do cadastro se confere no banco (finBlocosDb.chegadaPorFaixas). "" = passa.
 */
function travaDoPedido({ pedido, faixas, blocos, chegaram, chegaramNoPedido }) {
  const pedidos = (pedido.ultimaFolha - pedido.primeiraFolha + 1) / FOLHAS_POR_BLOCO;
  const doPedido = `do pedido do lote (${milhar(pedido.primeiraFolha)} a ${milhar(pedido.ultimaFolha)})`;
  const antes = faixas.find((f) => f.primeiraFolha < pedido.primeiraFolha);
  if (antes) return `A folha ${milhar(antes.primeiraFolha)} vem antes ${doPedido}: confira as faixas.`;
  const total = chegaram + blocos.length;
  if (total > pedidos) return `O pedido do lote foi de ${milhar(pedidos)} blocos; com estas faixas, chegariam ${milhar(total)}: confira as faixas.`;
  const noPedido = chegaramNoPedido + blocos.filter((b) => b.ultimaFolha <= pedido.ultimaFolha).length;
  const limite = pedido.ultimaFolha + (pedidos - noPedido) * FOLHAS_POR_BLOCO;
  const longe = faixas.find((f) => f.ultimaFolha > limite);
  if (longe) {
    return `As folhas ${milhar(longe.primeiraFolha)} a ${milhar(longe.ultimaFolha)} ficam longe ${doPedido}: fora dele, só vale o que continua logo depois, até a folha ${milhar(limite)} (o tanto que a gráfica pulou).`;
  }
  return "";
}

/** os blocos do pedido que ainda não chegaram: os pulados são os que não existem, mas só depois de uma chegada; antes dela, o que falta (o registro de
 *  um que "já estava" foi corrigido, #316) também espera a gráfica, e a chegada o cria */
function faltaNoPedido({ pedidos, chegaram, esperando, noPedido, jaEstavam }) {
  const semBloco = Math.max(0, pedidos - Number(noPedido || 0) - Number(jaEstavam || 0)), chegou = Number(chegaram || 0) > 0;
  return { esperando: Number(esperando || 0) + (chegou ? 0 : semBloco), pulados: chegou ? semBloco : 0 };
}

/** as faixas como a trilha escreve: "60.001 a 65.000 e 70.001 a 75.000" */
function textoDasFaixas(faixas) {
  const t = faixas.map((f) => `${milhar(f.primeiraFolha)} a ${milhar(f.ultimaFolha)}`);
  return t.length > 1 ? `${t.slice(0, -1).join(", ")} e ${t[t.length - 1]}` : t.join("");
}

// ---- #316 (29/12/2026): os blocos que já estavam com as congregações quando o sistema começou ----
// A Tesouraria Geral digita um recibo de cada bloco (o número que vale é o do recibo; o da capa muda de um ano para outro) e, no bloco já começado, o
// próximo em branco. O bloco vai de 50 em 50: o 60.180 é do bloco 60.151 a 60.200. Os recibos antes do próximo em branco foram usados antes do
// sistema. Aqui o bloco dos recibos 1 a 50 vale: o papel existe, e o número calculado (0) não aparece para quem registra.
const MAX_JA_ENTREGUES = 20;

/** confere as linhas [{recibo, proximo?}] e devolve os blocos, cada um com o `inicio` (o próximo em branco), ou o erro com a posição da linha */
function blocosJaEntregues(linhas) {
  if (!Array.isArray(linhas) || !linhas.length) return { erro: "Informe um recibo de cada bloco." };
  if (linhas.length > MAX_JA_ENTREGUES) return { erro: `Registre no máximo ${MAX_JA_ENTREGUES} blocos de cada vez.` };
  const blocos = [];
  for (const [linha, x] of linhas.entries()) {
    const recusa = (erro) => ({ erro, linha });
    const recibo = folhaDaFaixa(x && x.recibo);
    if (recibo === null) return recusa("Confira o número do recibo.");
    const numero = numeroDoBloco(recibo);
    const primeiraFolha = numero * FOLHAS_POR_BLOCO + 1, ultimaFolha = primeiraFolha + FOLHAS_POR_BLOCO - 1;
    const faixa = `${milhar(primeiraFolha)} a ${milhar(ultimaFolha)}`;
    const semProximo = x.proximo === undefined || x.proximo === null || x.proximo === "";
    const inicio = semProximo ? primeiraFolha : folhaDaFaixa(x.proximo);
    if (inicio === null) return recusa("Confira o número do próximo recibo em branco.");
    if (inicio < primeiraFolha || inicio > ultimaFolha) {
      return recusa(`O próximo em branco, ${milhar(inicio)}, não é do bloco ${faixa}. Se todos os recibos já foram usados, este bloco não precisa ser registrado.`);
    }
    const igual = blocos.findIndex((b) => b.numero === numero);
    if (igual >= 0) return recusa(`O bloco ${faixa} está repetido: é o mesmo da linha ${igual + 1}.`);
    blocos.push({ linha, numero, primeiraFolha, ultimaFolha, inicio });
  }
  return { blocos };
}

/** por que o bloco que já existe não se registra como "já estava com a congregação"; "" = pode (está com a Geral e nunca saiu) */
function recusaDoJaEntregue({ primeiraFolha, ultimaFolha, situacao, congregacao, entregueEm, chegou, jaSaiu }) {
  const bloco = `O bloco ${milhar(primeiraFolha)} a ${milhar(ultimaFolha)}`;
  if (situacao === "ENTREGUE") return `${bloco} já está registrado com ${congregacao}, desde ${String(entregueEm).slice(0, 10).split("-").reverse().join("/")}.`;
  if (situacao === "DEVOLVIDO") return `${bloco} já foi devolvido por ${congregacao}: não tem recibo em branco.`;
  if (!chegou) return `${bloco} está num lote que ainda espera a gráfica: marque a chegada do lote e registre de novo.`;
  if (jaSaiu) return `${bloco} já voltou para a Tesouraria Geral: use “Registrar saída”, no livro.`;
  return "";
}

/** a folha usada antes do sistema (o bloco que já estava com a congregação começa no `inicio`) */
const mensagemUsadaAntes = (folha, inicio) => `O recibo ${milhar(folha)} foi usado antes do sistema: neste bloco, o sistema começa no ${milhar(inicio)}.`;

/** o fim da frase do lote e da chegada: quantos blocos já estavam com as congregações (não se repetem) */
const textoJaEstavam = (n) => (!n ? "" : n === 1 ? " 1 bloco já estava com a congregação e fica como está." : ` ${milhar(n)} blocos já estavam com as congregações e ficam como estão.`);

module.exports = {
  FOLHAS_POR_BLOCO, POR_PAGINA, MAX_BLOCOS_POR_LOTE, MAX_FAIXAS,
  numeroDoBloco, faixaDoBloco, blocosDoLote, faixasDaChegada, travaDoPedido, faltaNoPedido, textoDasFaixas, posicaoDaFolha, situacaoDoBloco, filtroDaLista, procuraDaLista, paginaDaLista, excecaoDaFolha,
  destinoDaTela, contagemDasFolhas, pessoaDoLivro, nomeDoDestino, porPaginaDoLivro, blocosAgora,
  levadoPelaArea, desfazimentoDaFolha, devolucaoParcial, faixaLivre, mensagemDaParcial, mensagemJaVoltouParcial, horaBrasilia, papelNoHistorico,
  folhaDigitada, folhaForaDoBloco, recusaDaSaidaEntregue, lerMotivo, blocosJaEntregues, recusaDoJaEntregue, mensagemUsadaAntes, textoJaEstavam
};
