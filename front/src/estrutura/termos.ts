// O TERMO DE POSSE (F4) — o que as telas do termo dividem: as três partes (os nomes da rodada 34), o "depois" de cada situação e o PDF baixado pelo
// fetch autenticado da casca (um link solto iria sem a sessão). As regras e os textos do termo estão no servidor (api/shared/estruturaTermo.js).
import { ponte } from "../comum/ponte";
import type { ResumoTermo } from "./tipos";

/** as três partes: [o nome no passo, o nome curto do celular, a linha de baixo da lista] (r34-posse, R34_PARTES; r33Passos no celular) */
export const PARTES = [
  { nome: "O cargo", curto: "Cargo", sub: "o serviço do cargo · muda conforme o cargo" },
  { nome: "Os dados (LGPD)", curto: "LGPD", sub: "proteção de dados pessoais · igual para todos" },
  { nome: "O acesso ao sistema", curto: "Acesso", sub: "o acesso da função · igual para todos" }
] as const;

/** o nome de cada parte no cartão do texto: a 1ª, do cargo (a do dirigente é o Art. 117); a 2ª e a 3ª, iguais para todos */
export function tituloDaParte(t: Pick<ResumoTermo, "dirigente" | "funcao">, i: number): string {
  if (i === 0) return t.dirigente ? "Termo de Posse e Adesão ao Regimento Interno · Art. 117" : `Termo de posse e serviço voluntário · ${t.funcao}`;
  return i === 1 ? "Termo de proteção de dados pessoais" : "Termo de acesso ao sistema da IEADESPA";
}

/** o "Depois" do termo aceito: quem ainda assina */
export function depoisDoAceite(falta: string): string {
  if (falta === "completo") return "as quatro assinaturas estão feitas";
  if (falta === "falta o Secretário Geral") return "assina o Secretário Geral";
  if (falta === "falta o Presidente") return "assina o Presidente";
  return "assinam o Presidente e o Secretário Geral";
}

/** o PDF do termo pelo fetch da casca (só os quatro podem: o servidor confere): o arquivo, ou a mensagem de erro para a tela */
async function lerPdf(termoId: number): Promise<{ readonly blob: Blob; readonly nome: string } | string> {
  const p = ponte();
  let res: Response;
  try { res = await p.pedir(`${p.apiBase}/termos-posse/pdf/${termoId}`); } catch { return "Não deu para baixar o PDF agora. Confira a internet e tente de novo."; }
  if (!res.ok) return res.status === 404 ? "Este PDF não está disponível para você." : "Não deu para baixar o PDF agora. Tente de novo.";
  // o nome do arquivo vem do servidor ("termo-2027-debora-lima.pdf"); só letras, números e hífens
  const nome = /filename="([a-z0-9-]+\.pdf)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? `termo-de-posse-${termoId}.pdf`;
  return { blob: await res.blob(), nome };
}

/** "Imprimir": abre o PDF numa aba nova (a janela abre no clique, antes do pedido, para o navegador não bloquear); lá se imprime */
export async function imprimirPdf(termoId: number): Promise<string> {
  const janela = window.open("", "_blank");
  const r = await lerPdf(termoId);
  if (typeof r === "string") { janela?.close(); return r; }
  const url = URL.createObjectURL(r.blob);
  if (janela) janela.location.href = url;
  else return "O navegador bloqueou a aba nova. Use \"Baixar\" e imprima o arquivo.";
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return "";
}

/** baixa o PDF do termo. Devolve "" ou a mensagem de erro para a tela. */
export async function baixarPdf(termoId: number): Promise<string> {
  const r = await lerPdf(termoId);
  if (typeof r === "string") return r;
  const nome = r.nome;
  const url = URL.createObjectURL(r.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "";
}
