<!-- OS PEDIDOS DE MUDANÇA DA AGENDA PADRÃO (rodada 34, r34Pedidos, aprovada): as congregações pedem, e a Geral aceita ou recusa. À esquerda, os
     pedidos que esperam e os cultos acrescentados nesta semana (só para saber); à direita, o pedido aberto, com o "Aceitar" e o "Recusar" (que pede o
     motivo: a secretaria da congregação vê). Só a Geral. Os pedidos de ENDEREÇO (#222, 22/12/2026) entram na mesma lista, com o de hoje e o sugerido. PARA CONFERIR (fora do desenho): a caixa do motivo aparece ali mesmo, ao tocar em "Recusar". No celular, pela regra dele de 11/12 (#163: toda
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
  import HojeEPedido from "../partes/HojeEPedido.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { ir } from "../estado.svelte";
  import { DIAS, horaBr, dataBr, qualDomingo, type PedidoDaGeral, type PedidoDeEndereco, type PedidosDaGeral } from "../agenda";

  interface Props { pedidoId: number | null; enderecoId: number | null; celular: boolean }
  let { pedidoId, enderecoId, celular }: Props = $props();

  let dados = $state<PedidosDaGeral | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  // a recusa (409) de um pedido: aparece junto dos botões; se ele saiu da lista (outra pessoa já respondeu), quem diz é a faixa da casca
  let recusado: { readonly chave: string; readonly r: Parameters<typeof avisarFalha>[0] } | null = null;
  // os dois tipos numa lista só, pela ordem de chegada; a chave separa os números de cada tabela
  type Item = (PedidoDaGeral & { readonly chave: string; readonly end: null }) | (PedidoDeEndereco & { readonly chave: string; readonly end: PedidoDeEndereco });
  let escolhido = $state<string | null>(null);
  $effect(() => { escolhido = enderecoId !== null ? `e${enderecoId}` : pedidoId !== null ? `c${pedidoId}` : null; });
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<PedidosDaGeral>("/estrutura-agenda/pedidos", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) dados = r.dados;
      else { erro = r.mensagem; avisarFalha(r); }
      if (recusado && !itens.some((p) => p.chave === recusado?.chave)) avisarFalha(recusado.r);
      recusado = null;
    })();
    return () => ctl.abort();
  });
  const itens = $derived<Item[]>(dados ? [...dados.pedidos.map((p) => ({ ...p, chave: `c${p.id}`, end: null })), ...dados.enderecos.map((p) => ({ ...p, chave: `e${p.id}`, end: p }))]
    .sort((a, b) => (a.pedidoEm ?? "").localeCompare(b.pedidoEm ?? "")) : []);
  const aberto = $derived(itens.find((p) => p.chave === escolhido) ?? itens[0] ?? null);
  const outros = $derived(aberto ? itens.filter((p) => p.chave !== aberto.chave) : []);
  const lugar = (p: Item) => [p.congregacao.nome, p.area].filter(Boolean).join(" · ");
  const quando = (p: PedidoDaGeral) => p.doPadrao.split(" · ")[0] ?? p.doPadrao;
  const resumo = (p: Item) => (p.end ? `o endereço: ${p.sugerido.endereco ?? ""}` : p.resumo);
  const fatos = (p: Item): [string, string][] => [
    ...(p.end ? [] : [["Do padrão", p.doPadrao], ["O pedido", `${p.resumo}, só em ${p.congregacao.nome}`]] as [string, string][]),
    ["Por quê", p.motivo],
    ["Pedido por", [p.pedidoPor ?? "—", p.papel, p.pedidoEm ? `em ${dataBr(p.pedidoEm.slice(0, 10), true)}` : ""].filter(Boolean).join(", ")]
  ];
  const notaDe = (p: Item) => p.end
    ? `Aceito, o endereço muda na ficha e no site. O lugar no mapa não muda junto: se a rua ou o bairro mudou, a ficha abre em seguida para você conferir. “Recusar” pede o motivo, que a secretaria de ${p.congregacao.nome} vê.`
    : `Aceito, só ${p.congregacao.nome} muda${p.oQue === "TIPO_DOMINGO" && p.domingo ? ` no ${qualDomingo(p.domingo)}` : ""}; as outras igrejas continuam no padrão, e o site muda sozinho. “Recusar” pede o motivo, que a secretaria de ${p.congregacao.nome} vê.`;

  let recusando = $state(false);
  let motivo = $state("");
  let gravando = $state(false);
  let falha = $state("");
  // a ficha mudou depois do pedido de endereço (409): a lista abre de novo com o de hoje, e a próxima resposta leva o que a Geral conferiu
  let conferindo = $state(false);
  const chaveAberta = $derived(aberto?.chave);
  $effect(() => { void chaveAberta; recusando = false; motivo = ""; falha = ""; conferindo = false; });
  async function responder(aceitar: boolean) {
    const p = aberto;
    if (!p || gravando) return;
    if (!aceitar && !motivo.trim()) { falha = "Escreva o motivo: a secretaria lê."; return; }
    falha = "";
    gravando = true;
    const r = await pedir(`/estrutura-agenda/${p.end ? "responder-endereco" : "responder"}/${p.id}`, { metodo: "POST", corpo: aceitar ? { aceitar: true, ...(p.end && conferindo ? { visto: p.end.hoje } : {}) } : { aceitar: false, motivo } });
    gravando = false;
    if (!r.ok) {
      falha = r.mensagem;
      if (r.status === 409) { recusado = { chave: p.chave, r }; conferindo = true; tentativa += 1; } else avisarFalha(r);
      return;
    }
    ponte().avisar(aceitar && p.end ? `Aceito: o endereço de ${p.congregacao.nome} mudou na ficha e no site.` : aceitar ? `Aceito: só ${p.congregacao.nome} muda, e o site acompanha.` : `Recusado. A secretaria de ${p.congregacao.nome} vê o motivo.`, "sucesso");
    // a rua ou o bairro mudou: a Geral vai à ficha conferir o lugar no mapa, que não muda junto (#233); o "voltar" traz aos pedidos
    if (aceitar && p.end && (p.end.hoje.endereco !== p.end.sugerido.endereco || p.end.hoje.bairroId !== p.end.sugerido.bairroId)) {
      ir({ tela: "ficha", congregacaoId: p.congregacao.id, aba: "endereco", conferirMapa: true });
      return;
    }
    escolhido = null;
    tentativa += 1;
  }
</script>

{#snippet corpo(p: Item)}
  {#if p.end}<HojeEPedido hoje={p.end.hoje} sugerido={p.end.sugerido} />{/if}
  <Fatos linhas={fatos(p)} {celular} />
{/snippet}

{#snippet respostas(p: Item)}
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
          {@render corpo(aberto)}
        </Cartao>
        {#if aberto.end}<p class="nota">{notaDe(aberto)}</p>{/if}
        {@render respostas(aberto)}
        {#if outros.length}
          <ul class="lista-cel">
            {#each outros as p (p.chave)}
              <li><button type="button" onclick={() => (escolhido = p.chave)}><span class="t"><strong>{lugar(p)}</strong><small>{resumo(p)}</small></span><span class="seta">›</span></button></li>
            {/each}
          </ul>
        {/if}
      {:else}
        <Estado tipo="vazio" texto="Nenhum pedido de mudança esperando a Geral." />
      {/if}
      {@render acrescentados()}
    {:else}
      <Cabecalho titulo="Os pedidos das congregações" sub={`as congregações pedem, e a Geral aceita ou recusa · ${dataBr(dados.hoje)}`} />
      <div class="dois">
        <div class="col">
          <Cartao titulo="Pedidos de mudança">
            {#snippet direita()}<Etiq tom="ouro">{String(itens.length)}</Etiq>{/snippet}
            {#if !itens.length}<p class="vazio">Nenhum pedido esperando a Geral.</p>
            {:else}
              <ul class="lista">
                {#each itens as p (p.chave)}
                  <Linha icone={p.end ? "casa" : p.oQue === "TIPO_DOMINGO" ? "calendario" : "relogio"} tom="ouro" alt={50} sel={aberto?.chave === p.chave} titulo={lugar(p)}
                    sub={p.end ? resumo(p) : `${quando(p)} → ${p.resumo}`} onabrir={() => (escolhido = p.chave)} rotulo={`Abrir o pedido de ${p.congregacao.nome}`} />
                {/each}
              </ul>
            {/if}
          </Cartao>
          {@render acrescentados()}
        </div>
        {#if aberto}
          <Cartao titulo={lugar(aberto)}>
            {#snippet direita()}<Etiq tom="ouro">para responder</Etiq>{/snippet}
            {@render corpo(aberto)}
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
