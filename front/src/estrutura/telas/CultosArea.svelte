<!-- OS CULTOS E PONTOS DA ÁREA (rodada 33, r33CultosArea, aprovada): o pastor de área acompanha. O padrão vem da Geral; aqui, o que cada congregação
     acrescentou ou pediu, numa tabela (Nº, Congregação, Acrescentados, Mudança do padrão). Quem responde aos pedidos é a Secretaria Geral.
     No celular, o aviso e só as congregações com alguma coisa; "Ver todas as N" mostra também as que seguem o padrão, como a tabela do notebook (#163).
     Tocar na congregação abre os cultos dela (PARA CONFERIR: o desenho não mostra o toque). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ir, inicio } from "../estado.svelte";
  import { dataBr, type CultosArea } from "../agenda";

  interface Props { areaId: number | null; celular: boolean; onnome: (n: string) => void }
  let { areaId, celular, onnome }: Props = $props();

  const alvo = $derived(areaId ?? inicio.dados?.areas[0]?.id ?? null);
  let dados = $state<CultosArea | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    const id = alvo;
    void tentativa;
    if (!id) return;
    const ctl = new AbortController();
    dados = null; erro = "";
    void (async () => {
      const r = await pedir<CultosArea>(`/estrutura-agenda/area/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { dados = r.dados; onnome(r.dados.area.nome); }
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  const acresc = (n: number) => (n === 0 ? "" : n === 1 ? "1 acrescentado" : `${n} acrescentados`);
  const esperando = (n: number) => (n === 1 ? "1 esperando a Geral" : `${n} esperando a Geral`);
  const comPedido = $derived(dados ? dados.congregacoes.filter((x) => x.pendentes > 0) : []);
  const totalPedidos = $derived(comPedido.reduce((s, x) => s + x.pendentes, 0));
  const juntar = (l: string[]) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l.at(-1)}`);
  const comAlgo = $derived(dados ? dados.congregacoes.filter((x) => x.acrescentados || x.pendentes || x.aceito) : []);
  let todas = $state(false);
  const vistas = $derived(todas ? (dados?.congregacoes ?? []) : comAlgo);
  const abrir = (id: number) => ir({ tela: "cultos", congregacaoId: id });
</script>

{#if !alvo}
  <Estado tipo="vazio" texto="Nenhuma área no seu alcance." />
{:else if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={5} />
{:else}
  {@const a = dados.area}
  <div class="area" class:celular>
    {#if !celular}
      <Cabecalho titulo={`Cultos e pontos de culto da ${a.nome}`} sub={`o padrão vem da Geral · aqui, o que cada congregação acrescentou ou pediu · ${dataBr(dados.hoje)}`} />
    {/if}
    {#if totalPedidos}
      <div class="aviso" role="status"><Icone nome="ajudaQ" tam={17} traco={2} />
        {#if celular}<span>{totalPedidos === 1 ? "1 pedido" : `${totalPedidos} pedidos`} de mudança da {a.nome} {totalPedidos === 1 ? "espera" : "esperam"} a Geral. Quem responde é ela.</span>
        {:else}<span><strong>{totalPedidos === 1 ? "1 pedido" : `${totalPedidos} pedidos`} de mudança da {a.nome} {totalPedidos === 1 ? "espera" : "esperam"} a Geral</strong> ({juntar(comPedido.map((x) => x.nome))}). A área acompanha; quem aceita ou recusa é a Secretaria Geral.</span>{/if}
      </div>
    {/if}
    {#if celular}
      {#if !vistas.length}<p class="vazio">Todas as congregações da {a.nome} seguem o padrão da Geral, sem culto acrescentado.</p>
      {:else}
        <ul class="lista-cel">
          {#each vistas as x (x.id)}
            <li><button type="button" onclick={() => abrir(x.id)}>
              <span class="t"><strong>{x.numero ? `${x.numero} · ` : ""}{x.nome}</strong><small>{acresc(x.acrescentados) || (x.pendentes || x.aceito ? "nenhum acrescentado" : "segue o padrão")}</small></span>
              {#if x.pendentes}<Etiq tom="ouro">{esperando(x.pendentes)}</Etiq>{:else if x.aceito}<Etiq tom="verde">{x.aceito}</Etiq>{/if}
            </button></li>
          {/each}
        </ul>
      {/if}
      {#if !todas && comAlgo.length < dados.congregacoes.length}
        <button type="button" class="ver-todas" onclick={() => (todas = true)}>{`Ver todas as ${dados.congregacoes.length} ›`}</button>
      {/if}
    {:else}
      <div class="tab" role="table" aria-label={`Cultos das congregações da ${a.nome}`}>
        <div class="cab" role="row"><span role="columnheader">Nº</span><span role="columnheader">Congregação</span><span role="columnheader">Acrescentados</span><span role="columnheader">Mudança do padrão</span></div>
        {#each dados.congregacoes as x (x.id)}
          <button type="button" class="linha" role="row" onclick={() => abrir(x.id)} aria-label={`Abrir os cultos de ${x.nome}`}>
            <span role="cell" class="n">{x.numero ?? "—"}</span>
            <span role="cell" class="nome">{x.nome}</span>
            <span role="cell">{#if x.acrescentados}{acresc(x.acrescentados)}{:else}<span class="apagado">nenhum</span>{/if}</span>
            <span role="cell">{#if x.pendentes}<Etiq tom="ouro">{esperando(x.pendentes)}</Etiq>{:else if x.aceito}<Etiq tom="verde">{x.aceito}</Etiq>{:else}<span class="apagado">segue o padrão</span>{/if}</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .area { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .aviso { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); font-size: 13px; line-height: 1.4; color: var(--sv-texto); }
  .aviso :global(svg) { flex: none; color: var(--sv-link); }
  .aviso strong { color: var(--sv-titulo); }
  .ver-todas { font: inherit; align-self: flex-start; min-height: 44px; padding: 0 2px; background: transparent; border: 0; font-size: 13px; font-weight: 700; color: var(--sv-link); cursor: pointer; }
  .ver-todas:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 6px; }
  .vazio { margin: 0; font-size: 13px; color: var(--sv-suave); }
  .tab { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; }
  .cab, .linha { display: grid; grid-template-columns: 44px minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.2fr); gap: 10px; padding: 0 16px; align-items: center; }
  .cab { height: 38px; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  .linha { font: inherit; width: 100%; min-height: 44px; border: 0; border-top: 1px solid var(--sv-linha); background: transparent; text-align: left; font-size: 13.5px; color: var(--sv-texto); cursor: pointer; }
  .linha > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .linha .n, .linha .nome { font-weight: 600; color: var(--sv-titulo); }
  .linha:focus-visible { outline: 3px solid #FFB800; outline-offset: -3px; }
  @media (hover: hover) { .linha:hover { background: var(--sv-linha); } }
  .apagado { opacity: .55; }
  .lista-cel { list-style: none; margin: 0; padding: 0 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; }
  .lista-cel li + li { border-top: 1px solid var(--sv-linha); }
  .lista-cel button { font: inherit; width: 100%; display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 6px 0; background: transparent; border: 0; text-align: left; cursor: pointer; }
  .t { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .t strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); }
  .t small { font-size: 11.5px; color: var(--sv-suave); }
</style>
