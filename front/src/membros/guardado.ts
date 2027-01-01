// O que fica guardado de quem saiu do rol e a volta dele, do lado da tela (FASE 10, Membros, missão B, #78; r29-guardado, r29-volta e r31-volta). As rotas:
// api/SaidasDoRol (guardado e guardados) e api/PreCadastros ({id}/volta). O apagamento é sozinho (api/shared/apagamentoSaida.js): aqui só se acompanha. Com 1 ano,
// ficam só o nome e a matrícula, porque a lista do rol precisa deles (decisão do responsável, 30/12/2026). Se a data passar e nada sair, a tela diz.
import { pedir, qs, type Resultado } from "../comum/api";
import { dataBr } from "../comum/formato";
import type { TomChip } from "../comum/tipos";
import type { FilhoDaSaida, Sexo } from "./minha-vida/saida";

/** uma leva do apagamento: o dia em que foi feita, ou o dia em que vence */
export interface Leva { readonly feita: boolean; readonly dia: string }
/** os recibos de dízimos e ofertas: da contabilidade, e não da ficha. `nomeSaiEm`: o dia em que o nome sai também do recibo */
export interface NaTesouraria { readonly de: number; readonly ate: number; readonly nomeSaiEm: string }
/** depois de 1 ano: só o nome e a matrícula */
export interface SoORegistro {
  readonly hoje: string;
  readonly etapa: 2;
  readonly pessoa: { readonly membroId: number; readonly nome: string };
  readonly tesouraria: NaTesouraria | null;
}
export interface Guardado {
  readonly hoje: string;
  readonly pessoa: { readonly membroId: number; readonly nome: string; readonly sexo: Sexo };
  readonly congregacao: string | null;
  readonly saiuEm: string;
  readonly como: "CARTA" | "ABANDONO";
  readonly filhos: number;
  readonly etapa: 0 | 1;
  /** o recurso do abandono ainda sem resposta: nada se apaga até lá */
  readonly esperaRecurso: boolean;
  readonly leva1: Leva;
  readonly leva2: Leva;
  readonly cartaId: number | null;
  readonly tesouraria: NaTesouraria | null;
}
export interface QuemSaiuNaLista { readonly membroId: number; readonly nome: string; readonly congregacao: string | null; readonly saiuEm: string; readonly esperaRecurso: boolean; readonly leva1: Leva; readonly leva2: Leva }
export interface PaginaDeQuemSaiu { readonly hoje: string; /** a área de quem olha, quando é uma só */ readonly area: string | null; readonly itens: readonly QuemSaiuNaLista[]; readonly total: number; readonly pagina: number; readonly porPagina: number }
export interface Volta {
  readonly preCadastroId: number;
  readonly versao: string;
  readonly congregacao: string | null;
  /** a congregação do cadastro fechou: a Secretaria Geral escolhe outra (#370) */
  readonly fechada: boolean;
  readonly origem: string;
  readonly criadoEm: string;
  readonly pessoa: { readonly membroId: number; readonly nome: string; readonly sexo: Sexo; readonly idade: number | null; readonly saiuEm: string | null };
  readonly dias: number | null;
  readonly como: string | null;
  readonly etapa: number;
  readonly inteira: boolean;
  readonly situacao: "EM_COMUNHAO" | "CONGREGADO" | "ARROLAMENTO";
  readonly entrada: string;
  readonly cargos: readonly string[];
  readonly vieram: readonly string[];
  readonly filhos: readonly FilhoDaSaida[];
}

export const lerGuardado = (membroId: number): Promise<Resultado<Guardado | SoORegistro>> => pedir<Guardado | SoORegistro>(`/saidas-do-rol/guardado/${membroId}`);
export const lerQuemSaiu = (pagina: number): Promise<Resultado<PaginaDeQuemSaiu>> => pedir<PaginaDeQuemSaiu>("/saidas-do-rol/guardados" + qs({ pagina }));
export const lerVolta = (preCadastroId: number): Promise<Resultado<{ volta: Volta }>> => pedir<{ volta: Volta }>(`/pre-cadastros/${preCadastroId}/volta`);
export const confirmarVolta = (v: Volta, filhos: readonly number[], congregacaoId = 0): Promise<Resultado<{ matricula: number; mensagem: string }>> =>
  pedir(`/pre-cadastros/${v.preCadastroId}/volta`, { metodo: "POST", corpo: { versao: v.versao, filhos, ...(congregacaoId ? { congregacaoId } : {}) } });

export const matricula = (n: number): string => n.toLocaleString("pt-BR");
export const ele = (s: Sexo): string => (s === "M" ? "ele" : s === "F" ? "ela" : "a pessoa");
/** "do Carlos Moreira", "da Sílvia Matos", "de Paulo Rocha" (sem o sexo na ficha) */
export const deQuem = (p: { readonly nome: string; readonly sexo: Sexo }): string => `${p.sexo === "M" ? "do" : p.sexo === "F" ? "da" : "de"} ${p.nome}`;
const comArtigoInteiro = (p: { readonly nome: string; readonly sexo: Sexo }): string => `${p.sexo === "M" ? "o " : p.sexo === "F" ? "a " : ""}${p.nome}`;
const maisDias = (iso: string, dias: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);
export const comoTexto = (como: Guardado["como"]): string => (como === "CARTA" ? "com carta" : "por abandono");

/** o dia passou e ainda não foi feito (o apagamento não terminou; o sistema tenta de novo todo dia) */
const venceu = (l: Leva, hoje: string): boolean => !l.feita && l.dia < hoje;

// ---------- a régua ----------
export interface ParteDaRegua { readonly titulo: string; readonly quando: string; readonly texto: string; readonly tom: "azul" | "ouro" | "verde"; readonly sai: boolean; readonly itens: readonly string[] }
/** a régua de uma pessoa ou, na lista, a de quem sai hoje */
export function reguaDe(saiuEm: string, leva1: Leva, leva2: Leva, hoje: string): readonly ParteDaRegua[] {
  const quando = (l: Leva): string => `${l.feita ? "feito em " : venceu(l, hoje) ? "venceu em " : ""}${dataBr(l.dia)}`;
  return [
    { titulo: "A saída", quando: dataBr(saiuEm), texto: "sai do rol; os cargos ficam vagos; o acesso fica só para as cartas", tom: "azul", sai: false, itens: ["A ficha inteira, só para consulta"] },
    { titulo: "30 dias", quando: quando(leva1), texto: "a primeira parte é apagada", tom: "ouro", sai: true, itens: ["Telefone, e-mail e endereço", "A família", "Função e consagração", "Escalas"] },
    { titulo: "1 ano", quando: quando(leva2), texto: "todo o resto é apagado", tom: "ouro", sai: true,
      itens: ["CPF e nascimento", "Batismo e casamento", "Cargos que ocupou", "Linha do tempo, EBD e cursos", "Data da saída", "O resto da ficha"] },
    { titulo: "Depois de 1 ano", quando: "só o nome e a matrícula", texto: "porque a lista do rol de membros precisa deles", tom: "verde", sai: false, itens: ["Nome", "Matrícula"] }
  ];
}
export function reguaDeHoje(hoje: string): readonly ParteDaRegua[] {
  const ano = Number(hoje.slice(0, 4)) + 1;
  const umAno = `${ano}${hoje.slice(4)}`;
  // 29/02: no ano seguinte, 28/02, como na conta do servidor
  return reguaDe(hoje, { feita: false, dia: maisDias(hoje, 30) }, { feita: false, dia: hoje.endsWith("-02-29") ? `${ano}-02-28` : umAno }, hoje);
}
export const JA_APAGADO: readonly string[] = ["CPF e nascimento", "Telefone, e-mail e endereço", "A família", "Batismo e casamento", "Função e consagração", "Cargos que ocupou", "Escalas", "Linha do tempo",
  "EBD e cursos", "A carta e a data da saída", "O resto da ficha"];

/** o recado do que ainda dá para encontrar se a pessoa voltar: [em negrito, o resto] */
export function recadoDoGuardado(g: Guardado, celular: boolean): readonly [string, string] {
  const p = ele(g.pessoa.sexo);
  if (g.esperaRecurso) return ["O recurso ainda espera resposta:", " até lá, nada é apagado."];
  if (g.etapa === 0 && venceu(g.leva1, g.hoje)) return ["O prazo de 30 dias já passou, mas a ficha ainda está inteira:", ` nada foi apagado. O sistema tenta de novo todo dia. Se ${p} voltar, encontra tudo, menos os cargos.`];
  if (g.etapa === 0) {
    const ate = dataBr(g.leva1.dia);
    return celular ? [`Até ${ate}`, ` a ficha está inteira: se ${p} voltar, encontra tudo, menos os cargos.`]
      : ["Hoje, a ficha está inteira, só para consulta.", ` Até ${ate}, se ${p} voltar, encontra tudo, menos os cargos (que ficaram vagos). O apagamento começa sozinho: ninguém precisa mandar.`];
  }
  if (venceu(g.leva2, g.hoje)) return ["A primeira parte já foi apagada.", ` O prazo de 1 ano já passou, mas o resto da ficha ainda não saiu: o sistema tenta de novo todo dia.`];
  return ["A primeira parte já foi apagada.", ` Até ${dataBr(g.leva2.dia)}, se ${p} voltar, ainda encontra o resto da ficha. Depois, ficam só o nome e a matrícula.`];
}

/** a etiqueta de cada leva na lista: "em 25/12", "venceu em 25/12" (o dia passou e nada foi apagado), "feito em 03/10" (os últimos 90 dias) ou "feito" */
export function etiquetaDaLeva(l: Leva, hoje: string, comAno: boolean): { readonly texto: string; readonly tom: TomChip } {
  const curto = l.dia.slice(5).split("-").reverse().join("/");
  if (venceu(l, hoje)) return { texto: `venceu em ${comAno ? dataBr(l.dia) : curto}`, tom: "pendente" };
  if (!l.feita) return { texto: `em ${comAno ? dataBr(l.dia) : curto}`, tom: "neutro" };
  return { texto: l.dia >= maisDias(hoje, -90) ? `feito em ${curto}` : "feito", tom: "verde" };
}

// ---------- a volta ----------
export const tituloDaVolta = (v: Volta): string => {
  if (v.inteira) return v.dias !== null && v.dias > 30 ? "Uma volta" : "Uma volta dentro dos 30 dias";
  return v.etapa < 2 ? "Uma volta dentro de 1 ano" : "Uma volta depois de 1 ano";
};
const chegou = (origem: string): string => (origem === "SITE" ? "chegou pelo “Quero me cadastrar”" : origem === "LIDER" ? "cadastro feito pelo líder" : "cadastro feito pela secretaria");
export const subDaVolta = (v: Volta): string => [v.congregacao ? `Congregação ${v.congregacao}` : "", chegou(v.origem), dataBr(v.criadoEm)].filter(Boolean).join(" · ");
const dias = (n: number): string => (n === 0 ? "hoje" : `há ${n} dia${n === 1 ? "" : "s"}`);
/** "saiu em 25/11/2026 com carta"; depois de 1 ano a data já não existe */
export const saiuDaVolta = (v: Volta): string => [v.etapa >= 2 ? "saiu há mais de 1 ano" : !v.pessoa.saiuEm ? "saiu do rol" : `saiu em ${dataBr(v.pessoa.saiuEm)}`, v.como ?? ""].filter(Boolean).join(" ");
export const foraDoRol = (v: Volta): string => (v.dias === null || !v.pessoa.saiuEm ? "fora do rol"
  : v.etapa === 1 ? `fora do rol desde ${dataBr(v.pessoa.saiuEm)}` : v.dias === 0 ? "fora do rol desde hoje" : `fora do rol ${dias(v.dias)}`);

/** "O sistema reconheceu": [em negrito, o resto] */
export function reconheceu(v: Volta, celular: boolean): readonly [string, string] {
  const quem = v.pessoa;
  if (v.etapa >= 2) {
    return ["Pode ser uma volta:", celular ? ` o nome é o mesmo de ${quem.nome}, matrícula ${matricula(quem.membroId)}, que saiu há mais de 1 ano. Confira com a pessoa.`
      : ` este cadastro${v.origem === "SITE" ? " do site" : ""} tem o mesmo nome de ${quem.nome}, matrícula ${matricula(quem.membroId)}, que saiu há mais de 1 ano. Só o nome e a matrícula ficaram: confira com a pessoa antes de confirmar.`];
  }
  if (celular) {
    return ["O sistema reconheceu:", ` é ${comArtigoInteiro(quem)}, que ${v.inteira && v.dias !== null ? `saiu ${dias(v.dias)}` : saiuDaVolta(v).replace(` ${v.como ?? ""}`, "")}.${v.inteira ? " A ficha ainda está inteira." : ""}`];
  }
  const cadastro = `este cadastro${v.origem === "SITE" ? " do site" : ""} é ${deQuem(quem)}, matrícula ${matricula(quem.membroId)}, que ${saiuDaVolta(v)}.`;
  const faz = v.dias === null ? "" : v.dias === 0 ? " Foi hoje:" : ` Faz ${v.dias} dia${v.dias === 1 ? "" : "s"}:`;
  const estado = v.inteira ? "a ficha ainda está inteira." : "a primeira parte já foi apagada, e o resto da ficha ainda está guardado.";
  return ["O sistema reconheceu:", ` ${cadastro}${faz ? `${faz} ${estado}` : ` ${estado.charAt(0).toUpperCase()}${estado.slice(1)}`}`];
}

export interface GrupoDaFicha { readonly titulo: string; readonly tom: "azul" | "ouro" | "verde"; readonly itens: readonly string[] }
/** "A ficha dele": o que volta, o que veio agora no cadastro e o que se preenche de novo */
export function fichaDaVolta(v: Volta): readonly GrupoDaFicha[] {
  const veio: GrupoDaFicha = { titulo: `Veio agora, do cadastro${v.origem === "SITE" ? " do site" : ""}`, tom: "azul", itens: v.vieram };
  const perdeu: GrupoDaFicha = { titulo: `Não voltam: ${ele(v.pessoa.sexo)} perdeu na saída`, tom: "ouro", itens: v.cargos };
  const semVazio = (gs: readonly GrupoDaFicha[]): readonly GrupoDaFicha[] => gs.filter((g) => g.itens.length > 0);
  if (v.inteira) {
    return semVazio([{ titulo: "Estava guardado: volta tudo, como era", tom: "verde", itens: ["Nome", "Matrícula", "Nascimento", "Contatos", "Endereço", "A família", "Batismo", "Casamento", "A linha do tempo"] }, perdeu]);
  }
  const deNovo = (itens: readonly string[]): GrupoDaFicha => ({ titulo: "Preencher de novo: foi apagado com o tempo", tom: "ouro", itens: itens.filter((i) => !v.vieram.includes(i)) });
  if (v.etapa < 2) {
    return semVazio([{ titulo: "Estava guardado: volta como era", tom: "verde", itens: ["Nome", "Matrícula", "Nascimento", "CPF", "Batismo", "Casamento", "A linha do tempo"] }, veio,
      deNovo(["Telefone", "E-mail", "Endereço", "A família"])]);
  }
  return semVazio([{ titulo: "Estava na lista do rol", tom: "verde", itens: ["Nome", "Matrícula"] }, veio,
    deNovo(["Nascimento", "CPF", "Batismo", "Casamento", "Estado civil", "A família", "Endereço", "O resto da ficha"])]);
}
