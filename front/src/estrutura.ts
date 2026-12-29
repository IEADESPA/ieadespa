// A ENTRADA do módulo Estrutura (FASE 10, módulo 3, telas das rodadas 32 a 35 em Svelte + TypeScript). A casca (app/modulos/casca.js,
// abrirEstruturaSvelte) baixa este arquivo SÓ quando a pessoa entra na Estrutura e chama montar(): o menu vai para a barra da esquerda e as
// telas para o conteúdo. Mesmo jeito da entrada de Membros (membros.ts).
import "./comum/tokens.css";
import { mount, unmount } from "svelte";
import { guardarPonte, type Ponte } from "./comum/ponte";
import { vigiarTela } from "./comum/tela.svelte";
import App from "./estrutura/App.svelte";
import Menu from "./estrutura/Menu.svelte";
import MeuTermo from "./estrutura/telas/MeuTermo.svelte";
import MeuAcesso from "./estrutura/telas/MeuAcesso.svelte";
import { nav, inicio, ir, lerInicio, zerarModulo, lerRota } from "./estrutura/estado.svelte";

type Montado = ReturnType<typeof mount>;
let menuMontado: Montado | null = null;
let telasMontadas: Montado | null = null;

export interface Alvos { readonly menu: HTMLElement; readonly conteudo: HTMLElement }

function porMenu(alvo: HTMLElement): void {
  if (menuMontado) return;
  zerarModulo();
  menuMontado = mount(Menu, { target: alvo });
}

/** monta o módulo (ou só leva a outra tela, se já estiver montado) */
export function montar(alvos: Alvos, p: Ponte, rota?: unknown): void {
  guardarPonte(p);
  vigiarTela();
  porMenu(alvos.menu);
  try {
    telasMontadas ??= mount(App, { target: alvos.conteudo });
  } catch (e) {
    desmontar();   // nada pela metade: na próxima entrada o menu não aparece em dobro
    throw e;
  }
  nav.fora = false;
  const r = lerRota(rota);
  if (r) ir(r, true);
}

/** só o menu, sem as telas: a Geral está nas abas antigas (Órgãos, Catálogos), e o menu a leva de volta (#196) */
export function montarSoMenu(alvo: HTMLElement, p: Ponte): void {
  guardarPonte(p);
  vigiarTela();
  porMenu(alvo);
  if (telasMontadas) void unmount(telasMontadas);
  telasMontadas = null;
  ir({ tela: "painel" }, true);
  nav.fora = true;
  if (!inicio.dados && !inicio.carregando) void lerInicio();   // o menu do Presidente e do Secretário Geral tem um item a mais
}

/** desmonta ao sair do módulo (nada fica ouvindo) */
export function desmontar(): void {
  for (const m of [menuMontado, telasMontadas]) if (m) void unmount(m);
  menuMontado = telasMontadas = null;
  zerarModulo();
}

// ---- As telas da Estrutura DENTRO da Minha vida: o MEU TERMO DE POSSE (F4, o cartão "Termo de posse para aceitar") e O MEU ACESSO NO SISTEMA (F6d,
// r36-varios). A casca (abrirEstruturaNaMinhaVidaCasca) monta a tela no lugar da minha ficha, dentro da própria Minha vida, e o ← volta (onfechar). Uma
// só fica montada de cada vez (montar uma desmonta a outra). Não mexe no estado do módulo (a Estrutura da secretaria pode estar aberta noutra aba).
let naMinhaVida: Montado | null = null;
/** monta "o meu termo" (só ids inteiros positivos: o resto não monta) */
export function montarMeuTermo(alvo: HTMLElement, p: Ponte, termoId: unknown, onfechar: () => void): void {
  guardarPonte(p);
  vigiarTela();
  const id = typeof termoId === "number" && Number.isInteger(termoId) && termoId > 0 ? termoId : null;
  if (!id || typeof onfechar !== "function") throw new Error("O termo pedido não é válido.");
  desmontarNaMinhaVida();
  naMinhaVida = mount(MeuTermo, { target: alvo, props: { termoId: id, onfechar } });
}
/** monta "o meu acesso no sistema" (sempre o da sessão: a tela não recebe de quem) */
export function montarMeuAcesso(alvo: HTMLElement, p: Ponte, onfechar: () => void): void {
  guardarPonte(p);
  vigiarTela();
  if (typeof onfechar !== "function") throw new Error("Falta o caminho de volta.");
  desmontarNaMinhaVida();
  naMinhaVida = mount(MeuAcesso, { target: alvo, props: { onfechar } });
}
/** desmonta a tela da Estrutura aberta na Minha vida (o termo ou o acesso), se houver */
export function desmontarNaMinhaVida(): void {
  if (naMinhaVida) void unmount(naMinhaVida);
  naMinhaVida = null;
}
