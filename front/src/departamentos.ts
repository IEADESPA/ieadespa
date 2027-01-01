// A ENTRADA do módulo Departamentos (#194, r39, aprovada em 18/12/2026): os relatórios do mês dos departamentos e das secretarias, de janeiro de 2027 em
// diante. A casca (app/modulos/casca.js, abrirDepartamentosSvelte) baixa este arquivo SÓ quando a pessoa entra no módulo e chama montar().
import "./comum/tokens.css";
import { mount, unmount } from "svelte";
import { guardarPonte, type Ponte } from "./comum/ponte";
import { vigiarTela } from "./comum/tela.svelte";
import App from "./departamentos/App.svelte";
import Menu from "./departamentos/Menu.svelte";
import { zerarModulo } from "./departamentos/estado.svelte";

type Montado = ReturnType<typeof mount>;
let montados: Montado[] = [];

/** monta o menu na barra da esquerda e as telas no conteúdo */
export function montar(alvos: { readonly menu: HTMLElement; readonly conteudo: HTMLElement }, p: Ponte): void {
  guardarPonte(p);
  vigiarTela();
  if (montados.length) return;
  zerarModulo();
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
  zerarModulo();
}
