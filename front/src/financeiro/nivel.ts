// O nível de quem está vendo o Financeiro (issue #327). Quem é "geral" depende da PERMISSÃO: o conselheiro tem o cargo da Igreja toda só no Conselho
// Fiscal, e quem é geral no cadastro pode ser tesoureiro de uma congregação. Sem importações: o teste carrega este arquivo direto.

/** o que a sessão da casca diz e que decide o nível */
export interface QuemVe {
  readonly permissoes: readonly string[];
  readonly geral: boolean;
  readonly nivel: string | null;
  /** em quais permissões a pessoa é da Geral; null na sessão aberta antes de o servidor mandar a lista */
  readonly permissoesGerais: readonly string[] | null;
  /** o nível do cargo que dá o Financeiro; null na sessão aberta antes de o servidor mandar */
  readonly nivelFinanceiro: string | null;
}

const DA_TESOURARIA = ["financeiro", "financeiro_ver"];

export function nivelDaPessoa(s: QuemVe): "geral" | "area" | "local" | "conselho" {
  if (s.permissoes.includes("conselho_fiscal") && !s.permissoes.some((p) => DA_TESOURARIA.includes(p))) return "conselho";
  if (s.permissoesGerais ? s.permissoesGerais.some((p) => DA_TESOURARIA.includes(p)) : s.geral) return "geral";
  // na sessão antiga, "GLOBAL" sem ser da Geral no Financeiro é de outro cargo: fica a congregação, o mais fechado, até a pessoa entrar de novo
  const nivel = s.nivelFinanceiro ?? s.nivel;
  if (nivel && !["CONGREGACAO", "LOCAL", "GLOBAL"].includes(nivel)) return "area";
  return "local";
}
