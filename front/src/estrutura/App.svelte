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
  import Tirar from "./telas/Tirar.svelte";
  import Departamentos from "./telas/Departamentos.svelte";
  import Vagos from "./telas/Vagos.svelte";
  import Virada from "./telas/Virada.svelte";
  import DiretoriaDoAno from "./telas/DiretoriaDoAno.svelte";
  import ModeloNovo from "./telas/ModeloNovo.svelte";
  // os termos guardados (F10c, r35-guardados)
  import TermosGuardados from "./telas/TermosGuardados.svelte";
  import CultosCongregacao from "./telas/CultosCongregacao.svelte";
  import CultosArea from "./telas/CultosArea.svelte";
  import DomingosLocal from "./telas/DomingosLocal.svelte";
  import PedirMudanca from "./telas/PedirMudanca.svelte";
  import Acrescentar from "./telas/Acrescentar.svelte";
  import AgendaPadrao from "./telas/AgendaPadrao.svelte";
  import AgendaDomingos from "./telas/AgendaDomingos.svelte";
  import CeiasGerais from "./telas/CeiasGerais.svelte";
  import PedidosAgenda from "./telas/PedidosAgenda.svelte";
  // o mapa e os bairros (F9, ramo v10-estrutura-f8)
  import Mapa from "./telas/Mapa.svelte";
  import BairrosCidade from "./telas/BairrosCidade.svelte";
  // as áreas, os números e as congregações (F10, ramo v10-estrutura-f8)
  import AreasNumeros from "./telas/AreasNumeros.svelte";
  import CongregacaoNova from "./telas/CongregacaoNova.svelte";
  import PontoCulto from "./telas/PontoCulto.svelte";
  import AreaNova from "./telas/AreaNova.svelte";
  import TrocarPastor from "./telas/TrocarPastor.svelte";
  // mudar de área, fechar ou juntar (F10b, r35-mudar)
  import MudarDeArea from "./telas/MudarDeArea.svelte";
  import FecharOuJuntar from "./telas/FecharOuJuntar.svelte";
  import Chegaram from "./telas/Chegaram.svelte";

  void lerInicio();

  // o nome que a tela de dentro avisa (a congregação ou a área), para o caminho do topo
  let nomeDaTela = $state("");
  // os acessos dos cargos: o lugar aberto é uma congregação ou uma área (a barra do celular diz "Acessos dos cargos" ou "Acessos da área")
  let tipoDosAcessos = $state<"congregacao" | "area">("congregacao");
  // a agenda (F8): as telas de dentro têm o caminho próprio, abaixo
  type TelaDaAgenda = "domingosLocal" | "pedirMudanca" | "acrescentar" | "ponto" | "agendaDomingos" | "ceias" | "pedidosAgenda";
  // as telas de dentro de "Áreas e números" (F10): o caminho é "Estrutura › Áreas e números › …"
  const DE_AREAS = { nova: "Congregação nova", areaNova: "Área nova", trocarPastor: "Trocar o pastor" } as const;
  type TelaDeAreas = keyof typeof DE_AREAS;
  type TelaDaMudanca = "mudar" | "juntar" | "chegaram";
  const ROTULOS: Record<Exclude<Rota["tela"], "ficha" | "area" | "preencher" | "termo" | "balcao" | "semCargo" | "subir" | "tirar" | "vagos" | "virada" | "diretoria-do-ano" | "modeloNovo" | "guardados" | "departamentos"
    | TelaDaAgenda | TelaDeAreas | TelaDaMudanca>, string> = {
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
    } else if (r.tela === "guardados") {
      // r35-guardados: "Estrutura › Termos de posse › Guardados" (o dirigente: "Vila Nova › …"; a área: "Área 2 › …"; a congregação aberta pela área, "› Vila Nova")
      const lugar = nivel === "area" ? inicio.dados?.areas[0]?.nome : nivel === "local" && inicio.dados?.congregacoes.length === 1 ? inicio.dados.congregacoes[0]?.nome : undefined;
      if (lugar) partes.push({ rotulo: lugar });
      partes.push({ rotulo: "Termos de posse", ir: () => ir({ tela: "termos" }, true) });
      if (r.congregacaoId !== null) partes.push({ rotulo: "Guardados", ir: () => voltar({ tela: "guardados", congregacaoId: null }) }, { rotulo: nomeDaTela || "A congregação" });
      else partes.push({ rotulo: "Guardados" });
      // no celular, a barra: "Termos guardados" (a Geral) ou "Termos de posse" (a congregação e a área)
      titulo = nivel === "geral" && r.congregacaoId === null ? "Termos guardados" : "Termos de posse";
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
    } else if (r.tela === "tirar") {
      // #271: "Estrutura › Vila Nova › Tirar do cargo" (o cargo da Geral, sem o lugar)
      if (nomeDaTela) partes.push({ rotulo: nomeDaTela, ir: () => voltar() });
      partes.push({ rotulo: "Tirar do cargo" });
      titulo = "Tirar do cargo";
    } else if (r.tela === "departamentos") {
      // r41-deptos: "Estrutura › Vila Nova › Departamentos" (a congregação); "Estrutura › Departamentos › Mocidade" (a área e a Geral). No celular, a barra da
      // ficha da Geral diz o nome do departamento
      titulo = "Departamentos";
      if (nivel === "local") partes.push({ rotulo: nomeDaTela || (inicio.dados?.congregacoes[0]?.nome ?? "A congregação") }, { rotulo: titulo });
      else partes.push({ rotulo: titulo, ...(nivel === "geral" ? { ir: listaDeDepartamentos } : {}) }, { rotulo: nomeDaTela });
      if (nivel === "geral" && r.areaId === null && nomeDaTela) titulo = nomeDaTela;
    } else if (r.tela === "virada") {
      // r33-posse "virada": "Estrutura › Diretoria e cargos › A virada para 2027"; no celular, a barra diz "A virada para 2027"
      titulo = nomeDaTela || "A virada do ano";
      partes.push({ rotulo: ROTULOS.diretoria }, { rotulo: titulo });
    } else if (r.tela === "diretoria-do-ano") {
      // r33-posse "janeiro": "Estrutura › Vila Nova › Diretoria de 2027" (o pastor: "Área 2 › Diretoria de 2027"); no celular, a barra diz "Diretoria de 2027"
      const lugar = nomeDaTela || (r.tipo === "area" ? inicio.dados?.areas[0]?.nome : inicio.dados?.congregacoes[0]?.nome);
      if (lugar) partes.push({ rotulo: lugar });
      titulo = `Diretoria de ${(inicio.dados?.hoje ?? "").slice(0, 4)}`;
      partes.push({ rotulo: titulo });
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
    } else if (r.tela === "cultos" || r.tela === "domingosLocal" || r.tela === "pedirMudanca" || r.tela === "acrescentar" || r.tela === "ponto") {
      // r34/r33/r36: "Estrutura › Vila Nova › Cultos e pontos de culto" (a área: "Área 2 › Cultos e pontos de culto"); pedir e acrescentar: "Vila Nova › Pedir mudança"
      const lugar = nomeDaTela || (nivel === "area" && r.tela === "cultos" && r.congregacaoId === null ? inicio.dados?.areas[0]?.nome : inicio.dados?.congregacoes[0]?.nome);
      const deCultos = r.tela !== "cultos" && "congregacaoId" in r ? () => ir({ tela: "cultos", congregacaoId: r.congregacaoId }, true) : undefined;
      if (lugar) partes.push({ rotulo: lugar });
      const SUB: Record<string, string> = { pedirMudanca: "Pedir mudança", acrescentar: "Acrescentar culto",
        ponto: r.tela === "ponto" && r.pontoId !== null ? "Mudar o ponto de culto" : "Ponto de culto novo" };
      if (r.tela === "cultos" || r.tela === "domingosLocal") partes.push({ rotulo: "Cultos e pontos de culto", ...(deCultos ? { ir: deCultos } : {}) });
      else partes.push({ rotulo: SUB[r.tela] ?? "" });
      titulo = SUB[r.tela] ?? "Cultos e pontos";
    } else if (r.tela === "agendaDomingos" || r.tela === "ceias" || r.tela === "pedidosAgenda") {
      // r34/r35/r36: "Estrutura › Agenda padrão › Os domingos do mês" (e "› Ceias gerais", "› Pedidos de mudança")
      const SUB = { agendaDomingos: "Os domingos do mês", ceias: "Ceias gerais", pedidosAgenda: "Pedidos de mudança" } as const;
      partes.push({ rotulo: ROTULOS.agenda, ir: () => ir({ tela: "agenda" }, true) }, { rotulo: SUB[r.tela] });
      titulo = SUB[r.tela];
    } else if (r.tela === "mapa") {
      // r33-mapa: "Estrutura › Vila Nova › Mapa", "Estrutura › Área 2 › Mapa", "Estrutura › Igreja toda › Mapa"
      const lugar = nivel === "local" ? nomeDaTela || inicio.dados?.congregacoes[0]?.nome : nivel === "area" ? inicio.dados?.areas[0]?.nome : "Igreja toda";
      if (lugar) partes.push({ rotulo: lugar });
      partes.push({ rotulo: ROTULOS.mapa });
      titulo = ROTULOS.mapa;
    } else if (r.tela === "nova" || r.tela === "areaNova" || r.tela === "trocarPastor") {
      // r35Nova / r36: "Estrutura › Áreas e números › Congregação nova" (e "› Área nova", "› Trocar o pastor")
      partes.push({ rotulo: ROTULOS.areas, ir: () => ir({ tela: "areas" }, true) }, { rotulo: DE_AREAS[r.tela] });
      titulo = DE_AREAS[r.tela];
    } else if (r.tela === "mudar" || r.tela === "juntar") {
      // r35Mudar / r35Juntar: "Estrutura › Áreas e números › Recanto › Mudar de área" (a congregação volta à ficha); r35Numeros: "› A numeração nova"
      partes.push({ rotulo: ROTULOS.areas, ir: () => ir({ tela: "areas" }, true) });
      titulo = r.tela === "mudar" ? "Mudar de área" : "Fechar ou juntar";
      if (r.tela === "juntar" && nomeDaTela === "A numeração nova") titulo = nomeDaTela;
      else if (nomeDaTela) partes.push({ rotulo: nomeDaTela, ir: () => voltar({ tela: "ficha", congregacaoId: r.congregacaoId, aba: "resumo" }) });
      partes.push({ rotulo: titulo });
    } else if (r.tela === "chegaram") {
      // r35MuLocal: "Estrutura › Vila Nova › Chegaram de Monte Sião" (a congregação que recebeu volta à ficha)
      const lugar = inicio.dados?.congregacoes.find((x) => x.id === r.congregacaoId)?.nome;
      if (lugar) partes.push({ rotulo: lugar, ir: () => voltar({ tela: "ficha", congregacaoId: r.congregacaoId, aba: "resumo" }) });
      titulo = nomeDaTela || "Os que chegaram";
      partes.push({ rotulo: titulo });
    } else if (r.tela === "painel") {
      // r32-painel: "Estrutura › Painel"; no celular, a barra diz "Estrutura"
      partes.push({ rotulo: "Painel" });
    } else {
      partes.push({ rotulo: ROTULOS[r.tela] });
      titulo = ROTULOS[r.tela];
    }
    // as telas de dentro (a ficha aberta pela lista da área) têm o ←
    // na ficha do departamento, o ← da Geral leva à lista, em Configurações, de onde se abre
    p.trilha(partes, titulo, nav.pilha.length ? () => voltar({ tela: "painel" }) : r.tela === "departamentos" && nivel === "geral" && p.abrirConfiguracoes ? listaDeDepartamentos : null);
    p.menuRecolhido(null);
  });
  $effect(() => { if (inicio.dados?.escopo) ponte().escopoDoModulo(inicio.dados.escopo); });

  const listaDeDepartamentos = () => ponte().abrirConfiguracoes?.("departamentos");

  // os departamentos trocam de um para outro sem remontar a tela
  const chaveTela = $derived(nav.rota.tela === "departamentos" ? "departamentos" : nav.rota.tela === "ficha" ? `ficha-${nav.rota.congregacaoId ?? "minha"}` : JSON.stringify(nav.rota));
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
        {:else if nav.rota.tela === "guardados"}{@const r = nav.rota}<TermosGuardados congregacaoId={r.congregacaoId} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "modelos"}{@const r = nav.rota}<ModelosTermo celular={tela.celular} salvo={r.salvo ?? null} />
        {:else if nav.rota.tela === "modeloNovo"}<ModeloNovo celular={tela.celular} />
        {:else if nav.rota.tela === "perfis"}<Perfis celular={tela.celular} />
        {:else if nav.rota.tela === "semCargo"}<SemCargo celular={tela.celular} />
        {:else if nav.rota.tela === "subir"}{@const r = nav.rota}<Subir mandatoId={r.mandatoId} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "tirar"}{@const r = nav.rota}<Tirar mandatoId={r.mandatoId} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "departamentos"}{@const r = nav.rota}<Departamentos departamentoId={r.departamentoId} areaId={r.areaId} congregacaoId={r.congregacaoId} celular={tela.celular}
          {onnome} onlista={listaDeDepartamentos} />
        {:else if nav.rota.tela === "vagos"}<Vagos celular={tela.celular} />
        {:else if nav.rota.tela === "virada"}<Virada celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "diretoria-do-ano"}{#key `${nav.rota.tipo}:${nav.rota.id}`}<DiretoriaDoAno tipo={nav.rota.tipo} id={nav.rota.id} celular={tela.celular} {onnome} />{/key}
        {:else if nav.rota.tela === "acessos"}{@const r = nav.rota}<Acessos celular={tela.celular} lugar={r.lugar} onlugar={(n, t) => { nomeDaTela = n; tipoDosAcessos = t; }} />
        {:else if nav.rota.tela === "balcao"}{@const r = nav.rota}<Balcao termoId={r.termoId} celular={tela.celular} />
        {:else if nav.rota.tela === "cultos"}{@const r = nav.rota}
          {#if r.congregacaoId === null && inicio.dados.nivel === "area"}<CultosArea areaId={null} celular={tela.celular} {onnome} />
          {:else}<CultosCongregacao congregacaoId={r.congregacaoId} celular={tela.celular} {onnome} />{/if}
        {:else if nav.rota.tela === "domingosLocal"}{@const r = nav.rota}<DomingosLocal congregacaoId={r.congregacaoId} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "pedirMudanca"}{@const r = nav.rota}<PedirMudanca congregacaoId={r.congregacaoId} chave={r.chave} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "acrescentar"}{@const r = nav.rota}<Acrescentar congregacaoId={r.congregacaoId} acrescentadoId={r.acrescentadoId} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "agenda"}<AgendaPadrao celular={tela.celular} />
        {:else if nav.rota.tela === "agendaDomingos"}<AgendaDomingos celular={tela.celular} />
        {:else if nav.rota.tela === "ceias"}<CeiasGerais celular={tela.celular} />
        {:else if nav.rota.tela === "pedidosAgenda"}{@const r = nav.rota}<PedidosAgenda pedidoId={r.pedidoId} enderecoId={r.enderecoId ?? null} celular={tela.celular} />
        {:else if nav.rota.tela === "mapa"}<Mapa celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "bairros"}<BairrosCidade celular={tela.celular} />
        {:else if nav.rota.tela === "areas"}<AreasNumeros celular={tela.celular} />
        {:else if nav.rota.tela === "nova"}<CongregacaoNova celular={tela.celular} />
        {:else if nav.rota.tela === "ponto"}{@const r = nav.rota}<PontoCulto congregacaoId={r.congregacaoId} pontoId={r.pontoId} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "areaNova"}<AreaNova celular={tela.celular} />
        {:else if nav.rota.tela === "trocarPastor"}{@const r = nav.rota}<TrocarPastor areaId={r.areaId} celular={tela.celular} />
        {:else if nav.rota.tela === "mudar"}{@const r = nav.rota}<MudarDeArea congregacaoId={r.congregacaoId} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "juntar"}{@const r = nav.rota}<FecharOuJuntar congregacaoId={r.congregacaoId} celular={tela.celular} {onnome} />
        {:else if nav.rota.tela === "chegaram"}{@const r = nav.rota}<Chegaram congregacaoId={r.congregacaoId} celular={tela.celular} {onnome} />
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
