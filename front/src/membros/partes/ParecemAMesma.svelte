<!-- Aba 1 de Fichas repetidas (r37-repetidas): as duplas que parecem a mesma pessoa — o mesmo nome e nascimento, o nome parecido com o mesmo nascimento, ou
     marcadas por alguém. "Comparar" abre a tela de juntar; a dupla com uma ficha de outra área a área vê, mas só a Secretaria Geral junta. A área e a Geral
     filtram (áreas diferentes ou duas congregações; marcadas por alguém); a congregação vê só as dela. -->
<script lang="ts">
  import { dataBr, plural } from "../../comum/formato";
  import Avatar from "../../comum/Avatar.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { ir } from "../estado.svelte";
  import type { CaixaRepetidas, DuplaRepetida, EscopoRepetidas } from "../tipos";

  interface Props { caixa: CaixaRepetidas<DuplaRepetida>; nivel: EscopoRepetidas["nivel"]; escopo: EscopoRepetidas | null; celular: boolean; ontentar: () => void }
  let { caixa, nivel, escopo, celular, ontentar }: Props = $props();

  type Filtro = "todas" | "onde" | "marcadas";
  let filtro = $state<Filtro>("todas");
  const FILTROS = $derived<readonly { chave: Filtro; rotulo: string }[]>([
    { chave: "todas", rotulo: "Todas" },
    { chave: "onde", rotulo: nivel === "GERAL" ? "Áreas diferentes" : "Duas congregações" },
    { chave: "marcadas", rotulo: "Marcadas por alguém" }
  ]);
  const visiveis = $derived(caixa.itens.filter((d) =>
    filtro === "todas" ? true : filtro === "marcadas" ? d.marcada : d.onde === (nivel === "GERAL" ? "AREAS" : "CONGREGACOES")));
  // a escolhida mostra o "×": tocar nela de novo volta para "Todas"
  const escolher = (k: Filtro) => { filtro = k === filtro ? "todas" : k; };
  // o que o servidor cortou (a lista vem até 200 duplas): o rodapé diz quantas faltam
  const resto = $derived(Math.max(0, caixa.total - caixa.itens.length));
  const pe = $derived(nivel === "GERAL" ? " · as de áreas diferentes primeiro" : nivel === "AREA" ? ` da ${escopo?.area ?? "área"}` : "");
  const regra = $derived(nivel === "GERAL"
    ? ["Fica sempre a matrícula mais antiga; o número que sobra vai para o próximo cadastro novo.", "Fichas de áreas diferentes, só a Secretaria Geral junta."]
    : nivel === "AREA"
      ? ["Fica sempre a matrícula mais antiga.", `Fichas de duas congregações da ${escopo?.area ?? "área"}, a área junta; de áreas diferentes, vão para a Secretaria Geral.`]
      : ["Fica sempre a matrícula mais antiga.", `Aqui aparecem só as duplas ${escopo?.congregacao ? `de ${escopo.congregacao}` : "da sua congregação"}; as de outra congregação vão para a área.`]);
  const linhaDaPessoa = (p: DuplaRepetida["pessoas"][number]) => `${p.matricula} · ${p.congregacao ?? "sem congregação"}${p.nascimento ? ` · ${dataBr(p.nascimento)}` : ""}`;
</script>

<!-- os filtros das duplas: a área e a Geral, no notebook e no celular (#163) -->
{#if nivel !== "LOCAL"}
  <div class="filtros" role="group" aria-label="Mostrar as duplas">
    {#each FILTROS as f (f.chave)}
      <button type="button" class="filtro" aria-pressed={filtro === f.chave} onclick={() => escolher(f.chave)}>
        {f.rotulo}{#if filtro === f.chave}<Icone nome="fechar" tam={13} traco={2.6} />{/if}
      </button>
    {/each}
  </div>
{/if}

{#if caixa.erro}<Estado tipo="erro" texto={caixa.erro} {ontentar} />
{:else if !caixa.lido}<div class="r-caixa pad"><Estado tipo="carregando" linhas={3} /></div>
{:else if !caixa.itens.length}<div class="r-caixa pad"><Estado tipo="vazio" texto="Nenhuma ficha repetida no seu escopo." /></div>
{:else if !visiveis.length}<div class="r-caixa pad"><Estado tipo="vazio" texto="Nenhuma dupla com este filtro." /></div>
{:else}
  <div class="r-caixa" class:celular>
    <ul class="r-lista">
      {#each visiveis as d (`${d.a}-${d.b}`)}
        <li class="dupla">
          {#each d.pessoas as p (p.matricula)}
            <span class="p"><Avatar nome={p.nome} tam={celular ? 28 : 32} /><span class="tx"><strong>{p.nome}</strong><small class="sv-num">{linhaDaPessoa(p)}</small></span></span>
          {/each}
          <span class="fim">
            <span class="motivo">{d.motivo}</span>
            <span class="acao">
              {#if d.podeJuntar}<Botao tipo="ouro" tam="pequeno" onclick={() => ir({ tela: "juntar", a: d.a, b: d.b })}>Comparar</Botao>
              {:else}<Chip tom="roxo">vai para a Secretaria Geral</Chip>{/if}
            </span>
          </span>
        </li>
      {/each}
    </ul>
    {#if resto > 0 && filtro === "todas"}<p class="r-pe sv-num">+ {resto} {plural(resto, "dupla", "duplas")}{pe}</p>{/if}
  </div>
{/if}

<div class="regra"><Aviso tom="info">{celular ? regra[0] : `${regra[0]} ${regra[1]}`}</Aviso></div>
{#if !celular}<p class="r-nota">“Comparar” abre a tela de juntar: só o que é diferente, campo a campo, e o que fica de cada ficha. Ali também se diz “não são a mesma pessoa”, e a dupla sai da lista.</p>{/if}

<style>
  .filtros { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .filtro {
    height: 32px; padding: 0 12px; border-radius: 16px; display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer;
    border: 1px solid var(--sv-borda); background: transparent; color: var(--sv-texto); -webkit-tap-highlight-color: transparent;
  }
  .filtro[aria-pressed="true"] { background: #0A2342; border-color: #0A2342; color: #FFFFFF; }
  :global(html[data-tema="escuro"]) .filtro[aria-pressed="true"] { background: var(--sv-ouro); border-color: var(--sv-ouro); color: #0A2342; }
  .filtro:focus-visible { outline: 2px solid var(--sv-mod); outline-offset: 2px; }
  .pad { padding: 14px 18px; }

  /* notebook: as duas fichas, o motivo (210 px) e a ação (196 px) */
  .dupla { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 418px; gap: 12px; align-items: center; min-height: 58px; padding: 6px 16px; }
  .dupla + .dupla { border-top: 1px solid var(--sv-linha); }
  .fim { display: grid; grid-template-columns: 210px 196px; gap: 12px; align-items: center; }
  .p { display: flex; align-items: center; gap: 9px; min-width: 0; }
  .tx { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
  .tx strong { font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tx small { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .motivo { font-size: 12px; line-height: 1.35; color: var(--sv-suave); }
  .acao { display: flex; justify-content: flex-end; }

  /* celular: uma ficha embaixo da outra; o motivo e a ação na mesma linha */
  .celular .r-lista { padding: 0 12px; }
  .celular .dupla { display: flex; flex-direction: column; align-items: stretch; gap: 6px; padding: 9px 0; min-height: 0; }
  .celular .fim { display: flex; align-items: center; gap: 8px; }
  .celular .motivo { flex: 1; min-width: 0; font-size: 11.5px; line-height: 1.3; }
  .celular .acao { flex: none; }
  .regra :global(div.aviso) { padding: 10px 12px; font-size: 13px; line-height: 1.4; }
</style>
