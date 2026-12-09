<!-- "Como aparece no site" (r34CultosCong, r36AgLocal, r35Ponto): a faixa marinho com o endereço da página da igreja (o ponto de culto não tem: só
     "como aparece no site") e o texto que o site mostra. A primeira linha vai em negrito até o `corte` (" · depois" nos cultos; " · " no ponto). -->
<script lang="ts">
  interface Props { endereco?: string; texto: string; corte?: string }
  let { endereco = "", texto, corte = " · depois" }: Props = $props();
  const linhas = $derived(texto.split("\n").filter(Boolean));
  const primeira = $derived.by(() => {
    const l = linhas[0] ?? "";
    const i = l.indexOf(corte);
    return i > 0 ? { forte: l.slice(0, i), resto: l.slice(i) } : { forte: l, resto: "" };
  });
</script>

<div class="site">
  <div class="faixa"><span class="logo" aria-hidden="true"><img src="icones/icone-192.png" alt="" /></span><span>{endereco ? `${endereco} · como aparece no site` : "como aparece no site"}</span></div>
  <p>
    <strong>{primeira.forte}</strong>{primeira.resto}
    {#each linhas.slice(1) as l, i (i)}<br />{l}{/each}
  </p>
</div>

<style>
  .site { border: 1px solid var(--sv-borda); border-radius: 12px; overflow: hidden; background: #FFFFFF; flex: none; }
  .faixa { display: flex; align-items: center; gap: 8px; padding: 6px 12px; background: #0A2342; font-size: 11.5px; color: #C9D4E3; }
  .logo { width: 18px; height: 18px; border-radius: 50%; background: #FFFFFF; border: 2px solid #FFB800; display: flex; align-items: center; justify-content: center; overflow: hidden; flex: none; box-sizing: border-box; }
  .logo img { width: 14px; height: 14px; object-fit: contain; }
  p { margin: 0; padding: 6px 12px; font-size: 12.5px; line-height: 1.5; color: #3B4A63; overflow-wrap: anywhere; }
  strong { color: #0A2342; }
</style>
