// A conferência dos comprovantes dos departamentos (#194; r39-dinheiro): a parte da Geral e o que ficou no local, na conta da igreja. Os pedidos ao servidor
// (api/DepComprovantes/index.js) e os textos como a tela escreve. O dinheiro vem em centavos; o servidor confere tudo de novo.
import { pedir, qs } from "../comum/api";
import { mesLongo } from "../comum/formato";
import { emReais } from "./lancamentos";
import { dia, NIVEL, quando } from "../departamentos/relatorio";
import type { Destino, Passo } from "../departamentos/tipos";

export interface Foto {
  readonly id: number; readonly situacao: "PENDENTE" | "CONFERIDO" | "NAO_BATE"; readonly valor: number | null; readonly valorVisto: number | null; readonly motivo: string | null;
  readonly arquivo: string; readonly tipoDoArquivo: string | null; readonly enviadoEm: string; readonly conferidoEm: string | null; readonly conferidoPor: string | null;
  /** quanto se espera ver nesta foto */ readonly esperado: number | null;
}
/** uma parte de um relatório (a da Geral ou a do local): a conta e as fotos dela */
export interface Parte {
  readonly mes: string; readonly destino: Destino; readonly departamento: { readonly id: number; readonly nome: string; readonly sigla: string }; readonly congregacao: { readonly id: number; readonly nome: string };
  readonly total: number; readonly parte: number; readonly conta: string; readonly enviado: { readonly em: string; readonly por: string; readonly nivel: Passo["nivel"] } | null; readonly limiteDoLocal: string;
  readonly situacao: string; readonly comprovantes: readonly Foto[];
}
export interface Comprovantes {
  readonly hoje: string; readonly mes: string; readonly fila: readonly Parte[]; readonly lancados: readonly Parte[];
  readonly numeros: { readonly esperam: number; readonly naoBatem: number; readonly lancados: number; readonly nosGerais: number; readonly nosLocais: number };
}
export type Aba = "conferir" | "nao-bate" | "lancados";

const BASE = "/financeiro/comprovantes-departamentos";
const mandar = (acao: string, corpo: unknown) => pedir<{ mensagem: string }>(`${BASE}/${acao}`, { metodo: "POST", corpo });
export const lerComprovantes = (mes: string) => pedir<Comprovantes>(`${BASE}${qs({ mes })}`);
export const lerFoto = (id: number) => pedir<{ url: string; tipo: string | null }>(`${BASE}/foto${qs({ id })}`);
export const conferir = (id: number) => mandar("conferir", { id });
export const naoBate = (id: number, valorVisto: string, motivo: string) => mandar("nao-bate", { id, valorVisto, motivo });
export const estornar = (id: number, motivo: string) => mandar("estornar", { id, motivo });

export const chaveDa = (p: Parte): string => `${p.departamento.id}/${p.congregacao.id}/${p.destino}/${p.mes}`;
export const esperam = (p: Parte): Foto[] => p.comprovantes.filter((k) => k.situacao === "PENDENTE");
/** a fila de uma aba: numa parte com uma foto que não bateu, tudo espera o acerto */
export const daAba = (d: Comprovantes, aba: Aba, departamento: number | null): Parte[] =>
  d.fila.filter((p) => (p.situacao === "NAO_BATE") === (aba === "nao-bate") && (!departamento || p.departamento.id === departamento));

export function subDaLinha(p: Parte, mes: string): string {
  const ultima = p.comprovantes.at(-1);
  return [p.destino === "GERAL" ? p.conta : "o local, na conta da igreja", ultima ? `foto de ${quando(ultima.enviadoEm).slice(0, 5)}` : "", p.mes === mes ? "" : mesLongo(p.mes)].filter(Boolean).join(" · ");
}
export const tituloDaParte = (p: Parte, celular: boolean): string => `${celular ? "" : `${p.departamento.sigla} · `}${p.congregacao.nome} · ${p.destino === "GERAL" ? "para a Geral" : "o local, na conta"}`;
export const contaTexto = (p: Parte): string => `${emReais(p.parte)}: ${p.conta}${p.destino === "GERAL" ? `, a regra da ${p.departamento.sigla}` : ""}`;
export const enviadoTexto = (p: Parte): string => (p.enviado ? `${quando(p.enviado.em).slice(0, 5)}, por ${p.enviado.por}, ${NIVEL[p.enviado.nivel]}` : "");
const centroDa = (p: Parte): string => (p.destino === "GERAL" ? `${p.departamento.sigla} (Geral)` : `${p.departamento.sigla} · ${p.congregacao.nome}`);
/** o que o "conferido" lança sozinho: em que centro de custo, de onde veio e quanto */
export function lancamento(p: Parte): { centro: string; resto: string; valor: number } {
  const geral = p.destino === "GERAL";
  return { centro: geral ? centroDa(p) : `${centroDa(p)} (local)`, resto: `${geral ? `repasse de ${p.congregacao.nome}` : "o saldo do local"}, ${mesLongo(p.mes)}`, valor: esperam(p).reduce((s, k) => s + (k.esperado ?? 0), 0) };
}
export const avisoDoNaoBate = (p: Parte, hoje: string): string => `O aviso vai ao líder local, ao dirigente de ${p.congregacao.nome}, ao líder geral da ${p.departamento.sigla} e à Secretaria Geral. ${
  hoje <= p.limiteDoLocal ? `Até ${dia(p.limiteDoLocal)}, o local corrige o relatório.` : "O prazo do local já passou: quem confere o relatório corrige."}`;

export interface Lancado { readonly id: number; readonly quando: string; readonly centro: string; readonly deOnde: string; readonly valor: number; readonly quem: string; readonly parte: Parte; readonly foto: Foto }
const lancadosDe = (d: Comprovantes, departamento: number | null) => d.lancados.filter((p) => !departamento || p.departamento.id === departamento);
/** uma linha por entrada (cada foto conferida é uma), a mais nova primeiro */
export const linhasLancadas = (d: Comprovantes, departamento: number | null): Lancado[] => lancadosDe(d, departamento)
  .flatMap((p) => p.comprovantes.map((k) => ({ id: k.id, quando: quando(k.conferidoEm).slice(0, 5), centro: centroDa(p), deOnde: p.destino === "GERAL" ? `repasse de ${p.congregacao.nome}` : "o local, na conta da igreja", valor: k.valor ?? 0,
    quem: k.conferidoPor ?? "", parte: p, foto: k })))
  .sort((a, b) => String(b.foto.conferidoEm).localeCompare(String(a.foto.conferidoEm)) || b.id - a.id);

/** os quatro números dos lançados, do mês e dos departamentos à vista */
export function numerosDoMes(d: Comprovantes, departamento: number | null): { rotulo: string; valor: string; nota: string; tom?: "verm" | "" }[] {
  const fila = d.fila.filter((p) => !departamento || p.departamento.id === departamento), quantas = (l: readonly Parte[], situacao: Foto["situacao"]) => l.reduce((s, p) => s + p.comprovantes.filter((k) => k.situacao === situacao).length, 0);
  const lancados = lancadosDe(d, departamento), soma = (geral: boolean) => lancados.filter((p) => !geral || p.destino === "GERAL").reduce((s, p) => s + p.comprovantes.reduce((x, k) => x + (k.valor ?? 0), 0), 0);
  const feitos = quantas(lancados, "CONFERIDO"), doMes = fila.filter((p) => p.mes === d.mes), faltam = quantas(doMes, "PENDENTE") + quantas(doMes, "NAO_BATE"), ruins = fila.filter((p) => p.situacao === "NAO_BATE");
  return [
    { rotulo: "Conferidos", valor: `${feitos} de ${feitos + faltam}`, nota: `de ${mesLongo(d.mes)}` },
    { rotulo: "Lançados", valor: emReais(soma(false)), nota: `${emReais(soma(true))} na Geral, o resto nos locais` },
    { rotulo: "Não bateu", valor: String(quantas(fila, "NAO_BATE")), nota: ruins.length ? [...new Set(ruins.map((p) => p.congregacao.nome))].slice(0, 2).join(", ") : "tudo bateu", tom: ruins.length ? "verm" : "" },
    { rotulo: "Para conferir", valor: String(quantas(fila, "PENDENTE")), nota: "de todos os meses" }
  ];
}
