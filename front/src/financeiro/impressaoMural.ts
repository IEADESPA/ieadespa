// Mandar uma folha do Financeiro para a impressora (a folha do mural, parte 10, issue #127; o relatório do mês fechado, parte 11b, issue #135): o
// mesmo jeito das carteirinhas (../membros/carteirinhas/imprimir.ts). Monta o componente da folha (partes/ImpressaoMural.svelte ou
// partes/ImpressaoRelatorio.svelte) direto no body, espera as letras e o logo, chama a impressão do navegador e desmonta. Nenhum arquivo é gerado nem
// guardado: a folha vai direto para a impressora (ou para o PDF que o navegador oferece), em A4 retrato.
import { mount, tick, unmount, type Component } from "svelte";
import ImpressaoMural from "./partes/ImpressaoMural.svelte";
import ImpressaoRelatorio from "./partes/ImpressaoRelatorio.svelte";
import type { MuralDoMes, RelatorioDoSistema } from "./tipos";

export type ResultadoDaImpressao = { readonly ok: true } | { readonly ok: false; readonly motivo: string };

let imprimindo = false;

async function imprimirNoBody<P extends Record<string, unknown>>(componente: Component<P>, props: P, nome: string): Promise<ResultadoDaImpressao> {
  if (imprimindo) return { ok: false, motivo: "Já há uma impressão aberta. Termine ou feche a janela da impressora antes." };
  imprimindo = true;
  const alvo = document.createElement("div");
  document.body.appendChild(alvo);
  let app: ReturnType<typeof mount> | null = null;
  try {
    app = mount(componente, { target: alvo, props });
    await tick();
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 5000))]);
    // o logo de cada folha aberto de verdade (sem ele, a folha sai assim mesmo: o que vale são os números e o QR, que é desenho)
    await Promise.all([...alvo.querySelectorAll("img")].map((i) => (i.complete ? undefined : i.decode().catch(() => undefined))));
    document.body.classList.add("sv-imprimindo");
    // o navegador avisa quando a janela da impressão fecha; se não avisar (alguns celulares), segue depois de um tempo
    const fim = new Promise<void>((r) => { window.addEventListener("afterprint", () => r(), { once: true }); setTimeout(r, 60000); });
    window.print();
    await fim;
    return { ok: true };
  } catch (e) {
    console.error(`impressão ${nome}`, e);
    return { ok: false, motivo: "A folha da impressão não pôde ser montada. Nada foi impresso: recarregue a página e tente de novo." };
  } finally {
    document.body.classList.remove("sv-imprimindo");
    if (app) void unmount(app);
    alvo.remove();
    imprimindo = false;
  }
}

export async function imprimirMural(mural: MuralDoMes, endereco: string): Promise<ResultadoDaImpressao> {
  if (!mural.folhas.length) return { ok: false, motivo: "Nada para imprimir." };
  return imprimirNoBody(ImpressaoMural, { mural, endereco }, "da folha do mural");
}

/** o relatório do mês fechado de uma congregação, para a prestação de contas (uma folha A4) */
export async function imprimirRelatorio(relatorio: RelatorioDoSistema): Promise<ResultadoDaImpressao> {
  if (!relatorio.dinheiro) return { ok: false, motivo: "O relatório deste mês ainda não fechou: nada para imprimir." };
  return imprimirNoBody(ImpressaoRelatorio, { relatorio }, "do relatório do mês");
}
