<!-- OS DOMINGOS DE UMA IGREJA (rodada 36, r36AgLocal, aprovada; a correção dele de 26/11: a ceia geral é no SÁBADO). O fim de semana da ceia geral
     (o sábado na Sede, a reunião do Ministério no domingo à tarde e o culto local comum à noite, sem a ceia local), como o site mostra, e os próximos
     domingos com o tipo de cada um (veio da Geral). Com a regra noutro dia (r36-agenda, 08/12), a ceia geral que não tira a ceia local aparece num cartão
     só dela, antes (PARA CONFERIR: fora do desenho). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Linha from "../partes/Linha.svelte";
  import SiteVista from "../partes/SiteVista.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { horaBr, dataBr, qualDomingo, diaCurto, type CultosCongregacao, type Domingo } from "../agenda";

  interface Props { congregacaoId: number; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, celular, onnome }: Props = $props();

  let dados = $state<CultosCongregacao | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    dados = null; erro = "";
    void (async () => {
      const r = await pedir<CultosCongregacao>(`/estrutura-agenda/congregacao/${congregacaoId}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { dados = r.dados; onnome(r.dados.congregacao.nome); }
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  // os próximos domingos (r36AgLocal): com a ceia geral marcada, as 5 semanas que terminam no domingo dela (sem os que já passaram); sem ela, os 5 próximos
  const domingos = $derived.by((): Domingo[] => {
    if (!dados) return [];
    const todos = dados.proximos.flatMap((m) => m.domingos);
    const primeiro = Math.max(0, todos.findIndex((d) => d.data >= dados!.hoje));
    const fim = dados.fds ? todos.findIndex((d) => d.data === dados!.fds!.data) : -1;
    if (fim >= primeiro) return todos.slice(Math.max(primeiro, fim - 4), fim + 1);
    return todos.slice(primeiro, primeiro + 5);
  });
  const subDoDomingo = (d: Domingo) => (d.qual === "ULTIMO" ? (d.alternativo ? "último domingo · sem ceia local" : "último domingo do mês") : qualDomingo(d.qual));
  const minuscula = (t: string) => (t ? t[0]!.toLowerCase() + t.slice(1) : t);
  const maiuscula = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t);
  const etiquetaFds = (f: Domingo) => {
    const sab = f.ceiaGeral!.sabado;
    return sab.slice(5, 7) === f.data.slice(5, 7) ? `${sab.slice(8, 10)} e ${dataBr(f.data, true)}` : `${dataBr(sab, true)} e ${dataBr(f.data, true)}`;
  };
  const nome = $derived(dados ? (dados.congregacao.ehSede ? "da Sede" : `de ${dados.congregacao.nome}`) : "");
  const hora = $derived(domingos[0] ? horaBr(domingos[0].hora) : "");
</script>

{#snippet fds()}
  {@const f = dados!.fds}
  {@const av = dados!.ceiaAvulsa}
  {#if av}
    <!-- a ceia geral noutra semana do mês (a regra noutro dia, r36-agenda): todas as igrejas vão, e a ceia local do último domingo continua -->
    <Cartao titulo="A próxima ceia geral">
      {#snippet direita()}<Etiq tom="ouro">{dataBr(av.sabado, true)}</Etiq>{/snippet}
      <ul class="lista">
        <Linha num={diaCurto(av.sabado)} tom="ouro" ouro alt={celular ? 48 : 52} titulo={`Ceia geral, ${minuscula(av.onde)}`}
          sub={`${dataBr(av.sabado, true)}, às ${horaBr(av.hora)} · todas as igrejas juntas`} />
      </ul>
      <p class="nota-cg">Não é a semana do último domingo: a ceia local do último domingo do mês continua.</p>
    </Cartao>
  {/if}
  {#if f && f.ceiaGeral}
    {@const cg = f.ceiaGeral}
    <Cartao titulo="O fim de semana da ceia geral">
      {#snippet direita()}<Etiq tom="ouro">{etiquetaFds(f)}</Etiq>{/snippet}
      <ul class="lista">
        <Linha num={diaCurto(cg.sabado)} tom="ouro" ouro alt={celular ? 48 : 52} titulo={`Ceia geral, ${minuscula(cg.onde)}`} sub={`${dataBr(cg.sabado, true)}, às ${horaBr(cg.hora)} · todas as igrejas juntas`} />
        {#if f.tarde}<Linha num="Dom" alt={celular ? 48 : 52} titulo={maiuscula(f.tarde.nome)} sub={`${dataBr(f.data, true)}, às ${horaBr(f.tarde.hora)} · como em todo último domingo`} />{/if}
        <Linha num="Dom" alt={celular ? 48 : 52} titulo={f.nome} sub={`${dataBr(f.data, true)}, às ${horaBr(f.hora)} · não há ceia local neste domingo`} />
      </ul>
    </Cartao>
  {:else if !av}
    <Cartao titulo="O fim de semana da ceia geral"><p class="vazio">Nenhuma ceia geral marcada nos próximos 3 meses.</p></Cartao>
  {/if}
{/snippet}
{#snippet proximos()}
  <Cartao titulo={celular ? `Os próximos domingos · ${hora}` : `Os próximos domingos · culto das ${hora}`}>
    {#snippet direita()}<Etiq tom="azul">veio da Geral</Etiq>{/snippet}
    {#if !domingos.length}<p class="vazio">A Secretaria Geral ainda não mandou a agenda padrão.</p>
    {:else}
      <ul class="lista">
        {#each domingos as d (d.data)}
          <Linha num={d.data.slice(8, 10)} tom={d.alternativo ? "ouro" : "verde"} sel={d.alternativo} alt={celular ? 42 : 46} titulo={d.nome} sub={subDoDomingo(d)} />
        {/each}
      </ul>
    {/if}
  </Cartao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={5} />
{:else}
  <div class="doms" class:celular>
    {#if celular}
      {@render fds()}
      {@render proximos()}
      <!-- #163: "como aparece no site", como no notebook -->
      {#if dados.site && dados.congregacao.site}<SiteVista endereco={dados.congregacao.site} texto={dados.site} />{/if}
    {:else}
      <Cabecalho titulo={`Os domingos ${nome}`} sub={`o tipo de cada domingo vem da agenda padrão da Geral · ${dataBr(dados.hoje)}`} />
      <div class="dois">
        <div class="col">
          {@render fds()}
          {#if dados.site && dados.congregacao.site}<SiteVista endereco={dados.congregacao.site} texto={dados.site} />{/if}
        </div>
        <div class="col">{@render proximos()}</div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .doms { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .nota-cg { margin: 8px 0 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .vazio { margin: 0; font-size: 13px; color: var(--sv-suave); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
