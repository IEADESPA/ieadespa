// Baixar uma tabela em planilha, com o SheetJS que o app/index.html já carrega (app/vendor/xlsx.full.min.js), como em financeiro/contador.ts.
interface Xlsx {
  readonly utils: { book_new(): unknown; aoa_to_sheet(linhas: readonly (readonly (string | number)[])[]): Record<string, unknown>; book_append_sheet(wb: unknown, ws: unknown, nome: string): void };
  writeFile(wb: unknown, nome: string): void;
}
export function baixarPlanilha(linhas: readonly (readonly (string | number)[])[], nome: string): { ok: true } | { ok: false; motivo: string } {
  const X = (window as unknown as { XLSX?: Xlsx }).XLSX;
  if (!X) return { ok: false, motivo: "A planilha não abriu neste navegador. Atualize a página e tente de novo." };
  try {
    const wb = X.utils.book_new(), ws = X.utils.aoa_to_sheet(linhas);
    ws["!cols"] = [{ wch: 26 }, ...(linhas[2] ?? []).slice(1).map(() => ({ wch: 14 }))];
    X.utils.book_append_sheet(wb, ws, "Mês a mês");
    X.writeFile(wb, `${nome.replace(/[\\/:*?"<>|]/g, " ")}.xlsx`);
    return { ok: true };
  } catch (err) {
    console.error("planilha dos departamentos", err);
    return { ok: false, motivo: "Não deu para montar a planilha agora. Tente de novo." };
  }
}
