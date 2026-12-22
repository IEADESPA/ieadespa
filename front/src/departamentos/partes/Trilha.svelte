<!-- A trilha (r39Trilha): o que cada um fez, com o motivo das correções, na ordem. -->
<script lang="ts">
  import { NIVEL, passosDaTrilha, passoTexto, quando } from "../relatorio";
  import type { Passo, RelatorioDoMes } from "../tipos";
  let { r }: { r: RelatorioDoMes } = $props();
  // as fotos do envio: só se diz quantas foram quando nenhuma outra veio depois
  const fotos = $derived(r.trilha.some((p) => p.acao === "ANEXOU") ? 0 : new Set(r.dinheiro.comprovantes.map((c) => c.destino)).size);
  const texto = (p: Passo) => passoTexto(r, p) + (p.acao === "ENVIOU" && fotos ? (fotos === 1 ? ", com o comprovante" : `, com os ${fotos} comprovantes`) : "");
  const quem = (p: Passo) => (p.nivel === "TESOURARIA" ? NIVEL.TESOURARIA : `${p.quem}, ${p.nivel === "AREA" ? r.area?.nome ?? NIVEL.AREA : NIVEL[p.nivel]}`);
</script>

<ol>
  {#each passosDaTrilha(r.trilha) as p, i (i)}
    <li class:ruim={p.acao === "NAO_BATE" || p.acao === "DEVOLVEU"}><span class="bola" aria-hidden="true">{i + 1}</span><span class="tx"><strong>{texto(p)}</strong><small>{quem(p)} · {quando(p.quando, ", ")}</small></span></li>
  {/each}
</ol>

<style>
  ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  li { display: flex; gap: 10px; padding: 6px 0; line-height: 1.35; }
  li + li { border-top: 1px solid var(--sv-linha); }
  .bola { width: 22px; height: 22px; border-radius: 11px; flex: none; display: flex; align-items: center; justify-content: center; font-size: 11.5px; font-weight: 800; background: #166534; color: #FFFFFF; }
  .ruim .bola { background: var(--sv-atr); color: var(--sv-sup); }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; overflow-wrap: anywhere; }
  strong { font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  small { font-size: 12px; color: var(--sv-suave); }
</style>
