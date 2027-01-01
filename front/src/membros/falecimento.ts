// O falecimento, do lado da tela (FASE 10, Membros, missão B, fatia 5, #78; r29-falecimento). A rota: api/SaidasDoRol; a certidão: /api/anexos.
import { pedir, type Resultado } from "../comum/api";
import { dataBr } from "../comum/formato";
import { listaComE, noMeioDaFrase, comArtigo, type Sexo } from "./minha-vida/saida";

export interface Conjuge { readonly membroId: number; readonly nome: string; readonly sexo: Sexo }
export interface PreviaDoFalecimento {
  readonly hoje: string;
  readonly pessoa: { readonly membroId: number; readonly nome: string; readonly sexo: Sexo; readonly congregacao: string | null; readonly area: string | null;
    readonly departamento: string | null; readonly idade: number | null };
  readonly situacao: { readonly codigo: string; readonly rotulo: string } | null;
  /** os cargos que ficam vagos */
  readonly cargos: readonly string[];
  /** o cônjuge casado e no rol, para a pergunta da viuvez */
  readonly conjuge: Conjuge | null;
}
export interface FichaDeQuemFaleceu {
  readonly hoje: string;
  /** o último dia da ficha inteira (1 ano depois do registro) */
  readonly inteiraAte: string;
  readonly pessoa: { readonly membroId: number; readonly nome: string; readonly sexo: Sexo; readonly congregacao: string | null; readonly faleceuEm: string; readonly idade: number | null };
  readonly fatos: readonly (readonly [string, string])[];
  readonly linha: readonly { readonly quando: string; readonly texto: string }[];
  /** null: a ficha marcada antes desta tela, sem o registro */
  readonly falecimentoId: number | null;
  readonly temCertidao: boolean;
}
export interface Certidao { readonly nome: string; readonly tipo: string; readonly base64: string }

export const lerPreviaDoFalecimento = (membroId: number): Promise<Resultado<PreviaDoFalecimento>> => pedir(`/saidas-do-rol/previa-falecimento/${membroId}`);
export const lerQuemFaleceu = (membroId: number): Promise<Resultado<FichaDeQuemFaleceu>> => pedir(`/saidas-do-rol/falecido/${membroId}`);
export const registrarFalecimento = (corpo: { readonly membroId: number; readonly data: string; readonly informadoPor: string; readonly viuvez: boolean }): Promise<Resultado<{
  falecimentoId: number; viuvez: Conjuge | null }>> => pedir("/saidas-do-rol/falecimento", { metodo: "POST", corpo });
export const anexarCertidao = (falecimentoId: number, c: Certidao): Promise<Resultado<unknown>> =>
  pedir("/anexos", { metodo: "POST", corpo: { tabela: "Falecimentos", registroId: falecimentoId, nomeArquivo: c.nome, mimeType: c.tipo, documentoBase64: c.base64 } });
/** os endereços assinados da certidão, para abrir */
export const lerCertidoes = (falecimentoId: number): Promise<Resultado<readonly { nomeArquivo: string; urlAssinada: string }[]>> =>
  pedir(`/anexos?tabela=Falecimentos&registroId=${falecimentoId}`);

/** a foto ou o PDF da certidão (até 5 MB), ou a frase do que não vale */
export async function lerCertidao(f: File): Promise<Certidao | string> {
  if (!["image/jpeg", "image/png", "application/pdf"].includes(f.type)) return "A certidão precisa ser uma foto (JPEG ou PNG) ou um PDF.";
  if (f.size > 5 * 1024 * 1024) return "A certidão passa de 5 MB: tire uma foto menor.";
  const base64 = await new Promise<string>((ok) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).replace(/^data:[^,]*,/, ""));
    fr.onerror = () => ok("");
    fr.readAsDataURL(f);
  });
  return base64 ? { nome: f.name, tipo: f.type, base64 } : "Não deu para ler o arquivo: escolha de novo.";
}

/** "do grupo dos Varões", "do grupo das Senhoras"; com outro nome, "do grupo Círculo de Oração" */
function doGrupo(nome: string): string {
  if (/as$/i.test(nome) && !/\s/.test(nome)) return `do grupo das ${nome}`;
  return /(ões|ens|es)$/i.test(nome) && !/\s/.test(nome) ? `do grupo dos ${nome}` : `do grupo ${nome}`;
}
/** "O que vai acontecer": no celular, só as três primeiras linhas (e os cargos), como no desenho */
export function oQueVaiAcontecer(pr: PreviaDoFalecimento, celular: boolean): readonly { readonly icone: string; readonly texto: string }[] {
  const vagos = pr.cargos.map(noMeioDaFrase);
  return [
    { icone: "cadeado", texto: "A ficha fica inteira por 1 ano; depois ficam só o nome e a matrícula" },
    { icone: "pessoas", texto: `Sai das contagens de membros${pr.pessoa.departamento ? ` e ${doGrupo(pr.pessoa.departamento)}` : ""}` },
    { icone: "cartao", texto: "A carteirinha deixa de valer" },
    ...(vagos.length ? [{ icone: "maleta", texto: `${vagos.length === 1 ? "Fica vago" : "Ficam vagos"} na hora: ${listaComE(vagos)}` }] : []),
    ...(celular ? [] : [{ icone: "envelope", texto: "Para de receber os comunicados; a família não recebe mensagem automática" },
      { icone: "livro", texto: "Entra na linha do tempo da ficha: “Falecimento”" }])];
}
/** a pergunta da viuvez: ["A Zélia Ribeiro (nº 1.045) era casada com o José.", "Passar o estado civil dela para viúva?"] */
export function perguntaDaViuvez(c: Conjuge, pessoa: PreviaDoFalecimento["pessoa"]): readonly [string, string] {
  const f = c.sexo === "F";
  return [`${f ? "A" : "O"} ${c.nome} (nº ${c.membroId.toLocaleString("pt-BR")}) era casad${f ? "a" : "o"} com ${comArtigo(pessoa)}.`,
    `Passar o estado civil del${f ? "a" : "e"} para viúv${f ? "a" : "o"}?`];
}
/** "matrícula 1.044 · Vila Nova · faleceu em 18/11/2026, aos 81 anos" */
export const subDeQuemFaleceu = (p: FichaDeQuemFaleceu["pessoa"]): string => [`matrícula ${p.membroId.toLocaleString("pt-BR")}`, p.congregacao ?? "",
  `faleceu em ${dataBr(p.faleceuEm)}${p.idade === null ? "" : `, aos ${p.idade} anos`}`].filter(Boolean).join(" · ");
