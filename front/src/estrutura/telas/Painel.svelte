<!-- O PAINEL DA ESTRUTURA (rodada 32, r32-painel, aprovado sem mudança; o texto da virada mudou na r33): "o que está desatualizado" no nível de quem
     vê — os números, o "Precisa de você" (o cargo vago com o "Preencher ›" / "Pôr ›", a virada do ano, os cultos para conferir) e, à direita, a
     virada do ano (local), as congregações que precisam de atenção primeiro (área) ou as áreas (Geral). O filtro "Só o que eu preciso resolver" deixa
     só os avisos que quem vê resolve; "Tudo do meu nível" mostra também os outros e, na área, as congregações em dia. No celular: os números (os três
     do desenho em cima e, desde o #163, os outros do notebook embaixo), o filtro, o "Precisa de você" e a lista curta ("Vem aí", "Quem precisa de
     atenção primeiro", "As áreas com mais coisa").
     F6e (r36-vago, o painel de Vila Nova): o cargo que acabou por causa aparece "o cargo do Marcos acabou · Resolver ›" (sem a causa); o "Resolver"
     marca o aviso e abre, à direita (no celular, embaixo, com o botão dourado), o "o que fazer": a 2ª passa a 1ª e depois se escolhe o novo 2º. O
     termo pendente tem o "Lembrar ›" (o aviso no sino). Fora de dezembro, os números do local são os da r36 (o termo pendente e o dado para conferir
     em ouro, "6 de 7 cargos com gente"); em dezembro, os da r32 (o "vencem em 31/12"), com a virada à direita quando não há o que resolver. Na área
     e na Geral, o número "cargos vagos" abre a lista dos cargos vagos (r36-area, r36-geral).
     #242: o cargo da Geral que já existia espera a confirmação de quem dá os acessos: "Confirmar ›" em dois toques (o 1º pergunta, o 2º confirma).
     Pela regra dele de 11/12 (#163, portão do PR #190), também no celular: em dezembro, quem vence em 31/12 (o cartão embaixo do "Vem aí"); na
     Geral, "Ver todas as N ›" (também as áreas em dia) e, em cada área, o sem dirigente e a diretoria do ano que vem. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Chip from "../../comum/Chip.svelte";
  import type { TomChip } from "../../comum/tipos";
  import { dataBr, numero, plural } from "../../comum/formato";
  import Botao from "../../comum/Botao.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { ir } from "../estado.svelte";
  import type { AvisoDoPainel, CargoConfirmado, Lembrado, OQueFazer, Painel, Tom } from "../tipos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let painel = $state<Painel | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    painel = null; erro = "";
    void (async () => {
      const r = await pedir<Painel>("/estrutura/painel", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) painel = r.dados;
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  // "Só o que eu preciso resolver" (o começo) × "Tudo do meu nível"
  let soMeu = $state(true);
  let todos = $state(false);
  let todasAreas = $state(false);
  const LIMITE = 6;
  const avisos = $derived(painel ? (soMeu ? painel.precisa.filter((a) => a.meu) : painel.precisa) : []);
  const avisosVisiveis = $derived(todos ? avisos : avisos.slice(0, LIMITE));
  const congs = $derived(painel?.congregacoes ? (soMeu ? painel.congregacoes.filter((c) => !c.emDia) : painel.congregacoes) : []);
  const emDia = $derived(painel?.congregacoes ? painel.congregacoes.filter((c) => c.emDia).length : 0);
  // a Geral no celular: as áreas com alguma coisa, as de mais coisa primeiro
  const areasComCoisa = $derived(painel?.areas ? painel.areas.filter((a) => a.vagos + a.semDirigente + a.termos + a.paraConferir > 0)
    .sort((x, y) => y.semDirigente - x.semDirigente || y.vagos - x.vagos || y.paraConferir - x.paraConferir) : []);
  // "Ver todas as N ›": as em dia depois das com coisa, como a tabela do notebook
  const areasCel = $derived(painel?.areas && todasAreas ? [...areasComCoisa, ...painel.areas.filter((a) => !areasComCoisa.includes(a))] : areasComCoisa);

  // os tons do desenho nas cores do Chip comum; os números com cor (vermelho e ouro) só quando passam de zero
  const TOM: Record<Tom, TomChip> = { verm: "atrasado", ouro: "pendente", verde: "ok" };
  interface Numero { readonly v: string; readonly rotulo: string; readonly curto: string; readonly tom: Tom | null; readonly vagos?: true }
  // r36-vago: fora de dezembro, o local mostra "6 de 7 cargos com gente" no lugar do "vencem em 31/12" (a r32, em dezembro)
  const r36Local = $derived(!!painel && painel.nivel === "local" && !!painel.numeros.comGente && painel.hoje.slice(5, 7) !== "12");
  const numeros = $derived.by((): Numero[] => {
    if (!painel) return [];
    const n = painel.numeros;
    const cor = (v: number, tom: Tom): Tom | null => (v > 0 ? tom : null);
    const vagos: Numero = { v: numero(n.vagos), rotulo: plural(n.vagos, "cargo vago", "cargos vagos"), curto: plural(n.vagos, "cargo vago", "cargos vagos"), tom: cor(n.vagos, "verm"),
      ...(painel.nivel !== "local" ? { vagos: true as const } : {}) };
    if (r36Local && n.comGente) {
      return [vagos, { v: numero(n.termos), rotulo: plural(n.termos, "termo pendente", "termos pendentes"), curto: plural(n.termos, "termo", "termos"), tom: cor(n.termos, "ouro") },
        { v: numero(n.paraConferir), rotulo: plural(n.paraConferir, "dado para conferir", "dados para conferir"), curto: "conferir", tom: cor(n.paraConferir, "ouro") },
        { v: `${n.comGente.feitos} de ${n.comGente.total}`, rotulo: "cargos com gente", curto: "com gente", tom: null }];
    }
    const termos: Numero = { v: numero(n.termos), rotulo: plural(n.termos, "termo pendente", "termos pendentes"), curto: plural(n.termos, "termo", "termos"),
      tom: painel.nivel === "local" ? null : cor(n.termos, "ouro") };
    const semDir: Numero = { v: numero(n.semDirigente), rotulo: plural(n.semDirigente, "congregação sem dirigente", "congregações sem dirigente"), curto: "sem dirigente",
      tom: cor(n.semDirigente, "verm") };
    if (painel.nivel === "local") {
      return [vagos, { v: numero(n.vencem), rotulo: plural(n.vencem, "cargo vence em 31/12", "cargos vencem em 31/12"), curto: plural(n.vencem, "vence 31/12", "vencem 31/12"), tom: null },
        termos, { v: numero(n.paraConferir), rotulo: plural(n.paraConferir, "dado para conferir", "dados para conferir"), curto: "para conferir", tom: cor(n.paraConferir, "ouro") }];
    }
    const lista = [vagos, semDir, termos, { v: numero(n.paraConferir), rotulo: "para conferir", curto: "para conferir", tom: cor(n.paraConferir, "ouro") }];
    if (painel.nivel === "geral" && n.renovados) lista.push({ v: `${n.renovados.feitos} de ${n.renovados.total}`, rotulo: `renovados para ${Number(painel.hoje.slice(0, 4)) + 1}`, curto: "renovados", tom: null });
    return lista;
  });
  // #163 (o notebook é o padrão): o celular mostra todos os números. Os 3 do desenho na 1ª fileira; os outros embaixo, dividindo a largura (com o rótulo
  // inteiro). A grade do celular tem 6 colunas: cada um dos 3 ocupa 2; 1 a mais ocupa 6; 2 a mais, 3 cada.
  const extras = $derived(Math.max(0, numeros.length - 3));
  const colunas = $derived(celular ? "repeat(6, minmax(0, 1fr))" : `repeat(${numeros.length}, minmax(0, 1fr))`);
  const vao = (i: number): string | undefined => (!celular ? undefined : i < 3 ? "span 2" : `span ${6 / Math.min(extras, 3)}`);
  const rotuloDo = (n: Numero, i: number): string => (celular && i < 3 ? n.curto : n.rotulo);

  // F6e: o "o que fazer" marcado (o primeiro, até a pessoa tocar noutro "Resolver")
  let escolhido = $state<string | null>(null);
  const cartao = $derived.by((): OQueFazer | null => {
    if (!painel || !painel.resolver.length) return null;
    return painel.resolver.find((c) => c.chave === escolhido) ?? painel.resolver[0] ?? null;
  });
  const marcado = (a: AvisoDoPainel) => !!cartao && a.acao?.tela === "resolver" && a.acao.chave === cartao.chave;
  let lembrando = $state<number | null>(null);
  async function lembrar(mandatoId: number) {
    if (lembrando) return;
    lembrando = mandatoId;
    const r = await pedir<Lembrado>(`/estrutura/lembrar/${mandatoId}`, { metodo: "POST", corpo: {} });
    lembrando = null;
    if (!r.ok) { avisarFalha(r); return; }
    ponte().avisar(r.dados.criada ? `Lembrete posto no sino de ${r.dados.nome}.` : `${r.dados.nome} já tinha sido lembrado: o aviso continua no sino.`, "sucesso");
  }
  // #242: o 1º toque pergunta (a linha muda), o 2º confirma; tocar noutro aviso desfaz a pergunta
  let perguntando = $state<number | null>(null);
  let confirmando = $state(false);
  const pergunta = (a: AvisoDoPainel) => a.acao?.tela === "confirmar" && a.acao.mandatoId === perguntando;
  async function confirmar(mandatoId: number) {
    if (confirmando) return;
    confirmando = true;
    const r = await pedir<CargoConfirmado>(`/estrutura/confirmar/${mandatoId}`, { metodo: "POST", corpo: {} });
    confirmando = false; perguntando = null;
    if (!r.ok) { avisarFalha(r); return; }
    ponte().avisar(`${r.dados.rotulo}: o cargo de ${r.dados.nome} está confirmado${painel && r.dados.inicio > painel.hoje ? ` e vale a partir de ${dataBr(r.dados.inicio)}` : ""}.`, "sucesso");
    tentativa += 1;
  }
  function fazer(a: AvisoDoPainel) {
    if (a.acao?.tela !== "confirmar") perguntando = null;
    if (!a.acao) return;
    if (a.acao.tela === "preencher") ir({ tela: "preencher", alvo: a.acao.alvo });
    else if (a.acao.tela === "assinar") ir({ tela: "assinar" });
    else if (a.acao.tela === "virada") ir({ tela: "virada" });
    else if (a.acao.tela === "resolver") {
      escolhido = a.acao.chave;
      if (celular) document.getElementById("o-que-fazer")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (a.acao.tela === "lembrar") void lembrar(a.acao.mandatoId);
    else if (a.acao.tela === "confirmar") { if (pergunta(a)) void confirmar(a.acao.mandatoId); else perguntando = a.acao.mandatoId; }
    else ir({ tela: "cultos", congregacaoId: a.acao.congregacaoId });
  }
  const subir = (c: OQueFazer) => { const p = c.passos.find((x) => x.acao); if (p?.acao) ir({ tela: "subir", mandatoId: p.acao.mandatoId }); };
  const abrirCongregacao = (id: number) => ir({ tela: "ficha", congregacaoId: id, aba: "resumo" });
  const abrirArea = (id: number | null) => { if (id) ir({ tela: "area", areaId: id }); };
  // o "29 dias" do aviso e do celular (o cartão da virada do notebook diz "faltam 29 dias")
  const diasCurto = (t: string) => t.replace(/^faltam? /, "");
</script>

{#snippet filtro()}
  <div class="filtro" role="group" aria-label="O que mostrar">
    <button type="button" class:on={soMeu} aria-pressed={soMeu} onclick={() => { soMeu = true; todos = false; }}>Só o que eu preciso resolver</button>
    <button type="button" class:on={!soMeu} aria-pressed={!soMeu} onclick={() => { soMeu = false; todos = false; }}>{celular ? "Tudo" : "Tudo do meu nível"}</button>
  </div>
{/snippet}

{#snippet precisa()}
  <Cartao titulo="Precisa de você">
    {#snippet direita()}<span class="qtd sv-num">{avisos.length}</span>{/snippet}
    {#if avisos.length === 0}
      <p class="vazio">{soMeu ? "Nada esperando por você agora." : "Nada desatualizado agora."}</p>
    {:else}
      <ul class="avisos">
        {#each avisosVisiveis as a (a.chave)}
          <li>
            {#if a.acao}
              <button type="button" class="aviso" class:sel={marcado(a)} aria-current={marcado(a) ? "true" : undefined}
                disabled={(a.acao.tela === "lembrar" && lembrando === a.acao.mandatoId) || (confirmando && pergunta(a))} onclick={() => fazer(a)}>
                <span class="ic {a.tom}" aria-hidden="true"><Icone nome={a.icone} tam={17} traco={2} /></span>
                <span class="txt" class:inteiro={a.chave.startsWith("confirmar:")}><strong>{a.titulo}</strong><small>{a.sub}</small>{#if pergunta(a)}<small class="depois" role="status">Toque de novo para confirmar. Confira antes se é mesmo a pessoa.</small>
                  {:else if a.depois}<small class="depois">{a.depois}</small>{/if}</span>
                <span class="acao">{pergunta(a) ? (celular ? "Sim ›" : "Sim, confirmar ›") : celular ? "›" : `${a.acao.rotulo} ›`}</span>
              </button>
              {#if a.tirar}{@const id = a.tirar}<button type="button" class="link-acao nao-e" onclick={() => ir({ tela: "tirar", mandatoId: id, de: "painel" })}>Não é esta pessoa? Tirar do cargo ›</button>{/if}
            {:else}
              <div class="aviso">
                <span class="ic {a.tom}" aria-hidden="true"><Icone nome={a.icone} tam={17} traco={2} /></span>
                <span class="txt" class:inteiro={a.chave.startsWith("confirmar:")}><strong>{a.titulo}</strong><small>{a.sub}</small>{#if a.depois}<small class="depois">{a.depois}</small>{/if}</span>
                {#if a.etiqueta}<Chip tom={TOM[a.etiqueta.tom]}>{diasCurto(a.etiqueta.texto)}</Chip>{/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
      {#if avisos.length > LIMITE && !todos}<button type="button" class="mais" onclick={() => (todos = true)}>Ver todos ({avisos.length}) ›</button>{/if}
    {/if}
  </Cartao>
{/snippet}

<!-- r36-vago: "1º tesoureiro vago: o que fazer" (os passos, o "depois" e a nota; no celular, sem os botões dos passos) -->
{#snippet oQueFazer(c: OQueFazer)}
  <Cartao titulo={c.titulo} id="o-que-fazer">
    {#snippet direita()}{#if c.desde}<Chip tom="atrasado">{c.desde}</Chip>{/if}{/snippet}
    <ol class="passos">
      {#each c.passos as p, i (i)}
        <li>
          <span class="n" aria-hidden="true">{i + 1}</span>
          <span class="txt passo"><strong>{p.titulo}</strong><small>{celular && p.subCurto ? p.subCurto : p.sub}</small></span>
          {#if !celular}
            {#if p.acao}{@const ac = p.acao}<button type="button" class="link-acao" onclick={() => ir({ tela: "subir", mandatoId: ac.mandatoId })}>{ac.rotulo} ›</button>
            {:else if p.depois}<span class="depois">depois</span>{/if}
          {/if}
        </li>
      {/each}
    </ol>
    <p class="nota">{celular ? c.notaCurta : c.nota}</p>
  </Cartao>
{/snippet}

{#snippet nCel(v: number, tom: Tom)}
  {#if v}<Chip tom={TOM[tom]}>{String(v)}</Chip>{:else}<span class="zero">0</span>{/if}
{/snippet}

{#snippet vencem(v: NonNullable<Painel["virada"]>)}
  {#if v.vencem.length}
    <ul class="vencem">
      {#each v.vencem as pessoa, i (i)}
        <li><Avatar nome={pessoa.nome.replace(/^(Pr|Pb|Ev|Dc)\.\s+/, "")} tam={celular ? 30 : 32} cor="#15803D" /><span class="txt"><strong>{pessoa.nome}</strong><small>{pessoa.sub}</small></span></li>
      {/each}
    </ul>
  {:else}<p class="vazio">Nenhum cargo com mandato agora.</p>{/if}
  <p class="nota">{v.nota}</p>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !painel}
  <Estado tipo="carregando" linhas={5} />
{:else}
  {@const p = painel}
  <div class="painel" class:celular>
    {#if !celular}
      <Cabecalho titulo={`O que está desatualizado ${p.onde}`} sub={`o cargo vago, o cargo vencendo, o dado velho e o termo de posse pendente · ${dataBr(p.hoje)}`}>
        {#snippet acoes()}{@render filtro()}{/snippet}
      </Cabecalho>
    {/if}
    <div class="nums" style:grid-template-columns={colunas}>
      {#each numeros as n, i (n.rotulo)}
        {#if n.vagos}
          <button type="button" class="num abre" style:grid-column={vao(i)} onclick={() => ir({ tela: "vagos" })}><strong class="sv-num {n.tom ?? ''}">{n.v}</strong><span>{rotuloDo(n, i)}</span></button>
        {:else}
          <div class="num" style:grid-column={vao(i)}><strong class="sv-num {n.tom ?? ''}">{n.v}</strong><span>{rotuloDo(n, i)}</span></div>
        {/if}
      {/each}
    </div>

    {#if celular}
      {@render filtro()}
      {@render precisa()}
      {#if p.nivel === "local" && cartao}
        {@const c = cartao}
        {@render oQueFazer(c)}
        <Botao tipo="ouro" icone="check" tam="grande" largo onclick={() => subir(c)}>{c.botao}</Botao>
      {:else if p.nivel === "local" && p.virada}
        <strong class="faixa">Vem aí</strong>
        <ul class="lista-cel">
          <li><span class="txt"><strong>A virada do ano</strong><small>{p.virada.vencem.length} {plural(p.virada.vencem.length, "vence", "vencem")} em 31/12 · a de {p.virada.ano} em janeiro</small></span>
            <Chip tom="pendente">{diasCurto(p.virada.faltam)}</Chip></li>
        </ul>
        <Cartao titulo="Vencem em 31/12">{@render vencem(p.virada)}</Cartao>
      {:else if p.nivel === "area"}
        <strong class="faixa">Quem precisa de atenção primeiro</strong>
        {#if congs.length}
          <ul class="lista-cel">
            {#each congs as c (c.id)}
              <li><button type="button" onclick={() => abrirCongregacao(c.id)}><span class="txt"><strong>{c.numero ?? "—"} · {c.nome}</strong><small>{c.curto}</small></span>
                <Chip tom={TOM[c.etiqueta.tom]}>{c.etiqueta.texto}</Chip></button></li>
            {/each}
          </ul>
        {:else}<p class="vazio">Todas as congregações em dia.</p>{/if}
      {:else if p.nivel === "geral"}
        <strong class="faixa">As áreas com mais coisa</strong>
        {#if areasCel.length}
          <ul class="lista-cel">
            {#each areasCel as a (a.id ?? 0)}
              <li><button type="button" disabled={!a.id} onclick={() => abrirArea(a.id)}><span class="txt"><strong>{a.nome}</strong>
                <small>{a.vagos} {plural(a.vagos, "vago", "vagos")} · {a.semDirigente} sem dirigente · {a.termos} {plural(a.termos, "termo", "termos")} · {a.paraConferir} para conferir{a.renovados ? ` · ${Number(p.hoje.slice(0, 4)) + 1} pronta: ${a.renovados.feitos} de ${a.renovados.total}` : ""}</small></span>
                {#if a.semDirigente}<Chip tom="atrasado">sem dirigente</Chip>{/if}</button></li>
            {/each}
          </ul>
        {:else}<p class="vazio">Todas as áreas em dia.</p>{/if}
        {#if p.areas && !todasAreas && p.areas.length > areasComCoisa.length}<button type="button" class="mais alvo" onclick={() => (todasAreas = true)}>{`Ver todas as ${p.areas.length} ›`}</button>{/if}
      {/if}
    {:else}
      <div class="dois {p.nivel}" class:r36={!!cartao}>
        {@render precisa()}
        {#if p.nivel === "local" && cartao}
          {@render oQueFazer(cartao)}
        {:else if p.nivel === "local" && p.virada}
          {@const v = p.virada}
          <Cartao titulo="A virada do ano: vencem em 31/12">
            {#snippet direita()}<Chip tom="pendente">{v.faltam}</Chip>{/snippet}
            {@render vencem(v)}
          </Cartao>
        {:else if p.nivel === "area"}
          <div class="col">
            <strong class="faixa">As congregações: quem precisa de atenção primeiro</strong>
            <Cartao pad="nenhum">
              <table class="tab">
                <thead><tr><th class="c-cong">Congregação</th><th>O que está desatualizado</th><th class="c-etq"><span class="sr">Situação</span></th></tr></thead>
                <tbody>
                  {#each congs as c (c.id)}
                    <tr>
                      <td class="c-cong"><button type="button" class="link" onclick={() => abrirCongregacao(c.id)}>{c.numero ?? "—"} · {c.nome}</button></td>
                      <td class="corta">{c.texto}</td>
                      <td class="c-etq"><Chip tom={TOM[c.etiqueta.tom]}>{c.etiqueta.texto}</Chip></td>
                    </tr>
                  {/each}
                </tbody>
              </table>
              {#if congs.length === 0}<p class="vazio dentro">Todas as congregações em dia.</p>{/if}
            </Cartao>
            <p class="nota">{soMeu && emDia ? `E mais ${emDia} ${plural(emDia, "congregação", "congregações")} em dia. ` : ""}A diretoria de cada congregação, o dirigente ou a Geral põe; a área acompanha e cobra.</p>
          </div>
        {:else if p.nivel === "geral" && p.areas}
          {@const comAno = p.areas.some((a) => a.renovados)}
          <div class="col">
            <strong class="faixa">As áreas</strong>
            <Cartao pad="nenhum">
              <table class="tab areas">
                <thead><tr><th>Área</th><th class="n w-vagos">Vagos</th><th class="n w-sem">Sem dirigente</th><th class="n w-termos">Termos</th><th class="n w-conf">Para conferir</th>{#if comAno}<th class="n w-ano">{Number(p.hoje.slice(0, 4)) + 1} pronta</th>{/if}</tr></thead>
                <tbody>
                  {#each p.areas as a (a.id ?? 0)}
                    <tr>
                      <td>{#if a.id}<button type="button" class="link" onclick={() => abrirArea(a.id)}>{a.nome}</button>{:else}<span class="sem-area">{a.nome}</span>{/if}</td>
                      <td class="n">{@render nCel(a.vagos, "verm")}</td>
                      <td class="n">{@render nCel(a.semDirigente, "verm")}</td>
                      <td class="n">{@render nCel(a.termos, "ouro")}</td>
                      <td class="n">{@render nCel(a.paraConferir, "ouro")}</td>
                      {#if comAno}<td class="n">{a.renovados ? `${a.renovados.feitos} de ${a.renovados.total}` : "—"}</td>{/if}
                    </tr>
                  {/each}
                </tbody>
              </table>
            </Cartao>
          </div>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .painel { display: flex; flex-direction: column; gap: 14px; }
  .celular.painel { gap: 10px; }
  .filtro { display: flex; gap: 6px; flex-wrap: wrap; }
  .filtro button { font: inherit; height: 28px; padding: 0 10px; border-radius: 14px; border: 1px solid var(--sv-borda); background: var(--sv-sup); color: var(--sv-texto);
    font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }
  .filtro button.on { background: var(--sv-escolha); color: var(--sv-escolha-texto); border-color: var(--sv-escolha); }
  .filtro button:focus-visible, .aviso:focus-visible, .mais:focus-visible, .link:focus-visible, .lista-cel button:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  .nums { display: grid; gap: 10px; }
  .num { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 10px 14px; line-height: 1.25; min-width: 0; display: flex; flex-direction: column; }
  .num strong { font-size: 24px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; }
  .num strong.verm { color: #B91C1C; }
  .num strong.ouro { color: #8A5A00; }
  .num span { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .celular .nums { gap: 8px; }
  .celular .num { border-radius: 12px; padding: 7px 10px; line-height: 1.2; }
  .celular .num strong { font-size: 19px; color: var(--sv-titulo); }
  .celular .num span { font-size: 11.5px; }
  .qtd { font-size: 12px; font-weight: 700; color: #8A5A00; background: #FFF4D1; border-radius: 12px; height: 24px; min-width: 24px; padding: 0 8px; display: inline-flex;
    align-items: center; justify-content: center; }
  .avisos { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .avisos li + li { border-top: 1px solid var(--sv-linha); }
  .aviso { font: inherit; width: 100%; display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 4px 0; background: transparent; border: 0; text-align: left; color: inherit; }
  button.aviso { cursor: pointer; }
  button.aviso:hover .acao { text-decoration: underline; }
  /* r36-vago: o aviso marcado (o "o que fazer" aberto ao lado) */
  .avisos li:has(.aviso.sel) { margin: 0 -16px; padding: 0 16px; background: #FFF8E1; box-shadow: inset 3px 0 0 #FFB800; }
  button.aviso:disabled { cursor: progress; opacity: .7; }
  .num.abre { font: inherit; text-align: left; cursor: pointer; color: inherit; }
  .num.abre:hover { border-color: var(--sv-link); }
  .num.abre:focus-visible, .link-acao:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  .passos { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .passos li { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; }
  .passos li + li { border-top: 1px solid var(--sv-linha); }
  .passos .n { width: 26px; height: 26px; border-radius: 13px; flex: none; display: flex; align-items: center; justify-content: center; font-size: 12.5px; font-weight: 800;
    background: #FFB800; color: #0A2342; }
  .txt.passo strong { font-size: 13.5px; font-weight: 700; white-space: normal; }
  .txt.passo small { font-size: 12.5px; white-space: normal; line-height: 1.35; }
  .link-acao { font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; padding: 0; cursor: pointer; white-space: nowrap; }
  .link-acao:hover { text-decoration: underline; }
  /* #271: embaixo do aviso de quem espera a confirmação, no começo do texto */
  .link-acao.nao-e { margin-left: 42px; padding: 0 0 10px; }
  .celular .link-acao.nao-e { min-height: 44px; padding: 0; }
  .depois { font-size: 12px; color: var(--sv-suave); white-space: nowrap; }
  .dois.r36 { grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); }
  .celular .aviso { min-height: 50px; }
  .ic { width: 32px; height: 32px; border-radius: 9px; flex: none; display: flex; align-items: center; justify-content: center; }
  .ic.verm { background: #FDE4E4; color: #B91C1C; }
  .ic.ouro { background: #FFF4D1; color: #8A5A00; }
  .ic.verde { background: #DCFCE7; color: #15803D; }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .txt strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .txt small { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* no celular, o título e a linha de baixo quebram em vez de cortar com "…" (#163: a 360 px, "o cargo do Marcos Teste ac…") */
  .txt small.depois { white-space: normal; }
  /* o nome inteiro de quem se confirma */
  .txt.inteiro strong, .txt.inteiro small { white-space: normal; overflow-wrap: anywhere; }
  .celular .txt strong, .celular .txt small { white-space: normal; overflow-wrap: anywhere; }
  .acao { font-size: 12.5px; font-weight: 700; color: var(--sv-link); white-space: nowrap; }
  .celular .acao { font-size: 16px; }
  .mais { font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 4px 0; align-self: flex-start; }
  .mais.alvo { min-height: 44px; }
  .vazio { font-size: 13px; color: var(--sv-suave); margin: 0; }
  .vazio.dentro { padding: 12px 16px; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; margin: 0; }
  .dois { display: grid; gap: 14px; align-items: start; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .dois.area { grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.6fr); }
  .dois.geral { grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.5fr); }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .faixa { font-size: 14.5px; color: var(--sv-titulo); }
  .vencem { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .vencem li { display: flex; align-items: center; gap: 10px; min-height: 46px; }
  .vencem li + li { border-top: 1px solid var(--sv-linha); }
  .tab { width: 100%; border-collapse: collapse; font-size: 13.5px; table-layout: fixed; }
  .tab th { text-align: left; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); padding: 0 16px; height: 38px; background: var(--sv-fundo); }
  .tab td { padding: 0 16px; height: 44px; border-top: 1px solid var(--sv-linha); color: var(--sv-texto); vertical-align: middle; }
  .tab .c-cong { width: 30%; }
  .tab .c-etq { width: 140px; padding-left: 6px; }
  .tab .corta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tab.areas th, .tab.areas td { padding: 0 10px; }
  .tab.areas th:first-child, .tab.areas td:first-child { padding-left: 16px; }
  .w-vagos { width: 64px; }
  .w-sem { width: 110px; }
  .w-termos { width: 72px; }
  .w-conf { width: 106px; }
  .w-ano { width: 96px; }
  .zero { color: var(--sv-suave); }
  .link { font: inherit; font-weight: 600; color: var(--sv-titulo); background: transparent; border: 0; padding: 0; cursor: pointer; text-align: left; max-width: 100%;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .link:hover { color: var(--sv-link); text-decoration: underline; }
  .sem-area { font-weight: 600; color: var(--sv-titulo); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .lista-cel { list-style: none; margin: 0; padding: 0 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; }
  .lista-cel li { display: flex; align-items: center; gap: 10px; min-height: 52px; }
  .lista-cel li + li { border-top: 1px solid var(--sv-linha); }
  .lista-cel button { font: inherit; width: 100%; min-height: 52px; display: flex; align-items: center; gap: 10px; background: transparent; border: 0; padding: 0; text-align: left;
    cursor: pointer; color: inherit; }
  .lista-cel button:disabled { cursor: default; }
  .lista-cel .txt strong { font-size: 14px; }
  .lista-cel .txt small { font-size: 12px; }
  @media (max-width: 1100px) { .dois, .dois.area, .dois.geral { grid-template-columns: minmax(0, 1fr); } }
</style>
