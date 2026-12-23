<!-- A AGENDA PADRÃO (rodada 34, r34Padrao, aprovada; o cartão dos domingos com o último domingo da r35): a Geral monta a semana de todas as igrejas
     (cada culto diz para quem é: todas, só a Sede ou só as congregações) e o tipo de cada domingo, num rascunho, e manda; cada igreja recebe só os cultos
     dela, a partir do domingo que vem. O aviso dourado diz o que o rascunho muda, em frases. Só a Geral.
     PARA CONFERIR (fora do desenho): o lápis e o "+ Culto no padrão" abrem o formulário do culto dentro do próprio cartão.
     No celular, pela regra dele de 11/12 (#163, portão do PR #190): também "O que vai acontecer" e, sem nada a mandar, quando a agenda foi mandada. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Linha from "../partes/Linha.svelte";
  import Mais from "../partes/Mais.svelte";
  import Lapis from "../partes/Lapis.svelte";
  import Vai from "../../comum/Vai.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import Escolhas from "../partes/Escolhas.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { ir } from "../estado.svelte";
  import { DIAS, QUAIS, horaBr, dataBr, rotuloQual, type AgendaPadrao, type CultoPadrao, type Mudanca, type ParaQuem } from "../agenda";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let dados = $state<AgendaPadrao | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<AgendaPadrao>("/estrutura-agenda/padrao", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) dados = r.dados;
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });
  const recarregar = () => (tentativa += 1);

  const QUEM: Record<ParaQuem, { longo: string; curto: string; tom: "azul" | "roxo" | "verde" }> = {
    TODAS: { longo: "Todas", curto: "Todas", tom: "azul" }, SEDE: { longo: "Só a Sede", curto: "Sede", tom: "roxo" }, CONG: { longo: "Só as congregações", curto: "Congreg.", tom: "verde" }
  };
  const subDaLinha = (c: CultoPadrao & { mudanca: Mudanca | null }): string => {
    const m = c.mudanca;
    if (m) {
      if (m.tipo === "ENTRA") return celular ? "entra no rascunho" : "culto novo · no rascunho";
      return m.era ? (celular ? `era ${m.era}` : `era ${m.era} · mudança no rascunho`) : "mudança no rascunho";
    }
    if (c.porDomingo) return celular ? "o tipo muda" : "o tipo muda a cada domingo do mês";
    return "";
  };
  const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);
  // quem só vê depois de "Mandar": a Sede (se o rascunho só mexe nos cultos dela), as congregações, ou as igrejas
  const quemVe = $derived.by(() => {
    if (!dados) return "";
    const quem = new Set<string>();
    for (const m of dados.mudancas) {
      if (m.qual || !m.chave) { quem.add("TODAS"); continue; }
      const c = dados.semana.find((x) => x.chave === m.chave);
      quem.add(c ? c.paraQuem : /só da Sede/.test(m.texto) ? "SEDE" : /só das congregações/.test(m.texto) ? "CONG" : "TODAS");
    }
    return quem.size === 1 && quem.has("SEDE") ? "A Sede só vê" : quem.size === 1 && quem.has("CONG") ? "As congregações só veem" : "As igrejas só veem";
  });
  const textoMudancas = $derived(dados ? dados.mudancas.map((m) => m.texto).join("; ") : "");
  // #163 (o notebook é o padrão): no celular, o "e mais N" abre todas as mudanças do rascunho (o culto que sai e os domingos só aparecem aqui)
  let verTodas = $state(false);
  const horaDomingo = $derived(horaBr(dados?.semana.find((c) => c.porDomingo)?.hora ?? "18:00"));
  const n = $derived(dados?.igrejas.congregacoes ?? 0);
  const paraQuem = $derived(dados?.igrejas.sede ? `a Sede e as ${n} congregações` : `as ${n} congregações`);
  const podeMandar = $derived(!!dados?.rascunho && dados.mudancas.length > 0);
  const vai = $derived(dados ? [
    { icone: "envelope", forte: `${paraQuem[0]!.toUpperCase()}${paraQuem.slice(1)} recebem a agenda,`, texto: `cada uma só com os cultos dela. Vale a partir de domingo, ${dataBr(dados.valeDesde, true)}.` },
    { icone: "calendario", texto: "O site de cada igreja mostra o tipo de cada domingo sozinho." },
    { icone: "check", texto: "As mudanças aceitas e os cultos acrescentados continuam." }
  ] : []);

  // o formulário do culto (o lápis ou o "+ Culto no padrão")
  type Form = { chave: string | null; dia: number | null; hora: string; nome: string; paraQuem: ParaQuem; porDomingo: boolean };
  let form = $state<Form | null>(null);
  let gravando = $state(false);
  let falha = $state("");
  const abrirForm = (c: CultoPadrao | null) => {
    falha = "";
    form = c ? { chave: c.chave, dia: c.dia, hora: c.hora, nome: c.nome, paraQuem: c.paraQuem, porDomingo: c.porDomingo } : { chave: null, dia: null, hora: "", nome: "", paraQuem: "TODAS", porDomingo: false };
  };
  async function guardarCulto() {
    if (!form || gravando) return;
    falha = "";
    gravando = true;
    const corpo = { ...(form.chave ? { chave: form.chave } : {}), dia: form.dia, hora: form.hora, nome: form.nome, paraQuem: form.paraQuem, porDomingo: form.dia === 0 && form.porDomingo };
    const r = await pedir("/estrutura-agenda/cultos", { metodo: "POST", corpo });
    gravando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    form = null;
    ponte().avisar("Guardado no rascunho. As igrejas só veem depois de “Mandar”.", "sucesso");
    recarregar();
  }
  async function tirarCulto() {
    if (!form?.chave || gravando) return;
    if (!window.confirm(`Tirar "${form.nome}" do padrão? Sai do rascunho; as igrejas só veem depois de “Mandar”.`)) return;
    gravando = true;
    const r = await pedir("/estrutura-agenda/tirar-culto", { metodo: "POST", corpo: { chave: form.chave } });
    gravando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    form = null;
    recarregar();
  }
  let mandando = $state(false);
  async function mandar() {
    if (!dados || !podeMandar || mandando) return;
    if (!window.confirm(`Mandar a agenda para ${paraQuem}? Vale a partir de domingo, ${dataBr(dados.valeDesde, true)}.`)) return;
    mandando = true;
    const r = await pedir<{ valeDesde: string }>("/estrutura-agenda/mandar", { metodo: "POST" });
    mandando = false;
    if (!r.ok) { avisarFalha(r); return; }
    ponte().avisar(`Mandada. Vale a partir de domingo, ${dataBr(r.dados.valeDesde, true)}.`, "sucesso");
    recarregar();
  }
</script>

{#snippet formulario()}
  {#if form}
    {@const f = form}
    <div class="form" role="group" aria-label={f.chave ? "Mudar o culto do padrão" : "Culto novo no padrão"}>
      <strong class="form-tit">{f.chave ? "Mudar o culto do padrão" : "Culto novo no padrão"}</strong>
      <div class="par">
        <CampoCaixa rotulo="Dia" para="ap-dia" icone="calendario">
          <select id="ap-dia" value={f.dia ?? ""} onchange={(e) => (f.dia = e.currentTarget.value === "" ? null : Number(e.currentTarget.value))}>
            <option value="" disabled>Escolha</option>
            {#each DIAS as d, i (i)}<option value={i}>{d}</option>{/each}
          </select>
        </CampoCaixa>
        <CampoCaixa rotulo="Hora" para="ap-hora" icone="relogio"><input id="ap-hora" type="time" step="300" value={f.hora} oninput={(e) => (f.hora = e.currentTarget.value)} /></CampoCaixa>
      </div>
      <CampoCaixa rotulo="Nome do culto" para="ap-nome"><input id="ap-nome" type="text" maxlength="80" autocomplete="off" value={f.nome} oninput={(e) => (f.nome = e.currentTarget.value)} /></CampoCaixa>
      <div class="campo-esc"><span class="rot">Para quem</span>
        <Escolhas rotulo="Para quem" opcoes={[{ valor: "TODAS", rotulo: "Todas as igrejas" }, { valor: "SEDE", rotulo: "Só a Sede" }, { valor: "CONG", rotulo: "Só as congregações" }]}
          valor={f.paraQuem} onescolher={(v) => (f.paraQuem = v as ParaQuem)} />
      </div>
      {#if f.dia === 0}
        <label class="marca"><input type="checkbox" checked={f.porDomingo} onchange={(e) => (f.porDomingo = e.currentTarget.checked)} /> O tipo muda a cada domingo do mês (o culto dos domingos do mês)</label>
      {/if}
      {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
      <div class="form-bts">
        <Botao tipo="ouro" icone="check" tam="pequeno" ocupado={gravando} desligado={f.dia === null || !f.hora || !f.nome.trim()} onclick={() => void guardarCulto()}>Guardar no rascunho</Botao>
        {#if f.chave}<Botao tipo="perigo" tam="pequeno" desligado={gravando} onclick={() => void tirarCulto()}>Tirar do padrão</Botao>{/if}
        <Botao tipo="texto" onclick={() => (form = null)}>Cancelar</Botao>
      </div>
    </div>
  {/if}
{/snippet}

{#snippet semana()}
  {#if !dados!.semana.length}
    <p class="vazio">A agenda padrão ainda está vazia. Comece pelo “+ Culto{celular ? "" : " no padrão"}”.</p>
  {:else}
    <ul class="lista">
      {#each dados!.semana as c (c.chave)}
        <Linha icone="relogio" alt={celular ? 38 : 44} sel={!!c.mudanca} titulo={celular ? `${DIAS[c.dia]}, ${horaBr(c.hora)}` : `${DIAS[c.dia]}, ${horaBr(c.hora)} · ${c.nome}`}
          sub={celular ? [c.nome, subDaLinha(c)].filter(Boolean).join(" · ") : subDaLinha(c)} onabrir={celular ? () => abrirForm(c) : undefined} rotulo={`Mudar: ${DIAS[c.dia]}, ${horaBr(c.hora)}, ${c.nome}`}>
          {#snippet direita()}
            <Etiq tom={QUEM[c.paraQuem].tom}>{celular ? QUEM[c.paraQuem].curto : QUEM[c.paraQuem].longo}</Etiq>
            {#if !celular}<Lapis rotulo={`Mudar: ${DIAS[c.dia]}, ${horaBr(c.hora)}, ${c.nome}`} onclick={() => abrirForm(c)} />{/if}
          {/snippet}
        </Linha>
      {/each}
    </ul>
  {/if}
  {@render formulario()}
{/snippet}

{#snippet domingos()}
  {@const D = dados!.domingos}
  {#if celular}
    <ul class="lista">
      {#each QUAIS as q (q)}
        {@const x = D[q]}
        {#if x}<Linha num={rotuloQual(q)} tom={q === "ULTIMO" ? "ouro" : "verde"} alt={36} titulo={x.cong}
          sub={x.sede !== x.cong ? `na Sede: ${x.sede}` : q === "4" ? "só quando o mês tem 5 domingos" : q === "ULTIMO" && x.tardeHora && x.tardeNome ? `e à tarde, às ${horaBr(x.tardeHora)}, ${x.tardeNome}` : "na Sede e nas congregações"} />{/if}
      {/each}
    </ul>
  {:else}
    <div class="tab-dom">
      <div class="cab"><span>Domingo</span><span>Na Sede</span><span>Nas congregações</span></div>
      {#each QUAIS as q (q)}
        {@const x = D[q]}
        {#if x}
          <div class="lin">
            <strong>{q === "ULTIMO" ? "Último" : `${rotuloQual(q)} dom.`}</strong>
            <span>{x.sede}{#if x.sede !== x.cong}<em> · diferente</em>{/if}</span>
            <span>{x.cong}</span>
          </div>
        {/if}
      {/each}
      {#if !Object.keys(D).length}<p class="vazio">Os tipos dos domingos ainda não foram montados.</p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet naoMandar()}
  <p class="nota centro">{dados!.ultimaMandada ? `A agenda que vale foi mandada em ${dataBr(dados!.ultimaMandada.mandadaEm)}. Mude alguma coisa para mandar de novo.` : "Monte a semana e os domingos; depois, “Mandar”."}</p>
{/snippet}

{#if erro && !dados}
  <Estado tipo="erro" texto={erro} ontentar={recarregar} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  <div class="padrao" class:celular>
    {#if !celular}
      <Cabecalho titulo="A agenda padrão: a semana e os domingos" sub={`a Geral monta e manda · cada igreja recebe só os cultos dela · ${dataBr(dados.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="bandeja" onclick={() => ir({ tela: "pedidosAgenda", pedidoId: null })}>Pedidos de mudança · {dados!.pedidos}</Botao>{/snippet}
      </Cabecalho>
    {/if}
    {#if dados.rascunho && dados.mudancas.length}
      <div class="rasc" role="status"><Icone nome="alerta" tam={17} traco={2} />
        {#if celular && verTodas}
          <div><strong>Rascunho com {dados.mudancas.length} {plural(dados.mudancas.length, "mudança, ainda não mandada", "mudanças, ainda não mandadas")}:</strong>
            <ul class="mud">{#each dados.mudancas as m, i (i)}<li>{m.texto}</li>{/each}</ul>{quemVe} depois de “Mandar”.</div>
        {:else if celular}<span><strong>Rascunho:</strong> {dados.mudancas[0]!.texto}{#if dados.mudancas.length > 1}{" "}<button type="button" class="mais-mud"
          onclick={() => (verTodas = true)}>e mais {dados.mudancas.length - 1} ›</button>{/if}.</span>
        {:else}<span><strong>Rascunho com {dados.mudancas.length} {plural(dados.mudancas.length, "mudança, ainda não mandada", "mudanças, ainda não mandadas")}:</strong> {textoMudancas}. {quemVe} depois de “Mandar”.</span>{/if}
      </div>
    {/if}
    {#if celular}
      <Cartao titulo="A semana">{#snippet direita()}<Mais onclick={() => abrirForm(null)}>+ Culto</Mais>{/snippet}{@render semana()}</Cartao>
      <Cartao titulo={`Os domingos do mês · ${horaDomingo}`}>{#snippet direita()}<Mais onclick={() => ir({ tela: "agendaDomingos" })}>Mudar ›</Mais>{/snippet}{@render domingos()}</Cartao>
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
      <Botao tipo="ouro" icone="envelope" tam="grande" largo ocupado={mandando} desligado={!podeMandar} onclick={() => void mandar()}>Mandar a agenda</Botao>
      {#if !podeMandar}{@render naoMandar()}{/if}
      <Mais onclick={() => ir({ tela: "pedidosAgenda", pedidoId: null })}>{`Pedidos de mudança · ${dados.pedidos} ›`}</Mais>
    {:else}
      <div class="dois">
        <Cartao titulo="A semana de todas as igrejas">
          {#snippet direita()}<Mais onclick={() => abrirForm(null)}>+ Culto no padrão</Mais>{/snippet}
          <div class="legenda"><Etiq tom="azul">Todas</Etiq><Etiq tom="roxo">Só a Sede</Etiq><Etiq tom="verde">Só as congregações</Etiq></div>
          {@render semana()}
          <p class="nota">Em cada culto, para quem ele é: todas as igrejas, só a Sede ou só as congregações. Tocar no lápis muda o dia, a hora, o nome ou para quem.</p>
        </Cartao>
        <div class="col">
          <Cartao titulo={`Os domingos do mês · culto das ${horaDomingo}`}>{#snippet direita()}<Mais onclick={() => ir({ tela: "agendaDomingos" })}>Mudar ›</Mais>{/snippet}{@render domingos()}</Cartao>
          <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
          <Botao tipo="ouro" icone="envelope" largo ocupado={mandando} desligado={!podeMandar} onclick={() => void mandar()}>{`Mandar para ${paraQuem}`}</Botao>
          {#if !podeMandar}{@render naoMandar()}{/if}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .padrao { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .legenda { display: flex; gap: 6px; flex-wrap: wrap; padding: 2px 0 6px; }
  .nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .nota.centro { text-align: center; }
  .vazio { margin: 0; font-size: 13px; color: var(--sv-suave); }
  .rasc { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: #FFF8E1; border: 1px solid #F2D27A; font-size: 13px; line-height: 1.4; color: var(--sv-texto); }
  .rasc :global(svg) { flex: none; color: #7A5800; }
  .rasc strong { color: var(--sv-titulo); }
  .mais-mud { font: inherit; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; padding: 2px 0; cursor: pointer; }
  .mais-mud:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 4px; }
  .mud { margin: 4px 0 6px; padding-left: 18px; display: flex; flex-direction: column; gap: 3px; }
  .tab-dom .cab, .tab-dom .lin { display: grid; grid-template-columns: 74px minmax(0, 1fr) minmax(0, 1fr); gap: 10px; align-items: center; }
  .tab-dom .cab { font-size: 11.5px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--sv-suave); padding-bottom: 4px; }
  .tab-dom .lin { min-height: 36px; border-top: 1px solid var(--sv-linha); }
  .tab-dom .lin strong { font-size: 13px; color: var(--sv-titulo); }
  .tab-dom .lin span { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tab-dom em { font-style: normal; font-size: 11px; font-weight: 700; color: #6D28D9; }
  .form { display: flex; flex-direction: column; gap: 10px; margin-top: 8px; padding: 12px; border: 2px solid #FFB800; border-radius: 12px; background: #FFFDF5; }
  .form-tit { font-size: 13.5px; color: var(--sv-titulo); }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .campo-esc { display: flex; flex-direction: column; gap: 4px; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .marca { display: flex; gap: 8px; align-items: center; font-size: 13px; color: var(--sv-texto); }
  .marca input { width: 18px; height: 18px; accent-color: #15803D; }
  .form-bts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
