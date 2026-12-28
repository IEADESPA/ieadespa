// A ENTRADA do módulo Configurações (#245, 28/12/2026; o desenho das rodadas 40 e 41), só para a Secretaria Geral. A casca (app/modulos/casca.js,
// abrirConfiguracoesSvelte) baixa este arquivo SÓ quando a pessoa entra no módulo e chama montar(). Das "Listas do sistema" do desenho, a primeira
// construída é "Vínculos de família"; depois, "Departamentos" (#244); as outras entram no menu quando tiverem tela.
import "./comum/tokens.css";
import { mount, unmount } from "svelte";
import { guardarPonte, type Ponte } from "./comum/ponte";
import { vigiarTela } from "./comum/tela.svelte";
import App from "./configuracoes/App.svelte";
import Menu from "./configuracoes/Menu.svelte";
import { nav, ir } from "./configuracoes/estado.svelte";

type Montado = ReturnType<typeof mount>;
let montados: Montado[] = [];

export interface Alvos { readonly menu: HTMLElement; readonly conteudo: HTMLElement }

/** `rota`: "departamentos", para quem volta da Estrutura (a ficha de um departamento) à lista */
export function montar(alvos: Alvos, p: Ponte, rota?: unknown): void {
  guardarPonte(p);
  vigiarTela();
  if (rota === "departamentos") ir(rota);
  if (montados.length) return;
  const menu = mount(Menu, { target: alvos.menu });
  try {
    montados = [menu, mount(App, { target: alvos.conteudo })];
  } catch (e) {
    void unmount(menu);   // nada pela metade: na próxima entrada o menu não aparece em dobro
    throw e;
  }
}

/** desmonta ao sair do módulo (e na saída da sessão: nada fica na página) */
export function desmontar(): void {
  for (const m of montados) void unmount(m);
  montados = [];
  nav.tela = "familia";
}
