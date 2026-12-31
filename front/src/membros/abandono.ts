// O abandono, do lado da tela (FASE 10, Membros, missão B, fatia 4, #78; r29-abandono e r31-abandono): a congregação pede, a pessoa tem 15 dias para se
// manifestar, a Geral confere e a Câmara de liderança aprova na reunião. As rotas: api/Abandono e api/MeuAvisoAbandono. A regra mora no servidor
// (api/shared/abandono.js); aqui ficam só as frases.
import { pedir, qs, type Resultado } from "../comum/api";
import { ponte } from "../comum/ponte";
import { dataBr } from "../comum/formato";
import type { TomChip } from "../comum/tipos";
import { listaComE, noMeioDaFrase, type Sexo } from "./minha-vida/saida";
import { diaCurto } from "./saidas";

export type OndeEsta = "PRAZO" | "GERAL" | "CAMARA" | "APROVADO" | "DEVOLVIDO" | "NAO_APROVADO" | "ARQUIVADO";
export interface CasoNaLista {
  readonly id: number;
  readonly onde: OndeEsta;
  readonly membroId: number;
  readonly nome: string;
  readonly sexo: Sexo;
  readonly departamento: string | null;
  readonly congregacao: string | null;
  readonly area: string | null;
  readonly semComunhaoDesde: string | null;
  readonly diasSemComunhao: number | null;
  readonly pedidoPorId: number | null;
  readonly pedidoPor: string | null;
  readonly pedidoOnde: string | null;
  readonly pedidoEm: string;
  readonly prazoAte: string | null;
  readonly resposta: "VOLTAR" | "PASTOR" | null;
  readonly respondidoEm: string | null;
  readonly conferidoPor: string | null;
  readonly conferidoEm: string | null;
  readonly reuniao: string | null;
  readonly ata: string | null;
  readonly registradoPor: string | null;
  /** o dia em que a pessoa foi avisada da aprovação: dele contam o recurso e o apagamento; null nos casos de antes desta regra */
  readonly cienciaEm: string | null;
  readonly recursoAte: string | null;
  readonly motivoDevolucao: string | null;
  readonly encerradoEm: string | null;
  readonly motivoEncerramento: "VOLTOU" | "CARTA" | "FALECEU" | null;
  readonly cargos: readonly string[];
  readonly semComunhao: boolean;
}
export interface Tentativa { readonly canal: string; readonly dia: string }
export interface Caso extends CasoNaLista { readonly tentativas: readonly Tentativa[]; readonly cargosDeHoje: readonly string[] }
export interface NoRadar {
  readonly membroId: number;
  readonly nome: string;
  readonly departamento: string | null;
  readonly congregacao: string;
  readonly desde: string;
  readonly dias: number;
  /** o dia em que, num pedido anterior, a pessoa respondeu que queria voltar */
  readonly quisVoltarEm: string | null;
}
export interface PainelDoAbandono {
  readonly hoje: string;
  readonly euId: number;
  /** é da Geral, com a permissão de decidir: confere, devolve, arquiva e registra a reunião */
  readonly decide: boolean;
  readonly casos: readonly CasoNaLista[];
  readonly congregacoes: readonly { readonly nome: string; readonly area: string | null }[];
  readonly radar: readonly NoRadar[];
}
export interface PreviaDoPedido {
  readonly pessoa: { readonly membroId: number; readonly nome: string; readonly sexo: Sexo; readonly departamento: string | null; readonly congregacao: string };
  readonly semComunhaoDesde: string;
  readonly dias: number;
  readonly tentativas: readonly Tentativa[];
  readonly cargos: readonly string[];
  readonly prazoAte: string;
  readonly pedidoPor: { readonly nome: string; readonly onde: string };
}
export type ResultadoDaReuniao = "APROVADO" | "NAO_APROVADO" | "OUTRA";
/** pedidoOnde: de onde se pediu, quando não foi a congregação da pessoa ("Secretaria Geral") */
export interface MeuAviso { readonly congregacao: string | null; readonly pedidoOnde: string | null; readonly prazoAte: string | null; readonly resposta: "PASTOR" | null; readonly respondidoEm: string | null; readonly pastor: string | null }

export const lerPainel = (): Promise<Resultado<PainelDoAbandono>> => pedir<PainelDoAbandono>("/abandono");
export const lerCaso = (id: number): Promise<Resultado<{ hoje: string; caso: Caso }>> => pedir(`/abandono/caso/${id}`);
export const lerPrevia = (membroId: number): Promise<Resultado<PreviaDoPedido>> => pedir<PreviaDoPedido>(`/abandono/previa/${membroId}`);
export const pedirAbandono = (membroId: number): Promise<Resultado<{ id: number; prazoAte: string; aviso: "EMAIL" | "NAO_SAIU" | "SEM_EMAIL" }>> =>
  pedir("/abandono/pedir", { metodo: "POST", corpo: { membroId } });
export const decidir = (acao: "conferir" | "devolver" | "arquivar", id: number, motivo = ""): Promise<Resultado<unknown>> =>
  pedir(`/abandono/${acao}`, { metodo: "POST", corpo: acao === "devolver" ? { id, motivo } : { id } });
export const registrarReuniao = (reuniao: { readonly data: string; readonly ata: string; readonly casos: readonly { readonly id: number; readonly resultado: ResultadoDaReuniao }[] }):
  Promise<Resultado<{ aprovados: number; naoAprovados: number; /** os aprovados a quem o e-mail não chegou */ semAviso: readonly string[] }>> => pedir("/abandono/reuniao", { metodo: "POST", corpo: reuniao });
export const lerMeuAviso = (): Promise<Resultado<{ hoje: string; aviso: MeuAviso | null }>> => pedir("/meu-aviso-abandono" + qs({ matricula: ponte().sessao().matricula }));
export const responderAviso = (resposta: "VOLTAR" | "PASTOR"): Promise<Resultado<unknown>> =>
  pedir("/meu-aviso-abandono/responder", { metodo: "POST", corpo: { matricula: ponte().sessao().matricula, resposta } });

export const PASSOS = [["A congregação pede", "a secretaria"], ["O aviso e os 15 dias", "a pessoa se manifesta"], ["A Geral confere", "quem pediu não confere"],
  ["A Câmara aprova", "na reunião, com a ata"], ["Cabe recurso", "à Assembleia, em 30 dias"]] as const;
/** o passo do caminho em que um caso está; o que terminou sem saída volta ao começo */
export const passoDe = (onde: OndeEsta): number => ({ PRAZO: 2, GERAL: 3, CAMARA: 4, APROVADO: 5, DEVOLVIDO: 1, NAO_APROVADO: 4, ARQUIVADO: 1 })[onde];

export const pronome = (s: Sexo): "ele" | "ela" | "a pessoa" => (s === "M" ? "ele" : s === "F" ? "ela" : "a pessoa");
const maiuscula = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const primeiro = (nome: string): string => nome.trim().split(/\s+/)[0] ?? nome;
/** "do Jonas", "da Neide"; sem o sexo na ficha, "de Alcione" */
export const deQuem = (nome: string, s: Sexo): string => `${s === "M" ? "do" : s === "F" ? "da" : "de"} ${nome}`;
export const doPrimeiroNome = (nome: string, s: Sexo): string => deQuem(primeiro(nome), s);

/** onde está o caso, por extenso (a tabela da área) e curto (o celular) */
export function etiqueta(c: CasoNaLista): { readonly texto: string; readonly curto: string; readonly tom: TomChip } {
  const reuniao = `na reunião de ${dataBr(c.reuniao)}, ata nº ${c.ata ?? "—"}`;
  switch (c.onde) {
    case "PRAZO": return { texto: `15 dias correndo, até ${diaCurto(c.prazoAte ?? "")}`, curto: "15 dias correndo", tom: "pendente" };
    case "GERAL": return { texto: "a Geral está conferindo", curto: "na Geral", tom: "pendente" };
    case "CAMARA": return { texto: "aguardando a Câmara", curto: "aguardando a Câmara", tom: "info" };
    case "APROVADO": return { texto: c.ata ? `aprovado ${reuniao}` : `aprovado em ${dataBr(c.reuniao)}`, curto: "aprovado", tom: "atrasado" };
    case "NAO_APROVADO": return { texto: `não aprovado ${reuniao}`, curto: "não aprovado", tom: "verde" };
    case "DEVOLVIDO": return { texto: `devolvido pela Geral em ${diaCurto(c.encerradoEm ?? "")}`, curto: "devolvido", tom: "neutro" };
    case "ARQUIVADO": return { texto: c.motivoEncerramento === "CARTA" ? `arquivado: pediu a carta em ${diaCurto(c.encerradoEm ?? "")}` : c.motivoEncerramento === "FALECEU" ? "arquivado: a pessoa faleceu" : "arquivado: voltou a frequentar", curto: "arquivado", tom: "verde" };
  }
}
/** a linha de cada pedido na lista da congregação (r31AbLocal): o que aconteceu por último e a etiqueta */
export function naCongregacao(c: CasoNaLista, hoje: string): { readonly sub: string; readonly texto: string; readonly tom: TomChip } {
  const e = etiqueta(c), pedido = `pedido em ${diaCurto(c.pedidoEm)}`;
  switch (c.onde) {
    case "PRAZO": return { sub: pedido, texto: `15 dias, até ${diaCurto(c.prazoAte ?? "")}`, tom: e.tom };
    case "GERAL": return { sub: pedido, texto: e.texto, tom: e.tom };
    case "CAMARA": return { sub: `conferido pela Geral em ${diaCurto(c.conferidoEm ?? "")}`, texto: e.texto, tom: e.tom };
    case "APROVADO": return { sub: e.texto, texto: c.recursoAte && c.recursoAte >= hoje ? `recurso até ${diaCurto(c.recursoAte)}` : "aprovado", tom: e.tom };
    case "NAO_APROVADO": case "DEVOLVIDO": return { sub: e.texto, texto: e.curto, tom: e.tom };
    case "ARQUIVADO": return { sub: c.motivoEncerramento === "CARTA" ? `pediu a carta em ${diaCurto(c.encerradoEm ?? "")}` : `${c.motivoEncerramento === "FALECEU" ? "faleceu" : "voltou a frequentar"} em ${diaCurto(c.encerradoEm ?? "")}`, texto: e.curto, tom: e.tom };
  }
}

export type Fato = readonly [string, string];
/** "2 vezes: Telefone em 15/09 e WhatsApp em 02/10" (os nomes dos canais oficiais) */
export function contatos(t: readonly Tentativa[]): string {
  return !t.length ? "nenhum contato registrado" : `${t.length} ${t.length === 1 ? "vez" : "vezes"}: ${listaComE(t.map((x) => `${x.canal} em ${diaCurto(x.dia)}`))}`;
}
const semComunhao = (desde: string | null, dias: number | null): string => (desde ? `${dataBr(desde)}${dias === null ? "" : ` (${dias} dias)`}` : "sem data na ficha");
export const fatosDoPedido = (p: PreviaDoPedido): readonly Fato[] => [["Sem comunhão desde", semComunhao(p.semComunhaoDesde, p.dias)], ["Tentou contato", contatos(p.tentativas)],
  ["Cargo", p.cargos.length ? listaComE(p.cargos.map(noMeioDaFrase)) : "nenhum"], ["Pedido por", `${p.pedidoPor.nome}, ${p.pedidoPor.onde}`]];

function oAviso(c: CasoNaLista): string {
  const vencido = c.onde !== "PRAZO" && !["ARQUIVADO", "DEVOLVIDO"].includes(c.onde);
  const resposta = c.resposta === "PASTOR" ? `; em ${diaCurto(c.respondidoEm ?? "")}, pediu para conversar com o pastor`
    : c.resposta === "VOLTAR" ? `; em ${diaCurto(c.respondidoEm ?? "")}, disse que quer voltar a frequentar` : vencido ? ", sem resposta" : "";
  return `em ${diaCurto(c.pedidoEm)}; prazo ${vencido ? "vencido em" : "até"} ${diaCurto(c.prazoAte ?? "")}${resposta}`;
}
/** os fatos do caso aberto ao lado da lista */
export function fatosDoCaso(c: Caso, daGeral: boolean): readonly Fato[] {
  const f: Fato[] = [["Sem comunhão desde", semComunhao(c.semComunhaoDesde, c.diasSemComunhao)],
    ["Pedido por", `${[c.pedidoPor, c.pedidoOnde].filter(Boolean).join(", ") || "sem registro"}, em ${diaCurto(c.pedidoEm)}`], ["O aviso", oAviso(c)]];
  if (daGeral || c.onde === "PRAZO") f.push(["Tentou contato", contatos(c.tentativas)]);
  if (c.conferidoEm) f.push(["Conferido", `${daGeral && c.conferidoPor ? `por ${c.conferidoPor}, Secretaria Geral,` : "pela Secretaria Geral"} em ${diaCurto(c.conferidoEm)}`]);
  if (c.onde === "CAMARA") f.push(["A Câmara", "vai para a próxima reunião da Câmara de liderança"]);
  if (c.onde === "NAO_APROVADO") f.push(["A Câmara", etiqueta(c).texto]);
  if (c.onde === "DEVOLVIDO") f.push(["Devolvido", `pela Secretaria Geral em ${diaCurto(c.encerradoEm ?? "")}`], ["O motivo", c.motivoDevolucao ?? ""]);
  if (c.onde === "ARQUIVADO") f.push(["Arquivado", naCongregacao(c, "").sub]);
  return f;
}

type LinhaVai = { readonly icone: string; readonly texto: string };
/** "Ao pedir" (r29AbLocal, com a conferência da Geral e a Câmara da r31) */
export function aoPedir(p: PreviaDoPedido): readonly LinhaVai[] {
  const { nome, sexo } = p.pessoa, art = sexo === "M" ? "O " : sexo === "F" ? "A " : "";
  return [{ icone: "envelope", texto: `${art}${primeiro(nome)} recebe o aviso e tem 15 dias, até ${dataBr(p.prazoAte)}, para se manifestar` },
    { icone: "pessoa", texto: `Se ${pronome(sexo)} voltar a frequentar ou pedir a carta, o pedido é arquivado` },
    { icone: "escudo", texto: "Depois dos 15 dias, a Secretaria Geral confere e a Câmara de liderança aprova; quem pediu não confere" }];
}
export const aoConferir = (c: Caso): readonly LinhaVai[] => [
  { icone: "escudo", texto: "O caso vai para a próxima reunião da Câmara de liderança: fica “aguardando a Câmara”" },
  { icone: "pessoa", texto: `Até a Câmara aprovar, ${pronome(c.sexo)} continua no rol${c.congregacao ? ` de ${c.congregacao}` : ""}` },
  { icone: "doc", texto: "Depois da reunião, a Secretaria Geral registra a data e o número da ata" }];

/** o caminho do caso aprovado (r31AbFeito) */
export function caminhoDoCaso(c: Caso): readonly Fato[] {
  const f: Fato[] = [[diaCurto(c.pedidoEm), `pedido${c.pedidoPor ? ` por ${[c.pedidoPor, c.pedidoOnde].filter(Boolean).join(", ")}` : ""}`]];
  if (c.resposta === "PASTOR" && c.respondidoEm) f.push([diaCurto(c.respondidoEm), "pediu para conversar com o pastor"]);
  if (c.prazoAte) f.push([diaCurto(c.prazoAte), `o prazo do aviso venceu${c.resposta ? "" : ", sem resposta"}`]);
  if (c.conferidoEm) f.push([diaCurto(c.conferidoEm), `conferido${c.conferidoPor ? ` por ${c.conferidoPor}` : ""}, Secretaria Geral`]);
  if (c.reuniao) f.push([diaCurto(c.reuniao), `${c.ata ? `aprovado na Câmara (ata nº ${c.ata})` : "homologado pela Geral"}${c.registradoPor ? `; registrou ${c.registradoPor}` : ""}`]);
  return f;
}
/** "O que aconteceu", no caso aprovado; no celular, só a saída e o recurso, como no desenho */
export function oQueAconteceu(c: Caso, celular: boolean): readonly LinhaVai[] {
  const lugar = c.congregacao ? ` de ${c.congregacao}` : "", cargos = listaComE(c.cargos.map(noMeioDaFrase));
  if (celular) return [{ icone: "pessoa", texto: `Saiu do rol${lugar} em ${diaCurto(c.reuniao ?? "")}` }, { icone: "balanca", texto: `Recurso à Assembleia até ${dataBr(c.recursoAte)}` }];
  return [{ icone: "pessoa", texto: `${maiuscula(pronome(c.sexo))} saiu do rol de membros${lugar} em ${dataBr(c.reuniao)}` },
    { icone: "maleta", texto: !c.cargos.length ? "Não tinha cargo: nada ficou vago" : c.cargos.length === 1 ? `O cargo que tinha ficou vago: ${cargos}` : `Os cargos que tinha ficaram vagos: ${cargos}` },
    { icone: "doc", texto: "Não há carta: a volta é pela secretaria, como qualquer um que volta" },
    { icone: "balanca", texto: `Cabe recurso à Assembleia até ${dataBr(c.recursoAte)}` },
    ...(c.cienciaEm ? [{ icone: "relogio", texto: `A partir de ${dataBr(c.recursoAte)}, os dados começam a ser apagados, sozinhos; com 1 ano, ficam só o nome e a matrícula` }] : [])];
}
/** "3 aprovados · 1 fica para outra reunião", aos pedaços: o que se decide (em negrito) e o que espera */
export function somaDaReuniao(r: readonly ResultadoDaReuniao[]): { readonly decididos: string; readonly espera: string } {
  const n = (x: ResultadoDaReuniao): number => r.filter((y) => y === x).length;
  const a = n("APROVADO"), nao = n("NAO_APROVADO"), o = n("OUTRA");
  return { decididos: [a || !nao ? `${a} ${a === 1 ? "aprovado" : "aprovados"}` : "", nao ? `${nao} ${nao === 1 ? "não aprovado" : "não aprovados"}` : ""].filter(Boolean).join(" · "),
    espera: !o ? "" : o === 1 ? "1 fica para outra reunião" : `${o} ficam para outra reunião` };
}
