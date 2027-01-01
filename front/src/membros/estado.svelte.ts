// O estado do módulo Membros que várias telas dividem: em que tela a pessoa está (com o "voltar"), os contadores do menu e das pílulas,
// e os catálogos lidos uma vez (departamentos e congregações).
import { pedir, qs, type Resultado } from "../comum/api";
import { ponte } from "../comum/ponte";
import type { Congregacao, Departamento, ExclusaoRapida, PaginaPreCadastros, PaginaTransferencias, ResumoPainel, Sugestao } from "./tipos";

export type SecaoFicha = "resumo" | "dados" | "familia" | "vida" | "cargos" | "ministerios" | "assembleia" | "documentos" | "alteracoes";
// as caixas do servidor (GestaoTransferencias): "andamento" = todas as pendentes do escopo; "paradas" só a Geral
export type AbaTransferencias = "chegando" | "saindo" | "concluidos" | "paradas" | "andamento";
// as abas de Fichas repetidas (r37-repetidas, aprovada em 08/12/2026)
export type AbaRepetidas = "parecidas" | "numeros" | "juncoes" | "marcar";
const ABAS_REPETIDAS: readonly AbaRepetidas[] = ["parecidas", "numeros", "juncoes", "marcar"];

/** as telas do módulo (as do menu e as de dentro) */
export type Rota =
  | { readonly tela: "painel" }
  | { readonly tela: "pessoas" }
  | { readonly tela: "fila" }
  | { readonly tela: "cadastrar" }
  | { readonly tela: "rapido" }
  | { readonly tela: "transferencias"; readonly aba: AbaTransferencias }
  | { readonly tela: "transferir"; readonly membroId: number | null }
  | { readonly tela: "transferencia"; readonly id: number }
  // as saídas do rol (#78, r29-saida e r31): a lista do mês, o pedido da secretaria por alguém, quem pediu (a Geral) e a carta de uma saída
  | { readonly tela: "saidas" }
  | { readonly tela: "pedirPorAlguem"; readonly membroId: number | null }
  | { readonly tela: "pedidas" }
  | { readonly tela: "cartaDaSaida"; readonly id: number }
  // o falecimento (#78, r29-falecimento): registrar, a ficha guardada de quem faleceu, e os cargos que as saídas deixaram vagos (r29-vagos)
  | { readonly tela: "falecimento"; readonly membroId: number | null }
  | { readonly tela: "falecido"; readonly id: number }
  | { readonly tela: "cargosVagos" }
  // o que fica guardado de quem saiu (r29-guardado): uma pessoa e a lista; e a volta de quem saiu, a partir da fila (r31-volta; o id é o do pré-cadastro)
  | { readonly tela: "guardado"; readonly id: number }
  | { readonly tela: "quemSaiu" }
  | { readonly tela: "volta"; readonly id: number }
  // o abandono (#78, r29-abandono e r31-abandono): os casos de cada nível, um caso e o registro da reunião da Câmara de liderança (a Geral)
  | { readonly tela: "abandono" }
  | { readonly tela: "casoAbandono"; readonly id: number }
  | { readonly tela: "reuniaoCamara" }
  | { readonly tela: "repetidas"; readonly aba: AbaRepetidas }
  | { readonly tela: "juntar"; readonly a: number; readonly b: number }
  | { readonly tela: "sugestoes" }
  | { readonly tela: "importar" }
  | { readonly tela: "carteirinhas"; readonly congregacaoId: number | null }
  | { readonly tela: "editor"; readonly modeloId: number }
  // completar o arrolamento (rodada 28): uma ficha da lista ou a primeira de uma congregação ("uma por uma"). A fila das que vieram sem congregação não existe
  // mais (G3, decisão dele de 24/11/2026: sem congregação não há importação)
  | { readonly tela: "completar"; readonly matricula: number | null; readonly congregacaoId: number | null }
  | { readonly tela: "ficha"; readonly id: number; readonly secao: SecaoFicha }
  // o endereço do membro com o bairro da lista e o alfinete da casa (rodada 33, r33Ficha; a Estrutura, F9): o lápis do endereço na ficha e o mapa da Estrutura
  | { readonly tela: "endereco"; readonly id: number }
  // r37-senha (#120): "Sueli Rocha · a senha para entrar", a senha provisória que a secretaria gera na ficha
  | { readonly tela: "senha"; readonly id: number }
  // #341: excluir a ficha que não devia ter entrado, uma (da ficha) ou várias (escolhidas na lista de Pessoas)
  | { readonly tela: "excluir"; readonly ids: readonly number[] }
  // #356: enviar o acesso por e-mail a várias (escolhidas na lista de Pessoas)
  | { readonly tela: "acesso"; readonly ids: readonly number[] };

const inteiro = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null);
const TELAS_SIMPLES = ["painel", "pessoas", "fila", "cadastrar", "rapido", "saidas", "pedidas", "abandono", "reuniaoCamara", "cargosVagos", "quemSaiu", "sugestoes", "importar"] as const;
const SECOES: readonly SecaoFicha[] = ["resumo", "dados", "familia", "vida", "cargos", "ministerios", "assembleia", "documentos", "alteracoes"];
/** a rota que chega de FORA (a casca, a busca do alto): só telas conhecidas, com ids inteiros; o resto é ignorado (fica a tela de agora) */
export function lerRota(x: unknown): Rota | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const tela = o.tela;
  if ((TELAS_SIMPLES as readonly unknown[]).includes(tela)) return { tela: tela as (typeof TELAS_SIMPLES)[number] };
  if (tela === "desligamentos") return { tela: "saidas" };   // o nome antigo da tela
  if (tela === "pedirPorAlguem" || tela === "falecimento") return { tela, membroId: inteiro(o.membroId) };
  if (tela === "ficha") { const id = inteiro(o.id); return id ? { tela, id, secao: SECOES.includes(o.secao as SecaoFicha) ? (o.secao as SecaoFicha) : "resumo" } : null; }
  if (tela === "endereco") { const id = inteiro(o.id); return id ? { tela, id } : null; }
  if (tela === "transferencias") return { tela, aba: o.aba === "saindo" || o.aba === "concluidos" || o.aba === "paradas" || o.aba === "andamento" ? o.aba : "chegando" };
  if (tela === "repetidas") return { tela, aba: ABAS_REPETIDAS.includes(o.aba as AbaRepetidas) ? (o.aba as AbaRepetidas) : "parecidas" };
  if (tela === "transferir") return { tela, membroId: inteiro(o.membroId) };
  if (tela === "transferencia" || tela === "senha" || tela === "cartaDaSaida" || tela === "casoAbandono" || tela === "falecido" || tela === "guardado" || tela === "volta") { const id = inteiro(o.id); return id ? { tela, id } : null; }
  if (tela === "carteirinhas") return { tela, congregacaoId: inteiro(o.congregacaoId) };
  if (tela === "editor") { const id = inteiro(o.modeloId); return id ? { tela, modeloId: id } : null; }
  if (tela === "completar") {
    const matricula = inteiro(o.matricula), congregacaoId = inteiro(o.congregacaoId);
    return matricula || congregacaoId ? { tela, matricula, congregacaoId } : null;
  }
  if (tela === "juntar") { const a = inteiro(o.a), b = inteiro(o.b); return a && b && a !== b ? { tela, a, b } : null; }
  return null;
}

export type ChaveMenu = "painel" | "pessoas" | "fila" | "cadastrar" | "transferencias" | "saidas" | "abandono" | "cargosVagos" | "repetidas" | "sugestoes" | "carteirinhas" | "importar";

/** a qual item do menu cada tela pertence (o item marcado e o caminho do topo) */
export function itemDoMenu(r: Rota): ChaveMenu {
  switch (r.tela) {
    case "ficha": case "completar": case "endereco": case "senha": case "excluir": case "acesso": return "pessoas";
    case "rapido": case "volta": return "fila";
    case "transferir": case "transferencia": return "transferencias";
    case "pedirPorAlguem": case "pedidas": case "cartaDaSaida": case "falecimento": case "falecido": case "guardado": case "quemSaiu": return "saidas";
    case "casoAbandono": case "reuniaoCamara": return "abandono";
    case "juntar": return "repetidas";
    case "editor": return "carteirinhas";
    default: return r.tela;
  }
}

export const nav = $state<{ rota: Rota; pilha: Rota[] }>({ rota: { tela: "painel" }, pilha: [] });

/** abre uma tela; `nova` = começa o caminho de novo (item do menu), sem "voltar". Entrar em Pessoas assim (o menu, as pílulas, os avisos do Painel)
 *  começa com a lista limpa (#106) */
export function ir(r: Rota, nova = false): void {
  if (r.tela === "pessoas" && nav.rota.tela !== "pessoas") limparLista();
  if (nova) nav.pilha = [];
  else nav.pilha = [...nav.pilha.slice(-19), nav.rota];
  nav.rota = r;
  const conteudo = document.querySelector(".conteudo");
  if (conteudo) conteudo.scrollTop = 0;
}
export function voltar(padrao: Rota = { tela: "painel" }): void {
  const ant = nav.pilha[nav.pilha.length - 1];
  nav.pilha = nav.pilha.slice(0, -1);
  if (!ant && padrao.tela === "pessoas") limparLista();
  nav.rota = ant ?? padrao;
}
/** volta à lista de Pessoas de uma tela aberta nela (o caminho do alto, o fim do envio ou da exclusão): com a busca e os filtros (#106), se foi dela que a
 *  pessoa veio */
export function voltarALista(): void {
  const guardada = nav.pilha.some((r) => r.tela === "pessoas") ? { ...lista } : null;
  ir({ tela: "pessoas" }, true);
  if (guardada) Object.assign(lista, guardada);
}

export const contadores = $state({ fila: 0, transferencias: 0, repetidas: 0, sugestoes: 0, lidos: false, falhou: false });

/** os números do menu e das pílulas: cada um com o seu pedido curto (porPagina=1), em paralelo; o que falhar fica 0 */
let contSeq = 0;
export async function lerContadores(): Promise<void> {
  const meu = ++contSeq;
  const [fila, tr, rep, sug] = await Promise.all([
    pedir<PaginaPreCadastros>("/pre-cadastros" + qs({ caixa: "fila", porPagina: 1 })),
    pedir<PaginaTransferencias>("/transferencias" + qs({ caixa: "chegando", porPagina: 1 })),
    pedir<{ total: number }>("/fichas-repetidas"),
    pedir<Sugestao[]>("/fila-aprovacoes")
  ]);
  if (meu !== contSeq) return;
  // o que falhou fica com o número de antes (e conta como falha): um aviso não some só porque a leitura caiu
  if (fila.ok) contadores.fila = Number(fila.dados.total) || 0;
  if (tr.ok) contadores.transferencias = Number(tr.dados.total) || 0;
  if (rep.ok) contadores.repetidas = Number(rep.dados.total) || 0;
  if (sug.ok && Array.isArray(sug.dados)) contadores.sugestoes = sug.dados.length;
  contadores.falhou = !(fila.ok && tr.ok && rep.ok && sug.ok);
  contadores.lidos = true;
}

// ---- os catálogos (lidos uma vez por entrada no módulo); a falha fica guardada para a tela dizer por que a lista está vazia ----
export const falhasCatalogo = $state({ departamentos: "", destinos: "" });
let depsPromessa: Promise<readonly Departamento[]> | null = null;
export function departamentos(): Promise<readonly Departamento[]> {
  depsPromessa ??= pedir<Departamento[] | { itens: Departamento[] }>("/catalogos/departamentos").then((r) => {
    if (!r.ok) { depsPromessa = null; falhasCatalogo.departamentos = r.mensagem; return []; }
    falhasCatalogo.departamentos = "";
    const lista = Array.isArray(r.dados) ? r.dados : r.dados.itens ?? [];
    return lista.filter((d) => d.ativo !== false);
  });
  return depsPromessa;
}
/** é departamento (a faixa de idade) ou ministério/secretaria? (o catálogo antigo sem tipo conta como departamento) */
export const ehDepartamento = (d: Departamento): boolean => !d.tipo || d.tipo === "DEPARTAMENTO";
let congsPromessa: Promise<readonly Congregacao[]> | null = null;
/** as congregações para onde se pode transferir (com a área) */
export function congregacoesDestino(): Promise<readonly Congregacao[]> {
  congsPromessa ??= pedir<{ congregacoes: Congregacao[] }>("/transferencias" + qs({ destinos: 1 })).then((r) => {
    if (!r.ok) { congsPromessa = null; falhasCatalogo.destinos = r.mensagem; return []; }
    falhasCatalogo.destinos = "";
    return r.dados.congregacoes ?? [];   // o servidor já manda só as ativas
  });
  return congsPromessa;
}
/** o que as duas telas do cadastro leem ao abrir: onde quem está logado cadastra (#113) e se as matrículas novas já começaram (#114) */
export interface CadastroAoAbrir { readonly congregacoes: readonly Congregacao[]; readonly matriculasLiberadas: boolean }
let congsCadastroPromessa: Promise<Resultado<CadastroAoAbrir>> | null = null;
/**
 * as congregações onde quem está logado cadastra gente (#113): as ativas do escopo dele, com ou sem ninguém no rol (antes vinham do resumo do painel, que só
 * conta quem já está no rol, e a congregação vazia não recebia a primeira pessoa). Lidas uma vez por entrada no módulo; a falha não fica guardada.
 * #114: e se as matrículas novas já começaram (a importação do sistema pago concluída). Enquanto travadas, a leitura também não fica guardada: a Geral pode
 * terminar a importação nesta mesma entrada, e o aviso tem de sumir na próxima abertura. A API de antes (sem o campo) não acende o aviso.
 */
export function congregacoesDoCadastro(): Promise<Resultado<CadastroAoAbrir>> {
  congsCadastroPromessa ??= pedir<{ congregacoes?: Congregacao[]; matriculasLiberadas?: boolean }>("/pessoas" + qs({ lista: "congregacoes" })).then((r): Resultado<CadastroAoAbrir> => {
    if (!r.ok) { congsCadastroPromessa = null; return r; }
    const liberadas = r.dados.matriculasLiberadas !== false;
    if (!liberadas) congsCadastroPromessa = null;
    return { ok: true, dados: { congregacoes: r.dados.congregacoes ?? [], matriculasLiberadas: liberadas }, status: r.status };
  });
  return congsCadastroPromessa;
}
/** #114: o aviso das duas telas do cadastro enquanto a importação do sistema pago não terminou (o título é a frase da recusa ao salvar, shared/matriculaNova.js) */
export const MATRICULAS_TRAVADAS = {
  titulo: "As matrículas novas só começam depois da importação do sistema pago.",
  texto: "Até lá, não dá para cadastrar pessoa nova por aqui; quem já está no sistema pago chega pela importação."
} as const;

// ---- o resumo do painel: guardado para o escopo do menu e para a lista saber se há várias congregações ----
export const escopo = $state<{ resumo: ResumoPainel | null }>({ resumo: null });

/**
 * a tela fica presa numa congregação (o cadeado) só no nível LOCAL. A área e a Geral sempre escolhem (o chip "A área toda" ou o da Geral), mesmo quando o
 * resumo traz uma congregação só (na produção de 01/12, as 2 pessoas do rol eram da Sede, e a Geral via a Sede com o cadeado, como se fosse a local)
 */
export function presoNaCongregacao(): boolean {
  const s = ponte().sessao();
  return !s.geral && (s.nivel === null || s.nivel === "CONGREGACAO");
}
/** "1 congregação", "12 congregações" */
export const nCongregacoes = (n: number): string => `${n} ${n === 1 ? "congregação" : "congregações"}`;
/** o nome do nível geral (rodadas 29 e 30): a Sede administrativa, que não é a congregação Sede */
export const NOME_GERAL = "Sede administrativa";
/** o nome da congregação nos chips: a congregação Sede aparece como "Congregação Sede", para não se confundir com a Sede administrativa (rodadas 29 e 30) */
export const nomeDaCongregacao = (nome: string): string => (nome.trim() === "Sede" ? "Congregação Sede" : nome);

export function textoEscopo(r: ResumoPainel | null): string {
  const s = ponte().sessao();
  if (s.geral) return `${NOME_GERAL} · Secretaria Geral`;
  const congs = r?.congregacoes ?? [];
  if (s.nivel === "AREA") return `Área · ${nCongregacoes(congs.length)}`;
  if (presoNaCongregacao() && congs.length === 1 && congs[0]) return `Congregação ${congs[0].nome}`;
  return congs.length ? nCongregacoes(congs.length) : "";
}

/** quem cuida do cadastro: cadastra e mexe (a permissão "pessoas"). Quem só vê ("pessoas_ver", #147: ex. o Pastor de Área) abre o módulo e lê, sem os
 *  botões de mudar. O servidor confere de novo. */
export function cuidaDoCadastro(): boolean {
  return ponte().sessao().permissoes.includes("pessoas");
}

/** os cargos vagos vêm da Estrutura: só para quem tem essa permissão (o servidor confere de novo) */
export function veCargosVagos(): boolean {
  return ponte().sessao().permissoes.includes("estrutura");
}
// ---- #341: a exclusão rápida (só a Geral, até a data que o servidor diz): perguntada uma vez; a falha não fica guardada e só esconde os botões ----
let exclusaoPromessa: Promise<ExclusaoRapida | null> | null = null;
export function exclusaoRapida(): Promise<ExclusaoRapida | null> {
  if (!ponte().sessao().geral || !cuidaDoCadastro()) return Promise.resolve(null);
  exclusaoPromessa ??= pedir<ExclusaoRapida>("/excluir-fichas").then((r) => {
    if (!r.ok) { exclusaoPromessa = null; return null; }
    return r.dados.pode ? r.dados : null;
  });
  return exclusaoPromessa;
}
/** as escolhidas na lista: ficam ao ir para a confirmação e voltar, e ao trocar de página ou de filtro */
export const escolha = $state<{ para: "excluir" | "acesso" | null; ids: number[] }>({ para: null, ids: [] });
export function largarEscolha(): void { escolha.para = null; escolha.ids = []; }
/** #356: até quantas pessoas recebem o acesso de uma vez (api/shared/acessoEmail.js; o servidor confere de novo) */
export const MAXIMO_ACESSOS = 50;

// ---- a lista de Pessoas: a busca, os filtros, a ordem e a página ficam ao abrir uma ficha e voltar (#106); quem entra em Pessoas de outro jeito começa da lista inteira ----
export type OrdemPessoas = "nome" | "matricula" | "congregacao" | "area" | "situacao" | "cargo" | "departamento";
const listaInteira = () => ({ acesso: null as string | null, busca: "", congregacaoId: null as number | null, situacao: null as string | null, departamentoId: null as number | null, porPagina: 20, pagina: 1, ordem: "nome" as OrdemPessoas, desc: false });
export const lista = $state(listaInteira());
function limparLista(): void { Object.assign(lista, listaInteira()); }
/** o envio do acesso acabou ou foi cancelado (#356): a lista volta a mostrar todos, desde a primeira página */
export function largarAcesso(): void { largarEscolha(); lista.acesso = null; lista.pagina = 1; }

export function zerarModulo(): void {
  limparLista();
  nav.rota = { tela: "painel" };
  nav.pilha = [];
  depsPromessa = null;
  congsPromessa = null;
  congsCadastroPromessa = null;
  exclusaoPromessa = null;
  largarEscolha();
  escopo.resumo = null;
  contadores.lidos = false;
  falhasCatalogo.departamentos = "";
  falhasCatalogo.destinos = "";
}
