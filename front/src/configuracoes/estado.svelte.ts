// Em que tela do módulo Configurações a pessoa está.
export type Tela = "familia" | "departamentos" | "criar";
export const nav = $state<{ tela: Tela }>({ tela: "familia" });
export function ir(tela: Tela): void {
  nav.tela = tela;
  const conteudo = document.querySelector(".conteudo");
  if (conteudo) conteudo.scrollTop = 0;
}
