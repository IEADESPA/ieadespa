// Mandar as folhas do mural para a impressora (parte 10, issue #127): o mesmo jeito das carteirinhas (../membros/carteirinhas/imprimir.ts). Monta
// as folhas (partes/ImpressaoMural.svelte) direto no body, espera as letras e o logo, chama a impressão do navegador e desmonta. Nenhum arquivo
// é gerado nem guardado: a folha vai direto para a impressora, em A4 retrato, uma folha do mural por página.
import { mount, tick, unmount } from "svelte";
import ImpressaoMural from "./partes/ImpressaoMural.svelte";
import type { MuralDoMes } from "./tipos";

export type ResultadoDaImpressao = { readonly ok: true } | { readonly ok: false; readonly motivo: string };

let imprimindo = false;

export async function imprimirMural(mural: MuralDoMes, endereco: string): Promise<ResultadoDaImpressao> {
  if (imprimindo) return { ok: false, motivo: "Já há uma impressão aberta. Termine ou feche a janela da impressora antes." };
  if (!mural.folhas.length) return { ok: false, motivo: "Nada para imprimir." };
  imprimindo = true;
  const alvo = document.createElement("div");
  document.body.appendChild(alvo);
  let app: ReturnType<typeof mount> | null = null;
  try {
    app = mount(ImpressaoMural, { target: alvo, props: { mural, endereco } });
    await tick();
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 5000))]);
    // o logo de cada folha aberto de verdade (sem ele, a folha sai assim mesmo: o que vale é a lista, as contas e o QR, que é desenho)
    await Promise.all([...alvo.querySelectorAll("img")].map((i) => (i.complete ? undefined : i.decode().catch(() => undefined))));
    document.body.classList.add("sv-imprimindo");
    // o navegador avisa quando a janela da impressão fecha; se não avisar (alguns celulares), segue depois de um tempo
    const fim = new Promise<void>((r) => { window.addEventListener("afterprint", () => r(), { once: true }); setTimeout(r, 60000); });
    window.print();
    await fim;
    return { ok: true };
  } catch (e) {
    console.error("impressão da folha do mural", e);
    return { ok: false, motivo: "A folha da impressão não pôde ser montada. Nada foi impresso: recarregue a página e tente de novo." };
  } finally {
    document.body.classList.remove("sv-imprimindo");
    if (app) void unmount(app);
    alvo.remove();
    imprimindo = false;
  }
}
