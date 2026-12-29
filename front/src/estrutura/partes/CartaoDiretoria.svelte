<!-- O cartão "Diretoria de 2026" da ficha (r32-ficha): uma linha por cargo e posição, com quem está e o fim do mandato, ou o vago (desde quando e
     quem saiu) com o "Preencher ›" (só para quem põe aquele cargo: o servidor marca a linha). Quem põe também tira (#271): o "Tirar ›" de quem está e de
     quem ainda vai começar. Embaixo, a nota da virada do ano.
     No celular (#163, portão do PR #190): o "até" do mandato vai na linha de baixo, e o nome quebra em vez de cortar. -->
<script lang="ts">
  import Cartao from "../../comum/Cartao.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Icone from "../../comum/Icone.svelte";
  import type { Diretoria, LinhaDiretoria } from "../tipos";

  /** semQuem: só "vago desde", sem quem saiu (a diretoria da área no celular, como no desenho) */
  interface Props { titulo: string; diretoria: Diretoria; celular: boolean; nota?: string; semQuem?: boolean; onpreencher?: (linha: LinhaDiretoria) => void; ontirar?: (mandatoId: number) => void }
  let { titulo, diretoria, celular, nota, semQuem = false, onpreencher, ontirar }: Props = $props();

  const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  // o nome sem o título, para as iniciais (Pr. Abel Nogueira → AN)
  const semTitulo = (n: string) => n.replace(/^(Pr|Pb|Ev|Dc)\.\s+/, "");
  // "o Carlos saiu", "a Sílvia saiu": o artigo pelo fim do primeiro nome (a regra simples; para conferir os nomes que fogem dela)
  const artigo = (primeiro: string) => (/a$/i.test(primeiro) ? "a" : "o");
</script>

{#snippet tirar(mandatoId: number | null | undefined, nome: string | undefined, rotulo: string)}
  {#if ontirar && mandatoId}<button type="button" class="tirar" aria-label="Tirar {nome} do cargo ({rotulo})" onclick={() => ontirar(mandatoId)}>Tirar ›</button>{/if}
{/snippet}
{#snippet proximo(l: LinhaDiretoria)}
  {#if l.proximo}<span class="prox"><small>{l.proximo.texto}</small>{#if l.proximo.podeTirar}{@render tirar(l.proximo.mandatoId, l.proximo.nome, l.rotulo)}{/if}</span>{/if}
{/snippet}

<Cartao {titulo}>
  {#snippet direita()}
    {#if diretoria.vagos > 0}<span class="vagos">{diretoria.vagos} {diretoria.vagos === 1 ? "vago" : "vagos"}</span>{/if}
  {/snippet}
  <ul class="linhas" class:cel={celular}>
    {#each diretoria.linhas as l (l.cargoId + "-" + l.posicao)}
      <li class:vago={l.vago} class:tira={!!ontirar && l.podeTirar}>
        {#if l.vago}
          <span class="ic-vago" aria-hidden="true"><Icone nome="maleta" tam={17} traco={2} /></span>
          <span class="txt"><strong>{l.rotulo}</strong><small>{l.vagoDesde ? `vago desde ${dataCurta(l.vagoDesde)}` : "vago"}{l.quemSaiu && !semQuem ? ` · ${artigo(l.quemSaiu)} ${l.quemSaiu} saiu` : ""}</small>{@render proximo(l)}</span>
          {#if onpreencher && l.podePreencher}<button type="button" class="preencher" onclick={() => onpreencher(l)}>Preencher ›</button>{/if}
        {:else}
          <Avatar nome={semTitulo(l.nome ?? "")} tam={celular ? 30 : 32} cor="#15803D" />
          <span class="txt"><strong>{l.nome}</strong><small>{l.rotulo}{celular && l.ate ? ` · até ${dataBr(l.ate)}` : ""}</small>{@render proximo(l)}</span>
          {#if !celular && l.ate}<span class="ate">até {dataBr(l.ate)}</span>{/if}
          {#if l.podeTirar}{@render tirar(l.mandatoId, l.nome, l.rotulo)}{/if}
        {/if}
      </li>
    {/each}
  </ul>
  {#if nota && !celular}<p class="nota">{nota}</p>{/if}
</Cartao>

<style>
  .vagos { font-size: 12px; font-weight: 700; color: var(--sv-atr); background: var(--sv-atr-fundo); border-radius: 999px; padding: 2px 9px; white-space: nowrap; }
  .linhas { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  li { display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 4px 0; }
  li + li { border-top: 1px solid var(--sv-linha); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt small { font-size: 12px; color: var(--sv-suave); }
  .cel .txt strong { white-space: normal; overflow-wrap: anywhere; }
  .ate { font-size: 12px; color: var(--sv-suave); white-space: nowrap; }
  .ic-vago { width: 32px; height: 32px; border-radius: 9px; flex: none; background: var(--sv-atr-fundo); color: #B91C1C; display: flex; align-items: center; justify-content: center; }
  .preencher { font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; white-space: nowrap; padding: 4px 0; }
  .preencher:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 4px; }
  .tirar { font: inherit; font-size: 12.5px; font-weight: 600; color: var(--sv-suave); background: transparent; border: 0; cursor: pointer; white-space: nowrap; padding: 4px 0; flex: none; }
  .tirar:hover { color: #B91C1C; text-decoration: underline; }
  .tirar:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 4px; }
  .cel .tirar { min-height: 44px; min-width: 44px; text-align: right; }
  .cel .prox .tirar { text-align: left; }
  .prox { display: flex; flex-direction: column; align-items: flex-start; }
  /* quem pode tirar confere o nome: ele quebra em vez de cortar */
  .tira .txt strong { white-space: normal; overflow-wrap: anywhere; }
  .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; margin: 0; }
</style>
