<!-- OS TERMOS DE POSSE DO NÍVEL (r34-area, "Pastor da Área 2 · os termos da área"; o mesmo para o local e a Geral): todos que trabalham e usam o
     sistema, com os números, as pílulas por grupo e a tabela (quem tomou posse, o cargo e onde, quem pôs no cargo, as quatro assinaturas em bolinhas e
     o que falta, o PDF). O PDF (CPF e endereço) só de quem a pessoa pôs no cargo, ou de todos para o Presidente e o Secretário Geral, e só depois do
     aceite; dos outros, "só o QR". "Aceite no balcão" leva ao aceite de quem não usa celular; "Termos guardados", aos de todos os anos (F10c,
     r35-guardados). No celular: três números, a lista e o botão; e, pela regra dele de 11/12 (#163: toda função do notebook vai ao celular), o 4º número
     ("faltam o Presidente ou o Sec. Geral", numa faixa embaixo dos três), as pílulas por grupo e quem pôs no cargo (a coluna do notebook). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { dataBr, numero, plural } from "../../comum/formato";
  import { ir } from "../estado.svelte";
  import { anoNaLinha, anosDaLista, baixarPdf, temOutroAno } from "../termos";
  import type { GrupoTermo, TermoDaLista, TermosDoNivel } from "../tipos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let dados = $state<TermosDoNivel | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    dados = null; erro = "";
    void (async () => {
      const r = await pedir<TermosDoNivel>("/termos-posse/lista", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) dados = r.dados;
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  // "Os termos de 2027 da Área 2" / "de Vila Nova" / "da igreja toda"
  const titulo = $derived(!dados ? "" : dados.nivel === "geral" ? `Os termos de ${anosDaLista(dados)} da igreja toda`
    : dados.nivel === "area" ? `Os termos de ${anosDaLista(dados)} da ${dados.lugar}` : `Os termos de ${anosDaLista(dados)} de ${dados.lugar}`);
  const naArea = $derived(!dados ? "" : dados.nivel === "geral" ? "na igreja" : dados.nivel === "area" ? "na área" : "na congregação");

  // as pílulas (r34-area): Todos e os grupos que existem neste nível
  const ROTULO_GRUPO: Record<GrupoTermo, string> = { AREA: "Diretoria da área", DIRIGENTE: "Dirigentes", LOCAL: "Diretorias locais", OUTRAS: "Outras funções" };
  const ORDEM: readonly GrupoTermo[] = ["AREA", "DIRIGENTE", "LOCAL", "OUTRAS"];
  const grupos = $derived(dados ? ORDEM.filter((g) => dados!.lista.some((t) => t.grupo === g)) : []);
  let grupo = $state<GrupoTermo | null>(null);
  const linhas = $derived(dados ? (grupo ? dados.lista.filter((t) => t.grupo === grupo) : dados.lista) : []);
  const LIMITE_CEL = 6;
  let todas = $state(false);
  const visiveis = $derived(celular && !todas ? linhas.slice(0, LIMITE_CEL) : linhas);

  const podePdf = (t: TermoDaLista) => t.pdf && t.aceito;
  const abrirPdf = (t: TermoDaLista) => ir({ tela: "termo", termoId: t.termoId, de: "termos" });
  let baixando = $state<number | null>(null);
  let erroPdf = $state("");
  async function baixar(t: TermoDaLista) {
    if (baixando) return;
    baixando = t.termoId; erroPdf = "";
    erroPdf = await baixarPdf(t.termoId);
    baixando = null;
  }
  const balcao = () => ir({ tela: "balcao", termoId: null });
  // os termos guardados de todos os anos (F10c, r35-guardados)
  const guardados = () => ir({ tela: "guardados", congregacaoId: null });
</script>

{#snippet filtroGrupos()}
  {#if grupos.length > 1}
    <div class="filtro" role="group" aria-label="Que termos mostrar">
      <button type="button" class:on={grupo === null} aria-pressed={grupo === null} onclick={() => (grupo = null)}>Todos</button>
      {#each grupos as g (g)}<button type="button" class:on={grupo === g} aria-pressed={grupo === g} onclick={() => (grupo = g)}>{ROTULO_GRUPO[g]}</button>{/each}
    </div>
  {/if}
{/snippet}

{#snippet bolinhas(t: TermoDaLista)}
  <span class="bol" aria-label="{t.feitas} de 4 assinaturas">
    {#each [0, 1, 2, 3] as i (i)}<span class="b" class:feita={i < t.feitas}></span>{/each}
    <span class="n">{t.feitas} de 4</span>
  </span>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  {@const d = dados}
  <div class="termos" class:celular>
    {#if celular}
      <div class="nums tres">
        <div class="num"><strong class="sv-num">{numero(d.numeros.termos)}</strong><span>{plural(d.numeros.termos, "termo", "termos")}</span></div>
        <div class="num"><strong class="sv-num">{numero(d.numeros.completos)}</strong><span>{plural(d.numeros.completos, "completo", "completos")}</span></div>
        <div class="num"><strong class="sv-num" class:ouro={d.numeros.esperandoPessoa > 0}>{numero(d.numeros.esperandoPessoa)}</strong><span>sem aceite</span></div>
        <div class="num faixa"><strong class="sv-num">{numero(d.numeros.faltaGeral)}</strong><span>faltam o Presidente ou o Sec. Geral</span></div>
      </div>
      {@render filtroGrupos()}
      {#if !d.lista.length}
        <Estado tipo="vazio" texto="Nenhum termo de posse de {d.ano} neste nível ainda." />
      {:else}
        <Cartao pad="justo">
          <ul class="lista-cel">
            {#each visiveis as t (t.termoId)}
              <li>
                <span class="txt"><strong>{t.pessoa} · {t.rotulo}</strong><small>{anoNaLinha(d, t)}{t.onde} · {t.falta}{t.postoPor ? ` · pôs no cargo: ${t.postoPor}` : ""}</small></span>
                {#if podePdf(t)}<button type="button" class="link" onclick={() => abrirPdf(t)}>PDF</button>
                {:else}<span class="cad" title="O PDF tem CPF e endereço"><Icone nome="cadeado" tam={15} traco={2} /></span>{/if}
              </li>
            {/each}
          </ul>
          {#if linhas.length > LIMITE_CEL && !todas}<button type="button" class="link mais" onclick={() => (todas = true)}>Ver todos ({linhas.length}) ›</button>{/if}
        </Cartao>
      {/if}
      <p class="nota">O PDF tem CPF e endereço: você baixa só o de quem pôs no cargo. Dos outros, vê a situação e o QR.</p>
      <Botao tipo="linha" icone="pessoa" largo onclick={balcao}>{d.nivel === "area" ? "Aceite no balcão da área" : "Aceite no balcão"}</Botao>
      <button type="button" class="link guardados" onclick={guardados}>Os termos guardados, de todos os anos ›</button>
    {:else}
      <Cabecalho {titulo} sub="todos que trabalham e usam o sistema · o PDF, só de quem você pôs no cargo · {dataBr(d.hoje)}">
        {#snippet acoes()}
          <Botao tipo="linha" icone="relogio" onclick={guardados}>Termos guardados</Botao>
          <Botao tipo="linha" icone="pessoa" onclick={balcao}>Aceite no balcão</Botao>
        {/snippet}
      </Cabecalho>
      <div class="nums">
        <div class="num"><strong class="sv-num">{numero(d.numeros.termos)}</strong><span>{plural(d.numeros.termos, "termo", "termos")}{temOutroAno(d) ? "" : ` de ${d.ano}`} {naArea}</span></div>
        <div class="num"><strong class="sv-num">{numero(d.numeros.completos)}</strong><span>com as 4 assinaturas</span></div>
        <div class="num"><strong class="sv-num">{numero(d.numeros.faltaGeral)}</strong><span>faltam o Presidente ou o Sec. Geral</span></div>
        <div class="num"><strong class="sv-num" class:ouro={d.numeros.esperandoPessoa > 0}>{numero(d.numeros.esperandoPessoa)}</strong><span>esperando a pessoa</span></div>
      </div>
      {@render filtroGrupos()}
      {#if erroPdf}<p class="erro" role="alert">{erroPdf}</p>{/if}
      <Cartao pad="nenhum">
        {#if !linhas.length}
          <p class="vazio">Nenhum termo de posse de {d.ano} neste nível ainda: o termo nasce quando alguém é posto num cargo.</p>
        {:else}
          <table class="tab">
            <thead><tr><th>Quem tomou posse</th><th>Cargo e onde</th><th>Pôs no cargo</th><th>Assinaturas</th><th class="c-pdf">PDF</th></tr></thead>
            <tbody>
              {#each linhas as t (t.termoId)}
                <tr>
                  <td>{#if podePdf(t)}<button type="button" class="link nome" onclick={() => abrirPdf(t)}>{t.pessoa}</button>{:else}<strong class="nome">{t.pessoa}</strong>{/if}</td>
                  <td><span class="dois-l">{t.rotulo}<small>{anoNaLinha(d, t)}{t.onde}</small></span></td>
                  <td>{t.postoPor ?? "—"}</td>
                  <td><span class="dois-l">{@render bolinhas(t)}<small>{t.falta}</small></span></td>
                  <td class="c-pdf">
                    {#if podePdf(t)}<button type="button" class="link" disabled={baixando === t.termoId} onclick={() => void baixar(t)}>Baixar PDF</button>
                    {:else if t.pdf}<span class="suave">depois do aceite</span>
                    {:else}<span class="suave so-qr"><Icone nome="cadeado" tam={13} traco={2} />só o QR</span>{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      </Cartao>
      <p class="nota">O PDF tem o CPF e o endereço: baixam a própria pessoa, quem a pôs no cargo, o Presidente e o Secretário Geral. Dos outros, você vê a situação e a página do QR.</p>
    {/if}
  </div>
{/if}

<style>
  .termos { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .nums { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .nums.tres { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .num { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 10px 14px; line-height: 1.25; min-width: 0; display: flex; flex-direction: column; }
  .num strong { font-size: 24px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; }
  .num strong.ouro { color: #8A5A00; }
  .num span { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .celular .num { border-radius: 12px; padding: 7px 10px; line-height: 1.2; }
  .celular .num strong { font-size: 19px; }
  .celular .num span { font-size: 11.5px; }
  /* o 4º número do notebook, no celular: uma faixa embaixo dos três */
  .num.faixa { grid-column: 1 / -1; flex-direction: row; align-items: baseline; gap: 8px; }
  .num.faixa span { white-space: normal; }
  .filtro { display: flex; gap: 6px; flex-wrap: wrap; }
  .filtro button { font: inherit; height: 28px; padding: 0 10px; border-radius: 14px; border: 1px solid var(--sv-borda); background: var(--sv-sup); color: var(--sv-texto); font-size: 12.5px; cursor: pointer; }
  .celular .filtro button { height: 34px; padding: 0 12px; font-size: 13px; }
  .filtro button.on { background: var(--sv-escolha); color: var(--sv-escolha-texto); border-color: var(--sv-escolha); }
  .tab { width: 100%; border-collapse: collapse; font-size: 13.5px; table-layout: fixed; }
  .tab th { text-align: left; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); padding: 0 14px; height: 38px; background: var(--sv-fundo); }
  .tab td { padding: 6px 14px; height: 50px; border-top: 1px solid var(--sv-linha); color: var(--sv-texto); vertical-align: middle; }
  .tab th:nth-child(1) { width: 22%; } .tab th:nth-child(2) { width: 24%; } .tab th:nth-child(3) { width: 20%; } .tab th:nth-child(4) { width: 23%; }
  .c-pdf { width: 110px; }
  .nome { font-weight: 700; color: var(--sv-titulo); }
  .dois-l { display: flex; flex-direction: column; gap: 2px; line-height: 1.3; min-width: 0; }
  .dois-l small { font-size: 11.5px; color: var(--sv-suave); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bol { display: inline-flex; gap: 3px; align-items: center; }
  .b { width: 10px; height: 10px; border-radius: 5px; border: 1.5px solid #E0A800; box-sizing: border-box; }
  .b.feita { background: var(--sv-ok); border-color: var(--sv-ok); }
  .n { font-size: 12px; color: var(--sv-suave); padding-left: 4px; }
  .link { font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 4px 0; text-align: left; }
  .link.nome { color: var(--sv-titulo); font-size: 13.5px; }
  .link.nome:hover { color: var(--sv-link); text-decoration: underline; }
  .suave { font-size: 12px; color: var(--sv-suave); }
  .so-qr { display: inline-flex; align-items: center; gap: 5px; }
  .nota { margin: 0; font-size: 11.5px; line-height: 1.45; color: var(--sv-suave); }
  .erro { margin: 0; font-size: 12.5px; font-weight: 600; color: var(--sv-atr); }
  .vazio { font-size: 13px; color: var(--sv-suave); padding: 14px 16px; margin: 0; }
  .lista-cel { list-style: none; margin: 0; padding: 0; }
  .lista-cel li { display: flex; align-items: center; gap: 10px; min-height: 52px; padding: 6px 0; }
  .lista-cel li + li { border-top: 1px solid var(--sv-linha); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt small { font-size: 12px; color: var(--sv-suave); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* no celular, o nome e a linha de baixo quebram em vez de cortar com "…" (#163, I-4 do portão: nomes do tamanho real a 360 px) */
  .celular .txt strong, .celular .txt small { white-space: normal; overflow-wrap: anywhere; }
  .cad { color: var(--sv-suave); display: flex; }
  .mais { padding: 8px 0 2px; }
  .guardados { align-self: center; padding: 6px 0; }
</style>
