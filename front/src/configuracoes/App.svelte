<!-- O módulo Configurações: o caminho no topo ("Configurações › Listas do sistema › Departamentos › Criar outro") e a tela. No celular, o ← volta uma tela
     ou sai do módulo. -->
<script lang="ts">
  import { ponte } from "../comum/ponte";
  import { tela } from "../comum/tela.svelte";
  import { nav, ir } from "./estado.svelte";
  import CriarDepartamento from "./telas/CriarDepartamento.svelte";
  import Departamentos from "./telas/Departamentos.svelte";
  import ExcluirDepartamento from "./telas/ExcluirDepartamento.svelte";
  import VinculosFamilia from "./telas/VinculosFamilia.svelte";

  const p = ponte();
  p.escopoDoModulo("Só a Secretaria Geral");
  const lista = () => ir("departamentos");
  $effect(() => {
    const raiz = [{ rotulo: "Configurações" }, { rotulo: "Listas do sistema" }], sair = () => p.sairDoModulo();
    if (nav.tela === "criar") p.trilha([...raiz, { rotulo: "Departamentos", ir: lista }, { rotulo: "Criar outro" }], "Criar outro", lista);
    else if (nav.tela === "excluir") p.trilha([...raiz, { rotulo: "Departamentos", ir: lista }, { rotulo: "Excluir" }], "Excluir", lista);
    else if (nav.tela === "departamentos") p.trilha([...raiz, { rotulo: "Departamentos" }], "Departamentos", sair);
    else p.trilha([...raiz, { rotulo: "Vínculos de família" }], "Vínculos de família", sair);
  });
</script>

<div class="sv configuracoes" class:celular={tela.celular}>
  {#key nav.tela}
    <div class="tela">
      {#if nav.tela === "criar"}<CriarDepartamento celular={tela.celular} />
      {:else if nav.tela === "excluir"}<ExcluirDepartamento celular={tela.celular} />
      {:else if nav.tela === "departamentos"}<Departamentos celular={tela.celular} />
      {:else}<VinculosFamilia celular={tela.celular} />{/if}
    </div>
  {/key}
</div>

<style>
  .configuracoes { display: flex; flex-direction: column; min-height: 100%; }
  .tela { display: flex; flex-direction: column; gap: 14px; animation: aparece .18s ease-out; }
  .celular .tela { padding: 12px 14px; }
  @keyframes aparece { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
</style>
