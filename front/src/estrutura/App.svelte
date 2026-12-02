<!-- O módulo Estrutura: a tela de agora, o caminho no topo ("Estrutura › Vila Nova") e o texto de "quem está vendo" no menu (r32Es: a
     congregação e o número, a área e as congregações, ou a Secretaria Geral). As telas ainda não construídas mostram o aviso de "em construção". -->
<script lang="ts">
  import { ponte, type ParteTrilha } from "../comum/ponte";
  import { tela } from "../comum/tela.svelte";
  import EmConstrucao from "../comum/EmConstrucao.svelte";
  import Cabecalho from "../comum/Cabecalho.svelte";
  import Estado from "../comum/Estado.svelte";
  import { nav, ir, voltar, inicio, lerInicio, type Rota } from "./estado.svelte";
  import FichaCongregacao from "./telas/FichaCongregacao.svelte";
  import FichaArea from "./telas/FichaArea.svelte";
  import PreencherCargo from "./telas/PreencherCargo.svelte";

  void lerInicio();

  // o nome que a tela de dentro avisa (a congregação ou a área), para o caminho do topo
  let nomeDaTela = $state("");
  const ROTULOS: Record<Exclude<Rota["tela"], "ficha" | "area" | "preencher">, string> = {
    painel: "Painel da estrutura", cultos: "Cultos e pontos", mapa: "Mapa", diretoria: "Diretoria e cargos", acessos: "Acessos dos cargos",
    termos: "Termos de posse", assinar: "Termos para assinar", agenda: "Agenda padrão", modelos: "Modelos do termo", perfis: "Perfis de acesso",
    bairros: "Bairros da cidade", areas: "Áreas e números"
  };

  // o caminho do topo (r32Es: "Estrutura" e a tela; a Geral vê "Congregações › Vila Nova"; o pastor de área, "Área 2 › Vila Nova")
  $effect(() => {
    const r = nav.rota;
    const p = ponte();
    const nivel = inicio.dados?.nivel ?? null;
    const raiz: ParteTrilha = { rotulo: "Estrutura", ir: () => ir({ tela: "painel" }, true) };
    const partes: ParteTrilha[] = [raiz];
    let titulo = "Estrutura";
    if (r.tela === "ficha") {
      if (nivel === "geral") partes.push({ rotulo: "Congregações" });
      else if (nivel === "area") {
        const area = inicio.dados?.areas[0];
        if (area) partes.push({ rotulo: area.nome, ir: () => ir({ tela: "area", areaId: area.id }, true) });
      }
      partes.push({ rotulo: nomeDaTela || "Ficha da congregação" });
      titulo = "Ficha da congregação";
    } else if (r.tela === "area") {
      partes.push({ rotulo: nomeDaTela || "Ficha da área" });
      titulo = "Ficha da área";
    } else if (r.tela === "preencher") {
      // r32-posse: "Estrutura › Vila Nova › Preencher o cargo" / "Estrutura › Monte Sião › Pôr o dirigente"; o lugar volta para a ficha
      titulo = r.alvo.lugarTipo === "CONGREGACAO" && r.alvo.rotulo === "Dirigente" ? "Pôr o dirigente" : "Preencher o cargo";
      if (r.alvo.lugarTipo !== "GLOBAL") partes.push({ rotulo: r.alvo.lugarNome, ir: () => voltar() });
      partes.push({ rotulo: titulo });
    } else {
      partes.push({ rotulo: ROTULOS[r.tela] });
      titulo = ROTULOS[r.tela];
    }
    // as telas de dentro (a ficha aberta pela lista da área) têm o ←
    p.trilha(partes, titulo, nav.pilha.length ? () => voltar({ tela: "painel" }) : null);
    p.menuRecolhido(null);
  });
  $effect(() => { if (inicio.dados?.escopo) ponte().escopoDoModulo(inicio.dados.escopo); });
  // ENQUANTO o painel da estrutura (F7) não está pronto, a entrada no módulo abre a ficha do nível de quem entra (a da área, para o pastor
  // de área); o item "Painel da estrutura" do menu continua levando ao aviso de "em construção"
  let levouParaFicha = false;
  $effect(() => {
    const d = inicio.dados;
    if (!d || levouParaFicha) return;
    levouParaFicha = true;
    if (nav.rota.tela === "painel" && !nav.pilha.length) ir(d.nivel === "area" ? { tela: "area", areaId: null } : { tela: "ficha", congregacaoId: null, aba: "resumo" }, true);
  });

  const chaveTela = $derived(nav.rota.tela === "ficha" ? `ficha-${nav.rota.congregacaoId ?? "minha"}` : JSON.stringify(nav.rota));
  $effect(() => { void chaveTela; nomeDaTela = ""; });
  const onnome = (n: string) => (nomeDaTela = n);
</script>

<div class="sv estrutura" class:celular={tela.celular}>
  <div class="tela">
    {#if inicio.erro && !inicio.dados}
      <Estado tipo="erro" texto={inicio.erro} ontentar={() => void lerInicio()} />
    {:else if !inicio.dados}
      <Estado tipo="carregando" linhas={4} />
    {:else}
      {#key chaveTela}
        {#if nav.rota.tela === "ficha"}{@const r = nav.rota}<FichaCongregacao congregacaoId={r.congregacaoId} aba={r.aba} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "area"}{@const r = nav.rota}<FichaArea areaId={r.areaId} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "preencher"}{@const r = nav.rota}<PreencherCargo alvo={r.alvo} celular={tela.celular} />
        {:else}
          {@const rotulo = ROTULOS[nav.rota.tela]}
          <div class="pilha">
            {#if !tela.celular}<Cabecalho titulo={rotulo} />{/if}
            <EmConstrucao titulo={rotulo} texto="Esta tela já foi aprovada e está sendo construída. Até lá, o que estava nas telas de hoje continua valendo." />
          </div>
        {/if}
      {/key}
    {/if}
  </div>
</div>

<style>
  .estrutura { display: flex; flex-direction: column; min-height: 100%; }
  .tela { display: flex; flex-direction: column; gap: 14px; animation: aparece .18s ease-out; }
  .pilha { display: flex; flex-direction: column; gap: 14px; }
  .celular .tela { padding: 12px 14px; }
  @keyframes aparece { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
</style>
