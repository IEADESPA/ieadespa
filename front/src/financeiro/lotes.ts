// O lote da gráfica (#155): o cadastro (rodada 27, "r27-lote-grafica") e a chegada com os números pulados (rodada 28, "r28-lote-chegada"), as duas
// aprovadas sem mudança. Os textos e as contas da tela, como o desenho escreve. Os avisos de antes de salvar têm o texto do servidor
// (api/shared/finBlocos.js), que confere tudo de novo.
import { pedir, qs } from "../comum/api";
import { numero } from "../comum/formato";
import type { BlocoDaBorda, DetalheLote, Faixa, IlhaDoLote, ItemTrilhaLote, ListaLotes, LoteDaGrafica, LoteGrafica } from "./tipos";

const POR_BLOCO = 50;
const MAX_BLOCOS = 1000;
const MAX_FAIXAS = 10;
const MAX_FOLHA = 999999999;

/** o número do bloco sai da primeira folha: 80.001 → 1.600 (a conta do desenho aprovado; ninguém digita) */
export const blocoDe = (folha: number): number => Math.floor((folha - 1) / POR_BLOCO);
const faixaTxt = (de: number, ate: number): string => `${numero(de)} a ${numero(ate)}`;
/** os blocos de uma faixa de folhas: "1.300 a 1.399" (um bloco só: "1.300") */
const blocosTxt = (f: Faixa): string => {
  const a = blocoDe(f.primeiraFolha), b = blocoDe(f.ultimaFolha);
  return a === b ? numero(a) : faixaTxt(a, b);
};
/** "a, b e c" */
const juntar = (t: readonly string[]): string => (t.length > 1 ? `${t.slice(0, -1).join(", ")} e ${t[t.length - 1]}` : t.join(""));

/** o número digitado: algarismos, com ou sem o ponto do milhar ("80.001"); vazio, zero à esquerda ("060001", engano de digitação, como no
 *  servidor) ou outra coisa = null */
export function folhaDigitada(v: string): number | null {
  const t = v.trim();
  if (/^0\d/.test(t)) return null;
  if (!/^\d{1,9}$/.test(t) && !/^\d{1,3}(\.\d{3}){1,2}$/.test(t)) return null;
  const n = Number(t.replace(/\./g, ""));
  return n >= 1 ? n : null;
}

/** as folhas 1 a 50 dariam o bloco 0, que não existe (o texto do servidor; m5 do portão) */
const BLOCO_0 = `As folhas 1 a ${POR_BLOCO} seriam o bloco 0, que não existe: o bloco 1 começa na folha ${POR_BLOCO + 1}.`;

/** a folha que não começa um bloco (o aviso da r28: a 70.000 é a última do 1.399; o 1.400 começa na 70.001) */
function naoComecaBloco(folha: number): string {
  const b = blocoDe(folha);
  return `A folha ${numero(folha)} não começa um bloco: é a ${folha - b * POR_BLOCO}ª folha do bloco ${numero(b)}. O bloco ${numero(b + 1)} começa na ${numero((b + 1) * POR_BLOCO + 1)}.`;
}

// ---------------- cadastrar o lote (r27) ----------------

export interface CadastroLote { readonly serie: number; readonly blocos: number; readonly primeiraFolha: number; readonly ultimaFolha: number }
export interface CamposDoLote { readonly ano: string; readonly blocos: string; readonly primeira: string }

/** os três campos: o lote pronto para mandar, ou o aviso de antes de salvar ("" sem aviso; lote null = falta preencher) */
export function conferirCadastro(c: CamposDoLote, lotes: readonly LoteDaGrafica[]): { readonly lote: CadastroLote | null; readonly aviso: string } {
  const ano = c.ano.trim(), qtd = c.blocos.trim(), pri = c.primeira.trim();
  if (!ano || !qtd || !pri) return { lote: null, aviso: "" };
  if (!/^\d{4}$/.test(ano) || Number(ano) < 2000 || Number(ano) > 2100) return { lote: null, aviso: "O ano é a série do lote: por exemplo, 2027." };
  const blocos = /^\d{1,4}$/.test(qtd) ? Number(qtd) : 0;
  if (blocos < 1 || blocos > MAX_BLOCOS) return { lote: null, aviso: "Quantos blocos: de 1 a 1.000 num lote." };
  const primeiraFolha = folhaDigitada(pri);
  if (primeiraFolha === null) return { lote: null, aviso: "Confira o número da primeira folha." };
  const ultimaFolha = primeiraFolha + blocos * POR_BLOCO - 1;
  if (ultimaFolha > MAX_FOLHA) return { lote: null, aviso: "O número da última folha passou do limite." };
  if (primeiraFolha % POR_BLOCO !== 1) return { lote: null, aviso: naoComecaBloco(primeiraFolha) };
  if (primeiraFolha <= POR_BLOCO) return { lote: null, aviso: BLOCO_0 };
  // a faixa de verdade de cada lote (o pedido e o que veio fora dele), como o servidor confere (m2 do portão)
  const cruza = lotes.find((l) => l.menorFolha <= ultimaFolha && l.maiorFolha >= primeiraFolha);
  if (cruza) return { lote: null, aviso: `As folhas ${faixaTxt(primeiraFolha, ultimaFolha)} cruzam o lote da série ${cruza.serie} (${faixaTxt(cruza.menorFolha, cruza.maiorFolha)}).` };
  return { lote: { serie: Number(ano), blocos, primeiraFolha, ultimaFolha }, aviso: "" };
}

export interface LinhaBloco { readonly numero: number; readonly folhas: string }
const linhaBloco = (primeira: number): LinhaBloco => ({ numero: blocoDe(primeira), folhas: faixaTxt(primeira, primeira + POR_BLOCO - 1) });

/** "O sistema calcula" (r27): as folhas, as faixas e os blocos (os três primeiros, quantos no meio e o último) */
export function contaDoCadastro(l: CadastroLote): {
  readonly folhas: number; readonly faixaFolhas: string; readonly faixaBlocos: string; readonly primeiros: readonly LinhaBloco[]; readonly meio: number; readonly ultimo: LinhaBloco | null;
} {
  const todos = l.blocos <= 4;
  const primeiros = Array.from({ length: todos ? l.blocos : 3 }, (_, i) => linhaBloco(l.primeiraFolha + i * POR_BLOCO));
  return {
    folhas: l.blocos * POR_BLOCO, faixaFolhas: faixaTxt(l.primeiraFolha, l.ultimaFolha), faixaBlocos: faixaTxt(blocoDe(l.primeiraFolha), blocoDe(l.ultimaFolha)),
    primeiros, meio: todos ? 0 : l.blocos - 4, ultimo: todos ? null : linhaBloco(l.ultimaFolha - POR_BLOCO + 1)
  };
}

/** #316: os blocos que as congregações já tinham quando o lote foi cadastrado */
export const jaEstavamTxt = (n: number): string => (n === 1 ? "1 já estava numa congregação" : `${numero(n)} já estavam nas congregações`);

/** um lote na lista "Os lotes" (r27), com a chegada da r28: a etiqueta (esperando a gráfica, os pulados ou todos chegaram) e o que dá para fazer.
 *  Marcar a chegada: enquanto não chegou o tanto pedido (a trava do pedido; decisão dele de 11/12/2026). Desfazer a chegada (fora do desenho,
 *  decisão dele de 11/12/2026): com a chegada marcada e nenhum bloco entregue (o servidor confere também as folhas registradas). Os blocos ›
 *  (#163, 15/12/2026; o m4 o tinha tirado): nos lotes que já tiveram chegada, o caminho dos blocos e da trilha depois do dia da chegada. */
export function situacaoDoLote(l: LoteDaGrafica): {
  readonly titulo: string; readonly etiqueta: string; readonly tom: "ouro" | "verm" | "verde"; readonly folhas: string; readonly linha: string;
  readonly chegada: boolean; readonly desfazer: boolean; readonly blocos: boolean;
} {
  const base = {
    titulo: `Lote ${l.serie} · ${numero(l.pedidos)} blocos`,
    folhas: `folhas ${faixaTxt(l.primeiraFolha, l.ultimaFolha)} · blocos ${blocosTxt(l)}`,
    linha: `${numero(l.criados)} chegaram · ${numero(l.entregues)} entregues${l.jaEstavam > 0 ? ` · ${jaEstavamTxt(l.jaEstavam)}` : ""}`,
    chegada: l.criados + l.jaEstavam < l.pedidos,
    desfazer: (l.chegadas > 0 || l.criados > 0) && l.entregues === 0,
    blocos: l.chegadas > 0
  };
  if (l.pulados > 0) return { ...base, etiqueta: l.pulados === 1 ? "1 pulado" : `${numero(l.pulados)} pulados`, tom: "verm" };
  if (l.esperando > 0) return { ...base, etiqueta: "esperando a gráfica", tom: "ouro" };
  return { ...base, etiqueta: "todos chegaram", tom: "verde" };
}

// ---------------- a chegada (r28) ----------------

export interface LinhaFaixa { de: string; ate: string }
export const FAIXA_VAZIA = "Informe as folhas que vieram: da folha, até a folha.";
const FAIXA_TORTA = "Confira os números da faixa: da folha e até a folha.";

/** as faixas digitadas: em ordem, em blocos inteiros, sem cruzar (o mesmo do servidor); a linha vazia não conta. Sem nenhuma: sem aviso */
export function conferirFaixas(linhas: readonly LinhaFaixa[]): { readonly faixas: readonly Faixa[]; readonly erro: string } {
  const cheias = linhas.filter((x) => x.de.trim() || x.ate.trim());
  if (!cheias.length) return { faixas: [], erro: "" };
  if (cheias.length > MAX_FAIXAS) return { faixas: [], erro: `Uma chegada tem no máximo ${MAX_FAIXAS} faixas.` };
  const faixas: Faixa[] = [];
  for (const x of cheias) {
    const de = folhaDigitada(x.de), ate = folhaDigitada(x.ate);
    if (de === null || ate === null) return { faixas: [], erro: FAIXA_TORTA };
    if (de > ate) return { faixas: [], erro: `Na faixa ${faixaTxt(de, ate)}, a primeira folha vem depois da última.` };
    if (de % POR_BLOCO !== 1) return { faixas: [], erro: naoComecaBloco(de) };
    if (de <= POR_BLOCO) return { faixas: [], erro: BLOCO_0 };
    if (ate % POR_BLOCO !== 0) return { faixas: [], erro: `A folha ${numero(ate)} não fecha um bloco: o bloco ${numero(blocoDe(ate))} vai até a ${numero((blocoDe(ate) + 1) * POR_BLOCO)}.` };
    faixas.push({ primeiraFolha: de, ultimaFolha: ate });
  }
  faixas.sort((a, b) => a.primeiraFolha - b.primeiraFolha);
  let a: Faixa | null = null;
  for (const b of faixas) {
    if (a && b.primeiraFolha <= a.ultimaFolha) return { faixas: [], erro: `As faixas ${faixaTxt(a.primeiraFolha, a.ultimaFolha)} e ${faixaTxt(b.primeiraFolha, b.ultimaFolha)} se cruzam: cada folha entra numa faixa só.` };
    a = b;
  }
  if (faixas.reduce((s, f) => s + (f.ultimaFolha - f.primeiraFolha + 1) / POR_BLOCO, 0) > MAX_BLOCOS) return { faixas: [], erro: "Uma chegada tem no máximo 1.000 blocos. Marque em partes." };
  return { faixas, erro: "" };
}

export interface Trecho { readonly tipo: "veio" | "pulado" | "fora"; readonly primeiraFolha: number; readonly ultimaFolha: number }

/** a régua das folhas (r28): em ordem, o que veio dentro do pedido (verde), o pulado (vermelho) e o que veio fora do pedido (azul) */
export function trechosDaRegua(pedido: Faixa, vieram: readonly Faixa[]): Trecho[] {
  // o que veio, em ordem e com os trechos colados juntos
  const juntos: Faixa[] = [];
  for (const f of [...vieram].sort((a, b) => a.primeiraFolha - b.primeiraFolha)) {
    const u = juntos[juntos.length - 1];
    if (u && f.primeiraFolha <= u.ultimaFolha + 1) juntos[juntos.length - 1] = { primeiraFolha: u.primeiraFolha, ultimaFolha: Math.max(u.ultimaFolha, f.ultimaFolha) };
    else juntos.push(f);
  }
  const trechos: Trecho[] = [];
  const por = (tipo: Trecho["tipo"], de: number, ate: number) => { if (de <= ate) trechos.push({ tipo, primeiraFolha: de, ultimaFolha: ate }); };
  let falta = pedido.primeiraFolha;   // a 1ª folha do pedido ainda não coberta
  for (const v of juntos) {
    por("fora", v.primeiraFolha, Math.min(v.ultimaFolha, pedido.primeiraFolha - 1));
    if (v.ultimaFolha >= pedido.primeiraFolha && v.primeiraFolha <= pedido.ultimaFolha) {
      const de = Math.max(v.primeiraFolha, pedido.primeiraFolha);
      por("pulado", falta, de - 1);
      const ate = Math.min(v.ultimaFolha, pedido.ultimaFolha);
      por("veio", de, ate);
      falta = ate + 1;
    }
    if (v.primeiraFolha > pedido.ultimaFolha) { por("pulado", falta, pedido.ultimaFolha); falta = Math.max(falta, pedido.ultimaFolha + 1); }
    por("fora", Math.max(v.primeiraFolha, pedido.ultimaFolha + 1), v.ultimaFolha);
  }
  por("pulado", falta, pedido.ultimaFolha);
  return trechos.sort((a, b) => a.primeiraFolha - b.primeiraFolha);
}

/** o aviso vermelho dos pulados (r28): as folhas e os blocos que estavam no pedido e não vieram; null = nada pulado */
export function avisoDosPulados(trechos: readonly Trecho[]): { readonly titulo: string; readonly texto: string; readonly textoCelular: string; readonly blocos: string; readonly folhas: number } | null {
  const p = trechos.filter((t) => t.tipo === "pulado");
  if (!p.length) return null;
  const folhas = p.reduce((s, t) => s + t.ultimaFolha - t.primeiraFolha + 1, 0);
  const blocos = juntar(p.map(blocosTxt));
  return {
    titulo: `Pulados: ${juntar(p.map((t) => `da ${numero(t.primeiraFolha)} à ${numero(t.ultimaFolha)}`))}.`,
    texto: `${numero(folhas)} folhas, os blocos ${blocos}: estavam no pedido e não vieram. Esses blocos não são criados, e nenhuma folha deles é aceita num lançamento.`,
    textoCelular: `Os blocos ${blocos} não são criados.`, blocos, folhas
  };
}

/** o que a faixa nova cruza: um bloco que já chegou neste lote, ou o pedido de outro lote ("" = nada) */
export function cruzamentoDasFaixas(faixas: readonly Faixa[], loteId: number, ilhas: readonly IlhaDoLote[], lotes: readonly LoteDaGrafica[]): string {
  for (const f of faixas) {
    const ja = ilhas.find((i) => i.chegou && i.primeiraFolha <= f.ultimaFolha && i.ultimaFolha >= f.primeiraFolha);
    if (ja) return `O bloco ${numero(blocoDe(Math.max(ja.primeiraFolha, f.primeiraFolha)))} já tinha chegado: confira as faixas.`;
    const outro = lotes.find((l) => l.id !== loteId && l.primeiraFolha <= f.ultimaFolha && l.ultimaFolha >= f.primeiraFolha);
    if (outro) return `As folhas ${faixaTxt(f.primeiraFolha, f.ultimaFolha)} cruzam o lote da série ${outro.serie}: uma folha nunca repete de um lote para outro.`;
  }
  return "";
}

/** as primeiras folhas dos blocos das faixas que chegam de verdade: sem os que já estavam com as congregações (#316) */
export function blocosNovos(faixas: readonly Faixa[], jaEstavam: readonly Faixa[]): number[] {
  const fora = new Set(jaEstavam.map((b) => b.primeiraFolha));
  return faixas.flatMap((f) => Array.from({ length: (f.ultimaFolha - f.primeiraFolha + 1) / POR_BLOCO }, (_, i) => f.primeiraFolha + i * POR_BLOCO)).filter((p) => !fora.has(p));
}

/**
 * A trava do pedido (decisão dele de 11/12/2026, "travar e ter o desfazer"), com o texto do servidor (finBlocos.travaDoPedido): nada antes do
 * pedido; o lote não recebe mais blocos do que pediu; fora do pedido, só o que continua logo depois dele, até a última folha mais as puladas.
 * Os números que a gráfica pulou numa chegada anterior entram depois como os outros (a nota (2) da r28), dentro da mesma conta. "" = passa.
 * Os que já estavam com as congregações (#316) não chegam de novo e, no pedido, contam como chegados.
 */
export function travaDaChegada(l: LoteDaGrafica, faixas: readonly Faixa[], jaEstavam: readonly Faixa[] = []): string {
  const em = [...faixas].sort((a, b) => a.primeiraFolha - b.primeiraFolha);
  const blocos = blocosNovos(em, jaEstavam);
  if (!blocos.length) return "Os blocos destas faixas já estavam com as congregações: não há bloco novo para marcar.";
  const doPedido = `do pedido do lote (${faixaTxt(l.primeiraFolha, l.ultimaFolha)})`;
  const antes = em.find((f) => f.primeiraFolha < l.primeiraFolha);
  if (antes) return `A folha ${numero(antes.primeiraFolha)} vem antes ${doPedido}: confira as faixas.`;
  const total = l.criados + l.jaEstavam + blocos.length;
  if (total > l.pedidos) return `O pedido do lote foi de ${numero(l.pedidos)} blocos; com estas faixas, chegariam ${numero(total)}: confira as faixas.`;
  // os que chegaram dentro do pedido: os que existem nele (o pedido menos os pulados; os que já estavam com as congregações entram) menos os que ainda esperam (esses estão sempre no pedido)
  const noPedido = l.pedidos - l.pulados - l.esperando + blocos.filter((p) => p + POR_BLOCO - 1 <= l.ultimaFolha).length;
  const limite = l.ultimaFolha + (l.pedidos - noPedido) * POR_BLOCO;
  const longe = em.find((f) => f.ultimaFolha > limite);
  if (longe) return `As folhas ${faixaTxt(longe.primeiraFolha, longe.ultimaFolha)} ficam longe ${doPedido}: fora dele, só vale o que continua logo depois, até a folha ${numero(limite)} (o tanto que a gráfica pulou).`;
  return "";
}

/** a data da chegada: vazia, depois de hoje ou antes do cadastro do lote (o dia do cadastro vale), com o texto do servidor ("" = passa) */
export function erroDaData(data: string, cadastro: string | null, hoje: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return "Informe quando chegaram.";
  if (data > hoje) return "Depois de hoje: confira a data.";
  if (cadastro && data < cadastro) return `A chegada não pode ser antes do cadastro do lote (${cadastro.split("-").reverse().join("/")}).`;
  return "";
}

/** o próximo lote começa depois da maior folha de todas, contando as faixas novas */
export const proximaFolhaCom = (proximaFolha: number, faixas: readonly Faixa[]): number => Math.max(proximaFolha, ...faixas.map((f) => f.ultimaFolha + 1));

// ---------------- depois de confirmar (r28, "os blocos que vieram") ----------------

export type LinhaDosBlocos =
  | { readonly tipo: "mais"; readonly texto: string }
  | { readonly tipo: "bloco"; readonly numero: number; readonly folhas: string; readonly onde: string }
  | { readonly tipo: "pulo"; readonly titulo: string; readonly texto: string };

/** a lista dos blocos do lote: os trechos que existem, com os dois blocos de cada lado de um pulo, e cada pulo em vermelho no meio */
export function linhasDosBlocos(trechos: readonly Trecho[], borda: readonly BlocoDaBorda[]): LinhaDosBlocos[] {
  // o que existe junto (o que veio no pedido e fora dele) e os pulos, em ordem
  const partes: { readonly pulo: boolean; readonly f: Faixa }[] = [];
  for (const t of trechos) {
    const u = partes[partes.length - 1];
    if (t.tipo !== "pulado" && u && !u.pulo && u.f.ultimaFolha + 1 === t.primeiraFolha) partes[partes.length - 1] = { pulo: false, f: { primeiraFolha: u.f.primeiraFolha, ultimaFolha: t.ultimaFolha } };
    else partes.push({ pulo: t.tipo === "pulado", f: t });
  }
  const onde = (n: number): string => {
    const b = borda.find((x) => x.numero === n);
    return !b || b.situacao === "na-geral" ? "na Tesouraria Geral" : b.situacao === "devolvido" ? "devolvido" : b.congregacao ?? "";
  };
  const bloco = (n: number): LinhaDosBlocos => ({ tipo: "bloco", numero: n, folhas: faixaTxt(n * POR_BLOCO + 1, n * POR_BLOCO + POR_BLOCO), onde: onde(n) });
  const linhas: LinhaDosBlocos[] = [];
  partes.forEach((x, i) => {
    if (x.pulo) {
      linhas.push({ tipo: "pulo", titulo: `Pulados pela gráfica: blocos ${blocosTxt(x.f)}`, texto: `folhas ${faixaTxt(x.f.primeiraFolha, x.f.ultimaFolha)} · não existem` });
      return;
    }
    const a = blocoDe(x.f.primeiraFolha), b = blocoDe(x.f.ultimaFolha), n = b - a + 1;
    const noComeco = partes[i - 1]?.pulo ? Math.min(2, n) : 0;
    const noFim = partes[i + 1]?.pulo ? Math.min(2, n - noComeco) : 0;
    const escondidos = n - noComeco - noFim;
    for (let k = 0; k < noComeco; k++) linhas.push(bloco(a + k));
    if (escondidos > 0) {
      const de = a + noComeco, ate = b - noFim;
      const faixa = de === ate ? numero(de) : faixaTxt(de, ate);
      const qtd = escondidos === 1 ? "1 bloco" : `${numero(escondidos)} blocos`;
      linhas.push({ tipo: "mais", texto: !noComeco && !noFim ? `${qtd}, do ${numero(de)} ao ${numero(ate)}` : !noComeco ? `+ ${qtd} antes (${faixa})` : !noFim ? `+ ${qtd} depois (${faixa})` : `+ ${qtd} (${faixa})` });
    }
    for (let k = noFim - 1; k >= 0; k--) linhas.push(bloco(b - k));
  });
  return linhas;
}

/** a hora da trilha, em Belém: "2026-01-10T12:05:00Z" → "10/01 09h05" */
export function horaDaTrilha(iso: string | null): string {
  const d = new Date(new Date(iso ?? "").getTime() - 3 * 60 * 60 * 1000);
  if (Number.isNaN(d.getTime())) return "";
  const dois = (n: number): string => String(n).padStart(2, "0");
  return `${dois(d.getUTCDate())}/${dois(d.getUTCMonth() + 1)} ${dois(d.getUTCHours())}h${dois(d.getUTCMinutes())}`;
}

/** a trilha do lote (r28): quem cadastrou, quem confirmou cada chegada, quem desfez uma chegada (fora do desenho; o m8 da reconferência) e, por
 *  último, os pulados de agora */
export function linhasDaTrilha(trilha: readonly ItemTrilhaLote[], pedido: Faixa, trechos: readonly Trecho[]): { readonly quando: string; readonly quem: string; readonly texto: string }[] {
  const linhas = trilha.map((x) => {
    const quando = horaDaTrilha(x.quando);
    if (x.tipo === "cadastro") return { quando, quem: x.por, texto: ` cadastrou o lote: ${numero(x.quantidade ?? 0)} blocos, folhas ${faixaTxt(pedido.primeiraFolha, pedido.ultimaFolha)}` };
    if (x.tipo === "desfeita") return { quando, quem: x.por, texto: x.faixas ? ` desfez a chegada: ${x.faixas}` : ` desfez a chegada de ${x.quantidade === 1 ? "1 bloco" : `${numero(x.quantidade ?? 0)} blocos`}` };
    // a chegada sem as faixas é a de antes da r28 ("até a folha", em ordem)
    if (x.faixas) return { quando, quem: x.por, texto: ` confirmou a chegada: ${x.faixas}` };
    return { quando, quem: "", texto: `Chegaram ${numero(x.quantidade ?? 0)} blocos, em ordem` };
  });
  const p = trechos.filter((t) => t.tipo === "pulado");
  const ultimaChegada = [...trilha].reverse().find((x) => x.tipo === "chegada");
  if (p.length && ultimaChegada) {
    linhas.push({ quando: horaDaTrilha(ultimaChegada.quando), quem: "", texto: `Pulados: ${juntar(p.map((t) => `${faixaTxt(t.primeiraFolha, t.ultimaFolha)} (blocos ${blocosTxt(t)})`))}, não criados` });
  }
  return linhas;
}

// ---------------- o quadro do lote na lista dos blocos (r17) ----------------

/** "Primeira folha 60.001 → o sistema numera os 200 blocos." e o que chegou; com a chegada por faixas, os pulados (m1 do portão) */
export function textoDoQuadro(l: LoteGrafica | null): string {
  if (!l) return "";
  const base = `Primeira folha ${numero(l.primeiraFolha)} → o sistema numera os ${numero(l.blocos)} blocos.`;
  const ja = l.jaEstavam > 0 ? `; ${jaEstavamTxt(l.jaEstavam)}` : "";
  if (l.folhasChegaram <= 0) return `${base} Ainda não chegou nenhuma folha; faltam ${numero(l.folhasFaltam)}${ja}.`;
  if (l.folhasFaltam <= 0 && !l.pulados && !ja) return `${base} Chegaram as ${numero(l.folhas)} folhas.`;
  const qtd = (n: number): string => (n === 1 ? "1 bloco" : `${numero(n)} blocos`);
  const faltam = l.folhasFaltam > 0 ? `; faltam ${numero(l.folhasFaltam)}` : "";
  const pulou = l.pulados > 0 ? `; a gráfica pulou ${qtd(l.pulados)}` : "";
  return `${base} Chegaram ${numero(l.folhasChegaram)} folhas (${qtd(l.blocosChegaram)})${faltam}${pulou}${ja}.`;
}

// ---------------- o servidor ----------------

export const lerLotes = () => pedir<ListaLotes>("/financeiro/blocos/lotes");
export const lerLote = (id: number) => pedir<DetalheLote>("/financeiro/blocos/lotes" + qs({ id }));
export const cadastrarLote = (l: CadastroLote) =>
  pedir<{ readonly loteId: number; readonly blocos: number; readonly mensagem: string }>("/financeiro/blocos/lote", {
    metodo: "POST", corpo: { serie: l.serie, primeiraFolha: l.primeiraFolha, totalFolhas: l.blocos * POR_BLOCO }
  });
export const marcarChegada = (loteId: number, faixas: readonly Faixa[], data: string) =>
  pedir<{ readonly blocos: number; readonly pulados: number; readonly mensagem: string }>("/financeiro/blocos/chegada", { metodo: "POST", corpo: { loteId, faixas, data } });
/** desfazer a chegada (fora do desenho; decisão dele de 11/12/2026): o lote volta a esperar a gráfica */
export const desfazerChegada = (loteId: number) =>
  pedir<{ readonly blocos: number; readonly mensagem: string }>("/financeiro/blocos/desfazer-chegada", { metodo: "POST", corpo: { loteId } });
