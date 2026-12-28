<!-- OS ACESSOS DOS CARGOS (r36-varios: "Dirigente de Vila Nova · os acessos dela" e "Pastor da Área 2 · os acessos da área"; a Geral escolhe a área).
     A congregação: os números, a tabela cargo por cargo (quem está, o acesso — valendo, esperando o termo, vago —, desde quando e o que fazer: "Lembrar"
     quem não aceitou, "Escolher" quem põe no vago) e, à direita, como o acesso funciona. A área: os números, a tabela das congregações (tocar abre a
     congregação, como o dirigente vê), a diretoria da área e quem tem cargo aqui e noutro nível. Cada cargo vale no nível dele: o outro cargo da pessoa
     aparece marcado ("+1 na área"), sem alargar o que ela vê aqui. Depois dos cargos, "Sem cargo": o acesso que a Geral deu, a exceção (F6c), "dado pela
     Geral" até a data dele. No celular: três números e a lista; e, pela regra dele de 11/12 (#163: toda função do notebook vai ao celular), também
     os outros números do notebook, "Lembrar" e "Escolher" em cada linha, o outro cargo marcado ("+1 na área"), "Diretoria e cargos" e, na área, quem
     tem cargo em dois níveis. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import { pedir, avisarFalha, qs } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr, numero, plural } from "../../comum/formato";
  import { ir } from "../estado.svelte";
  import { cargoEmMinusculas } from "../perfis";
  import type { AcessosDaArea, AcessosDaCongregacao, AcessosDosCargos, Lembrado, LinhaDoAcesso, SituacaoDoAcesso } from "../tipos";
  import type { TomChip } from "../../comum/tipos";

  interface Props {
    celular: boolean;
    lugar?: { readonly tipo: "congregacao" | "area"; readonly id: number } | undefined;
    onlugar?: (nome: string, tipo: "congregacao" | "area") => void;
  }
  let { celular, lugar, onlugar }: Props = $props();

  let dados = $state<AcessosDosCargos | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    const q = lugar ? qs({ [lugar.tipo]: lugar.id }) : "";
    void (async () => {
      const r = await pedir<AcessosDosCargos>(`/estrutura/acessos${q}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { dados = r.dados; onlugar?.(r.dados.tipo === "area" ? r.dados.area.nome : r.dados.congregacao.nome, r.dados.tipo); }
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  const SITUACAO: Record<SituacaoDoAcesso, { readonly texto: string; readonly curto: string; readonly tom: TomChip }> = {
    ok: { texto: "valendo", curto: "valendo", tom: "ok" }, termo: { texto: "esperando o termo", curto: "termo", tom: "pendente" }, vago: { texto: "vago", curto: "vago", tom: "atrasado" },
    geral: { texto: "dado pela Geral", curto: "Geral", tom: "roxo" }
  };
  const chave = (l: LinhaDoAcesso) => (l.semCargo ? `s${l.mandatoId}` : `${l.cargoId}-${l.posicao}`);
  const doPerfil = (l: LinhaDoAcesso) => (l.semCargo && l.perfil ? `com o perfil de ${cargoEmMinusculas(l.perfil)}` : undefined);
  const curta = (iso: string | null | undefined) => (iso ? dataBr(iso).slice(0, 5) : "");
  function desde(l: LinhaDoAcesso): string {
    // F6e: quem subiu de 2º a 1º vale pelo termo de 2º já aceito até aceitar o de 1º
    if (l.situacao === "ok" && l.subiuEm) return `subiu de ${l.subiuDe ?? "2º"} em ${curta(l.subiuEm)}`;
    if (l.situacao === "ok") return l.aceitoEm ? `aceite em ${curta(l.aceitoEm)}` : "valendo";
    if (l.situacao === "termo") return l.postoEm ? `posto em ${curta(l.postoEm)}` : "esperando o termo";
    if (l.situacao === "geral") return l.ate ? `até ${curta(l.ate)}` : "dado pela Geral";
    return l.vagoDesde ? `vago desde ${curta(l.vagoDesde)}` : "vago";
  }
  const ONDE = { AREA: "na área", GLOBAL: "na Geral", CONGREGACAO: "noutra congregação" } as const;
  function maisUm(l: LinhaDoAcesso): string {
    const o = l.outros ?? [];
    if (!o.length) return "";
    const niveis = new Set(o.map((x) => x.nivel));
    const primeiro = o[0];
    return `+${o.length} ${niveis.size === 1 && primeiro ? ONDE[primeiro.nivel] : "noutro lugar"}`;
  }
  /** "Rita Gomes é também tesoureiro da Área 2. Isso não muda o que vê de Vila Nova." */
  function notasDosOutros(d: AcessosDaCongregacao): string[] {
    return d.linhas.filter((l) => l.outros?.length).map((l) => `${l.nome} é também ${(l.outros ?? []).map((o) => o.texto).join(" e ")}. Isso não muda o que vê de ${d.congregacao.nome}.`);
  }

  // ---------- as ações ----------
  let lembrados = $state<Record<number, true>>({});
  let lembrando = $state<number | null>(null);
  async function lembrar(l: LinhaDoAcesso) {
    if (!l.mandatoId || lembrando) return;
    lembrando = l.mandatoId;
    const r = await pedir<Lembrado>(`/estrutura/lembrar/${l.mandatoId}`, { metodo: "POST", corpo: {} });
    lembrando = null;
    if (!r.ok) { avisarFalha(r); return; }
    lembrados = { ...lembrados, [l.mandatoId]: true };
    ponte().avisar(r.dados.criada ? `Lembrete posto no sino de ${r.dados.nome}.` : `${r.dados.nome} já tinha sido lembrado: o aviso continua no sino.`, "sucesso");
  }
  function escolher(l: LinhaDoAcesso) {
    ir({ tela: "preencher", alvo: { cargoId: l.cargoId, posicao: l.posicao, lugarTipo: l.lugarTipo, lugarId: l.lugarId, rotulo: l.rotulo, lugarNome: l.lugarNome,
      vagoDesde: l.vagoDesde ?? null, jaPosto: !!l.proximo } });
  }
  const abrirCongregacao = (id: number) => ir({ tela: "acessos", lugar: { tipo: "congregacao", id } });
  function diretoria(d: AcessosDosCargos) {
    if (d.tipo === "area") ir({ tela: "area", areaId: d.area.id });
    else ir({ tela: "ficha", congregacaoId: d.congregacao.id, aba: "diretoria" });
  }
  const escolherArea = (id: number) => ir({ tela: "acessos", lugar: { tipo: "area", id } }, true);

  const COMO: readonly { readonly icone: string; readonly forte?: string; readonly texto: string }[] = [
    { icone: "maleta", forte: "O acesso vem com o cargo.", texto: "Para dar acesso a alguém, ponha no cargo, na Diretoria." },
    { icone: "doc", texto: "Vale desde o aceite do termo de posse." },
    { icone: "pessoas", texto: "O 1º e o 2º têm o mesmo perfil e fazem as mesmas coisas." },
    { icone: "fechar", texto: "O cargo acaba com a disciplina, a licença por candidatura ou a carta de mudança, e aí o 2º sobe a 1º. Quem pode pôr também pode tirar." }
  ];
</script>

{#snippet escolhaDeArea(d: AcessosDaArea)}
  {#if d.areas?.length}
    <label class="area-sel">
      <span>Área</span>
      <select value={d.area.id} onchange={(e) => escolherArea(Number(e.currentTarget.value))}>
        {#each d.areas as a (a.id)}<option value={a.id}>{a.nome}</option>{/each}
      </select>
    </label>
  {/if}
{/snippet}

{#snippet linhaDaDiretoria(l: LinhaDoAcesso)}
  <li class="pes" title={doPerfil(l)}>
    <span class="ic" aria-hidden="true"><Icone nome={l.semCargo ? "chave" : "escudo"} tam={15} traco={2} /></span>
    <span class="txt"><strong>{l.rotulo} · {l.situacao === "vago" ? "ninguém" : l.nome}</strong><small>{desde(l)}</small>{#if l.proximo}<small class="depois">{l.proximo.texto}</small>{/if}</span>
    {#if l.voce}<span class="voce">você</span>{:else}<Chip tom={SITUACAO[l.situacao].tom}>{SITUACAO[l.situacao].texto}</Chip>{/if}
  </li>
{/snippet}

<!-- no celular, só o que se faz (o "você" e o "+1" vão na linha de baixo) -->
{#snippet acaoCel(l: LinhaDoAcesso)}
  {#if !l.voce && l.situacao === "termo" && l.mandatoId}
    {#if lembrados[l.mandatoId]}<span class="voce">lembrado</span>
    {:else}<button type="button" class="link alvo" disabled={lembrando === l.mandatoId} onclick={() => void lembrar(l)}>Lembrar</button>{/if}
  {:else if !l.voce && l.situacao === "vago" && l.podePreencher}<button type="button" class="link alvo" onclick={() => escolher(l)}>Escolher</button>{/if}
{/snippet}

{#snippet doisNiveis(d: AcessosDaArea)}
  <Cartao titulo="Com cargo aqui e noutro nível" pad="justo">
    {#snippet direita()}<Chip tom="info">{d.doisNiveis.length}</Chip>{/snippet}
    {#if !d.doisNiveis.length}
      <p class="nota pad">Ninguém da área tem cargo também noutro nível.</p>
    {:else}
      <ul class="lista">
        {#each d.doisNiveis as p (p.membroId)}
          <li class="pes">
            <Avatar nome={p.nome.replace(/^(Pr|Pb|Ev|Dc)\.\s+/, "")} tam={30} cor="#15803D" />
            <span class="txt"><strong>{p.nome}</strong><small title={p.cargos.join(" · ")}>{p.cargos.join(" · ")}</small></span>
          </li>
        {/each}
      </ul>
    {/if}
  </Cartao>
{/snippet}

{#snippet acaoDaLinha(l: LinhaDoAcesso)}
  {#if l.voce}<span class="voce">você</span>
  {:else if l.situacao === "termo" && l.mandatoId && lembrados[l.mandatoId]}<span class="voce">lembrado</span>
  {:else if l.situacao === "termo" && l.mandatoId}<button type="button" class="link" disabled={lembrando === l.mandatoId} onclick={() => void lembrar(l)}>Lembrar</button>
  {:else if l.situacao === "vago" && l.podePreencher}<button type="button" class="link" onclick={() => escolher(l)}>Escolher</button>
  {:else if l.outros?.length}<span class="mais1">{maisUm(l)}</span>{/if}
{/snippet}

{#if erro && !dados}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else if dados.tipo === "congregacao"}
  {@const d = dados}
  {@const n = d.numeros}
  <div class="acessos" class:celular>
    {#if celular}
      <div class="nums tres">
        <div class="num"><strong class="sv-num">{numero(n.comAcesso)}</strong><span>com acesso</span></div>
        <div class="num"><strong class="sv-num">{numero(n.esperando)}</strong><span>esperando</span></div>
        <div class="num"><strong class="sv-num">{numero(n.vagos)}</strong><span>{plural(n.vagos, "vago", "vagos")}</span></div>
      </div>
      <div class="nums dois-n">
        <div class="num"><strong class="sv-num">{numero(n.peloCargo)}</strong><span>pelo cargo, valendo</span></div>
        <div class="num"><strong class="sv-num">{numero(n.semCargo)}</strong><span>sem cargo, pela Geral</span></div>
      </div>
      <Cartao pad="justo">
        <ul class="lista-cel">
          {#each d.linhas as l (chave(l))}
            <li title={doPerfil(l)}>
              <span class="txt"><strong>{l.rotulo} · {l.situacao === "vago" ? "ninguém" : l.nome}</strong><small>{desde(l)}{l.voce ? " · você" : ""}{maisUm(l) ? ` · ${maisUm(l)}` : ""}</small>{#if l.proximo}<small>{l.proximo.texto}</small>{/if}</span>
              <Chip tom={SITUACAO[l.situacao].tom}>{SITUACAO[l.situacao].curto}</Chip>
              {@render acaoCel(l)}
            </li>
          {/each}
        </ul>
      </Cartao>
      <p class="nota">O acesso vem com o cargo e vale desde o aceite do termo.</p>
      <Botao tipo="linha" icone="maleta" largo onclick={() => diretoria(d)}>Diretoria e cargos</Botao>
    {:else}
      <Cabecalho titulo="Os acessos dos cargos de {d.congregacao.nome}" sub="quem entra no sistema pelo cargo, e desde quando · {dataBr(d.hoje)}">
        {#snippet acoes()}<Botao tipo="linha" icone="maleta" onclick={() => diretoria(d)}>Diretoria e cargos</Botao>{/snippet}
      </Cabecalho>
      <div class="nums cinco">
        <div class="num"><strong class="sv-num">{numero(n.comAcesso)}</strong><span>com acesso</span></div>
        <div class="num"><strong class="sv-num">{numero(n.peloCargo)}</strong><span>pelo cargo, valendo</span></div>
        <div class="num"><strong class="sv-num">{numero(n.semCargo)}</strong><span>sem cargo, pela Geral</span></div>
        <div class="num"><strong class="sv-num" class:ouro={n.esperando > 0}>{numero(n.esperando)}</strong><span>esperando o termo</span></div>
        <div class="num"><strong class="sv-num" class:verm={n.vagos > 0}>{numero(n.vagos)}</strong><span>{plural(n.vagos, "cargo vago", "cargos vagos")}</span></div>
      </div>
      <div class="dois local">
        <div class="col">
          <Cartao pad="nenhum">
            <table class="tab">
              <thead><tr><th>Cargo</th><th>Quem</th><th>O acesso</th><th>Desde</th><th class="c-acao"><span class="sr">O que fazer</span></th></tr></thead>
              <tbody>
                {#each d.linhas as l (chave(l))}
                  <tr>
                    <td class="cargo" title={doPerfil(l)}>{l.rotulo}</td>
                    <td>{#if l.situacao === "vago"}<span class="suave">ninguém</span>{:else}<strong class="nome">{l.nome}</strong>{/if}{#if l.proximo}<small class="depois">{l.proximo.texto}</small>{/if}</td>
                    <td><Chip tom={SITUACAO[l.situacao].tom}>{SITUACAO[l.situacao].texto}</Chip></td>
                    <td class="desde">{desde(l)}</td>
                    <td class="c-acao">{@render acaoDaLinha(l)}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </Cartao>
          {#each notasDosOutros(d) as t (t)}<p class="nota">{t}</p>{/each}
        </div>
        <Cartao titulo="Como o acesso funciona">
          <ul class="como">
            {#each COMO as c (c.icone)}
              <li><span class="ic azul" aria-hidden="true"><Icone nome={c.icone} tam={14} traco={2} /></span><span>{#if c.forte}<strong>{c.forte}</strong>{" "}{/if}{c.texto}</span></li>
            {/each}
          </ul>
        </Cartao>
      </div>
    {/if}
  </div>
{:else}
  {@const d = dados}
  {@const n = d.numeros}
  <div class="acessos" class:celular>
    {#if celular}
      {@render escolhaDeArea(d)}
      <div class="nums tres">
        <div class="num"><strong class="sv-num">{numero(n.comAcesso)}</strong><span>com acesso</span></div>
        <div class="num"><strong class="sv-num">{numero(n.esperando)}</strong><span>esperando</span></div>
        <div class="num"><strong class="sv-num">{numero(n.vagos)}</strong><span>{plural(n.vagos, "vago", "vagos")}</span></div>
        <div class="num faixa"><strong class="sv-num azul">{numero(n.doisNiveis)}</strong><span>com cargo em dois níveis</span></div>
      </div>
      <Cartao pad="justo">
        <ul class="lista-cel">
          {#each d.congregacoes as c (c.id)}
            <li>
              <button type="button" class="linha-cel" onclick={() => abrirCongregacao(c.id)}>
                <span class="txt"><strong>{c.numero ?? "—"} · {c.nome}</strong><small>{c.olhar.texto}</small></span>
                {#if c.vagos}<Chip tom="atrasado">{c.vagos} {plural(c.vagos, "vago", "vagos")}</Chip>{:else}<Chip tom="ok">em dia</Chip>{/if}
              </button>
            </li>
          {/each}
        </ul>
      </Cartao>
      <Cartao titulo="A diretoria da área" pad="justo">
        <ul class="lista">{#each d.diretoria as l (chave(l))}{@render linhaDaDiretoria(l)}{/each}</ul>
      </Cartao>
      {@render doisNiveis(d)}
    {:else}
      <Cabecalho titulo="Os acessos dos cargos da {d.area.nome}" sub="{d.area.congregacoes === 1 ? 'a congregação' : `as ${d.area.congregacoes} congregações`} e a diretoria da área · {dataBr(d.hoje)}">
        {#snippet acoes()}{@render escolhaDeArea(d)}{/snippet}
      </Cabecalho>
      <div class="nums">
        <div class="num"><strong class="sv-num">{numero(n.comAcesso)}</strong><span>com acesso na área</span></div>
        <div class="num"><strong class="sv-num" class:ouro={n.esperando > 0}>{numero(n.esperando)}</strong><span>esperando o termo</span></div>
        <div class="num"><strong class="sv-num" class:verm={n.vagos > 0}>{numero(n.vagos)}</strong><span>{plural(n.vagos, "cargo vago", "cargos vagos")}</span></div>
        <div class="num"><strong class="sv-num azul">{numero(n.doisNiveis)}</strong><span>com cargo em dois níveis</span></div>
      </div>
      <div class="dois area">
        <div class="col">
          <Cartao pad="nenhum">
            {#if !d.congregacoes.length}
              <p class="vazio">A área ainda não tem congregação.</p>
            {:else}
              <table class="tab tab-area">
                <thead><tr><th>Nº</th><th>Congregação</th><th>Acesso</th><th>Espera</th><th>Vagos</th><th>O que olhar</th></tr></thead>
                <tbody>
                  {#each d.congregacoes as c (c.id)}
                    <tr class="clica" onclick={() => abrirCongregacao(c.id)}>
                      <td>{c.numero ?? "—"}</td>
                      <td><button type="button" class="link nome" onclick={(e) => { e.stopPropagation(); abrirCongregacao(c.id); }}>{c.nome}</button></td>
                      <td>{c.comAcesso}</td>
                      <td>{#if c.esperando}<strong class="ouro">{c.esperando}</strong>{:else}0{/if}</td>
                      <td>{#if c.vagos}<strong class="verm">{c.vagos}</strong>{:else}0{/if}</td>
                      <td>{c.olhar.texto}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            {/if}
          </Cartao>
          <p class="nota">Tocar numa congregação abre os acessos dela, como o dirigente vê.</p>
        </div>
        <div class="col">
          <Cartao titulo="A diretoria da área" pad="justo">
            <ul class="lista">{#each d.diretoria as l (chave(l))}{@render linhaDaDiretoria(l)}{/each}</ul>
          </Cartao>
          {@render doisNiveis(d)}
          <p class="nota">Cada cargo vale no nível dele: do que é da área, cada um vê só o que o cargo da área traz.</p>
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .acessos { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .nums { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .nums.cinco { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .nums.tres { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .num { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 10px 14px; line-height: 1.25; min-width: 0; display: flex; flex-direction: column; }
  .num strong { font-size: 24px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; }
  .num strong.ouro, strong.ouro { color: #8A5A00; }
  .num strong.verm, strong.verm { color: #B91C1C; }
  .num strong.azul { color: #1D4ED8; }
  .num span { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .celular .num { border-radius: 12px; padding: 7px 10px; line-height: 1.2; }
  .celular .num strong { font-size: 19px; }
  .celular .num span { font-size: 11.5px; white-space: normal; }
  .nums.dois-n { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  /* o 4º número da área, no celular: uma faixa embaixo dos três */
  .num.faixa { grid-column: 1 / -1; flex-direction: row; align-items: baseline; gap: 8px; }
  .dois { display: grid; gap: 14px; align-items: start; }
  .dois.local { grid-template-columns: minmax(0, 2.1fr) minmax(0, 1fr); }
  .dois.area { grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); }
  .col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .tab { width: 100%; border-collapse: collapse; font-size: 13px; table-layout: fixed; }
  .tab th { text-align: left; font-size: 12px; font-weight: 600; color: var(--sv-suave); padding: 0 12px; height: 34px; background: var(--sv-fundo); }
  .tab td { padding: 4px 12px; height: 42px; border-top: 1px solid var(--sv-linha); color: var(--sv-texto); vertical-align: middle; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tab th:nth-child(1) { width: 20%; } .tab th:nth-child(2) { width: 21%; } .tab th:nth-child(3) { width: 132px; } .tab th:nth-child(4) { width: 23%; }
  .tab .c-acao { width: 84px; }
  .tab-area th:nth-child(1) { width: 52px; } .tab-area th:nth-child(2) { width: auto; } .tab-area th:nth-child(3) { width: 62px; } .tab-area th:nth-child(4) { width: 66px; }
  .tab-area th:nth-child(5) { width: 54px; } .tab-area th:nth-child(6) { width: 38%; }
  .cargo, .nome { font-weight: 700; color: var(--sv-titulo); }
  .clica { cursor: pointer; }
  .clica:hover td { background: var(--sv-fundo); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .suave { color: var(--sv-suave); }
  .voce { font-size: 12px; color: var(--sv-suave); white-space: nowrap; }
  .mais1 { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; }
  .link { font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 4px 0; text-align: left; }
  .link:disabled { opacity: .55; cursor: progress; }
  .link.alvo { min-height: 44px; padding: 0 2px; flex: none; }
  .link.nome { color: var(--sv-titulo); }
  .link.nome:hover { color: var(--sv-link); text-decoration: underline; }
  .como { list-style: none; margin: 0; padding: 0; }
  .como li { display: flex; gap: 10px; align-items: flex-start; padding: 8px 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .como li + li { border-top: 1px solid var(--sv-linha); }
  .como strong { color: var(--sv-titulo); }
  .ic { width: 26px; height: 26px; border-radius: 7px; flex: none; display: flex; align-items: center; justify-content: center; background: #DCFCE7; color: #15803D; }
  .ic.azul { width: 22px; height: 22px; border-radius: 6px; background: var(--sv-info-fundo); color: #1D4ED8; margin-top: 1px; }
  .lista { list-style: none; margin: 0; padding: 0 0 4px; }
  .pes { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 4px 0; }
  .pes + .pes { border-top: 1px solid var(--sv-linha); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .txt strong { font-size: 13px; color: var(--sv-titulo); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt small { font-size: 11.5px; color: var(--sv-suave); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt small.depois, td .depois { display: block; font-size: 11.5px; line-height: 1.3; color: var(--sv-suave); white-space: normal; }
  /* no celular, o nome e a linha de baixo quebram em vez de cortar com "…" (#163) */
  .celular .txt strong, .celular .txt small { white-space: normal; overflow-wrap: anywhere; }
  .lista-cel { list-style: none; margin: 0; padding: 0; }
  .lista-cel li { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 4px 0; }
  .lista-cel li + li { border-top: 1px solid var(--sv-linha); }
  .linha-cel { width: 100%; display: flex; align-items: center; gap: 10px; border: 0; background: transparent; font: inherit; text-align: left; padding: 0; cursor: pointer; color: var(--sv-texto); min-height: 40px; }
  .area-sel { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: var(--sv-suave); }
  .area-sel select { font: inherit; font-size: 14px; color: var(--sv-titulo); background: var(--sv-sup); border: 1px solid var(--sv-campo-borda); border-radius: 10px; height: 38px; padding: 0 10px; }
  .celular .area-sel select { flex: 1; height: 44px; font-size: 16px; }
  .celular .area-sel { display: flex; }
  .nota { margin: 0; font-size: 11.5px; line-height: 1.45; color: var(--sv-suave); }
  .nota.pad { padding: 4px 0 10px; }
  .vazio { font-size: 13px; color: var(--sv-suave); padding: 14px 16px; margin: 0; }
  @media (max-width: 1100px) { .dois.local, .dois.area { grid-template-columns: minmax(0, 1fr); } .nums.cinco { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>
