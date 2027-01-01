<!-- O que se olha nos resultados: qual dos departamentos e que lugar. Só aparece para quem alcança mais de um. -->
<script lang="ts">
  import Escolha from "../../comum/Escolha.svelte";
  import { base, vista } from "../estado.svelte";
  const deps = $derived(base.dados?.departamentos ?? []), congs = $derived(base.dados?.congregacoes ?? []);
  const areas = $derived([...new Map(congs.map((c) => [c.areaId, c.area])).entries()]);
  const tudo = $derived(areas.length > 1 ? "A Igreja toda" : congs[0]?.area ?? "");
</script>

{#if deps.length > 1}<Escolha rotulo="O departamento" icone="pessoas" valor={vista.departamento} opcoes={[{ valor: 0, rotulo: `Os ${deps.length}` }, ...deps.map((d) => ({ valor: d.id, rotulo: d.sigla }))]} onescolher={(v) => (vista.departamento = v ?? 0)} />{/if}
{#if congs.length > 1}<Escolha rotulo="O lugar" icone="mapa" valor={vista.lugar} onescolher={(v) => (vista.lugar = v ?? "")}
  opcoes={[{ valor: "", rotulo: tudo }, ...(areas.length > 1 ? areas.map(([id, nome]) => ({ valor: `area:${id}`, rotulo: nome })) : []), ...congs.map((c) => ({ valor: `congregacao:${c.id}`, rotulo: c.nome, sub: c.area }))]} />{/if}
