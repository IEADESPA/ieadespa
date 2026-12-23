<!-- QUEM SAIU (r29-guardado, a área): quem saiu do rol no escopo de quem olha e quando cada leva do apagamento acontece, ou já aconteceu. Ninguém mexe em nada. -->
<script lang="ts">
  import { dataBr, numero, plural } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Regua from "../partes/Regua.svelte";
  import { ir, escopo, presoNaCongregacao, nomeDaCongregacao } from "../estado.svelte";
  import { lerQuemSaiu, reguaDeHoje, etiquetaDaLeva, type Leva, type PaginaDeQuemSaiu, type QuemSaiuNaLista } from "../guardado";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let dados = $state<PaginaDeQuemSaiu | null>(null);
  let erro = $state("");
  let seq = 0;
  async function ler(pagina: number): Promise<void> {
    const meu = ++seq;
    erro = "";
    const r = await lerQuemSaiu(pagina);
    if (meu !== seq) return;
    if (r.ok) dados = r.dados; else erro = r.mensagem;
  }
  void ler(1);

  const sessao = ponte().sessao();
  const local = presoNaCongregacao();
  const areas = $derived([...new Set((escopo.resumo?.congregacoes ?? []).map((c) => c.area))]);
  const lugar = $derived(sessao.geral ? "da Igreja toda" : local ? `de ${nomeDaCongregacao(escopo.resumo?.congregacoes[0]?.nome ?? "")}` : areas.length === 1 && areas[0] ? `da ${areas[0]}` : "das suas congregações");
  const acompanha = $derived(sessao.geral ? "A Geral só acompanha." : local ? "A secretaria só acompanha." : "A área só acompanha.");
  const paginas = $derived(dados ? Math.max(1, Math.ceil(dados.total / dados.porPagina)) : 1);
</script>

{#snippet leva(i: QuemSaiuNaLista, l: Leva, hoje: string, comAno: boolean)}
  {@const e = etiquetaDaLeva(l, hoje, comAno)}
  {#if i.esperaRecurso && !l.feita}<Chip tom="pendente">espera o recurso</Chip>{:else}<Chip tom={e.tom}>{e.texto}</Chip>{/if}
{/snippet}

<div class="quem-saiu" class:celular>
  {#if erro && !dados}
    <Estado tipo="erro" texto={erro} ontentar={() => void ler(1)} />
  {:else if !dados}
    <Estado tipo="carregando" linhas={5} />
  {:else}
    {@const d = dados}
    {#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
    {#if celular}<Aviso tom="info">O apagamento é sozinho: em 30 dias e em 1 ano. {acompanha}</Aviso>
    {:else}
      <Cabecalho titulo={`Quem saiu ${lugar}`} sub={`o apagamento é sozinho: em 30 dias e em 1 ano; ficam para sempre o nome, a matrícula, o nascimento e a data da saída · ${dataBr(d.hoje)}`} />
      <Regua partes={reguaDeHoje(d.hoje)} {celular} />
    {/if}
    {#if !d.itens.length}<Estado tipo="vazio" texto="Ninguém saiu do rol com carta ou por abandono." />
    {:else if celular}
      <ul class="lista">{#each d.itens as i (i.membroId)}<li><button type="button" class="abre" onclick={() => ir({ tela: "guardado", id: i.membroId })}>
        <span class="quem"><strong>{i.nome}</strong><small>{local ? "" : `${i.congregacao ?? ""} · `}saiu em {dataBr(i.saiuEm)}</small></span>{@render leva(i, i.leva1.feita && i.leva2.feita ? i.leva2 : i.leva1, d.hoje, false)}</button></li>{/each}</ul>
    {:else}
      <table class="tab"><thead><tr><th>Nome</th><th>Congregação</th><th>Saiu em</th><th>30 dias</th><th>1 ano</th></tr></thead>
        <tbody>{#each d.itens as i (i.membroId)}<tr><td><button type="button" class="nome" onclick={() => ir({ tela: "guardado", id: i.membroId })}>{i.nome}</button></td><td>{i.congregacao ?? "—"}</td>
          <td class="sv-num">{dataBr(i.saiuEm)}</td><td>{@render leva(i, i.leva1, d.hoje, false)}</td><td>{@render leva(i, i.leva2, d.hoje, true)}</td></tr>{/each}</tbody></table>
    {/if}
    {#if paginas > 1}
      <div class="paginas"><Botao tipo="linha" tam="pequeno" desligado={d.pagina <= 1} onclick={() => void ler(d.pagina - 1)}>Mais novas</Botao>
        <span>{d.pagina} de {paginas} · {numero(d.total)} {plural(d.total, "pessoa", "pessoas")}</span>
        <Botao tipo="linha" tam="pequeno" desligado={d.pagina >= paginas} onclick={() => void ler(d.pagina + 1)}>Mais antigas</Botao></div>
    {/if}
  {/if}
</div>

<style>
  .quem-saiu { display: flex; flex-direction: column; gap: 12px; }
  .celular.quem-saiu { gap: 10px; }
  .tab { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  .tab th { height: 38px; padding: 0 0 0 16px; text-align: left; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  .tab td { height: 44px; padding: 4px 0 4px 16px; border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-texto); overflow-wrap: anywhere; }
  .tab th:nth-child(3) { width: 102px; }
  .nome { min-height: 36px; padding: 0; border: 0; background: none; font: inherit; font-weight: 600; text-align: left; color: var(--sv-titulo); cursor: pointer; }
  .nome:hover { text-decoration: underline; }
  .lista { list-style: none; margin: 0; padding: 2px 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .lista li { border-top: 1px solid var(--sv-linha); }
  .lista li:first-child { border-top: 0; }
  .abre { width: 100%; min-height: 46px; display: flex; align-items: center; gap: 10px; padding: 4px 0; border: 0; background: none; font: inherit; text-align: left; cursor: pointer; }
  .quem { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .quem strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); }
  .quem small { font-size: 12px; color: var(--sv-suave); }
  .paginas { display: flex; align-items: center; justify-content: center; gap: 12px; flex-wrap: wrap; font-size: 13px; color: var(--sv-suave); }
</style>
