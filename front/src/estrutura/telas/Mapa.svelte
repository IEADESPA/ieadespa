<!-- O MAPA (rodada 33, r33MapaLocal e r33MapaConta, aprovadas; o desenho da r32). Três jeitos, pelo nível de quem vê:
     - a congregação (r33MapaLocal): um ponto para cada membro dela (o nome ao tocar), o círculo dos 3 km, as igrejas e os pontos de culto; tocar num membro
       pega o alfinete dele, que a secretaria arrasta até a casa ("Movendo: Marta Souza", "Salvar o lugar", "Desfazer"); ao lado, quantos estão na casa, no
       meio do bairro e sem bairro, com os atalhos "Conferir os do meio do bairro" (pega o próximo) e "Escolher o bairro" (abre o endereço na ficha do membro);
     - a área e a Geral (r33MapaConta): só a contagem pelo bairro da ficha, sem nome de ninguém; a área vê as congregações dela em verde e as outras em cinza,
       com "Membros por bairro"; a Geral, todas em verde, com "Onde falta igreja".
     PARA CONFERIR (diário F9, itens 12 e 13): sem a busca pelo CEP e número, o ponto começa no meio do bairro ("Na casa" no lugar de "Pelo CEP e número");
     o desenho sem as ruas e o rio do desenho aprovado. No celular, pela regra dele de 11/12 (#163: toda função do notebook vai ao celular), também a
     legenda, os atalhos da congregação, a camada "Pontos de culto" da Geral, os 5 bairros mais perto da área e as fichas escritas à mão. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import Linha from "../partes/Linha.svelte";
  import Mais from "../partes/Mais.svelte";
  import Camadas from "../partes/Camadas.svelte";
  import Desenho from "../../comum/DesenhoMapa.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { inicio } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import { km, temLugar, type Contagem, type Lugar, type MapaCongregacao, type MembroNoMapa } from "../mapa";

  interface Props { celular: boolean; onnome: (n: string) => void }
  let { celular, onnome }: Props = $props();

  const nivel = $derived(inicio.dados?.nivel ?? null);
  const hoje = $derived(dataBr(inicio.dados?.hoje ?? null));
  const congregacaoId = $derived(nivel === "local" ? inicio.dados?.congregacoes[0]?.id ?? null : null);

  let local = $state<MapaCongregacao | null>(null);
  let conta = $state<Contagem | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    const n = nivel, id = congregacaoId;
    void tentativa;
    if (!n || (n === "local" && !id)) return;
    const ctl = new AbortController();
    local = null; conta = null; erro = "";
    void (async () => {
      if (n === "local") {
        const r = await pedir<MapaCongregacao>(`/estrutura-mapa/congregacao/${id}`, { sinal: ctl.signal });
        if (ctl.signal.aborted) return;
        if (r.ok) { local = r.dados; onnome(r.dados.congregacao.nome); } else { erro = r.mensagem; avisarFalha(r); }
      } else {
        const r = await pedir<Contagem>("/estrutura-mapa/contagem", { sinal: ctl.signal });
        if (ctl.signal.aborted) return;
        if (r.ok) conta = r.dados; else { erro = r.mensagem; avisarFalha(r); }
      }
    })();
    return () => ctl.abort();
  });

  // as camadas (r32Pils): todas ligadas ao abrir
  let desligadas = $state<ReadonlySet<string>>(new Set());
  const ligadas = $derived(new Set(["congregacao", "pontos", "membros", "raio", "congregacoes", "bairros"].filter((k) => !desligadas.has(k))));
  function trocar(k: string) { const s = new Set(desligadas); if (s.has(k)) s.delete(k); else s.add(k); desligadas = s; }
  const CAMADAS_LOCAL = [{ chave: "congregacao", rotulo: "Congregação" }, { chave: "pontos", rotulo: "Pontos de culto" }, { chave: "membros", rotulo: "Membros" }];

  // ---------- a congregação: o alfinete que se arrasta ----------
  let movendo = $state<{ membro: MembroNoMapa; de: Lugar; lugar: Lugar } | null>(null);
  let gravando = $state(false);
  function pegar(membroId: number) {
    const m = local?.membros.find((x) => x.membroId === membroId);
    if (!m || !temLugar(m)) return;
    movendo = { membro: m, de: { lat: m.lat, lng: m.lng }, lugar: { lat: m.lat, lng: m.lng } };
  }
  const meioDoBairro = $derived(local ? local.membros.filter((m) => m.origem === "MEIO_BAIRRO") : []);
  const semBairro = $derived(local ? local.membros.filter((m) => m.origem === "SEM_BAIRRO") : []);
  // "Conferir os do meio do bairro": pega o próximo da lista (depois do que está na mão)
  function proximoDoMeio() {
    const lista = meioDoBairro;
    if (!lista.length) return;
    const i = movendo ? lista.findIndex((m) => m.membroId === movendo!.membro.membroId) : -1;
    pegar(lista[(i + 1) % lista.length]!.membroId);
  }
  const moveu = $derived(!!movendo && (movendo.lugar.lat !== movendo.de.lat || movendo.lugar.lng !== movendo.de.lng));
  function desfazer() {
    if (!movendo) return;
    if (moveu) movendo = { ...movendo, lugar: movendo.de };
    else movendo = null;
  }
  async function salvar() {
    if (!movendo || !local || gravando) return;
    gravando = true;
    const { membro, lugar } = movendo;
    const r = await pedir<{ sucesso: true }>(`/estrutura-mapa/ponto/${membro.membroId}`, { metodo: "POST", corpo: { lat: lugar.lat, lng: lugar.lng } });
    gravando = false;
    if (!r.ok) { avisarFalha(r); return; }
    const membros = local.membros.map((m) => (m.membroId === membro.membroId ? { ...m, lat: lugar.lat, lng: lugar.lng, origem: "CASA" as const } : m));
    const quantos = (o: string) => membros.filter((m) => m.origem === o).length;
    local = { ...local, membros, resumo: { total: membros.length, naCasa: quantos("CASA"), meioDoBairro: quantos("MEIO_BAIRRO"), semBairro: quantos("SEM_BAIRRO"), bairroSemPonto: quantos("BAIRRO_SEM_PONTO") } };
    movendo = null;
    ponte().avisar(`O lugar da casa de ${membro.nome} foi guardado.`, "sucesso");
  }
  const rotuloDoAlfinete = $derived(movendo ? (celular ? movendo.membro.nome : `${movendo.membro.nome} · solte onde é a casa`) : "");
  // o quadro: a congregação, os pontos de culto, os membros até uns 15 km dela e o círculo inteiro
  const molduraLocal = $derived.by<Lugar[]>(() => {
    if (!local) return [];
    const c = local.congregacao;
    const perto = (l: Lugar) => !temLugar(c) || (Math.abs(l.lat - c.lat) < 0.14 && Math.abs(l.lng - c.lng) < 0.14);
    const lista: Lugar[] = [...local.membros.filter(temLugar), ...local.pontos.filter(temLugar)].filter(perto);
    if (temLugar(c)) {
      const d = (local.raioKm * 1.05) / 111.32;
      lista.push(c, { lat: c.lat + d, lng: c.lng }, { lat: c.lat - d, lng: c.lng });
    }
    return lista;
  });

  // ---------- a área e a Geral ----------
  const molduraConta = $derived.by<Lugar[]>(() => conta ? [...conta.bairros.filter(temLugar), ...conta.unidades.filter((u) => nivel === "geral" || u.nossa)] : []);
  const igrejasConta = $derived(conta ? conta.unidades.filter((u) => u.tipo === "CONGREGACAO").map((u) => ({ nome: u.nome, lat: u.lat, lng: u.lng, verde: u.nossa })) : []);
  const pontosConta = $derived(conta ? conta.unidades.filter((u) => u.tipo === "EXTENSAO") : []);
  const areaNome = $derived(inicio.dados?.areas[0]?.nome ?? "área");
  const fichas = (n: number) => (n === 1 ? "1 ficha" : `${n.toLocaleString("pt-BR")} fichas`);
  const linhaDoBairro = (b: Contagem["bairros"][number], i: number) => b.longe
    ? `${b.membros.toLocaleString("pt-BR")} · a igreja mais perto a ${km(b.distanciaKm)}`
    : `${b.membros.toLocaleString("pt-BR")} · a ${km(b.distanciaKm)}${i === 0 ? " da igreja" : ""}`;
  const porBairro = $derived(conta ? (() => {
    const perto = conta.bairros.filter((b) => !b.longe).slice(0, 5);
    const longe = conta.bairros.find((b) => b.longe);
    return longe ? [...perto, longe] : perto;
  })() : []);

  // o resumo da congregação (r33: "Pelo CEP e número", "No meio do bairro", "Sem bairro"; no celular, os rótulos curtos)
  const fatosLocal = $derived.by<(readonly [string, string])[]>(() => {
    if (!local) return [];
    const r = local.resumo;
    const n = (x: number) => x.toLocaleString("pt-BR");
    const linhas: (readonly [string, string])[] = [
      ["Na casa", `${n(r.naCasa)} de ${n(r.total)}`],
      [celular ? "Meio do bairro" : "No meio do bairro", celular ? n(r.meioDoBairro) : `${n(r.meioDoBairro)}: falta levar até a casa`],
      ["Sem bairro", celular ? n(r.semBairro) : `${n(r.semBairro)}: falta escolher`]
    ];
    if (r.bairroSemPonto) linhas.push([celular ? "Bairro sem o meio" : "No bairro sem o meio", celular ? n(r.bairroSemPonto) : `${n(r.bairroSemPonto)}: a Geral marca`]);
    return linhas;
  });

  function abrirEndereco() {
    const m = semBairro[0];
    if (m) ponte().abrirMembros({ tela: "endereco", id: m.membroId });
  }
</script>

{#snippet legenda(k: "local" | "area" | "geral")}
  <div class="legenda">
    <span><i class="bola verde"></i>congregação</span>
    <span><i class="quad"></i>ponto de culto</span>
    {#if k === "local"}{#if !local?.membrosOcultos}<span><i class="bola azul"></i>membro (o nome ao tocar)</span>{/if}<span><i class="traco"></i>{local?.raioKm.toLocaleString("pt-BR")} km</span>
    {:else}<span><i class="bola contagem"></i>membros por bairro</span>{/if}
    {#if k === "area"}<span><i class="bola cinza"></i>outras áreas</span>{/if}
  </div>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if nivel === "local" && !congregacaoId}
  <Estado tipo="vazio" texto="Nenhuma congregação no seu alcance." />
{:else if local}
  {@const c = local.congregacao}
  {@const r = local.resumo}
  {@const camadas = [...CAMADAS_LOCAL.filter((x) => !local!.membrosOcultos || x.chave !== "membros"), { chave: "raio", rotulo: `${local.raioKm.toLocaleString("pt-BR")} km` }]}
  {@const desenho = { largura: celular ? 362 : 620, altura: celular ? 262 : 560 }}
  {#snippet mapaLocal()}
    <Desenho largura={desenho.largura} altura={desenho.altura} moldura={molduraLocal} rotulo={`O mapa de ${c.nome}: ${r.total} membros`}
      bairros={local!.bairros} igrejas={[...(ligadas.has("congregacao") && temLugar(c) ? [{ nome: c.nome, lat: c.lat, lng: c.lng, verde: true, principal: true }] : []), ...(ligadas.has("congregacao") ? local!.igrejas.map((g) => ({ ...g, verde: false })) : [])]}
      pontos={ligadas.has("pontos") ? local!.pontos : []} membros={ligadas.has("membros") ? local!.membros.filter((m) => m.membroId !== movendo?.membro.membroId) : []}
      raio={ligadas.has("raio") && temLugar(c) ? { lat: c.lat, lng: c.lng, km: local!.raioKm } : null}
      arrasto={movendo ? { lugar: movendo.lugar, de: movendo.de, rotulo: rotuloDoAlfinete, rotuloLargura: Math.max(110, Math.round(rotuloDoAlfinete.length * 6.6 + 18)) } : null}
      onescolher={pegar} onmover={(l) => { if (movendo) movendo = { ...movendo, lugar: l }; }} />
  {/snippet}
  {#snippet cartaoMovendo()}
    {#if movendo}
      {@const m = movendo.membro}
      <Cartao titulo={`Movendo: ${m.nome}`}>
        {#snippet direita()}<Etiq tom="ouro">arrastando</Etiq>{/snippet}
        <p class="nota">{m.casa ? `${m.casa}. ` : ""}{m.origem === "CASA" ? "O alfinete já estava na casa." : "O alfinete estava no meio do bairro."}</p>
        <div class="botoes">
          <span class="b1"><Botao tipo="ouro" icone="check" largo tam={celular ? "grande" : "normal"} ocupado={gravando} desligado={!moveu} onclick={() => void salvar()}>Salvar o lugar</Botao></span>
          <span class="b2"><Botao tipo="linha" icone="voltar" largo tam={celular ? "grande" : "normal"} desligado={gravando} onclick={desfazer}>Desfazer</Botao></span>
        </div>
      </Cartao>
    {/if}
  {/snippet}
  {#snippet cartaoMembros()}
    <Cartao titulo={`Os membros de ${c.nome}`}>
      <Fatos {celular} linhas={fatosLocal} />
      {#if local!.membrosOcultos}<p class="nota">Cada membro no mapa, com o nome e a casa, só quem vê o cadastro (Membros) da congregação.</p>
      {:else if r.meioDoBairro || r.semBairro}
        <ul class="atalhos">
          {#if r.meioDoBairro}
            <Linha icone="mapa" tom="ouro" alt={52} quebra titulo={`Conferir os ${r.meioDoBairro} do meio do bairro`} sub="arraste cada alfinete até a casa">
              {#snippet direita()}<Mais onclick={proximoDoMeio} rotulo="Pegar o próximo alfinete do meio do bairro">Abrir ›</Mais>{/snippet}
            </Linha>
          {/if}
          {#if r.semBairro}
            <Linha icone="pessoa" tom="ouro" alt={52} quebra titulo={`Escolher o bairro de ${fichas(r.semBairro)}`} sub="na lista de Parauapebas">
              {#snippet direita()}<Mais onclick={abrirEndereco} rotulo="Abrir o endereço da primeira ficha sem bairro">Abrir ›</Mais>{/snippet}
            </Linha>
          {/if}
        </ul>
      {/if}
    </Cartao>
  {/snippet}
  <div class="mapa" class:celular>
    {#if celular}
      <Camadas {camadas} {ligadas} ontrocar={trocar} />
      {@render mapaLocal()}
      {@render legenda("local")}
      {@render cartaoMovendo()}
      {@render cartaoMembros()}
    {:else}
      <Cabecalho titulo={`O mapa de ${c.nome}`} sub={`o ponto de cada membro sai da ficha · só a congregação vê · ${hoje}`}>
        {#snippet acoes()}<Camadas {camadas} {ligadas} ontrocar={trocar} />{/snippet}
      </Cabecalho>
      <div class="lado-a-lado">
        <div class="quadro">{@render mapaLocal()}</div>
        <div class="coluna">{@render legenda("local")}{@render cartaoMovendo()}{@render cartaoMembros()}</div>
      </div>
    {/if}
  </div>
{:else if conta}
  {@const k = conta.nivel === "geral" ? "geral" : "area"}
  {@const camadas = k === "geral"
    ? [{ chave: "cidade", rotulo: "Parauapebas ▾", fixa: true }, { chave: "congregacoes", rotulo: celular ? "Igrejas" : "Congregações" }, { chave: "pontos", rotulo: "Pontos de culto" }, { chave: "bairros", rotulo: "Por bairro" }]
    : [{ chave: "congregacoes", rotulo: "Congregações" }, { chave: "pontos", rotulo: "Pontos de culto" }, { chave: "bairros", rotulo: "Por bairro" }]}
  {@const desenho = { largura: celular ? 362 : 620, altura: celular ? (k === "area" ? 236 : 246) : 580 }}
  {#snippet mapaConta()}
    <Desenho largura={desenho.largura} altura={desenho.altura} moldura={molduraConta} contagem={ligadas.has("bairros")}
      rotulo={k === "area" ? `O mapa da ${areaNome}: os membros por bairro` : "O mapa da igreja toda: os membros por bairro"}
      bairros={conta!.bairros} igrejas={ligadas.has("congregacoes") ? igrejasConta : []} pontos={ligadas.has("pontos") ? pontosConta : []} />
  {/snippet}
  {#snippet nota()}
    <div class="aviso" role="note"><Icone nome="ajudaQ" tam={17} traco={2} />
      <span>
        {#if k === "area"}<strong>{fichas(conta!.semBairro)} da área sem bairro na lista</strong> não entram na contagem. Cada congregação escolhe o bairro na ficha.
        {:else}<strong>{fichas(conta!.semBairro)} sem bairro na lista</strong> não entram na contagem{#if conta!.escritos}{conta!.escritos === conta!.semBairro ? " (escritas à mão antes da lista)" : ` (${fichas(conta!.escritos)} escritas à mão antes da lista)`}{/if}. Passar para a lista em “Bairros da cidade”.{/if}
      </span>
    </div>
  {/snippet}
  {#snippet lado()}
    {#if k === "area"}
      <Cartao titulo="Membros por bairro">
        {#snippet direita()}<Etiq tom="azul">pela ficha</Etiq>{/snippet}
        {#if porBairro.length}
          <ul class="lista">{#each porBairro as b, i (b.bairroId)}<Linha icone="casa" tom={b.longe ? "ouro" : "verde"} alt={celular ? 38 : 42} titulo={b.nome} sub={linhaDoBairro(b, i)} />{/each}</ul>
        {:else}<p class="nota">Nenhum membro da área com o bairro da lista ainda.</p>{/if}
      </Cartao>
    {:else}
      <Cartao titulo="Onde falta igreja">
        {#snippet direita()}<Etiq tom="ouro">{conta!.ondeFalta.length === 1 ? "1 bairro" : `${conta!.ondeFalta.length} bairros`}</Etiq>{/snippet}
        {#if conta!.ondeFalta.length}
          <ul class="lista">{#each conta!.ondeFalta as b (b.nome)}<Linha icone="alvo" tom="ouro" alt={celular ? 40 : 46} titulo={b.temPonto ? `${b.nome} · tem ponto de culto` : b.nome}
            sub={`${b.membros.toLocaleString("pt-BR")} membros · a igreja mais perto a ${km(b.distanciaKm)}`} />{/each}</ul>
        {:else}<p class="nota">Todo bairro com membros tem uma congregação a até {conta!.raioKm.toLocaleString("pt-BR")} km.</p>{/if}
      </Cartao>
    {/if}
  {/snippet}
  <div class="mapa" class:celular>
    {#if celular}
      <Camadas {camadas} {ligadas} ontrocar={trocar} />
      {@render mapaConta()}
      {@render legenda(k)}
      {@render nota()}
      {@render lado()}
    {:else}
      <Cabecalho titulo={k === "area" ? `O mapa da ${areaNome}` : "O mapa da igreja toda"}
        sub={`${k === "area" ? `as ${conta.congregacoes.total} congregações da área e os membros por bairro` : `em Parauapebas, ${conta.congregacoes.naCidade} das ${conta.congregacoes.total} congregações`} · a contagem é pelo bairro da ficha · ${hoje}`}>
        {#snippet acoes()}<Camadas {camadas} {ligadas} ontrocar={trocar} />{/snippet}
      </Cabecalho>
      <div class="lado-a-lado">
        <div class="quadro">{@render mapaConta()}</div>
        <div class="coluna">{@render legenda(k)}{@render nota()}{@render lado()}</div>
      </div>
    {/if}
  </div>
{:else}
  <Estado tipo="carregando" linhas={6} />
{/if}

<style>
  .mapa { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .lado-a-lado { display: flex; gap: 16px; align-items: flex-start; }
  .quadro { flex: 0 1 620px; min-width: 0; }
  .coluna { flex: 1 1 260px; min-width: 240px; display: flex; flex-direction: column; gap: 10px; }
  @media (max-width: 900px) { .lado-a-lado { flex-direction: column; } .quadro, .coluna { flex: none; width: 100%; } }
  .legenda { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 12px; color: var(--sv-texto); }
  .legenda span { display: flex; align-items: center; gap: 6px; }
  .legenda i { display: block; flex: none; }
  .bola { width: 12px; height: 12px; border-radius: 10px; }
  .verde { background: #15803D; }
  .azul { background: #1D4ED8; }
  .cinza { background: #9CA3AF; }
  .contagem { background: rgba(29, 78, 216, .45); }
  .quad { width: 12px; height: 12px; border-radius: 3px; background: #FFB800; }
  .traco { width: 14px; height: 0; border-top: 2px dashed #15803D; }
  .nota { margin: 0; font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .botoes { display: flex; gap: 10px; padding-top: 4px; }
  .b1 { flex: 1.3; display: flex; }
  .b2 { flex: 1; display: flex; }
  .atalhos, .lista { list-style: none; margin: 0; padding: 0; }
  .atalhos { border-top: 1px solid var(--sv-linha); }
  .aviso { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); font-size: 13px; line-height: 1.4; color: var(--sv-texto); }
  .aviso :global(svg) { flex: none; color: var(--sv-link); }
  .aviso strong { color: var(--sv-titulo); }
</style>
