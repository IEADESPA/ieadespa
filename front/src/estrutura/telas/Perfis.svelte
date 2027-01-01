<!-- O PERFIL DE CADA CARGO (r36-perfis; só a Secretaria Geral). À esquerda, os cargos da lista fixa por nível, com quantas pessoas estão no cargo e os
     módulos; à direita, o cargo escolhido: o alcance (vem do nível), o 1º e o 2º (o mesmo perfil) ou de quando vale, o que exige, os módulos com a chave
     de ligar e, só para ler, as funções que cada módulo ligado traz no nível do cargo. "Salvar o perfil" vale na hora (o servidor derruba as sessões de
     quem está no cargo, que entra de novo com o perfil novo e a mesma senha); "Quem tem este cargo" abre a lista ali mesmo. No celular: a lista e, ao
     tocar, o cargo; e, pela regra dele de 11/12 (#163: toda função do notebook vai ao celular), também "Quem tem este cargo", o que o cargo não vê
     e, no "e mais N", as outras funções do módulo.
     As despesas da congregação (#137, a resposta de 18/12/2026): nos cargos da congregação e da área, uma chave própria abaixo dos módulos, com
     "Cadastra e acompanha" ou "Só vê"; não abre o Financeiro.
     O Financeiro ligado num cargo da área (#330, 30/12/2026) diz como: "Entra inteiro" ou "Só os totais" (o pastor de área: quanto entrou e saiu por mês).
     O cargo da Geral (#242) é só para ler: o acesso dele é o do papel, em Permissões › Papéis. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import Interruptor from "../partes/Interruptor.svelte";
  import Opcoes from "../../comum/Opcoes.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import { ir } from "../estado.svelte";
  import Mais from "../partes/Mais.svelte";
  import { MODULOS, funcoesDoCargo, NO_NIVEL, ROTULO_DO_GRUPO, ALCANCE, DESPESAS, FINANCEIRO, ORDEM, despesasDe, financeiroDe, nomeDoModulo, oQueNaoVe, resumoDosModulos, nomeNaLista, pessoas }
    from "../perfis";
  import type { DespesasDoPerfil, FinanceiroDoPerfil } from "../perfis";
  import type { ModuloDoPerfil, PerfilDoCargo, PerfisDosCargos, PerfilSalvo, QuemTemOCargo } from "../tipos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  // ---------- os perfis ----------
  let dados = $state<PerfisDosCargos | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<PerfisDosCargos>("/estrutura/perfis", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) dados = r.dados;
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });
  const todos = $derived(dados?.grupos.flatMap((g) => g.cargos) ?? []);

  // o escolhido: no notebook, o primeiro da lista; no celular, nenhum até tocar
  let cargoId = $state<number | null>(null);
  const escolhido = $derived(todos.find((c) => c.cargoId === cargoId) ?? (celular ? null : todos[0] ?? null));

  // ---------- os módulos ligados (o rascunho, até salvar) ----------
  let ligados = $state<ModuloDoPerfil[]>([]);
  let salvando = $state(false);
  $effect(() => { ligados = escolhido ? [...escolhido.modulos] : []; });
  const naOrdem = (lista: readonly ModuloDoPerfil[]) => ORDEM.filter((k) => lista.includes(k));
  function alternar(m: ModuloDoPerfil) {
    if (m === "financeiro") { alternarFinanceiro(); return; }
    ligados = ligados.includes(m) ? ligados.filter((x) => x !== m) : naOrdem([...ligados, m]);
  }
  // o Financeiro: ligar começa em "Entra inteiro" (no pastor de área, em "Só os totais"); a escolha troca um pelo outro (nunca os dois)
  const semFinanceiro = (lista: readonly ModuloDoPerfil[]) => lista.filter((x) => x !== "financeiro" && x !== "fin_totais");
  function escolherFinanceiro(v: FinanceiroDoPerfil) {
    ligados = naOrdem([...semFinanceiro(ligados), v]);
  }
  function alternarFinanceiro() {
    if (financeiroDe(ligados)) ligados = semFinanceiro(ligados);
    else escolherFinanceiro(escolhido?.nivel === "AREA" && escolhido.nome === "Pastor de área" ? "fin_totais" : "financeiro");
  }
  // as despesas: ligar começa em "Cadastra e acompanha"; a escolha troca uma pela outra (nunca as duas)
  const semDespesas = (lista: readonly ModuloDoPerfil[]) => lista.filter((x) => x !== "despesas" && x !== "despesas_ver");
  function alternarDespesas() {
    ligados = despesasDe(ligados) ? semDespesas(ligados) : naOrdem([...ligados, "despesas"]);
  }
  function escolherDespesas(v: DespesasDoPerfil) {
    ligados = naOrdem([...semDespesas(ligados), v]);
  }

  async function salvar() {
    if (!escolhido || salvando) return;
    const modulos = naOrdem(ligados);
    if (modulos.join(",") === escolhido.modulos.join(",")) { ponte().avisar("O perfil já está assim: nada mudou."); return; }
    salvando = true;
    const r = await pedir<PerfilSalvo>(`/estrutura/perfis/${escolhido.cargoId}`, { metodo: "POST", corpo: { modulos } });
    salvando = false;
    if (!r.ok) { avisarFalha(r); return; }
    const nome = nomeNaLista(escolhido.nome, escolhido.posicoes);
    ponte().avisar(escolhido.nivel === "GERAL" || !r.dados.sessoesEncerradas
      ? `Perfil de ${nome} salvo.`
      : `Perfil de ${nome} salvo. Vale na hora: quem está no cargo entra de novo, com a mesma senha, e já com o perfil novo.`, "sucesso");
    cargoId = escolhido.cargoId;
    tentativa += 1;
  }

  // ---------- quem tem este cargo ----------
  let quem = $state<QuemTemOCargo | null>(null);
  let abrindoQuem = $state(false);
  let erroQuem = $state("");
  let quemAberto = $state(false);
  $effect(() => { void escolhido?.cargoId; quemAberto = false; quem = null; erroQuem = ""; todasFuncoes = false; });
  // no celular, as funções de cada módulo vêm cortadas ("e mais 3"); tocar mostra todas
  let todasFuncoes = $state(false);
  async function verQuem() {
    if (!escolhido) return;
    if (quemAberto) { quemAberto = false; return; }
    quemAberto = true;
    abrindoQuem = true;
    erroQuem = "";
    const r = await pedir<QuemTemOCargo>(`/estrutura/perfis/${escolhido.cargoId}`);
    abrindoQuem = false;
    if (r.ok) quem = r.dados;
    else { erroQuem = r.mensagem; avisarFalha(r); }
  }

  const SEM_PERFIL_NOVO = "Os cargos da lista fixa já têm o perfil deles: é só abrir o cargo e ligar ou desligar os módulos.";
</script>

{#snippet linhaDoCargo(c: PerfilDoCargo)}
  <span class="ic" aria-hidden="true"><Icone nome="escudo" tam={15} traco={2} /></span>
  <span class="txt"><strong>{nomeNaLista(c.nome, c.posicoes)}</strong><small>{pessoas(c.pessoas)} · {resumoDosModulos(c.modulos, c.soVe)}</small></span>
{/snippet}

{#snippet lista(d: PerfisDosCargos)}
  <div class="grupos">
  {#each d.grupos as g (g.nivel)}
    <div class="grupo">{ROTULO_DO_GRUPO[g.nivel]}</div>
    <ul class="lista">
      {#each g.cargos as c (c.cargoId)}
        <li class:sel={!celular && escolhido?.cargoId === c.cargoId}>
          <button type="button" class="linha" aria-current={!celular && escolhido?.cargoId === c.cargoId ? "true" : undefined} onclick={() => (cargoId = c.cargoId)}>
            {@render linhaDoCargo(c)}
            {#if celular}<span class="seta" aria-hidden="true"><Icone nome="seta" tam={16} traco={2.2} /></span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/each}
  </div>
{/snippet}

{#snippet funcoes(c: PerfilDoCargo, m: ModuloDoPerfil, max: number)}
  {@const L = funcoesDoCargo(m, c.nivel, c.papel)}
  {@const V = max && !todasFuncoes ? L.slice(0, max) : L}
  <div class="caixa">
    <div class="caixa-topo">
      <Icone nome="cadeado" tam={14} traco={2} />
      <strong>{nomeDoModulo(m)} {NO_NIVEL[c.nivel]}: o que vê</strong>
      <span class="ler">só para ler</span>
    </div>
    <ul class="funcoes" class:duas={!celular && L.length >= 6}>
      {#each V as f (f)}<li><span class="ok" aria-hidden="true"><Icone nome="check" tam={14} traco={2.4} /></span><span>{f}</span></li>{/each}
    </ul>
    {#if L.length > V.length}<button type="button" class="mais" onclick={() => (todasFuncoes = true)}>e mais {L.length - V.length} ›</button>{/if}
  </div>
{/snippet}

{#snippet quemTem()}
  {#if quemAberto}
    <div class="quem" aria-live="polite">
      {#if abrindoQuem}<Estado tipo="carregando" linhas={2} />
      {:else if erroQuem}<p class="erro" role="alert">{erroQuem}</p>
      {:else if quem}
        <!-- #271: quem ainda vai começar vem na mesma lista, com o dia; o "Tirar ›" é de quem pode pôr o cargo -->
        {@const hoje = quem.pessoas.filter((p) => !p.comeca).length}
        {#if hoje}<div class="subtit">Quem está no cargo hoje ({hoje})</div>{:else}<p class="nota">Ninguém está neste cargo hoje.</p>{/if}
        <ul class="lista">
          {#each quem.pessoas as p (p.mandatoId)}
            <li class="pessoa">
              <span class="txt"><strong>{p.nome}</strong><small>{p.rotulo}{p.lugar ? ` · ${p.lugar}` : ""}{p.numero != null ? ` (nº ${p.numero})` : ""}</small>
                {#if p.porONovo}{@const alvo = p.porONovo}<Mais onclick={() => ir({ tela: "preencher", alvo })}>Pôr o nome de {alvo.inicio?.slice(0, 4)} ›</Mais>{/if}</span>
              {#if p.espera}<Chip tom="pendente">espera a confirmação</Chip>
              {:else if p.comeca}<Chip tom="info">começa em {dataBr(p.comeca)}</Chip>
              {:else if p.valendo === null}<Chip tom="neutro">só a cadeira</Chip>
              {:else if p.valendo}<Chip tom="ok">valendo</Chip>
              {:else}<Chip tom="pendente">falta aceitar o termo</Chip>{/if}
              {#if p.podeTirar}<button type="button" class="tirar" aria-label="Tirar {p.nome} do cargo ({p.rotulo})" onclick={() => ir({ tela: "tirar", mandatoId: p.mandatoId, de: "perfis" })}>Tirar ›</button>{/if}
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet comoNoFinanceiro(valor: FinanceiroDoPerfil)}
  <Opcoes rotulo="O Financeiro do cargo" opcoes={FINANCEIRO} {valor} onescolher={escolherFinanceiro} pequenas />
{/snippet}

{#snippet perfil(c: PerfilDoCargo)}
  {@const dois = c.posicoes > 1}
  {@const daGeral = c.nivel === "GERAL"}
  {@const fin = c.nivel === "AREA" ? financeiroDe(ligados) : null}
  <Fatos {celular} linhas={[
    ["Alcance", `${ALCANCE[c.nivel]} (vem do nível, não se muda)`],
    dois ? ["O 1º e o 2º", "o mesmo perfil: os dois fazem as mesmas coisas"] : ["Vale", daGeral ? "desde a posse até o cargo acabar" : "desde o aceite do termo até o cargo acabar"],
    ["Exige", daGeral ? "membro há 90 dias ou mais" : "membro há 90 dias ou mais · o termo de posse aceito"]
  ]} />
  <div class="subtit">{celular || daGeral ? "Os módulos do cargo" : "Os módulos do cargo: ligue o módulo, e as funções do nível vêm junto"}</div>
  <div class="modulos" class:celular role="group" aria-label="Os módulos do cargo de {nomeNaLista(c.nome, c.posicoes)}">
    {#each MODULOS as m (m.chave)}
      {@const totais = m.chave === "financeiro" && fin === "fin_totais"}
      {@const on = totais || ligados.includes(m.chave)}
      <!-- o que o cargo só vê (o Financeiro do Secretário Geral, 09/12/2026) não se liga: "só vê" -->
      {@const ve = c.soVe.includes(m.chave)}
      <button type="button" class="mod" class:on role="switch" aria-checked={on} disabled={ve || daGeral} onclick={() => alternar(m.chave)}>
        {#if celular}
          <span class="mod-nome">{m.nome}</span><span class="mod-sub">{ve ? "só vê" : totais ? "só os totais" : on ? "entra" : "não entra"}</span>
        {:else}
          <span class="mod-txt"><span class="mod-nome">{m.nome}</span><span class="mod-sub">{ve ? "só vê, sem mexer" : totais ? "só os totais do mês" : on ? "entra no cargo" : "não entra"}</span></span>
        {/if}
        <Interruptor ligado={on} />
      </button>
      {#if celular && fin && m.chave === "financeiro"}<div class="fin-cel">{@render comoNoFinanceiro(fin)}</div>{/if}
    {/each}
  </div>
  {#if c.nivel !== "GERAL"}
    {#if fin && !celular}<div class="desp"><span class="fin-nome">Como entra no Financeiro</span>{@render comoNoFinanceiro(fin)}</div>{/if}
    {@const desp = despesasDe(ligados)}
    <div class="desp" class:celular>
      <button type="button" class="mod" class:on={!!desp} role="switch" aria-checked={!!desp} onclick={alternarDespesas}>
        {#if celular}
          <span class="mod-nome">Despesas</span><span class="mod-sub">{desp === "despesas" ? "cadastra" : desp ? "só vê" : "não entra"}</span>
        {:else}
          <span class="mod-txt"><span class="mod-nome">Despesas</span><span class="mod-sub">{desp === "despesas" ? "cadastra e acompanha, sem o Financeiro" : desp ? "só vê" : "não entra"}</span></span>
        {/if}
        <Interruptor ligado={!!desp} />
      </button>
      {#if desp}<Opcoes rotulo="As despesas do cargo" opcoes={DESPESAS} valor={desp} onescolher={escolherDespesas} pequenas />{/if}
    </div>
  {/if}
{/snippet}

<!-- salvar (a congregação e a área) ou, na Geral, onde se muda -->
{#snippet salvarOuOnde(c: PerfilDoCargo)}
  {#if c.papel}
    <p class="nota">O acesso deste cargo é o do papel “{c.papel}”, em Permissões › Papéis: lá só muda quem dá os acessos.</p>
  {:else}
    <Botao tipo="ouro" icone="chave" tam={celular ? "grande" : "normal"} largo ocupado={salvando} onclick={salvar}>Salvar o perfil</Botao>
  {/if}
{/snippet}

{#snippet caixas(c: PerfilDoCargo)}
  {@const mods = naOrdem(ligados)}
  {#if !mods.length && c.soVe.length}
    <!-- só vê: a nota de baixo diz o quê -->
  {:else if !mods.length}
    <p class="nota">Sem módulo nenhum, o cargo não dá acesso pelo sistema: a pessoa entra como membro.</p>
  {:else if mods.length === 1}
    {@render funcoes(c, mods[0] ?? "membros", celular ? 4 : 0)}
  {:else}
    <div class="caixas" class:celular>{#each mods as m (m)}{@render funcoes(c, m, celular ? 2 : 0)}{/each}</div>
  {/if}
{/snippet}

{#if erro && !dados}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  {@const d = dados}
  <div class="perfis" class:celular>
    {#if celular && escolhido}
      {@const c = escolhido}
      <button type="button" class="link" onclick={() => (cargoId = null)}>‹ Voltar aos perfis</button>
      <Cartao titulo="{nomeNaLista(c.nome, c.posicoes)} · {NO_NIVEL[c.nivel]}">
        {#snippet direita()}<Chip tom="info">{c.pessoas}</Chip>{/snippet}
        {@render perfil(c)}
      </Cartao>
      {@render caixas(c)}
      {#if ligados.length <= 1}<p class="nota">As funções vêm do nível do cargo. Não se marca uma por uma.</p>{/if}
      <p class="nota">{oQueNaoVe(c.nivel, financeiroDe(ligados), c.soVe.includes("financeiro"), c.papel)}</p>
      {@render salvarOuOnde(c)}
      <Botao tipo="linha" icone="pessoas" largo onclick={verQuem}>Quem tem este cargo</Botao>
      {@render quemTem()}
    {:else if celular}
      <Cartao titulo="Um perfil por cargo" pad="justo">
        {#snippet direita()}<button type="button" class="novo" disabled title={SEM_PERFIL_NOVO}>+ Perfil novo</button>{/snippet}
        {@render lista(d)}
      </Cartao>
      <p class="nota">A Secretaria Geral cuida dos perfis. O módulo traz as funções do nível do cargo.</p>
      <!-- a entrada do acesso sem cargo, a exceção (F6c: r36-varios "dar", que mora em "Perfis de acesso") -->
      <Botao tipo="linha" icone="chave" largo onclick={() => ir({ tela: "semCargo" })}>Acesso sem cargo, a exceção</Botao>
    {:else}
      <Cabecalho titulo="O perfil de cada cargo" sub="o módulo traz as funções do nível do cargo · a Secretaria Geral cuida dos perfis · {dataBr(d.hoje)}">
        <!-- a entrada do acesso sem cargo, a exceção (F6c: r36-varios "dar", que mora em "Perfis de acesso") -->
        {#snippet acoes()}<Botao tipo="linha" icone="chave" onclick={() => ir({ tela: "semCargo" })}>Acesso sem cargo</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="Um perfil por cargo" pad="justo">
          {#snippet direita()}<button type="button" class="novo" disabled title={SEM_PERFIL_NOVO}>+ Perfil novo</button>{/snippet}
          {@render lista(d)}
        </Cartao>
        {#if escolhido}
          {@const c = escolhido}
          <Cartao titulo="{nomeNaLista(c.nome, c.posicoes)} · {NO_NIVEL[c.nivel]}">
            {#snippet direita()}<Chip tom="info">{pessoas(c.pessoas)}</Chip>{/snippet}
            {@render perfil(c)}
            {@render caixas(c)}
            <p class="nota">{oQueNaoVe(c.nivel, financeiroDe(ligados), c.soVe.includes("financeiro"), c.papel)}</p>
            <div class="botoes">
              <span class="principal">{@render salvarOuOnde(c)}</span>
              <Botao tipo="linha" icone="pessoas" largo onclick={verQuem}>Quem tem este cargo</Botao>
            </div>
            {@render quemTem()}
          </Cartao>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .perfis { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.75fr); gap: 14px; align-items: start; }
  .grupos { display: flex; flex-direction: column; }
  .grupo { font-size: 11.5px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--sv-suave); padding: 6px 0 2px; }
  .lista { list-style: none; margin: 0; padding: 0 0 4px; }
  .lista li { border-radius: 8px; }
  .lista li + li { border-top: 1px solid var(--sv-linha); }
  .lista li.sel { background: var(--sv-ouro-tinta); box-shadow: inset 3px 0 0 var(--sv-ouro); border-top-color: transparent; }
  .lista li.sel + li { border-top-color: transparent; }
  .linha { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 3px 8px; border: 0; background: transparent; font: inherit; text-align: left;
    cursor: pointer; color: var(--sv-texto); border-radius: 8px; }
  .celular .linha { min-height: 44px; padding: 3px 2px; }
  .ic { width: 26px; height: 26px; border-radius: 7px; flex: none; display: flex; align-items: center; justify-content: center; background: #DCFCE7; color: #15803D; }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); }
  .pessoa .txt :global(.mais) { align-self: flex-start; padding-left: 0; }
  .celular .pessoa .txt :global(.mais) { min-height: 44px; }
  /* o nome e a linha de baixo quebram em vez de cortar com "…": no celular (#163, nomes do tamanho real a 360 px) e no notebook ("Membros e Estrutura · vê o Financeiro") */
  .txt small { font-size: 11.5px; color: var(--sv-suave); overflow-wrap: anywhere; }
  .seta { color: var(--sv-link); display: flex; flex: none; }
  .novo { font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; padding: 2px 0; cursor: pointer; white-space: nowrap; }
  .novo:disabled { cursor: not-allowed; opacity: .55; }
  .subtit { font-size: 12.5px; font-weight: 700; color: var(--sv-titulo); padding-top: 2px; }
  .modulos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .mod { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--sv-borda); background: var(--sv-sup); font: inherit;
    text-align: left; cursor: pointer; color: var(--sv-texto); min-width: 0; }
  .mod.on { border-color: #86B89A; background: #F0FAF3; }
  .mod:disabled { cursor: default; opacity: .7; }
  :global(html[data-tema="escuro"]) .mod.on { border-color: #166534; background: #14532D; }
  .mod-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
  .mod-nome { font-size: 13.5px; font-weight: 700; color: var(--sv-suave); }
  .mod.on .mod-nome { color: var(--sv-titulo); }
  .mod-sub { font-size: 11.5px; color: var(--sv-suave); }
  .modulos.celular { display: flex; flex-direction: column; gap: 0; }
  .modulos.celular .mod { border: 0; border-radius: 0; background: transparent; padding: 0; min-height: 35px; }
  .modulos.celular .mod + .mod { border-top: 1px solid var(--sv-linha); }
  .modulos.celular .mod-nome { flex: 1; font-weight: 600; }
  .mod:focus-visible { outline: 2px solid var(--sv-ouro); outline-offset: 2px; }
  .desp { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 8px; align-items: center; }
  .fin-nome { font-size: 13px; font-weight: 600; color: var(--sv-titulo); padding-left: 10px; }
  .fin-cel { padding-bottom: 8px; border-bottom: 1px solid var(--sv-linha); }
  .desp.celular { display: flex; flex-direction: column; align-items: stretch; gap: 6px; border-top: 1px solid var(--sv-linha); }
  .desp.celular .mod { border: 0; border-radius: 0; background: transparent; padding: 0; min-height: 35px; }
  .desp.celular .mod-nome { flex: 1; font-weight: 600; }
  .caixas { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .caixas.celular { grid-template-columns: 1fr; }
  .caixa { border: 1px solid var(--sv-borda); border-radius: 12px; background: var(--sv-fundo); padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .celular .caixa { padding: 8px 10px; }
  .caixa-topo { display: flex; align-items: center; gap: 8px; padding-bottom: 2px; color: var(--sv-suave); }
  .caixa-topo strong { flex: 1; min-width: 0; font-size: 12.5px; color: var(--sv-titulo); }
  .ler { font-size: 11px; color: var(--sv-suave); white-space: nowrap; }
  .funcoes { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr; column-gap: 16px; }
  .funcoes.duas { grid-template-columns: 1fr 1fr; }
  .funcoes li { display: flex; align-items: center; gap: 8px; min-height: 27px; font-size: 12.5px; line-height: 1.25; color: var(--sv-texto); }
  .celular .funcoes li { min-height: 26px; }
  .ok { color: #15803D; display: flex; flex: none; }
  .mais { font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; padding: 0 2px; cursor: pointer;
    min-height: 44px; display: inline-flex; align-items: center; }
  .botoes { display: flex; gap: 10px; padding-top: 2px; }
  .botoes > :global(*) { flex: 1; }
  .botoes > .principal { flex: 1.3; display: flex; }
  .quem { border-top: 1px solid var(--sv-linha); padding-top: 6px; }
  .pessoa { display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 3px 0; }
  .tirar { font: inherit; font-size: 12.5px; font-weight: 600; color: var(--sv-suave); background: transparent; border: 0; cursor: pointer; white-space: nowrap; padding: 4px 0; flex: none; }
  .tirar:hover { color: #B91C1C; text-decoration: underline; }
  .tirar:focus-visible { outline: 2px solid var(--sv-ouro); outline-offset: 2px; }
  .celular .tirar { min-height: 44px; min-width: 44px; text-align: right; }
  .nota { margin: 0; font-size: 12px; line-height: 1.55; color: var(--sv-suave); }
  .erro { margin: 0; font-size: 12.5px; font-weight: 600; color: var(--sv-atr); }
  .link { font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 4px 0; text-align: left; align-self: flex-start; }
  @media (max-width: 1100px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
