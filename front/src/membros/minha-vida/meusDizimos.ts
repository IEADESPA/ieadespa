// O dízimo digital do lado do membro (FASE 10, Financeiro, incremento 4; rodada 22 "r22-dizimo-digital", opção 1, nível "membro"): a leitura e o
// informe de Pix na rota meu-dizimo-digital/{matricula} e o formato dos campos. Fica na pasta da Minha vida (vai no pedaço dela): nada do
// Financeiro entra no pedaço de Membros.
import { pedir } from "../../comum/api";

export type SituacaoMeuPix = "INFORMADO" | "LIGADO" | "EXCLUIDO";
export interface MeuPix {
  readonly id: number;
  /** em centavos */
  readonly valor: number;
  /** "AAAA-MM-DDTHH:MM", a hora de Brasília */
  readonly pixEm: string;
  readonly situacao: SituacaoMeuPix;
  /** 1 informado, 2 o recibo de papel escrito; 0 o excluído */
  readonly passo: number;
  readonly folha: number | null;
  readonly bloco: number | null;
  readonly motivo: string | null;
}
export interface MeusPix { readonly conta: string; readonly congregacao: string | null; readonly digitais: readonly MeuPix[] }

const rota = (matricula: string) => `/meu-dizimo-digital/${encodeURIComponent(matricula)}`;
export const lerMeusPix = (matricula: string) => pedir<MeusPix & { sucesso: true }>(rota(matricula));
export const informarPix = (matricula: string, valor: string, pixEm: string) =>
  pedir<{ sucesso: true; id: number; mensagem: string }>(rota(matricula), { metodo: "POST", corpo: { valor, pixEm } });

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const dois = (n: number) => String(n).padStart(2, "0");

/** 35000 → "R$ 350,00" */
export function emReais(centavos: number): string {
  const v = Math.abs(Math.trunc(centavos));
  return `R$ ${centavos < 0 ? "-" : ""}${Math.trunc(v / 100).toLocaleString("pt-BR")},${dois(v % 100)}`;
}
/** "2026-11-18T21:12" → "qua 18/11, 21h12" */
export function quandoPix(pixEm: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(pixEm);
  if (!m) return "";
  const dia = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${SEMANA[dia.getUTCDay()]} ${m[3]}/${m[2]}, ${m[4]}h${m[5]}`;
}
/** 70044 → "70.044" (o número da folha e do bloco, como no papel) */
export const numeroPapel = (n: number): string => n.toLocaleString("pt-BR");

/** o valor como o servidor aceita: "350", "350,00", "1.250,50" (o "R$" na frente é tirado); null quando não vale */
export function valorParaEnviar(texto: string): string | null {
  const t = texto.trim().replace(/^R\$\s*/, "");
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(t)) return null;
  return /^[0.,]+$/.test(t) ? null : t;
}

export interface Agora { readonly ano: number; readonly mes: number; readonly dia: number; readonly hora: number; readonly minuto: number }
/** agora, na hora de Brasília (o Pix é informado com a hora do Brasil, onde quer que o celular esteja) */
export function agoraBrasilia(): Agora {
  const p = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date());
  const v = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return { ano: v("year"), mes: v("month"), dia: v("day"), hora: v("hour"), minuto: v("minute") };
}
/** o texto do campo "Dia e hora do Pix": "18/11, 21h12" */
export const textoDoPix = (a: Agora): string => `${dois(a.dia)}/${dois(a.mes)}, ${dois(a.hora)}h${dois(a.minuto)}`;

/**
 * O "Dia e hora do Pix" digitado ("18/11, 21h12", "18/11 21:12" ou "18/11/2026, 21h12") → "2026-11-18T21:12"; null quando não é um dia e uma
 * hora que existem. Sem o ano, vale o deste ano; um mês depois do de agora é do ano passado (em janeiro, "28/12" é dezembro do ano passado).
 * Se o dia é deste mês ou do anterior, quem confere é o servidor (a mensagem dele aparece embaixo do botão).
 */
export function lerPixEm(texto: string, agora: Agora): string | null {
  const m = /^\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\s*,?\s*(?:às\s*)?(\d{1,2})\s*[h:]\s*(\d{2})\s*$/i.exec(texto);
  if (!m) return null;
  const dia = Number(m[1]), mes = Number(m[2]), hora = Number(m[4]), minuto = Number(m[5]);
  if (mes < 1 || mes > 12 || dia < 1 || hora > 23 || minuto > 59) return null;
  const ano = m[3] ? Number(m[3]) : mes > agora.mes ? agora.ano - 1 : agora.ano;
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return `${ano}-${dois(mes)}-${dois(dia)}T${dois(hora)}:${dois(minuto)}`;
}
