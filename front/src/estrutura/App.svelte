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
  import Painel from "./telas/Painel.svelte";
  import Termos from "./telas/Termos.svelte";
  import TermoPdf from "./telas/TermoPdf.svelte";
  import Balcao from "./telas/Balcao.svelte";
  import TermosAssinar from "./telas/TermosAssinar.svelte";
  import ModelosTermo from "./telas/ModelosTermo.svelte";
  import Perfis from "./telas/Perfis.svelte";
  import Acessos from "./telas/Acessos.svelte";
  import SemCargo from "./telas/SemCargo.svelte";
  import Subir from "./telas/Subir.svelte";
  import Vagos from "./telas/Vagos.svelte";
  import ModeloNovo from "./telas/ModeloNovo.svelte";

  void lerInicio();

  // o nome que a tela de dentro avisa (a congregação ou a área), para o caminho do topo
  let nomeDaTela = $state("");
  // os acessos dos cargos: o lugar aberto é uma congregação ou uma área (a barra do celular diz "Acessos dos cargos" ou "Acessos da área")
  let tipoDosAcessos = $state<"congregacao" | "area">("congregacao");
  const ROTULOS: Record<Exclude<Rota["tela"], "ficha" | "area" | "preencher" | "termo" | "balcao" | "semCargo" | "subir" | "vagos" | "modeloNovo">, string> = {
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
      // r36-varios: quem já tem cargo, "Pôr no cargo" (o Preencher avisa pelo onnome)
      // r36-novo2: o novo 2º depois que o 2º subiu, "Pôr no cargo"
      titulo = nomeDaTela || (r.alvo.subiu ? "Pôr no cargo" : r.alvo.lugarTipo === "CONGREGACAO" && r.alvo.rotulo === "Dirigente" ? "Pôr o dirigente" : "Preencher o cargo");
      if (r.alvo.lugarTipo !== "GLOBAL") partes.push({ rotulo: r.alvo.lugarNome, ir: () => voltar() });
      // r36-novo2: "Estrutura › Vila Nova › Diretoria e cargos › Pôr no cargo"
      if (r.alvo.subiu) partes.push({ rotulo: ROTULOS.diretoria });
      partes.push({ rotulo: titulo });
    } else if (r.tela === "termos" || r.tela === "termo" || r.tela === "balcao") {
      // r34: "Estrutura › Vila Nova › Termos de posse" (a área: "Área 2 › Termos de posse"; a Geral, sem o lugar); o PDF e o balcão por dentro
      const lugar = nivel === "area" ? inicio.dados?.areas[0]?.nome : nivel === "local" && inicio.dados?.congregacoes.length === 1 ? inicio.dados.congregacoes[0]?.nome : undefined;
      if (r.tela === "termo" && r.de === "assinar") partes.push({ rotulo: "Termos para assinar", ir: () => ir({ tela: "assinar" }, true) });
      else {
        if (lugar) partes.push({ rotulo: lugar });
        partes.push(r.tela === "termos" ? { rotulo: "Termos de posse" } : { rotulo: "Termos de posse", ir: () => ir({ tela: "termos" }, true) });
      }
      if (r.tela === "termo") partes.push({ rotulo: nomeDaTela || "O termo" });
      if (r.tela === "balcao") partes.push({ rotulo: "Aceite no balcão" });
      titulo = r.tela === "termo" ? "Termo de posse" : r.tela === "balcao" ? "Aceite no balcão" : "Termos de posse";
    } else if (r.tela === "assinar") {
      // r34-pres/secg: "Estrutura › Termos para assinar"; r35-pres: "› Assinar" (no celular, a barra diz "Assinar 14 termos"; o termo aberto, "Termo aberto")
      partes.push({ rotulo: ROTULOS.assinar });
      if (nomeDaTela.startsWith("Assinar")) partes.push({ rotulo: "Assinar" });
      titulo = nomeDaTela || ROTULOS.assinar;
    } else if (r.tela === "acessos") {
      // r36-varios: "Estrutura › Vila Nova › Acessos dos cargos" / "Estrutura › Área 2 › Acessos dos cargos"
      if (nomeDaTela) partes.push({ rotulo: nomeDaTela });
      partes.push({ rotulo: ROTULOS.acessos });
      titulo = tipoDosAcessos === "area" ? "Acessos da área" : ROTULOS.acessos;
    } else if (r.tela === "semCargo") {
      // r36-varios "dar": "Estrutura › Perfis de acesso › Acesso sem cargo"
      partes.push({ rotulo: ROTULOS.perfis, ir: () => ir({ tela: "perfis" }, true) }, { rotulo: "Acesso sem cargo" });
      titulo = "Acesso sem cargo";
    } else if (r.tela === "subir") {
      // r36-vago "subir": "Estrutura › Vila Nova › Diretoria e cargos › O 2º passa a 1º" (o lugar e a diretoria voltam)
      if (nomeDaTela) partes.push({ rotulo: nomeDaTela, ir: () => voltar() });
      partes.push({ rotulo: ROTULOS.diretoria }, { rotulo: "O 2º passa a 1º" });
      titulo = "O 2º passa a 1º";
    } else if (r.tela === "vagos") {
      // r36-vago "area" e "geral": "Estrutura › Área 2 › Painel" / "Estrutura › Painel"; no celular, a barra diz "Cargos vagos"
      const area = nivel === "area" ? inicio.dados?.areas[0] : undefined;
      if (area) partes.push({ rotulo: area.nome });
      partes.push({ rotulo: "Painel" });
      titulo = "Cargos vagos";
    } else if (r.tela === "modeloNovo") {
      // r37-modelo: "Estrutura › Modelos do termo › Modelo novo"; no celular, a barra diz "Modelo novo"
      partes.push({ rotulo: ROTULOS.modelos, ir: () => voltar({ tela: "modelos" }) }, { rotulo: "Modelo novo" });
      titulo = "Modelo novo";
    } else if (r.tela === "painel") {
      // r32-painel: "Estrutura › Painel"; no celular, a barra diz "Estrutura"
      partes.push({ rotulo: "Painel" });
    } else {
      partes.push({ rotulo: ROTULOS[r.tela] });
      titulo = ROTULOS[r.tela];
    }
    // as telas de dentro (a ficha aberta pela lista da área) têm o ←
    p.trilha(partes, titulo, nav.pilha.length ? () => voltar({ tela: "painel" }) : null);
    p.menuRecolhido(null);
  });
  $effect(() => { if (inicio.dados?.escopo) ponte().escopoDoModulo(inicio.dados.escopo); });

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
        {:else if nav.rota.tela === "preencher"}{@const r = nav.rota}<PreencherCargo alvo={r.alvo} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "painel"}<Painel celular={tela.celular} />
        {:else if nav.rota.tela === "termos"}<Termos celular={tela.celular} />
        {:else if nav.rota.tela === "termo"}{@const r = nav.rota}<TermoPdf termoId={r.termoId} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "assinar"}<TermosAssinar celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "modelos"}{@const r = nav.rota}<ModelosTermo celular={tela.celular} salvo={r.salvo ?? null} />
        {:else if nav.rota.tela === "modeloNovo"}<ModeloNovo celular={tela.celular} />
        {:else if nav.rota.tela === "perfis"}<Perfis celular={tela.celular} />
        {:else if nav.rota.tela === "semCargo"}<SemCargo celular={tela.celular} />
        {:else if nav.rota.tela === "subir"}{@const r = nav.rota}<Subir mandatoId={r.mandatoId} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "vagos"}<Vagos celular={tela.celular} />
        {:else if nav.rota.tela === "acessos"}{@const r = nav.rota}<Acessos celular={tela.celular} lugar={r.lugar} onlugar={(n, t) => { nomeDaTela = n; tipoDosAcessos = t; }} />
        {:else if nav.rota.tela === "balcao"}{@const r = nav.rota}<Balcao termoId={r.termoId} celular={tela.celular} />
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
