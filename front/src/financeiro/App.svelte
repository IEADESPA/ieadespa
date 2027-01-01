<!-- O módulo Financeiro ("Finanças" no desenho): a tela de agora, o caminho no topo ("Finanças › Blocos de recibo") e o cabeçalho do módulo.
     No celular, a barra do alto mostra o título que a tela pedir ("Lançar") e, com uma peça cobrindo a tela (o seletor), o título e o voltar
     dela. -->
<script lang="ts">
  import { ponte } from "../comum/ponte";
  import { tela, sobreposta } from "../comum/tela.svelte";
  import EmConstrucao from "../comum/EmConstrucao.svelte";
  import { nav, ir, itemDe, itemDoMenu, escopo, textoEscopoModulo, barra, inicioDoNivel, nivelDaSessao, acessoDespesas, acessoTotais } from "./estado.svelte";
  import Painel from "./telas/Painel.svelte";
  import Blocos from "./telas/Blocos.svelte";
  import Lancamentos from "./telas/Lancamentos.svelte";
  import Repasses from "./telas/Repasses.svelte";
  import ComprovantesDepartamentos from "./telas/ComprovantesDepartamentos.svelte";
  import Caixa from "./telas/Caixa.svelte";
  import Saldos from "./telas/Saldos.svelte";
  import Departamentos from "./telas/Departamentos.svelte";
  import Rateio from "./telas/Rateio.svelte";
  import Tesouro from "./telas/Tesouro.svelte";
  import RelatorioMes from "./telas/RelatorioMes.svelte";
  import TotaisArea from "./telas/TotaisArea.svelte";
  import VisaoGeral from "./telas/VisaoGeral.svelte";
  import Fechamento from "./telas/Fechamento.svelte";
  import Contador from "./telas/Contador.svelte";
  import Despesas from "./telas/Despesas.svelte";

  const rotuloAgora = $derived(itemDe(itemDoMenu(nav.rota))?.rotulo ?? "Finanças");

  $effect(() => {
    const p = ponte();
    const rotulo = rotuloAgora;
    const passo = barra.passo;
    const inicio = inicioDoNivel(acessoDespesas(), acessoTotais());
    const partes = [{ rotulo: "Finanças", ir: () => ir(inicio), aqui: nav.rota.tela === inicio.tela }, passo ? { rotulo, ir: passo.voltar } : { rotulo }, ...(passo ? [{ rotulo: passo.rotulo }] : [])];
    p.trilha(partes, sobreposta.titulo ?? barra.tituloCelular ?? rotulo, sobreposta.fechar ?? passo?.voltar ?? null);
  });
  $effect(() => { const t = textoEscopoModulo(escopo.tela); if (t) ponte().escopoDoModulo(t); });
</script>

<div class="sv financeiro" class:celular={tela.celular}>
  <div class="tela">
    {#if nav.rota.tela === "painel"}
      <Painel celular={tela.celular} />
    {:else if nav.rota.tela === "blocos"}
      <Blocos aba={nav.rota.aba} celular={tela.celular} />
    {:else if nav.rota.tela === "lancamentos"}
      <Lancamentos celular={tela.celular} congregacao={nav.rota.congregacao ?? null} />
    {:else if nav.rota.tela === "caixa"}
      <Caixa celular={tela.celular} />
    {:else if nav.rota.tela === "repasses" || nav.rota.tela === "repasses-area"}
      <Repasses celular={tela.celular} vista={nav.rota.tela} congregacao={nav.rota.tela === "repasses" ? (nav.rota.congregacao ?? null) : null} />
    {:else if nav.rota.tela === "comprovantes-departamentos"}
      <ComprovantesDepartamentos celular={tela.celular} />
    {:else if nav.rota.tela === "saldo-congregacoes" || nav.rota.tela === "saldo-geral"}
      <Saldos celular={tela.celular} />
    {:else if nav.rota.tela === "departamentos"}
      <Departamentos celular={tela.celular} centro={nav.rota.centro ?? null} />
    {:else if nav.rota.tela === "rateio"}
      <Rateio celular={tela.celular} id={nav.rota.id ?? null} />
    {:else if nav.rota.tela === "situacao-tesouro"}
      {#if nav.rota.centro}<Departamentos celular={tela.celular} centro={nav.rota.centro} conjunto="tesouro" />{:else}<Tesouro celular={tela.celular} />{/if}
    {:else if nav.rota.tela === "relatorio-mes"}
      <RelatorioMes celular={tela.celular} />
    {:else if nav.rota.tela === "totais-area"}
      <TotaisArea celular={tela.celular} />
    {:else if nav.rota.tela === "visao-geral"}
      <VisaoGeral celular={tela.celular} />
    {:else if nav.rota.tela === "fechamento"}
      <Fechamento celular={tela.celular} vistaPedida={nav.rota.vista ?? null} />
    {:else if nav.rota.tela === "contador"}
      <Contador celular={tela.celular} />
    {:else if nav.rota.tela === "saidas"}
      <Despesas celular={tela.celular} />
    {:else if (nav.rota.tela === "tipos" || nav.rota.tela === "parametros") && nivelDaSessao() === "geral"}
      <!-- a r38 só desenhou a Geral e o Presidente: na área e na congregação, os dois seguem "em construção" (a congregação escolhe o tipo no cadastro) -->
      <Despesas celular={tela.celular} parte={nav.rota.tela} />
    {:else}
      <div class="pilha">
        {#if !tela.celular}<h1 class="tit">{rotuloAgora}</h1>{/if}
        <EmConstrucao titulo={rotuloAgora} texto="Esta parte do Financeiro novo ainda vai ser construída, na ordem do desenho aprovado." />
      </div>
    {/if}
  </div>
</div>

<style>
  /* a cor do módulo (MODS.financas do desenho): o verde-azulado no lugar do azul de Membros */
  .financeiro { display: flex; flex-direction: column; min-height: 100%; --sv-mod: #0F766E; --sv-mod-fundo: #DDF3EF; --fin-forte: #0F766E; --fin-forte-texto: #FFFFFF; }
  :global(html[data-tema="escuro"]) .financeiro { --sv-mod: #5EEAD4; --sv-mod-fundo: #0F3D3A; --fin-forte: #5EEAD4; --fin-forte-texto: #082B28; }
  .tela { display: flex; flex-direction: column; gap: 12px; animation: aparece .18s ease-out; }
  .pilha { display: flex; flex-direction: column; gap: 14px; }
  .tit { font-size: 22px; font-weight: 700; color: var(--sv-titulo); }
  .celular .tela { padding: 12px 14px; }
  @keyframes aparece { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
</style>
