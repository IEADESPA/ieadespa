<!-- A EBD domingo a domingo (r39RelSara): cada domingo tem os SEUS matriculados; os ausentes são conta; o mês fecha com os matriculados do último domingo.
     No notebook, a tabela dos domingos do mês; no celular, um domingo de cada vez. O domingo se guarda com os matriculados e os presentes, ou com
     "Não teve EBD". O domingo que ainda não chegou espera. -->
<script lang="ts">
  import Botao from "../../comum/Botao.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import { dia } from "../relatorio";
  import type { CampoDoMes, Domingo } from "../tipos";
  import Abas from "./Abas.svelte";
  import Chave from "./Chave.svelte";
  import Etiqueta from "./Etiqueta.svelte";
  import Numero from "./Numero.svelte";
  import Origem from "./Origem.svelte";

  type Semana = Record<string, string> | { naoTeve: true };
  interface Props { domingos: readonly Domingo[]; campos: readonly CampoDoMes[]; hoje: string; celular: boolean; semanas: Record<string, Semana>; guardando: boolean; onmudou: () => void; onguardar: () => void }
  let { domingos, campos, hoje, celular, semanas = $bindable(), guardando, onmudou, onguardar }: Props = $props();

  const MAT = "alunosMatriculados", PRE = "alunosPresentes";
  const naoTeve = (d: Domingo) => { const s = semanas[d.numero]; return s ? "naoTeve" in s : d.naoTeve; };
  /** o que a caixa mostra: o digitado, o guardado ou, nos matriculados, os do domingo de antes (o primeiro, os do mês passado) */
  function texto(d: Domingo, nome: string): string {
    const s = semanas[d.numero];
    if (s && !("naoTeve" in s)) return (s as Record<string, string>)[nome] ?? "";
    if (s || d.naoTeve) return "";
    if (d.valores) return d.valores[nome] === undefined ? "" : String(d.valores[nome]);
    if (nome !== MAT || d.dia > hoje) return "";
    const antes = domingos.filter((x) => x.numero < d.numero && !naoTeve(x)).at(-1);
    const v = antes ? texto(antes, MAT) : String(campos.find((c) => c.nome === MAT)?.anterior ?? "");
    return v;
  }
  function digitar(d: Domingo, nome: string, t: string) {
    semanas[d.numero] = { ...Object.fromEntries(campos.map((c) => [c.nome, texto(d, c.nome)])), [nome]: t };
    onmudou();
  }
  function marcar(d: Domingo, v: boolean) {
    semanas[d.numero] = v ? { naoTeve: true } : Object.fromEntries(campos.map((c) => [c.nome, ""]));
    if (v) onguardar();
  }
  const num = (t: string) => (/^\d{1,6}$/.test(t.trim()) ? Number(t.trim()) : null);
  const lancado = (d: Domingo) => naoTeve(d) || (num(texto(d, MAT)) !== null && num(texto(d, PRE)) !== null);
  const comAula = $derived(domingos.filter((d) => !naoTeve(d) && lancado(d)));
  const ausentes = (d: Domingo): number | null => { const m = num(texto(d, MAT)), p = num(texto(d, PRE)); return naoTeve(d) || m === null || p === null ? null : m - p; };
  const noMes = (nome: string) => (nome === MAT ? num(texto(comAula.at(-1) ?? { numero: 0, dia: "9999", valores: null, naoTeve: true }, MAT)) ?? 0 : comAula.reduce((s, d) => s + (num(texto(d, nome)) ?? 0), 0));
  const faltaram = $derived(comAula.reduce((s, d) => s + (ausentes(d) ?? 0), 0));
  /** os presentes passam dos matriculados: a caixa fica marcada e o domingo não se guarda */
  const passou = (d: Domingo) => (ausentes(d) ?? 0) < 0;

  // no celular: abre no primeiro domingo que falta (ou no último)
  // svelte-ignore state_referenced_locally
  let aberto = $state((domingos.find((d) => d.dia <= hoje && !d.valores && !d.naoTeve) ?? domingos.filter((d) => d.dia <= hoje).at(-1) ?? domingos[0])?.numero ?? 1);
  const d = $derived(domingos.find((x) => x.numero === aberto) ?? domingos[0]);
</script>

{#snippet resumo()}
  <Cartao titulo="O mês" {...(celular ? {} : { nota: "fecha com os matriculados do último domingo" })}>
    <div class="tres">
      <Numero rotulo="Matriculados no mês" valor={noMes(MAT)} de={celular ? undefined : "dom"} travado cadeado={false} />
      <Numero rotulo="EBDs realizadas" valor={comAula.length} de={celular ? undefined : "dom"} travado cadeado={false} />
      <Numero rotulo="Ausentes no mês" valor={faltaram} de={celular ? undefined : "dom"} travado cadeado={false} />
    </div>
  </Cartao>
{/snippet}

{#if celular && d}
  <Abas itens={domingos.map((x) => ({ chave: x.numero, rotulo: dia(x.dia), nota: naoTeve(x) ? "não teve" : lancado(x) && (x.valores || semanas[x.numero]) ? "lançado" : "falta" }))} ativa={aberto} onescolher={(n) => { onguardar(); aberto = n; }} rotulo="Os domingos do mês" />
  <Cartao titulo="Domingo, {dia(d.dia)}">
    {#snippet direita()}{#if d.dia > hoje}<Etiqueta>ainda não chegou</Etiqueta>{:else if d.naoTeve}<Etiqueta>não teve</Etiqueta>{:else if d.valores}<Etiqueta tom="verde">lançado</Etiqueta>{:else}<Etiqueta tom="ouro">falta este</Etiqueta>{/if}{/snippet}
    {#if d.dia <= hoje}
      <Chave ligada={naoTeve(d)} rotulo="Não teve EBD neste domingo" onmudar={(v) => marcar(d, v)} />
      {#if !naoTeve(d)}
        <div class="dois">{#each campos as c (c.nome)}<Numero rotulo={c.rotulo} valor={0} vazio texto={texto(d, c.nome)} ondigitar={(t) => digitar(d, c.nome, t)} />{/each}</div>
        <p class="nota">{passou(d) ? "Os presentes passam dos matriculados: confira." : ausentes(d) === null ? "Ausentes = os matriculados deste domingo − os presentes." : `Ausentes: ${ausentes(d)}, os matriculados deste domingo − os presentes.`} O mês fecha com os matriculados do último domingo.</p>
      {/if}
    {/if}
  </Cartao>
  {#if d.dia <= hoje && !naoTeve(d)}<Botao tipo="ouro" icone="check" largo ocupado={guardando} desligado={!lancado(d) || passou(d)} onclick={onguardar}>Guardar o domingo</Botao>{/if}
  {@render resumo()}
{:else}
  {@render resumo()}
  <div class="tabela">
    <table>
      <thead><tr><th scope="col">Campo</th>{#each domingos as x (x.numero)}<th scope="col">{dia(x.dia)}</th>{/each}<th scope="col">No mês</th></tr></thead>
      <tbody>
        <tr class="nao"><th scope="row">Não teve EBD</th>{#each domingos as x (x.numero)}<td><input type="checkbox" checked={naoTeve(x)} disabled={x.dia > hoje} aria-label="Não teve EBD em {dia(x.dia)}" onchange={(e) => marcar(x, e.currentTarget.checked)} /></td>{/each}<td></td></tr>
        {#each campos as c (c.nome)}
          <tr>
            <th scope="row"><span>{c.rotulo}{#if c.nome === MAT} <Origem de="ant" curta />{/if}</span></th>
            {#each domingos as x (x.numero)}
              <td>{#if naoTeve(x) || x.dia > hoje}<span class="traco">—</span>{:else}<input type="text" inputmode="numeric" maxlength="6" autocomplete="off" class:ruim={c.nome === PRE && passou(x)} aria-label="{c.rotulo} em {dia(x.dia)}" value={texto(x, c.nome)}
                oninput={(e) => digitar(x, c.nome, e.currentTarget.value)} onfocus={(e) => e.currentTarget.select()} />{/if}</td>
            {/each}
            <td>{#if c.nome === MAT}<small>o último</small>{:else}<strong>{noMes(c.nome).toLocaleString("pt-BR")}</strong>{/if}</td>
          </tr>
          {#if c.nome === PRE}
            <tr><th scope="row"><span>Ausentes <Origem de="soma" curta /></span></th>{#each domingos as x (x.numero)}<td><strong>{ausentes(x) ?? "—"}</strong></td>{/each}<td><strong>{faltaram}</strong></td></tr>
          {/if}
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style>
  .tres { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .dois { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.45; }
  .tabela { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 13px; }
  th:first-child { width: 27%; }
  th:last-child, td:last-child { width: 78px; }
  thead th { background: var(--sv-campo); color: var(--sv-suave); font-size: 12.5px; font-weight: 600; height: 34px; padding: 0 5px; text-align: right; }
  th:first-child { text-align: left; padding-left: 14px; }
  td:last-child, thead th:last-child { padding-right: 14px; }
  tbody th { font-weight: 600; color: var(--sv-titulo); }
  tbody th span { display: inline-flex; align-items: center; gap: 6px; }
  tbody td { padding: 3px 5px; text-align: right; font-variant-numeric: tabular-nums; }
  tbody tr { border-top: 1px solid var(--sv-linha); height: 32px; }
  td strong { color: var(--sv-titulo); padding-right: 8px; }
  td:last-child strong { padding-right: 0; }
  td small { font-size: 12px; color: var(--sv-suave); }
  .traco { color: var(--sv-suave); padding-right: 8px; }
  td input[type="text"] { width: 100%; height: 26px; border: 1px solid var(--sv-campo-borda); border-radius: 7px; background: var(--sv-campo); padding: 0 8px; text-align: right; font: inherit; font-weight: 600; color: var(--sv-titulo); }
  td input[type="text"]:focus { outline: none; border-color: var(--sv-ouro); box-shadow: inset 0 0 0 1px var(--sv-ouro); }
  td .ruim { border-color: var(--sv-atr); }
  .nao th { font-weight: 400; color: var(--sv-suave); }
  .nao input { width: 18px; height: 18px; margin: 0 8px 0 0; vertical-align: middle; accent-color: var(--sv-mod); cursor: pointer; }
  @media (max-width: 640px) { .tres { gap: 8px; } }
</style>
