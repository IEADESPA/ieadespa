// A ordem de TODA lista de congregações (e de áreas) na tela: pelo número, 1, 2, 3 ... 40 (a #332, 30/12/2026). A mesma regra do servidor
// (api/shared/ordemCongregacoes.js): o número que veio do servidor; sem ele, o do começo do nome ("11 - Nova Jerusalém", "Área 2"); sem nenhum dos
// dois, no fim, pelo nome. A lista que o servidor já manda pronta não precisa disto.
export interface LugarNaOrdem { readonly numero?: number | null; readonly nome: string }

const SEM_NUMERO = 2147483647;
const numeroDe = (l: LugarNaOrdem): number => l.numero ?? Number(/^(?:Área )?(\d+)/i.exec(l.nome)?.[1] ?? SEM_NUMERO);

export const porNumero = (a: LugarNaOrdem, b: LugarNaOrdem): number =>
  numeroDe(a) - numeroDe(b) || a.nome.localeCompare(b.nome, "pt-BR", { numeric: true });
