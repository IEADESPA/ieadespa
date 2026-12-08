// As áreas, os números e as congregações (F10; desenho aprovado: r35-igrejas): os tipos do que a API devolve (api/EstruturaIgrejas) e os textos
// pequenos que as telas dividem.

export interface CongregacaoDaArea {
  readonly id: number;
  readonly nome: string;
  readonly numero: number | null;
  readonly abertaEm: string | null;
  readonly dirigente: string | null;
}
export interface AreaComNumero {
  readonly id: number;
  readonly nome: string;
  readonly numero: number | null;
  readonly pastor: string | null;
  readonly congregacoes: readonly CongregacaoDaArea[];
}
export interface AreasDaGeral {
  readonly hoje: string;
  readonly numeros: { readonly areas: number; readonly congregacoes: number; readonly proximo: number; readonly proximaArea: number };
  readonly areas: readonly AreaComNumero[];
  readonly semArea: readonly CongregacaoDaArea[];
  readonly niveisAcima: { readonly ligados: number };
}

export interface PontoQuePodeVirar {
  readonly id: number;
  readonly nome: string;
  readonly bairro: string | null;
  readonly bairroId: number | null;
  readonly congregacao: { readonly id: number; readonly nome: string };
  readonly areaId: number | null;
}
export interface FormNova {
  readonly hoje: string;
  readonly areas: readonly { readonly id: number; readonly nome: string; readonly numero: number | null }[];
  readonly proximoNumero: number;
  readonly pontos: readonly PontoQuePodeVirar[];
}
export interface NovaCadastrada {
  readonly congregacaoId: number;
  readonly nome: string;
  readonly numero: number;
  readonly slug: string;
  readonly area: string;
  readonly membrosDoPonto: number;
  readonly mae: string | null;
}

export interface PontoDaCongregacao {
  readonly id: number;
  readonly nome: string;
  readonly bairro: string | null;
  readonly bairroId: number | null;
  readonly dia: number | null;
  readonly hora: string | null;
  readonly endereco: string | null;
  readonly responsavel: { readonly membroId: number; readonly nome: string } | null;
  /** r37Ponto: o ano em que foi ligado à congregação ("ligado a Vila Nova desde 2019") */
  readonly desdeAno?: number | null;
  /** r37Ponto: "Antes: na casa da irmã Lúcia. Mudou de casa em janeiro." (só a última casa; a liderança vê) */
  readonly antes?: string | null;
  /** r37Ponto: o dia marcado para parar (o primeiro dia sem o ponto), aaaa-mm-dd */
  readonly encerraEm?: string | null;
}
export interface FormPonto {
  readonly hoje: string;
  readonly congregacao: { readonly id: number; readonly nome: string };
  readonly pontos: readonly PontoDaCongregacao[];
}
export interface PessoaAchada { readonly membroId: number; readonly nome: string }
/** a pessoa na lista da busca (partes/BuscaPessoa): a linha de baixo ("membro desde 2005") e o motivo de ainda não poder (o cadeado) */
export interface PessoaDaBusca extends PessoaAchada { readonly sub?: string; readonly bloqueio?: string | null }

export interface AvisosDaArea {
  readonly hoje: string;
  readonly novas: readonly { readonly id: number; readonly nome: string; readonly numero: number | null; readonly abertaEm: string; readonly semDirigente: boolean }[];
}

/** "1 congregação" / "12 congregações" */
export const congregacoes = (n: number): string => `${n} ${n === 1 ? "congregação" : "congregações"}`;
/** "aberta hoje" / "aberta em 02/02" */
export function abertaQuando(abertaEm: string, hoje: string): string {
  if (abertaEm === hoje) return "aberta hoje";
  return `aberta em ${abertaEm.slice(8, 10)}/${abertaEm.slice(5, 7)}`;
}

// ---------- a área nova e trocar o pastor de área (r36-area) ----------
export interface PastorAchado {
  readonly membroId: number;
  readonly nome: string;
  readonly membroDesde: string | null;
  readonly congregacao: string | null;
  readonly aindaNaoPode: string | null;
  readonly podeAPartirDe: string | null;
}
export interface FormAreaNova {
  readonly hoje: string;
  readonly proximoNumero: number;
  readonly nomeSugerido: string;
  readonly congregacoes: readonly { readonly id: number; readonly nome: string; readonly numero: number | null;
    readonly area: { readonly id: number; readonly nome: string } | null; readonly mudancaMarcada: string | null }[];
}
export interface AreaCriada {
  readonly areaId: number;
  readonly nome: string;
  readonly numero: number;
  readonly congregacoes: number;
  readonly pastor: string | null;
  readonly avisoPastor?: string;
  readonly acessoDeAntes?: string;
}
export interface TrocaMarcada {
  readonly pastor: { readonly membroId: number; readonly nome: string; readonly ate: string } | null;
  readonly proximo: { readonly membroId: number; readonly nome: string; readonly desde: string };
}
export interface FormTroca {
  readonly hoje: string;
  readonly area: { readonly id: number; readonly nome: string; readonly numero: number | null; readonly congregacoes: number };
  readonly pastor: { readonly membroId: number; readonly nome: string; readonly desde: string; readonly ate: string } | null;
  readonly marcada: TrocaMarcada | null;
}
export interface TrocaFeita {
  readonly mandatoId: number;
  readonly nome: string;
  readonly area: string;
  readonly desde: string;
  readonly antigo: string | null;
  readonly acessoDeAntes?: string;
}
export interface TrocaDaCongregacao {
  readonly hoje: string;
  readonly troca: (TrocaMarcada & { readonly area: { readonly id: number; readonly nome: string; readonly congregacoes: number } }) | null;
}

/** a pessoa da busca do pastor, no jeito da lista: "membro desde 2005" e o cadeado de quem ainda não tem os 90 dias */
export const pastorNaBusca = (p: PastorAchado): PessoaDaBusca => ({ membroId: p.membroId, nome: p.nome,
  sub: p.membroDesde ? `membro desde ${p.membroDesde.slice(0, 4)}` : undefined, bloqueio: p.aindaNaoPode });
/** "01/03" */
export const diaMes = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** "Pr. Otávio" (o título e o primeiro nome), para as frases de "O que vai acontecer" */
export function nomeCurto(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  const titulo = ["Pr.", "Ev.", "Pb.", "Dc."].includes(partes[0] ?? "") ? partes.shift() : undefined;
  return titulo ? `${titulo} ${partes[0] ?? ""}` : partes[0] ?? "";
}
/** "o Pr. Otávio" / "a Débora" */
export function comArtigo(nome: string): string {
  const curto = nomeCurto(nome);
  const primeiro = curto.split(" ").pop() ?? "";
  return `${/^(Pr|Ev|Pb|Dc)\./.test(curto) || !/a$/i.test(primeiro) ? "o" : "a"} ${curto}`;
}
