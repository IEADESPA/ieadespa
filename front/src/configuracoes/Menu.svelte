<!-- O menu do módulo Configurações (r40 e r41: "Listas do sistema"), só com as listas que já têm tela. -->
<script lang="ts">
  import MenuModulo from "../comum/MenuModulo.svelte";
  import { ponte } from "../comum/ponte";
  import { nav, ir, type Tela } from "./estado.svelte";

  const grupos: { nome: string; icone: string; itens: { chave: Tela; rotulo: string; icone: string }[] }[] = [{ nome: "Listas do sistema", icone: "planilha", itens: [
    { chave: "departamentos", rotulo: "Departamentos", icone: "pasta" },
    { chave: "familia", rotulo: "Vínculos de família", icone: "coracao" }
  ] }];
</script>

<MenuModulo rotulo="Menu das Configurações" chaveGuardada="ieadespaConfiguracoesGruposFechados" {grupos} ativo={nav.tela === "criar" || nav.tela === "excluir" ? "departamentos" : nav.tela}
  onescolher={(k) => { ir(k); ponte().fecharGavetaCelular(); }} />
