<!-- BAIRROS DA CIDADE (rodada 33, r33Lista, aprovada; só a Geral): "Bairros e vilas de Parauapebas", a lista fixa que a ficha do membro usa.
     À esquerda, a busca, "Bairro novo" e a tabela (Bairro ou vila · Pela ficha · No mapa · Mudar). À direita, os pedidos de bairro novo das congregações
     ("Pôr na lista", "É o mesmo que…", ou "Juntar ao Jardim Ipê" quando parece um da lista), os escritos à mão antes da lista ("Passar ›") e "Onde fica …":
     o alfinete que a Geral arrasta até o meio do bairro (é ali que o círculo da contagem aparece no mapa). No celular, os números, os pedidos, os escritos e
     a lista.
     PARA CONFERIR (o desenho não mostra; diário F9): o formulário do "Bairro novo"/"Mudar" (o nome, a marca da zona rural e o alfinete no cartão "Onde fica"),
     o "Salvar o meio" que aparece depois de arrastar, a escolha do bairro em "É o mesmo que…" e em "Passar ›" (a mesma da ficha do membro) e o "Recusar". -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Campo from "../../comum/Campo.svelte";
  import Icone from "../../comum/Icone.svelte";
  import EscolhaBairro from "../../comum/EscolhaBairro.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Linha from "../partes/Linha.svelte";
  import Mais from "../partes/Mais.svelte";
  import Desenho from "../../comum/DesenhoMapa.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { inicio } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import { membros, temLugar, PARAUAPEBAS, type BairrosDaGeral, type BairroDaLista, type Lugar } from "../mapa";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let dados = $state<BairrosDaGeral | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  async function carregar(sinal?: AbortSignal) {
    const r = await pedir<BairrosDaGeral>("/estrutura-mapa/bairros", { sinal });
    if (sinal?.aborted) return;
    if (r.ok) { dados = r.dados; erro = ""; } else { erro = r.mensagem; avisarFalha(r); }
  }
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    dados = null; erro = "";
    void carregar(ctl.signal);
    return () => ctl.abort();
  });

  const hoje = $derived(dataBr(inicio.dados?.hoje ?? null));
  const limpo = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  let busca = $state("");
  const naTabela = $derived(dados ? dados.bairros.filter((b) => !busca.trim() || limpo(b.nome).includes(limpo(busca))) : []);
  const fichas = (n: number) => (n === 1 ? "1 ficha" : `${n.toLocaleString("pt-BR")} fichas`);
  const aspas = (t: readonly string[]) => t.map((x) => `“${x}”`).join(", ");

  let gravando = $state(false);
  async function mandar(caminho: string, corpo: unknown, aviso: string): Promise<boolean> {
    if (gravando) return false;
    gravando = true;
    const r = await pedir<{ sucesso: true }>(caminho, { metodo: "POST", corpo });
    gravando = false;
    if (!r.ok) { avisarFalha(r); return false; }
    ponte().avisar(aviso, "sucesso");
    await carregar();
    return true;
  }

  // ---------- os pedidos de bairro novo ----------
  let respondendo = $state<{ id: number; bairroId: number | null; busca: string } | null>(null);
  const porNaLista = (p: BairrosDaGeral["pedidos"][number]) => mandar(`/estrutura-mapa/pedido/${p.id}`, { acao: "POR" }, `“${p.nome}” entrou na lista.`);
  const juntar = (p: BairrosDaGeral["pedidos"][number], b: { bairroId: number; nome: string }) =>
    mandar(`/estrutura-mapa/pedido/${p.id}`, { acao: "MESMO", bairroId: b.bairroId }, `“${p.nome}” é o mesmo que ${b.nome}.`).then((ok) => { if (ok) respondendo = null; });
  const recusar = (p: BairrosDaGeral["pedidos"][number]) =>
    mandar(`/estrutura-mapa/pedido/${p.id}`, { acao: "RECUSAR" }, `O pedido de “${p.nome}” foi recusado.`).then((ok) => { if (ok) respondendo = null; });

  // ---------- os escritos à mão ----------
  let passando = $state<{ chave: string; bairroId: number | null; busca: string } | null>(null);
  const chaveDo = (g: BairrosDaGeral["escritos"][number]) => g.textos.join("|");
  function abrirPassar(g: BairrosDaGeral["escritos"][number]) {
    passando = passando?.chave === chaveDo(g) ? null : { chave: chaveDo(g), bairroId: g.parece?.bairroId ?? null, busca: "" };
  }
  async function passar(g: BairrosDaGeral["escritos"][number]) {
    const destino = dados?.bairros.find((b) => b.bairroId === passando?.bairroId);
    if (!destino) return;
    if (await mandar("/estrutura-mapa/passar", { textos: g.textos, bairroId: destino.bairroId }, `${fichas(g.fichas)} passaram para ${destino.nome}.`)) passando = null;
  }

  // ---------- o bairro novo, o que se muda e onde fica o meio ----------
  let editando = $state<{ bairroId: number | null; versao: number; nome: string; rural: boolean; lugar: Lugar | null; de: Lugar | null } | null>(null);
  const semMeio = $derived(dados ? dados.bairros.filter((b) => !b.posto) : []);
  // o cartão "Onde fica": o que se edita ou, sem edição, o primeiro sem o meio
  let lugarDoSemMeio = $state<Lugar | null>(null);
  const ondeFica = $derived<{ nome: string; lugar: Lugar | null; posto: boolean } | null>(editando
    ? { nome: editando.nome.trim() || "o bairro novo", lugar: editando.lugar, posto: !!editando.de }
    : semMeio[0] ? { nome: semMeio[0].nome, lugar: lugarDoSemMeio, posto: false } : null);
  $effect(() => { void semMeio[0]?.bairroId; lugarDoSemMeio = null; });
  const comMeio = $derived(dados ? dados.bairros.filter(temLugar) : []);
  function mudar(b: BairroDaLista) {
    const l = temLugar(b) ? { lat: b.lat, lng: b.lng } : null;
    editando = { bairroId: b.bairroId, versao: b.versao, nome: b.nome, rural: b.rural, lugar: l, de: l };
  }
  function novo() { editando = { bairroId: null, versao: 0, nome: busca.trim(), rural: false, lugar: null, de: null }; }
  function moverAlfinete(l: Lugar) {
    if (editando) editando = { ...editando, lugar: l };
    else lugarDoSemMeio = l;
  }
  const arredondar = (l: Lugar | null) => (l ? { lat: Math.round(l.lat * 1e6) / 1e6, lng: Math.round(l.lng * 1e6) / 1e6 } : null);
  async function salvarEdicao() {
    if (!editando) return;
    const e = editando, l = arredondar(e.lugar);
    const ok = e.bairroId === null
      ? await mandar("/estrutura-mapa/bairro", { nome: e.nome.trim(), rural: e.rural, ...(l ?? {}) }, `“${e.nome.trim()}” entrou na lista.`)
      : await mandar("/estrutura-mapa/bairro-mudar", { bairroId: e.bairroId, versao: e.versao, nome: e.nome.trim(), rural: e.rural, ...(l ?? {}) }, `${e.nome.trim()}: guardado.`);
    if (ok) editando = null;
  }
  async function salvarMeio() {
    const b = semMeio[0], l = arredondar(lugarDoSemMeio);
    if (!b || !l) return;
    if (await mandar("/estrutura-mapa/bairro-mudar", { bairroId: b.bairroId, versao: b.versao, ...l }, `O meio de ${b.nome} foi marcado.`)) lugarDoSemMeio = null;
  }
</script>

{#snippet escolherPedido(p: BairrosDaGeral["pedidos"][number])}
  {#if respondendo?.id === p.id}
    <li class="painel">
      <EscolhaBairro bairros={dados!.bairros} valor={respondendo.bairroId} busca={respondendo.busca} {celular} rotulo="É o mesmo que" nota="escolha na lista"
        onbuscar={(t) => { if (respondendo) respondendo = { ...respondendo, busca: t }; }} onescolher={(b) => { if (respondendo) respondendo = { ...respondendo, bairroId: b.bairroId }; }} />
      <div class="botoes">
        {#if celular && !p.parece}<Botao tipo="linha" tam="pequeno" desligado={gravando} onclick={() => void porNaLista(p)}>Pôr na lista</Botao>{/if}
        <Botao tipo="ouro" tam="pequeno" icone="check" ocupado={gravando} desligado={!respondendo.bairroId}
          onclick={() => { const b = dados?.bairros.find((x) => x.bairroId === respondendo?.bairroId); if (b) void juntar(p, b); }}>Juntar</Botao>
        <Botao tipo="texto" tam="pequeno" desligado={gravando} onclick={() => void recusar(p)}>Recusar o pedido</Botao>
      </div>
    </li>
  {/if}
{/snippet}

{#snippet pedidos()}
  <Cartao titulo="Pedidos de bairro novo">
    {#snippet direita()}<Etiq tom="ouro">{dados!.pedidos.length}</Etiq>{/snippet}
    {#if dados!.pedidos.length}
      <ul class="lista">
        {#each dados!.pedidos as p (p.id)}
          <Linha icone="casas" tom="ouro" alt={46} titulo={p.nome} sel={respondendo?.id === p.id}
            sub={celular ? (p.parece ? `parece o “${p.parece.nome}”` : `pedido por ${p.congregacao.nome}`) : `pedido por ${p.congregacao.nome}${p.parece ? ` · parece “${p.parece.nome}”` : p.pedidoEm ? ` em ${dataBr(p.pedidoEm, true)}` : ""}`}>
            {#snippet direita()}
              {#if celular}<Mais rotulo={`Responder o pedido de ${p.nome}`} onclick={() => (respondendo = respondendo?.id === p.id ? null : { id: p.id, bairroId: p.parece?.bairroId ?? null, busca: "" })}>›</Mais>
              {:else if p.parece}<Mais onclick={() => void juntar(p, p.parece!)}>Juntar ao {p.parece.nome}</Mais>
              {:else}<Mais onclick={() => void porNaLista(p)}>Pôr na lista</Mais><Mais onclick={() => (respondendo = respondendo?.id === p.id ? null : { id: p.id, bairroId: null, busca: "" })}>É o mesmo que…</Mais>{/if}
            {/snippet}
          </Linha>
          {@render escolherPedido(p)}
        {/each}
      </ul>
    {:else}<p class="nota">Nenhum pedido esperando.</p>{/if}
  </Cartao>
{/snippet}

{#snippet escritos()}
  <Cartao titulo="Escritos à mão antes da lista">
    {#snippet direita()}<Etiq tom="ouro">{fichas(dados!.totais.aMao)}</Etiq>{/snippet}
    {#if dados!.escritos.length}
      <ul class="lista">
        {#each dados!.escritos as g (chaveDo(g))}
          <Linha icone="lapis" alt={44} titulo={aspas(g.textos)} sub={`${fichas(g.fichas)}${g.parece ? ` · parece ${g.parece.nome}` : ""}`} sel={passando?.chave === chaveDo(g)}>
            {#snippet direita()}<Mais rotulo={`Passar ${aspas(g.textos)} para um bairro da lista`} onclick={() => abrirPassar(g)}>Passar ›</Mais>{/snippet}
          </Linha>
          {#if passando?.chave === chaveDo(g)}
            {@const destino = dados!.bairros.find((b) => b.bairroId === passando?.bairroId)}
            <li class="painel">
              <EscolhaBairro bairros={dados!.bairros} valor={passando.bairroId} busca={passando.busca} {celular} rotulo="Passar para" nota="escolha na lista"
                onbuscar={(t) => { if (passando) passando = { ...passando, busca: t }; }} onescolher={(b) => { if (passando) passando = { ...passando, bairroId: b.bairroId }; }} />
              <div class="botoes">
                <Botao tipo="ouro" tam="pequeno" icone="check" ocupado={gravando} desligado={!destino} onclick={() => void passar(g)}>{destino ? `Passar ${fichas(g.fichas)} para ${destino.nome}` : "Escolha o bairro"}</Botao>
                <Botao tipo="texto" tam="pequeno" onclick={() => (passando = null)}>Cancelar</Botao>
              </div>
            </li>
          {/if}
        {/each}
      </ul>
      {#if !celular}<p class="nota">Até passar para a lista, essas fichas não entram na contagem por bairro.</p>{/if}
    {:else}<p class="nota">Nenhuma ficha com o bairro escrito à mão.</p>{/if}
  </Cartao>
{/snippet}

{#snippet cartaoOndeFica()}
  {#if ondeFica}
    {@const o = ondeFica}
    <Cartao titulo={`Onde fica ${o.nome}`}>
      {#snippet direita()}<Etiq tom={o.lugar && o.posto ? "verde" : "ouro"}>{o.lugar && o.posto ? "posto" : "falta pôr"}</Etiq>{/snippet}
      <Desenho largura={420} altura={150} minimoKm={7} moldura={o.lugar ? [o.lugar] : [PARAUAPEBAS]} rotulo={`Onde fica ${o.nome}`}
        bairros={comMeio.filter((b) => b.nome !== o.nome)} arrasto={{ lugar: o.lugar ?? PARAUAPEBAS, de: null, rotulo: "", rotuloLargura: 0 }} onmover={moverAlfinete} />
      <p class="nota">Arraste o alfinete para o meio do bairro. É ali que o círculo da contagem aparece no mapa da área e da Geral.</p>
      {#if !editando && lugarDoSemMeio}
        <div class="botoes"><Botao tipo="ouro" tam="pequeno" icone="check" ocupado={gravando} onclick={() => void salvarMeio()}>Salvar o meio</Botao>
          <Botao tipo="texto" tam="pequeno" onclick={() => (lugarDoSemMeio = null)}>Desfazer</Botao></div>
      {/if}
    </Cartao>
  {/if}
{/snippet}

{#snippet formulario()}
  {#if editando}
    {@const e = editando}
    <Cartao titulo={e.bairroId === null ? "Bairro novo" : `Mudar ${dados?.bairros.find((b) => b.bairroId === e.bairroId)?.nome ?? ""}`}>
      <div class="pilha">
        <Campo rotulo="O nome do bairro ou vila" valor={e.nome} obrigatorio maxlength={150} oninput={(v) => { if (editando) editando = { ...editando, nome: v }; }} />
        <label class="marca"><input type="checkbox" checked={e.rural} onchange={(ev) => { if (editando) editando = { ...editando, rural: ev.currentTarget.checked }; }} />É vila da zona rural</label>
        <p class="nota">O meio do bairro: arraste o alfinete no cartão “Onde fica”.</p>
        <div class="botoes">
          <Botao tipo="ouro" icone="check" tam="pequeno" ocupado={gravando} desligado={e.nome.trim().length < 2} onclick={() => void salvarEdicao()}>{e.bairroId === null ? "Pôr na lista" : "Guardar"}</Botao>
          <Botao tipo="linha" tam="pequeno" desligado={gravando} onclick={() => (editando = null)}>Cancelar</Botao>
        </div>
      </div>
    </Cartao>
  {/if}
{/snippet}

{#if erro && !dados}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  {@const t = dados.totais}
  <div class="bairros" class:celular>
    {#if celular}
      <div class="nums">
        <div><strong>{t.naLista}</strong><small>na lista</small></div>
        <div><strong>{t.pedidos}</strong><small>pedidos</small></div>
        <div><strong>{t.aMao.toLocaleString("pt-BR")}</strong><small>à mão</small></div>
      </div>
      {@render formulario()}
      {#if editando}{@render cartaoOndeFica()}{/if}
      {@render pedidos()}
      {@render escritos()}
      <div class="busca-cel">
        <label class="procurar"><Icone nome="busca" tam={15} traco={2} /><input type="search" placeholder="Procurar bairro ou vila" bind:value={busca} /></label>
        <Botao tipo="ouro" icone="mais" tam="pequeno" onclick={novo}>Bairro novo</Botao>
      </div>
      <ul class="lista-cel">
        {#each naTabela as b (b.bairroId)}
          <li><button type="button" onclick={() => mudar(b)} aria-label={`Mudar ${b.nome}`}>
            <span class="t"><strong>{b.nome}</strong><small>{membros(b.membros)}{b.rural ? " · zona rural" : ""}</small></span>
            <Etiq tom={b.posto ? "verde" : "ouro"}>{b.posto ? "posto" : "falta pôr"}</Etiq>
          </button></li>
        {/each}
      </ul>
    {:else}
      <Cabecalho titulo="Bairros e vilas de Parauapebas" sub={`a lista fixa que a ficha do membro usa · só a Geral muda · ${t.naLista} bairros e vilas · ${hoje}`} />
      <div class="dois">
        <div class="esq">
          <div class="topo">
            <label class="procurar"><Icone nome="busca" tam={15} traco={2} /><input type="search" placeholder="Procurar bairro ou vila" bind:value={busca} /></label>
            <Botao tipo="ouro" icone="mais" onclick={novo}>Bairro novo</Botao>
          </div>
          <div class="tab" role="table" aria-label="Os bairros e vilas de Parauapebas">
            <div class="cab" role="row"><span role="columnheader">Bairro ou vila</span><span role="columnheader">Pela ficha</span><span role="columnheader">No mapa</span><span role="columnheader"><span class="so-leitor">Mudar</span></span></div>
            {#each naTabela as b (b.bairroId)}
              <div class="linha" role="row" class:sel={editando?.bairroId === b.bairroId}>
                <span role="cell" class="nome">{b.nome}{#if b.rural}<small> · zona rural</small>{/if}</span>
                <span role="cell">{membros(b.membros)}</span>
                <span role="cell"><Etiq tom={b.posto ? "verde" : "ouro"}>{b.posto ? "posto" : "falta pôr"}</Etiq></span>
                <span role="cell"><Mais rotulo={`Mudar ${b.nome}`} onclick={() => mudar(b)}>Mudar</Mais></span>
              </div>
            {/each}
            {#if !naTabela.length}<p class="vazio">Nenhum bairro com “{busca.trim()}”. Para pôr na lista, “Bairro novo”.</p>{/if}
          </div>
        </div>
        <div class="dir">
          {@render formulario()}
          {@render pedidos()}
          {@render escritos()}
          {@render cartaoOndeFica()}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .bairros { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  @media (max-width: 960px) { .dois { grid-template-columns: minmax(0, 1fr); } }
  .esq, .dir, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .topo, .busca-cel { display: flex; gap: 8px; align-items: center; }
  .procurar { flex: 1; min-width: 0; height: 38px; border: 1px solid var(--sv-campo-borda); border-radius: 9px; background: var(--sv-campo); display: flex; align-items: center; gap: 8px; padding: 0 11px; color: var(--sv-suave); }
  .procurar input { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; font-size: 13.5px; color: var(--sv-texto); outline: none; height: 100%; }
  .procurar:focus-within { outline: 3px solid #FFB800; outline-offset: 1px; }
  .tab { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; }
  .cab, .linha { display: grid; grid-template-columns: minmax(0, 1.3fr) 104px 96px 56px; gap: 10px; padding: 0 16px; align-items: center; }
  .cab { height: 38px; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  .linha { min-height: 44px; border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-texto); }
  .linha.sel { background: #FFF8E1; box-shadow: inset 3px 0 0 #FFB800; }
  .linha > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .linha .nome { font-weight: 600; color: var(--sv-titulo); }
  .linha .nome small { font-weight: 400; color: var(--sv-suave); font-size: 11.5px; }
  .so-leitor { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .vazio, .nota { margin: 0; font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .vazio { padding: 12px 16px; border-top: 1px solid var(--sv-linha); }
  .lista { list-style: none; margin: 0; padding: 0; }
  .painel { list-style: none; display: flex; flex-direction: column; gap: 8px; padding: 8px 0 10px; border-top: 1px solid var(--sv-linha); }
  .botoes { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .marca { display: flex; align-items: center; gap: 8px; font-size: 13.5px; color: var(--sv-texto); min-height: 36px; }
  .marca input { width: 18px; height: 18px; accent-color: #FFB800; }
  .nums { display: flex; gap: 8px; }
  .nums div { flex: 1; min-width: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 7px 10px; line-height: 1.2; display: flex; flex-direction: column; }
  .nums strong { font-size: 19px; color: var(--sv-titulo); }
  .nums small { font-size: 11.5px; color: var(--sv-suave); }
  .lista-cel { list-style: none; margin: 0; padding: 0 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; }
  .lista-cel li + li { border-top: 1px solid var(--sv-linha); }
  .lista-cel button { font: inherit; width: 100%; display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 6px 0; background: transparent; border: 0; text-align: left; cursor: pointer; }
  .t { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .t strong { font-size: 14px; font-weight: 600; color: var(--sv-titulo); }
  .t small { font-size: 12px; color: var(--sv-suave); }
</style>
