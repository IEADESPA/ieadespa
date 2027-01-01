// Em que tela do módulo Configurações a pessoa está.
export type Tela = "familia" | "departamentos" | "criar" | "excluir";
/** `departamento`: o que se vai excluir */
export const nav = $state<{ tela: Tela; departamento: number }>({ tela: "familia", departamento: 0 });
export function ir(tela: Tela, departamento = 0): void {
  nav.tela = tela; nav.departamento = departamento;
  const conteudo = document.querySelector(".conteudo");
  if (conteudo) conteudo.scrollTop = 0;
}
