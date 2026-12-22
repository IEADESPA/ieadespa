<!-- O módulo Departamentos (#194, r39): a tela de agora, o caminho no topo ("Departamentos › Relatório do mês") e o cabeçalho do módulo. No celular, a barra
     do alto mostra o título que a tela pedir ("UMADESPA · fevereiro"), com o ← das telas de dentro. -->
<script lang="ts">
  import { ponte } from "../comum/ponte";
  import { tela, sobreposta } from "../comum/tela.svelte";
  import Estado from "../comum/Estado.svelte";
  import { nav, ir, voltar, base, lerBase, escopo, mes, hojeAqui, type ChaveMenu } from "./estado.svelte";
  import Painel from "./telas/Painel.svelte";
  import Consolidado from "./telas/Consolidado.svelte";
  import Meses from "./telas/Meses.svelte";
  import Conferir from "./telas/Conferir.svelte";
  import Relatorio from "./telas/Relatorio.svelte";
  import Campos from "./telas/Campos.svelte";
  import Prazos from "./telas/Prazos.svelte";
  import Passos from "./telas/Passos.svelte";

  // os relatórios novos começam em janeiro de 2027 (os de 2026 ficam na tela antiga, no item de baixo do menu)
  const comecou = hojeAqui() >= "2027-01-01";
  if (comecou) void lerBase();

  const ROTULOS: Record<ChaveMenu, string> = { painel: "Painel do mês", relatorio: "Relatório do mês", conferir: "Para conferir", consolidado: "Consolidado", meses: "Mês a mês",
    campos: "Campos dos departamentos", prazos: "Prazos", passos: "Quem faz cada passo" };
  // o título que a tela pediu vale só para ela: a seguinte começa com o rótulo do menu
  let pedido = $state.raw({ chave: "", titulo: "" });
  const chaveTela = $derived(JSON.stringify([nav.rota, mes.agora]));
  const tituloCelular = $derived(pedido.chave === chaveTela ? pedido.titulo : "");
  $effect(() => {
    const p = ponte(), rotulo = ROTULOS[nav.rota.tela];
    p.trilha([{ rotulo: "Departamentos", ir: () => ir({ tela: "painel" }, true) }, { rotulo }], sobreposta.titulo ?? (tituloCelular || rotulo), sobreposta.fechar ?? (nav.pilha.length || nav.rota.tela === "prazos" ? voltar : null));
    p.menuRecolhido(null);
  });
  $effect(() => { if (base.dados) ponte().escopoDoModulo(escopo(base.dados)); });
  const ontitulo = (titulo: string) => (pedido = { chave: chaveTela, titulo });
</script>

<div class="sv departamentos" class:celular={tela.celular}>
  <div class="tela">
    {#if !comecou}
      <Estado tipo="vazio" texto="Os relatórios novos dos departamentos começam em janeiro de 2027. Os de 2026 continuam em “Relatórios até 2026”, no menu." />
    {:else if base.erro && !base.dados}
      <Estado tipo="erro" texto={base.erro} ontentar={() => void lerBase()} />
    {:else if !base.dados}
      <Estado tipo="carregando" linhas={5} />
    {:else}
      {#key chaveTela}
        {#if nav.rota.tela === "relatorio"}<Relatorio departamento={nav.rota.departamento} congregacao={nav.rota.congregacao} celular={tela.celular} {ontitulo} />
        {:else if nav.rota.tela === "painel"}<Painel departamento={nav.rota.departamento ?? null} area={nav.rota.area ?? null} celular={tela.celular} {ontitulo} />
        {:else if nav.rota.tela === "conferir"}<Conferir celular={tela.celular} {ontitulo} />
        {:else if nav.rota.tela === "consolidado"}<Consolidado celular={tela.celular} {ontitulo} />
        {:else if nav.rota.tela === "meses"}<Meses celular={tela.celular} {ontitulo} />
        {:else if nav.rota.tela === "campos"}<Campos rateio={nav.rota.rateio ?? false} celular={tela.celular} {ontitulo} />
        {:else if nav.rota.tela === "prazos"}<Prazos celular={tela.celular} />
        {:else}<Passos celular={tela.celular} />{/if}
      {/key}
    {/if}
  </div>
</div>

<style>
  /* a cor do módulo (r39): o rosa-escuro dos Departamentos; o azul, o verde e o roxo das etiquetas são os mesmos do sistema */
  .departamentos { display: flex; flex-direction: column; min-height: 100%; --sv-mod: #BE185D; --sv-mod-fundo: #FCE7F3; --dep-azul: #1D4ED8; --dep-azul-fundo: #E3ECFD; --dep-verde: #0F766E; --dep-verde-fundo: #DDF3EF; --dep-g1: #2563EB; --dep-g2: #BE185D; --dep-g3: #64748B; }
  :global(html[data-tema="escuro"]) .departamentos { --sv-mod: #F9A8D4; --sv-mod-fundo: #4A1530; --dep-azul: #93B4F8; --dep-azul-fundo: #1E3A6E; --dep-verde: #5EEAD4; --dep-verde-fundo: #0F3D3A; --dep-g1: #60A5FA; --dep-g2: #F472B6; --dep-g3: #94A3B8; }
  .tela { display: flex; flex-direction: column; gap: 14px; animation: aparece .18s ease-out; }
  .celular .tela { gap: 10px; padding: 12px 14px; }
  @keyframes aparece { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
</style>
