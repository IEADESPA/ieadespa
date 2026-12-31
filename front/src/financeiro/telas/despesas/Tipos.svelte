<!-- Os tipos de despesa (rodada 38, "r38-tipos", perfis "geral" e "desligar", versão única): a lista que as congregações usam, que só a Tesouraria
     Geral muda. A tabela (o tipo com o ícone, o exemplo do detalhe, quantas despesas no ano e a chave "Para escolher") e, à direita, "Tipo novo"
     ou, ao desligar um tipo, "Desligar “X”?" com o motivo (a linha ganha "desligando"); ligar de novo é direto. Tipo já usado não se apaga: desliga.
     A aba "Entradas" não é da #137 e ainda não foi construída: abre o aviso "em construção". No celular: as pílulas, o cartão e a lista.
     Quem só vê o Financeiro lê a lista, sem a chave e sem o cartão; o servidor confere tudo de novo. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha, type Resultado } from "../../../comum/api";
  import EmConstrucao from "../../../comum/EmConstrucao.svelte";
  import Estado from "../../../comum/Estado.svelte";
  import Icone from "../../../comum/Icone.svelte";
  import { ponte } from "../../../comum/ponte";
  import { diaBrasilia } from "../../../comum/formato";
  import { hojeBrasilia } from "../../blocos";
  import { barra, soVeOFinanceiro } from "../../estado.svelte";
  import { diaComSemana } from "../../lancamentos";
  import { dm } from "../../saldos";
  import { iconeDoTipo, lerTipos, tipoDesligar, tipoLigar, tipoNovo, type TipoDespesa } from "../../despesas";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  // os limites do servidor (api/shared/finDespesas.js: MAX_TIPO, MAX_EXEMPLO, MAX_MOTIVO)
  const MAX_NOME = 40, MAX_EXEMPLO = 80, MAX_MOTIVO = 300;
  const soVe = soVeOFinanceiro();
  const hoje = hojeBrasilia();
  const ano = hoje.slice(0, 4);
  let tipos = $state.raw<readonly TipoDespesa[] | null>(null);
  let falha = $state("");
  let aba = $state<"despesas" | "entradas">("despesas");
  /** o tipo que a Geral está desligando (o cartão "Desligar “X”?" no lugar do "Tipo novo") */
  let desligando = $state.raw<TipoDespesa | null>(null);
  let motivo = $state("");
  let nome = $state("");
  let exemplo = $state("");
  let erro = $state("");
  let gravando = $state(false);
  let pedido = 0;

  $effect(() => {
    barra.tituloCelular = "Tipos de despesa";
    return () => { barra.tituloCelular = null; };
  });

  async function carregar(): Promise<void> {
    const n = ++pedido;
    const r = await lerTipos();
    if (n !== pedido) return;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    falha = "";
    tipos = r.dados.tipos;
  }
  $effect(() => { untrack(() => void carregar()); });

  type Resposta = Resultado<{ mensagem: string }>;
  /** grava, avisa e lê a lista de novo; a recusa fica no cartão (ou, no ligar, que não tem cartão, no aviso do alto) */
  async function ato(fazer: () => Promise<Resposta>, depois: () => void, noCartao = true): Promise<void> {
    if (gravando) return;
    gravando = true;
    erro = "";
    const r = await fazer();
    gravando = false;
    if (!r.ok) { if (noCartao) erro = r.mensagem; else avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    depois();
    await carregar();
  }
  function guardarTipo(): void {
    if (!nome.trim()) { erro = `Escreva o nome do tipo (até ${MAX_NOME} letras).`; return; }
    void ato(() => tipoNovo(nome.trim(), exemplo.trim()), () => { nome = ""; exemplo = ""; });
  }
  function desligar(): void {
    const t = desligando;
    if (!t) return;
    if (!motivo.trim()) { erro = `Escreva o motivo (até ${MAX_MOTIVO} letras).`; return; }
    void ato(() => tipoDesligar(t.id, motivo.trim()), () => { desligando = null; motivo = ""; });
  }
  function voltar(): void { desligando = null; motivo = ""; erro = ""; }
  /** a chave "Para escolher": desligar pede o motivo (o cartão); ligar de novo é direto */
  function trocar(t: TipoDespesa): void {
    if (soVe || gravando) return;
    if (t.ativo) { desligando = t; motivo = ""; erro = ""; return; }
    void ato(() => tipoLigar(t.id), () => {}, false);
  }
  const quantas = (n: number): string => `${n} ${n === 1 ? "despesa" : "despesas"} em ${ano}`;
  /** o exemplo, ou, no desligado, desde quando (o desenho: "desativado em 20/01") */
  const exemploDe = (t: TipoDespesa): string => (t.ativo === false ? `desativado em ${dm(diaBrasilia(t.desligado?.em ?? null)) || "—"}` : (t.exemplo ?? "—"));
</script>

{#snippet chave(t: TipoDespesa)}
  {#if soVe}
    <span class="chave" class:on={t.ativo} role="img" aria-label={t.ativo ? `${t.nome}: para escolher` : `${t.nome}: desligado`}><span></span></span>
  {:else}
    <button type="button" class="chave" class:on={t.ativo} role="switch" aria-checked={!!t.ativo} aria-label="{t.nome}: para escolher" disabled={gravando} onclick={() => trocar(t)}><span></span></button>
  {/if}
{/snippet}

{#snippet cartao()}
  {#if desligando}
    {@const t = desligando}
    {@const n = t.noAno ?? 0}
    <section class="car" aria-label="Desligar {t.nome}">
      <div class="car-topo"><h2>Desligar “{t.nome}”?</h2><span class="etq ouro">{quantas(n)}</span></div>
      <div class="corpo">
        <p class="texto">“{t.nome}” deixa de aparecer na lista para as congregações.{#if n === 1}{" "}A despesa de {ano} continua com ele, no relatório e no contador.{:else if n > 1}{" "}As {n} despesas de {ano} continuam com ele, no relatório e no contador.{/if} Dá para ligar de novo quando quiser.</p>
        <label class="campo"><span class="rot">Por quê<span class="obrig">*</span></span>
          <input type="text" bind:value={motivo} oninput={() => (erro = "")} maxlength={MAX_MOTIVO} autocomplete="off" class:erro={!!erro} /></label>
        {#if erro}<span class="erro-campo" role="alert">{erro}</span>{/if}
        <div class="bts">
          <button type="button" class="bt-ouro" style:flex="1.4" style:height={celular ? undefined : "40px"} disabled={gravando} onclick={desligar}><Icone nome="check" tam={18} traco={2.2} />Desligar</button>
          <button type="button" class="linha-bt" style:flex="1" onclick={voltar}><Icone nome="voltar" tam={17} traco={2} />Voltar</button>
        </div>
      </div>
    </section>
  {:else}
    <section class="car" aria-label="Tipo novo">
      <div class="car-topo"><h2>Tipo novo</h2></div>
      <div class="corpo">
        <label class="campo"><span class="rot">Nome do tipo<span class="obrig">*</span></span>
          <input type="text" bind:value={nome} oninput={() => (erro = "")} maxlength={MAX_NOME} autocomplete="off" class:erro={!!erro && !nome.trim()} /></label>
        <label class="campo"><span class="rot">Exemplo do detalhe</span>
          <input type="text" bind:value={exemplo} maxlength={MAX_EXEMPLO} autocomplete="off" />
          {#if !celular}<span class="dica">aparece apagado no campo “O detalhe”, para ajudar quem cadastra</span>{/if}</label>
        {#if erro}<span class="erro-campo" role="alert">{erro}</span>{/if}
        <button type="button" class="bt-ouro" style:height={celular ? undefined : "40px"} disabled={gravando} onclick={guardarTipo}><Icone nome="check" tam={18} traco={2.2} />Guardar o tipo</button>
      </div>
    </section>
  {/if}
{/snippet}

{#snippet abas(lista: readonly TipoDespesa[])}
  <div class={celular ? "pilulas" : "abas"} role="tablist" aria-label="Os tipos">
    <button type="button" role="tab" aria-selected={aba === "entradas"} class:on={aba === "entradas"} onclick={() => (aba = "entradas")}>Entradas</button>
    <button type="button" role="tab" aria-selected={aba === "despesas"} class:on={aba === "despesas"} onclick={() => (aba = "despesas")}>Despesas<span class="cont">{lista.length}</span></button>
  </div>
{/snippet}

{#snippet entradas()}
  <EmConstrucao titulo="Tipos de entrada" texto="A lista dos tipos de entrada ainda vai ser construída, na ordem do desenho aprovado." />
{/snippet}

{#if falha}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
{:else if !tipos}<Estado tipo="carregando" linhas={6} />
{:else if celular}
  {@render abas(tipos)}
  {#if aba === "entradas"}{@render entradas()}
  {:else}
    {#if !soVe}{@render cartao()}{/if}
    <div class="lista-cel" aria-label="Os tipos de despesa">
      {#each tipos as t (t.id)}
        <div class="lc"><span class="t"><strong class:desligado={t.ativo === false}>{t.nome}</strong><span>{exemploDe(t)} · {t.noAno ?? 0} em {ano}</span></span>{@render chave(t)}</div>
      {:else}<p class="vazio">Nenhum tipo ainda.</p>{/each}
    </div>
    <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>Tipo já usado não se apaga: desliga, e as despesas antigas ficam com ele.</p></div>
  {/if}
{:else}
  <header class="cab-pag"><div class="textos"><h1>Tipos de entrada e saída</h1><p>a lista que as congregações usam · só a Tesouraria Geral muda · {diaComSemana(hoje)}</p></div>
    <div class="acoes"><span class="nivel"><Icone nome="mapa" tam={17} traco={2} />Sede administrativa</span></div></header>
  {@render abas(tipos)}
  {#if aba === "entradas"}{@render entradas()}
  {:else}
    <div class="dois" style:grid-template-columns="minmax(0, 1.75fr) minmax(0, 1fr)">
      <div class="tab tipos" role="table" aria-label="Os tipos de despesa">
        <div class="fila cab" role="row"><span role="columnheader">Tipo</span><span role="columnheader">Exemplo do detalhe</span><span role="columnheader">Em {ano}</span>
          <span role="columnheader">Para escolher</span></div>
        {#each tipos as t (t.id)}
          <div class="fila" role="row">
            <span class="tipo" class:desligado={t.ativo === false} role="cell"><Icone nome={iconeDoTipo(t.nome)} tam={16} traco={2} /><span>{t.nome}</span></span>
            <span class="suave" role="cell">{exemploDe(t)}</span>
            <span role="cell">{t.noAno ?? 0}</span>
            <span class="escolher" role="cell">{@render chave(t)}{#if desligando?.id === t.id}<span class="etq ouro">desligando</span>{/if}</span>
          </div>
        {:else}<p class="vazio">Nenhum tipo ainda.</p>{/each}
      </div>
      <div class="col">
        {#if !soVe}{@render cartao()}{/if}
        <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>A congregação escolhe um destes e escreve o detalhe.</strong> Tipo já usado não se apaga: desliga, e deixa de aparecer para escolher; as despesas antigas ficam com ele. Faltou um tipo? A congregação usa “Outras”.</p></div>
      </div>
    </div>
  {/if}
{/if}

<style>
  .corpo { display: flex; flex-direction: column; gap: 8px; }
  .texto { font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .bts { display: flex; gap: 10px; }
  button.chave { border: 0; }
  button.chave:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  /* a tabela (.tab, .fila: os estilos comuns em Despesas.svelte): a altura do desenho e as colunas dele, ajustadas para "Material de escritório"
     caber inteiro com o menu do sistema (mais largo que o do desenho) */
  .tab.tipos .fila { grid-template-columns: minmax(0, 1fr) minmax(0, 1.06fr) 60px 126px; min-height: 39px; }
  .tab.tipos .fila.cab { min-height: 38px; }
  .tipo { display: flex; align-items: center; gap: 8px; font-weight: 600; color: var(--sv-titulo); }
  .tipo :global(svg) { color: #0F766E; }
  .tipo > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .desligado, .tipo.desligado :global(svg) { color: var(--sv-suave); }
  .desligado > span, strong.desligado { text-decoration: line-through; }
  .suave { color: var(--sv-suave); }
  .escolher { display: flex; align-items: center; gap: 8px; }
  .vazio { padding: 12px 16px; font-size: 13.5px; color: var(--sv-suave); }
  /* a lista do celular (r16aListaCel) */
  .lista-cel { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 0 12px; }
  .lc { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 6px 0; }
  .lc + .lc { border-top: 1px solid var(--sv-linha); }
  .lc .t { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .lc .t strong { font-size: 14px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .lc .t strong.desligado { color: var(--sv-suave); }
  .lc .t span { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
