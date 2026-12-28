<!-- O menu do módulo Estrutura na barra da esquerda (rodada 35, r35Grupos): Painel; Igrejas (a ficha da congregação ou, para o pastor, a da área;
     os cultos e pontos; o mapa); Diretoria (diretoria e cargos, acessos dos cargos, termos de posse e, para o Presidente e o Secretário Geral, os
     termos para assinar); e, só para a Geral, a agenda padrão, os modelos do termo, os perfis de acesso, os bairros da cidade e as áreas e números. -->
<script lang="ts">
  import MenuModulo from "../comum/MenuModulo.svelte";
  import { nav, ir, itemDoMenu, inicio, type ChaveMenu, type Rota } from "./estado.svelte";
  import { ponte } from "../comum/ponte";

  const nivel = $derived(inicio.dados?.nivel ?? (ponte().sessao().geral ? "geral" : null));
  // r32 a r35: só o grupo da tela de agora aberto; os outros fechados, com o número de funções ("IGREJAS 3", "DIRETORIA 2"). Na primeira vez neste
  // aparelho; depois vale o que a pessoa abriu e fechou (o MenuModulo guarda).
  const GUARDADO = "ieadespaEstruturaGruposFechados";
  try { if (localStorage.getItem(GUARDADO) === null) localStorage.setItem(GUARDADO, JSON.stringify(["Painel", "Igrejas", "Diretoria", "Quem serve", "Só a Geral"])); } catch { /* sem o armazenamento, abre tudo */ }
  const grupos = $derived([
    { nome: "Painel", icone: "grafico", itens: [{ chave: "painel" as ChaveMenu, rotulo: "Painel da estrutura", icone: "grafico" }] },
    { nome: "Igrejas", icone: "igreja", itens: [
      { chave: "ficha" as ChaveMenu, rotulo: nivel === "area" ? "Ficha da área" : "Ficha da congregação", icone: "igreja" },
      { chave: "cultos" as ChaveMenu, rotulo: "Cultos e pontos", icone: "relogio" },
      { chave: "mapa" as ChaveMenu, rotulo: "Mapa", icone: "mapa" }
    ] },
    { nome: "Diretoria", icone: "maleta", itens: [
      { chave: "diretoria" as ChaveMenu, rotulo: "Diretoria e cargos", icone: "maleta" },
      { chave: "acessos" as ChaveMenu, rotulo: "Acessos dos cargos", icone: "chave" },
      { chave: "termos" as ChaveMenu, rotulo: "Termos de posse", icone: "doc" },
      // r34Grupos: só o Presidente e o Secretário Geral (o mandato vigente; o servidor confere de novo)
      ...(inicio.dados?.assinante ? [{ chave: "assinar" as ChaveMenu, rotulo: "Termos para assinar", icone: "chave" }] : [])
    ] },
    // r41: os departamentos e as secretarias; as equipes (#243) entram neste grupo
    { nome: "Quem serve", icone: "pessoas", itens: [{ chave: "departamentos" as ChaveMenu, rotulo: "Departamentos", icone: "pasta" }] },
    ...(nivel === "geral" ? [{ nome: "Só a Geral", icone: "escudo", itens: [
      { chave: "agenda" as ChaveMenu, rotulo: "Agenda padrão", icone: "calendario" },
      { chave: "modelos" as ChaveMenu, rotulo: "Modelos do termo", icone: "doc" },
      { chave: "perfis" as ChaveMenu, rotulo: "Perfis de acesso", icone: "escudo" },
      { chave: "bairros" as ChaveMenu, rotulo: "Bairros da cidade", icone: "casas" },
      { chave: "areas" as ChaveMenu, rotulo: "Áreas e números", icone: "igreja" }
    ] }] : [])
  ]);

  function escolher(k: ChaveMenu) {
    let r: Rota;
    if (k === "ficha") r = nivel === "area" ? { tela: "area", areaId: null } : { tela: "ficha", congregacaoId: null, aba: "resumo" };
    // "Diretoria e cargos": a Geral, a virada do executivo (r33-posse "virada": "Estrutura › Diretoria e cargos › A virada para 2027"). Em janeiro (a data
    // do servidor), o local e o pastor de área cadastram a diretoria do ano novo (r33-posse "janeiro"); no resto do ano, a diretoria na ficha
    else if (k === "diretoria") {
      const janeiro = (inicio.dados?.hoje ?? "").slice(5, 7) === "01";
      r = nivel === "geral" ? { tela: "virada" }
        : janeiro ? { tela: "diretoria-do-ano", tipo: nivel === "area" ? "area" : "congregacao", id: null }
        : nivel === "area" ? { tela: "area", areaId: null } : { tela: "ficha", congregacaoId: null, aba: "diretoria" };
    }
    else if (k === "cultos") r = { tela: "cultos", congregacaoId: null };
    else if (k === "departamentos") r = { tela: "departamentos", departamentoId: null, areaId: null, congregacaoId: null };
    else r = { tela: k };
    ir(r, true);
    if (nav.fora) ponte().abrirAba?.("estrutura");   // das abas antigas (Órgãos, Catálogos), a casca volta às telas novas, já na escolhida
    ponte().fecharGavetaCelular();
  }
</script>

<MenuModulo rotulo="Menu da Estrutura" chaveGuardada={GUARDADO} {grupos} ativo={nav.fora ? null : itemDoMenu(nav.rota)} onescolher={escolher} />
