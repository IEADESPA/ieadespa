<!-- Os saldos de abertura (parte 7; rodada 27, "r27-saldos-abertura", opção 1, versão única): o que cada centro de custo tinha em 31/12/2026.
     - A Tesouraria Geral LANÇA: os 3 passos, os gerais e as congregações que já começaram (a escolhida no formulário aparece como "Lançando
       agora") e, à direita, o formulário com o comprovante. No celular, as listas e o botão "Lançar um saldo de abertura", que abre o formulário.
     - O Conselho Fiscal CONFERE: o que espera e o que já vale; à direita, o cartão do saldo escolhido (o comprovante, os votos e confirmar ou
       devolver). No celular, o cartão do próximo que espera o seu voto; sem voto a dar, as listas.
     - A área ACOMPANHA: os 3 números e a tabela das congregações dela (no celular, o "Vendo", os 3 números e a lista).
     O servidor diz o nível e confere tudo de novo; os textos estão em ../aberturas.ts. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import SeletorCongregacao from "../../comum/SeletorCongregacao.svelte";
  import Bola from "./repasses/Bola.svelte";
  import { barra, soVeOFinanceiro } from "../estado.svelte";
  import type { AberturasArea, AberturasConselho, AberturasGeral, CentroAbertura, PainelAberturas, ParaConferir } from "../tipos";
  import { lerArquivo, type Comprovante } from "../caixa";
  import { soValor } from "../lancamentos";
  import { horaAgora, saldoTexto } from "../saldos";
  import { conferirGrupo, dividirArea, estadoDoPassoAbertura, lancandoAgora, lancarAbertura, lancarGrupoAbertura, lerAberturas, lerComprovanteAbertura, naoComecadasDaGeral,
    notaDoNegativo, notaSemVoto, numerosCelular, PASSOS_ABERTURA, pilulaDoCartao, quaisDepartamentos, quaisGerais, quantosParaConferir, restoDaArea, restoDaGeral,
    rotuloDoCentro, rotuloDoGrupo, rotuloDoValorDoCartao, somaDoGrupo, subCelularDoCentro, subDaLinhaArea, subDoTituloAbertura, tipoDoArquivo, valorDoItem, valorTexto,
    votarAbertura, type ItemDoGrupo, type Sinal } from "../aberturas";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let painel = $state.raw<PainelAberturas | null>(null);
  let carregando = $state(true);
  let falha = $state("");
  let pedido = 0;
  // o formulário da Tesouraria Geral: um centro, ou o grupo dos departamentos e das secretarias (issue #86: os valores de cada um, um comprovante)
  let escolha = $state<number | "GRUPO" | null>(null);
  const centro = $derived(typeof escolha === "number" ? escolha : null);
  const doGrupo = $derived(escolha === "GRUPO");
  let itensDoGrupo = $state<Record<number, ItemDoGrupo>>({});
  let valor = $state("");
  let sinal = $state<Sinal>("POSITIVO");
  let comprovante = $state.raw<Comprovante | null>(null);
  let lendo = $state(false);
  let gravando = $state(false);
  let erro = $state("");
  /** o formulário aberto no celular (no notebook ele está sempre ao lado) */
  let formAberto = $state(false);
  /** quem só vê o Financeiro (#142) acompanha a Geral: as listas, sem o formulário de lançar */
  const soVe = soVeOFinanceiro();
  // o Conselho Fiscal
  let escolhido = $state<number | null>(null);
  /** no celular: o saldo que a pessoa tocou na lista (o cartão com o voltar) */
  let tocado = $state<number | null>(null);
  let devolvendo = $state(false);
  let motivo = $state("");
  let votando = $state(false);
  let erroVoto = $state("");
  // a área
  let atual = $state<number | null>(null);
  let seletorAberto = $state(false);

  const geral = $derived(painel?.nivel === "geral" ? (painel as AberturasGeral) : null);
  const conselho = $derived(painel?.nivel === "conselho" ? (painel as AberturasConselho) : null);
  const area = $derived(painel?.nivel === "area" ? (painel as AberturasArea) : null);
  const hoje = $derived(painel?.hoje ?? "");
  const saldoEm = $derived(painel?.saldoEm ?? "31/12/2026");

  // a Geral: a linha "Lançando agora" e a opção escolhida
  const opcao = $derived(geral?.opcoes.find((o) => o.centro === centro) ?? null);
  const lancando = $derived(geral ? lancandoAgora({ centro, valor, sinal }, geral.opcoes, geral.congregacoes) : null);
  // as que ainda não começaram completam a lista até 3 linhas (pelo nome); o resto fica na linha de baixo
  const naoComecadas = $derived(geral ? naoComecadasDaGeral(geral, lancando?.centro ?? null) : { vistas: [], resto: 0 });
  // o Conselho Fiscal: o saldo do cartão (no celular, o próximo que espera o meu voto, ou o que a pessoa tocou)
  const proximo = $derived(conselho ? (conselho.paraConferir.find((x) => x.possoVotar) ?? null) : null);
  const noCartao = $derived.by((): ParaConferir | null => {
    if (!conselho) return null;
    const id = celular ? (tocado ?? proximo?.id ?? null) : escolhido;
    return conselho.paraConferir.find((x) => x.id === id) ?? (celular ? null : (conselho.paraConferir[0] ?? null));
  });
  // a área: a congregação escolhida no seletor, ou todas (6 à vista)
  const listaArea = $derived(area ? (atual === null ? dividirArea(area.lista) : { vistas: area.lista.filter((x) => x.id === atual), resto: 0 }) : null);
  const negativoDaArea = $derived(area?.lista.find((x) => x.valor !== null && x.valor < 0 && x.situacao !== "DEVOLVIDO") ?? null);

  // a barra do alto (o celular) e o passo a mais: o formulário aberto, ou o saldo tocado na lista, voltam
  $effect(() => {
    barra.tituloCelular = "Saldos de abertura";
    barra.passo = celular && formAberto ? { rotulo: "Lançar", voltar: () => { formAberto = false; } }
      : celular && tocado !== null && noCartao ? { rotulo: noCartao.nome, voltar: () => { tocado = null; } } : null;
  });
  $effect(() => () => { barra.tituloCelular = null; barra.passo = null; });

  async function carregar(): Promise<void> {
    const n = ++pedido;
    carregando = true;
    falha = "";
    const r = await lerAberturas();
    if (n !== pedido) return;
    carregando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    painel = r.dados;
    if (r.dados.nivel === "conselho") {
      const l = r.dados.paraConferir;
      if (escolhido === null || !l.some((x) => x.id === escolhido)) escolhido = (l.find((x) => x.possoVotar) ?? l[0])?.id ?? null;
      if (tocado !== null && !l.some((x) => x.id === tocado)) tocado = null;
    }
    if (r.dados.nivel === "geral" && centro !== null && !r.dados.opcoes.some((o) => o.centro === centro)) escolha = null;
    if (r.dados.nivel === "geral" && escolha === "GRUPO" && !r.dados.livresDoGrupo.length) escolha = null;
  }

  /** o valor e o sinal de um dos departamentos no formulário do grupo */
  const itemDe = (id: number): ItemDoGrupo => itensDoGrupo[id] ?? { valor: "", sinal: "POSITIVO" };
  function mudarItem(id: number, x: Partial<ItemDoGrupo>): void {
    itensDoGrupo[id] = { ...itemDe(id), ...x };
    erro = "";
  }
  /** a linha "Lançando agora" de um departamento, com o valor digitado (o traço enquanto não dá para ler) */
  function valorLancando(id: number): number | null {
    const x = itemDe(id);
    const v = x.valor.trim() ? valorDoItem(x.valor) : null;
    return v === null ? null : x.sinal === "NEGATIVO" ? -v : v;
  }

  async function lancarGrupo(g: AberturasGeral): Promise<void> {
    const v = conferirGrupo(g.livresDoGrupo, itensDoGrupo, saldoEm);
    if (!v.ok) { erro = v.mensagem; return; }
    if (!comprovante) { erro = "Anexe o comprovante (a planilha do fechamento de 2026 dos departamentos e das secretarias)."; return; }
    gravando = true;
    erro = "";
    const r = await lancarGrupoAbertura({ valores: v.valores, comprovante });
    gravando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 409) { erro = r.mensagem; if (r.status === 409) await carregar(); } else avisarFalha(r);
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    escolha = null;
    itensDoGrupo = {};
    comprovante = null;
    formAberto = false;
    await carregar();
  }
  // ao abrir: lê
  $effect(() => { untrack(() => void carregar()); });

  async function escolherArquivo(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (!f) return;
    lendo = true;
    const r = await lerArquivo(f);
    lendo = false;
    if (typeof r === "string") { erro = r; return; }
    erro = "";
    comprovante = r;
  }

  async function lancar(): Promise<void> {
    if (gravando || lendo) return;
    if (doGrupo && geral) { await lancarGrupo(geral); return; }
    if (centro === null) { erro = "Escolha o centro de custo."; return; }
    if (!valor.trim()) { erro = `Digite quanto tinha em ${saldoEm}, como 2.450,00.`; return; }
    if (!comprovante) { erro = "Anexe o comprovante (o extrato ou a planilha do fechamento de 2026)."; return; }
    gravando = true;
    erro = "";
    const r = await lancarAbertura({ centro, valor, sinal, comprovante });
    gravando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 409) { erro = r.mensagem; if (r.status === 409) await carregar(); } else avisarFalha(r);
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    escolha = null;
    valor = "";
    sinal = "POSITIVO";
    comprovante = null;
    formAberto = false;
    await carregar();
  }

  async function votar(x: ParaConferir, voto: "CONFIRMA" | "DEVOLVE"): Promise<void> {
    if (votando) return;
    if (voto === "DEVOLVE" && !motivo.trim()) { erroVoto = "Diga o motivo para devolver à Tesouraria Geral."; return; }
    votando = true;
    erroVoto = "";
    const r = await votarAbertura(x.id, voto, voto === "DEVOLVE" ? motivo.trim() : undefined);
    votando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 409) { erroVoto = r.mensagem; if (r.status === 409) await carregar(); } else avisarFalha(r);
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    devolvendo = false;
    motivo = "";
    tocado = null;
    await carregar();
  }

  async function verComprovante(id: number): Promise<void> {
    const r = await lerComprovanteAbertura(id);
    if (!r.ok) { avisarFalha(r); return; }
    window.open(r.dados.url, "_blank", "noopener");
  }

  function escolherConselho(id: number): void {
    devolvendo = false;
    motivo = "";
    erroVoto = "";
    if (celular) tocado = id; else escolhido = id;
  }

  /** "Ana Lúcia Ramos" → "AL"; "Paulo Mendes (você)" → "PM" */
  const iniciais = (nome: string): string => nome.replace(/\(.*\)/, "").trim().split(/\s+/).filter((p) => p.length > 2 || /^[A-ZÁÉÍÓÚ]/.test(p)).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
</script>

<!-- os 3 passos: no notebook, os 3 cartões; no celular, as bolinhas ligadas e o passo de agora escrito embaixo -->
{#snippet passos(nivel: "geral" | "conselho")}
  {#if celular}
    {@const agora = nivel === "geral" ? 0 : 1}
    {@const [tAgora, sAgora] = PASSOS_ABERTURA[agora] ?? ["", ""]}
    <div class="passos-cel">
      <ol aria-label="Os 3 passos do saldo de abertura">
        {#each PASSOS_ABERTURA as [t], i (t)}
          {#if i}<li class="traco" class:feito={i <= agora} aria-hidden="true"></li>{/if}
          <li aria-current={i === agora ? "step" : undefined}><Bola n={i + 1} estado={estadoDoPassoAbertura(i, nivel)} tam={22} /><span class="so-leitor">{t}</span></li>
        {/each}
      </ol>
      <p><strong>Passo {agora + 1} de 3:</strong> {tAgora} · {sAgora}</p>
    </div>
  {:else}
    <ol class="passos" aria-label="Os 3 passos do saldo de abertura">
      {#each PASSOS_ABERTURA as [t, s], i (t)}
        {@const e = estadoDoPassoAbertura(i, nivel)}
        <li class="passo {e}" aria-current={e === "agora" ? "step" : undefined}><Bola n={i + 1} estado={e} tam={24} /><span class="tx"><strong>{t}</strong><span>{s}</span></span></li>
      {/each}
    </ol>
  {/if}
{/snippet}

{#snippet ajuda(forte: string, resto: string)}
  <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>{#if forte}<strong>{forte}</strong>{" "}{/if}{resto}</p></div>
{/snippet}

<!-- a área: o "Vendo" (escolher uma congregação), no alto do celular e no cabeçalho do notebook -->
{#snippet vendo(a: AberturasArea)}
  <SeletorCongregacao nivel="area" rotulo="Vendo" congregacoes={a.congregacoes} {atual} {celular} bind:aberto={seletorAberto}
    semEscolha={`As ${a.congregacoes.length} da ${a.area ?? "área"}`} onescolher={(id) => { seletorAberto = false; atual = id; }} />
{/snippet}

{#snippet etiqueta(texto: string, tom: string)}<span class="etiqueta {tom}">{texto}</span>{/snippet}

<!-- uma linha da lista da Geral: o nome e o comprovante, o valor, a situação e o detalhe -->
{#snippet linhaCentro(x: Pick<CentroAbertura, "nome" | "saldo">)}
  {@const s = x.saldo}
  <div class="lin-centro" role="row">
    <span class="oq" role="cell"><span class="t">{x.nome}</span>
      {#if s}<span class="s com-ic"><Icone nome="doc" tam={12} traco={2} /><span class="corta">{s.arquivo}</span></span>{:else}<span class="s">ainda sem o comprovante</span>{/if}</span>
    <span class="val" class:verm={!!s && s.situacao !== "DEVOLVIDO" && s.valor < 0} class:sem={!s || s.situacao === "DEVOLVIDO"} role="cell">{s && s.situacao !== "DEVOLVIDO" ? saldoTexto(s.valor) : "—"}</span>
    <span class="sit" role="cell">{@render etiqueta(s ? s.etiqueta : "Ainda não começou", s ? s.tom : "cinza")}{#if s?.detalhe}<span class="det">{s.detalhe}</span>{/if}</span>
  </div>
{/snippet}

<!-- o formulário da Tesouraria Geral -->
{#snippet formulario(g: AberturasGeral)}
  {@const nada = !g.opcoes.length && !g.livresDoGrupo.length}
  <section class="cartao form" aria-label="Lançar um saldo de abertura">
    <div class="f-cab"><h2>{doGrupo ? "Lançar: os departamentos e as secretarias" : opcao ? `Lançar: ${opcao.nome}` : "Lançar um saldo de abertura"}</h2>{#if opcao?.tipo === "CONGREGACAO"}<span class="etiqueta azul">começa hoje</span>{/if}</div>
    <label class="campo"><span class="rotulo">Centro de custo<span class="obrig" aria-hidden="true">*</span></span>
      <select bind:value={escolha} disabled={nada} onchange={() => (erro = "")}>
        <option value={null}>{nada ? "Todos já têm o saldo lançado" : "Escolha o centro de custo"}</option>
        {#each g.opcoes as o (o.centro)}<option value={o.centro}>{rotuloDoCentro(o)}</option>{/each}
        {#if g.livresDoGrupo.length}<option value="GRUPO">{rotuloDoGrupo(g.livresDoGrupo.length)}</option>{/if}
      </select>
    </label>
    {#if doGrupo}
      <!-- issue #86: cada departamento e secretaria com o que tinha (o zero vale) e o sinal; um comprovante para o grupo -->
      <div class="campo">
        <span class="rotulo" id="ab-grupo">Quanto cada um tinha em {g.saldoEm}<span class="obrig" aria-hidden="true">*</span></span>
        <ul class="grupo" aria-labelledby="ab-grupo">
          {#each g.livresDoGrupo as l (l.centro)}
            {@const it = itemDe(l.centro)}
            <li class="g-lin">
              <span class="oq"><span class="t">{l.nome}</span><span class="s">{l.sub}</span></span>
              <span class="valor peq-v"><span aria-hidden="true">R$</span><input type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" maxlength="14"
                aria-label={`Quanto ${l.nome} tinha`} value={it.valor} oninput={(e) => { const v = soValor(e.currentTarget.value); e.currentTarget.value = v; mudarItem(l.centro, { valor: v }); }} /></span>
              <span class="pilulas mini" role="radiogroup" aria-label={`O saldo de ${l.nome} é`}>
                {#each [["POSITIVO", "tinha"], ["NEGATIVO", "devia"]] as [v, t] (v)}
                  <button type="button" role="radio" aria-checked={it.sinal === v} class:marcada={it.sinal === v} onclick={() => mudarItem(l.centro, { sinal: v as Sinal })}>{t}</button>
                {/each}
              </span>
            </li>
          {/each}
        </ul>
        <span class="soma">{somaDoGrupo(g.livresDoGrupo, itensDoGrupo)}</span>
      </div>
    {:else}
      <label class="campo"><span class="rotulo">Quanto tinha em {g.saldoEm}<span class="obrig" aria-hidden="true">*</span></span>
        <span class="valor"><span aria-hidden="true">R$</span><input type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" maxlength="14" value={valor}
          oninput={(e) => { valor = soValor(e.currentTarget.value); e.currentTarget.value = valor; }} /></span>
      </label>
      <div class="campo">
        <span class="rotulo" id="ab-sinal">O saldo é</span>
        <div class="pilulas" role="radiogroup" aria-labelledby="ab-sinal">
          {#each [["POSITIVO", "Positivo (tinha)"], ["NEGATIVO", "Negativo (devia)"]] as [v, t] (v)}
            <button type="button" role="radio" aria-checked={sinal === v} class:marcada={sinal === v} onclick={() => (sinal = v as Sinal)}>{t}</button>
          {/each}
        </div>
        <span class="nota-campo">{notaDoNegativo([...g.gerais, ...g.congregacoes])}</span>
      </div>
    {/if}
    <div class="campo">
      <span class="rotulo">O comprovante<span class="obrig" aria-hidden="true">*</span></span>
      <label class="arquivo">
        <Icone nome="doc" tam={16} traco={2} />
        <span class="nome" class:vazio={!comprovante}>{lendo ? "lendo…" : comprovante ? `${comprovante.nome} · anexado` : doGrupo ? "Anexar a planilha do fechamento (foto ou PDF)" : "Anexar o extrato ou a planilha (foto ou PDF)"}</span>
        <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" class="escondido" aria-label="O comprovante" onchange={(e) => void escolherArquivo(e)} />
      </label>
    </div>
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    <button type="button" class="ouro" disabled={gravando || nada} aria-busy={gravando} onclick={() => void lancar()}><Icone nome="envelope" tam={17} traco={2} />{doGrupo ? `Mandar os ${g.livresDoGrupo.length} ao Conselho Fiscal` : "Lançar e mandar ao Conselho Fiscal"}</button>
    {#if doGrupo}
      <p class="nota">Os {g.livresDoGrupo.length} vão ao Conselho Fiscal numa conferência só: valem juntos ou voltam juntos. Até lá, não entram no livro de cada departamento e secretaria. Depois, um erro só se corrige com estorno, com o motivo, na trilha.</p>
    {:else}
      <p class="nota">Até o Conselho Fiscal confirmar, o saldo não vale: não entra no tesouro nem no extrato da congregação. Depois, um erro só se corrige com estorno, com o motivo, na trilha.</p>
    {/if}
  </section>
{/snippet}

<!-- o cartão do Conselho Fiscal: o saldo, o comprovante, os votos e confirmar ou devolver -->
{#snippet cartaoConferir(c: AberturasConselho, x: ParaConferir)}
  {@const meu = x.votos.find((v) => v.nome.endsWith("(você)"))}
  <section class="cartao conferir" aria-label={x.grupo ? "Conferir o grupo dos departamentos e das secretarias" : `Conferir o saldo de ${x.nome}`}>
    <div class="c-cab"><h2>{x.nome}</h2><span class="etiqueta ouro">{pilulaDoCartao(x.confirmacoes, c.maioria, c.conselheiros)}</span></div>
    <span class="peq">{rotuloDoValorDoCartao(x, c.saldoEm)}</span>
    <strong class="grande" class:verm={x.valor < 0}>{saldoTexto(x.valor)}</strong>
    <span class="peq">{x.sinal}</span>
    {#if x.grupo && x.itens}
      <!-- issue #86: o grupo é uma conferência só; o que cada um tinha, para conferir com a planilha -->
      <ul class="itens" aria-label="O que cada um tinha">
        {#each x.itens as it, i (i)}<li><span class="t">{it.nome}</span><span class="val" class:verm={it.valor < 0}>{saldoTexto(it.valor)}</span></li>{/each}
      </ul>
    {/if}
    <div class="doc">
      <span class="d-ic"><Icone nome={tipoDoArquivo(x.arquivo) === "PDF" ? "planilha" : "camera"} tam={16} traco={2} /></span>
      <span class="d-nome">{x.arquivo}</span>{#if tipoDoArquivo(x.arquivo)}<span class="d-tipo">{tipoDoArquivo(x.arquivo)}</span>{/if}
      <button type="button" class="link" onclick={() => void verComprovante(x.id)}>Abrir o comprovante</button>
    </div>
    <ul class="votos" aria-label="Os votos do Conselho Fiscal">
      {#each x.votos as v (v.id)}
        <li>
          <span class="av {v.estado}" aria-hidden="true">{#if v.estado === "sim"}<Icone nome="check" tam={15} traco={3} />{:else if v.estado === "nao"}<Icone nome="fechar" tam={14} traco={3} />{:else}{iniciais(v.nome)}{/if}</span>
          <span class="oq"><span class="t">{v.nome}</span><span class="s">conselheiro</span></span>
          <span class="v-tx {v.estado}">{v.texto}</span>
        </li>
      {/each}
    </ul>
    {#if x.possoVotar}
      {#if devolvendo}
        <label class="campo"><span class="rotulo">Por que não confere?<span class="obrig" aria-hidden="true">*</span></span>
          <textarea rows="3" maxlength="300" bind:value={motivo} placeholder="A Tesouraria Geral vê o motivo e lança de novo."></textarea></label>
        {#if erroVoto}<p class="erro" role="alert">{erroVoto}</p>{/if}
        <div class="botoes">
          <button type="button" class="contorno verm-b" disabled={votando} aria-busy={votando} onclick={() => void votar(x, "DEVOLVE")}>Devolver à Tesouraria Geral</button>
          <button type="button" class="contorno" disabled={votando} onclick={() => { devolvendo = false; motivo = ""; erroVoto = ""; }}>Cancelar</button>
        </div>
      {:else}
        {#if erroVoto}<p class="erro" role="alert">{erroVoto}</p>{/if}
        <div class="botoes">
          <button type="button" class="ouro" disabled={votando} aria-busy={votando} onclick={() => void votar(x, "CONFIRMA")}><Icone nome="check" tam={17} traco={2.4} />Confere: confirmo</button>
          <button type="button" class="contorno" disabled={votando} onclick={() => { devolvendo = true; erroVoto = ""; }}><Icone nome="voltar" tam={15} traco={2.4} />Não confere: devolver</button>
        </div>
      {/if}
    {:else}
      <p class="nota">{notaSemVoto({ jaConferiu: !!meu && meu.estado !== "voce", souConselheiro: c.souConselheiro, grupo: !!x.grupo })}</p>
    {/if}
  </section>
{/snippet}

<!-- as listas do Conselho Fiscal -->
{#snippet listasConselho(c: AberturasConselho)}
  <section class="cartao lista" aria-label="Para conferir">
    <div class="l-cab"><h2>Para conferir</h2><span>{quantosParaConferir(c.paraConferir.length).cab}</span></div>
    {#each c.paraConferir as x (x.id)}
      <button type="button" class="lin-conf" class:sel={!celular && x.id === noCartao?.id} aria-current={!celular && x.id === noCartao?.id ? "true" : undefined} onclick={() => escolherConselho(x.id)}>
        <span class="oq"><span class="t">{x.nome}</span><span class="s">{x.tipo} · {x.lancado}</span><span class="quem">{x.quem}</span></span>
        <span class="val" class:verm={x.valor < 0}>{saldoTexto(x.valor)}</span>
      </button>
    {:else}<p class="vazio">Nada para conferir agora.</p>{/each}
  </section>
  <section class="cartao lista" aria-label="Já valem">
    <div class="l-cab"><h2>Já valem</h2><span>confirmados</span></div>
    {#each c.jaValem as x (x.id)}
      <div class="lin-conf fixa">
        <span class="oq"><span class="t">{x.nome}</span><span class="s corta">{x.arquivo}</span><span class="quem verde">{x.detalhe}</span></span>
        <span class="val" class:verm={x.valor < 0}>{saldoTexto(x.valor)}</span>
      </div>
    {:else}<p class="vazio">Nenhum ainda.</p>{/each}
  </section>
{/snippet}

<div class="aberturas" class:cel={celular}>
  {#if carregando && !painel}<Estado tipo="carregando" linhas={4} />
  {:else if falha && !painel}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
  {:else if geral}
    <!-- ===== a Tesouraria Geral lança ===== -->
    {#if celular && formAberto && !soVe}
      {@render formulario(geral)}
    {:else}
      {#if !celular}
        <header class="cab-pag"><div class="textos"><h1>Saldos de abertura</h1><p>{subDoTituloAbertura({ nivel: "geral", hoje, hora: horaAgora(), saldoEm })}</p></div></header>
      {/if}
      {@render passos("geral")}
      <div class="dois ab" class:um={soVe}>
        <div class="pilha">
          <section class="cartao lista" aria-label="Primeiro, os gerais">
            <div class="l-cab"><h2>Primeiro, os gerais</h2>{#if !celular}<span>{quaisGerais(geral.gerais)}</span>{/if}</div>
            {#each geral.gerais as x (x.centro)}
              {#if celular}
                <div class="lin-cel"><span class="oq"><span class="t">{x.nome}</span><span class="s {x.saldo?.tom ?? ''}">{subCelularDoCentro(x.saldo)}</span></span>
                  <span class="val" class:verm={!!x.saldo && x.saldo.valor < 0 && x.saldo.situacao !== "DEVOLVIDO"} class:sem={!x.saldo || x.saldo.situacao === "DEVOLVIDO"}>{x.saldo && x.saldo.situacao !== "DEVOLVIDO" ? saldoTexto(x.saldo.valor) : "—"}</span></div>
              {:else}{@render linhaCentro(x)}{/if}
            {/each}
          </section>
          <section class="cartao lista" aria-label="As congregações">
            <div class="l-cab"><h2>As congregações</h2>{#if !celular}<span>cada uma quando começar no sistema</span>{/if}</div>
            {#if lancando && celular}
              <div class="lin-cel"><span class="oq"><span class="t">{lancando.nome}</span><span class="s">Lançando agora</span></span>
                <span class="val" class:verm={(lancando.valor ?? 0) < 0}>{valorTexto(lancando.valor)}</span></div>
            {:else if lancando}
              <div class="lin-centro lancando" role="row">
                <span class="oq" role="cell"><span class="t">{lancando.nome}</span><span class="s">começa hoje no sistema</span></span>
                <span class="val" class:verm={(lancando.valor ?? 0) < 0} role="cell">{valorTexto(lancando.valor)}</span>
                <span class="sit" role="cell">{@render etiqueta("Lançando agora", "azul")}</span>
              </div>
            {/if}
            {#each geral.congregacoes as x (x.centro)}
              {#if celular}
                <div class="lin-cel"><span class="oq"><span class="t">{x.nome}</span><span class="s {x.saldo?.tom ?? ''}">{x.saldo?.etiqueta ?? "Ainda não começou"}</span></span>
                  <span class="val" class:verm={!!x.saldo && x.saldo.valor < 0 && x.saldo.situacao !== "DEVOLVIDO"} class:sem={!x.saldo || x.saldo.situacao === "DEVOLVIDO"}>{x.saldo && x.saldo.situacao !== "DEVOLVIDO" ? saldoTexto(x.saldo.valor) : "—"}</span></div>
              {:else}{@render linhaCentro(x)}{/if}
            {/each}
            {#each naoComecadas.vistas as x (x.centro)}
              {#if celular}
                <div class="lin-cel"><span class="oq"><span class="t">{x.nome}</span><span class="s">Ainda não começou</span></span><span class="val sem">—</span></div>
              {:else}
                <div class="lin-centro" role="row">
                  <span class="oq" role="cell"><span class="t">{x.nome}</span><span class="s">ainda sem data</span></span>
                  <span class="val sem" role="cell">—</span>
                  <span class="sit" role="cell">{@render etiqueta("Ainda não começou", "cinza")}</span>
                </div>
              {/if}
            {/each}
            {#if !lancando && !geral.congregacoes.length && !naoComecadas.vistas.length}<p class="vazio">Nenhuma congregação começou no sistema ainda.</p>{/if}
            {#if naoComecadas.resto}<p class="resto">{restoDaGeral(naoComecadas.resto)}</p>{/if}
          </section>
          {#if geral.departamentos.length}
            <!-- issue #86: os centros gerais dos departamentos e das secretarias, num lançamento só (os escolhidos no formulário: "Lançando agora") -->
            {@const livres = new Set(geral.livresDoGrupo.map((l) => l.centro))}
            <section class="cartao lista" aria-label="Os departamentos e as secretarias">
              <div class="l-cab"><h2>Os departamentos e as secretarias</h2>{#if !celular}<span>{quaisDepartamentos(geral.departamentos.length)}</span>{/if}</div>
              {#each geral.departamentos as x (x.centro)}
                {@const agora = doGrupo && livres.has(x.centro)}
                {#if celular}
                  <div class="lin-cel"><span class="oq"><span class="t">{x.nome}</span><span class="s {agora ? '' : (x.saldo?.tom ?? '')}">{agora ? "Lançando agora" : subCelularDoCentro(x.saldo)}</span></span>
                    {#if agora}<span class="val" class:verm={(valorLancando(x.centro) ?? 0) < 0}>{valorTexto(valorLancando(x.centro))}</span>
                    {:else}<span class="val" class:verm={!!x.saldo && x.saldo.valor < 0 && x.saldo.situacao !== "DEVOLVIDO"} class:sem={!x.saldo || x.saldo.situacao === "DEVOLVIDO"}>{x.saldo && x.saldo.situacao !== "DEVOLVIDO" ? saldoTexto(x.saldo.valor) : "—"}</span>{/if}</div>
                {:else if agora}
                  <div class="lin-centro lancando" role="row">
                    <span class="oq" role="cell"><span class="t">{x.nome}</span><span class="s">{x.sub}</span></span>
                    <span class="val" class:verm={(valorLancando(x.centro) ?? 0) < 0} class:sem={valorLancando(x.centro) === null} role="cell">{valorTexto(valorLancando(x.centro))}</span>
                    <span class="sit" role="cell">{@render etiqueta("Lançando agora", "azul")}</span>
                  </div>
                {:else}{@render linhaCentro(x)}{/if}
              {/each}
            </section>
          {/if}
          {#if celular}
            {@render ajuda("", "Só vale depois que o Conselho Fiscal confirma. O negativo fica em vermelho.")}
            {#if !soVe && (geral.opcoes.length || geral.livresDoGrupo.length)}<button type="button" class="ouro largo" onclick={() => { formAberto = true; erro = ""; }}><Icone nome="mais" tam={17} traco={2.4} />Lançar um saldo de abertura</button>{/if}
          {/if}
        </div>
        {#if !celular && !soVe}{@render formulario(geral)}{/if}
      </div>
    {/if}
  {:else if conselho}
    <!-- ===== o Conselho Fiscal confere ===== -->
    {#if celular}
      {#if noCartao}{@render cartaoConferir(conselho, noCartao)}
      {:else}{@render listasConselho(conselho)}{/if}
    {:else}
      <header class="cab-pag">
        <div class="textos"><h1>Saldos de abertura</h1><p>{subDoTituloAbertura({ nivel: "conselho", hoje, hora: horaAgora(), saldoEm })}</p></div>
        {#if conselho.paraConferir.length}<span class="etiqueta ouro grande-p">{quantosParaConferir(conselho.paraConferir.length).pilula}</span>{/if}
      </header>
      {@render passos("conselho")}
      <div class="dois cs">
        <div class="pilha">
          {@render listasConselho(conselho)}
          {@render ajuda(`Vale quando a maioria do Conselho Fiscal confirmar (${conselho.maioria} de ${conselho.conselheiros}),`, "como no fechamento do mês. Cada conselheiro confere com o próprio acesso. Se não conferir, devolve à Tesouraria Geral com o motivo.")}
        </div>
        {#if noCartao}{@render cartaoConferir(conselho, noCartao)}
        {:else}<section class="cartao conferir vazio-c"><p class="vazio">Nenhum saldo espera o Conselho Fiscal agora.</p></section>{/if}
      </div>
    {/if}
  {:else if area && listaArea}
    <!-- ===== a área acompanha ===== -->
    {#if celular}
      {@render vendo(area)}
      {#if !seletorAberto}
        <div class="caixas tres">
          {#each numerosCelular(area.numeros) as n (n.rotulo)}<section class="cx"><span class="rot">{n.rotulo}</span><strong>{n.valor}</strong></section>{/each}
        </div>
        <section class="cartao lista" aria-label="As congregações da área">
          {#each listaArea.vistas as x (x.id)}
            <div class="lin-cel"><span class="oq"><span class="t">{x.nome}</span><span class="s">{subDaLinhaArea(x)}</span></span>
              {#if x.valor !== null}<span class="val" class:verm={x.valor < 0}>{saldoTexto(x.valor)}</span>{/if}</div>
          {:else}<p class="vazio">Nenhuma congregação.</p>{/each}
          {#if listaArea.resto}<p class="resto">{restoDaArea(listaArea.resto, area.area)}</p>{/if}
        </section>
      {/if}
    {:else}
      <header class="cab-pag">
        <div class="textos"><h1>Saldos de abertura{area.area ? `: ${area.area}` : ""}</h1><p>{subDoTituloAbertura({ nivel: "area", hoje, hora: "", saldoEm })}</p></div>
        {@render vendo(area)}
      </header>
      <div class="numeros">
        {#each area.numeros as n (n.rotulo)}<section class="numero" aria-label={n.rotulo}><span class="rot">{n.rotulo}</span><strong>{n.valor}</strong><span class="sub">{n.sub}</span></section>{/each}
      </div>
      <section class="cartao tabela" aria-label="As congregações da área">
        <div class="fila cab" role="row"><span>Congregação</span><span>No sistema</span><span>Saldo de abertura</span><span>Situação</span></div>
        {#each listaArea.vistas as x (x.id)}
          <div class="fila" role="row">
            <span class="t">{x.nome}</span><span>{x.noSistema}</span>
            <span class="val" class:verm={x.valor !== null && x.valor < 0} class:sem={x.valor === null}>{valorTexto(x.valor)}</span>
            <span>{@render etiqueta(x.etiqueta, x.tom)}</span>
          </div>
        {:else}<p class="vazio">Nenhuma congregação na área.</p>{/each}
      </section>
      {#if listaArea.resto}<p class="resto fora">{restoDaArea(listaArea.resto, area.area)}</p>{/if}
      {@render ajuda("A área acompanha.", `Quem lança o saldo de abertura é a Tesouraria Geral, com o comprovante; o Conselho Fiscal confere e confirma. O negativo${negativoDaArea ? `, como o de ${negativoDaArea.nome},` : ""} fica em vermelho.`)}
    {/if}
  {/if}
</div>

<style>
  button { font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
  .aberturas { display: flex; flex-direction: column; gap: 12px; }
  .aberturas.cel { gap: 10px; }
  .cab-pag { display: flex; align-items: center; gap: 14px; }
  .textos { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
  h1 { font-size: 22px; font-weight: 700; color: var(--sv-titulo); line-height: 1.25; }
  .textos p { font-size: 13.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  .pilha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .cartao { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; overflow: hidden; min-width: 0; }
  .vazio { padding: 14px; font-size: 13px; color: var(--sv-suave); }
  .dois { display: grid; gap: 14px; align-items: start; }
  .dois.ab { grid-template-columns: 1.3fr 1fr; }
  .dois.ab.um { grid-template-columns: 1fr; }
  .dois.cs { grid-template-columns: 1fr 1.2fr; }
  .cel .dois { display: flex; flex-direction: column; gap: 10px; }
  .so-leitor { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  /* os 3 passos */
  .passos { list-style: none; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 0; padding: 0; }
  .passo { display: flex; align-items: center; gap: 10px; padding: 7px 12px; border-radius: 10px; border: 1px solid var(--sv-borda); background: var(--sv-sup); min-width: 0; }
  .passo.agora { background: #FFF4D1; border-color: #FFB800; }
  :global(html[data-tema="escuro"]) .passo.agora { background: #3A2E0B; }
  .passo .tx { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
  .passo strong { font-size: 13px; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .passo .tx span { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .passos-cel { display: flex; flex-direction: column; gap: 6px; }
  .passos-cel ol { list-style: none; display: flex; align-items: center; margin: 0; padding: 0; }
  .passos-cel li { display: flex; }
  .passos-cel .traco { flex: 1; height: 2px; background: var(--sv-campo-borda); margin: 0 4px; }
  .passos-cel .traco.feito { background: #166534; }
  .passos-cel p { font-size: 13px; color: var(--sv-texto); line-height: 1.35; }
  .passos-cel p strong { color: var(--sv-titulo); }
  /* as listas */
  .l-cab { display: flex; align-items: baseline; gap: 8px; padding: 11px 14px 8px; }
  .l-cab h2 { flex: 1; }
  .l-cab span { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; }
  .lin-centro { display: grid; grid-template-columns: minmax(0, 1fr) 118px 190px; gap: 12px; align-items: center; min-height: 53px; padding: 6px 14px; border-top: 1px solid var(--sv-linha); }
  .lin-centro.lancando { background: var(--sv-mod-fundo); box-shadow: inset 3px 0 0 var(--sv-mod); }
  .oq { min-width: 0; line-height: 1.25; display: flex; flex-direction: column; }
  .oq .t { font-size: 14px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .oq .s { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .com-ic { display: flex; align-items: center; gap: 4px; }
  .com-ic :global(svg) { flex: none; }
  .corta { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .val { font-weight: 700; font-variant-numeric: tabular-nums; color: var(--sv-titulo); white-space: nowrap; text-align: right; }
  .val.sem { color: var(--sv-suave); font-weight: 400; }
  .verm { color: #B91C1C !important; }
  :global(html[data-tema="escuro"]) .verm { color: #FCA5A5 !important; }
  .sit { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; }
  .det { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .resto { padding: 9px 14px 10px; border-top: 1px solid var(--sv-linha); font-size: 12.5px; color: var(--sv-suave); }
  .resto.fora { border: 0; padding: 0 4px; }
  .lin-cel { display: flex; align-items: center; gap: 10px; min-height: 53px; padding: 0 13px; border-top: 1px solid var(--sv-linha); }
  .lin-cel:first-of-type, .l-cab + .lin-cel { border-top: 0; }
  .lin-cel .val { font-size: 14.5px; }
  .lin-cel .oq { flex: 1; }
  /* a linha de baixo quebra em vez de cortar ("começou em 11/01 · Conselho Fiscal: 1 de 3" a 360 px) */
  .lin-cel .oq .s { white-space: normal; }
  .lin-cel { padding-block: 6px; }
  .lin-cel .s.verde { color: #166534; }
  .lin-cel .s.ouro { color: #8A5A00; }
  .lin-cel .s.verm { color: #B91C1C; }
  .lin-conf { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 6px 14px; border: 0; border-top: 1px solid var(--sv-linha); background: transparent; text-align: left; }
  .lin-conf:not(.fixa):hover { background: var(--sv-fundo); }
  .lin-conf.sel { background: var(--sv-mod-fundo); box-shadow: inset 3px 0 0 var(--sv-mod); }
  .lin-conf:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: -2px; }
  .lin-conf .oq { flex: 1; }
  .quem { font-size: 12px; font-weight: 700; color: #8A5A00; }
  .quem.verde { color: #166534; }
  :global(html[data-tema="escuro"]) .quem { color: #FCD34D; }
  :global(html[data-tema="escuro"]) .quem.verde { color: #86EFAC; }
  /* as etiquetas */
  .etiqueta { height: 24px; padding: 0 9px; border-radius: 12px; display: inline-flex; align-items: center; font-size: 12px; font-weight: 700; white-space: nowrap; }
  .etiqueta.verde { background: #DCFCE7; color: #166534; }
  .etiqueta.ouro { background: #FFF4D1; color: #8A5A00; }
  .etiqueta.verm { background: #FEE2E2; color: #B91C1C; }
  .etiqueta.cinza { background: var(--sv-sup); border: 1px solid var(--sv-borda); color: var(--sv-texto); }
  .etiqueta.azul { background: #E8EEFF; color: #1D4ED8; }
  .grande-p { height: 28px; font-size: 12.5px; }
  /* o formulário */
  .form { padding: 12px 16px; display: flex; flex-direction: column; gap: 9px; overflow: visible; }
  .f-cab { display: flex; align-items: center; gap: 8px; }
  .f-cab h2 { flex: 1; }
  .campo { display: flex; flex-direction: column; gap: 5px; }
  .rotulo { font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .obrig { color: #B91C1C; }
  select, .valor, textarea { border: 1px solid var(--sv-campo-borda); background: var(--sv-campo); border-radius: 10px; font: inherit; font-size: 14px; color: var(--sv-titulo); }
  select { height: 40px; padding: 0 10px; }
  .valor { display: flex; align-items: center; gap: 6px; height: 40px; padding: 0 12px; }
  .valor input { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; color: inherit; outline: none; }
  .valor span { color: var(--sv-suave); }
  textarea { padding: 8px 10px; resize: vertical; }
  select:focus-visible, .valor:focus-within, textarea:focus-visible { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); outline: none; }
  .pilulas { display: flex; gap: 8px; flex-wrap: wrap; }
  .pilulas button { height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13px; font-weight: 600; }
  .pilulas button.marcada { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  :global(html[data-tema="escuro"]) .pilulas button.marcada { background: #FFC933; border-color: #FFC933; color: #0A2342; }
  .nota-campo { font-size: 12px; color: var(--sv-suave); }
  /* issue #86: o formulário do grupo (cada um: o nome, o valor e tinha/devia) e o que cada um tinha, no cartão do Conselho Fiscal */
  .grupo, .itens { list-style: none; margin: 0; padding: 0; }
  .g-lin { display: grid; grid-template-columns: minmax(0, 1fr) 130px auto; gap: 8px; align-items: center; min-height: 46px; border-top: 1px solid var(--sv-linha); }
  .g-lin:first-child { border-top: 0; }
  .cel .g-lin { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "oq oq" "v s"; row-gap: 4px; padding: 6px 0; }
  .cel .g-lin .oq { grid-area: oq; }
  .cel .g-lin .valor { grid-area: v; }
  .cel .g-lin .mini { grid-area: s; }
  /* o valor de cada um cabe inteiro ("12.800,00"): o R$ menor e a folga curta */
  .valor.peq-v { height: 34px; padding: 0 7px; gap: 3px; }
  .valor.peq-v span { font-size: 12.5px; }
  .valor.peq-v input { font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; text-align: right; }
  .pilulas.mini { gap: 4px; flex-wrap: nowrap; }
  .pilulas.mini button { height: 28px; padding: 0 8px; font-size: 12px; }
  .soma { font-size: 13px; font-weight: 700; color: var(--sv-titulo); text-align: right; }
  .itens { margin: 6px 0 2px; border: 1px solid var(--sv-borda); border-radius: 12px; padding: 2px 12px; }
  .itens li { display: flex; align-items: center; gap: 10px; min-height: 34px; border-top: 1px solid var(--sv-linha); font-size: 13px; }
  .itens li:first-child { border-top: 0; }
  .itens .t { flex: 1; min-width: 0; color: var(--sv-texto); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .arquivo { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-campo);
    font-size: 14px; color: var(--sv-titulo); cursor: pointer; }
  .arquivo:focus-within { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  .arquivo :global(svg) { color: var(--sv-suave); flex: none; }
  .arquivo .nome { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .arquivo .nome.vazio { color: var(--sv-suave); }
  .escondido { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
  .erro { font-size: 13px; color: #B91C1C; }
  .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.45; }
  /* o botão dourado: só o botão (a etiqueta "ouro" e o texto dourado do celular usam o mesmo nome e não podem pegar a altura nem o espaço dele) */
  button.ouro { height: 44px; padding: 0 16px; border: 0; border-radius: 10px; background: #FFB800; color: #0A2342; font-size: 14px; font-weight: 700; display: flex;
    align-items: center; justify-content: center; gap: 8px; }
  button.ouro.largo { width: 100%; height: 48px; font-size: 15px; }
  button.ouro[disabled], .contorno[disabled] { opacity: .6; cursor: default; }
  .contorno { height: 44px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 14px;
    font-weight: 700; display: flex; align-items: center; justify-content: center; gap: 6px; }
  .contorno.verm-b { color: #B91C1C; border-color: #FCA5A5; }
  button.ouro:focus-visible, .contorno:focus-visible, .pilulas button:focus-visible, .link:focus-visible { outline: 2px solid var(--fin-forte); outline-offset: 2px; }
  /* o cartão do Conselho Fiscal */
  .conferir { padding: 12px 16px; display: flex; flex-direction: column; gap: 4px; }
  .c-cab { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
  .c-cab h2 { flex: 1; font-size: 16px; }
  .peq { font-size: 12.5px; color: var(--sv-suave); }
  .grande { font-size: 26px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; line-height: 1.15; }
  .doc { display: flex; align-items: center; gap: 8px; margin: 8px 0 6px; padding: 10px 12px; border: 1px solid var(--sv-borda); border-radius: 12px; box-shadow: 0 6px 18px rgba(10, 35, 66, .08); }
  .d-ic { width: 26px; height: 26px; border-radius: 7px; background: #E8EEFF; color: #1D4ED8; display: flex; align-items: center; justify-content: center; flex: none; }
  .d-nome { flex: 1; min-width: 0; font-size: 13px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .d-tipo { font-size: 11px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); border-radius: 6px; padding: 2px 6px; }
  .link { border: 0; background: transparent; color: var(--sv-link); font-size: 13px; font-weight: 700; padding: 4px 2px; white-space: nowrap; }
  .votos { list-style: none; margin: 0 0 6px; padding: 0; }
  .votos li { display: flex; align-items: center; gap: 10px; min-height: 46px; border-top: 1px solid var(--sv-linha); }
  .votos li:first-child { border-top: 0; }
  .votos .oq { flex: 1; }
  .av { width: 28px; height: 28px; border-radius: 50%; flex: none; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 800; }
  .av.sim { background: #166534; color: #FFFFFF; }
  .av.nao { background: #B91C1C; color: #FFFFFF; }
  .av.voce { background: #FFB800; color: #0A2342; }
  .av.falta { border: 1.5px dashed var(--sv-campo-borda); color: var(--sv-suave); }
  .v-tx { font-size: 13px; font-weight: 700; white-space: nowrap; }
  .v-tx.sim { color: #166534; }
  .v-tx.nao { color: #B91C1C; }
  .v-tx.voce { color: #8A5A00; }
  .v-tx.falta { color: var(--sv-suave); }
  .botoes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .cel .botoes { grid-template-columns: 1fr; }
  .vazio-c { min-height: 120px; display: flex; align-items: center; justify-content: center; }
  /* a área */
  .numeros { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
  .numero { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 10px 14px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }
  .numero .rot { font-size: 12.5px; color: var(--sv-suave); }
  .numero strong { font-size: 19px; font-weight: 800; color: var(--sv-titulo); }
  .numero .sub { font-size: 12px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fila { display: grid; grid-template-columns: minmax(150px, 1.3fr) minmax(0, 1fr) 150px 190px; gap: 12px; padding: 0 16px; min-height: 45px; align-items: center;
    border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-texto); }
  .fila .val { text-align: left; }
  .fila.cab { min-height: 38px; border-top: 0; background: var(--sv-fundo); font-size: 12.5px; font-weight: 700; color: var(--sv-suave); }
  .fila .t { font-weight: 700; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .caixas { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  /* os 3 números da área no celular: o primeiro na largura inteira, os outros 2 lado a lado (como nos saldos) */
  .caixas.tres .cx:first-child { grid-column: 1 / -1; }
  .cx { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 9px 12px; display: flex; flex-direction: column; gap: 2px; }
  .cx .rot { font-size: 12.5px; color: var(--sv-suave); }
  .cx strong { font-size: 19px; font-weight: 800; color: var(--sv-titulo); }
  .aviso-info { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; font-size: 13px; line-height: 1.4; color: var(--sv-texto);
    background: var(--sv-info-fundo); border: 1px solid var(--sv-info-borda); }
  .aviso-info :global(svg) { color: var(--sv-link); flex: none; margin-top: 1px; }
  .aviso-info strong { color: var(--sv-titulo); }
</style>
