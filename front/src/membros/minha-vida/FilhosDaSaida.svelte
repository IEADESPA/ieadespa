<!-- Os filhos menores que podem sair junto (r31-pedido): cada um com a caixa de marcar. Usado pelo membro e pela secretaria. -->
<script lang="ts">
  import Avatar from "../../comum/Avatar.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { corDaIdade, subDoFilho, type FilhoDaSaida } from "./saida";

  interface Props { filhos: readonly FilhoDaSaida[]; marcados: readonly number[]; celular: boolean }
  let { filhos, marcados = $bindable(), celular }: Props = $props();
  const marcar = (id: number): void => { marcados = marcados.includes(id) ? marcados.filter((x) => x !== id) : [...marcados, id]; };
</script>

<div class="pessoas" class:celular>
  {#each filhos as f, i (f.membroId)}
    <label class="pessoa" class:primeira={i === 0}>
      <Avatar nome={f.nome} tam={celular ? 30 : 32} cor={corDaIdade(f.idade, f.sexo)} />
      <span class="quem"><strong>{f.nome}</strong><small>{subDoFilho(f)}</small></span>
      <input type="checkbox" class="escondido" checked={marcados.includes(f.membroId)} onchange={() => marcar(f.membroId)} />
      <span class="caixa" class:marcada={marcados.includes(f.membroId)} aria-hidden="true">{#if marcados.includes(f.membroId)}<Icone nome="check" tam={13} traco={3} />{/if}</span>
    </label>
  {/each}
</div>

<style>
  .pessoas { display: flex; flex-direction: column; }
  .pessoa { display: flex; align-items: center; gap: 10px; min-height: 46px; border-top: 1px solid var(--sv-linha); cursor: pointer; font-weight: 400; }
  .celular .pessoa { min-height: 44px; }
  .pessoa.primeira { border-top: none; }
  .quem { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .quem strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .quem small { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .escondido { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
  .caixa { width: 20px; height: 20px; border-radius: 6px; flex: none; display: flex; align-items: center; justify-content: center; border: 1.5px solid var(--sv-campo-borda);
    color: #FFFFFF; }
  .caixa.marcada { background: #0A2342; border-color: #0A2342; }
  .pessoa:has(.escondido:focus-visible) .caixa { outline: 3px solid var(--sv-ouro); outline-offset: 2px; }
</style>
