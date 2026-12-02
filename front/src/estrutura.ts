// A ENTRADA do módulo Estrutura (FASE 10, módulo 3, telas das rodadas 32 a 35 em Svelte + TypeScript). A casca (app/modulos/casca.js,
// abrirEstruturaSvelte) baixa este arquivo SÓ quando a pessoa entra na Estrutura e chama montar(): o menu vai para a barra da esquerda e as
// telas para o conteúdo. Mesmo jeito da entrada de Membros (membros.ts).
import "./comum/tokens.css";
import { mount, unmount } from "svelte";
import { guardarPonte, type Ponte } from "./comum/ponte";
import { vigiarTela } from "./comum/tela.svelte";
import App from "./estrutura/App.svelte";
import Menu from "./estrutura/Menu.svelte";
import { ir, zerarModulo, lerRota } from "./estrutura/estado.svelte";

type Montado = ReturnType<typeof mount>;
let montados: Montado[] = [];

export interface Alvos { readonly menu: HTMLElement; readonly conteudo: HTMLElement }

/** monta o módulo (ou só leva a outra tela, se já estiver montado) */
export function montar(alvos: Alvos, p: Ponte, rota?: unknown): void {
  guardarPonte(p);
  vigiarTela();
  if (!montados.length) {
    zerarModulo();
    const menu = mount(Menu, { target: alvos.menu });
    try {
      montados = [menu, mount(App, { target: alvos.conteudo })];
    } catch (e) {
      void unmount(menu);   // nada pela metade: na próxima entrada o menu não aparece em dobro
      throw e;
    }
  }
  const r = lerRota(rota);
  if (r) ir(r, true);
}

/** desmonta ao sair do módulo (nada fica ouvindo) */
export function desmontar(): void {
  for (const m of montados) void unmount(m);
  montados = [];
  zerarModulo();
}
