<!-- Aba 4 de Fichas repetidas (r37-repetidas): MARCAR DUAS FICHAS como repetidas — a mesma pessoa com o nome escrito diferente ou o nascimento errado, que a
     lista não acha sozinha. Ao digitar cada matrícula aparece a ficha (só as do escopo de quem marca). Marcar não junta nada: a dupla entra em "Parecem a mesma
     pessoa", marcada por quem marcou, e as duas fichas ficam com o aviso até alguém juntar ou dizer que não são a mesma pessoa. -->
<script lang="ts">
  import { pedir, qs, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import Avatar from "../../comum/Avatar.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import OQueAcontece from "./OQueAcontece.svelte";
  import type { EscopoRepetidas, PaginaPessoas } from "../tipos";

  interface Props { nivel: EscopoRepetidas["nivel"]; escopo: EscopoRepetidas | null; celular: boolean; onmarcada: () => void }
  let { nivel, escopo, celular, onmarcada }: Props = $props();

  interface Ficha { readonly matricula: number; readonly nome: string; readonly linha: string }
  type Achada = { readonly estado: "procurando" } | { readonly estado: "achou"; readonly ficha: Ficha } | { readonly estado: "nao"; readonly texto: string };
  const campos = $state<{ a: string; b: string }>({ a: "", b: "" });
  const achadas = $state<{ a: Achada | null; b: Achada | null }>({ a: null, b: null });
  let nota = $state("");
  let ocupado = $state(false);
  let erro = $state("");
  const esperas: { a?: ReturnType<typeof setTimeout>; b?: ReturnType<typeof setTimeout> } = {};
  const controles: { a: AbortController | null; b: AbortController | null } = { a: null, b: null };

  const nascida = (sexo: string | null) => (sexo === "F" ? "nascida em" : sexo === "M" ? "nascido em" : "nascimento:");
  // a ficha de cada matrícula, no escopo de quem marca (a mesma busca da lista de pessoas)
  async function procurar(k: "a" | "b", mat: string) {
    controles[k]?.abort();
    const c = new AbortController();
    controles[k] = c;
    achadas[k] = { estado: "procurando" };
    const r = await pedir<PaginaPessoas>("/pessoas" + qs({ pagina: 1, porPagina: 1, matricula: mat }), { sinal: c.signal });
    if (c !== controles[k] || r.ok === false && r.cancelado) return;
    const p = r.ok ? r.dados.itens.find((x) => String(x.membroId) === mat) : undefined;
    achadas[k] = p
      ? { estado: "achou", ficha: { matricula: p.membroId, nome: p.nome, linha: `${p.congregacao ?? "sem congregação"}${p.dataNascimento ? ` · ${nascida(p.sexo)} ${dataBr(p.dataNascimento)}` : ""}` } }
      : { estado: "nao", texto: r.ok ? "Matrícula não encontrada nas fichas que você vê." : r.mensagem };
  }
  function digitou(k: "a" | "b", v: string) {
    const so = v.replace(/\D/g, "").slice(0, 9);
    campos[k] = so;
    erro = "";
    clearTimeout(esperas[k]);
    controles[k]?.abort();
    controles[k] = null;
    if (so.length < 4) { achadas[k] = null; return; }
    esperas[k] = setTimeout(() => void procurar(k, so), 300);
  }

  async function marcar() {
    const { a, b } = campos;
    if (!a || !b || a === b) { erro = "Informe as duas matrículas (diferentes)."; return; }
    if (ocupado) return;
    ocupado = true;
    const r = await pedir<{ mensagem?: string }>("/fichas-repetidas/marcar", { metodo: "POST", corpo: { a: Number(a), b: Number(b), nota: nota.trim() } });
    ocupado = false;
    if (!r.ok) { avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem ?? "As duas fichas entraram em “Parecem a mesma pessoa”.", "sucesso");
    campos.a = ""; campos.b = ""; nota = ""; achadas.a = null; achadas.b = null;
    onmarcada();
  }
  const vai = $derived([
    { icone: "pessoas", texto: "A dupla entra em “Parecem a mesma pessoa”, marcada por você." },
    { icone: "alerta", texto: "As duas fichas ficam com o aviso até alguém juntar ou dizer que não são a mesma pessoa." },
    { icone: "igreja", texto: nivel === "LOCAL"
      ? `As duas são ${escopo?.congregacao ? `de ${escopo.congregacao}` : "da sua congregação"}: você pode juntar depois, em “Comparar”.`
      : "Quem junta segue a regra de sempre: a congregação, a área ou, de áreas diferentes, a Secretaria Geral." }
  ]);
</script>

{#snippet ficha(x: Achada | null)}
  {#if x?.estado === "achou"}
    <div class="ficha"><Avatar nome={x.ficha.nome} tam={28} /><span class="tx"><strong>{x.ficha.nome}</strong><small class="sv-num">{x.ficha.linha}</small></span><span class="ok"><Icone nome="check" tam={16} traco={2.4} /></span></div>
  {:else if x?.estado === "nao"}
    <p class="nao" role="status">{x.texto}</p>
  {/if}
{/snippet}

<div class="r-dois" class:celular>
  <section class="r-cartao" aria-labelledby="tit-marcar">
    <div class="r-topo"><h2 id="tit-marcar">As duas fichas</h2></div>
    <p class="r-nota">A mesma pessoa com o nome escrito diferente ou o nascimento errado não aparece sozinha na lista: marque as duas matrículas.</p>
    <div class="mats">
      <div class="campo">
        <label class="r-rot" for="marcar-a">Matrícula<span class="obr" aria-hidden="true">*</span></label>
        <input id="marcar-a" class="r-campo sv-num" inputmode="numeric" autocomplete="off" required value={campos.a} oninput={(e) => digitou("a", e.currentTarget.value)} />
      </div>
      <div class="campo">
        <label class="r-rot" for="marcar-b">Outra matrícula<span class="obr" aria-hidden="true">*</span></label>
        <input id="marcar-b" class="r-campo sv-num" inputmode="numeric" autocomplete="off" required value={campos.b} oninput={(e) => digitou("b", e.currentTarget.value)} />
      </div>
    </div>
    <div class="achadas" aria-live="polite">{@render ficha(achadas.a)}{@render ficha(achadas.b)}</div>
    <div class="campo">
      <label class="r-rot" for="marcar-nota">Por quê<span class="opc">{" · se quiser"}</span></label>
      <input id="marcar-nota" class="r-campo" maxlength="300" autocomplete="off" bind:value={nota} />
    </div>
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    <div class="botao"><Botao tipo="ouro" icone="pessoas" largo {ocupado} onclick={() => void marcar()}>Marcar como repetidas</Botao></div>
  </section>
  {#if !celular}
    <div class="col">
      <section class="r-cartao" aria-labelledby="tit-acontece">
        <div class="r-topo"><h2 id="tit-acontece">O que acontece</h2></div>
        <OQueAcontece itens={vai} />
      </section>
      <p class="r-nota">Só se marcam fichas que você vê. Marcar não junta nada: só põe a dupla na lista.</p>
    </div>
  {/if}
</div>

<style>
  .r-dois { grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); }
  .r-dois.celular { grid-template-columns: minmax(0, 1fr); }
  section.r-cartao { gap: 6px; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .mats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .campo { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .achadas { display: flex; flex-direction: column; gap: 6px; }
  .achadas:empty { display: none; }
  .ficha { display: flex; align-items: center; gap: 9px; padding: 7px 10px; border-radius: 10px; background: var(--sv-fundo); border: 1px solid var(--sv-borda); }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .tx strong { font-size: 13px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tx small { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ok { color: var(--sv-mod); display: flex; }
  .nao { font-size: 12.5px; color: var(--sv-atr); }
  .erro { font-size: 12.5px; font-weight: 600; color: var(--sv-atr); }
  .botao { margin-top: 2px; }
  .botao :global(button.b) { height: 40px; font-size: 14px; border-radius: 10px; }
  .celular .botao :global(button.b) { height: 42px; }
</style>
