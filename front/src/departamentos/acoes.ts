// Os pedidos ao servidor de um relatório (POST departamentos/<acao>): cada ação devolve o relatório como ficou.
import { avisarFalha, pedir, qs, type Resultado } from "../comum/api";
import type { Comprovante } from "../financeiro/caixa";
import type { Destino, RelatorioDoMes } from "./tipos";

export interface ChaveDoRelatorio { readonly departamento: number; readonly congregacao: number; readonly mes: string }
export interface Digitados {
  readonly valores?: Readonly<Record<string, string>>;
  readonly domingos?: Readonly<Record<string, Readonly<Record<string, string>> | { readonly naoTeve: true }>>;
  readonly naContaDaIgreja?: boolean;
}
export interface Gravou { readonly sucesso: true; readonly mensagem: string; readonly relatorio: RelatorioDoMes }

export const lerRelatorio = (k: ChaveDoRelatorio) => pedir<RelatorioDoMes>(`/departamentos/relatorio${qs({ ...k })}`);
const mandar = <T>(acao: string, corpo: unknown): Promise<Resultado<T>> => pedir<T>(`/departamentos/${acao}`, { metodo: "POST", corpo });
export const guardar = (k: ChaveDoRelatorio, d: Digitados) => mandar<Gravou>("guardar", { ...k, ...d });
export const anexar = (k: ChaveDoRelatorio, destino: Destino, comprovante: Comprovante, completa = false) => mandar<Gravou>("comprovante", { ...k, destino, comprovante, ...(completa ? { completa } : {}) });
export const enviar = (k: ChaveDoRelatorio) => mandar<Gravou>("enviar", k);
export const confirmar = (k: ChaveDoRelatorio) => mandar<Gravou>("confirmar", k);
export const aceitar = (k: ChaveDoRelatorio) => mandar<Gravou>("aceitar", k);
export const corrigir = (k: ChaveDoRelatorio, motivo: string, d: Digitados) => mandar<Gravou>("corrigir", { ...k, motivo, ...d });
/** a Secretaria Geral aceita de uma vez os que não têm nada para olhar */
export const aceitarLote = (mes: string, departamento: number | null) => mandar<{ mensagem: string; aceitos: number }>("aceitar-lote", { mes, ...(departamento ? { departamento } : {}) });
/** o aviso ao líder local de que o relatório falta (um por dia) */
export const lembrar = (k: ChaveDoRelatorio) => mandar<{ mensagem: string }>("lembrar", k);
export const devolver = (k: ChaveDoRelatorio, motivo: string) => mandar<Gravou>("devolver", { ...k, motivo });

/** abre a foto (o endereço é assinado e curto: pede-se na hora) */
export async function verFoto(id: number): Promise<void> {
  const r = await pedir<{ url: string }>(`/departamentos/foto${qs({ id })}`);
  if (!r.ok) { avisarFalha(r); return; }
  window.open(r.dados.url, "_blank", "noopener");
}
