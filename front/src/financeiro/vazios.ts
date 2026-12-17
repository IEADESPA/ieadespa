// Os textos das listas vazias dos blocos de recibo (rodada 30, "r30-blocos-vazios"): cada nível tem a sua. O nome da área e o da congregação vêm de
// quem está vendo (o `escopo` da resposta), nunca escritos no código. A congregação chamada Sede não se confunde com a Sede administrativa (regra
// dele, 17/11): "a congregação Sede".
import { dataBr, numero } from "../comum/formato";
import type { Nivel } from "./estado.svelte";
import type { EscopoTela } from "./tipos";

export interface TextoVazio { readonly titulo: string; readonly texto: string }

const ehSede = (nome: string): boolean => /^sede$/i.test(nome.trim());
/** "Vila Nova" ou "a congregação Sede" (o sujeito da frase); sem o nome, "a sua congregação" */
const congregacao = (e: Pick<EscopoTela, "congregacao"> | null): string => (!e?.congregacao ? "a sua congregação" : ehSede(e.congregacao) ? "a congregação Sede" : e.congregacao);
/** "da Área 2"; sem o nome (a pessoa alcança congregações de mais de uma área), "da área" */
const daArea = (e: Pick<EscopoTela, "area"> | null): string => (e?.area ? `da ${e.area}` : "da área");
const maiuscula = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** a aba "Folhas do bloco" sem bloco */
export function vazioDasFolhas(nivel: Nivel, e: Pick<EscopoTela, "congregacao" | "area"> | null): TextoVazio {
  if (nivel === "geral") return { titulo: "Nenhum bloco saiu para as congregações ainda.", texto: "Para entregar um bloco, use “Registrar saída”, no livro de entrada e saída." };
  if (nivel === "area") {
    return { titulo: `Nenhuma congregação ${daArea(e)} está com bloco agora.`, texto: "Os blocos saem da Tesouraria Geral. Quando um chegar a uma congregação da área, as folhas dele aparecem aqui." };
  }
  return { titulo: `${maiuscula(congregacao(e))} está sem bloco de recibo agora.`, texto: "Para receber um bloco, fale com a Tesouraria Geral. Quando ele chegar, as folhas aparecem aqui." };
}

/** Lançamentos com a congregação sem folha para lançar (#187: nenhum bloco entregue, ou o que tinha acabou), antes da digitação: o mesmo recado
 *  da aba "Folhas do bloco", com o caminho de quem está vendo: a Geral entrega pelo livro (e, sem nenhum bloco no sistema, começa pelo lote da
 *  gráfica, como o livro vazio); a congregação pede à Geral; quem acompanha (a área e quem só vê o Financeiro, #142) só espera o bloco chegar */
export function vazioDoLancar(nivel: Nivel, nome: string, soVe = false): TextoVazio {
  const titulo = `${maiuscula(congregacao({ congregacao: nome }))} está sem bloco de recibo agora.`;
  if (nivel === "geral" && !soVe) {
    return { titulo, texto: "Para entregar um bloco, use “Registrar saída”, no livro de entrada e saída (Blocos de recibo). Se ainda não há bloco no sistema, comece em “Cadastrar lote da gráfica”, na aba Blocos, e marque a chegada. Depois da entrega, as folhas aparecem aqui." };
  }
  if (nivel === "area" || soVe) return { titulo, texto: "Os blocos saem da Tesouraria Geral. Quando um chegar a esta congregação, as folhas dele aparecem aqui." };
  return vazioDasFolhas("local", { congregacao: nome, area: null });
}

/** Lançamentos na produção antes da virada (#187): o dia em que se começa, que o servidor manda ("2027-01-01") */
export function comecoDosLancamentos(dia: string): TextoVazio {
  return { titulo: `Os lançamentos começam em ${dataBr(dia)}.`, texto: "O que é de 2026 já está no saldo de abertura." };
}

/** o livro de entrada e saída vazio */
export function vazioDoLivro(nivel: Nivel, e: EscopoTela | null): TextoVazio {
  if (nivel === "geral") return { titulo: "O livro ainda está vazio.", texto: "O primeiro registro aparece quando a Tesouraria Geral cadastra o lote da gráfica, na aba Blocos." };
  if (nivel === "area") {
    return { titulo: `Nenhum bloco saiu para as congregações ${daArea(e)} ainda.`, texto: "Quando a Tesouraria Geral entregar um bloco a uma delas, a saída fica registrada aqui." };
  }
  return { titulo: `Nenhum bloco saiu para ${congregacao(e)} ainda.`, texto: "Quando a Tesouraria Geral entregar um bloco a vocês, a saída fica registrada aqui." };
}

/** a aba Blocos da Geral antes do primeiro lote: aponta para o botão do lote (no celular também, desde a #163) */
export function vazioDosBlocos(): TextoVazio {
  return { titulo: "Nenhum bloco ainda.", texto: "Os blocos aparecem quando o lote da gráfica chega. Comece em “Cadastrar lote da gráfica”." };
}

/** a aba Blocos da área e da congregação sem bloco (texto dado em 26/11, sem desenho: "para conferir") */
export function vazioSemBloco(nivel: Nivel): TextoVazio {
  return { titulo: nivel === "area" ? "Nenhum bloco com as congregações da área." : "Nenhum bloco com a sua congregação.", texto: "" };
}

/** uma pílula (em uso, esperando, fechado) sem bloco, com ou sem a procura: o bloco pode existir em outra situação (texto de 26/11, "para conferir") */
export function vazioDaSituacao(procura: string): TextoVazio {
  return { titulo: procura.trim() ? "Nenhum bloco nesta situação com esse número." : "Nenhum bloco nesta situação.", texto: "" };
}

/** a procura sem resultado, no lugar da lista: "Nenhum bloco tem o número 99.999." */
export function vazioDaProcura(procura: string): TextoVazio {
  const s = procura.trim().replace(/\./g, "");
  return { titulo: `Nenhum bloco tem o número ${/^\d{1,9}$/.test(s) ? numero(Number(s)) : procura.trim()}.`, texto: "Confira o número do bloco ou da folha." };
}
