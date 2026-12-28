<!-- O módulo Configurações: o caminho no topo ("Configurações › Listas do sistema › Vínculos de família") e a tela. No celular, o ← sai do módulo. -->
<script lang="ts">
  import { ponte } from "../comum/ponte";
  import { tela } from "../comum/tela.svelte";
  import VinculosFamilia from "./telas/VinculosFamilia.svelte";

  const p = ponte();
  p.escopoDoModulo("Só a Secretaria Geral");
  p.trilha([{ rotulo: "Configurações" }, { rotulo: "Listas do sistema" }, { rotulo: "Vínculos de família" }], "Vínculos de família", () => p.sairDoModulo());
</script>

<div class="sv configuracoes" class:celular={tela.celular}>
  <div class="tela"><VinculosFamilia celular={tela.celular} /></div>
</div>

<style>
  .configuracoes { display: flex; flex-direction: column; min-height: 100%; }
  .tela { display: flex; flex-direction: column; gap: 14px; animation: aparece .18s ease-out; }
  .celular .tela { padding: 12px 14px; }
  @keyframes aparece { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
</style>
