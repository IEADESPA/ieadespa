<!-- OS PEDIDOS DE MUDANÇA DA AGENDA PADRÃO (rodada 34, r34Pedidos, aprovada): as congregações pedem, e a Geral aceita ou recusa. À esquerda, os
     pedidos que esperam e os cultos acrescentados nesta semana (só para saber); à direita, o pedido aberto, com o "Aceitar" e o "Recusar" (que pede o
     motivo: a secretaria da congregação vê). Só a Geral. PARA CONFERIR (fora do desenho): a caixa do motivo aparece ali mesmo, ao tocar em "Recusar". No celular, pela regra dele de 11/12 (#163: toda
     função do notebook vai ao celular), também os cultos acrescentados nesta semana, embaixo dos pedidos. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Linha from "../partes/Linha.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { DIAS, horaBr, dataBr, qualDomingo, type PedidoDaGeral, type PedidosDaGeral } from "../agenda";

  interface Props { pedidoId: number | null; celular: boolean }
  let { pedidoId, celular }: Props = $props();

  let dados = $state<PedidosDaGeral | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let escolhido = $state<number | null>(null);
  $effect(() => { escolhido = pedidoId; });
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<PedidosDaGeral>("/estrutura-agenda/pedidos", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) dados = r.dados;
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });
  const aberto = $derived(dados ? dados.pedidos.find((p) => p.id === escolhido) ?? dados.pedidos[0] ?? null : null);
  const outros = $derived(dados && aberto ? dados.pedidos.filter((p) => p.id !== aberto.id) : []);
  const lugar = (p: PedidoDaGeral) => [p.congregacao.nome, p.area].filter(Boolean).join(" · ");
  const quando = (p: PedidoDaGeral) => p.doPadrao.split(" · ")[0] ?? p.doPadrao;
  const fatos = (p: PedidoDaGeral): [string, string][] => [
    ["Do padrão", p.doPadrao],
    ["O pedido", `${p.resumo}, só em ${p.congregacao.nome}`],
    ["Por quê", p.motivo],
    ["Pedido por", [p.pedidoPor ?? "—", p.papel, p.pedidoEm ? `em ${dataBr(p.pedidoEm.slice(0, 10), true)}` : ""].filter(Boolean).join(", ")]
  ];
  const notaDe = (p: PedidoDaGeral) => `Aceito, só ${p.congregacao.nome} muda${p.oQue === "TIPO_DOMINGO" && p.domingo ? ` no ${qualDomingo(p.domingo)}` : ""}; as outras igrejas continuam no padrão, e o site muda sozinho. “Recusar” pede o motivo, que a secretaria de ${p.congregacao.nome} vê.`;

  let recusando = $state(false);
  let motivo = $state("");
  let gravando = $state(false);
  let falha = $state("");
  $effect(() => { void aberto?.id; recusando = false; motivo = ""; falha = ""; });
  async function responder(aceitar: boolean) {
    const p = aberto;
    if (!p || gravando) return;
    if (!aceitar && !motivo.trim()) { falha = "Escreva o motivo: a secretaria lê."; return; }
    falha = "";
    gravando = true;
    const r = await pedir(`/estrutura-agenda/responder/${p.id}`, { metodo: "POST", corpo: aceitar ? { aceitar: true } : { aceitar: false, motivo } });
    gravando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); if (r.status === 409) tentativa += 1; return; }
    ponte().avisar(aceitar ? `Aceito: só ${p.congregacao.nome} muda, e o site acompanha.` : `Recusado. A secretaria de ${p.congregacao.nome} vê o motivo.`, "sucesso");
    escolhido = null;
    tentativa += 1;
  }
</script>

{#snippet respostas(p: PedidoDaGeral)}
  {#if recusando}
    <CampoCaixa rotulo={`O motivo (a secretaria de ${p.congregacao.nome} vê)`} para="pd-motivo" texto>
      <textarea id="pd-motivo" maxlength="500" rows="3" value={motivo} oninput={(e) => (motivo = e.currentTarget.value)}></textarea>
    </CampoCaixa>
    {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
    <div class="bts">
      <Botao tipo="perigo" icone="fechar" largo ocupado={gravando} desligado={!motivo.trim()} onclick={() => void responder(false)}>Recusar o pedido</Botao>
      <Botao tipo="linha" largo onclick={() => (recusando = false)}>Cancelar</Botao>
    </div>
  {:else}
    {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
    <div class="bts">
      <span class="aceitar"><Botao tipo="ouro" icone="check" largo tam={celular ? "grande" : "normal"} ocupado={gravando} onclick={() => void responder(true)}>Aceitar</Botao></span>
      <Botao tipo="linha" icone="fechar" largo desligado={gravando} onclick={() => (recusando = true)}>Recusar</Botao>
    </div>
  {/if}
{/snippet}

{#snippet acrescentados()}
  <Cartao titulo="Cultos acrescentados nesta semana">
    {#snippet direita()}<Etiq tom="azul">só para saber</Etiq>{/snippet}
    {#if !dados!.acrescentadosDaSemana.length}<p class="vazio">Nenhum culto acrescentado nos últimos 7 dias.</p>
    {:else}
      <ul class="lista">
        {#each dados!.acrescentadosDaSemana as x (x.id)}
          <Linha icone="mais" titulo={[x.congregacao, x.area].filter(Boolean).join(" · ")} sub={`${DIAS[x.dia]}, ${horaBr(x.hora)} · ${x.nome}${x.criadoEm ? ` · em ${dataBr(x.criadoEm, true)}` : ""}`} />
        {/each}
      </ul>
    {/if}
  </Cartao>
{/snippet}

{#if erro && !dados}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={5} />
{:else}
  <div class="pedidos" class:celular>
    {#if celular}
      {#if aberto}
        <Cartao titulo={lugar(aberto)}>
          {#snippet direita()}<Etiq tom="ouro">para responder</Etiq>{/snippet}
          <Fatos linhas={fatos(aberto)} celular />
        </Cartao>
        {@render respostas(aberto)}
        {#if outros.length}
          <ul class="lista-cel">
            {#each outros as p (p.id)}
              <li><button type="button" onclick={() => (escolhido = p.id)}><span class="t"><strong>{lugar(p)}</strong><small>{p.resumo}</small></span><span class="seta">›</span></button></li>
            {/each}
          </ul>
        {/if}
      {:else}
        <Estado tipo="vazio" texto="Nenhum pedido de mudança esperando a Geral." />
      {/if}
      {@render acrescentados()}
    {:else}
      <Cabecalho titulo="Pedidos de mudança da agenda padrão" sub={`as congregações pedem, e a Geral aceita ou recusa · ${dataBr(dados.hoje)}`} />
      <div class="dois">
        <div class="col">
          <Cartao titulo="Pedidos de mudança">
            {#snippet direita()}<Etiq tom="ouro">{String(dados!.pedidos.length)}</Etiq>{/snippet}
            {#if !dados.pedidos.length}<p class="vazio">Nenhum pedido esperando a Geral.</p>
            {:else}
              <ul class="lista">
                {#each dados.pedidos as p (p.id)}
                  <Linha icone={p.oQue === "TIPO_DOMINGO" ? "calendario" : "relogio"} tom="ouro" alt={50} sel={aberto?.id === p.id} titulo={lugar(p)} sub={`${quando(p)} → ${p.resumo}`}
                    onabrir={() => (escolhido = p.id)} rotulo={`Abrir o pedido de ${p.congregacao.nome}`} />
                {/each}
              </ul>
            {/if}
          </Cartao>
          {@render acrescentados()}
        </div>
        {#if aberto}
          <Cartao titulo={lugar(aberto)}>
            {#snippet direita()}<Etiq tom="ouro">para responder</Etiq>{/snippet}
            <Fatos linhas={fatos(aberto)} />
            <div class="resp">{@render respostas(aberto)}</div>
            <p class="nota">{notaDe(aberto)}</p>
          </Cartao>
        {:else}
          <div class="tudo"><Icone nome="check" tam={20} traco={2.2} /><span>Tudo respondido. Quando uma congregação pedir, o pedido aparece aqui.</span></div>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .pedidos { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .vazio { margin: 0; font-size: 13px; color: var(--sv-suave); }
  .nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .resp { display: flex; flex-direction: column; gap: 10px; padding-top: 6px; }
  .bts { display: grid; grid-template-columns: 1.4fr 1fr; gap: 10px; }
  .celular .bts { grid-template-columns: 1fr 1fr; }
  .aceitar { display: flex; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  .tudo { display: flex; gap: 10px; align-items: center; padding: 16px; border-radius: 14px; background: var(--sv-ok-fundo); color: var(--sv-ok); font-size: 13.5px; font-weight: 600; }
  .lista-cel { list-style: none; margin: 0; padding: 0 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; }
  .lista-cel li + li { border-top: 1px solid var(--sv-linha); }
  .lista-cel button { font: inherit; width: 100%; display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 6px 0; background: transparent; border: 0; text-align: left; cursor: pointer; }
  .t { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .t strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); }
  .t small { font-size: 11.5px; color: var(--sv-suave); }
  .seta { font-size: 18px; font-weight: 700; color: var(--sv-link); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
