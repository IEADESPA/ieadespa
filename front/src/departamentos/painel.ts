// Os textos do painel do mês (#194; r39-painel): o que falta em cada relatório, o prazo como se fala e os passos do líder local. depPainelTela.test.js prova.
import { emReais } from "../financeiro/lancamentos";
import { dia, diaDaSemana, faltaParaEnviar, juntar, PASSOS, type Conta, type PassoDoCaminho } from "./relatorio";
import type { ItemDoPainel, Papel, PainelDoMes, RelatorioDoMes } from "./tipos";

/** a marca curta de cada um dos 8 e de que ele cuida; o que não está na lista mostra as primeiras letras */
const OITO: Readonly<Record<string, readonly [string, string]>> = { UCADESPA: ["UCA", "as crianças"], UMADESPA: ["UMA", "os jovens"], USADESPA: ["USA", "as irmãs"], UHADESPA: ["UHA", "os irmãos"],
  SEMIADESPA: ["SEMI", "o discipulado"], "Ação da Fé": ["AF", "as cestas e a ajuda"], EBD: ["EBD", "as aulas de domingo"], "Família": ["FAM", "as famílias"] };
export const marca = (sigla: string): string => OITO[sigla]?.[0] ?? sigla.slice(0, 3).toUpperCase();
export const foco = (sigla: string): string => OITO[sigla]?.[1] ?? "";
/** "os jovens" → "Jovens": o nome de quem o departamento reúne */
export const gente = (sigla: string): string => { const g = foco(sigla).replace(/^(os|as|o|a) /, ""); return g ? g.charAt(0).toUpperCase() + g.slice(1) : "Pessoas"; };

/** quantos dias faltam até o limite: "Hoje", "Amanhã", "falta 1 dia"... negativo, já passou */
export const diasAte = (hoje: string, limite: string): number => Math.round((Date.parse(`${limite}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 86400000);
const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** o prazo como se fala: "hoje, 10/03", "amanhã, 10/03", "quarta, 10/03" */
export function prazoFalado(hoje: string, limite: string): string {
  const n = diasAte(hoje, limite);
  return n === 0 ? `hoje, ${dia(limite)}` : n === 1 ? `amanhã, ${dia(limite)}` : diaDaSemana(limite);
}
export const Prazo = (hoje: string, limite: string): string => maiuscula(prazoFalado(hoje, limite));
export function quantoFalta(hoje: string, limite: string): string {
  const n = diasAte(hoje, limite);
  return n < 0 ? "já passou" : n === 0 ? "é o último dia" : n === 1 ? "falta 1 dia" : `faltam ${n} dias`;
}

/** até três nomes; mais que isso, só a conta já diz: "UMADESPA e EBD" */
export const quais = (nomes: readonly string[]): string => (nomes.length > 3 ? "" : juntar(nomes));

/** o que ainda falta num rascunho, na ordem em que se preenche */
export function faltaNoRascunho(i: Pick<ItemDoPainel, "rascunho">): string {
  const r = i.rascunho;
  if (!r) return "";
  if (r.domingos && r.domingos[0] < r.domingos[1]) return `${r.domingos[0]} de ${r.domingos[1]} domingos`;
  if (r.semAcoes) return "faltam as ações";
  if (r.semFoto) return "falta o comprovante";
  return "falta enviar";
}

const VEZ: Record<Papel, string> = { LOCAL: "do local", AREA: "da área", GERAL: "da Geral", SECRETARIA: "da Secretaria Geral" };
/** o prazo de quem está com a vez, para o número do alto e a linha de baixo do título */
export function prazoDeAgora(p: Pick<PainelDoMes, "hoje" | "vezDe" | "limites">): { limite: string; rotulo: string; valor: string; nota: string; frase: string } {
  const limite = { LOCAL: p.limites.local, AREA: p.limites.area, GERAL: p.limites.geral, SECRETARIA: p.limites.secretaria }[p.vezDe], falado = prazoFalado(p.hoje, limite), perto = diasAte(p.hoje, limite);
  return { limite, rotulo: `O prazo ${VEZ[p.vezDe]}`, valor: maiuscula(diaDaSemana(limite)), nota: quantoFalta(p.hoje, limite),
    frase: perto < 0 ? "os prazos já passaram" : `o prazo ${p.vezDe === "LOCAL" ? "" : `${VEZ[p.vezDe]} `}é ${perto < 2 ? falado.split(",")[0] : falado}` };
}

/** os 5 cartões do caminho do mês, com o de agora marcado */
export function passosDoMes(p: Pick<PainelDoMes, "limites" | "vezDe" | "numeros">): { rotulo: string; nota: string; estado: "feito" | "agora" | "depois" }[] {
  const ordem: Papel[] = ["LOCAL", "AREA", "GERAL", "SECRETARIA"], dias = [p.limites.local, p.limites.area, p.limites.geral, p.limites.secretaria];
  const fechado = p.numeros.de > 0 && p.numeros.aceitos === p.numeros.de, agora = fechado ? 4 : ordem.indexOf(p.vezDe);
  return ["Local", "Área", "Geral do departamento", "Secretaria Geral", "Aceito"].map((rotulo, i) => ({ rotulo, nota: dias[i] ? `até ${dia(dias[i] ?? "")}` : "ninguém muda mais",
    estado: i < agora || (fechado && i === 4) ? "feito" : i === agora ? "agora" : "depois" }));
}
/** o mesmo caminho, com o que cada um faz (o cartão "O seu limite") */
export const passosDoLimite = (p: Pick<PainelDoMes, "limites" | "vezDe" | "numeros">): PassoDoCaminho[] =>
  passosDoMes(p).map((x, i) => ({ ...x, rotulo: PASSOS[i] ?? x.rotulo, nota: i < 4 ? x.nota : "" }));

const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
/** o mês do líder local, passo a passo (r39Lucas): o que já está e o que falta; `faltam`: quantas coisas antes de enviar */
export function passosDoLocal(r: RelatorioDoMes, conta: Conta): { passos: PassoDoCaminho[]; faltam: number; soAFoto: boolean } {
  const doMes = r.campos.filter((c) => !c.porDomingo), acoes = doMes.filter((c) => c.grupo === "ACOES"), contagem = doMes.filter((c) => c.grupo === "CONTAGEM");
  const extra = (comeco: string) => r.eventosEIntegracao.filter((e) => e.nome.startsWith(comeco)).reduce((s, e) => s + e.valor, 0);
  const dizer = (l: typeof doMes) => l.filter((c) => c.valor > 0).slice(0, 2).map((c) => `${c.valor.toLocaleString("pt-BR")} ${c.rotulo.toLowerCase()}`).join(" · ");
  const lista: { rotulo: string; nota: string; falta: boolean }[] = [];
  if (r.domingos) lista.push({ rotulo: "Os domingos", nota: `${r.domingos.length - r.domingosQueFaltam.length} de ${r.domingos.length} lançados`, falta: r.domingosQueFaltam.length > 0 });
  const doCadastro = contagem.filter((c) => c.origem === "CADASTRO");
  if (contagem.length) lista.push(doCadastro.length ? { rotulo: "Quantos são", nota: `${doCadastro.reduce((s, c) => s + c.valor, 0).toLocaleString("pt-BR")} ${gente(r.departamento.sigla).toLowerCase()}, do cadastro`, falta: false }
    : { rotulo: "Quantos são", nota: dizer(contagem) || "nada anotado ainda", falta: !contagem.some((c) => c.valor > 0) });
  if (acoes.length) lista.push({ rotulo: "Ações", nota: dizer(acoes) || "nada anotado ainda", falta: !acoes.some((c) => c.valor > 0) });
  lista.push({ rotulo: "Eventos e integração", nota: `${n(extra("eventos"), "evento", "eventos")} · ${n(extra("integracao"), "integração", "integrações")}`, falta: false });
  const fotos = [conta.geral && r.dinheiro.partes.GERAL === "FALTA" ? "da Geral" : "", r.dinheiro.naContaDaIgreja && conta.local && r.dinheiro.partes.LOCAL === "FALTA" ? "do local" : ""].filter(Boolean);
  lista.push({ rotulo: "Dinheiro", nota: fotos.length ? `falta a foto do Pix ${juntar(fotos)}` : conta.semRegra ? "sem o rateio cadastrado" : conta.total ? `${emReais(conta.total)} no mês` : "nada entrou", falta: fotos.length > 0 || conta.semRegra });
  const faltam = lista.filter((x) => x.falta).length, primeiro = lista.findIndex((x) => x.falta);
  const passos: PassoDoCaminho[] = lista.map((x, i) => ({ rotulo: x.rotulo, nota: x.nota, estado: !x.falta ? "feito" : i === primeiro ? "agora" : "depois" }));
  passos.push({ rotulo: "Enviar", nota: r.hoje < r.limites.abre ? `abre em ${dia(r.limites.abre)}` : `até ${prazoFalado(r.hoje, r.limites.local)}`, estado: faltam ? "depois" : "agora" });
  return { passos, faltam, soAFoto: fotos.length > 0 && faltam === 1 && !faltaParaEnviar(r, conta).startsWith("O envio abre") };
}
/** o quanto mudou do mês de antes, com o sinal: "+2", "−3", "igual" */
export const mudou = (agora: number, antes: number): string => (agora === antes ? "igual" : agora > antes ? `+${(agora - antes).toLocaleString("pt-BR")}` : `−${(antes - agora).toLocaleString("pt-BR")}`);
