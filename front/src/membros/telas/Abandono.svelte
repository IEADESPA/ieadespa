<!-- ABANDONO (r29-abandono e r31-abandono): a secretaria da congregação vê quem passou de 90 dias sem comunhão e pede; a área acompanha onde está cada caso; a
     Geral confere e leva à Câmara de liderança. No notebook, a lista e o caso lado a lado; no celular, o caso abre na tela dele. -->
<script lang="ts">
  import { tick } from "svelte";
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Caminho from "../../comum/Caminho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Estado from "../../comum/Estado.svelte";
  import CartaoDoCaso from "../partes/CartaoDoCaso.svelte";
  import LinhaPessoa from "../partes/LinhaPessoa.svelte";
  import PedirAbandono from "../partes/PedirAbandono.svelte";
  import { ir, cuidaDoCadastro, presoNaCongregacao, nomeDaCongregacao } from "../estado.svelte";
  import { diaCurto } from "../saidas";
  import { lerPainel, lerCaso, PASSOS, passoDe, etiqueta, naCongregacao, type Caso, type CasoNaLista, type NoRadar, type PainelDoAbandono } from "../abandono";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const local = presoNaCongregacao();
  const daGeral = ponte().sessao().geral;
  const agir = cuidaDoCadastro();
  let dados = $state<PainelDoAbandono | null>(null);
  let erro = $state("");
  let pedindo = $state<number | null>(null);     // a pessoa do pedido aberto (a secretaria da congregação)
  let casoId = $state<number | null>(null);
  let caso = $state<Caso | null>(null);
  let erroCaso = $state("");
  let congregacao = $state("");
  let painelDoPedido = $state<HTMLElement | null>(null);

  let seq = 0;
  async function abrirCaso(id: number): Promise<void> {
    if (celular) { ir({ tela: "casoAbandono", id }); return; }
    const meu = ++seq;
    pedindo = null; casoId = id; erroCaso = "";
    if (caso?.id !== id) caso = null;
    const r = await lerCaso(id);
    if (meu !== seq) return;
    if (r.ok) caso = r.dados.caso; else { caso = null; erroCaso = r.mensagem; }
  }
  async function escolher(membroId: number): Promise<void> {
    seq++; casoId = null; caso = null; pedindo = membroId;
    if (celular) { await tick(); painelDoPedido?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  }
  async function ler(abrir: number | null = null): Promise<void> {
    erro = "";
    const r = await lerPainel();
    if (!r.ok) { erro = r.mensagem; return; }
    dados = r.dados;
    pedindo = null; casoId = null; caso = null;
    const primeiroNoRadar = agir ? r.dados.radar[0] : undefined;
    const primeiroCaso = daGeral ? r.dados.casos.filter((c) => c.onde === "GERAL").at(-1) ?? r.dados.casos.find((c) => c.onde === "CAMARA") : r.dados.casos[0];
    if (abrir !== null && !celular) await abrirCaso(abrir);
    else if (abrir === null && primeiroNoRadar) pedindo = primeiroNoRadar.membroId;
    else if (!celular && primeiroCaso && (daGeral || local)) await abrirCaso(primeiroCaso.id);
  }
  void ler();

  // a Geral confere do prazo mais antigo para o mais novo
  const paraConferir = $derived((dados?.casos ?? []).filter((c) => c.onde === "GERAL").sort((a, b) => (a.prazoAte ?? "").localeCompare(b.prazoAte ?? "")));
  const naCamara = $derived((dados?.casos ?? []).filter((c) => c.onde === "CAMARA"));
  const comRecurso = $derived((dados?.casos ?? []).filter((c) => c.onde === "APROVADO" && c.recursoAte && c.recursoAte >= (dados?.hoje ?? "")));
  const congregacoes = $derived(dados?.congregacoes ?? []);
  const nomeArea = $derived(congregacoes.length && congregacoes.every((c) => c.area && c.area === congregacoes[0]?.area) ? congregacoes[0]?.area ?? "" : "");
  const daArea = $derived((dados?.casos ?? []).filter((c) => !congregacao || c.congregacao === congregacao));
  const quantos = (...onde: readonly CasoNaLista["onde"][]): number => daArea.filter((c) => onde.includes(c.onde)).length;
  const numeros = $derived<readonly (readonly [number, string])[]>(celular
    ? [[quantos("PRAZO"), "correndo"], [quantos("GERAL", "CAMARA"), "Geral/Câmara"], [quantos("APROVADO"), "aprovados"]]
    : [[quantos("PRAZO"), "15 dias correndo"], [quantos("GERAL", "CAMARA"), "na Geral ou na Câmara"], [quantos("APROVADO"), "aprovados"], [quantos("ARQUIVADO"), "arquivados"]]);
  // o passo de agora: o do que está aberto na tela; na área, o mais adiantado dos que ainda correm
  const passo = $derived.by<number>(() => {
    if (pedindo !== null) return 1;
    const escolhido = dados?.casos.find((c) => c.id === casoId);
    if (escolhido) return passoDe(escolhido.onde);
    if (daGeral) return paraConferir.length || !naCamara.length ? 3 : 4;
    return Math.max(1, ...(dados?.casos ?? []).filter((c) => ["PRAZO", "GERAL", "CAMARA"].includes(c.onde)).map((c) => passoDe(c.onde)));
  });
  const nomeLocal = $derived(nomeDaCongregacao(congregacoes[0]?.nome ?? ""));
  const subRadar = (r: NoRadar): string => `sem comunhão desde ${dataBr(r.desde)} · ${r.dias} dias${r.quisVoltarEm ? ` · em ${diaCurto(r.quisVoltarEm)} disse que quer voltar` : ""}`;
  const subGeral = (c: CasoNaLista): string => [c.area, c.congregacao, celular ? `venceu em ${diaCurto(c.prazoAte ?? "")}` : `prazo vencido em ${diaCurto(c.prazoAte ?? "")}`].filter(Boolean).join(" · ");
</script>

{#snippet caminho()}<Caminho passos={PASSOS} agora={passo} {celular} rotulo="O caminho do abandono" />{/snippet}
{#snippet aberto(d: PainelDoAbandono)}
  {#if pedindo !== null}{#key pedindo}<PedirAbandono membroId={pedindo} {celular} onpedido={(id) => void ler(id)} />{/key}
  {:else if casoId !== null}
    {#if caso && caso.onde === "APROVADO"}{@const id = caso.id}<Cartao titulo="{caso.nome} · abandono">
        {#snippet direita()}<Chip tom="atrasado">aprovado na Câmara</Chip>{/snippet}
        <p class="nota">{etiqueta(caso).texto.replace(/^a/, "A")}.</p><div><Botao icone="seta" onclick={() => ir({ tela: "casoAbandono", id })}>Abrir o caso</Botao></div></Cartao>
    {:else if caso}{#key caso.id}<CartaoDoCaso {caso} decide={d.decide} euId={d.euId} {celular} onmudou={() => void ler()} />{/key}
    {:else}<Cartao>{#if erroCaso}<Estado tipo="erro" texto={erroCaso} />{:else}<Estado tipo="carregando" linhas={4} />{/if}</Cartao>{/if}
  {/if}
{/snippet}

<div class="abandono" class:celular>
  {#if erro && !dados}
    <Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
  {:else if !dados}
    <Estado tipo="carregando" linhas={5} />
  {:else}
    {@const d = dados}
    {#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
    {#if daGeral}
      {#if !celular}<Cabecalho titulo="Abandono" sub={`Secretaria Geral · Igreja toda · a Geral confere, e a Câmara de liderança aprova · ${dataBr(d.hoje)}`} />{/if}
      {@render caminho()}
      <div class="duas">
        <div class="coluna">
          <Cartao titulo="Para a Geral conferir">
            {#snippet direita()}<Chip tom="pendente">{paraConferir.length}</Chip>{/snippet}
            {#if !paraConferir.length}<Estado tipo="vazio" texto="Nenhum caso para conferir agora." />{/if}
            <div class="linhas">{#each paraConferir as c (c.id)}
              <LinhaPessoa nome={c.nome} sub={subGeral(c)} departamento={c.departamento} escolhida={!celular && casoId === c.id} onclick={() => void abrirCaso(c.id)}>
                {#snippet direita()}{#if celular}<span class="mais">Abrir ›</span>{/if}{/snippet}</LinhaPessoa>{/each}</div>
          </Cartao>
          {#if celular}<Aviso tom="info">A Geral confere e leva à Câmara de liderança. Só vale depois de aprovado na reunião.</Aviso>
          {:else}<p class="nota">Quem pediu não confere. Devolver: escreva o motivo, e a congregação vê.</p>{/if}
          {#if naCamara.length}
            <Cartao titulo="Aguardando a Câmara">
              {#snippet direita()}<Chip tom="info">{naCamara.length}</Chip>{/snippet}
              <div class="linhas">{#each naCamara as c (c.id)}
                <LinhaPessoa nome={c.nome} sub={[c.area, c.congregacao, `conferido ${diaCurto(c.conferidoEm ?? "")}`].filter(Boolean).join(" · ")} departamento={c.departamento}
                  escolhida={!celular && casoId === c.id} onclick={() => void abrirCaso(c.id)} />{/each}</div>
              {#if d.decide}<Botao icone="check" largo onclick={() => ir({ tela: "reuniaoCamara" })}>Registrar a reunião da Câmara</Botao>{/if}
            </Cartao>
          {/if}
          {#if comRecurso.length}
            <Cartao titulo="Aprovados, com o prazo do recurso">
              {#snippet direita()}<Chip tom="atrasado">{comRecurso.length}</Chip>{/snippet}
              <div class="linhas">{#each comRecurso as c (c.id)}
                <LinhaPessoa nome={c.nome} sub={[c.congregacao, `recurso até ${diaCurto(c.recursoAte ?? "")}`].filter(Boolean).join(" · ")} departamento={c.departamento}
                  onclick={() => ir({ tela: "casoAbandono", id: c.id })} />{/each}</div>
            </Cartao>
          {/if}
        </div>
        {#if !celular}<div class="coluna">{@render aberto(d)}</div>{/if}
      </div>
    {:else if local}
      {#if !celular}<Cabecalho titulo="Abandono" sub={`90 dias sem comunhão: a congregação pede, a Geral confere e a Câmara de liderança aprova · ${nomeLocal} · ${dataBr(d.hoje)}`} />{/if}
      {@render caminho()}
      <div class="duas">
        <div class="coluna">
          <Cartao titulo="Passaram de 90 dias sem comunhão">
            {#snippet direita()}<Chip tom="pendente">{d.radar.length}</Chip>{/snippet}
            {#if !d.radar.length}<Estado tipo="vazio" texto="Ninguém passou de 90 dias sem comunhão." />{/if}
            <div class="linhas">{#each d.radar as r (r.membroId)}
              <LinhaPessoa nome={r.nome} sub={subRadar(r)} departamento={r.departamento} escolhida={!celular && pedindo === r.membroId} onclick={agir ? () => void escolher(r.membroId) : undefined}>
                {#snippet direita()}{#if agir}<span class="mais">Pedir ›</span>{/if}{/snippet}</LinhaPessoa>{/each}</div>
          </Cartao>
          {#if !celular}<p class="nota">A lista sai sozinha: quem está sem comunhão há mais de 90 dias. Só a secretaria da congregação pede.</p>{/if}
          {#if celular && pedindo !== null}<div class="coluna" bind:this={painelDoPedido}>{@render aberto(d)}</div>{/if}
          {#if d.casos.length}
            <Cartao titulo="Os pedidos de {nomeLocal}">
              <div class="linhas">{#each d.casos as c (c.id)}{@const l = naCongregacao(c, d.hoje)}
                <LinhaPessoa nome={c.nome} sub={l.sub} departamento={c.departamento} escolhida={!celular && casoId === c.id} onclick={() => void abrirCaso(c.id)}>
                  {#snippet direita()}<Chip tom={l.tom}>{l.texto}</Chip>{/snippet}</LinhaPessoa>{/each}</div>
            </Cartao>
            {#if celular && naCamara.length}<Aviso tom="info"><strong>Aguardando a Câmara:</strong> só vale depois de aprovado na reunião. Até lá, a pessoa continua no rol.</Aviso>{/if}
          {/if}
        </div>
        {#if !celular}<div class="coluna">{@render aberto(d)}</div>{/if}
      </div>
    {:else}
      {#if !celular}
        <Cabecalho titulo={nomeArea ? `Abandono na ${nomeArea}` : "Abandono"} sub={`a área acompanha; a congregação pede, a Geral confere e a Câmara de liderança aprova · ${dataBr(d.hoje)}`}>
          {#snippet acoes()}<Escolha rotulo="Congregação" estilo="campo" valor={congregacao} onescolher={(v) => (congregacao = v ?? "")}
            opcoes={[{ valor: "", rotulo: `As ${congregacoes.length}${nomeArea ? ` da ${nomeArea}` : " congregações"}` }, ...congregacoes.map((c) => ({ valor: c.nome, rotulo: nomeDaCongregacao(c.nome) }))]} />{/snippet}
        </Cabecalho>
        {@render caminho()}
      {/if}
      <div class="nums">{#each numeros as [v, rotulo] (rotulo)}<div class="num"><strong class="sv-num">{v}</strong><span>{rotulo}</span></div>{/each}</div>
      {#if !daArea.length}<Estado tipo="vazio" texto={d.casos.length ? "Nenhum caso nesta congregação." : "Nenhum caso de abandono nas congregações da área."} />
      {:else if celular}
        <ul class="lista">{#each daArea as c (c.id)}{@const e = etiqueta(c)}<li>
          <button type="button" class="quem" onclick={() => void abrirCaso(c.id)}><strong>{c.nome}</strong><small>{c.congregacao}{c.semComunhaoDesde ? ` · desde ${dataBr(c.semComunhaoDesde)}` : ""}</small></button><Chip tom={e.tom}>{e.curto}</Chip></li>{/each}</ul>
      {:else}
        <table class="tab"><thead><tr><th>Nome</th><th>Congregação</th><th>Sem comunhão desde</th><th>Onde está</th></tr></thead>
          <tbody>{#each daArea as c (c.id)}{@const e = etiqueta(c)}<tr>
            <td><button type="button" class="quem" onclick={() => ir({ tela: "casoAbandono", id: c.id })}><strong>{c.nome}</strong></button></td><td>{c.congregacao ?? ""}</td>
            <td class="sv-num">{dataBr(c.semComunhaoDesde)}</td><td><Chip tom={e.tom}>{e.texto}</Chip></td></tr>{/each}</tbody></table>
      {/if}
    {/if}
  {/if}
</div>

<style>
  .abandono { display: flex; flex-direction: column; gap: 14px; }
  .celular.abandono { gap: 10px; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 14px; align-items: start; }
  .celular .duas { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .coluna { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .linhas { display: flex; flex-direction: column; margin: 0 -8px; }
  .linhas > :global(* + *) { border-top: 1px solid var(--sv-linha); }
  .mais { font-size: 12.5px; font-weight: 700; color: var(--sv-link); white-space: nowrap; }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .nums { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 10px; }
  .celular .nums { gap: 8px; }
  .num { display: flex; flex-direction: column; gap: 2px; padding: 10px 14px; border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); background: var(--sv-sup); min-width: 0; }
  .celular .num { padding: 7px 10px; }
  .num strong { font-size: 24px; font-weight: 700; line-height: 1.2; color: var(--sv-titulo); }
  .celular .num strong { font-size: 18px; }
  .num span { font-size: 12.5px; color: var(--sv-suave); }
  .celular .num span { font-size: 11.5px; }
  .tab { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  .tab th { height: 38px; padding: 0 0 0 16px; text-align: left; font-size: 12.5px; font-weight: 700; line-height: 1.2; color: var(--sv-suave); background: var(--sv-fundo); }
  .tab td { height: 44px; padding: 4px 0 4px 16px; border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-texto); overflow-wrap: anywhere; }
  .tab th:nth-child(2) { width: 20%; } .tab th:nth-child(3) { width: 148px; } .tab th:nth-child(4) { width: 42%; }
  .lista { list-style: none; margin: 0; padding: 2px 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .lista li { display: flex; align-items: center; gap: 10px; min-height: 48px; border-top: 1px solid var(--sv-linha); }
  .lista li:first-child { border-top: 0; }
  .quem { flex: 1; min-width: 0; min-height: 36px; display: flex; flex-direction: column; justify-content: center; line-height: 1.3; padding: 0; border: 0; background: none; font: inherit; text-align: left; cursor: pointer; }
  .celular .quem { min-height: 44px; }
  .quem strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); }
  .quem:hover strong { text-decoration: underline; }
  .quem small { font-size: 12px; color: var(--sv-suave); }
</style>
