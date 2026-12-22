<!-- A VIRADA DO ANO DA GERAL (r33-posse "virada", aprovada em 25/11/2026): "A virada para 2027: dirigentes e pastores de área" — só o executivo, renovado
     pela Geral. Os números (os dirigentes e os pastores de área que continuam, os para pôr o novo, os dias até a virada); as pílulas Dirigentes · N /
     Pastores de área · N; os dirigentes de cada área (as pílulas das áreas, até cinco e o "…") com a marca de quem continua ("continua em 2027") e, para
     quem não continua ("não continua · sai em 31/12"), o "Pôr o novo ›" (o cargo do ano que vem, a partir de 01/01); "O que vai acontecer" e "Mandar os
     N termos de 2027 (D dirigentes e P pastores)". A marca fica guardada no servidor (a Geral pode montar a virada em mais de um dia) até o termo do
     ano que vem sair; depois, a linha diz "termo mandado" ou "termo aceito". No celular: as pílulas, três números, a lista da área e o botão (as
     pílulas das áreas também, para trocar de área: o desenho mostra só a Área 2). Pela regra dele de 11/12 (#163, portão do PR #190), também no
     celular o 4º número (os dias até a virada, numa faixa embaixo dos três) e "O que vai acontecer", antes do botão. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import LinhaMarca from "../partes/LinhaMarca.svelte";
  import Mais from "../partes/Mais.svelte";
  import Vai from "../../comum/Vai.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr, numero, plural } from "../../comum/formato";
  import { ir } from "../estado.svelte";
  import type { GrupoDaVirada, LinhaDaVirada, Virada, ViradaMandada } from "../tipos";

  interface Props { celular: boolean; onnome?: (nome: string) => void }
  let { celular, onnome }: Props = $props();

  let dados = $state<Virada | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  // a primeira leitura mostra o "carregando"; as outras (depois de marcar ou de mandar) trocam os dados sem piscar a tela
  async function ler(sinal?: AbortSignal) {
    const r = await pedir<Virada>("/estrutura/virada", sinal ? { sinal } : {});
    if (sinal?.aborted) return;
    if (r.ok) { dados = r.dados; erro = ""; }
    else { if (!dados) erro = r.mensagem; avisarFalha(r); }
  }
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    void ler(ctl.signal);
    return () => ctl.abort();
  });
  $effect(() => { if (dados) onnome?.(`A virada para ${dados.ano}`); });

  // ---------- as pílulas: os dirigentes (por área) ou os pastores de área ----------
  type Aba = "dirigentes" | "pastores";
  let aba = $state<Aba>("dirigentes");
  const chaveDa = (a: { id: number | null }) => (a.id === null ? "sem" : String(a.id));
  let escolhida = $state<string | null>(null);
  // sem escolha: a primeira área com alguém para pôr o novo (no desenho, a Área 2 com a Bela Vista); senão, a primeira
  const areaVista = $derived.by(() => {
    if (!dados || !dados.areas.length) return null;
    const achada = escolhida === null ? undefined : dados.areas.find((a) => chaveDa(a) === escolhida);
    return achada ?? dados.areas.find((a) => a.linhas.some((l) => l.estado === "NAO_CONTINUA" || l.estado === "SEM_NINGUEM")) ?? dados.areas[0] ?? null;
  });
  const VISIVEIS = 5;
  let todasAsAreas = $state(false);
  const pilulasDasAreas = $derived.by(() => {
    if (!dados) return [];
    const lista = dados.areas;
    if (todasAsAreas || lista.length <= VISIVEIS) return lista;
    const primeiras = lista.slice(0, VISIVEIS);
    // a área escolhida fica à vista mesmo depois da quinta
    return areaVista && !primeiras.includes(areaVista) ? [...primeiras.slice(0, VISIVEIS - 1), areaVista] : primeiras;
  });

  const grupo = $derived.by((): (GrupoDaVirada & { titulo: string }) | null => {
    if (!dados) return null;
    if (aba === "pastores") return { ...dados.pastores, titulo: celular ? "Pastores de área" : `Os pastores de área de ${dados.deAno}` };
    const a = areaVista;
    return a ? { ...a, titulo: celular ? `${a.nome} · dirigentes` : `${a.nome} · os dirigentes de ${dados.deAno}` } : null;
  });

  // ---------- a marca de quem continua ----------
  let marcando = $state<number | null>(null);
  async function marcar(l: LinhaDaVirada, continua: boolean) {
    if (!l.podeMarcar || l.mandatoId === null || marcando !== null || mandando) return;
    marcando = l.mandatoId;
    const r = await pedir<{ continua: boolean }>(`/estrutura/virada/${l.mandatoId}`, { metodo: "POST", corpo: { continua } });
    if (!r.ok) avisarFalha(r);
    await ler();
    marcando = null;
  }

  // ---------- Mandar os N termos ----------
  let mandando = $state(false);
  const aMandar = $derived(dados ? dados.numeros.aMandar : { total: 0, dirigentes: 0, pastores: 0 });
  const quantos = $derived.by(() => {
    const partes: string[] = [];
    if (aMandar.dirigentes) partes.push(`${numero(aMandar.dirigentes)} ${plural(aMandar.dirigentes, "dirigente", "dirigentes")}`);
    if (aMandar.pastores) partes.push(`${numero(aMandar.pastores)} ${plural(aMandar.pastores, "pastor", "pastores")}`);
    return partes.join(" e ");
  });
  const textoDoBotao = $derived(!dados ? "" : aMandar.total === 1 ? `Mandar o termo de ${dados.ano}` : `Mandar os ${numero(aMandar.total)} termos de ${dados.ano}`);
  async function mandar() {
    if (!dados || !aMandar.total || mandando) return;
    const ids = [...dados.areas.flatMap((a) => a.linhas), ...dados.pastores.linhas].filter((l) => l.estado === "A_MANDAR" && l.mandatoId !== null).map((l) => l.mandatoId as number);
    if (!window.confirm(`${textoDoBotao} (${quantos})? Cada um recebe o termo de ${dados.ano} no celular.`)) return;
    mandando = true;
    const r = await pedir<ViradaMandada>("/estrutura/virada", { metodo: "POST", corpo: { ano: dados.ano, mandatos: ids } });
    if (r.ok) ponte().avisar(r.dados.mandados === 1 ? `O termo de ${r.dados.ano} foi mandado.` : `Os ${numero(r.dados.mandados)} termos de ${r.dados.ano} foram mandados.`, "sucesso");
    else avisarFalha(r);
    await ler();
    mandando = false;
  }
  const algumMandado = $derived(!!dados && [...dados.areas.flatMap((a) => a.linhas), ...dados.pastores.linhas].some((l) => l.estado === "MANDADO"));

  const numeros = $derived.by(() => {
    if (!dados) return [];
    const n = dados.numeros;
    const lista: { v: string; rotulo: string; ouro: boolean; faixa?: boolean }[] = [
      { v: `${numero(n.dirigentes.continuam)} de ${numero(n.dirigentes.total)}`, rotulo: celular ? "dirigentes" : "dirigentes continuam", ouro: false },
      { v: `${numero(n.pastores.continuam)} de ${numero(n.pastores.total)}`, rotulo: celular ? "pastores" : "pastores de área continuam", ouro: false },
      { v: numero(n.paraPor), rotulo: celular ? "para pôr" : "para pôr o novo", ouro: !celular && n.paraPor > 0 }
    ];
    return [...lista, { v: numero(n.dias), rotulo: plural(n.dias, "dia até a virada", "dias até a virada"), ouro: false, faixa: celular }];
  });
</script>

{#snippet pilulas()}
  {#if dados}
    <div class="filtro" role="group" aria-label="Quem renovar">
      <button type="button" class:on={aba === "dirigentes"} aria-pressed={aba === "dirigentes"} onclick={() => (aba = "dirigentes")}>Dirigentes · {numero(dados.numeros.dirigentes.total)}</button>
      <button type="button" class:on={aba === "pastores"} aria-pressed={aba === "pastores"} onclick={() => (aba = "pastores")}>Pastores de área · {numero(dados.numeros.pastores.total)}</button>
    </div>
  {/if}
{/snippet}

{#snippet lista(g: GrupoDaVirada & { titulo: string })}
  <Cartao titulo={g.titulo} pad="justo">
    {#snippet direita()}<Etiq tom={g.continuam < g.total ? "ouro" : "verde"}>{celular ? `${g.continuam} de ${g.total}` : `${g.continuam} de ${g.total} continuam`}</Etiq>{/snippet}
    <ul class="linhas">
      {#each g.linhas as l (l.chave)}
        <LinhaMarca tom="verde" titulo={l.titulo} sub={l.sub} marcada={l.marcada} desligada={!l.podeMarcar || marcando === l.mandatoId || mandando} alt={celular ? 42 : 40}
          onmudar={(v) => void marcar(l, v)}>
          {#snippet fim()}{#if l.porONovo}{@const alvo = l.porONovo}<Mais onclick={() => ir({ tela: "preencher", alvo })}>Pôr o novo ›</Mais>{/if}{/snippet}
        </LinhaMarca>
      {/each}
    </ul>
    {#if !g.linhas.length}<p class="vazio">Nenhum lugar aqui.</p>{/if}
  </Cartao>
{/snippet}

{#snippet areas()}
  {#if aba === "dirigentes" && dados && dados.areas.length > 1}
    <div class="filtro" role="group" aria-label="A área">
      {#each pilulasDasAreas as a (chaveDa(a))}
        <button type="button" class:on={a === areaVista} aria-pressed={a === areaVista} onclick={() => (escolhida = chaveDa(a))}>{a.nome}</button>
      {/each}
      {#if !todasAsAreas && dados.areas.length > VISIVEIS}<button type="button" aria-label="Todas as áreas" onclick={() => (todasAsAreas = true)}>…</button>{/if}
    </div>
  {/if}
{/snippet}

{#snippet botao()}
  {#if dados}
    {#if aMandar.total}
      <div class="envio">
        <Botao tipo="ouro" icone="envelope" tam={celular ? "grande" : "normal"} largo ocupado={mandando} desligado={marcando !== null} onclick={() => void mandar()}>
          {celular ? textoDoBotao : `${textoDoBotao} (${quantos})`}
        </Botao>
      </div>
    {:else}
      <p class="nota">{algumMandado ? `Os termos de ${dados.ano} de quem continua já foram mandados.` : `Marque quem continua para mandar os termos de ${dados.ano}.`}</p>
    {/if}
  {/if}
{/snippet}

{#snippet vai(d: Virada)}
  <Cartao titulo="O que vai acontecer">
    <Vai itens={[
      { icone: "celular", texto: `Cada um que continua recebe o termo de ${d.ano}, com as 3 partes, e aceita no celular ou no balcão.` },
      { icone: "chave", texto: `O Presidente confirma os termos de ${d.ano} numa lista, de uma vez.` },
      { icone: "relogio", texto: "Quem não continua perde o cargo e o acesso em 31/12, às 23h59. O novo, a Geral ou o pastor de área põe." },
      { icone: "maleta", forte: "A diretoria de cada congregação não entra aqui:", texto: "em janeiro, o dirigente ou a Geral cadastra a de cada uma." }
    ]} />
  </Cartao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  {@const d = dados}
  <div class="virada" class:celular>
    {#if !celular}
      <Cabecalho titulo={`A virada para ${d.ano}: dirigentes e pastores de área`}
        sub={`só o executivo, renovado pela Geral · os cargos de ${d.deAno} vencem em 31/12 · ${dataBr(d.hoje)}`}>
        {#snippet acoes()}{@render pilulas()}{/snippet}
      </Cabecalho>
    {:else}
      {@render pilulas()}
    {/if}
    <div class="nums" style:grid-template-columns={`repeat(${celular ? 3 : numeros.length}, minmax(0, 1fr))`}>
      {#each numeros as n (n.rotulo)}
        <div class="num" class:faixa={n.faixa}><strong class="sv-num" class:ouro={n.ouro}>{n.v}</strong><span>{n.rotulo}</span></div>
      {/each}
    </div>
    {#if celular}
      {@render areas()}
      {#if grupo}{@render lista(grupo)}{/if}
      {@render vai(d)}
      {@render botao()}
    {:else}
      <div class="dois">
        <div class="col">
          {@render areas()}
          {#if grupo}{@render lista(grupo)}{/if}
        </div>
        <div class="col">
          {@render vai(d)}
          {@render botao()}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .virada { display: flex; flex-direction: column; gap: 14px; }
  .celular.virada { gap: 10px; }
  .nums { display: grid; gap: 10px; }
  .num { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 10px 14px; line-height: 1.25; min-width: 0; display: flex; flex-direction: column; }
  .num strong { font-size: 24px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; }
  .num strong.ouro { color: #8A5A00; }
  .num span { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .celular .nums { gap: 8px; }
  .celular .num { border-radius: 12px; padding: 7px 10px; line-height: 1.2; }
  .celular .num strong { font-size: 19px; }
  .celular .num span { font-size: 11.5px; }
  /* o 4º número no celular: a faixa da largura inteira, embaixo dos três (como nos termos e nos vagos) */
  .num.faixa { grid-column: 1 / -1; flex-direction: row; align-items: baseline; gap: 8px; }
  .filtro { display: flex; gap: 6px; flex-wrap: wrap; }
  .filtro button { font: inherit; height: 28px; padding: 0 10px; border-radius: 14px; border: 1px solid var(--sv-borda); background: var(--sv-sup); color: var(--sv-texto);
    font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }
  .filtro button.on { background: var(--sv-escolha); color: var(--sv-escolha-texto); border-color: var(--sv-escolha); }
  .filtro button:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  .dois { display: grid; gap: 14px; align-items: start; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .linhas { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; margin: 0; }
  .vazio { font-size: 13px; color: var(--sv-suave); margin: 0; }
  /* o botão do Mandar (r21Ouro do desenho): numa linha só, com 42 de altura no notebook (13px: a coluna do notebook é justa para o texto com os números);
     o texto mais longo quebra em vez de passar da coluna */
  .envio :global(.b) { font-size: 13px; white-space: normal; text-align: center; line-height: 1.2; height: auto; min-height: 42px; padding: 8px 12px; gap: 6px; }
  .celular .envio :global(.b) { min-height: 44px; font-size: 14px; }
  @media (max-width: 1100px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
