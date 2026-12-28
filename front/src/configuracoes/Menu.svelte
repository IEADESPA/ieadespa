<!-- O menu do módulo Configurações (r40 e r41: "Listas do sistema"), só com as listas que já têm tela. -->
<script lang="ts">
  import MenuModulo from "../comum/MenuModulo.svelte";
  import { ponte } from "../comum/ponte";

  const grupos = [{ nome: "Listas do sistema", icone: "planilha", itens: [{ chave: "familia", rotulo: "Vínculos de família", icone: "coracao" }] }];
</script>

<MenuModulo rotulo="Menu das Configurações" chaveGuardada="ieadespaConfiguracoesGruposFechados" {grupos} ativo="familia" onescolher={() => ponte().fecharGavetaCelular()} />
