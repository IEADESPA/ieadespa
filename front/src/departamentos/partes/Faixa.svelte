<!-- O caminho do mês em 5 cartões (r39Faixa): quem mexe agora fica em dourado. No celular ela não aparece: o prazo está no aviso do alto. -->
<script lang="ts">
  import type { EstadoDoPasso } from "../relatorio";
  let { passos }: { passos: readonly { rotulo: string; nota: string; estado: EstadoDoPasso }[] } = $props();
</script>

<ol>
  {#each passos as p, i (p.rotulo)}<li class={p.estado} aria-current={p.estado === "agora" ? "step" : undefined}><span class="bola" aria-hidden="true">{i + 1}</span><span class="tx"><strong>{p.rotulo}</strong><small>{p.nota}</small></span></li>{/each}
</ol>

<style>
  ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
  li { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 10px; min-width: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); }
  .agora { background: var(--sv-alerta-fundo); border-color: var(--sv-ouro); }
  .bola { width: 22px; height: 22px; border-radius: 11px; flex: none; display: flex; align-items: center; justify-content: center; font-size: 11.5px; font-weight: 800; border: 1px solid var(--sv-campo-borda); color: var(--sv-suave); }
  .feito .bola { background: #166534; border-color: #166534; color: #FFFFFF; }
  .agora .bola { background: var(--sv-ouro); border-color: var(--sv-ouro); color: var(--sv-ouro-texto); }
  .tx { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
  strong { font-size: 12.5px; color: var(--sv-titulo); }
  small { font-size: 12px; color: var(--sv-suave); }
</style>
