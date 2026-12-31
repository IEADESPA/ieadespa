// As saídas do rol pela secretaria, do lado da tela (FASE 10, Membros, missão B, fatia 3, #78; r29-saida, r31-pedido e r31-carta). A rota: api/SaidasDoRol. O
// que é do membro (a prévia, a carta, as cidades) é o mesmo de minha-vida/saida.ts.
import { pedir, qs, type Resultado } from "../comum/api";
import { mesLongo } from "../comum/formato";
import { listaComE, noMeioDaFrase, comArtigo, type Carta, type FilhoDaSaida, type Previa, type SaidaFeita, type Sexo } from "./minha-vida/saida";

export type ComoSaiu = "APLICATIVO" | "JUNTO" | "SECRETARIA" | "ABANDONO" | "FALECIMENTO" | "OUTRA";
export interface SaidaNaLista {
  readonly membroId: number;
  readonly nome: string;
  readonly sexo: Sexo;
  readonly congregacao: string | null;
  readonly area: string | null;
  readonly dia: string;
  readonly como: ComoSaiu;
  readonly texto: string;
  readonly sub: string;
  readonly pelaSecretaria: boolean;
  /** a carta para abrir de novo, nos 30 dias; null sem carta */
  readonly cartaId: number | null;
  /** o nome abre "o que fica guardado" (r29-guardado); só para quem age, no escopo dela */
  readonly guardado?: boolean;
}
export interface CargoVago { readonly cargo: string; readonly de: string; readonly congregacao: string | null; readonly dia: string }
/** abandono: null para quem só vê o cadastro */
export interface NumerosDasSaidas { readonly total: number; readonly aplicativo: number; readonly secretaria: number; readonly abandono: number | null; readonly falecimento: number }
export interface SaidasDoMes {
  readonly hoje: string;
  readonly mes: string;
  readonly numeros: NumerosDasSaidas;
  /** a congregação e a área recebem os nomes; a Geral recebe as áreas */
  readonly itens?: readonly SaidaNaLista[];
  readonly vagos?: readonly CargoVago[];
  readonly congregacoes?: readonly { readonly nome: string; readonly area: string | null }[];
  readonly areas?: readonly (NumerosDasSaidas & { readonly nome: string })[];
}
export interface CartaPedida {
  readonly saidaId: number;
  readonly nome: string;
  readonly congregacao: string | null;
  readonly area: string | null;
  readonly cidade: string | null;
  readonly pedidaPor: string;
  /** "2026-11-25 10:12", no relógio de Belém */
  readonly quando: string;
  readonly aviso: AvisoDaSaida;
  readonly cartaId: number | null;
}
export type AvisoDaSaida = "EMAIL" | "NAO_SAIU" | "SEM_EMAIL";
export interface PreviaDaSecretaria extends Previa { readonly pedidoPor: { readonly nome: string; readonly onde: string } }
export interface CartaDaSecretaria extends Carta { readonly pedida: { readonly por: string; readonly quando: string; readonly pelaSecretaria: boolean } }

export const lerSaidas = (mes: string | null): Promise<Resultado<SaidasDoMes>> => pedir<SaidasDoMes>("/saidas-do-rol" + qs({ mes }));
export const lerPedidas = (): Promise<Resultado<{ hoje: string; mes: string; itens: readonly CartaPedida[] }>> => pedir("/saidas-do-rol/pedidas");
export const lerPreviaDe = (membroId: number): Promise<Resultado<PreviaDaSecretaria>> => pedir<PreviaDaSecretaria>(`/saidas-do-rol/previa/${membroId}`);
export const lerCartaDaSaida = (saidaId: number): Promise<Resultado<CartaDaSecretaria>> => pedir<CartaDaSecretaria>(`/saidas-do-rol/carta/${saidaId}`);
export const pedirPorAlguem = (pedido: { readonly membroId: number; readonly destino: string; readonly filhos: readonly number[] }): Promise<Resultado<{
  dia: string; aviso: AvisoDaSaida; saidas: readonly SaidaFeita[] }>> => pedir("/saidas-do-rol/pedir", { metodo: "POST", corpo: pedido });

/** "2026-11-25" -> "25/11" */
export const diaCurto = (iso: string): string => iso.slice(5, 10).split("-").reverse().join("/");
/** "2026-11-25 10:12" -> "25/11/2026, às 10:12" */
export const diaEHora = (texto: string): string => `${texto.slice(0, 10).split("-").reverse().join("/")}, às ${texto.slice(11, 16)}`;
/** "Novembro de 2026" */
export const nomeDoMes = (mes: string): string => { const n = mesLongo(mes); return `${n.charAt(0).toUpperCase()}${n.slice(1)} de ${mes.slice(0, 4)}`; };
/** os 12 últimos meses, do de hoje para trás ("2026-11", "2026-10"...) */
export function ultimosMeses(hoje: string): readonly string[] {
  const n = Number(hoje.slice(0, 4)) * 12 + Number(hoje.slice(5, 7)) - 1;
  return Array.from({ length: 12 }, (_, i) => `${Math.floor((n - i) / 12)}-${String(((n - i) % 12) + 1).padStart(2, "0")}`);
}

/** o recado do dia na congregação (r29-saida): quem saiu hoje, com quem, e o que ficou vago. Vazio se ninguém saiu com carta hoje */
export function recadoDeHoje(s: SaidasDoMes, celular: boolean): string {
  const deHoje = (s.itens ?? []).filter((i) => i.dia === s.hoje && ["APLICATIVO", "SECRETARIA", "JUNTO"].includes(i.como));
  const frases: string[] = [];
  // a lista vem com os filhos logo depois de quem os levou
  deHoje.forEach((i, n) => {
    if (i.como === "JUNTO") return;
    const filhos: SaidaNaLista[] = [];
    for (let j = n + 1; deHoje[j]?.como === "JUNTO"; j++) { const f = deHoje[j]; if (f) filhos.push(f); }
    const nomes = listaComE(filhos.map((f) => f.nome.split(" ")[0] ?? f.nome));
    const so = filhos.length === 1;
    const com = !filhos.length ? "" : celular ? `, com ${so ? "1 filho" : `os ${filhos.length} filhos`}`
      : `, levando ${so ? (filhos[0]?.sexo === "F" ? "a filha" : "o filho") : "os filhos"} ${nomes}`;
    frases.push(`${i.sexo === "F" ? "a" : "o"} ${i.nome} saiu com carta${com}`);
  });
  if (!frases.length) return "";
  const vagos = (s.vagos ?? []).filter((v) => v.dia === s.hoje).map((v) => noMeioDaFrase(v.cargo));
  const cargos = !vagos.length ? "" : celular ? ` ${vagos.length === 1 ? "1 cargo ficou vago" : `${vagos.length} cargos ficaram vagos`}.`
    : ` ${vagos.length === 1 ? `O cargo de ${vagos[0]} ficou vago` : `Os cargos de ${listaComE(vagos)} ficaram vagos`}.`;
  return `${frases.join("; ")}.${cargos}`;
}

/** "O que vai acontecer" quando a secretaria pede (r31-pedido): na terceira pessoa. No celular, só quem sai, os cargos e o aviso, como no desenho */
export function oQueVaiAcontecer(pr: Previa, filhos: readonly FilhoDaSaida[], celular: boolean): readonly { readonly icone: string; readonly texto: string }[] {
  const ela = pr.pessoa.sexo === "M" ? "Ele" : pr.pessoa.sexo === "F" ? "Ela" : "A pessoa";
  const junto = listaComE(filhos.map(comArtigo));
  const vagos = pr.vagos.map(noMeioDaFrase);
  const funcao = pr.funcao ? noMeioDaFrase(pr.funcao) : "";
  const br = (iso: string): string => iso.split("-").reverse().join("/");
  const linhas = [
    { icone: "pessoa", texto: `${ela} sai do rol de membros${pr.pessoa.congregacao ? ` de ${pr.pessoa.congregacao}` : ""} hoje, ${br(pr.dia)}${junto ? `, junto com ${junto}` : ""}` },
    { icone: "maleta", texto: !vagos.length ? "Não tinha cargo: nada fica vago" : `${vagos.length === 1 ? "Fica vago" : "Ficam vagos"} na hora: ${listaComE(vagos)}` }
  ];
  if (funcao) linhas.push({ icone: "escudo", texto: `Deixa de ser ${funcao}${pr.credencial ? ", e a credencial de obreiro é recolhida" : ""}` });
  else if (pr.credencial) linhas.push({ icone: "escudo", texto: "A credencial de obreiro é recolhida" });
  if (!celular) {
    linhas.push({ icone: "cartao", texto: "A carteirinha passa a mostrar só o nome" },
      { icone: "relogio", texto: `A partir de ${br(pr.ultimoDia)}, os dados começam a ser apagados, sozinhos; com 1 ano, ficam só o nome e a matrícula` });
  }
  linhas.push({ icone: "envelope", texto: pr.emailMascarado ? `${ela} recebe um aviso no e-mail da ficha` : `A ficha não tem e-mail: ${ela.toLowerCase()} não recebe o aviso` });
  return linhas;
}
