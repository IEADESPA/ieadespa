<!-- AS CEIAS GERAIS (rodada 36, r36AgGeral, aprovada; a correção dele de 26/11: a ceia geral é no SÁBADO; e a observação dele de 08/12: a REGRA). A
     regra (quantas por ano, desde que mês, o dia da semana e qual dele no mês, a hora e o lugar) marca as datas até o fim do ano que vem; o padrão é o
     aprovado: 4 por ano, desde fevereiro, no sábado antes do último domingo, às 19h, na Sede. Cada data se muda (o lápis) ou se desmarca sem mexer nas
     outras; trocar a regra recalcula só as futuras que ninguém mudou. A ceia geral tira a ceia local do último domingo que vem logo depois dela (o culto da
     noite vira o culto local comum, e a reunião do Ministério, à tarde, continua); noutra semana do mês, a ceia local continua.
     PARA CONFERIR: o cartão da regra não está no desenho (r36-agenda.js); o desenho mostra o lápis, não o "Desmarcar". -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Linha from "../partes/Linha.svelte";
  import Lapis from "../partes/Lapis.svelte";
  import Vai from "../../comum/Vai.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { voltar } from "../estado.svelte";
  import {
    horaBr, dataBr, sabadoDaCeia, somaDias, diaDaSemana, domingoSemCeiaLocal, sempreNo, opcoesPosicao, DIAS, MESES, POR_ANO,
    type AgendaPadrao, type Ceia, type PosicaoCeia, type RegraCeias
  } from "../agenda";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let dados = $state<AgendaPadrao | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let ceiaId = $state<number | null>(null);
  let sabado = $state("");
  let hora = $state("19:00");
  let onde = $state("Na Sede");
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<AgendaPadrao>("/estrutura-agenda/padrao", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      dados = r.dados;
      novo();
    })();
    return () => ctl.abort();
  });
  // a sugestão: 3 meses depois da última ceia marcada (a cada 3 meses); sem nenhuma, a deste mês (ou a do mês que vem, se já passou). Só com a regra
  // aprovada (o sábado antes do último domingo); com outra regra, a Geral escolhe o dia (a regra já marca as datas dela)
  function sugestao(d: AgendaPadrao): string {
    if (d.regra.diaSemana !== 6 || d.regra.posicao !== "ANTES_ULTIMO") return "";
    const ultima = d.ceias.at(-1);
    let ano = Number((ultima?.sabado ?? d.hoje).slice(0, 4));
    let mes = Number((ultima?.sabado ?? d.hoje).slice(5, 7)) + (ultima ? 3 : 0);
    while (mes > 12) { mes -= 12; ano += 1; }
    let s = sabadoDaCeia(ano, mes);
    if (s < d.hoje) { mes += 1; if (mes > 12) { mes = 1; ano += 1; } s = sabadoDaCeia(ano, mes); }
    return s;
  }
  function novo() { if (!dados) return; ceiaId = null; sabado = sugestao(dados); hora = dados.regra.hora; onde = dados.regra.onde; falha = ""; }
  function editar(c: Ceia) { ceiaId = c.ceiaId; sabado = c.sabado; hora = c.hora; onde = c.onde; falha = ""; }

  const minuscula = (t: string) => (t ? t[0]!.toLowerCase() + t.slice(1) : t);
  const maiuscula = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t);
  /** "Sábado, 27/02/2027", "Sexta, 05/02" */
  const diaEData = (iso: string, curto = false) => `${DIAS[diaDaSemana(iso)] ?? ""}, ${dataBr(iso, curto)}`;
  // qualquer dia, de hoje até 2 anos (o mesmo que o servidor aceita)
  const valida = $derived(!!dados && /^\d{4}-\d{2}-\d{2}$/.test(sabado) && sabado >= dados.hoje && sabado <= somaDias(dados.hoje, 731));
  const domingo = $derived(valida ? domingoSemCeiaLocal(sabado) : null);
  // "O sábado" (o aprovado) quando o dia é sábado ou, sem dia ainda, quando a regra é no sábado; senão "O dia"
  const rotuloDia = $derived((valida ? diaDaSemana(sabado) : dados?.regra.diaSemana) === 6 ? "O sábado" : "O dia");
  const anos = $derived(dados ? [...new Set(dados.ceias.map((c) => c.sabado.slice(0, 4)))] : []);
  const n = $derived(dados?.igrejas.congregacoes ?? 0);
  const todas = $derived(dados?.igrejas.sede ? `a Sede e as ${n} congregações` : `as ${n} congregações`);
  const horaDomingo = $derived(horaBr(dados?.semana.find((c) => c.porDomingo)?.hora ?? "18:00"));
  const vai = $derived(!valida ? [{ icone: "calendario", texto: "Escolha o dia da ceia geral, de hoje até 2 anos. No sábado antes do último domingo, é no domingo seguinte que não há ceia local." }]
    : domingo ? [
      { icone: "igreja", forte: `${diaEData(sabado, true)}:`, texto: `a ceia geral ${minuscula(onde.trim() || "na Sede")}, com todas as igrejas.` },
      { icone: "calendario", forte: `Domingo, ${dataBr(domingo, true)}:`, texto: maiuscula(`${todas} não fazem a ceia local. O culto das ${horaDomingo} vira um culto local comum (o culto alternativo).`) },
      { icone: "relogio", texto: "A reunião do Ministério, no domingo à tarde, continua." }
    ] : [
      { icone: "igreja", forte: `${diaEData(sabado, true)}:`, texto: `a ceia geral ${minuscula(onde.trim() || "na Sede")}, com todas as igrejas.` },
      { icone: "calendario", texto: "Não é a semana do último domingo: cada igreja continua com a ceia local no último domingo do mês." }
    ]);

  let gravando = $state(false);
  let falha = $state("");
  async function marcar() {
    if (!valida || gravando) return;
    falha = "";
    gravando = true;
    const r = await pedir("/estrutura-agenda/ceias", { metodo: "POST", corpo: { ...(ceiaId ? { ceiaId } : {}), sabado, hora, onde } });
    gravando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    const depois = domingo ? `No domingo ${dataBr(domingo, true)}, culto local, sem ceia local.` : "A ceia local do último domingo continua.";
    ponte().avisar(`${ceiaId ? "Mudada" : "Marcada"}: a ceia geral ${minuscula(diaEData(sabado, true))}. ${depois}`, "sucesso");
    tentativa += 1;
  }
  async function desmarcar() {
    if (!ceiaId || gravando) return;
    const volta = domingo ? " No domingo seguinte volta a ceia local." : "";
    if (!window.confirm(`Desmarcar a ceia geral de ${minuscula(diaEData(sabado, true))}?${volta} A regra não marca outra nesse mês.`)) return;
    gravando = true;
    const r = await pedir("/estrutura-agenda/desmarcar-ceia", { metodo: "POST", corpo: { ceiaId } });
    gravando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    ponte().avisar(domingo ? "Desmarcada. No domingo, a ceia local volta à agenda de cada igreja." : "Desmarcada.", "sucesso");
    tentativa += 1;
  }

  // ---------- a regra ----------
  let mudandoRegra = $state(false);
  let rPorAno = $state(4);
  let rMes = $state(2);
  let rDia = $state(6);
  let rPosicao = $state<PosicaoCeia>("ANTES_ULTIMO");
  let rHora = $state("19:00");
  let rOnde = $state("Na Sede");
  let gravandoRegra = $state(false);
  let falhaRegra = $state("");
  function abrirRegra(rg: RegraCeias) {
    rPorAno = rg.porAno; rMes = rg.mesInicial; rDia = rg.diaSemana; rPosicao = rg.posicao; rHora = rg.hora; rOnde = rg.onde;
    falhaRegra = "";
    mudandoRegra = true;
  }
  const regraValida = $derived(/^\d{2}:\d{2}$/.test(rHora) && !!rOnde.trim() && rOnde.trim().length <= 80);
  const ateQuando = $derived(dados ? `31/12/${Number(dados.hoje.slice(0, 4)) + 1}` : "");
  const vaiRegra = $derived([
    { icone: "calendario", texto: `As datas que a regra marcou de hoje em diante, e que ninguém mudou, saem; entram as da regra nova, até ${ateQuando}.` },
    { icone: "igreja", texto: "As que você mudou ou desmarcou, as marcadas à mão e as que já passaram ficam como estão." },
    { icone: "relogio", texto: "Todo começo de ano, as datas do ano seguinte entram sozinhas." }
  ]);
  type CamposDaRegra = { porAno: number; mesInicial: number; diaSemana: number; posicao: PosicaoCeia; hora: string; onde: string };
  const camposDa = (rg: RegraCeias): CamposDaRegra => ({ porAno: rg.porAno, mesInicial: rg.mesInicial, diaSemana: rg.diaSemana, posicao: rg.posicao, hora: rg.hora, onde: rg.onde });
  async function gravarRegra(corpo: CamposDaRegra) {
    if (gravandoRegra || !dados) return;
    const pergunta = dados.regra.salva
      ? "Gravar a regra nova? As datas que a regra marcou de hoje em diante, e que ninguém mudou, saem; entram as da regra nova."
      : `Gravar a regra? As ceias gerais serão marcadas até ${ateQuando}.`;
    if (!window.confirm(pergunta)) return;
    falhaRegra = "";
    gravandoRegra = true;
    const r = await pedir<{ entraram: number; sairam: number }>("/estrutura-agenda/regra-ceias", { metodo: "POST", corpo });
    gravandoRegra = false;
    if (!r.ok) { falhaRegra = r.mensagem; avisarFalha(r); return; }
    const { entraram, sairam } = r.dados;
    ponte().avisar(`Regra gravada: ${entraram === 1 ? "1 data nova" : `${entraram} datas novas`}${sairam ? `; ${sairam === 1 ? "1 saiu" : `${sairam} saíram`}` : ""}.`, "sucesso");
    mudandoRegra = false;
    tentativa += 1;
  }
  const subCabecalho = $derived(dados && dados.regra.diaSemana === 6 && dados.regra.posicao === "ANTES_ULTIMO"
    ? "a Geral marca o sábado · no domingo seguinte não há ceia local" : "a Geral marca pela regra · no último domingo logo depois dela não há ceia local");
</script>

{#snippet lista()}
  <Cartao titulo={anos.length === 1 ? `As ceias gerais de ${anos[0]}` : "As ceias gerais marcadas"}>
    {#snippet direita()}<Etiq tom="ouro">{sempreNo(dados!.regra.diaSemana)}</Etiq>{/snippet}
    <ul class="lista">
      {#each dados!.ceias as c (c.ceiaId)}
        <Linha icone="calendario" tom="ouro" alt={celular ? 42 : 46} sel={ceiaId === c.ceiaId} titulo={`${diaEData(c.sabado)} · ${horaBr(c.hora)}, ${minuscula(c.onde)}`}
          sub={ceiaId === c.ceiaId ? "mudando agora" : c.domingo ? `no domingo ${dataBr(c.domingo, true)}, culto local, sem ceia local` : "a ceia local do último domingo continua"}
          onabrir={celular ? () => editar(c) : undefined} rotulo={`Mudar a ceia geral de ${dataBr(c.sabado)}`}>
          {#snippet direita()}{#if !celular}<Lapis rotulo={`Mudar a ceia geral de ${dataBr(c.sabado)}`} onclick={() => editar(c)} />{/if}{/snippet}
        </Linha>
      {/each}
      {#if !ceiaId && valida}
        <Linha icone="calendario" tom="ouro" alt={celular ? 42 : 46} sel titulo={`${diaEData(sabado)} · ${horaBr(hora)}, ${minuscula(onde.trim() || "na Sede")}`} sub="marcando agora">
          {#snippet direita()}<Etiq tom="ouro">nova</Etiq>{/snippet}
        </Linha>
      {/if}
    </ul>
    {#if !dados!.ceias.length}<p class="nota">Nenhuma ceia geral marcada ainda.</p>{/if}
  </Cartao>
{/snippet}

{#snippet regra()}
  {@const rg = dados!.regra}
  <Cartao titulo="A regra das ceias gerais">
    {#snippet direita()}{#if !rg.salva}<Etiq tom="azul">o padrão</Etiq>{/if}{/snippet}
    {#if !mudandoRegra}
      <ul class="lista">
        <Linha icone="calendario" tom="ouro" alt={celular ? 44 : 48} quebra titulo={maiuscula(rg.texto)}
          sub={rg.salva ? `vale desde ${dataBr(rg.valeDesde)}${celular ? "" : " · marca as datas até o fim do ano que vem"}` : celular ? "ainda não gravada" : "ainda não gravada: grave para a regra marcar as datas"} />
      </ul>
      {#if falhaRegra}<p class="falha" role="alert">{falhaRegra}</p>{/if}
      <div class="dupla acoes-regra" class:so={rg.salva}>
        {#if !rg.salva}<Botao tipo="ouro" icone="check" largo ocupado={gravandoRegra} onclick={() => void gravarRegra(camposDa(rg))}>Gravar esta regra</Botao>{/if}
        <Botao tipo="linha" largo desligado={gravandoRegra} onclick={() => abrirRegra(rg)}>Mudar a regra</Botao>
      </div>
    {:else}
      <div class="pilha">
        <div class="par">
          <CampoCaixa rotulo="Quantas por ano" para="rg-por" icone="calendario">
            <select id="rg-por" value={rPorAno} onchange={(e) => (rPorAno = Number(e.currentTarget.value))}>
              {#each POR_ANO as o (o.valor)}<option value={o.valor}>{o.rotulo}</option>{/each}
            </select>
          </CampoCaixa>
          {#if rPorAno !== 12}
            <CampoCaixa rotulo={rPorAno === 1 ? "Em que mês" : "A primeira do ano"} para="rg-mes" icone="calendario">
              <select id="rg-mes" value={rMes} onchange={(e) => (rMes = Number(e.currentTarget.value))}>
                {#each MESES as m, i (m)}<option value={i + 1}>{maiuscula(m)}</option>{/each}
              </select>
            </CampoCaixa>
          {/if}
        </div>
        <div class="par">
          <CampoCaixa rotulo="O dia da semana" para="rg-dia" icone="calendario">
            <select id="rg-dia" value={rDia} onchange={(e) => (rDia = Number(e.currentTarget.value))}>
              {#each DIAS as d, i (d)}<option value={i}>{d}</option>{/each}
            </select>
          </CampoCaixa>
          <CampoCaixa rotulo="A hora" para="rg-hora" icone="relogio"><input id="rg-hora" type="time" step="300" value={rHora} oninput={(e) => (rHora = e.currentTarget.value)} /></CampoCaixa>
        </div>
        <CampoCaixa rotulo="Qual no mês" para="rg-pos" icone="calendario">
          <select id="rg-pos" value={rPosicao} onchange={(e) => (rPosicao = e.currentTarget.value as PosicaoCeia)}>
            {#each opcoesPosicao(rDia) as o (o.valor)}<option value={o.valor}>{o.rotulo}</option>{/each}
          </select>
        </CampoCaixa>
        <CampoCaixa rotulo="Onde" para="rg-onde" icone="igreja"><input id="rg-onde" type="text" maxlength="80" autocomplete="off" value={rOnde} oninput={(e) => (rOnde = e.currentTarget.value)} /></CampoCaixa>
        <Vai itens={vaiRegra} {celular} />
        {#if falhaRegra}<p class="falha" role="alert">{falhaRegra}</p>{/if}
        <div class="dupla">
          <Botao tipo="ouro" icone="check" largo ocupado={gravandoRegra} desligado={!regraValida}
            onclick={() => void gravarRegra({ porAno: rPorAno, mesInicial: rPorAno === 12 ? 1 : rMes, diaSemana: rDia, posicao: rPosicao, hora: rHora, onde: rOnde.trim() })}>Gravar a regra</Botao>
          <Botao tipo="linha" largo desligado={gravandoRegra} onclick={() => (mudandoRegra = false)}>Cancelar</Botao>
        </div>
      </div>
    {/if}
  </Cartao>
{/snippet}

{#snippet campos()}
  <div class="par">
    <CampoCaixa rotulo={rotuloDia} para="cg-sab" icone="calendario" nota={celular ? undefined : domingo ? "antes do último domingo" : undefined}>
      <input id="cg-sab" type="date" min={dados!.hoje} value={sabado} oninput={(e) => (sabado = e.currentTarget.value)} />
    </CampoCaixa>
    <CampoCaixa rotulo="A hora" para="cg-hora" icone="relogio"><input id="cg-hora" type="time" step="300" value={hora} oninput={(e) => (hora = e.currentTarget.value)} /></CampoCaixa>
  </div>
  {#if sabado && !valida}<p class="falha" role="alert">Escolha um dia de hoje até 2 anos.</p>{/if}
  <CampoCaixa rotulo="Onde" para="cg-onde" icone="igreja"><input id="cg-onde" type="text" maxlength="80" autocomplete="off" value={onde} oninput={(e) => (onde = e.currentTarget.value)} /></CampoCaixa>
{/snippet}

{#snippet botoes()}
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="ouro" icone="check" tam={celular ? "grande" : "normal"} largo ocupado={gravando} desligado={!valida || !onde.trim() || !hora} onclick={() => void marcar()}>{ceiaId ? "Guardar a mudança" : "Marcar a ceia geral"}</Botao>
  {#if ceiaId}
    <div class="dupla">
      <Botao tipo="perigo" largo desligado={gravando} onclick={() => void desmarcar()}>Desmarcar</Botao>
      <Botao tipo="linha" largo onclick={novo}>Marcar outra</Botao>
    </div>
  {/if}
{/snippet}

{#if erro && !dados}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={5} />
{:else}
  <div class="ceias" class:celular>
    {#if celular}
      {@render lista()}
      {@render regra()}
      {@render campos()}
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} celular /></Cartao>
      {@render botoes()}
    {:else}
      <Cabecalho titulo="As ceias gerais" sub={`${subCabecalho} · ${dataBr(dados.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "agenda" })}>Voltar à agenda</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <div class="col">
          {@render lista()}
          {@render regra()}
        </div>
        <div class="col">
          <Cartao titulo={ceiaId ? "Mudar a ceia geral" : "Marcar uma ceia geral"}><div class="pilha">{@render campos()}</div></Cartao>
          <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
          {@render botoes()}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .ceias { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .col { gap: 14px; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .dupla { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .dupla.so { grid-template-columns: 1fr; }
  .acoes-regra { margin-top: 10px; }
  .lista { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .nota { margin: 0; font-size: 12px; color: var(--sv-suave); }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
