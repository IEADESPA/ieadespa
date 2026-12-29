<!-- OS DOMINGOS DO MÊS (rodada 35, r35AgGeral, aprovada; a ceia geral no sábado da r36): a Geral monta o tipo do culto de cada domingo, na Sede e nas
     congregações, com a regra do último domingo (o 5º quando o mês tem 5, o 4º quando tem 4; à noite a ceia local e à tarde a reunião do Ministério);
     as ceias gerais marcadas e como fica nos próximos meses, nas congregações. Guarda no rascunho da agenda (vai junto com "Mandar"). Só a Geral.
     PARA CONFERIR (fora do desenho): o lápis abre os nomes daquele domingo ali mesmo, na linha.
     No celular, pela regra dele de 11/12 (#163): "Como fica nos próximos meses" vem também, um mês embaixo do outro, e o nome do domingo quebra em
     vez de cortar com "…". -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Linha from "../partes/Linha.svelte";
  import Mais from "../partes/Mais.svelte";
  import Lapis from "../partes/Lapis.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { ir, voltar } from "../estado.svelte";
  import { QUAIS, horaBr, dataBr, rotuloQual, diaCurto, noDiaEData, type AgendaPadrao, type Domingo, type Qual } from "../agenda";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  type TipoEditado = { sede: string; cong: string; tardeHora: string; tardeNome: string };
  let dados = $state<AgendaPadrao | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let doms = $state<Record<Qual, TipoEditado>>(vazio());
  let aberto = $state<Qual | null>(null);
  function vazio(): Record<Qual, TipoEditado> {
    return Object.fromEntries(QUAIS.map((q) => [q, { sede: "", cong: "", tardeHora: "", tardeNome: "" }])) as Record<Qual, TipoEditado>;
  }
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<AgendaPadrao>("/estrutura-agenda/padrao", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      dados = r.dados;
      const novo = vazio();
      for (const q of QUAIS) {
        const x = r.dados.domingos[q];
        if (x) novo[q] = { sede: x.sede, cong: x.cong, tardeHora: x.tardeHora ?? "", tardeNome: x.tardeNome ?? "" };
      }
      doms = novo;
    })();
    return () => ctl.abort();
  });

  const mudou = $derived.by(() => {
    if (!dados) return false;
    return QUAIS.some((q) => {
      const a = dados!.domingos[q];
      const b = doms[q];
      return (a?.sede ?? "") !== b.sede.trim() || (a?.cong ?? "") !== b.cong.trim() || (a?.tardeHora ?? "") !== b.tardeHora || (a?.tardeNome ?? "") !== b.tardeNome.trim();
    });
  });
  const tituloDe = (q: Qual) => {
    const x = doms[q];
    if (!x.cong && !x.sede) return "ainda sem o tipo";
    return x.sede === x.cong ? x.cong : celular ? `${x.cong} · Sede: ${x.sede}` : `${x.cong} · na Sede, ${x.sede}`;
  };
  const subDe = (q: Qual) => {
    const x = doms[q];
    if (q === "4") return "só quando o mês tem 5 domingos";
    if (q === "ULTIMO" && x.tardeHora && x.tardeNome) return `e à tarde, às ${horaBr(x.tardeHora)}, ${comArtigo(x.tardeNome)}`;
    return x.sede === x.cong ? "na Sede e nas congregações" : "nas congregações";
  };
  const horaDomingo = $derived(horaBr(dados?.semana.find((c) => c.porDomingo)?.hora ?? "18:00"));
  const anoCeias = $derived(dados?.ceias.length && dados.ceias.every((c) => c.sabado.slice(0, 4) === dados!.ceias[0]!.sabado.slice(0, 4)) ? ` de ${dados.ceias[0]!.sabado.slice(0, 4)}` : "");
  // "reunião do Ministério" → "a reunião do Ministério" (o nome que já vem com o artigo fica como está)
  const comArtigo = (t: string) => (/^(o|a|os|as) /i.test(t) ? t : `${/^(reuni|ceia|santa|escola|vig|consagra|oração|ora)/i.test(t) ? "a" : "o"} ${t}`);
  const curtoMinisterio = (t: string) => t.replace(/^reuni[aã]o d[oa] /i, "").replace(/^./, (c) => c.toUpperCase());

  let gravando = $state(false);
  let falha = $state("");
  async function guardar() {
    if (!mudou || gravando) return;
    falha = "";
    const lista = QUAIS.filter((q) => doms[q].sede.trim() || doms[q].cong.trim()).map((q) => ({
      qual: q, sede: doms[q].sede, cong: doms[q].cong,
      ...(q === "ULTIMO" && (doms[q].tardeHora || doms[q].tardeNome.trim()) ? { tardeHora: doms[q].tardeHora, tardeNome: doms[q].tardeNome } : {})
    }));
    gravando = true;
    const r = await pedir("/estrutura-agenda/domingos", { metodo: "POST", corpo: { domingos: lista } });
    gravando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    aberto = null;
    ponte().avisar("Guardado no rascunho da agenda. Vai junto quando a Geral tocar em “Mandar”.", "sucesso");
    tentativa += 1;
  }
</script>

{#snippet edicao(q: Qual)}
  {@const x = doms[q]}
  <li class="edita">
    <div class="par">
      <CampoCaixa rotulo="Na Sede" para={`dg-sede-${q}`}><input id={`dg-sede-${q}`} type="text" maxlength="80" autocomplete="off" value={x.sede} oninput={(e) => (x.sede = e.currentTarget.value)} /></CampoCaixa>
      <CampoCaixa rotulo="Nas congregações" para={`dg-cong-${q}`}><input id={`dg-cong-${q}`} type="text" maxlength="80" autocomplete="off" value={x.cong} oninput={(e) => (x.cong = e.currentTarget.value)} /></CampoCaixa>
    </div>
    {#if q === "ULTIMO"}
      <div class="par">
        <CampoCaixa rotulo="À tarde, a hora" para="dg-th" icone="relogio"><input id="dg-th" type="time" step="300" value={x.tardeHora} oninput={(e) => (x.tardeHora = e.currentTarget.value)} /></CampoCaixa>
        <CampoCaixa rotulo="À tarde, o quê" para="dg-tn"><input id="dg-tn" type="text" maxlength="80" autocomplete="off" value={x.tardeNome} oninput={(e) => (x.tardeNome = e.currentTarget.value)} /></CampoCaixa>
      </div>
    {/if}
    <div><Botao tipo="texto" onclick={() => (aberto = null)}>Fechar</Botao></div>
  </li>
{/snippet}

{#snippet tabela()}
  <ul class="lista">
    {#each QUAIS as q (q)}
      <Linha num={rotuloQual(q)} tom={q === "ULTIMO" ? "ouro" : "verde"} alt={celular ? 42 : 46} sel={!celular && q === "ULTIMO" && aberto !== q} quebra={celular} titulo={tituloDe(q)} sub={subDe(q)}
        onabrir={celular ? () => (aberto = aberto === q ? null : q) : undefined} rotulo={`Mudar o ${rotuloQual(q).toLowerCase()} domingo`}>
        {#snippet direita()}{#if !celular}<Lapis rotulo={`Mudar o ${rotuloQual(q).toLowerCase()} domingo`} onclick={() => (aberto = aberto === q ? null : q)} />{/if}{/snippet}
      </Linha>
      {#if aberto === q}{@render edicao(q)}{/if}
    {/each}
  </ul>
{/snippet}

{#snippet ceias()}
  <Cartao titulo={`Ceias gerais${anoCeias}`}>
    {#snippet direita()}<Mais onclick={() => ir({ tela: "ceias" })}>{celular ? "Marcar ›" : "+ Marcar data"}</Mais>{/snippet}
    {#if dados!.ceias.length}
      <div class="chips">{#each dados!.ceias.slice(0, 4) as c (c.ceiaId)}<Etiq tom="ouro">{`${diaCurto(c.sabado).toLowerCase()}. ${dataBr(c.sabado, true)}`}</Etiq>{/each}</div>
      <p class="nota">{dados!.ceias.every((c) => c.domingo) ? "No domingo seguinte, a ceia local sai sozinha da agenda de cada igreja."
        : "No último domingo logo depois de cada uma, a ceia local sai sozinha da agenda de cada igreja; noutra semana do mês, ela continua."}</p>
    {:else}<p class="nota">Nenhuma ceia geral marcada. A ceia geral é no sábado antes do último domingo; no domingo seguinte não há ceia local.</p>{/if}
  </Cartao>
{/snippet}

{#snippet mes(m: { mes: string; domingos: readonly Domingo[] })}
  <div class="mes">
    <strong class="mes-tit">{m.mes}</strong>
    {#each m.domingos as d (d.data)}
      <div class="dia">
        <strong class:ouro={d.alternativo}>{d.data.slice(8, 10)}</strong>
        <span>
          {#if d.alternativo}<b class="ouro">Culto local</b><small>{`ceia geral ${d.ceiaGeral ? noDiaEData(d.ceiaGeral.sabado) : ""}`}</small>
          {:else if d.qual === "ULTIMO"}<b>{d.nome.replace(/ \(a ceia local\)$/, "")}</b><small>{`último domingo${d.tarde ? ` · ${horaBr(d.tarde.hora)}, ${curtoMinisterio(d.tarde.nome)}` : ""}`}</small>
          {:else}{d.nome}{/if}
        </span>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet comoFica()}
  <Cartao titulo="Como fica nos próximos meses">
    {#snippet direita()}<Etiq tom="verde">nas congregações</Etiq>{/snippet}
    <div class="meses">{#each dados!.comoFica as m (m.mes)}{@render mes(m)}{/each}</div>
  </Cartao>
{/snippet}

{#if erro && !dados}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  <div class="doms" class:celular>
    {#if celular}
      <Cartao titulo={`O culto das ${horaDomingo}, domingo a domingo`}>{@render tabela()}</Cartao>
      <p class="nota">O último é o 5º quando o mês tem 5, e o 4º quando tem 4.</p>
      {@render ceias()}
      {@render comoFica()}
      {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
      <Botao tipo="ouro" icone="check" tam="grande" largo ocupado={gravando} desligado={!mudou} onclick={() => void guardar()}>Guardar no rascunho</Botao>
    {:else}
      <Cabecalho titulo={`Os domingos do mês: o tipo do culto das ${horaDomingo}`} sub={`com a regra do último domingo e as ceias gerais · ${dataBr(dados.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "agenda" })}>Voltar à agenda</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <div class="col">
          <Cartao titulo={`O culto das ${horaDomingo}: o tipo de cada domingo`}>
            {#snippet direita()}<Etiq tom="ouro">o último é regra</Etiq>{/snippet}
            {@render tabela()}
            <p class="nota">O último domingo é uma regra, não um número: é o 5º quando o mês tem 5 domingos e o 4º quando tem 4. O 4º com tipo próprio só existe nos meses de 5.</p>
          </Cartao>
          {@render ceias()}
        </div>
        <div class="col">
          {@render comoFica()}
          {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
          <Botao tipo="ouro" icone="check" largo ocupado={gravando} desligado={!mudou} onclick={() => void guardar()}>Guardar no rascunho da agenda</Botao>
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .doms { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .edita { list-style: none; display: flex; flex-direction: column; gap: 8px; padding: 8px 0 4px; border-top: 1px solid var(--sv-linha); }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .chips { display: flex; gap: 6px; flex-wrap: wrap; padding-top: 2px; }
  .meses { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; padding-top: 4px; }
  .celular .meses { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .mes { display: flex; flex-direction: column; min-width: 0; }
  .mes-tit { font-size: 13px; color: var(--sv-titulo); padding-bottom: 4px; }
  .dia { display: flex; gap: 8px; align-items: baseline; padding: 5px 0; }
  .dia + .dia { border-top: 1px solid var(--sv-linha); }
  .dia > strong { width: 22px; flex: none; font-size: 13px; color: #15803D; }
  .dia > strong.ouro { color: #8A5A00; }
  .dia span { min-width: 0; font-size: 12.5px; line-height: 1.3; color: var(--sv-texto); }
  .dia b { color: var(--sv-titulo); }
  .dia b.ouro { color: #8A5A00; }
  .dia small { display: block; font-size: 11px; color: var(--sv-suave); }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
