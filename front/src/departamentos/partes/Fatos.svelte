<!-- As linhas "o quê | quanto" (r31Fatos): o resumo antes de enviar e a conta do dinheiro. -->
<script lang="ts">
  let { linhas }: { linhas: readonly (readonly [string, string | readonly string[]])[] } = $props();
</script>

<dl>
  {#each linhas as [k, v] (k)}<div><dt>{k}</dt><dd>{#each typeof v === "string" ? [v] : v as t (t)}<span>{t}</span>{/each}</dd></div>{/each}
</dl>

<style>
  dl { margin: 0; display: flex; flex-direction: column; }
  dl > div { display: grid; grid-template-columns: minmax(86px, 1fr) 2.7fr; gap: 10px; padding: 7px 0; font-size: 13px; line-height: 1.4; }
  dl > div + div { border-top: 1px solid var(--sv-linha); }
  dt { color: var(--sv-suave); }
  dd { margin: 0; font-weight: 600; color: var(--sv-titulo); display: flex; flex-direction: column; }
</style>
