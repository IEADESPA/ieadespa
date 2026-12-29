<!-- OS CARGOS VAGOS (F6e, r36-vago "area" e "geral"): o número "cargos vagos" do painel da área e da Geral abre a lista. A área vê, de cada
     congregação (e da diretoria da área), o cargo, desde quando, o que falta e quem resolve ("você", em vermelho, quando é ela); a regra ao lado
     ("Como o cargo vago se resolve"). A Geral vê a igreja toda COM A CAUSA (só ela): quem saiu, o cargo, onde, por quê (a disciplina, a candidatura,
     a carta de mudança), desde quando e o que falta, com as pílulas da causa e "Como cada cargo acaba". Depois que o 2º sobe, a linha da Geral
     continua no 1º que saiu ("falta o novo 2º"). Tocar numa linha abre o cargo: o "Pôr"/"Confirmar" para quem resolve, a ficha para os outros.
     No celular: três números, a lista curta e a nota; e, pela regra dele de 11/12 (#163: toda função do notebook vai ao celular), também o 4º número
     ("esperando o 2º subir", numa faixa embaixo dos três) e, na Geral, as pílulas da causa. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Icone from "../../comum/Icone.svelte";
  import type { TomChip } from "../../comum/tipos";
  import { dataBr, numero, plural } from "../../comum/formato";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ir } from "../estado.svelte";
  import type { CargosVagos, CausaDoFim, LinhaDoVago, Tom } from "../tipos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let dados = $state<CargosVagos | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    dados = null; erro = "";
    void (async () => {
      const r = await pedir<CargosVagos>("/estrutura/vagos", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) dados = r.dados;
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  const geral = $derived(dados?.nivel === "geral");
  // as pílulas da causa (só a Geral, no notebook)
  type Filtro = "todos" | "disciplina" | "candidatura" | "carta";
  const PILULAS: readonly { readonly chave: Filtro; readonly rotulo: string }[] = [
    { chave: "todos", rotulo: "Todos" }, { chave: "disciplina", rotulo: "Disciplina" }, { chave: "candidatura", rotulo: "Candidatura" }, { chave: "carta", rotulo: "Carta de mudança" }];
  let filtro = $state<Filtro>("todos");
  // como no desenho: a Geral mostra 5 (e "Mostra 5 dos 22"), o celular 5; a área, a lista inteira até 12
  const LIMITE = $derived(celular || geral ? 5 : 12);
  let todas = $state(false);
  const filtradas = $derived(dados ? (geral && filtro !== "todos" ? dados.linhas.filter((l) => l.causa?.chave === filtro) : dados.linhas) : []);
  const vistas = $derived(todas ? filtradas : filtradas.slice(0, LIMITE));

  interface Numero { readonly v: number; readonly rotulo: string; readonly curto: string; readonly tom: Tom | null; readonly faixa?: boolean }
  const numeros = $derived.by((): Numero[] => {
    if (!dados) return [];
    const n = dados.numeros;
    const cor = (v: number, tom: Tom): Tom | null => (v > 0 ? tom : null);
    const vagos: Numero = { v: n.vagos, rotulo: plural(n.vagos, "cargo vago", "cargos vagos"), curto: plural(n.vagos, "vago", "vagos"), tom: cor(n.vagos, "verm") };
    const semDir: Numero = { v: n.semDirigente, rotulo: plural(n.semDirigente, "congregação sem dirigente", "congregações sem dirigente"), curto: "sem dirigente",
      tom: cor(n.semDirigente, "verm") };
    const subir: Numero = { v: n.esperandoSubir, rotulo: "esperando o 2º subir", curto: "esperando subir", tom: cor(n.esperandoSubir, "ouro") };
    const ultimo: Numero = geral
      ? { v: n.daGeral, rotulo: n.daGeral === 1 ? "é da Geral para resolver" : "são da Geral para resolver", curto: n.daGeral === 1 ? "é da Geral" : "são da Geral", tom: null }
      : { v: n.seus, rotulo: n.seus === 1 ? "é seu para resolver" : "são seus para resolver", curto: n.seus === 1 ? "é seu" : "são seus", tom: null };
    return celular ? [vagos, semDir, ultimo, { ...subir, faixa: true }] : [vagos, semDir, subir, ultimo];
  });

  const TOM_DA_CAUSA: Record<CausaDoFim["tom"], TomChip> = { verm: "atrasado", roxo: "roxo", azul: "info", cinza: "neutro" };
  const curta = (iso: string | null | undefined) => (iso ? dataBr(iso).slice(0, 5) : "—");
  function abrir(l: LinhaDoVago) {
    const a = l.acao;
    if (!a) return;
    if (a.tela === "subir") ir({ tela: "subir", mandatoId: a.mandatoId });
    else if (a.tela === "preencher") ir({ tela: "preencher", alvo: a.alvo });
    else if (a.tela === "ficha") ir({ tela: "ficha", congregacaoId: a.congregacaoId, aba: "diretoria" });
    else ir({ tela: "area", areaId: a.areaId });
  }
  const titulo = $derived(!dados ? "" : geral ? `Os cargos vagos: ${dados.onde}` : `Os cargos vagos ${dados.onde}`);
  const sub = $derived(!dados ? "" : geral ? `com a causa de cada um · só a Geral vê a causa · ${dataBr(dados.hoje)}` : `o 2º que sobe, o novo 2º e o cargo sem 2º · ${dataBr(dados.hoje)}`);
</script>

{#snippet depois(l: LinhaDoVago)}{#if l.depois}<small class="depois">{l.depois}</small>{/if}{/snippet}

{#snippet pilulas()}
  <div class="filtro" role="group" aria-label="A causa">
    {#each PILULAS as p (p.chave)}
      <button type="button" class:on={filtro === p.chave} aria-pressed={filtro === p.chave} onclick={() => { filtro = p.chave; todas = false; }}>{p.rotulo}</button>
    {/each}
  </div>
{/snippet}

{#snippet mais()}
  {#if filtradas.length > LIMITE && !todas}<button type="button" class="mais" onclick={() => (todas = true)}>Ver todos ({filtradas.length}) ›</button>{/if}
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={5} />
{:else}
  {@const d = dados}
  <div class="vagos" class:celular>
    {#if !celular}<Cabecalho {titulo} {sub} />{/if}
    <div class="nums" style:grid-template-columns={`repeat(${celular ? 3 : numeros.length}, minmax(0, 1fr))`}>
      {#each numeros as n (n.rotulo)}
        <div class="num" class:faixa={n.faixa}><strong class="sv-num {n.tom ?? ''}">{numero(n.v)}</strong><span>{celular ? n.curto : n.rotulo}</span></div>
      {/each}
    </div>

    {#if celular}
      {#if geral}{@render pilulas()}{/if}
      {#if vistas.length}
        <ul class="lista-cel">
          {#each vistas as l (l.chave)}
            <li>
              <button type="button" disabled={!l.acao} onclick={() => abrir(l)}>
                {#if geral}
                  <span class="txt"><strong>{l.cargoGeral} · {(l.onde ?? "").split(" · ")[0]}</strong><small>{l.quemSaiu ? `${l.quemSaiu} · ` : ""}{l.desdeGeral ? `desde ${curta(l.desdeGeral)}` : l.oQueFaltaGeral}</small>{@render depois(l)}</span>
                  {#if l.causa}<Chip tom={TOM_DA_CAUSA[l.causa.tom]}>{l.causa.curto}</Chip>{/if}
                {:else}
                  <span class="txt"><strong>{l.congregacao} · {l.cargo}</strong><small>{l.oQueFalta}{l.desde ? ` · desde ${curta(l.desde)}` : ""}</small>{@render depois(l)}</span>
                {/if}
                {#if l.voce}<span class="acao">Pôr ›</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
        {@render mais()}
      {:else}<p class="vazio">{filtro === "todos" ? "Nenhum cargo vago agora." : "Nenhum cargo vago por essa causa."}</p>{/if}
      <p class="nota">{geral ? "O cargo acaba com a disciplina, a candidatura ou a carta de mudança, ou quando quem pode pôr tira a pessoa do cargo." : "O cargo da congregação, quem resolve é o dirigente dela ou a Geral. A área acompanha."}</p>
    {:else if geral}
      {@render pilulas()}
      <Cartao pad="nenhum">
        <table class="tab geral">
          <thead><tr><th class="w-quem">Quem saiu</th><th class="w-cargo">Cargo</th><th class="w-onde">Onde</th><th class="w-porque">Por quê</th><th class="w-desde">Desde</th><th>O que falta</th></tr></thead>
          <tbody>
            {#each vistas as l (l.chave)}
              <tr>
                <td><button type="button" class="link" disabled={!l.acao} onclick={() => abrir(l)}>{l.quemSaiu ?? "—"}</button></td>
                <td class="corta">{l.cargoGeral}</td>
                <td class="corta">{l.onde}</td>
                <td>{#if l.causa}<Chip tom={TOM_DA_CAUSA[l.causa.tom]}>{l.causa.texto}</Chip>{:else}<span class="suave">—</span>{/if}</td>
                <td class="sv-num">{curta(l.desdeGeral)}</td>
                <td>{#if l.voce}<button type="button" class="link resolve" onclick={() => abrir(l)}>{l.oQueFaltaGeral} ›</button>{:else}<span class="corta">{l.oQueFaltaGeral}</span>{/if}{@render depois(l)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if vistas.length === 0}<p class="vazio dentro">{filtro === "todos" ? "Nenhum cargo vago agora." : "Nenhum cargo vago por essa causa."}</p>{/if}
      </Cartao>
      <div class="rodape">
        <p class="nota">{vistas.length < filtradas.length ? `Mostra ${vistas.length} dos ${filtradas.length}. ` : ""}Tocar numa linha abre o cargo, com o caminho para resolver.</p>
        {@render mais()}
      </div>
      <Cartao titulo="Como cada cargo acaba">
        <div class="causas">
          <p><span class="ic"><Icone nome="balanca" tam={15} traco={2.2} /></span><span><strong>A disciplina:</strong> sozinho, quando o processo decide.</span></p>
          <p><span class="ic"><Icone nome="megafone" tam={15} traco={2.2} /></span><span><strong>A licença por candidatura:</strong> quando a secretaria registra a licença.</span></p>
          <p><span class="ic"><Icone nome="saida" tam={15} traco={2.2} /></span><span><strong>A carta de mudança:</strong> quando a pessoa confirma a carta.</span></p>
        </div>
      </Cartao>
    {:else}
      <div class="dois">
        <div class="col">
          <Cartao pad="nenhum">
            <table class="tab">
              <thead><tr><th class="w-cong">Congregação</th><th class="w-cargo">Cargo</th><th class="w-desde">Desde</th><th class="w-falta">O que falta</th><th>Quem resolve</th></tr></thead>
              <tbody>
                {#each vistas as l (l.chave)}
                  <tr>
                    <td><button type="button" class="link" disabled={!l.acao} onclick={() => abrir(l)}>{l.congregacao}</button></td>
                    <td class="corta">{l.cargo}</td>
                    <td class="sv-num">{curta(l.desde)}</td>
                    <td><span class="corta falta">{l.oQueFalta}</span>{@render depois(l)}</td>
                    <td class="resolve-quem">{#if l.voce}<strong class="voce">você</strong>{:else}{l.quemResolve}{/if}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
            {#if vistas.length === 0}<p class="vazio dentro">Nenhum cargo vago agora.</p>{/if}
          </Cartao>
          {@render mais()}
        </div>
        <div class="col">
          <Cartao titulo="Como o cargo vago se resolve">
            <ul class="vai">
              <li><span class="ic"><Icone nome="maleta" tam={15} traco={2.2} /></span><span>Quando o 1º sai, o 2º sobe a 1º, com a confirmação do dirigente ou da Geral. Depois se escolhe o novo 2º.</span></li>
              <li><span class="ic"><Icone nome="igreja" tam={15} traco={2.2} /></span><span>O cargo sem 2º (o dirigente, o vice) fica vago até quem põe escolher outro.{d.nivel === "area" ? " O dirigente, quem põe é você ou a Geral." : ""}</span></li>
              <li><span class="ic"><Icone nome="fechar" tam={15} traco={2.2} /></span><span>Quem saiu não recebe o cargo de volta.</span></li>
            </ul>
          </Cartao>
          {#if d.areaCompleta}<p class="nota">Os cargos da diretoria da área estão todos com gente.</p>{/if}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .vagos { display: flex; flex-direction: column; gap: 14px; }
  .celular.vagos { gap: 10px; }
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
  /* o 4º número no celular: uma faixa embaixo dos três */
  .num.faixa { grid-column: 1 / -1; flex-direction: row; align-items: baseline; gap: 8px; }
  .filtro { display: flex; gap: 6px; flex-wrap: wrap; }
  .filtro button { font: inherit; height: 28px; padding: 0 10px; border-radius: 14px; border: 1px solid var(--sv-borda); background: var(--sv-sup); color: var(--sv-texto);
    font-size: 12.5px; font-weight: 600; cursor: pointer; white-space: nowrap; }
  .celular .filtro button { height: 34px; padding: 0 12px; font-size: 13px; }
  .filtro button.on { background: var(--sv-escolha); color: var(--sv-escolha-texto); border-color: var(--sv-escolha); }
  .filtro button:focus-visible, .link:focus-visible, .mais:focus-visible, .lista-cel button:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  .dois { display: grid; gap: 14px; align-items: start; grid-template-columns: minmax(0, 1.8fr) minmax(0, 1fr); }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .tab { width: 100%; border-collapse: collapse; font-size: 13.5px; table-layout: fixed; }
  .tab th { text-align: left; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); padding: 0 12px; height: 38px; background: var(--sv-fundo); }
  .tab td { padding: 0 12px; height: 44px; border-top: 1px solid var(--sv-linha); color: var(--sv-texto); vertical-align: middle; }
  .tab th:first-child, .tab td:first-child { padding-left: 16px; }
  .w-cong { width: 21%; }
  .w-cargo { width: 23%; }
  .w-desde { width: 60px; }
  .w-falta { width: 25%; }
  .tab td.resolve-quem { font-size: 12.5px; line-height: 1.3; padding-right: 6px; }
  .geral .w-quem { width: 19%; }
  .geral .w-cargo { width: 17%; }
  .geral .w-onde { width: 22%; }
  .geral .w-porque { width: 150px; }
  .corta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .corta.falta { display: block; }
  .tab td:has(.depois) { padding-top: 6px; padding-bottom: 6px; }
  .txt small.depois, td .depois { display: block; font-size: 11.5px; line-height: 1.3; color: var(--sv-suave); white-space: normal; }
  .voce { color: #B91C1C; }
  .suave { color: var(--sv-suave); }
  .link { font: inherit; font-weight: 700; color: var(--sv-titulo); background: transparent; border: 0; padding: 0; cursor: pointer; text-align: left; max-width: 100%;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .link.resolve { display: block; color: var(--sv-link); }
  .link:hover:not(:disabled) { color: var(--sv-link); text-decoration: underline; }
  .link:disabled { cursor: default; }
  .vai { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .vai li { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .vai li + li { border-top: 1px solid var(--sv-linha); }
  .ic { width: 22px; height: 22px; flex: none; border-radius: 6px; background: #E8EEFB; color: #1D4ED8; display: flex; align-items: center; justify-content: center; }
  .causas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
  .causas p { display: flex; align-items: flex-start; gap: 10px; margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .causas strong { color: var(--sv-titulo); }
  .rodape { display: flex; align-items: center; gap: 12px; justify-content: space-between; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; margin: 0; }
  .vazio { font-size: 13px; color: var(--sv-suave); margin: 0; }
  .vazio.dentro { padding: 12px 16px; }
  .mais { font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 4px 0; align-self: flex-start; white-space: nowrap; }
  .lista-cel { list-style: none; margin: 0; padding: 0 12px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; }
  .lista-cel li + li { border-top: 1px solid var(--sv-linha); }
  .lista-cel button { font: inherit; width: 100%; min-height: 46px; display: flex; align-items: center; gap: 10px; background: transparent; border: 0; padding: 4px 0; text-align: left;
    cursor: pointer; color: inherit; }
  .lista-cel button:disabled { cursor: default; }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .txt strong { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .txt small { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* no celular, o nome e a linha de baixo quebram em vez de cortar com "…" (#163, I-4 do portão: nomes do tamanho real a 360 px) */
  .celular .txt strong, .celular .txt small { white-space: normal; overflow-wrap: anywhere; }
  .acao { font-size: 12.5px; font-weight: 700; color: var(--sv-link); white-space: nowrap; }
  @media (max-width: 1100px) { .dois { grid-template-columns: minmax(0, 1fr); } .causas { grid-template-columns: minmax(0, 1fr); } }
</style>
