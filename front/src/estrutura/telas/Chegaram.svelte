<!-- OS QUE CHEGARAM (rodada 35, r35MuLocal, aprovada): a congregação que recebeu os membros de outra que fechou vê quem chegou, de onde e quando, nos
     30 dias depois do fechamento; "Os que chegaram" (5, e "Ver os N") e "O que muda para {nome}". Abre pelo aviso do resumo da ficha. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Vai from "../../comum/Vai.svelte";
  import Mais from "../partes/Mais.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { dataBr } from "../agenda";
  import { chegaramQuantos, type Chegada } from "../igrejas";

  interface Props { congregacaoId: number; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, celular, onnome }: Props = $props();

  let dados = $state<Chegada | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let todos = $state(false);
  $effect(() => {
    void tentativa;
    const id = congregacaoId;
    const ctl = new AbortController();
    dados = null; erro = ""; todos = false;
    void (async () => {
      const r = await pedir<Chegada>(`/estrutura-igrejas/chegaram/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      dados = r.dados;
      if (r.dados.chegada) onnome(`Chegaram de ${r.dados.chegada.de.nome}`);
    })();
    return () => ctl.abort();
  });

  const vai = $derived.by(() => {
    const ch = dados?.chegada;
    if (!ch) return [];
    const itens: { icone: string; texto: string }[] = [];
    if (ch.pontos === 1) itens.push({ icone: "casa", texto: `O ponto de culto de ${ch.de.nome} agora é de ${ch.recebe}.` });
    else if (ch.pontos > 1) itens.push({ icone: "casa", texto: `Os ${ch.pontos} pontos de culto de ${ch.de.nome} agora são de ${ch.recebe}.` });
    itens.push({ icone: "maleta", texto: `Os cargos de lá acabaram. Quem vai servir em ${ch.recebe}, o dirigente ou a Geral põe no cargo.` });
    itens.push({ icone: "cartao", texto: `A carteirinha de cada um muda sozinha para ${ch.recebe}.` });
    return itens;
  });
  const sub = (p: { desde: string | null; congregado: boolean }, de: string) =>
    `${p.congregado ? "congregado" : p.desde ? `membro desde ${p.desde.slice(0, 4)}` : "membro"} · veio de ${de}`;
</script>

{#snippet lista()}
  {@const ch = dados!.chegada!}
  <ul class="pessoas">
    {#each todos ? ch.pessoas : ch.pessoas.slice(0, 5) as p (p.membroId)}
      <li><Avatar nome={p.nome} tam={30} cor="#15803D" /><span class="txt"><strong>{p.nome}</strong><small>{sub(p, ch.de.nome)}</small></span></li>
    {/each}
  </ul>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={5} />
{:else if !dados.chegada}
  <Estado tipo="vazio" texto="Ninguém chegou de outra congregação nos últimos 30 dias." />
{:else}
  {@const ch = dados.chegada}
  {@const n = ch.pessoas.length}
  <div class="chegaram" class:celular>
    {#if !celular}
      <Cabecalho titulo={`Chegaram de ${ch.de.nome}`} sub={`${chegaramQuantos(ch.membros, n - ch.membros)}${ch.pontos ? ` e ${ch.pontos === 1 ? "1 ponto" : `${ch.pontos} pontos`} de culto` : ""} · ${dataBr(dados.hoje)}`} />
    {/if}
    <Aviso tom="alerta">
      <strong>{chegaramQuantos(ch.membros, n - ch.membros)} {n === 1 ? "chegou" : "chegaram"} de {ch.de.nome} em {dataBr(ch.em)}</strong>, quando ela fechou e se juntou
      a {ch.recebe}. Já {n === 1 ? "está" : "estão"} no rol de vocês, com a ficha inteira.
    </Aviso>
    {#if celular}
      <Cartao titulo={n > 5 && !todos ? `5 dos ${n}` : n === 1 ? "Quem chegou" : `Os ${n}`}>
        {#snippet direita()}{#if n > 5 && !todos}<Mais onclick={() => (todos = true)}>Ver todos</Mais>{/if}{/snippet}
        {@render lista()}
      </Cartao>
      <!-- "O que muda" também no celular (#163, portão do PR #190): o que aconteceu com os pontos, os cargos e as carteirinhas -->
      <Cartao titulo={`O que muda para ${ch.recebe}`}><Vai itens={vai} /></Cartao>
    {:else}
      <div class="dois">
        <Cartao titulo="Os que chegaram">
          {#snippet direita()}{#if n > 5 && !todos}<Mais onclick={() => (todos = true)}>Ver os {n}</Mais>{/if}{/snippet}
          {@render lista()}
        </Cartao>
        <Cartao titulo={`O que muda para ${ch.recebe}`}><Vai itens={vai} /></Cartao>
      </div>
    {/if}
  </div>
{/if}

<style>
  .chegaram { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .pessoas { list-style: none; margin: 0; padding: 0; }
  .pessoas li { display: flex; align-items: center; gap: 10px; min-height: 44px; }
  .celular .pessoas li { min-height: 42px; padding: 5px 0; }
  .pessoas li + li { border-top: 1px solid var(--sv-linha); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .txt small { font-size: 12px; color: var(--sv-suave); }
  /* no celular, o nome comprido quebra em vez de cortar com "…" (#204) */
  .celular .txt strong { white-space: normal; overflow-wrap: anywhere; }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
