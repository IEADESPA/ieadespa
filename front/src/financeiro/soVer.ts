// Quem só VÊ o Financeiro (issue #142, decisões dele de 09/12/2026): o Secretário Geral, ou quem tiver só a permissão "financeiro_ver". Ele abre as
// telas e os relatórios; lançar, fechar e pagar ficam escondidos (o servidor recusa de novo: só a leitura vale com "financeiro_ver"). Quem tem
// "financeiro" age (a Tesouraria Geral e o Presidente), mesmo com "financeiro_ver" junto. Sem importações: o teste carrega este arquivo direto.

/** só vê: tem "financeiro_ver" e não tem "financeiro" */
export function soVeAsPermissoes(permissoes: readonly string[]): boolean {
  return permissoes.includes("financeiro_ver") && !permissoes.includes("financeiro");
}
