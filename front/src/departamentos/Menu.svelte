<!-- O menu do módulo Departamentos na barra da esquerda (r39Grupos): O mês (o painel, o relatório e, para quem confere, a fila); Resultados (o consolidado
     e o mês a mês); e, só para a Secretaria Geral, as Regras (os campos, os prazos e quem faz cada passo). -->
<script lang="ts">
  import MenuModulo from "../comum/MenuModulo.svelte";
  import { ponte } from "../comum/ponte";
  import { nav, ir, base, type ChaveMenu } from "./estado.svelte";

  const papel = $derived(base.dados?.papel ?? null);
  const confere = $derived(papel === "AREA" || papel === "GERAL" || papel === "SECRETARIA");
  const item = (chave: ChaveMenu, rotulo: string, icone: string) => ({ chave, rotulo, icone });
  const grupos = $derived([
    { nome: "O mês", icone: "calendario", itens: [item("painel", "Painel do mês", "calendario"), item("relatorio", "Relatório do mês", "doc"), ...(confere ? [item("conferir", "Para conferir", "check")] : [])] },
    { nome: "Resultados", icone: "grafico", itens: [item("consolidado", "Consolidado", "grafico"), item("meses", "Mês a mês", "tendencia")] },
    ...(papel === "SECRETARIA" ? [{ nome: "Regras", icone: "prancheta", itens: [item("campos", "Campos dos departamentos", "prancheta"), item("prazos", "Prazos", "relogio"), item("passos", "Quem faz cada passo", "pessoas")] }] : [])
  ]);
  function escolher(k: ChaveMenu) {
    ir(k === "relatorio" ? { tela: k, departamento: null, congregacao: null } : { tela: k }, true);
    ponte().fecharGavetaCelular();
  }
</script>

<MenuModulo rotulo="Menu dos Departamentos" chaveGuardada="ieadespaDepartamentosGruposFechados" soAtivoAberto {grupos} ativo={nav.rota.tela} onescolher={escolher} />
