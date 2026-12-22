// Imprimir a tela que se vê (o relatório, o consolidado): uma cópia dela vai para o body só enquanto a janela da impressão está aberta, sem os botões
// (comum/tokens.css, "sv-impressao": na impressão, só ela aparece). O navegador oferece imprimir ou salvar em PDF.
export async function imprimir(): Promise<void> {
  const tela = document.querySelector<HTMLElement>(".sv.departamentos");
  if (!tela || document.body.classList.contains("sv-imprimindo")) return;
  const alvo = document.createElement("div"), copia = tela.cloneNode(true) as HTMLElement;
  copia.classList.add("sv-impressao");
  for (const b of copia.querySelectorAll("button, input, dialog, nav")) b.remove();
  alvo.appendChild(copia);
  document.body.appendChild(alvo);
  document.body.classList.add("sv-imprimindo");
  const fim = new Promise<void>((r) => { window.addEventListener("afterprint", () => r(), { once: true }); setTimeout(r, 60000); });
  try { window.print(); await fim; } finally { document.body.classList.remove("sv-imprimindo"); alvo.remove(); }
}
