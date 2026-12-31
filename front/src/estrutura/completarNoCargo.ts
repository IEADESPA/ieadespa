// COMPLETAR A FICHA NA HORA DE PÔR NO CARGO (#325, pedido do responsável de 30/12/2026): quem veio da planilha e ainda não tem a ficha completa. Os campos e a
// conferência deles são os do arrolamento (comum/arrolamento.ts); aqui, só o que é do cargo: por que a pessoa não pode ter o cargo com o que está escrito, dito
// na hora (o servidor confere de novo: api/shared/estrutura.js, tempoDeMembro), e a frase de quando a ficha ficou completa e a posse foi recusada.
import { dataBr } from "../comum/formato";
import type { FormCompletar } from "../comum/arrolamento";

const DIAS_DE_MEMBRO = 90;

export function impedimento(form: FormCompletar, hoje: string): string {
  if (form.situacao !== "EM_COMUNHAO") return "Só quem está em comunhão pode ter cargo.";
  const entrou = Date.parse(`${form.dataAdmissao}T00:00:00Z`);
  if (Number.isNaN(entrou)) return "";
  const aPartir = new Date(entrou + DIAS_DE_MEMBRO * 86400000).toISOString().slice(0, 10);
  return hoje >= aPartir ? "" : `Com essa data de entrada, ainda não pode ter cargo: são ${DIAS_DE_MEMBRO} dias de membro. Pode a partir de ${dataBr(aPartir)}.`;
}

export function fichaCompletaSemCargo(motivo: string): string {
  return `A ficha ficou completa, mas a pessoa não entrou no cargo. ${motivo}`;
}
