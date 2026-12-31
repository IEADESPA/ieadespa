// O aparelho: "celular" segue a mesma linha da casca (até 640 px de largura) e muda sozinho quando a janela muda.
export const tela = $state({ celular: false });

let ligado = false;
export function vigiarTela(): void {
  if (ligado || typeof window === "undefined" || typeof window.matchMedia !== "function") return;
  ligado = true;
  const mq = window.matchMedia("(max-width: 640px)");
  tela.celular = mq.matches;
  mq.addEventListener("change", (e) => { tela.celular = e.matches; });
}

/** o desenho do celular também vale quando o ESPAÇO da tela (a largura dela, ao lado do menu da esquerda) é de celular: o tablet e o notebook com zoom, com o
 *  menu aberto (#319). `minimo` = o espaço de que o desenho do notebook precisa. 0 = ainda não medida */
export function poucoEspaco(largura: number, minimo = 640): boolean {
  return tela.celular || (largura > 0 && largura <= minimo);
}

/** a peça que cobre a tela no celular (o seletor "Trocar de congregação"): o título da barra do alto e o voltar dela, que a App do módulo põe
 *  na trilha */
export const sobreposta = $state<{ titulo: string | null; fechar: (() => void) | null }>({ titulo: null, fechar: null });
