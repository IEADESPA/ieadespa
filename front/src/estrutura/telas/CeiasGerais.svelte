<!-- AS CEIAS GERAIS (rodada 36, r36AgGeral, aprovada; a correção dele de 26/11: a ceia geral é no SÁBADO). A Geral marca o sábado antes do último
     domingo do mês, a hora e o lugar; no domingo seguinte, a Sede e as congregações não fazem a ceia local: o culto da noite vira o culto local comum (o
     culto alternativo), e a reunião do Ministério, à tarde, continua. O lápis muda ou desmarca (PARA CONFERIR: o desenho mostra o lápis, não o "Desmarcar"). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Linha from "../partes/Linha.svelte";
  import Lapis from "../partes/Lapis.svelte";
  import Vai from "../partes/Vai.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { voltar } from "../estado.svelte";
  import { horaBr, dataBr, sabadoDaCeia, somaDias, type AgendaPadrao, type Ceia } from "../agenda";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let dados = $state<AgendaPadrao | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let ceiaId = $state<number | null>(null);
  let sabado = $state("");
  let hora = $state("19:00");
  let onde = $state("Na Sede");
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<AgendaPadrao>("/estrutura-agenda/padrao", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      dados = r.dados;
      novo();
    })();
    return () => ctl.abort();
  });
  // a sugestão: 3 meses depois da última ceia marcada (a cada 3 meses); sem nenhuma, a deste mês (ou a do mês que vem, se já passou)
  function sugestao(d: AgendaPadrao): string {
    const ultima = d.ceias.at(-1);
    let ano = Number((ultima?.sabado ?? d.hoje).slice(0, 4));
    let mes = Number((ultima?.sabado ?? d.hoje).slice(5, 7)) + (ultima ? 3 : 0);
    while (mes > 12) { mes -= 12; ano += 1; }
    let s = sabadoDaCeia(ano, mes);
    if (s < d.hoje) { mes += 1; if (mes > 12) { mes = 1; ano += 1; } s = sabadoDaCeia(ano, mes); }
    return s;
  }
  function novo() { if (!dados) return; ceiaId = null; sabado = sugestao(dados); hora = "19:00"; onde = "Na Sede"; falha = ""; }
  function editar(c: Ceia) { ceiaId = c.ceiaId; sabado = c.sabado; hora = c.hora; onde = c.onde; falha = ""; }

  const valida = $derived(/^\d{4}-\d{2}-\d{2}$/.test(sabado) && sabado === sabadoDaCeia(Number(sabado.slice(0, 4)), Number(sabado.slice(5, 7))));
  const domingo = $derived(valida ? somaDias(sabado, 1) : "");
  const anos = $derived(dados ? [...new Set(dados.ceias.map((c) => c.sabado.slice(0, 4)))] : []);
  const minuscula = (t: string) => (t ? t[0]!.toLowerCase() + t.slice(1) : t);
  const n = $derived(dados?.igrejas.congregacoes ?? 0);
  const todas = $derived(dados?.igrejas.sede ? `a Sede e as ${n} congregações` : `as ${n} congregações`);
  const horaDomingo = $derived(horaBr(dados?.semana.find((c) => c.porDomingo)?.hora ?? "18:00"));
  const vai = $derived(valida ? [
    { icone: "igreja", forte: `Sábado, ${dataBr(sabado, true)}:`, texto: `a ceia geral ${minuscula(onde.trim() || "na Sede")}, com todas as igrejas.` },
    { icone: "calendario", forte: `Domingo, ${dataBr(domingo, true)}:`, texto: `${todas} não fazem a ceia local. O culto das ${horaDomingo} vira um culto local comum (o culto alternativo).`.replace(/^./, (c) => c.toUpperCase()) },
    { icone: "relogio", texto: "A reunião do Ministério, no domingo à tarde, continua." }
  ] : [{ icone: "calendario", texto: "Escolha o sábado antes do último domingo do mês: é no domingo seguinte que não há ceia local." }]);

  let gravando = $state(false);
  let falha = $state("");
  async function marcar() {
    if (!valida || gravando) return;
    falha = "";
    gravando = true;
    const r = await pedir("/estrutura-agenda/ceias", { metodo: "POST", corpo: { ...(ceiaId ? { ceiaId } : {}), sabado, hora, onde } });
    gravando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    ponte().avisar(`${ceiaId ? "Mudada" : "Marcada"}: a ceia geral no sábado, ${dataBr(sabado, true)}. No domingo ${dataBr(domingo, true)}, culto local, sem ceia local.`, "sucesso");
    tentativa += 1;
  }
  async function desmarcar() {
    if (!ceiaId || gravando) return;
    if (!window.confirm(`Desmarcar a ceia geral do sábado, ${dataBr(sabado, true)}? No domingo seguinte volta a ceia local.`)) return;
    gravando = true;
    const r = await pedir("/estrutura-agenda/desmarcar-ceia", { metodo: "POST", corpo: { ceiaId } });
    gravando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    ponte().avisar("Desmarcada. No domingo, a ceia local volta à agenda de cada igreja.", "sucesso");
    tentativa += 1;
  }
</script>

{#snippet lista()}
  <Cartao titulo={anos.length === 1 ? `As ceias gerais de ${anos[0]}` : "As ceias gerais marcadas"}>
    {#snippet direita()}<Etiq tom="ouro">sempre no sábado</Etiq>{/snippet}
    <ul class="lista">
      {#each dados!.ceias as c (c.ceiaId)}
        <Linha icone="calendario" tom="ouro" alt={celular ? 42 : 46} sel={ceiaId === c.ceiaId} titulo={`Sábado, ${dataBr(c.sabado)} · ${horaBr(c.hora)}, ${minuscula(c.onde)}`}
          sub={ceiaId === c.ceiaId ? "mudando agora" : `no domingo ${dataBr(c.domingo, true)}, culto local, sem ceia local`} onabrir={celular ? () => editar(c) : undefined} rotulo={`Mudar a ceia geral de ${dataBr(c.sabado)}`}>
          {#snippet direita()}{#if !celular}<Lapis rotulo={`Mudar a ceia geral de ${dataBr(c.sabado)}`} onclick={() => editar(c)} />{/if}{/snippet}
        </Linha>
      {/each}
      {#if !ceiaId && valida}
        <Linha icone="calendario" tom="ouro" alt={celular ? 42 : 46} sel titulo={`Sábado, ${dataBr(sabado)} · ${horaBr(hora)}, ${minuscula(onde.trim() || "na Sede")}`} sub="marcando agora">
          {#snippet direita()}<Etiq tom="ouro">nova</Etiq>{/snippet}
        </Linha>
      {/if}
    </ul>
    {#if !dados!.ceias.length}<p class="nota">Nenhuma ceia geral marcada ainda.</p>{/if}
  </Cartao>
{/snippet}

{#snippet campos()}
  <div class="par">
    <CampoCaixa rotulo="O sábado" para="cg-sab" icone="calendario" nota={celular ? undefined : "antes do último domingo"}>
      <input id="cg-sab" type="date" min={dados!.hoje} value={sabado} oninput={(e) => (sabado = e.currentTarget.value)} />
    </CampoCaixa>
    <CampoCaixa rotulo="A hora" para="cg-hora" icone="relogio"><input id="cg-hora" type="time" step="300" value={hora} oninput={(e) => (hora = e.currentTarget.value)} /></CampoCaixa>
  </div>
  {#if sabado && !valida}<p class="falha" role="alert">Escolha o sábado antes do último domingo do mês.</p>{/if}
  <CampoCaixa rotulo="Onde" para="cg-onde" icone="igreja"><input id="cg-onde" type="text" maxlength="80" autocomplete="off" value={onde} oninput={(e) => (onde = e.currentTarget.value)} /></CampoCaixa>
{/snippet}

{#snippet botoes()}
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="ouro" icone="check" tam={celular ? "grande" : "normal"} largo ocupado={gravando} desligado={!valida || !onde.trim() || !hora} onclick={() => void marcar()}>{ceiaId ? "Guardar a mudança" : "Marcar a ceia geral"}</Botao>
  {#if ceiaId}
    <div class="dupla">
      <Botao tipo="perigo" largo desligado={gravando} onclick={() => void desmarcar()}>Desmarcar</Botao>
      <Botao tipo="linha" largo onclick={novo}>Marcar outra</Botao>
    </div>
  {/if}
{/snippet}

{#if erro && !dados}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={5} />
{:else}
  <div class="ceias" class:celular>
    {#if celular}
      {@render lista()}
      {@render campos()}
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} celular /></Cartao>
      {@render botoes()}
    {:else}
      <Cabecalho titulo="As ceias gerais" sub={`a Geral marca o sábado · no domingo seguinte não há ceia local · ${dataBr(dados.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "agenda" })}>Voltar à agenda</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        {@render lista()}
        <div class="col">
          <Cartao titulo={ceiaId ? "Mudar a ceia geral" : "Marcar uma ceia geral"}><div class="pilha">{@render campos()}</div></Cartao>
          <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
          {@render botoes()}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .ceias { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .col { gap: 14px; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .dupla { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .nota { margin: 0; font-size: 12px; color: var(--sv-suave); }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
