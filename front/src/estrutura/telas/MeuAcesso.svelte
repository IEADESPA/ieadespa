<!-- O MEU ACESSO NO SISTEMA (F6d; r36-varios, o João: "2 cargos, cada um no nível dele"). Abre da Minha vida (o cartão "O meu acesso no sistema", embaixo
     do termo de posse, só para quem tem cargo), no lugar da minha ficha: "Minha vida na igreja › Meu acesso". O servidor diz tudo (GET
     termos-posse/meu-acesso, sempre o da sessão): os meus cargos, cada um no nível dele; onde vejo cada módulo e por que cargo (só o que já vale: o
     termo aceito e os 90 dias de membro); o que não vejo ("O Financeiro das outras 6 congregações da Área 4: o cargo de pastor não traz o Financeiro.")
     e onde o módulo abre. O cargo que ainda não vale diz o que falta. No notebook, à direita, "Como funciona" e "Ver os meus termos de posse" (um termo
     abre direto; mais de um mostra a lista); no celular, os cargos, os módulos e a nota, como no desenho, e, pela regra dele de 11/12 (#163: toda função
     do notebook vai ao celular), também "Ver os meus termos de posse". -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { pedir } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { tela } from "../../comum/tela.svelte";
  import { dataBr } from "../../comum/formato";
  import type { TomChip } from "../../comum/tipos";
  import type { CargoDoMeuAcesso, MeuAcesso, TermoMeuCurto } from "../tipos";

  interface Props { onfechar: () => void }
  let { onfechar }: Props = $props();
  const celular = $derived(tela.celular);

  let dados = $state<MeuAcesso | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<MeuAcesso>("/termos-posse/meu-acesso", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) dados = r.dados;
      else if (!r.cancelado) erro = r.mensagem;
    })();
    return () => ctl.abort();
  });
  // os meus termos de posse (o botão "Ver os meus termos de posse" só aparece com algum; o cargo da Geral não tem termo)
  let termos = $state<readonly TermoMeuCurto[]>([]);
  $effect(() => {
    const ctl = new AbortController();
    void pedir<{ lista: TermoMeuCurto[] }>("/termos-posse/meus", { sinal: ctl.signal }).then((r) => { if (r.ok) termos = r.dados.lista; });
    return () => ctl.abort();
  });
  // o caminho do topo: "Minha vida na igreja › Meu acesso"; o ← (celular) volta à minha ficha
  $effect(() => {
    ponte().trilha([{ rotulo: "Minha vida na igreja", ir: onfechar }, { rotulo: "Meu acesso" }], "Meu acesso", onfechar);
  });

  // o nível de cada cargo: o ícone e a etiqueta (r36: a área com a igreja em ouro e a etiqueta azul; a congregação com o escudo verde)
  const NIVEL: Record<CargoDoMeuAcesso["nivel"], { icone: string; fundo: string; etiqueta: string; tom: TomChip }> = {
    AREA: { icone: "igreja", fundo: "ouro", etiqueta: "área", tom: "info" },
    CONGREGACAO: { icone: "escudo", fundo: "verde", etiqueta: "congregação", tom: "ok" },
    GLOBAL: { icone: "escudo", fundo: "roxo", etiqueta: "Geral", tom: "roxo" },
    SEM_CARGO: { icone: "chave", fundo: "roxo", etiqueta: "sem cargo", tom: "roxo" }
  };
  // a 2ª linha do cargo: onde (e, no notebook, os módulos); o que falta quando ainda não vale; até quando, no acesso sem cargo
  function subDoCargo(c: CargoDoMeuAcesso): string {
    const partes = [c.onde];
    if (!celular) partes.push(c.modulos);
    if (c.ate) partes.push(`até ${dataBr(c.ate)}`);
    return partes.join(" · ");
  }
  const faltaDoCargo = (c: CargoDoMeuAcesso) => (c.vale ? "" : c.falta === "termo" ? "falta aceitar o termo" : c.falta === "confirmacao" ? "espera a confirmação da Geral" : c.aPartirDe ? `vale a partir de ${dataBr(c.aPartirDe)}` : "ainda não vale");
  const soCargos = $derived(!!dados && dados.cargos.every((c) => c.nivel !== "SEM_CARGO"));
  const quantos = $derived.by(() => {
    const n = dados?.cargos.length ?? 0;
    return `${n} ${soCargos ? (n === 1 ? "cargo" : "cargos") : n === 1 ? "acesso" : "acessos"}`;
  });
  const sub = $derived(dados ? `${quantos}${(dados.cargos.length ?? 0) > 1 ? ", cada um no nível dele" : ""} · ${dataBr(dados.hoje)}` : "");
  const nota = $derived(dados ? dados.abre.join(" ") : "");

  // "Ver os meus termos de posse": um termo abre direto; mais de um mostra a lista aqui mesmo
  let listaAberta = $state(false);
  function verTermos() {
    if (termos.length === 1) { ponte().abrirMeuTermo?.(termos[0]!.termoId); return; }
    listaAberta = !listaAberta;
  }
</script>

{#snippet cargos(d: MeuAcesso)}
  <Cartao titulo="Os seus cargos" pad="justo">
    {#snippet direita()}<Chip tom="info">{celular ? String(d.cargos.length) : quantos}</Chip>{/snippet}
    <ul class="lista">
      {#each d.cargos as c (c.mandatoId)}
        {@const n = NIVEL[c.nivel]}
        <li class="cargo">
          <span class="ic {n.fundo}" aria-hidden="true"><Icone nome={n.icone} tam={17} traco={2} /></span>
          <span class="txt"><strong>{c.titulo}</strong><small>{subDoCargo(c)}{#if !c.vale}<span class="falta">{` · ${faltaDoCargo(c)}`}</span>{/if}</small></span>
          <Chip tom={n.tom}>{n.etiqueta}</Chip>
        </li>
      {/each}
    </ul>
  </Cartao>
{/snippet}

{#snippet modulos(d: MeuAcesso)}
  <Cartao titulo="Onde você vê cada módulo" pad="justo">
    {#if d.modulos.length}
      <ul class="lista">
        {#each d.modulos as m (m.modulo)}
          <li class="mod">
            <strong>{m.nome}</strong>
            {#if celular}<span>{`${m.onde} · ${m.pelo}`}</span>{:else}<span>{m.onde}</span><small>{m.pelo}</small>{/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="vazio">Nenhum módulo ainda: o acesso de cada cargo vale depois que você aceita o termo de posse.</p>
    {/if}
    {#each d.naoVe as t (t)}
      <p class="nao-ve"><Icone nome="cadeado" tam={15} traco={2} /><span><strong>Não vê:</strong>{` ${t}`}</span></p>
    {/each}
  </Cartao>
{/snippet}

{#snippet meusTermos()}
  {#if termos.length}
    <Botao tipo="linha" icone="doc" largo onclick={verTermos}>Ver os meus termos de posse</Botao>
    {#if listaAberta && termos.length > 1}
      <Cartao titulo="Os meus termos de posse" pad="justo">
        <ul class="lista">
          {#each termos as t (t.termoId)}
            <li class="termo">
              <span class="txt"><strong>{t.cargo}</strong><small>{`${t.ano} · ${t.aceito ? "aceito" : "para aceitar"}`}</small></span>
              <Botao tipo={t.aceito ? "texto" : "ouro"} tam={celular ? "normal" : "pequeno"} onclick={() => ponte().abrirMeuTermo?.(t.termoId)}>{t.aceito ? "Abrir" : "Ler e aceitar"}</Botao>
            </li>
          {/each}
        </ul>
      </Cartao>
    {/if}
  {/if}
{/snippet}

{#snippet comoFunciona()}
  <Cartao titulo="Como funciona">
    <ul class="vai">
      <li><span class="ic-vai"><Icone nome="escudo" tam={15} traco={2.2} /></span><span>Cada cargo vale no nível dele. Um não alarga o outro.</span></li>
      <li><span class="ic-vai"><Icone nome="relogio" tam={15} traco={2.2} /></span><span>Se um cargo acabar, o outro continua como está.</span></li>
      <li><span class="ic-vai"><Icone nome="pessoa" tam={15} traco={2.2} /></span><span>Sem cargo nenhum, você continua membro: Minha vida e as contribuições.</span></li>
    </ul>
  </Cartao>
{/snippet}

<div class="sv meu-acesso" class:celular>
  {#if erro && !dados}
    <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
  {:else if !dados}
    <Estado tipo="carregando" linhas={6} />
  {:else if !dados.cargos.length}
    {#if !celular}<Cabecalho titulo="O meu acesso no sistema" sub={dataBr(dados.hoje)} />{/if}
    <Estado tipo="vazio" texto="Você não tem cargo agora: entra como membro, com a Minha vida e as contribuições." />
  {:else if celular}
    <div class="pilha">
      {@render cargos(dados)}
      {@render modulos(dados)}
      {#if nota}<p class="nota">{nota}</p>{/if}
      {@render meusTermos()}
    </div>
  {:else}
    <Cabecalho titulo="O meu acesso no sistema" {sub} />
    <div class="dois">
      <div class="col">
        {@render cargos(dados)}
        {@render modulos(dados)}
      </div>
      <div class="col">
        {@render comoFunciona()}
        {#if nota}<p class="nota">{nota}</p>{/if}
        {@render meusTermos()}
      </div>
    </div>
  {/if}
</div>

<style>
  .meu-acesso { display: flex; flex-direction: column; gap: 14px; animation: aparece .18s ease-out; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .lista { list-style: none; margin: 0; padding: 0 0 4px; }
  .lista > li + li { border-top: 1px solid var(--sv-linha); }
  .cargo, .termo { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 4px 0; }
  .celular .cargo { min-height: 44px; }
  .ic { width: 32px; height: 32px; border-radius: 9px; flex: none; display: flex; align-items: center; justify-content: center; }
  .ic.verde { background: #DCFCE7; color: #15803D; }
  .ic.ouro { background: #FFF4D1; color: #8A5A00; }
  .ic.roxo { background: var(--sv-roxo-fundo); color: var(--sv-roxo); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); font-weight: 700; }
  .txt small { font-size: 11.5px; color: var(--sv-suave); }
  .falta { color: var(--sv-pend); font-weight: 600; }
  .mod { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; align-items: center; padding: 8px 0; }
  .mod strong { font-size: 13.5px; color: var(--sv-titulo); }
  .mod span { font-size: 13px; color: var(--sv-texto); }
  .mod small { font-size: 12px; color: var(--sv-suave); }
  .celular .mod { grid-template-columns: 1fr; gap: 0; padding: 6px 0; }
  .vazio { margin: 4px 0 8px; font-size: 12.5px; color: var(--sv-suave); }
  .nao-ve { display: flex; gap: 8px; align-items: flex-start; margin: 0; padding: 6px 0 8px; font-size: 12.5px; line-height: 1.4; color: var(--sv-texto); }
  .nao-ve :global(svg) { color: #B91C1C; margin-top: 1px; }
  .nao-ve strong { color: var(--sv-titulo); }
  .nota { margin: 0; font-size: 11.5px; line-height: 1.45; color: var(--sv-suave); }
  .vai { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .vai li { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .vai li + li { border-top: 1px solid var(--sv-linha); }
  .ic-vai { width: 22px; height: 22px; flex: none; border-radius: 6px; background: #E8EEFB; color: #1D4ED8; display: flex; align-items: center; justify-content: center; }
  @keyframes aparece { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
</style>
