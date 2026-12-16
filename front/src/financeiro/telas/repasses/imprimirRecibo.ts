// Mandar o recibo do repasse para a impressora (#155): monta o papel (ReciboPapel) direto no body, numa folha A4 (o CSS de impressão está em
// comum/tokens.css: "svrecibo"), espera as letras e o logo e chama a impressão do navegador; depois desmonta. Nenhum arquivo é gerado nem guardado.
// O código do recibo sai impresso; o QR volta com a 2ª leva (a decisão de 10/12/2026, docs/gestao/MUDANCAS.md). O mesmo jeito das carteirinhas
// (membros/carteirinhas/imprimir.ts): tudo o que não é a folha some da impressão.
import { mount, tick, unmount } from "svelte";
import ReciboPapel from "./ReciboPapel.svelte";
import type { DadosDoRecibo } from "../../tipos";

let imprimindo = false;

export async function imprimirRecibo(d: DadosDoRecibo): Promise<void> {
  if (imprimindo) return;
  imprimindo = true;
  // a folha fica DENTRO de um div do body: a regra da impressão esconde cada filho do body que não tem uma .sv-impressao dentro
  const alvo = document.createElement("div");
  const folha = document.createElement("div");
  folha.className = "sv-impressao recibo";
  alvo.appendChild(folha);
  document.body.appendChild(alvo);
  let app: ReturnType<typeof mount> | null = null;
  try {
    app = mount(ReciboPapel, { target: folha, props: { d } });
    await tick();
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 5000))]);
    await Promise.all([...folha.querySelectorAll("img")].map((i) => (i.complete ? undefined : i.decode().catch(() => undefined))));
    document.body.classList.add("sv-imprimindo");
    // o navegador avisa quando a janela da impressão fecha; se não avisar (alguns celulares), segue depois de um tempo
    const fim = new Promise<void>((r) => { window.addEventListener("afterprint", () => r(), { once: true }); setTimeout(r, 60000); });
    window.print();
    await fim;
  } finally {
    document.body.classList.remove("sv-imprimindo");
    if (app) void unmount(app);
    alvo.remove();
    imprimindo = false;
  }
}
