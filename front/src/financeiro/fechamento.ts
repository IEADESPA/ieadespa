// O fechamento do mês pelo Conselho Fiscal (parte 11b, issue #135; rodada 28, "r28-fechamento", versão única, com o "reabrir" da r27): o Conselho
// Fiscal confere cada nota logo que ela entra; com 2 dos 3, a nota trava; a nota travada só muda pelo pedido de correção da Tesouraria Geral, que o
// Conselho confere de novo; depois do fim do mês, o voto da maioria fecha o mês de vez; reabrir, só com a maioria e o Ministério. Os pedidos ao
// servidor e os textos como o desenho escreve; o servidor confere tudo de novo (a regra pura em api/shared/finFechamentoMes.js).
import { pedir, qs } from "../comum/api";
import type { Comprovante } from "./caixa";
import type { CongregacaoDoFech, ConselheiroFech, CorrecaoPedida, CorrigidaNaReabertura, DespesaNaFila, EstadoDoMesFechamento, NivelDoFechamento, NotaComTrilha, NotaFech, PainelFechamento,
  ReaberturaFech, VotoDaCorrecao } from "./tipos";
import { centavos, diaComSemana, emReais, folhaTxt, mudouNaCorrecao, nomeDoMes, NomeDoMes } from "./lancamentos";

const BASE = "/financeiro/fechamento";
type Ok = { sucesso: true; mensagem?: string };

// ---- os pedidos ao servidor ----
/** o painel (o mês da auditoria: o mais velho ainda aberto, ou o pedido); conselho: quem tem as duas permissões e quer ver como conselheiro */
export const lerFechamento = (mes: string | null, conselho: boolean) =>
  pedir<PainelFechamento & { sucesso: true }>(`${BASE}${qs({ mes: mes ?? undefined, nivel: conselho ? "conselho" : undefined })}`);
export const lerNotaFechamento = (id: string, conselho: boolean) =>
  pedir<NotaComTrilha & { sucesso: true }>(`${BASE}/nota${qs({ id, nivel: conselho ? "conselho" : undefined })}`);
/** qual: só na despesa da congregação, que tem a nota e o comprovante do pagamento */
export const lerComprovanteNota = (id: string, qual?: "nota" | "comprovante") => pedir<{ sucesso: true; url: string }>(`${BASE}/comprovante${qs({ id, qual })}`);
export const lerAtaReabertura = (id: number) => pedir<{ sucesso: true; url: string }>(`${BASE}/ata${qs({ id })}`);
const enviar = <T = Ok>(acao: string, corpo: unknown) => pedir<T>(`${BASE}/${acao}`, { metodo: "POST", corpo });
export const conferirNota = (nota: string, voto: "CONFERE" | "PROBLEMA", motivo?: string) =>
  enviar<Ok & { estado: string }>("conferir", { nota, voto, ...(voto === "PROBLEMA" ? { motivo } : {}) });
export const responderNota = (nota: string, texto: string) => enviar("responder", { nota, texto });
export const pedirCorrecaoNota = (nota: string, valor: string, justificativa: string) =>
  enviar<Ok & { id: number }>("pedir-correcao", { nota, campo: "VALOR", valor, justificativa });
export const votarCorrecaoNota = (id: number, voto: "ACEITA" | "RECUSA", motivo?: string) =>
  enviar<Ok & { situacao: string }>("votar-correcao", { id, voto, ...(voto === "RECUSA" ? { motivo } : {}) });
export const votarFechamento = (mes: string, voto: "FECHAR" | "AINDA_NAO", motivo?: string) =>
  enviar<Ok & { fechou?: boolean }>("votar", { mes, voto, ...(voto === "AINDA_NAO" ? { motivo } : {}) });
export const informarPrestacao = (mes: string, prestacao: string) => enviar("prestacao", { mes, prestacao });
export const pedirReabertura = (mes: string, motivo: string) => enviar<Ok & { id: number }>("pedir-reabertura", { mes, motivo });
export const votarReabertura = (id: number, voto: "REABRIR" | "NAO") => enviar<Ok & { situacao: string }>("votar-reabertura", { id, voto });
export const registrarMinisterio = (id: number, data: string, ata: Comprovante | null) =>
  enviar<Ok & { situacao: string }>("ministerio", { id, data, ...(ata ? { ata: { tipo: ata.tipo, base64: ata.base64, nome: ata.nome } } : {}) });

// ---- as datas ----
const BRASILIA = "America/Sao_Paulo";
function partes(iso: string): Record<string, string> {
  const p = new Intl.DateTimeFormat("pt-BR", { timeZone: BRASILIA, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(iso));
  return Object.fromEntries(p.map((x) => [x.type, x.value]));
}
/** "2026-11-19T00:40:00Z" → "18/11 21h40" (a hora de Brasília) */
export function diaHora(iso: string | null): string {
  if (!iso) return "";
  const p = partes(iso);
  return `${p.day}/${p.month} ${p.hour}h${p.minute}`;
}
/** "2026-11-03" → "03/11" */
export const diaMes = (dia: string | null): string => (dia ? `${dia.slice(8, 10)}/${dia.slice(5, 7)}` : "");
/** "2026-11-16" → "16/11/2026" */
export const dataBr = (dia: string | null): string => (dia ? `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}` : "");
/** o dia de Brasília de um instante ("2026-11-19T00:40:00Z" → "2026-11-18") */
function diaDe(iso: string): string {
  const p = partes(iso);
  return `${p.year}-${p.month}-${p.day}`;
}
const proximoMes = (mes: string): string => {
  const a = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7));
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
};
const mesAnterior = (mes: string): string => {
  const a = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7));
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
};
const mesDoAno = (mes: string): string => `${nomeDoMes(mes)} de ${mes.slice(0, 4)}`;
/** "Ana Lúcia Ramos" → "Ana Lúcia"; "Sérgio Lopes" → "Sérgio" (o desenho: "Ana Lúcia (18/11) e Sérgio (19/11)") */
const nomeCurto = (nome: string): string => { const p = nome.trim().split(/\s+/); return p.length > 1 ? p.slice(0, -1).join(" ") : nome; };
const juntar = (xs: readonly string[]): string => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

/** a bolinha de cada pessoa nos votos */
export type EstadoDoVoto = "sim" | "nao" | "voce" | "falta";
export interface LinhaDeVoto { readonly id: number; readonly nome: string; readonly estado: EstadoDoVoto; readonly texto: string }
export type Tom = "" | "verde" | "ouro" | "verm" | "roxo" | "azul";
export interface Numero { readonly valor: string; readonly rotulo: string; readonly sub: string; readonly tom: Tom }
export const tresTexto = (n: number): string => `${n} de 3`;

/** a nota que espera por mim: a que posso conferir e a despesa sem a nota, que espera a nota chegar (r38) */
const naMinhaFila = (n: Pick<NotaFech, "possoConferir" | "esperaNota">): boolean => n.possoConferir || n.esperaNota;

// ---- o alto da auditoria ----
export function tituloDaAuditoria(x: { readonly nivel: NivelDoFechamento; readonly mes: string; readonly congregacao?: string | null; readonly area?: string | null }): string {
  const de = `Auditoria de ${nomeDoMes(x.mes)}`;
  if (x.nivel === "local") return `${de}: as notas de ${x.congregacao ?? "sua congregação"}`;
  if (x.nivel === "area") return `${de}: ${x.area ?? "a sua área"}`;
  return `${de}: nota por nota`;
}
export function subDaAuditoria(x: { readonly nivel: NivelDoFechamento; readonly hoje: string; readonly hora: string }): string {
  const dia = diaComSemana(x.hoje);
  if (x.nivel === "area") return `a área acompanha · ${dia}`;
  return `o Conselho Fiscal confere cada nota logo que ela entra · ${dia}${x.nivel === "local" ? "" : `, ${x.hora}`}`;
}
export function etiquetaDoMes(mes: string, estado: EstadoDoMesFechamento): { texto: string; tom: Tom } {
  const nome = NomeDoMes(mes);
  return estado === "fechado" ? { texto: `${nome} fechado`, tom: "verde" } : estado === "reaberto" ? { texto: `${nome} reaberto`, tom: "ouro" } : { texto: `${nome} aberto`, tom: "azul" };
}
/** os 4 números do conselheiro */
export function numerosDoConselho(p: Pick<PainelFechamento, "mes" | "notas"> & { readonly correcoesPedidas: readonly Pick<CorrecaoPedida, "id" | "possoVotar">[] }): Numero[] {
  const travadas = p.notas.filter((n) => n.estado === "travada").length;
  const emConferencia = p.notas.filter((n) => n.estado === "conferencia").length;
  const meus = p.notas.filter(naMinhaFila).length;
  const pedidos = p.correcoesPedidas.length;
  return [
    { valor: String(p.notas.length), rotulo: `Notas de ${nomeDoMes(p.mes)}`, sub: "entradas e despesas, até agora", tom: "" },
    { valor: String(travadas), rotulo: "Travadas", sub: "2 de 3 conferiram", tom: "verde" },
    { valor: String(meus), rotulo: "Esperando você", sub: `das ${emConferencia} em conferência`, tom: "ouro" },
    { valor: String(pedidos), rotulo: pedidos === 1 ? "Pedido de correção" : "Pedidos de correção", sub: "a Tesouraria Geral pediu", tom: "roxo" }];
}

// ---- a fila do conselheiro ----
export type FiltroDaFila = "Todas" | "Entradas" | "Despesas";
export const FILTROS: readonly FiltroDaFila[] = ["Todas", "Entradas", "Despesas"];
export interface LinhaDaFila { readonly id: string; readonly dia: string; readonly titulo: string; readonly sub: string; readonly valor: string; readonly confere: number;
  /** a despesa da congregação leva o ícone: o recibo, ou a câmera quando falta a nota */ readonly icone: "recibo" | "camera" | null; readonly posso: boolean }
/** as notas que esperam o meu voto (as mais novas primeiro, como o servidor manda), pelo filtro; `vistas` à mostra e o resto numa linha */
export function filaDoConselho(p: { readonly notas: readonly NotaFech[] }, filtro: FiltroDaFila, vistas: number): { vistas: LinhaDaFila[]; resto: string; total: number } {
  const linhas = p.notas.filter((n) => naMinhaFila(n) && (filtro === "Todas" || (filtro === "Entradas" ? n.natureza === "entrada" : n.natureza === "despesa")))
    .map((n): LinhaDaFila => ({ id: n.id, dia: diaMes(n.dia), titulo: n.titulo, sub: n.despesa ? (n.esperaNota ? "falta a nota: espera para conferir" : "com a nota") : n.natureza,
      valor: emReais(n.valor), confere: n.confere, icone: n.despesa ? (n.esperaNota ? "camera" : "recibo") : null, posso: n.possoConferir }));
  const resto = linhas.length - vistas;
  return { vistas: linhas.slice(0, vistas), resto: resto > 0 ? `+ ${resto} ${resto === 1 ? "nota" : "notas"} · as mais novas primeiro` : "", total: linhas.length };
}
/** o pedido de correção que espera o meu voto: no celular, o atalho embaixo da fila (no notebook, o número do alto abre) */
export const atalhoDaCorrecao = (c: Pick<CorrecaoPedida, "titulo">): string => `Pedido de correção: ${c.titulo} ›`;

// ---- a nota aberta para conferir ----
const curtoDe = (de: string): string => de.replace(/^tesouraria de /, "");
export function fatosDaNota(n: NotaFech, celular: boolean): [string, string][] {
  const f: [string, string][] = [["Dia", n.dia ? diaComSemana(n.dia) : "—"],
    ["Lançada por", celular ? `${n.lancadaPor.nome} (${curtoDe(n.lancadaPor.de)})` : `${n.lancadaPor.nome} · ${n.lancadaPor.de}`], ["Centro de custo", n.centro]];
  if (n.tipo === "REPASSE" && n.recibo) f.push(["Recibo da Geral", `nº ${n.recibo}`]);
  else if (n.tipoMovimento === "ENTRADA" && n.categoria) f.push(["Tipo de entrada", n.categoria]);
  return celular ? f.slice(0, 3) : f;
}
/** o cartão da despesa da congregação (r38); cada valor pode ter duas linhas */
export function fatosDaDespesa(n: Pick<NotaFech, "dia" | "valor">, d: DespesaNaFila, celular: boolean): [string, string][] {
  const dia = diaMes(n.dia), emEspecie = d.de === "ESPECIE";
  const quem = d.quemPaga === "CONGREGACAO"
    ? (celular ? `${d.congregacao}, reposta em ${dia}` : `${d.congregacao}, reposta pela Tesouraria Geral em ${dia} (${emEspecie ? "espécie" : "Pix"})`)
    : celular ? `a Geral, ${dia}` : `a Tesouraria Geral, em ${dia} (${emEspecie ? "espécie, caixa único" : "Conta geral, Cora"})`;
  const fica = d.caixa ? (d.caixa.depois < 0 ? `−${emReais(-d.caixa.depois)}${celular ? "" : ", a recompor"}` : emReais(d.caixa.depois)) : "";
  const tinha = d.caixa && !celular ? ` (tinha ${d.caixa.antes < 0 ? "−" : ""}${emReais(Math.abs(d.caixa.antes))})` : "";
  const dinheiro = d.jeito === "FIXA" ? `${emReais(n.valor)} pela Tesouraria Geral\nsai antes de dividir os 60% e 40%`
    : `${emReais(n.valor)} do caixa de ${d.congregacao}${tinha}${fica ? `\no caixa ficou em ${fica}` : ""}`;
  const em = diaHora(d.aceita.em).slice(0, 5), por = d.aceita.por ?? "";
  return [["A despesa", `${d.tipo} · ${d.detalhe} · ${d.jeito === "FIXA" ? "fixa" : "comum"}`], ["Quem pagou", quem], ["O dinheiro", dinheiro],
    ["Aceita", celular ? `${em}, ${por}` : `${em}, por ${por} (Tesouraria Geral)`]];
}
/** os anexos da despesa: a nota (quando já chegou) e o comprovante do pagamento */
export function anexosDaDespesa(n: Pick<NotaFech, "arquivo">, d: DespesaNaFila): { qual: "nota" | "comprovante"; nome: string; sub: string }[] {
  return [...(d.nota ? [{ qual: "nota" as const, nome: d.nota, sub: `a nota, mandada por ${d.congregacao}` }] : []),
    ...(n.arquivo ? [{ qual: "comprovante" as const, nome: n.arquivo, sub: "o comprovante, anexado pela Geral" }] : [])];
}
/** o aviso da despesa sem a nota, embaixo da fila (null: nenhuma na fila) */
export function avisoSemNota(p: { readonly notas: readonly NotaFech[] }, celular: boolean): { forte: string; resto: string } | null {
  const sem = p.notas.filter((n) => n.esperaNota);
  const uma = sem.length === 1 ? sem[0]?.despesa : null;
  if (!sem.length) return null;
  if (celular) return { forte: "", resto: "Sem a nota, espera. No fechamento, o mês fecha com advertência." };
  const quem = uma ? `A de ${uma.detalhe} de ${uma.congregacao} fica na fila com “falta a nota” e só é conferida quando a nota chegar.`
    : `As ${sem.length} sem a nota ficam na fila com “falta a nota” e só são conferidas quando a nota chegar.`;
  return { forte: "A despesa sem a nota espera.", resto: `${quem} Se não chegar até o fechamento, o mês fecha assim mesmo, com advertência.` };
}
export function votosDaConferencia(n: Pick<NotaFech, "votos" | "possoConferir">): LinhaDeVoto[] {
  return n.votos.map((v) => {
    const nome = v.eu ? `${v.nome} (você)` : v.nome;
    if (v.voto === "CONFERE") return { id: v.id, nome, estado: "sim", texto: `conferiu · ${diaHora(v.em)}` };
    if (v.voto === "PROBLEMA") return { id: v.id, nome, estado: "nao", texto: `viu um problema · ${diaHora(v.em)}` };
    if (v.eu && n.possoConferir) return { id: v.id, nome, estado: "voce", texto: "falta a sua" };
    return { id: v.id, nome, estado: "falta", texto: "ainda não" };
  });
}
const ACHOU = "Achou um problema? Escreva o que é: a tesouraria corrige antes de travar.";
export function notaDaConferencia(n: Pick<NotaFech, "confere">, celular: boolean): string {
  if (n.confere >= 1) return celular ? "Com a sua conferência, são 2 de 3: a nota trava." : `Com a sua conferência, são 2 de 3: a nota trava, e ninguém mais muda. ${ACHOU}`;
  return celular ? "Com a sua conferência, é 1 de 3." : `Com a sua conferência, é 1 de 3: falta mais uma para travar. ${ACHOU}`;
}
/** o cartão sem a conferência a dar: o porquê */
export function notaSemConferir(n: NotaFech): string {
  if (n.estado === "travada") return "Travada: ninguém muda. Só pelo pedido de correção, que o Conselho Fiscal confere de novo.";
  if (n.estado === "problema") return "Com problema: espera a tesouraria corrigir.";
  if (n.esperaNota) return "Falta a nota: a despesa só é conferida quando a nota chegar.";
  const eu = n.votos.find((v) => v.eu);
  if (eu?.voto) return "Você já conferiu esta nota.";
  if (eu && eu.id === n.lancadaPor.id) return "Você lançou esta nota: quem confere são os outros conselheiros.";
  if (!eu) return "Quem confere são os 3 titulares do Conselho Fiscal.";
  return "Esta nota não espera a sua conferência agora.";
}
export function anexoDaNota(n: Pick<NotaFech, "comprovante" | "arquivo" | "natureza" | "valor">): { nome: string; sub: string } | null {
  if (!n.comprovante) return null;
  return { nome: n.arquivo ?? "comprovante", sub: `o comprovante da ${n.natureza === "entrada" ? "entrada" : "despesa"} · ${emReais(n.valor)}` };
}

// ---- a tabela da congregação e da Geral ----
export function marcaDaNota(n: Pick<NotaFech, "estado" | "confere" | "correcao" | "despesa">): { tipo: "travada" | "problema" | "correcao" | "semNota" | "bolinhas"; confere: number } {
  if (n.correcao) return { tipo: "correcao", confere: n.confere };
  if (n.estado === "travada") return { tipo: "travada", confere: n.confere };
  if (n.estado === "problema") return { tipo: "problema", confere: n.confere };
  if (n.despesa && !n.despesa.nota) return { tipo: "semNota", confere: n.confere };
  return { tipo: "bolinhas", confere: n.confere };
}
/** a congregação vê as notas dela: o nome dela sai da frente ("1º repasse: dízimos e ofertas") */
/** a ordem das notas: a tabela do notebook do dia 1 em diante, a lista do celular das mais novas primeiro (o desenho) */
export function notasDaTabela<N extends Pick<NotaFech, "dia" | "id">>(notas: readonly N[], celular: boolean): N[] {
  const sinal = celular ? -1 : 1;
  return [...notas].sort((a, b) => sinal * ((a.dia ?? "").localeCompare(b.dia ?? "") || a.id.localeCompare(b.id)));
}
export const tituloNaTabela = (n: Pick<NotaFech, "tipo" | "titulo">, nivel: NivelDoFechamento): string =>
  nivel === "local" && n.tipo === "REPASSE" ? n.titulo.split(" · ").slice(1).join(" · ") || n.titulo : n.titulo;
export const acaoDaLinha = (n: Pick<NotaFech, "estado" | "possoResponder" | "possoPedirCorrecao">): string =>
  n.estado === "problema" && n.possoResponder ? "Corrigir ›" : n.possoPedirCorrecao ? "Pedir correção" : "";
export function avisoDoLocal(x: { readonly mes: string; readonly estado: EstadoDoMesFechamento; readonly fechadoEm: string | null }, celular: boolean): { forte: string; resto: string } {
  const nome = NomeDoMes(x.mes);
  if (x.estado === "fechado") return { forte: `${nome} fechado pelo Conselho Fiscal${x.fechadoEm ? ` em ${dataBr(x.fechadoEm)}` : ""}:`, resto: "nada mais muda nas notas dele." };
  const aberto = x.estado === "reaberto" ? "foi reaberto" : "continua aberto";
  return celular ? { forte: "", resto: `${nome} ${aberto}: lance normalmente.` }
    : { forte: `${nome} ${aberto}:`, resto: "lance normalmente. A nota que 2 dos 3 conselheiros conferiram fica travada." };
}
/** os 2 números do celular (a congregação e a área): "11 de 14 · notas travadas" e "1 · com problema" */
export type NumeroCelular = Omit<Numero, "sub">;
export function numerosDoLocalCelular(notas: readonly Pick<NotaFech, "estado">[]): NumeroCelular[] {
  const t = notas.filter((n) => n.estado === "travada").length, p = notas.filter((n) => n.estado === "problema").length;
  return [{ valor: `${t} de ${notas.length}`, rotulo: "notas travadas", tom: "" }, { valor: String(p), rotulo: "com problema", tom: "verm" }];
}
export const travadaTexto = (nivel: NivelDoFechamento): string => (nivel === "geral"
  ? "Ninguém muda. Se tiver erro, abra a nota e peça a correção, com a justificativa: o Conselho Fiscal confere de novo, e a nota é corrigida sem estorno."
  : "Ninguém muda. Se o repasse travado tiver erro, avise a Tesouraria Geral: só o Conselho Fiscal, reabrindo o mês, muda o que já travou.");
export function problemaTexto(n: Pick<NotaFech, "problema">): { quem: string; motivo: string } | null {
  if (!n.problema) return null;
  return { quem: `${n.problema.nome}, ${diaHora(n.problema.em)}:`, motivo: `“${n.problema.motivo}”` };
}

// ---- a área ----
export function numerosDaArea(mes: string, cs: readonly CongregacaoDoFech[]): Numero[] {
  const s = (k: "notas" | "travadas" | "conferencia" | "problema") => String(cs.reduce((t, c) => t + c[k], 0));
  return [{ valor: s("notas"), rotulo: `Notas da área em ${nomeDoMes(mes)}`, sub: "até agora", tom: "" }, { valor: s("travadas"), rotulo: "Travadas", sub: "2 de 3 conferiram", tom: "verde" },
    { valor: s("conferencia"), rotulo: "Em conferência", sub: "esperando os conselheiros", tom: "" }, { valor: s("problema"), rotulo: "Com problema", sub: "a congregação corrige", tom: "verm" }];
}
/** os 2 números do celular da área: "41 de 51 · notas travadas" e "2 · com problema" */
export function numerosDaAreaCelular(cs: readonly CongregacaoDoFech[]): NumeroCelular[] {
  const t = cs.reduce((x, c) => x + c.travadas, 0), n = cs.reduce((x, c) => x + c.notas, 0), p = cs.reduce((x, c) => x + c.problema, 0);
  return [{ valor: `${t} de ${n}`, rotulo: "notas travadas", tom: "" }, { valor: String(p), rotulo: "com problema", tom: "verm" }];
}
export const subDaLinhaArea = (c: CongregacaoDoFech): string => `${c.travadas} de ${c.notas} travadas${c.problema ? ` · ${c.problema} com problema` : ""}`;

// ---- o pedido de correção (a Tesouraria Geral) ----
/** "diferença + R$ 36,00" (vazio enquanto o valor certo não está escrito) */
export function diferencaTexto(antes: number, depois: number | null): string {
  if (depois === null || depois === antes) return "";
  return `diferença ${depois > antes ? "+" : "−"} ${emReais(Math.abs(depois - antes))}`;
}
export const etiquetaTravada = (n: Pick<NotaFech, "travadaEm">): string => (n.travadaEm ? `travada em ${diaHora(n.travadaEm).slice(0, 5)}` : "travada");
export const subDoPedido = (x: { readonly mes: string; readonly hoje: string; readonly hora: string }): string =>
  `Fechamento do mês · ${nomeDoMes(x.mes)} continua aberto · ${diaComSemana(x.hoje)}, ${x.hora}`;
export function fatosDoPedido(n: NotaFech, celular: boolean): [string, string][] {
  const conferiram = n.votos.filter((v) => v.voto === "CONFERE" && v.em).map((v) => `${nomeCurto(v.nome)} (${diaHora(v.em).slice(0, 5)})`);
  const f: [string, string][] = [["Dia", dataBr(n.dia)], ["Lançada por", `${n.lancadaPor.nome} · ${n.lancadaPor.de}`], ["Centro de custo", n.centro],
    ["Conferida por", juntar(conferiram) || "—"]];
  return celular ? f.slice(0, 2) : f;
}
/** o pedido antes de mandar (o servidor confere de novo): "" = pode mandar */
export function conferirPedido(x: { readonly antes: number; readonly valor: string; readonly justificativa: string }): string {
  const v = centavos(x.valor);
  if (v === null || v <= 0) return "Escreva o valor certo.";
  if (v === x.antes) return "O valor certo é igual ao de agora.";
  if (!x.justificativa.trim()) return "Escreva a justificativa: o Conselho Fiscal confere com ela.";
  return "";
}

// ---- o Conselho confere o pedido de correção ----
export const tituloDaCorrecao = (titulo: string): string => `Pedido de correção: ${titulo}`;
export function subDaCorrecao(c: Pick<CorrecaoPedida, "pedidaPor" | "pedidaEm">, x: { readonly hoje: string; readonly hora: string }): string {
  const [d, h] = diaHora(c.pedidaEm).split(" ");
  return `pedido por ${c.pedidaPor.nome} (Tesouraria Geral) em ${d}, ${h} · ${diaComSemana(x.hoje)}, ${x.hora}`;
}
export function etiquetaDaCorrecao(c: { readonly situacao: string; readonly votos: readonly { readonly voto: string | null }[] }): { texto: string; tom: Tom } {
  if (c.situacao === "ACEITA") return { texto: "aceita", tom: "verde" };
  if (c.situacao === "RECUSADA") return { texto: "não aceita", tom: "verm" };
  const n = c.votos.filter((v) => v.voto === "ACEITA").length;
  return { texto: `${n} de 3 ${n === 1 ? "aceitou" : "aceitaram"}`, tom: "ouro" };
}
export function votosDaCorrecao(c: { readonly possoVotar: boolean; readonly votos: readonly VotoDaCorrecao[] }): LinhaDeVoto[] {
  return c.votos.map((v) => {
    const nome = v.eu ? `${v.nome} (você)` : v.nome;
    if (v.voto === "ACEITA") return { id: v.id, nome, estado: "sim", texto: `aceitou · ${diaHora(v.em)}` };
    if (v.voto === "RECUSA") return { id: v.id, nome, estado: "nao", texto: `não aceitou · ${diaHora(v.em)}` };
    if (v.eu && c.possoVotar) return { id: v.id, nome, estado: "voce", texto: "falta o seu" };
    return { id: v.id, nome, estado: "falta", texto: "ainda não" };
  });
}
/** a trilha: a hora, quem (em negrito) e o resto do texto */
export function linhasDaTrilha(t: readonly { readonly em: string; readonly quem: string; readonly texto: string }[]): { quando: string; quem: string; resto: string }[] {
  return t.map((x) => (x.quem && x.texto.startsWith(x.quem) ? { quando: diaHora(x.em), quem: x.quem, resto: x.texto.slice(x.quem.length) }
    : { quando: diaHora(x.em), quem: "", resto: x.texto }));
}

// ---- o fechamento final ----
export const PASSOS_FINAL: readonly (readonly [string, string])[] = [["Notas entram", "conferidas ao vivo"], ["Travadas", "2 de 3 em cada nota"],
  ["Correções", "pedidas e conferidas"], ["Fechamento final", "o voto da maioria"], ["Fechado", "nada mais entra"]];
export const estadoDoPassoFinal = (i: number, estado: EstadoDoMesFechamento): "ok" | "agora" | "depois" =>
  estado === "fechado" ? "ok" : i < 3 ? "ok" : i === 3 ? "agora" : "depois";
export const tituloDoFinal = (mes: string): string => `Fechamento final: ${mesDoAno(mes)}`;
export const subDoFinal = (x: { readonly hoje: string; readonly hora: string }): string =>
  `com tudo conferido, perto da prestação de contas · ${diaComSemana(x.hoje)}, ${x.hora}`;
export function etiquetaDasTravadas(notas: readonly Pick<NotaFech, "estado" | "conta" | "despesa">[]): { texto: string; tom: Tom } {
  const contam = notas.filter((n) => n.conta !== false && !(n.despesa && !n.despesa.nota)); // a despesa sem a nota não segura o mês
  const t = contam.filter((n) => n.estado === "travada").length;
  return { texto: `Notas travadas: ${t} de ${contam.length}`, tom: t === contam.length ? "verde" : "ouro" };
}
type Final = NonNullable<PainelFechamento["final"]>;
export function votosDoFinal(f: Pick<Final, "votos" | "possoVotar">): LinhaDeVoto[] {
  return f.votos.map((v) => {
    const nome = v.eu ? `${v.nome} (você)` : v.nome;
    if (v.voto === "FECHAR") return { id: v.id, nome, estado: "sim", texto: `votou: fechar · ${diaHora(v.em)}` };
    if (v.voto === "AINDA_NAO") return { id: v.id, nome, estado: "nao", texto: `ainda não: ${v.motivo ?? ""}` };
    if (v.eu && f.possoVotar) return { id: v.id, nome, estado: "voce", texto: "falta o seu voto" };
    return { id: v.id, nome, estado: "falta", texto: "ainda não votou" };
  });
}
export function etiquetaDoVotoFinal(f: Pick<Final, "votos">, estado: EstadoDoMesFechamento): { texto: string; tom: Tom } {
  if (estado === "fechado") return { texto: "Fechado", tom: "verde" };
  return { texto: `Votando · ${f.votos.filter((v) => v.voto === "FECHAR").length} de 3`, tom: "ouro" };
}
/** "2026-12-18" → "sexta, 18/12" */
export const prestacaoTexto = (dia: string): string => diaComSemana(dia).replace(/\/\d{4}$/, "");
export function avisoDoFinal(mes: string, celular: boolean): { forte: string; resto: string } {
  const nome = nomeDoMes(mes);
  return celular ? { forte: `Fechado, nada mais entra em ${nome}.`, resto: "Reabrir só com a maioria e o Ministério." }
    : { forte: `Fechado, nada mais entra em ${nome}:`, resto: `o que chegar depois cai em ${nomeDoMes(proximoMes(mes))}. Reabrir só com a maioria do Conselho Fiscal e a autorização do Ministério, com a data.` };
}
/** o cartão do voto sem os botões: o porquê (ou o voto que já foi dado) */
export function notaSemVotoFinal(f: Pick<Final, "acabou" | "anteriorFechado" | "possoVotar" | "votos" | "corrigiNaReabertura">,
  x: { readonly mes: string; readonly estado: EstadoDoMesFechamento; readonly souConselheiro: boolean }): string {
  if (x.estado === "fechado") return `${NomeDoMes(x.mes)} está fechado: nada mais entra.`;
  if (!x.souConselheiro) return "Quem vota são os 3 titulares do Conselho Fiscal.";
  if (f.corrigiNaReabertura) return `Você corrigiu folha de ${nomeDoMes(x.mes)} na reabertura: o novo fechamento é votado pelos outros conselheiros.`;
  if (!f.acabou) return `O voto final é depois do fim de ${nomeDoMes(x.mes)}.`;
  if (!f.anteriorFechado) return `Feche ${nomeDoMes(mesAnterior(x.mes))} antes de ${nomeDoMes(x.mes)}.`;
  const meu = f.votos.find((v) => v.eu);
  if (meu?.voto === "FECHAR") return "Você votou pelo fechamento. Pode mudar o voto até o mês fechar.";
  if (meu?.voto === "AINDA_NAO") return "Você votou: ainda não. Pode mudar o voto até o mês fechar.";
  return "";
}
/** #159 (o I1 do portão): as folhas que a Geral corrigiu no mês reaberto, como quem vota o novo fechamento as lê ("Folha 70.054 · Vila Nova",
 *  "valor 200,00 → 100,00", "Rute Santos · 12/03 10h05: “o motivo”") */
export const linhasDasCorrigidas = (l: readonly CorrigidaNaReabertura[]): { titulo: string; muda: string; quem: string }[] =>
  l.map((x) => ({ titulo: `Folha ${folhaTxt(x.folha)} · ${x.congregacao}`,
    muda: [mudouNaCorrecao(x.antes, x.depois), x.mudouQuem ? "o nome de quem deu" : ""].filter(Boolean).join("; "),
    quem: `${x.por ?? "—"} · ${diaHora(x.em)}: “${x.motivo}”` }));

// ---- reabrir o mês fechado ----
export const tituloDaReabertura = (mes: string): string => `Reabrir ${mesDoAno(mes)}`;
export const subDaReabertura = (x: { readonly hoje: string; readonly hora: string }): string =>
  `mês fechado só reabre com a maioria do Conselho Fiscal e a autorização do Ministério · ${diaComSemana(x.hoje)}, ${x.hora}`;
const reabrem = (r: Pick<ReaberturaFech, "votos">): number => r.votos.filter((v) => v.voto === "REABRIR").length;
export function passosDaReabertura(r: Pick<ReaberturaFech, "votos" | "ministerio">, celular: boolean): { ok: boolean; texto: string }[] {
  const n = reabrem(r);
  return [{ ok: n >= 2, texto: celular ? `A maioria do Conselho Fiscal votou (${Math.max(n, 2)} de 3)` : `A maioria do Conselho Fiscal votou pela reabertura (${Math.max(n, 2)} de 3)` },
    { ok: !!r.ministerio, texto: celular ? "A autorização do Ministério, com a data" : "A autorização do Ministério registrada, com a data" }];
}
export function votosDaReabertura(r: Pick<ReaberturaFech, "votos" | "situacao"> | null, cons: readonly ConselheiroFech[], eu: number): LinhaDeVoto[] {
  return cons.map((c) => {
    const v = r?.votos.find((x) => x.membro === c.id);
    const nome = c.id === eu ? `${c.nome} (você)` : c.nome;
    if (v) return { id: c.id, nome, estado: v.voto === "REABRIR" ? "sim" : "nao", texto: `${v.voto === "REABRIR" ? "reabrir" : "não reabrir"} · ${diaHora(v.em).slice(0, 5)}` };
    if (c.id === eu && r?.situacao === "PEDIDA") return { id: c.id, nome, estado: "voce", texto: "falta o seu voto" };
    return { id: c.id, nome, estado: "falta", texto: "ainda não votou" };
  });
}
export function etiquetaDaReabertura(r: Pick<ReaberturaFech, "votos">): { texto: string; tom: Tom } {
  const n = reabrem(r);
  return n >= 2 ? { texto: `${n} de 3 · maioria`, tom: "verde" } : { texto: `${n} de 3`, tom: "ouro" };
}
/** os botões do voto da reabertura: no notebook, sempre; no celular, só enquanto a maioria não chegou (o desenho do celular, com 2 de 3, não tem) */
export const botoesDaReabertura = (r: Pick<ReaberturaFech, "votos">, celular: boolean): boolean => !celular || reabrem(r) < 2;
export function pedidoDaReabertura(r: Pick<ReaberturaFech, "pedidaPor" | "pedidaEm" | "motivo">): { quem: string; quando: string; motivo: string } {
  const [d, h] = diaHora(r.pedidaEm).split(" ");
  return { quem: r.pedidaPor.nome, quando: `${d}, ${h}`, motivo: r.motivo };
}
export function trilhaDaReabertura(ult: { readonly mes: string; readonly fechadoEm: string | null }, r: ReaberturaFech | null): { quando: string; quem: string; resto: string }[] {
  const t: { em: string; quem: string; resto: string }[] = [];
  if (ult.fechadoEm) t.push({ em: ult.fechadoEm, quem: "", resto: `${NomeDoMes(ult.mes)} fechado pelo Conselho Fiscal` });
  if (r) {
    t.push({ em: r.pedidaEm, quem: r.pedidaPor.nome, resto: " pediu a reabertura, com o motivo" });
    let sim = 0;
    for (const v of [...r.votos].sort((a, b) => a.em.localeCompare(b.em))) {
      if (v.voto === "REABRIR") sim += 1;
      t.push({ em: v.em, quem: v.nome, resto: v.voto === "REABRIR" ? ` votou: reabrir${sim === 2 ? ". Maioria (2 de 3)" : ""}` : " votou: não reabrir" });
    }
    if (r.ministerio && r.ministerioEm) t.push({ em: r.ministerioEm, quem: "", resto: `A autorização do Ministério registrada: reunião de ${dataBr(r.ministerio)}` });
    if (r.situacao === "REABERTA" && r.decididaEm) t.push({ em: r.decididaEm, quem: "", resto: `${NomeDoMes(ult.mes)} reaberto` });
    if (r.situacao === "NEGADA" && r.decididaEm) t.push({ em: r.decididaEm, quem: "", resto: "A reabertura não passou: a maioria votou não" });
  }
  return t.map((x) => ({ quando: diaHora(x.em), quem: x.quem, resto: x.resto }));
}

// ---- a vista que abre ----
export type VistaDoConselho = "auditoria" | "final" | "reabrir";
/** o conselheiro começa onde há o que fazer: a reabertura pedida; depois do fim do mês, sem nota esperando por ele, o fechamento final; senão, a auditoria */
export function vistaInicial(p: Pick<PainelFechamento, "nivel" | "notas" | "estado"> & { readonly correcoesPedidas: readonly Pick<CorrecaoPedida, "possoVotar">[];
  readonly final?: { readonly acabou: boolean } | undefined; readonly ultimoFechado?: { readonly reabertura: Pick<ReaberturaFech, "situacao"> | null } | null }): VistaDoConselho {
  if (p.nivel !== "conselho") return "auditoria";
  if (p.ultimoFechado?.reabertura?.situacao === "PEDIDA") return "reabrir";
  const esperando = p.notas.some((n) => n.possoConferir) || p.correcoesPedidas.some((c) => c.possoVotar);
  return p.final?.acabou && !esperando ? "final" : "auditoria";
}
/** o dia de um instante, para quem precisa comparar com hoje */
export const diaDoInstante = diaDe;
