// As contas e os textos do relatório do mês na TELA (#194; r39-relatorio e r39-chancelas). O servidor confere e guarda tudo (api/shared/depRelatorios.js e
// depDinheiro.js); aqui a conta do dinheiro só se repete para a pessoa ver o total mudar enquanto digita (depRelatorioTela.test.js prova que é a mesma).
import { mesLongo } from "../comum/formato";
import { emReais } from "../financeiro/lancamentos";
import type { CampoDoMes, Correcao, Destino, DinheiroDoMes, Limites, Papel, Passo, Ponto, RelatorioDoMes, Situacao } from "./tipos";

export type Tom = "azul" | "verde" | "ouro" | "verm" | "roxo" | "neutro";

/** a situação do relatório como a etiqueta diz */
export const SITUACAO: Record<Situacao, { readonly rotulo: string; readonly tom: Tom }> = {
  RASCUNHO: { rotulo: "rascunho", tom: "ouro" }, NA_AREA: { rotulo: "enviado · na área", tom: "azul" }, NA_GERAL: { rotulo: "na Geral", tom: "roxo" },
  NA_SECRETARIA: { rotulo: "na Secretaria Geral", tom: "roxo" }, DEVOLVIDO: { rotulo: "devolvido à Geral", tom: "verm" }, ACEITO: { rotulo: "aceito", tom: "verde" }
};
/** quem preencheu no lugar do local, como a etiqueta diz */
export const PREENCHEU: Record<Papel, string> = { LOCAL: "o local preencheu", AREA: "a área preencheu", GERAL: "a Geral preencheu", SECRETARIA: "a Secretaria Geral preencheu" };
export const NIVEL: Record<Passo["nivel"], string> = { LOCAL: "líder local", AREA: "a área", GERAL: "líder geral", SECRETARIA: "Secretaria Geral", TESOURARIA: "Tesouraria Geral" };

const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
/** "2027-03-10" → "10/03" */
export const dia = (iso: string | null): string => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
/** "2027-03-10" → "quarta, 10/03" */
export const diaDaSemana = (iso: string): string => `${SEMANA[new Date(`${iso.slice(0, 10)}T12:00:00Z`).getUTCDay()]}, ${dia(iso)}`;
/** o horário do servidor (UTC) no relógio da igreja (Brasília): "09/03, às 21h14" */
export function quando(iso: string | null, junto = ", às "): string {
  if (!iso) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}${junto}${p.hour}h${p.minute}`;
}
/** o mês que se abre ao entrar: até o último limite (dia 25), o que passou; depois, o de agora. Nunca antes de janeiro de 2027 */
export function mesInicial(hoje: string): string {
  const ano = Number(hoje.slice(0, 4)), mes = Number(hoje.slice(5, 7));
  const este = hoje.slice(0, 7), antes = mes === 1 ? `${ano - 1}-12` : `${ano}-${String(mes - 1).padStart(2, "0")}`;
  return Number(hoje.slice(8, 10)) <= 25 && antes >= "2027-01" ? antes : este;
}
/** os meses para escolher, do mais novo ao mais velho (de janeiro de 2027 até o de agora) */
export function mesesParaEscolher(hoje: string): string[] {
  const lista: string[] = [];
  for (let m = hoje.slice(0, 7); m >= "2027-01" && lista.length < 24; m = Number(m.slice(5)) === 1 ? `${Number(m.slice(0, 4)) - 1}-12` : `${m.slice(0, 5)}${String(Number(m.slice(5)) - 1).padStart(2, "0")}`) lista.push(m);
  return lista;
}

/** o que se digitou, em centavos: vazio vale zero; null quando ainda não é um valor ("12,") */
export function centavos(texto: string): number | null {
  const t = texto.replace(/R\$|\s|\./g, "");
  if (!t) return 0;
  const m = /^(\d{1,9})(?:,(\d{1,2}))?$/.exec(t);
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}
/** o número digitado: vazio vale zero; null no lixo */
export const inteiro = (texto: string): number | null => (texto.trim() === "" ? 0 : /^\d{1,6}$/.test(texto.trim()) ? Number(texto.trim()) : null);
export const lerDigitado = (c: Pick<CampoDoMes, "tipo">, texto: string): number | null => (c.tipo === "MOEDA" ? centavos(texto) : inteiro(texto));
/** o valor de um campo como se lê: "R$ 60,00" ou "1.200" */
export const mostrar = (tipo: CampoDoMes["tipo"], v: number): string => (tipo === "MOEDA" ? emReais(v) : v.toLocaleString("pt-BR"));

export interface Conta { readonly mensalidades: number; readonly total: number; readonly geral: number | null; readonly local: number | null; readonly semRegra: boolean }
/** a conta do mês com o que está na tela: `valores`, em centavos (dinheiro) ou inteiros. A mesma regra de api/shared/depDinheiro.js, contaDoMes */
export function contaDoMes(campos: readonly CampoDoMes[], valores: Readonly<Record<string, number>>, d: Pick<DinheiroDoMes, "mensalidade" | "rateio">): Conta {
  const entradas = campos.filter((c) => c.grupo === "FINANCEIRO" && c.tipo === "MOEDA" && c.nome !== "mensalidades").reduce((s, c) => s + (valores[c.nome] ?? 0), 0);
  const contribuintes = valores.contribuintes ?? 0;
  if (!d.rateio) {
    const semRegra = entradas > 0 || contribuintes > 0;
    return { mensalidades: 0, total: entradas, geral: semRegra ? null : 0, local: semRegra ? null : 0, semRegra };
  }
  const mensalidades = contribuintes * (d.mensalidade ?? 0), total = entradas + mensalidades;
  const geral = d.rateio.tipo === "PERCENTUAL" ? Math.round((total * (d.rateio.percentual ?? 0)) / 10000) : d.rateio.tipo === "POR_CONTRIBUINTE" ? contribuintes * (d.rateio.valorPorContribuinte ?? 0) : 0;
  return { mensalidades, total, geral, local: total - geral, semRegra: false };
}
/** a conta do dinheiro, passo a passo, como o cartão explica */
export function passosDaConta(campos: readonly CampoDoMes[], valores: Readonly<Record<string, number>>, d: DinheiroDoMes, conta: Conta): [string, string][] {
  const passos: [string, string][] = [];
  const n = valores.contribuintes ?? 0;
  if (d.mensalidade) passos.push(["Mensalidades", `${n} ${n === 1 ? "contribuinte" : "contribuintes"} × ${emReais(d.mensalidade)} = ${emReais(conta.mensalidades)}`]);
  const parcelas = campos.filter((c) => c.grupo === "FINANCEIRO" && c.tipo === "MOEDA").map((c) => emReais(c.nome === "mensalidades" ? conta.mensalidades : valores[c.nome] ?? 0));
  passos.push(["Total do mês", parcelas.length > 1 ? `${parcelas.join(" + ")} = ${emReais(conta.total)}` : emReais(conta.total)]);
  if (conta.geral === null || conta.local === null || !d.rateio) return passos;
  passos.push(["Vai para a Geral", d.rateio.tipo === "PERCENTUAL" ? `${((d.rateio.percentual ?? 0) / 100).toLocaleString("pt-BR")}% de ${emReais(conta.total)} = ${emReais(conta.geral)}`
    : d.rateio.tipo === "POR_CONTRIBUINTE" ? `${n} × ${emReais(d.rateio.valorPorContribuinte)} = ${emReais(conta.geral)}` : "nada: tudo fica no local"]);
  passos.push(["Fica no local", conta.geral ? `${emReais(conta.total)} − ${emReais(conta.geral)} = ${emReais(conta.local)}` : emReais(conta.local)]);
  return passos;
}

export type EstadoDoPasso = "feito" | "agora" | "depois";
export interface PassoDoCaminho { readonly rotulo: string; readonly nota: string; readonly estado: EstadoDoPasso }
const ORDEM: readonly Papel[] = ["LOCAL", "AREA", "GERAL", "SECRETARIA"];
export const PASSOS: readonly string[] = ["O local preenche e envia", "A área confere e pode corrigir", "A Geral do departamento confirma ou corrige", "A Secretaria Geral confere", "Aceito: ninguém muda mais"];
/** os 5 passos do relatório, com o dia de cada um e onde ele está agora */
export function caminho(r: Pick<RelatorioDoMes, "limites" | "situacao" | "vezDe" | "preenchidoPor" | "enviadoEm" | "devolvidoAte">): PassoDoCaminho[] {
  const L: Limites = r.limites, dias: Record<Papel, string> = { LOCAL: L.local, AREA: L.area, GERAL: L.geral, SECRETARIA: L.secretaria };
  const quem = r.situacao === "RASCUNHO" ? r.vezDe ?? "LOCAL" : r.situacao === "NA_AREA" ? "AREA" : r.situacao === "NA_GERAL" || r.situacao === "DEVOLVIDO" ? "GERAL" : "SECRETARIA";
  const agora = r.situacao === "ACEITO" ? 4 : ORDEM.indexOf(quem), preencheu = ORDEM.indexOf(r.situacao === "RASCUNHO" ? quem : r.preenchidoPor ?? "LOCAL");
  const preenche: Record<Papel, string> = { LOCAL: "O local preenche e envia", AREA: "A área preenche", GERAL: "A Geral do departamento preenche", SECRETARIA: "A Secretaria Geral preenche" };
  return PASSOS.map((rotulo, i) => {
    const papel = ORDEM[i], estado: EstadoDoPasso = i < agora || (i === 4 && agora === 4) ? "feito" : i === agora ? "agora" : "depois";
    if (!papel) return { rotulo, nota: "", estado };
    if (i < preencheu) return { rotulo: i === 0 ? "O local" : rotulo, nota: i === 0 ? "não mandou" : "", estado: "depois" };
    if (i === preencheu && r.enviadoEm) return { rotulo: preenche[papel], nota: `enviado em ${quando(r.enviadoEm)}`, estado };
    const ate = r.situacao === "DEVOLVIDO" && papel === "GERAL" ? r.devolvidoAte : dias[papel];
    return { rotulo: i === preencheu ? preenche[papel] : rotulo, nota: `até ${dia(ate)}`, estado };
  });
}

/** o que o relatório ainda precisa para se enviar; vazio = pode */
export function faltaParaEnviar(r: RelatorioDoMes, conta: Conta): string {
  if (r.situacao === "RASCUNHO" && r.hoje < r.limites.abre) return `O envio abre em ${dia(r.limites.abre)}, quando o mês fechar.`;
  const dias = r.domingosQueFaltam.map((n) => dia(r.domingos?.[n - 1]?.dia ?? null));
  if (dias.length) return `${dias.length === 1 ? "Falta o domingo" : "Faltam os domingos"} ${juntar(dias)}.`;
  if (conta.semRegra) return "A Secretaria Geral ainda não cadastrou a mensalidade e o rateio deste departamento. Os números ficam guardados.";
  const sem = [conta.geral && r.dinheiro.partes.GERAL === "FALTA" ? "da Geral" : "", r.dinheiro.naContaDaIgreja && conta.local && r.dinheiro.partes.LOCAL === "FALTA" ? "do que ficou no local" : ""].filter(Boolean);
  return sem.length ? `Falta a foto do comprovante ${juntar(sem)}.` : "";
}
export const juntar = (l: readonly string[]): string => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);

/** as etiquetas "Eventos — Local" e "Integração — De outra igreja" sem o que o título do cartão já diz */
export const semOGrupo = (rotulo: string): string => { const t = rotulo.replace(/^.*?—\s*/, ""); return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase(); };

/** o nome de um campo corrigido e o valor dele, como a trilha escreve */
export function correcaoTexto(r: Pick<RelatorioDoMes, "campos" | "eventosEIntegracao" | "domingos">, c: Correcao): string {
  if (c.campo === "naContaDaIgreja") return `na conta da igreja: ${c.antes ? "sim" : "não"} → ${c.depois ? "sim" : "não"}`;
  const campo = r.campos.find((x) => x.nome === c.campo);
  const rotulo = campo?.rotulo ?? r.eventosEIntegracao.find((x) => x.nome === c.campo)?.rotulo.replace(" —", ":") ?? c.campo;
  const v = (x: number) => (campo?.tipo === "MOEDA" ? emReais(Math.round(x * 100)) : x.toLocaleString("pt-BR"));
  return `${rotulo}${c.domingo ? ` de ${dia(r.domingos?.[c.domingo - 1]?.dia ?? null)}` : ""} ${v(c.antes)} → ${v(c.depois)}`;
}
/** o que aconteceu, como a trilha escreve */
export function passoTexto(r: Pick<RelatorioDoMes, "campos" | "eventosEIntegracao" | "domingos">, p: Passo): string {
  const motivo = p.comentario ? ` (“${p.comentario}”)` : "";
  switch (p.acao) {
    case "ENVIOU": return p.nivel === "LOCAL" ? "Enviou" : "Preencheu e enviou";
    case "CONFIRMOU": return p.nivel === "AREA" ? "Conferiu, sem mudança" : "Confirmou";
    case "CORRIGIU": return `Corrigiu: ${p.correcoes.map((c) => correcaoTexto(r, c)).join("; ")}${motivo}`;
    case "DEVOLVEU": return `Devolveu à Geral do departamento${motivo}`;
    case "ACEITOU": return "Aceitou: ninguém muda mais";
    case "ANEXOU": return `Mandou o comprovante${p.comentario ? `: ${p.comentario.replace(/^Comprovante: /, "")}` : ""}`;
    case "CONFERIU": return p.comentario ?? "Conferiu o comprovante";
    case "NAO_BATE": return `O comprovante não bateu${motivo}`;
  }
}
/** a trilha como se lê: os comprovantes que a Tesouraria Geral conferiu em seguida, no mesmo dia, são um passo só */
export function passosDaTrilha(trilha: readonly Passo[]): Passo[] {
  const COMECO = "Comprovante conferido e lançado: ", lancou = (p: Passo) => p.acao === "CONFERIU" && !!p.comentario?.startsWith(COMECO);
  const grupos: Passo[][] = [];
  for (const p of trilha) {
    const antes = grupos.at(-1), a = antes?.at(-1);
    if (antes && a && lancou(p) && lancou(a) && a.quem === p.quem && quando(a.quando).slice(0, 5) === quando(p.quando).slice(0, 5)) antes.push(p); else grupos.push([p]);
  }
  return grupos.flatMap((g) => { const p = g.at(-1); return !p ? [] : g.length === 1 ? [p] : [{ ...p, comentario: `Conferiu ${g.length} comprovantes e lançou: ${g.map((x) => x.comentario?.slice(COMECO.length)).join("; ")}` }]; });
}
/** o primeiro valor de cada campo que alguém corrigiu (o antigo, riscado), na mesma unidade do campo */
export function antigos(r: Pick<RelatorioDoMes, "campos" | "trilha">): Record<string, number> {
  const mapa: Record<string, number> = {};
  for (const p of r.trilha) for (const c of p.correcoes) if (c.domingo === null && !(c.campo in mapa)) mapa[c.campo] = r.campos.find((x) => x.nome === c.campo)?.tipo === "MOEDA" ? Math.round(c.antes * 100) : c.antes;
  return mapa;
}

// ---- quem confere: o que se corrige, o que vai ao servidor e o que chama a atenção ----

/** o mês de antes: "2027-02" → "2027-01" */
export const mesDeAntes = (m: string): string => (m.slice(5) === "01" ? `${Number(m.slice(0, 4)) - 1}-12` : `${m.slice(0, 5)}${String(Number(m.slice(5)) - 1).padStart(2, "0")}`);
/** os números que saíram do comum perto do mês anterior (a mesma conta de api/shared/depRelatorios.js, pontosParaOlhar) */
export function foraDoComum(r: Pick<RelatorioDoMes, "campos">): { nome: string; rotulo: string; antes: number; agora: number }[] {
  return r.campos.flatMap((c) => {
    if (c.tipo === "MOEDA" || c.anterior === null) return [];
    const maior = Math.max(c.valor, c.anterior), menor = Math.min(c.valor, c.anterior);
    return maior - menor >= 10 && maior >= 3 * menor ? [{ nome: c.nome, rotulo: c.rotulo, antes: c.anterior, agora: c.valor }] : [];
  });
}
/** um número que quem confere pode corrigir; o do domingo leva o número dele na chave ("alunosPresentes@2") */
export interface NumeroParaCorrigir { readonly chave: string; readonly rotulo: string; readonly tipo: CampoDoMes["tipo"]; readonly valor: number }
export function numerosParaCorrigir(r: Pick<RelatorioDoMes, "campos" | "eventosEIntegracao" | "domingos">): NumeroParaCorrigir[] {
  const digita = r.campos.filter((c) => c.origem !== "CADASTRO" && c.origem !== "CONTA");
  return [...digita.filter((c) => !c.porDomingo).map((c) => ({ chave: c.nome, rotulo: c.rotulo, tipo: c.tipo, valor: c.valor })),
    ...r.eventosEIntegracao.map((e) => ({ chave: e.nome, rotulo: e.rotulo.replace(" —", ":"), tipo: "INTEIRO" as const, valor: e.valor })),
    ...(r.domingos ?? []).flatMap((d) => digita.filter((c) => c.porDomingo).map((c) => ({ chave: `${c.nome}@${d.numero}`, rotulo: `${c.rotulo} de ${dia(d.dia)}`, tipo: c.tipo, valor: d.valores?.[c.nome] ?? 0 })))];
}
/** o que vai ao servidor: o domingo vai inteiro, com o que já estava nele */
export function digitadosDaCorrecao(r: Pick<RelatorioDoMes, "domingos" | "campos">, textos: Readonly<Record<string, string>>): { valores: Record<string, string>; domingos: Record<string, Record<string, string>> } {
  const valores: Record<string, string> = {}, domingos: Record<string, Record<string, string>> = {};
  const semanais = r.campos.filter((c) => c.porDomingo && c.origem !== "CONTA");
  for (const [chave, t] of Object.entries(textos)) {
    const [nome = "", n] = chave.split("@");
    if (!n) { valores[nome] = t; continue; }
    const antes = r.domingos?.[Number(n) - 1]?.valores ?? {};
    (domingos[n] ??= Object.fromEntries(semanais.filter((c) => antes[c.nome] !== undefined).map((c) => [c.nome, String(antes[c.nome])])))[nome] = t;
  }
  return { valores, domingos };
}
/** o que falta para guardar a correção; vazio = pode */
export function faltaNaCorrecao(r: Pick<RelatorioDoMes, "campos" | "eventosEIntegracao" | "domingos">, textos: Readonly<Record<string, string>>, motivo: string): string {
  const mexidos = numerosParaCorrigir(r).filter((n) => textos[n.chave] !== undefined);
  if (!mexidos.length) return "Toque no número que está errado.";
  const lidos = mexidos.map((n) => ({ n, v: lerDigitado(n, textos[n.chave] ?? "") }));
  const ruim = lidos.find((x) => x.v === null);
  if (ruim) return `Confira o número: ${ruim.n.rotulo}.`;
  if (lidos.every((x) => x.v === x.n.valor)) return "Mude o número que está errado.";
  return motivo.trim() ? "" : "Escreva o motivo.";
}

/** o ponto que a Secretaria Geral olha antes de aceitar, como a fila escreve */
export function pontoTexto(p: Ponto, mes: string): string {
  if (p.tipo === "FORA_DO_COMUM") return `${p.rotulo} ${p.agora}: em ${mesLongo(mesDeAntes(mes))} ${p.antes === 1 ? "foi" : "foram"} ${p.antes}`;
  if (p.tipo === "CORRIGIDO") return "corrigido pelo local";
  return `o comprovante ${p.destino === "LOCAL" ? "do local" : "da Geral"} ${p.situacao === "NAO_BATE" ? "não bate" : p.situacao === "FALTA" ? "falta" : "espera a Tesouraria"}`;
}
/** o valor como entra na caixa de digitar: "60,00" ou "12" */
export const naCaixa = (tipo: CampoDoMes["tipo"], v: number): string => (tipo === "MOEDA" ? (v / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, useGrouping: false }) : String(v));
/** o último dia de quem confere agora */
export const ateQuando = (r: Pick<RelatorioDoMes, "limites" | "papel" | "situacao" | "devolvidoAte">): string =>
  (r.papel === "SECRETARIA" ? r.limites.secretaria : r.papel === "AREA" ? r.limites.area : r.papel === "LOCAL" ? r.limites.local : r.situacao === "DEVOLVIDO" && r.devolvidoAte ? r.devolvidoAte : r.limites.geral);

/** o dinheiro que ainda não fecha depois de enviado: o comprovante que não bateu (com o que a Tesouraria Geral viu) ou que falta. `completa`: a foto que veio
 *  com menos se completa com outra, do que falta (a mesma regra de api/shared/depFichaDb.js, anexar) */
export interface Problema { readonly destino: Destino; readonly parte: number; readonly visto: number | null; readonly falta: number; readonly completa: boolean; readonly motivo: string; readonly quando: string | null }
export function problemas(r: Pick<RelatorioDoMes, "dinheiro" | "situacao">): Problema[] {
  if (r.situacao === "RASCUNHO" || r.situacao === "ACEITO") return [];
  return (["GERAL", "LOCAL"] as const).flatMap((destino) => {
    const s = r.dinheiro.partes[destino], parte = (destino === "GERAL" ? r.dinheiro.geral : r.dinheiro.local) ?? 0;
    if (s !== "NAO_BATE" && s !== "FALTA") return [];
    const ruins = r.dinheiro.comprovantes.filter((c) => c.destino === destino && c.situacao === "NAO_BATE"), visto = ruins.reduce((t, c) => t + (c.valorVisto ?? 0), 0);
    return [{ destino, parte, visto: ruins.length ? visto : null, falta: Math.max(0, parte - visto), completa: ruins.length > 0 && ruins.every((c) => !!c.valorVisto) && visto < parte, motivo: ruins.at(-1)?.motivo ?? "", quando: ruins.at(-1)?.enviadoEm ?? null }];
  });
}
/** o que não fecha, como o aviso diz: a parte forte e o resto */
export function problemaTexto(p: Problema): [string, string] {
  if (p.visto === null) return [`Falta o comprovante ${p.destino === "GERAL" ? "da Geral" : "do local"}, de ${emReais(p.parte)}.`, ""];
  return [`A Tesouraria Geral não achou ${emReais(p.parte)}:`, p.visto > 0 ? `o Pix de ${quando(p.quando).slice(0, 5)} é de ${emReais(p.visto)}.` : `${p.motivo}.`];
}
