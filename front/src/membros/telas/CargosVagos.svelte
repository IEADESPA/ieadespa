<!-- OS CARGOS VAGOS (r29-vagos, com a nota da r31): quem sai deixa o cargo vago na hora. A congregação vê os seus; a área, os que ela preenche e o panorama das
     congregações; a Geral, os gerais e o dirigente que falta, e o panorama por área. "Preencher ›" abre o lugar na Estrutura. As escalas e a EBD ficam de fora
     enquanto os módulos delas não abrem. -->
<script lang="ts">
  import { ponte } from "../../comum/ponte";
  import { dataBr, plural } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { lerVagos, nomeDoCargo, subDoCargo, iconeDoCargo, osDeQuemOlha, porCongregacao, porArea, lugarNaEstrutura, type LinhaDoVago, type VagosEmMembros } from "../vagos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const MOSTRA = 6;
  let dados = $state<VagosEmMembros | null>(null);
  let erro = $state("");
  let todos = $state(false);
  async function ler(): Promise<void> {
    erro = "";
    const r = await lerVagos();
    if (r.ok) dados = r.dados; else erro = r.mensagem;
  }
  void ler();

  const meus = $derived(dados ? osDeQuemOlha(dados) : []);
  const textos = $derived.by(() => {
    if (!dados) return null;
    const hoje = dataBr(dados.hoje);
    const volta = "Quem saiu e voltar não recebe o cargo de volta: para ter cargo de novo, faz o caminho inteiro.";
    if (dados.nivel === "geral") return { titulo: "Cargos vagos da Igreja toda", sub: `quem saiu deixou o cargo vago sozinho; quem cuida de cada nível preenche · ${hoje}`,
      lista: "Os que a Geral pode preencher", dentro: "O dirigente que falta, a Geral ou o pastor da área põe, direto.",
      nota: "A Geral preenche os cargos gerais e pode pôr o dirigente que falta; a diretoria das congregações e das áreas, quem cuida daquele nível." };
    if (dados.nivel === "area") return { titulo: `Cargos vagos ${dados.onde}`, sub: `os da área e o dirigente que falta, o pastor da área; a diretoria das congregações, cada dirigente · ${hoje}`,
      lista: "Os que você preenche", dentro: celular ? "O dirigente que falta, você ou a Geral põe, direto."
        : "Os cargos da área, o pastor da área preenche. O dirigente que falta numa congregação, você ou a Geral põe, direto.",
      nota: "A diretoria de cada congregação, o dirigente preenche; a área acompanha." };
    return { titulo: `Cargos vagos ${dados.onde}`, sub: `quem sai deixa o cargo vago na hora; a diretoria da congregação, o dirigente preenche · ${hoje}`,
      lista: "Cargos vagos", dentro: "", nota: volta };
  });
  const abrir = (l: LinhaDoVago): void => {
    const p = ponte();
    if (p.abrirEstrutura) p.abrirEstrutura(lugarNaEstrutura(l)); else p.avisar("Abra a Estrutura no menu principal para preencher o cargo.", "erro");
  };
</script>

{#snippet lista(titulo: string, dentro: string, v: VagosEmMembros)}
  <Cartao {titulo} pad={celular ? "justo" : "normal"}>
    {#snippet direita()}<Chip tom="info">{meus.length}</Chip>{/snippet}
    {#if !meus.length}<p class="nota">{v.nivel === "local" ? "Nenhum cargo vago." : "Nenhum cargo esperando você."}</p>{:else}
      <ul class="cargos">
        {#each todos ? meus : meus.slice(0, MOSTRA) as l (l.chave)}
          <li><span class="ic"><Icone nome={iconeDoCargo(l)} tam={17} traco={2} /></span>
            <span class="txt"><strong>{nomeDoCargo(v, l)}</strong><small>{subDoCargo(l)}</small></span>
            {#if l.voce}<button type="button" class="link" aria-label="Preencher: {nomeDoCargo(v, l)}" onclick={() => abrir(l)}>Preencher ›</button>{/if}</li>
        {/each}
      </ul>
      {#if meus.length > MOSTRA && !todos}<button type="button" class="link" onclick={() => (todos = true)}>Ver todos ({meus.length}) ›</button>{/if}
    {/if}
    {#if dentro}<p class="nota">{dentro}</p>{/if}
  </Cartao>
{/snippet}
{#snippet nota(texto: string)}
  <p class="nota">{celular ? "Preencher abre o cargo na Estrutura, onde ficam a diretoria e os cargos." : "Preencher abre o cargo na Estrutura, onde ficam cadastrados a diretoria e os cargos."}{celular && dados?.nivel !== "local" ? "" : ` ${texto}`}</p>
{/snippet}

<div class="vagos" class:celular>
  {#if erro && !dados}
    <Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
  {:else if !dados || !textos}
    <Estado tipo="carregando" linhas={5} />
  {:else}
    {@const v = dados}
    {@const t = textos}
    {#if !celular}<Cabecalho titulo={t.titulo} sub={t.sub} />{/if}
    <div class="grade {v.nivel}">
      <div class="coluna">{@render lista(t.lista, t.dentro, v)}{#if !celular}{@render nota(t.nota)}{/if}</div>
      {#if v.nivel !== "local"}
        <div class="coluna">
          {#if !celular}<h2>{v.nivel === "geral" ? "Por área (os das congregações e das áreas)" : "As congregações da área"}</h2>{/if}
          {#if v.nivel === "geral"}
            {#if celular}<ul class="painel">{#each porArea(v) as a (a.nome)}<li><span class="txt"><strong>{a.nome}</strong><small>{a.vagos} {plural(a.vagos, "vago", "vagos")} · {a.atrasados} há mais de 30 dias</small></span></li>{/each}</ul>
            {:else}<table><thead><tr><th>Área</th><th>Vagos</th><th>Há mais de 30 dias</th></tr></thead>
              <tbody>{#each porArea(v) as a (a.nome)}<tr><td class="nome">{a.nome}</td><td class="sv-num">{a.vagos}</td><td>{#if a.atrasados}<Chip tom="atrasado">{a.atrasados}</Chip>{:else}<span class="zero">0</span>{/if}</td></tr>{/each}</tbody></table>{/if}
          {:else if celular}<ul class="painel">{#each porCongregacao(v) as c (c.nome)}<li><span class="txt"><strong>{c.nome}</strong><small>{c.texto}</small></span><Chip tom={c.tom}>{c.vagos}</Chip></li>{/each}</ul>
          {:else}<table class="area"><thead><tr><th>Congregação</th><th>Vagos</th><th>O mais antigo</th></tr></thead>
            <tbody>{#each porCongregacao(v) as c (c.nome)}<tr><td class="nome">{c.nome}</td><td><Chip tom={c.tom}>{c.vagos}</Chip></td><td>{c.texto}</td></tr>{/each}</tbody></table>
          {/if}
        </div>
      {/if}
    </div>
    {#if celular}{@render nota(t.nota)}{/if}
  {/if}
</div>

<style>
  .vagos { display: flex; flex-direction: column; gap: 14px; }
  .celular.vagos { gap: 10px; }
  .grade { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 14px; align-items: start; }
  .grade.local { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .grade.area { grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); }
  .celular .grade { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .coluna { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  h2 { margin: 0; font-size: 14.5px; font-weight: 700; color: var(--sv-titulo); }
  .cargos { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 5px 0; border-top: 1px solid var(--sv-linha); }
  li:first-child { border-top: 0; }
  .ic { width: 32px; height: 32px; border-radius: 9px; flex: none; display: flex; align-items: center; justify-content: center; background: var(--sv-mod-fundo); color: var(--sv-mod); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .txt strong { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); }
  .txt small { font-size: 12px; color: var(--sv-suave); }
  .link { flex: none; align-self: center; min-height: 36px; padding: 0; border: 0; background: none; font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); cursor: pointer; white-space: nowrap; }
  .celular .link { min-height: 44px; padding: 0 4px; }
  .painel { list-style: none; margin: 0; padding: 2px 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .painel li { min-height: 46px; }
  table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  th { height: 38px; padding: 0 0 0 16px; text-align: left; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  td { height: 44px; padding: 4px 0 4px 16px; border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-texto); overflow-wrap: anywhere; }
  .nome { font-weight: 600; color: var(--sv-titulo); }
  th:nth-child(2) { width: 90px; }
  .area th:nth-child(3) { width: 48%; }
  .zero { color: var(--sv-suave); }
  .celular .cargos ~ .nota { padding-bottom: 8px; }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
</style>
