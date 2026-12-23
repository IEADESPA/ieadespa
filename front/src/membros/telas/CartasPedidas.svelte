<!-- CARTAS PEDIDAS PELA SECRETARIA (r31-pedido, a Geral): quem saiu, para onde, quem pediu, quando e para onde foi o aviso. Sem prova, mas com trilha. -->
<script lang="ts">
  import { mesLongo, dataBr } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { ir, cuidaDoCadastro } from "../estado.svelte";
  import { lerPedidas, diaCurto, type AvisoDaSaida, type CartaPedida } from "../saidas";

  interface Props { celular: boolean }
  let { celular }: Props = $props();
  const agir = cuidaDoCadastro();
  let dados = $state<{ hoje: string; mes: string; itens: readonly CartaPedida[] } | null>(null);
  let erro = $state("");
  async function ler(): Promise<void> {
    erro = "";
    const r = await lerPedidas();
    if (r.ok) dados = r.dados; else erro = r.mensagem;
  }
  void ler();
  const AVISOS: Readonly<Record<AvisoDaSaida, readonly [string, string]>> = { EMAIL: ["e-mail", "e-mail"], NAO_SAIU: ["o e-mail não saiu", "não saiu"], SEM_EMAIL: ["sem e-mail na ficha", "sem e-mail"] };
</script>

{#snippet nome(i: CartaPedida, embaixo: string)}
  {#if i.cartaId}{@const id = i.cartaId}<button type="button" class="quem abre" onclick={() => ir({ tela: "cartaDaSaida", id })}><strong>{i.nome}</strong>{#if embaixo}<small>{embaixo}</small>{/if}</button>
  {:else}<span class="quem"><strong>{i.nome}</strong>{#if embaixo}<small>{embaixo}</small>{/if}</span>{/if}
{/snippet}
{#snippet aviso(i: CartaPedida)}<Chip tom={i.aviso === "EMAIL" ? "verde" : "pendente"}>{AVISOS[i.aviso][celular ? 1 : 0]}</Chip>{/snippet}
{#snippet pedirCarta()}
  {#if agir}<Botao tipo="ouro" icone="mais" largo={celular} onclick={() => ir({ tela: "pedirPorAlguem", membroId: null })}>Pedir a carta por alguém</Botao>{/if}
{/snippet}

<div class="pedidas" class:celular>
  {#if erro && !dados}
    <Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
  {:else if !dados}
    <Estado tipo="carregando" linhas={5} />
  {:else}
    {#if celular}<Aviso tom="info">Quem pediu a carta por quem não sabe usar o aplicativo, e para qual cidade a pessoa foi.</Aviso>
    {:else}<Cabecalho titulo="Cartas pedidas pela secretaria" sub={`em ${mesLongo(dados.mes)} · a congregação, a área ou a Geral pediu por quem não sabe usar o aplicativo · ${dataBr(dados.hoje)}`}>{#snippet acoes()}{@render pedirCarta()}{/snippet}</Cabecalho>{/if}
    {#if !dados.itens.length}<Estado tipo="vazio" texto={`Nenhuma carta pedida pela secretaria em ${mesLongo(dados.mes)}.`} />
    {:else if celular}
      <ul class="lista">{#each dados.itens as i (i.saidaId)}<li>{@render nome(i, [i.cidade, i.pedidaPor.split(" · ")[0]].filter(Boolean).join(" · "))}{@render aviso(i)}</li>{/each}</ul>
    {:else}
      <table class="tab"><thead><tr><th>Quem saiu</th><th>Congregação</th><th>Vai para</th><th>Pedida por</th><th>Quando</th><th>O aviso foi para</th></tr></thead>
        <tbody>{#each dados.itens as i (i.saidaId)}<tr><td>{@render nome(i, "")}</td><td>{i.congregacao ?? ""}</td><td>{i.cidade ?? "—"}</td><td>{i.pedidaPor}</td><td class="sv-num">{diaCurto(i.quando)} {i.quando.slice(11, 16)}</td><td>{@render aviso(i)}</td></tr>{/each}</tbody></table>
      <p class="nota">Sem prova, mas com trilha: quem pediu, quando e para onde foi o aviso. O aviso manda a pessoa procurar a Secretaria Geral se não foi ela quem pediu. Quem não tem e-mail na ficha não recebe o aviso; a secretaria fica sabendo.</p>
    {/if}
    {#if celular}{@render pedirCarta()}{/if}
  {/if}
</div>

<style>
  .pedidas { display: flex; flex-direction: column; gap: 14px; }
  .celular.pedidas { gap: 10px; }
  .tab { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  .tab th { height: 38px; padding: 0 0 0 12px; text-align: left; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  .tab td { height: 44px; padding: 4px 0 4px 12px; border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-texto); overflow-wrap: anywhere; }
  .tab th:nth-child(5) { width: 98px; } .tab th:nth-child(6) { width: 164px; }
  .lista { list-style: none; margin: 0; padding: 2px 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .lista li { display: flex; align-items: center; gap: 10px; min-height: 46px; border-top: 1px solid var(--sv-linha); }
  .lista li:first-child { border-top: 0; }
  .quem { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .quem strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); }
  .quem small { font-size: 12px; color: var(--sv-suave); }
  .abre { width: 100%; min-height: 36px; justify-content: center; padding: 0; border: 0; background: none; font: inherit; text-align: left; cursor: pointer; }
  .celular .abre { min-height: 44px; }
  .abre:hover strong { text-decoration: underline; }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
</style>
