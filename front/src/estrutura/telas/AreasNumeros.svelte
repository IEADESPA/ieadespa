<!-- AS ÁREAS E OS NÚMEROS (rodada 35, r35AreasGeral, aprovada; só a Geral): as áreas pelo número, com o pastor e quantas congregações; a área
     marcada abre ao lado, com as congregações pelo número de abertura e o dirigente ("Mudar o pastor"); os níveis acima da área (desligados). No alto,
     "+ Área nova" e "Congregação nova". No celular: os três números, "Congregação nova" e "Área nova" logo embaixo, no alto, longe da barra do telefone
     (rodada 37, r37Areas, aprovada em 08/12), a lista das áreas (tocar abre a ficha da área) e os níveis (da 35); e, pela regra dele de 11/12 (#163:
     toda função do notebook vai ao celular), também as congregações sem área. As excluídas (#333), só quando há, com "Trazer de volta". -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Linha from "../partes/Linha.svelte";
  import Mais from "../partes/Mais.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Numeros from "../partes/Numeros.svelte";
  import Excluidas from "../partes/Excluidas.svelte";
  import Fechadas from "../partes/Fechadas.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ir } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import { congregacoes, type AreasDaGeral, type AreaComNumero } from "../igrejas";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let dados = $state<AreasDaGeral | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let marcada = $state<number | null>(null);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    dados = null; erro = "";
    void (async () => {
      const r = await pedir<AreasDaGeral>("/estrutura-igrejas/areas", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      dados = r.dados;
      // a área aberta ao lado: a primeira com mais de uma congregação (a Área 1, o Distrito Sede, tem uma só)
      marcada = (r.dados.areas.find((a) => a.congregacoes.length > 1) ?? r.dados.areas[0])?.id ?? null;
    })();
    return () => ctl.abort();
  });
  const aberta = $derived(dados?.areas.find((a) => a.id === marcada) ?? null);
  const subArea = (a: AreaComNumero) => `${a.pastor ?? "sem pastor"} · ${congregacoes(a.congregacoes.length)}`;
  const num = (n: number | null) => (n === null ? "—" : String(n));
  const abrirCongregacao = (id: number) => ir({ tela: "ficha", congregacaoId: id, aba: "resumo" });
  const desligados = $derived((dados?.niveisAcima.ligados ?? 0) === 0);
</script>

{#snippet niveis(cel: boolean)}
  <Cartao titulo="Os níveis acima da área">
    {#snippet direita()}<Etiq tom="roxo">{desligados ? "desligados" : "ligados"}</Etiq>{/snippet}
    <p class="texto" class:cel>
      {#if desligados}O Regimento prevê região, quadrante e distrito. Estão desligados: ninguém vê, só a Secretaria Geral, que pode ligar um dia.
      {:else}O Regimento prevê região, quadrante e distrito. {dados?.niveisAcima.ligados === 1 ? "Um está ligado" : `${dados?.niveisAcima.ligados} estão ligados`}.{/if}
    </p>
  </Cartao>
{/snippet}

{#snippet semArea(lista: AreasDaGeral["semArea"])}
  {#if lista.length}
    <Cartao titulo={`Sem área · ${congregacoes(lista.length)}`}>
      <ul class="grade">
        {#each lista as c (c.id)}
          <Linha num={num(c.numero)} titulo={c.nome} sub={c.dirigente ?? "sem dirigente"} alt={40} rotulo={`Abrir a ficha de ${c.nome}`}
            onabrir={() => abrirCongregacao(c.id)} />
        {/each}
      </ul>
    </Cartao>
  {/if}
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  {@const d = dados}
  <div class="areas" class:celular>
    {#if celular}
      <Numeros itens={[{ n: d.numeros.areas, rotulo: "áreas" }, { n: d.numeros.congregacoes, rotulo: "congregações" }, { n: d.numeros.proximo, rotulo: "o próximo nº" }]} />
      <div class="botoes-cel">
        <span class="nova"><Botao tipo="ouro" icone="mais" largo onclick={() => ir({ tela: "nova" })}>Congregação nova</Botao></span>
        <Botao tipo="linha" icone="mais" onclick={() => ir({ tela: "areaNova" })}>Área nova</Botao>
      </div>
      <Cartao titulo="As áreas">
        <ul class="lista">
          {#each d.areas as a, i (a.id)}
            <Linha num={num(a.numero)} tom={i === 0 ? "ouro" : "verde"} titulo={a.nome} sub={subArea(a)} alt={40} rotulo={`Abrir a ${a.nome}`}
              onabrir={() => ir({ tela: "area", areaId: a.id })}>
              {#snippet direita()}<span class="seta" aria-hidden="true">›</span>{/snippet}
            </Linha>
          {/each}
        </ul>
        {#if d.areas.length === 0}<p class="texto">Nenhuma área cadastrada.</p>{/if}
      </Cartao>
      {@render semArea(d.semArea)}
      {#if d.fechadas.length}<Fechadas lista={d.fechadas} />{/if}
      {#if d.excluidas.length}<Excluidas lista={d.excluidas} proximo={d.numeros.proximo} {celular} onvoltou={() => (tentativa += 1)} />{/if}
      {@render niveis(true)}
    {:else}
      <Cabecalho titulo="As áreas e os números"
        sub={`${d.numeros.areas} ${d.numeros.areas === 1 ? "área" : "áreas"} · ${congregacoes(d.numeros.congregacoes)} · o próximo número é o ${d.numeros.proximo} · ${dataBr(d.hoje)}`}>
        {#snippet acoes()}
          <Botao tipo="linha" onclick={() => ir({ tela: "areaNova" })}>+ Área nova</Botao>
          <Botao tipo="ouro" icone="mais" onclick={() => ir({ tela: "nova" })}>Congregação nova</Botao>
        {/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="As áreas">
          <ul class="lista">
            {#each d.areas as a, i (a.id)}
              <Linha num={num(a.numero)} tom={i === 0 ? "ouro" : "verde"} titulo={a.nome} sub={subArea(a)} alt={42} sel={a.id === marcada}
                rotulo={`Ver as congregações da ${a.nome}`} onabrir={() => (marcada = a.id)} />
            {/each}
          </ul>
          {#if d.areas.length === 0}<p class="texto">Nenhuma área cadastrada.</p>{/if}
        </Cartao>
        <div class="col">
          {#if aberta}
            {@const a = aberta}
            <Cartao titulo={`${a.nome} · ${congregacoes(a.congregacoes.length)}, pelo número`}>
              {#snippet direita()}<Mais onclick={() => ir({ tela: "trocarPastor", areaId: a.id })}>Mudar o pastor</Mais>{/snippet}
              {#if a.congregacoes.length}
                <ul class="grade">
                  {#each a.congregacoes as c (c.id)}
                    <Linha num={num(c.numero)} titulo={c.nome} sub={c.dirigente ?? "sem dirigente"} alt={40} rotulo={`Abrir a ficha de ${c.nome}`}
                      onabrir={() => abrirCongregacao(c.id)} />
                  {/each}
                </ul>
              {:else}<p class="texto">Nenhuma congregação nesta área.</p>{/if}
              <p class="nota">A ordem é pelo número de abertura, não pelo nome. Cada congregação tem “Mudar de área”, “Fechar ou juntar” e “Excluir” na ficha.</p>
            </Cartao>
          {/if}
          {@render semArea(d.semArea)}
          {#if d.fechadas.length}<Fechadas lista={d.fechadas} />{/if}
          {#if d.excluidas.length}<Excluidas lista={d.excluidas} proximo={d.numeros.proximo} {celular} onvoltou={() => (tentativa += 1)} />{/if}
          {@render niveis(false)}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .areas { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .botoes-cel { display: flex; gap: 8px; }
  .botoes-cel .nova { flex: 1.4; display: flex; }
  .botoes-cel .nova :global(button) { flex: 1; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .lista, .grade { list-style: none; margin: 0; padding: 0; }
  .grade { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 18px; }
  /* na grade de duas colunas, a linha de cima de cada coluna não leva o traço (como o desenho) */
  .grade > :global(.linha:nth-child(-n + 2)) { border-top: 0; }
  /* no celular, uma coluna só: em duas, o nome da congregação sem área cortava a 360 px (#163, I-1 do portão) */
  .celular .grade { grid-template-columns: minmax(0, 1fr); }
  .celular .grade > :global(.linha:nth-child(2)) { border-top: 1px solid var(--sv-linha); }
  .texto { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .nota { margin: 8px 0 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .seta { font-size: 18px; font-weight: 700; color: var(--sv-link); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
