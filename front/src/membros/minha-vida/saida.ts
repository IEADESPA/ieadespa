// A saída do rol com a carta de mudança, do lado da tela (FASE 10, Membros, missão B, fatia 1; r29 e r31): o membro pede a carta na Minha vida ("Pedir a minha
// carta": a cidade e os filhos, depois conferir e confirmar com a senha) e baixa as cartas em "Minhas cartas" (a sessão que só abre
// as cartas, por 30 dias). As rotas: api/MinhaSaida e api/MinhasCartas. A lista das cidades é a mesma do servidor (api/shared/recursos/cidades-br.json),
// baixada só quando a pessoa escreve no campo.
import { ponte } from "../../comum/ponte";
import { pedir, qs, type Resultado } from "../../comum/api";
import type { TomChip } from "../../comum/tipos";
import { corDoDepartamento } from "../../comum/arrolamento";

export type Sexo = "M" | "F" | null;

/** um pedaço de texto da carta: o texto, ou o que sai em negrito */
export type Pedaco = string | { readonly forte: string };

export interface FilhoDaSaida {
  readonly membroId: number;
  readonly nome: string;
  readonly sexo: Sexo;
  readonly idade: number | null;
  /** "congregada", "congregado" ou null (membro) */
  readonly situacao: string | null;
}

export interface HistoricoDaCarta {
  readonly chegada: { readonly data: string; readonly forma: string | null; readonly congregacao: string | null } | null;
  readonly batismoAguas: { readonly data: string; readonly local: string | null } | null;
  readonly batismoEspirito: { readonly data: string; readonly aproximada: boolean } | null;
  readonly consagracoes: readonly { readonly nome: string; readonly data: string | null }[];
  readonly cargos: readonly { readonly nome: string; readonly inicio: string | null; readonly fim: string | null; readonly ativo: boolean }[];
}

export interface Previa {
  readonly pessoa: { readonly membroId: number; readonly nome: string; readonly sexo: Sexo; readonly congregacao: string | null; readonly area: string | null;
    readonly idade: number | null; readonly departamento?: string | null };
  readonly situacao: { readonly codigo: string; readonly rotulo: string };
  readonly filhos: readonly FilhoDaSaida[];
  readonly conjuge: { readonly nome: string; readonly sexo: Sexo } | null;
  readonly historico: HistoricoDaCarta;
  /** os cargos que ficam vagos na hora */
  readonly vagos: readonly string[];
  /** "diácono", "presbítero"... (a função que a pessoa deixa) ou null */
  readonly funcao: string | null;
  /** tem credencial de obreiro válida (é recolhida na hora) */
  readonly credencial: boolean;
  readonly emailMascarado: string | null;
  readonly dia: string;
  readonly ultimoDia: string;
}

export interface SaidaFeita {
  readonly saidaId: number;
  readonly membroId: number;
  readonly nome: string;
  readonly papel: string;
  readonly situacao: string;
  readonly protocolo: string;
}

export interface RespostaSaida {
  /** a sessão nova, só das cartas (as de antes caíram na saída) */
  readonly token: string;
  readonly dia: string;
  readonly ultimoDia: string;
  readonly emailEnviado: boolean;
  readonly emailMascarado: string | null;
  readonly saidas: readonly SaidaFeita[];
}

export interface CartaNaLista {
  readonly saidaId: number;
  readonly nome: string;
  /** "a sua", "a filha", "o filho" */
  readonly papel: string;
  /** "membro em comunhão", "congregada"... */
  readonly situacao: string;
  readonly protocolo: string;
  readonly codigo: string;
  readonly emitidaEm: string;
  readonly arquivo: string;
}

export interface MinhasCartas {
  readonly cartas: readonly CartaNaLista[];
  readonly dia?: string;
  readonly ultimoDia?: string;
  readonly congregacao?: string | null;
  /** só a cidade de destino ("Marabá") */
  readonly cidade?: string | null;
  /** para onde o e-mail das cartas foi (só se foi) */
  readonly emailMascarado?: string | null;
}

export interface TextosDaCarta {
  readonly cabecalho: { readonly igreja: string; readonly congregacao: string; readonly protocolo: string };
  readonly titulo: string;
  readonly local: string;
  readonly saudacao: string;
  readonly apresentacao: readonly Pedaco[];
  readonly situacao: { readonly membro: boolean; readonly congregado: boolean; readonly texto: string | null; readonly frase: string | null };
  readonly recomendacao: string;
  readonly historico: readonly (readonly [string, string])[];
  readonly acompanham: string | null;
  readonly emitida: string;
  readonly valeSemAssinatura: string;
  readonly assinaturas: readonly { readonly nome: string | null; readonly rotulo: string }[];
  readonly qr: { readonly url: string; readonly texto: string; readonly pedacos: readonly Pedaco[] };
  readonly codigo: string;
}

export interface Carta extends CartaNaLista {
  readonly textos: TextosDaCarta;
  /** o QR em traços: o lado (em módulos) e o caminho que a tela desenha num <path> */
  readonly qr: { readonly lado: number; readonly caminho: string };
}

const matricula = (): string => ponte().sessao().matricula;

export const lerPrevia = (): Promise<Resultado<Previa>> => pedir<Previa>("/minha-saida" + qs({ matricula: matricula() }));

/** sai do rol: a cidade (em branco, Parauapebas - PA), os filhos que vão junto e a senha */
export const sair = (pedido: { readonly destino: string; readonly filhos: readonly number[]; readonly senha: string }): Promise<Resultado<RespostaSaida>> =>
  pedir<RespostaSaida>("/minha-saida/sair", { metodo: "POST", corpo: { matricula: matricula(), ...pedido } });

export const lerMinhasCartas = (): Promise<Resultado<MinhasCartas>> => pedir<MinhasCartas>("/minhas-cartas" + qs({ matricula: matricula() }));

export const lerCarta = (saidaId: number): Promise<Resultado<Carta>> => pedir<Carta>(`/minhas-cartas/${saidaId}` + qs({ matricula: matricula() }));

/** a porta da carta: a de quem saiu ("Minhas cartas") ou a da secretaria (a lista das saídas) */
export type Porta = "membro" | "secretaria";
const SEM_CARTA = "Não deu para abrir a carta agora. Confira a internet e tente de novo.";
/** o PDF da carta pelo fetch autenticado da casca (um link solto iria sem a sessão); null se não veio */
async function pdfDaCarta(saidaId: number, porta: Porta): Promise<Blob | null> {
  const p = ponte();
  const caminho = porta === "secretaria" ? `/saidas-do-rol/carta/${saidaId}` + qs({ formato: "pdf" })
    : `/minhas-cartas/${saidaId}` + qs({ matricula: matricula(), formato: "pdf" });
  try {
    const res = await p.pedir(p.apiBase + caminho);
    return res.ok ? await res.blob() : null;
  } catch { return null; }
}
/** baixa o PDF; devolve "" ou a mensagem da falha */
export async function baixarCarta(saidaId: number, arquivo: string, porta: Porta = "membro"): Promise<string> {
  const pdf = await pdfDaCarta(saidaId, porta);
  if (!pdf) return SEM_CARTA;
  const url = URL.createObjectURL(pdf);
  const a = document.createElement("a");
  a.href = url;
  a.download = arquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "";
}
/** abre o PDF numa aba nova, com o imprimir do navegador (a CSP não deixa o PDF num quadro da página); se o navegador não abrir a aba, baixa */
export async function imprimirCarta(saidaId: number, arquivo: string, porta: Porta = "membro"): Promise<string> {
  const pdf = await pdfDaCarta(saidaId, porta);
  if (!pdf) return SEM_CARTA;
  const url = URL.createObjectURL(pdf);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return window.open(url, "_blank") ? "" : baixarCarta(saidaId, arquivo, porta);
}
/** compartilha o arquivo pelo celular; sem o compartilhar do aparelho, baixa */
export async function compartilharCarta(saidaId: number, arquivo: string, nome: string, porta: Porta = "membro"): Promise<string> {
  const pdf = await pdfDaCarta(saidaId, porta);
  if (!pdf) return SEM_CARTA;
  const f = new File([pdf], arquivo, { type: "application/pdf" });
  if (!navigator.canShare?.({ files: [f] })) return baixarCarta(saidaId, arquivo, porta);
  try { await navigator.share({ files: [f], title: `Carta de mudança · ${nome}` }); } catch { /* a pessoa desistiu */ }
  return "";
}

// ---------- a lista das cidades do Brasil ----------
let cidades: Promise<readonly string[]> | null = null;
/** a chave da busca: sem acento, minúsculas, o hífen igual ao espaço (a mesma regra do servidor, api/shared/cidadesBr.js) */
export const chaveDaCidade = (texto: string): string =>
  texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’‘`´]/g, "'").replace(/[-\s]+/g, " ").trim();

function lista(): Promise<readonly string[]> {
  cidades ??= import("../../../../api/shared/recursos/cidades-br.json").then((m) => m.default as readonly string[])
    .catch((e: unknown) => { cidades = null; throw e; });
  return cidades;
}

// o estado da igreja (o da cidade que vale quando a pessoa deixa em branco, Parauapebas - PA): as cidades dele vêm primeiro na lista
const UF_DA_IGREJA = " - PA";
/** as cidades que começam com o que a pessoa escreveu (até `limite`): primeiro as do Pará, depois as outras, cada grupo na ordem da lista (alfabética) */
export async function buscarCidades(texto: string, limite = 4): Promise<readonly string[]> {
  const chave = chaveDaCidade(texto);
  if (chave.length < 2) return [];
  const todas = await lista();
  const doEstado: string[] = [];
  const outras: string[] = [];
  for (const c of todas) {
    if (!chaveDaCidade(c).startsWith(chave)) continue;
    if (c.endsWith(UF_DA_IGREJA)) { doEstado.push(c); if (doEstado.length >= limite) break; } else if (outras.length < limite) outras.push(c);
  }
  return [...doEstado, ...outras].slice(0, limite);
}

// ---------- os textos da tela do pedido (r31-pedido e r29-confirmar), tirados da prévia ----------
const FORMA_DA_CHEGADA: Readonly<Record<string, string>> = { BATISMO: "por batismo", CARTA_MUDANCA: "por carta de mudança", RECONCILIACAO: "por reconciliação",
  ACLAMACAO: "por aclamação" };
/** o cargo e a função no meio da frase: com a primeira letra minúscula ("tesoureiro de Vila Nova", "diácono") */
export const noMeioDaFrase = (t: string): string => (t ? t.charAt(0).toLocaleLowerCase("pt-BR") + t.slice(1) : t);
const primeiroNome = (nome: string): string => String(nome).trim().split(/\s+/)[0] ?? "";
/** "o Carlos", "a Beatriz" */
export const comArtigo = (p: { readonly nome: string; readonly sexo: Sexo }): string => `${p.sexo === "F" ? "a" : "o"} ${primeiroNome(p.nome)}`;
/** "a Beatriz e o Lucas"; "o Carlos, a Beatriz e o Lucas" */
export function listaComE(itens: readonly string[]): string {
  if (itens.length <= 1) return itens[0] ?? "";
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1] ?? ""}`;
}
const ano = (iso: string): string => iso.slice(0, 4);
const dataCurta = (iso: string): string => iso.slice(0, 10).split("-").reverse().join("/");

/** "A carta leva o seu histórico" (r31-pedido): a chegada, os batismos, as consagrações e os cargos, curtos, com os anos */
export function fatosDaPrevia(pr: Previa): readonly (readonly [string, string])[] {
  const h = pr.historico;
  const chegada = !h.chegada ? "—" : h.chegada.forma === "APRESENTACAO"
    ? `${dataCurta(h.chegada.data)}, ${pr.pessoa.sexo === "F" ? "apresentada" : "apresentado"}`
    : [dataCurta(h.chegada.data), FORMA_DA_CHEGADA[h.chegada.forma ?? ""]].filter(Boolean).join(", ");
  const batismos = [h.batismoAguas ? `nas águas em ${ano(h.batismoAguas.data)}` : "",
    h.batismoEspirito ? `no Espírito Santo ${h.batismoEspirito.aproximada ? "por volta de" : "em"} ${ano(h.batismoEspirito.data)}` : ""].filter(Boolean).join(" · ");
  const consagracoes = h.consagracoes.map((c) => (c.data ? `${noMeioDaFrase(c.nome)} em ${ano(c.data)}` : noMeioDaFrase(c.nome))).join(" · ");
  // os cargos: os de agora primeiro (o mais novo antes), depois os que já terminaram; dois pelo nome e "e mais N"
  const recente = (x: { readonly inicio: string | null }, y: { readonly inicio: string | null }): number => String(y.inicio ?? "").localeCompare(String(x.inicio ?? ""));
  const cargos = [...h.cargos.filter((c) => c.ativo).sort(recente), ...h.cargos.filter((c) => !c.ativo).sort(recente)].map((c) => noMeioDaFrase(c.nome));
  const textoCargos = cargos.length > 2 ? `${cargos.slice(0, 2).join(", ")} e mais ${cargos.length - 2}` : listaComE(cargos);
  return [["Chegada", chegada], ["Batismos", batismos || "—"], ["Consagrações", consagracoes || "—"], ["Cargos", textoCargos || "—"]];
}

/** a linha de baixo do nome (r29: "matrícula 2.317 · 48 anos · diácono · tesoureiro de Vila Nova") */
export function subDaPessoa(pr: Previa): string {
  return [`matrícula ${pr.pessoa.membroId.toLocaleString("pt-BR")}`, pr.pessoa.idade !== null ? `${pr.pessoa.idade} anos` : "",
    pr.funcao ? noMeioDaFrase(pr.funcao) : "", pr.vagos[0] ? noMeioDaFrase(pr.vagos[0]) : ""].filter(Boolean).join(" · ");
}

/** a linha de baixo do filho (r29: "filha · 15 anos · congregada") */
export const subDoFilho = (f: FilhoDaSaida): string =>
  [f.sexo === "F" ? "filha" : "filho", f.idade !== null ? `${f.idade} anos` : "", f.situacao ?? ""].filter(Boolean).join(" · ");

/** a cor do círculo de iniciais pelo departamento da idade (r28: Crianças, Adolescentes, Varões ou Senhoras) */
export const corDaIdade = (idade: number | null, sexo: Sexo): string =>
  corDoDepartamento(idade !== null && idade < 12 ? "Crianças" : idade !== null && idade < 18 ? "Adolescentes" : sexo === "F" ? "Senhoras" : "Varões");

export const tomDaSituacao = (codigo: string): TomChip => (codigo === "COMUNHAO" ? "verde" : codigo === "PAZ" ? "info" : "atrasado");

export type Linha = readonly [icone: string, texto: string];

/** "O que acontece na hora" (r29-confirmar), para quem sai e os filhos marcados. A linha da escala fica de fora: o módulo de Escalas está quieto */
export function oQueAconteceNaHora(pr: Previa, filhos: readonly FilhoDaSaida[], celular: boolean): readonly Linha[] {
  const junto = listaComE(filhos.map(comArtigo));
  const de = pr.pessoa.congregacao ? ` de ${pr.pessoa.congregacao}` : "";
  const vagos = pr.vagos.map(noMeioDaFrase);
  const funcao = pr.funcao ? noMeioDaFrase(pr.funcao) : "";
  const linhas: Linha[] = [["pessoa", celular ? `Você sai${de} hoje${junto ? `, com ${junto}` : ""}`
    : `Você sai do rol de membros${de} hoje, ${dataCurta(pr.dia)}${junto ? `, junto com ${junto}` : ""}`]];
  if (vagos.length) {
    const umSo = vagos.length === 1;
    linhas.push(["maleta", celular ? `${umSo ? "Fica vago" : "Ficam vagos"}: ${listaComE(vagos)}`
      : `${umSo ? "Fica vago" : "Ficam vagos"} na hora: ${listaComE(vagos)}. O dirigente escolhe quem assume`]);
  }
  if (funcao) {
    linhas.push(["escudo", celular ? `Deixa de ser ${funcao}${pr.credencial ? "; a credencial é recolhida" : ""}`
      : `Você deixa de ser ${funcao}${pr.credencial ? ", e a credencial de obreiro é recolhida" : ""}`]);
  } else if (pr.credencial) {
    linhas.push(["escudo", celular ? "A credencial é recolhida" : "A credencial de obreiro é recolhida"]);
  }
  linhas.push(["cartao", celular ? "A carteirinha mostra só o seu nome" : "A carteirinha passa a mostrar só o seu nome"]);
  if (!celular) linhas.push(["envelope", "Param os comunicados da igreja"]);
  return linhas;
}

/** "E depois" (r29-confirmar) */
export function oQueVemDepois(pr: Previa, quantas: number): readonly Linha[] {
  return [
    ["doc", `${quantas > 1 ? `As ${quantas} cartas ficam` : "A carta fica"} aqui por 30 dias, só para baixar${pr.emailMascarado ? ", e uma cópia vai para o seu e-mail" : ""}`],
    ["relogio", `A partir de ${dataCurta(pr.ultimoDia)}, os seus dados começam a ser apagados, sozinhos. Com 1 ano, sai todo o resto`],
    ["cadeado", "Ficam só o seu nome e a sua matrícula, na lista do rol. Os recibos de dízimos e ofertas são da tesouraria: a lei manda guardar 5 anos"]
  ];
}

/** o subtítulo da confirmação (r29: "o Carlos, a Beatriz e o Lucas saem de Vila Nova"; sozinho, "você sai de Vila Nova") */
export function quemSai(pr: Previa, filhos: readonly FilhoDaSaida[]): string {
  const de = pr.pessoa.congregacao ? ` de ${pr.pessoa.congregacao}` : "";
  return filhos.length ? `${listaComE([comArtigo(pr.pessoa), ...filhos.map(comArtigo)])} saem${de}` : `você sai${de}`;
}

/** a cidade escrita, se for uma da lista (o nome certo, com acento); "" em branco (fica Parauapebas - PA); null se não for da lista */
export async function cidadeEscolhida(texto: string): Promise<string | null> {
  const chave = chaveDaCidade(texto);
  if (!chave) return "";
  return (await lista()).find((c) => chaveDaCidade(c) === chave) ?? null;
}
