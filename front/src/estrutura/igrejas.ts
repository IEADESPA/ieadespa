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
  /** as fechadas, que guardam o número delas; sem a data, a que já estava inativa antes da tela de fechar */
  readonly fechadas: readonly { readonly id: number; readonly nome: string; readonly numero: number | null; readonly fechadaEm: string | null }[];
}

export interface QuemEoCargo { readonly nome: string; readonly cargo: string }
export interface PontoQuePodeVirar {
  readonly id: number;
  readonly nome: string;
  readonly bairro: string | null;
  readonly bairroId: number | null;
  readonly congregacao: { readonly id: number; readonly nome: string };
  readonly areaId: number | null;
  /** #284: quem vai com o ponto de culto e deixa o cargo que tem na congregação dele ("Dc. José", "2º secretário (2026)") */
  readonly deixam: readonly QuemEoCargo[];
  /** e quem vai com ele e continua dirigente da congregação dele (só o nome) */
  readonly dirigentes: readonly string[];
}
/** o ponto na lista do "Veio de um ponto de culto?" (a congregação nova e a que reabre) */
export const rotuloPonto = (p: PontoQuePodeVirar) => `Sim: o de ${p.bairro ?? p.nome}, de ${p.congregacao.nome}`;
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
  readonly deixaram: readonly QuemEoCargo[];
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

/** a congregação nova na área (r35IgArea), nos 30 dias depois da abertura */
export interface NovaNaArea { readonly id: number; readonly nome: string; readonly numero: number | null; readonly abertaEm: string; readonly semDirigente: boolean }
export interface AvisosDaArea {
  readonly hoje: string;
  readonly novas: readonly NovaNaArea[];
  /** a que chega numa mudança de área marcada (r35MuArea, F10b) */
  readonly chegando?: readonly Chegando[];
}

/** #284: as linhas de quem vai com o ponto de culto que vira congregação e tinha cargo na Mãe: quem deixa o cargo e quem continua dirigente dela. `feito` = depois
 *  de cadastrar. A pergunta da Expansão diz o mesmo (app/modulos/expansao.js, expCargosDaMae). */
export function cargosDaMae(mae: string, deixam: readonly QuemEoCargo[], dirigentes: readonly string[], feito = false): { icone: string; forte: string; texto: string }[] {
  const um = (nomes: readonly string[], singular: string, plural: string) => (new Set(nomes).size === 1 ? singular : plural);
  const itens = [];
  if (deixam.length) itens.push({ icone: "pessoas", forte: `${um(deixam.map((x) => x.nome), feito ? "Deixou" : "Deixa", feito ? "Deixaram" : "Deixam")} o cargo em ${mae}:`,
    texto: `${deixam.map((x) => `${x.nome}, ${x.cargo}`).join("; ")}. O cargo da área ou da Geral continua.` });
  if (dirigentes.length) itens.push({ icone: "pessoa", forte: `${um(dirigentes, "Continua", "Continuam")} dirigente de ${mae}:`, texto: `${dirigentes.join("; ")}, até outra pessoa ser posta no cargo.` });
  return itens;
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

// ---------- mudar de área, fechar ou juntar (r35-mudar, F10b) ----------
export interface LugarCurto { readonly id: number; readonly nome: string }
export interface CongregacaoDaMudanca extends LugarCurto { readonly numero: number | null; readonly area: LugarCurto | null }
export interface MudancaMarcada {
  readonly mudancaId: number;
  readonly tipo: "AREA" | "FECHAR";
  readonly em: string;
  readonly motivo: string | null;
  readonly area: LugarCurto | null;
  readonly recebe: (LugarCurto & { readonly numero: number | null }) | null;
}
export interface FormMudar {
  readonly hoje: string;
  readonly congregacao: CongregacaoDaMudanca;
  readonly areas: readonly (LugarCurto & { readonly numero: number | null })[];
  readonly marcada: MudancaMarcada | null;
}
export interface FormJuntar {
  readonly hoje: string;
  readonly congregacao: CongregacaoDaMudanca;
  readonly fatos: { readonly membros: number; readonly congregados: number; readonly pessoas: number; readonly pontos: readonly LugarCurto[];
    readonly cargos: number; readonly semDirigente: boolean };
  readonly recebem: readonly (CongregacaoDaMudanca & { readonly fecha: string | null })[];
  /** o número que ela continua guardando (da coluna ou do nome) */
  readonly numero: number | null;
  readonly marcada: MudancaMarcada | null;
  readonly vaiReceber: { readonly nome: string; readonly em: string } | null;
}
/** reabrir uma congregação fechada (#277): ela volta com o mesmo número, vazia, na área e no endereço escolhidos */
export interface FormReabrir {
  readonly hoje: string;
  readonly congregacao: LugarCurto & { readonly numero: number | null; readonly fechadaEm: string | null };
  readonly areas: FormNova["areas"];
  readonly pontos: FormNova["pontos"];
  /** o lugar de antes, para vir preenchido (a área, só se continua aberta) */
  readonly antes: { readonly areaId: number | null; readonly endereco: string; readonly bairroId: number | null };
}
export interface Reaberta { readonly nome: string; readonly numero: number | null; readonly area: string; readonly membrosDoPonto: number;
  readonly deixaram: readonly QuemEoCargo[]; readonly mae: string | null }
export interface MudancaFeita {
  readonly mudancaId: number;
  readonly aplicada: boolean;
  readonly congregacao: string;
  readonly area?: string;
  readonly desde?: string;
  readonly recebe?: string;
  readonly em?: string;
  readonly pessoas?: number;
  readonly membros?: number;
}
/** a congregação que chega à área numa mudança marcada (r35MuArea) */
export interface Chegando extends LugarCurto { readonly numero: number | null; readonly em: string; readonly de: string | null; readonly dirigente: string | null }
/** os que chegaram de uma congregação que fechou (r35MuLocal), nos 30 dias depois do fechamento */
export interface Chegada {
  readonly hoje: string;
  readonly chegada: {
    readonly mudancaId: number;
    readonly em: string;
    readonly de: LugarCurto & { readonly numero: number | null };
    readonly recebe: string;
    readonly membros: number;
    readonly pontos: number;
    readonly pessoas: readonly { readonly membroId: number; readonly nome: string; readonly desde: string | null; readonly congregado: boolean }[];
  } | null;
}
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** "março" (o mês de uma data) */
export const mesDe = (iso: string): string => MESES[Number(iso.slice(5, 7)) - 1] ?? "";
/** o dia de antes ou de depois: "2027-03-01" e -1 → "2027-02-28" */
export function somaDias(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** "Monte Sião (nº 12)" */
export const comNumero = (nome: string, numero: number | null): string => (numero !== null ? `${nome} (nº ${numero})` : nome);
/** "64 membros", "1 membro", "62 membros e 2 congregados" (os que chegaram, r35MuLocal) */
export function chegaramQuantos(membros: number, congregados: number): string {
  const m = membros === 1 ? "1 membro" : `${membros} membros`;
  const c = congregados === 1 ? "1 congregado" : `${congregados} congregados`;
  if (!congregados) return m;
  return membros ? `${m} e ${c}` : c;
}
