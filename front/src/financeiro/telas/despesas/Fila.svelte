<!-- A fila da Tesouraria Geral (rodada 38, "r38-fila", versão única): as abas (para aceitar, para pagar ou repor, no Presidente, feitas), os 4
     números, a lista à esquerda e, à direita, a despesa aberta: aceitar marcando comum ou fixa (ou não aceitar, com o motivo), pagar (a Geral paga:
     a data, de onde e o comprovante) ou repor (a congregação já pagou: Pix ou em espécie), sempre a conta inteira, do caixa da congregação. Acima do
     valor do Presidente, a despesa aceita vai a ele: na tela dele, "Despesas para você autorizar" (autorizar com a confirmação de quem é, ou não
     autorizar, com o motivo). No celular, as pílulas, a lista e a despesa aberta sozinha. Quem só vê o Financeiro lê, sem os botões; se cadastra as despesas de
     uma congregação, o botão "As despesas de Vila Nova" abre a tela dela (telas/Despesas.svelte). -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha, type Resultado } from "../../../comum/api";
  import Estado from "../../../comum/Estado.svelte";
  import Icone from "../../../comum/Icone.svelte";
  import { porNumero } from "../../../comum/ordem";
  import { ponte } from "../../../comum/ponte";
  import type { Comprovante } from "../../caixa";
  import { diaBrasilia } from "../../../comum/formato";
  import { hojeBrasilia } from "../../blocos";
  import { barra, soVeOFinanceiro } from "../../estado.svelte";
  import { diaComSemana, emReais } from "../../lancamentos";
  import { dm } from "../../saldos";
  import { aceitar, autorizar, iconeDoTipo, lerArquivoDaDespesa, lerFila, naoAceitar, naoAutorizar, negTexto, pagar, quandoTexto, verDespesa,
    type Despesa, type DespesaInteira, type Fila, type Jeito, type Minhas, type PagoDe } from "../../despesas";
  import Fatos from "./Fatos.svelte";
  import Foto from "./Foto.svelte";
  import Valor from "./Valor.svelte";

  interface Props { celular: boolean; onminhas: (m: Minhas) => void }
  let { celular, onminhas }: Props = $props();

  type Aba = "aceitar" | "pagar" | "presidente" | "feitas";
  const soVe = soVeOFinanceiro();
  const hoje = hojeBrasilia();
  let fila = $state.raw<Fila | null>(null);
  let falha = $state("");
  let aba = $state<Aba>("aceitar");
  let aberta = $state.raw<Despesa | null>(null);
  let inteira = $state.raw<DespesaInteira | null>(null);
  let jeito = $state<Jeito>("COMUM");
  let recusando = $state(false);
  let motivo = $state("");
  let dia = $state(hoje);
  let de = $state<PagoDe>("CONTA_GERAL");
  let comprovante = $state.raw<Comprovante | null>(null);
  /** a nota que faltava, anexada pela Geral no pagamento (#354) */
  let notaQueFaltava = $state.raw<Comprovante | null>(null);
  let erro = $state("");
  let gravando = $state(false);
  let pedido = 0;

  const ehPresidente = $derived(!!fila?.ehPresidente);
  const limite = $derived(fila?.limite ?? null);
  // "Todas" (a ordem do servidor) ou "Por área" (as da mesma área juntas), como no relatório do sistema
  let ordem = $state<"todas" | "area">("todas");
  const porArea = (l: readonly Despesa[]): readonly Despesa[] =>
    l.map((d, i) => ({ d, i })).sort((a, b) => porNumero({ nome: a.d.area ?? "" }, { nome: b.d.area ?? "" }) || a.i - b.i).map((x) => x.d);
  const listaDaAba = $derived<readonly Despesa[]>(!fila ? [] : aba === "aceitar" ? (ordem === "area" ? porArea(fila.aceitar) : fila.aceitar) : aba === "pagar" ? fila.pagar
    : aba === "presidente" ? fila.presidente : fila.feitas);
  /** as que esperam a Tesouraria Geral há mais de 1 dia (o "2 há mais de 1 dia" do desenho), pelo dia de Brasília */
  const atrasadas = $derived(fila ? fila.aceitar.filter((d) => {
    const dia = diaBrasilia(d.criadoEm);
    return dia !== "" && (Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${dia}T12:00:00Z`)) / 864e5 > 1;
  }).length : 0);
  const semNota = $derived(fila ? [...fila.aceitar, ...fila.presidente, ...fila.pagar].filter((d) => d.faltaNota).length : 0);
  const esperaCaixa = $derived(fila ? fila.pagar.filter((d) => d.podePagar === false).length : 0);
  const autorizadas = $derived(fila ? fila.feitas.filter((d) => d.peloPresidente) : []);

  $effect(() => {
    barra.tituloCelular = "Despesas";
    // no celular, a aberta fica abaixo das pílulas, com "‹ 7 para aceitar" para voltar (o desenho); o Presidente, sem pílulas, volta pela barra
    barra.passo = celular && aberta && ehPresidente ? { rotulo: `${aberta.congregacao} · ${aberta.tipo}`, voltar: () => fechar() } : null;
  });

  async function carregar(manter = false): Promise<void> {
    const n = ++pedido;
    const r = await lerFila();
    if (n !== pedido) return;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    fila = r.dados;
    if (r.dados.ehPresidente && !manter) aba = "presidente";
    const lista = aba === "aceitar" ? r.dados.aceitar : aba === "pagar" ? r.dados.pagar : aba === "presidente" ? r.dados.presidente : r.dados.feitas;
    if (!celular && (!aberta || !lista.some((d) => d.id === aberta?.id))) abrir(lista[0] ?? null);
  }
  $effect(() => { untrack(() => void carregar()); });

  function abrir(d: Despesa | null): void {
    aberta = d;
    inteira = null;
    recusando = false;
    motivo = "";
    erro = "";
    comprovante = null;
    notaQueFaltava = null;
    dia = hoje;
    de = "CONTA_GERAL";
    jeito = "COMUM";
    if (!d) return;
    const id = d.id;
    void verDespesa(id).then((r) => { if (r.ok && aberta?.id === id) inteira = r.dados.despesa; });
  }
  function fechar(): void { aberta = null; inteira = null; }
  function trocarAba(a: Aba): void {
    aba = a;
    const lista = !fila ? [] : a === "aceitar" ? fila.aceitar : a === "pagar" ? fila.pagar : a === "presidente" ? fila.presidente : fila.feitas;
    abrir(celular ? null : (lista[0] ?? null));
  }
  async function ato(fazer: () => Promise<Resultado<{ mensagem: string }>>): Promise<void> {
    if (gravando) return;
    gravando = true;
    erro = "";
    const r = await fazer();
    gravando = false;
    if (!r.ok) {
      // a congregação anexou a nota (ou outra pessoa pagou) no mesmo instante (#354): a despesa é lida de novo, com a nota para conferir
      if (r.status === 409 && notaQueFaltava) {
        const id = aberta?.id;
        await carregar(true);
        const d = fila?.pagar.find((x) => x.id === id);
        abrir(d ?? (celular ? null : (fila?.pagar[0] ?? null)));
        if (!d) { avisarFalha(r); return; }
      }
      erro = r.mensagem;
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    aberta = null;
    await carregar(true);
  }
  async function verArquivo(qual: "nota" | "comprovante"): Promise<void> {
    if (!aberta) return;
    const r = await lerArquivoDaDespesa(aberta.id, qual);
    if (!r.ok) { avisarFalha(r); return; }
    window.open(r.dados.url, "_blank", "noopener");
  }
  /** as abas (no celular, as pílulas, sem as feitas): [a aba, o rótulo, quantas] */
  function itensDasAbas(): readonly (readonly [Aba, string, number | null])[] {
    const l: (readonly [Aba, string, number | null])[] = [["aceitar", celular ? "Aceitar" : "Para aceitar", fila?.aceitar.length ?? 0],
      ["pagar", celular ? "Pagar" : "Para pagar ou repor", fila?.pagar.length ?? 0], ["presidente", celular ? "Presidente" : "No Presidente", fila?.presidente.length ?? 0]];
    if (!celular) l.push(["feitas", "Feitas", null]);
    return l;
  }
  const quemPagaTexto = (d: Despesa): string => (d.quemPaga === "GERAL" ? "a Geral paga" : celular ? "já pagou" : "já pagou, pede a reposição");
  function subDaLinha(d: Despesa): string {
    if (aba === "pagar") {
      if (d.podePagar === false) return `${d.detalhe} · caixa ${d.caixa !== undefined && d.caixa < 0 ? "negativo" : "zerado"}: espera entrar`;
      return `${d.detalhe} · ${d.quemPaga === "GERAL" ? `pagar · vence ${dm(d.dia)}` : "repor"}`;
    }
    if (aba === "feitas") return `${d.detalhe} · ${d.situacaoTexto}${d.pagoDia ? ` · ${dm(d.pagoDia)}` : ""}`;
    // as que esperam o Presidente: o detalhe, a área e o dia (o desenho, sem quem paga)
    if (aba === "presidente" || ehPresidente) return celular ? `${d.detalhe} · ${d.area ?? "sem área"}` : `${d.detalhe} · ${d.area ?? "sem área"} · ${quandoTexto(d.criadoEm)}`;
    return celular ? `${d.detalhe} · ${quemPagaTexto(d)}` : `${d.detalhe} · ${d.area ?? "sem área"} · ${quemPagaTexto(d)} · ${quandoTexto(d.criadoEm)}`;
  }
</script>

{#snippet asMinhas()}
  {@const m = fila?.minhas}
  {#if m?.congregacoes.length}<button type="button" class="linha-bt" onclick={() => onminhas(m)}><Icone nome="casa" tam={17} traco={2} />{m.pelaArea || m.congregacoes.length > 1 ? "As despesas das suas congregações" : `As despesas de ${m.congregacoes[0]?.nome}`}</button>{/if}
{/snippet}

{#snippet arquivo(qual: "nota" | "comprovante", nome: string)}
  <button type="button" class="link arquivo-link" onclick={() => void verArquivo(qual)}>{nome}</button>
{/snippet}

{#snippet linha(d: Despesa)}
  <button type="button" class="pes" class:sel={!celular && aberta?.id === d.id} style:min-height="{celular ? 48 : 47}px" onclick={() => abrir(d)}>
    <span class="ic" class:verm={d.faltaNota || d.podePagar === false}><Icone nome={iconeDoTipo(d.tipo)} tam={17} traco={2} /></span>
    <span class="t"><strong>{d.congregacao} · {d.tipo}</strong><span>{subDaLinha(d)}</span></span>
    <span class="dir">
      {#if d.faltaNota}<span class="etq verm"><Icone nome="camera" tam={12} traco={2.4} />falta a nota</span>{/if}
      {#if aba === "pagar" && d.podePagar === false}<span class="etq verm">caixa {d.caixa !== undefined && d.caixa < 0 ? "negativo" : "zerado"}</span>
      {:else if aba === "pagar" && !celular && d.jeito}<span class="jeito">{d.jeito === "FIXA" ? "fixa" : "comum"}</span>{/if}
      {#if aba === "aceitar" && d.vaiAoPresidente}<span class="etq roxo">Presidente</span>{/if}
      <Valor c={d.valor} />
    </span>
  </button>
{/snippet}

{#snippet listaCartao(titulo: string, contagem: string)}
  <section class="car" aria-label={titulo}>
    <div class="car-topo"><h2>{titulo}</h2>
      {#if aba === "aceitar" && !celular}
        <div class="chips" role="radiogroup" aria-label="A ordem da lista">
          <button type="button" role="radio" class="chip" class:marcado={ordem === "todas"} aria-checked={ordem === "todas"} onclick={() => (ordem = "todas")}>Todas{#if ordem === "todas"}<Icone nome="fechar" tam={13} traco={2.6} />{/if}</button>
          <button type="button" role="radio" class="chip" class:marcado={ordem === "area"} aria-checked={ordem === "area"} onclick={() => (ordem = "area")}>Por área{#if ordem === "area"}<Icone nome="fechar" tam={13} traco={2.6} />{/if}</button>
        </div>
      {:else if contagem}<span class="etq {aba === 'presidente' ? 'roxo' : 'azul'}">{contagem}</span>{/if}</div>
    {#each listaDaAba as d (d.id)}{@render linha(d)}{:else}<p class="vazio">{aba === "aceitar" ? "Nenhuma despesa esperando a Tesouraria Geral." : aba === "pagar" ? "Nenhuma aceita esperando o pagamento." : aba === "presidente" ? "Nenhuma no Presidente." : "Nenhuma feita neste ano."}</p>{/each}
  </section>
{/snippet}

{#snippet comoFicaCaixa(d: Despesa, caixa: number, aceitando = false)}
  {@const depois = caixa - d.valor}
  {#if caixa <= 0}
    <div class="dest verm"><Icone nome="alerta" tam={17} traco={2.2} /><div><strong>O caixa de {d.congregacao} está {caixa < 0 ? `em ${negTexto(caixa)}` : "zerado"}.</strong> Como comum, a despesa espera entrar dinheiro no caixa: a Geral não {d.quemPaga === "GERAL" ? "paga" : "repõe"} agora.</div></div>
  {:else if depois < 0}
    <div class="dest ouro"><Icone nome="alerta" tam={17} traco={2.2} /><div><strong>O caixa de {d.congregacao} tem {emReais(caixa)}{celular ? "." : ": não cobre tudo, mas tem saldo."}</strong> {celular ? "Tem saldo: a" : "A"} Geral {d.quemPaga === "GERAL" ? "paga" : "repõe"} os {emReais(d.valor)} inteiros e o caixa fica em <strong>{negTexto(depois)}</strong>, a recompor{celular ? "." : " com o que entrar."}{#if aceitando && !celular}{" Com o caixa zerado, a despesa esperaria entrar dinheiro."}{/if}</div></div>
  {:else}
    <div class="dest verde"><Icone nome="check" tam={17} traco={2.2} /><div><strong>O caixa de {d.congregacao} tem {emReais(caixa)}: cobre.</strong> Fica em {negTexto(depois)}.</div></div>
  {/if}
{/snippet}

{#snippet cartaoAceitar(d: Despesa)}
  <section class="car" aria-label="{d.congregacao} · {d.tipo}">
    <div class="car-topo"><h2>{d.congregacao} · {d.tipo}</h2><span class="etq azul">{d.quemPaga === "GERAL" ? "a Geral paga" : "já pagou"}</span></div>
    <div class="corpo">
      <Valor c={d.valor} tam={celular ? 22 : 24} />
      <Fatos {celular} linhas={[["O detalhe", d.detalhe], [d.quemPaga === "GERAL" ? "Vence em" : "Pago em", d.dia.split("-").reverse().join("/")],
        ["Cadastrada", inteira ? `${quandoTexto(inteira.cadastrada.em, !celular)}${inteira.cadastrada.por ? `, ${inteira.cadastrada.por}` : ""}${d.pelaArea ? " (pela área)" : ""}` : quandoTexto(d.criadoEm)]]} />
      {#if inteira?.nota}<div class="fato-arq" class:cel={celular}><span>{d.quemPaga === "GERAL" ? "O boleto" : "A nota"}</span>{@render arquivo("nota", inteira.nota.arquivo)}</div>
      {:else if d.faltaNota}<span class="nota">Sem a nota ainda: pode aceitar. {jeito === "FIXA" ? "A da fixa vem até o fechamento." : "Para pagar, a nota é obrigatória."}</span>{/if}
      {#if !soVe}
        {#if recusando}
          <label class="campo"><span class="rot">Por que não aceita<span class="obrig">*</span></span>
            <input type="text" value={motivo} maxlength="300" oninput={(e) => (motivo = (e.currentTarget as HTMLInputElement).value)} /></label>
          {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
          <div class="bts"><button type="button" class="verm-bt" style:flex="1.5" disabled={gravando} onclick={() => void ato(() => naoAceitar(d.id, motivo))}><Icone nome="fechar" tam={17} traco={2.2} />Não aceitar</button>
            <button type="button" class="linha-bt" style:flex="1" onclick={() => (recusando = false)}><Icone nome="voltar" tam={17} traco={2} />Voltar</button></div>
        {:else}
          <div class="campo"><span class="rot">Como entra<span class="obrig">*</span>{#if !celular}<span class="nt">&nbsp;· a Geral decide</span>{/if}</span>
            <div class="escolha" role="radiogroup" aria-label="Como entra">
              <button type="button" role="radio" aria-checked={jeito === "COMUM"} onclick={() => (jeito = "COMUM")}><span class="bola"></span><span class="t"><strong>Comum</strong>{#if !celular}<span>sai do caixa de {d.congregacao}</span>{/if}</span></button>
              <button type="button" role="radio" aria-checked={jeito === "FIXA"} onclick={() => (jeito = "FIXA")}><span class="bola"></span><span class="t"><strong>Fixa</strong>{#if !celular}<span>sai antes de dividir os 60% e os 40%, como o aluguel</span>{/if}</span></button>
            </div>
          </div>
          {#if jeito === "COMUM" && d.caixa !== undefined}{@render comoFicaCaixa(d, d.caixa, true)}{/if}
          {#if d.vaiAoPresidente}<div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>Acima de {limite !== null ? emReais(limite) : "o valor do Presidente"}: aceita, vai ao Presidente autorizar.</p></div>{/if}
          {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
          <div class="bts"><button type="button" class="bt-ouro" style:flex="1.5" disabled={gravando} onclick={() => void ato(() => aceitar(d.id, jeito))}><Icone nome="check" tam={18} traco={2.2} />Aceitar</button>
            <button type="button" class="verm-bt" style:flex="1" onclick={() => { recusando = true; erro = ""; }}><Icone nome="fechar" tam={17} traco={2.2} />Não aceitar</button></div>
          {#if !celular}<span class="nota">Não aceitar pede o motivo, e a congregação vê.</span>{/if}
        {/if}
      {/if}
    </div>
  </section>
{/snippet}

{#snippet cartaoPagar(d: Despesa)}
  {@const repor = d.quemPaga === "CONGREGACAO"}
  {@const caixa = d.caixa ?? 0}
  {@const fixa = d.jeito === "FIXA"}
  {@const semNotaNaoPaga = !fixa && d.faltaNota}
  <section class="car" aria-label="{repor ? 'Repor' : 'Pagar'}: {d.congregacao} · {d.tipo}">
    <div class="car-topo"><h2>{repor ? "Repor" : "Pagar"}{celular ? " · " : ": "}{d.congregacao}{celular && repor ? "" : ` · ${d.tipo}`}</h2>
      <span class="jeito">{fixa ? "fixa" : "comum"}</span>{#if !repor}<span class="etq ouro">vence {dm(d.dia)}</span>{/if}</div>
    <div class="corpo">
      {#if fixa}
        <div class="lin soma"><span class="r">{repor ? `${d.congregacao} pagou em ${dm(d.dia)}` : `A conta de ${d.tipo.toLowerCase()}`}</span><span class="v">{emReais(d.valor)}</span></div>
        <span class="nota">Fixa: sai do próximo repasse de {d.congregacao}, antes de dividir os 60% da Geral e os 40% da congregação.</span>
      {:else}
        <div class="lin soma"><span class="r">{repor ? `${d.congregacao} pagou em ${dm(d.dia)}` : `A conta de ${d.tipo.toLowerCase()}`}</span><span class="v">{emReais(d.valor)}</span></div>
        <div class="lin"><span class="r">{celular ? `Sai do caixa (tinha ${negTexto(caixa)})` : repor ? `A Geral repõe, do caixa (tinha ${negTexto(caixa)})` : `Sai do caixa de ${d.congregacao} (tinha ${negTexto(caixa)})`}</span><span class="v">− {emReais(d.valor)}</span></div>
        <div class="lin" class:falta={caixa - d.valor < 0} class:soma={caixa - d.valor >= 0}><span class="r">{caixa - d.valor < 0 ? "O caixa fica em (a recompor)" : "O caixa fica em"}</span><span class="v">{negTexto(caixa - d.valor)}</span></div>
        {#if d.podePagar === false || (!celular && repor)}{@render comoFicaCaixa(d, caixa)}{/if}
      {/if}
      {#if !soVe && d.autorizeiEu}
        <span class="nota">Você autorizou esta despesa: outra pessoa da Tesouraria Geral anota {repor ? "a reposição" : "o pagamento"}.</span>
      {:else if !soVe && d.podePagar !== false}
        {#if semNotaNaoPaga}
          {#if !notaQueFaltava}<div class="dest verm"><Icone nome="camera" tam={17} traco={2.2} /><div><strong>Falta a nota.</strong> O dinheiro sai do caixa da igreja: sem a nota, a Geral não {repor ? "repõe" : "paga"}. {d.congregacao} anexa em Saídas, ou anexe aqui a que você recebeu.</div></div>{/if}
          <Foto rotulo={repor ? "A nota" : "O boleto ou a nota"} arquivo={notaQueFaltava} onarquivo={(a) => (notaQueFaltava = a)} onerro={(m) => (erro = m)} />
        {/if}
        {#if repor}
          <div class="campo"><span class="rot">Como repõe<span class="obrig">*</span></span>
            <div class="escolha" role="radiogroup" aria-label="Como repõe">
              <button type="button" role="radio" aria-checked={de === "CONTA_GERAL"} onclick={() => (de = "CONTA_GERAL")}><span class="bola"></span><span class="t"><strong>Pix</strong>{#if !celular}<span>a Geral manda o Pix</span>{/if}</span></button>
              <button type="button" role="radio" aria-checked={de === "ESPECIE"} onclick={() => (de = "ESPECIE")}><span class="bola"></span><span class="t"><strong>Em espécie</strong>{#if !celular}<span>entregue na Tesouraria Geral</span>{/if}</span></button>
            </div>
          </div>
        {:else}
          <div class="grade">
            <label class="campo"><span class="rot">Pago em<span class="obrig">*</span></span><input type="date" value={dia} max={hoje} oninput={(e) => (dia = (e.currentTarget as HTMLInputElement).value)} /></label>
            <label class="campo"><span class="rot">De onde<span class="obrig">*</span></span>
              <select value={de} onchange={(e) => (de = (e.currentTarget as HTMLSelectElement).value as PagoDe)}><option value="CONTA_GERAL">{celular ? "Conta geral" : "Conta geral (Cora)"}</option><option value="ESPECIE">Em espécie (caixa único)</option></select></label>
          </div>
        {/if}
        <Foto rotulo={repor ? "O comprovante da reposição" : "O comprovante do pagamento"} arquivo={comprovante} onarquivo={(a) => (comprovante = a)} onerro={(m) => (erro = m)} />
        {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
        <button type="button" class="bt-ouro" disabled={gravando || (semNotaNaoPaga && !notaQueFaltava)} aria-busy={gravando} onclick={() => void ato(() => pagar(d.id, repor ? hoje : dia, de, comprovante, notaQueFaltava))}><Icone nome={semNotaNaoPaga && !notaQueFaltava ? "cadeado" : "check"} tam={18} traco={2.2} />{repor ? `Anotar a reposição de ${emReais(d.valor)}` : "Anotar o pagamento"}</button>
        {#if !repor && !fixa && caixa - d.valor < 0}<span class="nota">{celular ? `${d.congregacao} vê o caixa em ${negTexto(caixa - d.valor)}.` : `Ao anotar, o caixa de ${d.congregacao} fica em ${negTexto(caixa - d.valor)} e se recompõe com o que entrar: uma contribuição extra ou as entradas do mês seguinte.`}</span>{/if}
      {/if}
    </div>
  </section>
{/snippet}

{#snippet cartaoPresidente(d: Despesa)}
  <section class="car" aria-label="{d.congregacao} · {d.tipo}">
    <div class="car-topo"><h2>{d.congregacao} · {d.tipo}</h2><span class="etq roxo">acima de {limite !== null ? emReais(limite) : "o valor"}</span></div>
    <div class="corpo">
      <Valor c={d.valor} tam={celular ? 22 : 24} />
      <Fatos {celular} linhas={[["O detalhe", d.detalhe],
        ["A Geral", inteira?.decidida ? (celular ? `aceitou como ${d.jeito === "FIXA" ? "fixa" : "comum"}, ${quandoTexto(inteira.decidida.em)}` : `aceitou como ${d.jeito === "FIXA" ? "fixa" : "comum"} em ${quandoTexto(inteira.decidida.em)}${inteira.decidida.por ? ` (${inteira.decidida.por})` : ""}`) : `aceitou como ${d.jeito === "FIXA" ? "fixa" : "comum"}`],
        ["O caixa", d.caixa === undefined ? "—" : celular ? `${negTexto(d.caixa)}${d.caixa >= d.valor ? ": cobre" : ""}` : `${d.congregacao} tem ${negTexto(d.caixa)}${d.caixa >= d.valor ? ": cobre a despesa" : ": não cobre tudo"}`]]} />
      {#if inteira?.nota}<div class="fato-arq" class:cel={celular}><span>O orçamento</span>{@render arquivo("nota", inteira.nota.arquivo)}</div>{/if}
      {#if ehPresidente}
        {#if recusando}
          <label class="campo"><span class="rot">Por que não autoriza<span class="obrig">*</span></span>
            <input type="text" value={motivo} maxlength="300" oninput={(e) => (motivo = (e.currentTarget as HTMLInputElement).value)} /></label>
          {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
          <div class="bts"><button type="button" class="verm-bt" style:flex="1.5" disabled={gravando} onclick={() => void ato(() => naoAutorizar(d.id, motivo))}><Icone nome="fechar" tam={17} traco={2.2} />Não autorizar</button>
            <button type="button" class="linha-bt" style:flex="1" onclick={() => (recusando = false)}><Icone nome="voltar" tam={17} traco={2} />Voltar</button></div>
        {:else}
          {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
          <div class="bts"><button type="button" class="bt-ouro" style:flex="1.5" disabled={gravando} onclick={() => void ato(() => autorizar(d.id))}><Icone nome="chave" tam={18} traco={2.2} />{celular ? "Autorizar" : "Autorizar com a minha senha"}</button>
            <button type="button" class="verm-bt" style:flex="1" onclick={() => { recusando = true; erro = ""; }}><Icone nome="fechar" tam={17} traco={2.2} />Não autorizar</button></div>
          <span class="nota">{celular ? "Não autorizar pede o motivo." : `Não autorizar pede o motivo, e a Geral e ${d.congregacao} veem. Autorizada, a Geral paga.`}</span>
        {/if}
      {:else}
        <span class="nota">Esperando o Presidente: ele autoriza ou não, com o motivo. Autorizada, aparece em “Para pagar ou repor”.</span>
      {/if}
    </div>
  </section>
{/snippet}

{#snippet jaAutorizadas()}
  <section class="car" aria-label="Você autorizou"><div class="car-topo"><h2>{celular ? "Autorizadas" : "Você autorizou"} em {hoje.slice(0, 4)}</h2><span class="etq verde">{autorizadas.length}</span></div>
    {#each autorizadas as d (d.id)}<div class="pes" style:min-height="48px"><span class="ic"><Icone nome={iconeDoTipo(d.tipo)} tam={17} traco={2} /></span><span class="t"><strong>{d.congregacao} · {d.tipo}</strong><span>{d.detalhe}{d.pagoDia ? ` · ${dm(d.pagoDia)}` : ""}</span></span><Valor c={d.valor} /></div>{:else}<p class="vazio">Nenhuma ainda.</p>{/each}</section>
{/snippet}

{#snippet cartaoFeita(d: Despesa)}
  <section class="car" aria-label="{d.congregacao} · {d.tipo}">
    <div class="car-topo"><h2>{d.congregacao} · {d.tipo}</h2><span class="etq {d.situacao === 'PAGA' ? 'verde' : 'verm'}">{d.situacaoTexto}</span></div>
    <div class="corpo">
      <Valor c={d.valor} tam={celular ? 22 : 24} />
      <Fatos {celular} linhas={[["O detalhe", d.detalhe], ...(d.motivo ? [["O motivo", d.motivo] as const] : []), ...(d.pagoDia ? [[d.quemPaga === "GERAL" ? "Paga em" : "Reposta em", dm(d.pagoDia)] as const] : [])]} />
      {#if inteira?.nota}<div class="fato-arq" class:cel={celular}><span>A nota</span>{@render arquivo("nota", inteira.nota.arquivo)}</div>{/if}
      {#if inteira?.comprovante}<div class="fato-arq" class:cel={celular}><span>O comprovante</span>{@render arquivo("comprovante", inteira.comprovante.arquivo)}</div>{/if}
    </div>
  </section>
{/snippet}

{#snippet cartao(d: Despesa)}
  {#if aba === "aceitar"}{@render cartaoAceitar(d)}{:else if aba === "pagar"}{@render cartaoPagar(d)}{:else if aba === "presidente"}{@render cartaoPresidente(d)}{:else}{@render cartaoFeita(d)}{/if}
{/snippet}

{#snippet abas()}
  {@const itens = itensDasAbas()}
  <div class={celular ? "pilulas" : "abas"} role="tablist" aria-label="A fila das despesas">
    {#each itens as x (x[0])}
      <button type="button" role="tab" aria-selected={aba === x[0]} class:on={aba === x[0]} onclick={() => trocarAba(x[0])}>{x[1]}{#if x[2] !== null}<span class="cont">{x[2]}</span>{/if}</button>
    {/each}
  </div>
{/snippet}

{#if falha}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
{:else if !fila}<Estado tipo="carregando" linhas={5} />
{:else if ehPresidente && !celular}
  <header class="cab-pag"><div class="textos"><h1>Despesas para você autorizar</h1><p>acima de {limite !== null ? emReais(limite) : "o valor"} · a Tesouraria Geral já aceitou · {diaComSemana(hoje)}</p></div>
    <div class="acoes">{@render asMinhas()}<span class="nivel"><Icone nome="mapa" tam={17} traco={2} />Igreja toda</span></div></header>
  <div class="dois" style:grid-template-columns="minmax(0, 1fr) minmax(0, 1.1fr)">
    <div class="col">
      <section class="car" aria-label="Esperando você"><div class="car-topo"><h2>Esperando você</h2><span class="etq roxo">{fila.presidente.length}</span></div>
        {#each fila.presidente as d (d.id)}{@render linha(d)}{:else}<p class="vazio">Nenhuma despesa esperando você.</p>{/each}</section>
      {@render jaAutorizadas()}
      <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p><strong>Vem para você toda despesa acima de {limite !== null ? emReais(limite) : "o valor"}.</strong> O valor é seu: muda em Regras e cadastros, Parâmetros.</p></div>
    </div>
    {#if aberta}{#key aberta.id}{@render cartaoPresidente(aberta)}{/key}{:else}<div></div>{/if}
  </div>
{:else if celular}
  {#if aberta && ehPresidente}
    {#key aberta.id}{@render cartao(aberta)}{/key}
    {@render jaAutorizadas()}
  {:else if aberta}
    {@render abas()}
    <button type="button" class="volta" onclick={fechar}>‹ {aba === "aceitar" ? `${fila.aceitar.length} para aceitar` : aba === "pagar" ? `${fila.pagar.length} para pagar ou repor` : aba === "presidente" ? "No Presidente" : "Feitas"}</button>
    {#key aberta.id}{@render cartao(aberta)}{/key}
  {:else}
    {@render asMinhas()}
    {#if !ehPresidente}{@render abas()}{/if}
    {@render listaCartao(aba === "aceitar" ? `${fila.aceitar.length} para aceitar` : aba === "pagar" ? `${fila.pagar.length} para pagar ou repor` : aba === "presidente" ? (ehPresidente ? "Esperando você" : "No Presidente") : "Feitas", "")}
    {#if ehPresidente}{@render jaAutorizadas()}<div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>O valor de {limite !== null ? emReais(limite) : "o valor"} é seu: muda em Parâmetros.</p></div>{/if}
  {/if}
{:else}
  <header class="cab-pag"><div class="textos"><h1>Despesas das congregações</h1><p>a Tesouraria Geral aceita, marca fixa ou comum e paga ou repõe · {diaComSemana(hoje)}</p></div>
    <div class="acoes">{@render asMinhas()}<span class="nivel"><Icone nome="mapa" tam={17} traco={2} />Sede administrativa</span></div></header>
  {@render abas()}
  {#if aba === "aceitar"}
    <div class="numeros" style:grid-template-columns="repeat(4, minmax(0, 1fr))">
      <section class="num"><span>Para aceitar</span><strong>{fila.aceitar.length}</strong><em>{atrasadas ? `${atrasadas} há mais de 1 dia` : "nenhuma há mais de 1 dia"}</em></section>
      <section class="num"><span>Para pagar ou repor</span><strong>{fila.pagar.length}</strong><em>{esperaCaixa ? `${esperaCaixa} ${esperaCaixa === 1 ? "espera" : "esperam"} o caixa` : "o caixa deixa"}</em></section>
      <section class="num"><span>No Presidente</span><strong class="roxo">{fila.presidente.length}</strong><em>acima de {limite !== null ? emReais(limite) : "o valor"}</em></section>
      <section class="num"><span>Sem a nota</span><strong class:verm={semNota > 0}>{semNota}</strong><em>a comum espera</em></section>
    </div>
  {/if}
  <div class="dois" style:grid-template-columns="minmax(0, 1.25fr) minmax(0, 1fr)">
    {@render listaCartao(aba === "aceitar" ? "Esperando a Tesouraria Geral" : aba === "pagar" ? "Aceitas, para pagar ou repor" : aba === "presidente" ? "No Presidente" : `Feitas em ${hoje.slice(0, 4)}`, String(listaDaAba.length))}
    {#if aberta}{#key aberta.id}{@render cartao(aberta)}{/key}{:else}<div></div>{/if}
  </div>
{/if}

<style>
  .corpo { display: flex; flex-direction: column; gap: 10px; padding-top: 4px; }
  .dir { display: flex; align-items: center; gap: 8px; flex: none; }
  .grade { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .bts { display: flex; gap: 10px; }
  .erro { font-size: 13px; color: #B91C1C; }
  .vazio { padding: 12px 0; font-size: 13.5px; color: var(--sv-suave); }
  .jeito { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 6px; border: 1px solid var(--sv-campo-borda); font-size: 11.5px; font-weight: 700;
    color: var(--sv-titulo); white-space: nowrap; flex: none; }
  .chips { display: flex; gap: 6px; flex: none; }
  .chip { height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--sv-campo-borda); background: var(--sv-sup); color: var(--sv-titulo); font-size: 13px; font-weight: 600;
    display: flex; align-items: center; gap: 6px; }
  .chip.marcado { background: #0A2342; border-color: #0A2342; color: #FFFFFF; font-weight: 700; }
  .volta { align-self: flex-start; border: 0; background: none; padding: 0; font-size: 12.5px; font-weight: 700; color: var(--sv-link); }
  .pilulas button:last-child { flex: 1.3; }
  .fato-arq { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 10px; font-size: 12.5px; color: var(--sv-suave); align-items: center; }
  .fato-arq.cel { grid-template-columns: 96px minmax(0, 1fr); }
  .arquivo-link { text-align: left; font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
