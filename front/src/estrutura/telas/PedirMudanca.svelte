<!-- PEDIR MUDANÇA NA AGENDA PADRÃO (rodada 34, r34Pedir, aprovada): a congregação pede para mudar um culto do padrão (a hora, o dia, o tipo de um
     domingo ou não fazer aquele culto ali), com o porquê; quem decide é a Secretaria Geral. À direita, o que vai acontecer (até a resposta vale o
     padrão; aceito, só esta congregação muda e o site acompanha; recusado, ela vê o motivo). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import Escolhas from "../partes/Escolhas.svelte";
  import Vai from "../../comum/Vai.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { voltar } from "../estado.svelte";
  import { DIAS, DIAS_MIN, QUAIS, horaBr, dataBr, qualDomingo, rotuloQual, type CultosCongregacao, type OQue, type Qual } from "../agenda";

  interface Props { congregacaoId: number; chave: string; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, chave, celular, onnome }: Props = $props();

  let dados = $state<CultosCongregacao | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    dados = null; erro = "";
    void (async () => {
      const r = await pedir<CultosCongregacao>(`/estrutura-agenda/congregacao/${congregacaoId}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { dados = r.dados; onnome(r.dados.congregacao.nome); }
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });
  const culto = $derived(dados?.padrao.find((x) => x.chave === chave) ?? null);
  const nome = $derived(dados ? (dados.congregacao.ehSede ? "a Sede" : dados.congregacao.nome) : "");

  let oQue = $state<OQue>("HORA");
  let novaHora = $state("");
  let novoDia = $state<number | null>(null);
  let domingo = $state<Qual>("1");
  let novoNome = $state("");
  let motivo = $state("");
  let enviando = $state(false);
  let falha = $state("");
  let comecou = false;
  // o culto de domingo abre no "O tipo de um domingo" (o pedido mais comum, como no desenho)
  $effect(() => { if (culto && !comecou) { comecou = true; if (culto.porDomingo) oQue = "TIPO_DOMINGO"; } });

  const opcoes = $derived(culto ? [
    { valor: "HORA" as OQue, rotulo: "A hora" }, { valor: "DIA" as OQue, rotulo: "O dia" },
    ...(culto.porDomingo ? [{ valor: "TIPO_DOMINGO" as OQue, rotulo: "O tipo de um domingo" }] : []),
    { valor: "NAO_FAZER" as OQue, rotulo: "Não fazer aqui" }
  ] : []);
  // o tipo que vale hoje naquele domingo, nesta igreja (o que ela já mudou, ou o do padrão)
  const tipoDeAgora = $derived.by(() => {
    if (!dados || !culto) return "";
    if (culto.tipos[domingo]) return culto.tipos[domingo] ?? "";
    const d = dados.proximos.flatMap((m) => m.domingos).find((x) => x.qual === domingo && !x.alternativo);
    return d?.nome ?? "";
  });
  const titulo = "Pedir mudança na agenda padrão";

  const vai = $derived.by(() => {
    if (!culto) return [];
    const sobre = oQue === "TIPO_DOMINGO" ? `no ${qualDomingo(domingo)}, ${tipoDeAgora ? `o ${tipoDeAgora}` : "o tipo do padrão"}` : `${DIAS_MIN[culto.dia]}, às ${horaBr(culto.hora)}, ${culto.nome}`;
    const aceito = oQue === "HORA" ? `e o site mostra ${DIAS_MIN[culto.dia]} às ${horaBr(novaHora) || "hora nova"}.`
      : oQue === "DIA" ? `e o site mostra o culto ${novoDia === null ? "no dia novo" : `${novoDia === 0 || novoDia === 6 ? "no" : "na"} ${DIAS_MIN[novoDia]}`}.`
      : oQue === "TIPO_DOMINGO" ? `e o site mostra ${novoNome.trim() ? `o ${novoNome.trim()}` : "o tipo novo"} no ${qualDomingo(domingo)}.`
      : "e o site deixa de mostrar este culto.";
    return [
      { icone: "envelope", texto: "O pedido vai para a Secretaria Geral." },
      { icone: "relogio", texto: `Até ela responder, vale o padrão: ${sobre}.` },
      { icone: "check", texto: `Aceito, só ${nome} muda, ${aceito}` },
      { icone: "fechar", texto: "Recusado, você vê o motivo que a Geral escreveu." }
    ];
  });

  async function mandar() {
    if (!culto || enviando) return;
    falha = "";
    const corpo: Record<string, unknown> = { chave, oQue, motivo };
    if (oQue === "HORA") corpo.novaHora = novaHora;
    if (oQue === "DIA") corpo.novoDia = novoDia;
    if (oQue === "TIPO_DOMINGO") { corpo.domingo = domingo; corpo.novoNome = novoNome; }
    enviando = true;
    const r = await pedir<{ etiqueta: string }>(`/estrutura-agenda/pedir/${congregacaoId}`, { metodo: "POST", corpo });
    enviando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    ponte().avisar("Pedido mandado. A Secretaria Geral responde, e você vê aqui.", "sucesso");
    voltar();
  }
</script>

{#snippet campos()}
  {@const c = culto!}
  <CampoCaixa rotulo="O culto do padrão" icone="cadeado" fixo><span class="valor">{DIAS[c.dia]}, {horaBr(c.hora)} · {c.nome}</span></CampoCaixa>
  <div class="campo-esc">
    <span class="rot">O que mudar</span>
    <Escolhas rotulo="O que mudar" opcoes={opcoes} valor={oQue} onescolher={(v) => (oQue = v)} />
  </div>
  {#if oQue === "HORA"}
    <CampoCaixa rotulo="A hora nova" para="pm-hora" icone="relogio" nota={celular ? undefined : `era ${horaBr(c.hora)}`}>
      <input id="pm-hora" type="time" step="300" value={novaHora} oninput={(e) => (novaHora = e.currentTarget.value)} />
    </CampoCaixa>
  {:else if oQue === "DIA"}
    <CampoCaixa rotulo="O dia novo" para="pm-dia" icone="calendario" nota={celular ? undefined : `era ${DIAS_MIN[c.dia]}`}>
      <select id="pm-dia" value={novoDia ?? ""} onchange={(e) => (novoDia = e.currentTarget.value === "" ? null : Number(e.currentTarget.value))}>
        <option value="" disabled>Escolha o dia</option>
        {#each DIAS as d, i (i)}{#if i !== c.dia}<option value={i}>{d}</option>{/if}{/each}
      </select>
    </CampoCaixa>
  {:else if oQue === "TIPO_DOMINGO"}
    <div class="par">
      <CampoCaixa rotulo="Qual domingo" para="pm-qual" icone="calendario">
        <select id="pm-qual" value={domingo} onchange={(e) => (domingo = e.currentTarget.value as Qual)}>
          {#each QUAIS as q (q)}<option value={q}>{q === "ULTIMO" ? "Último domingo" : `${rotuloQual(q)} domingo`}</option>{/each}
        </select>
      </CampoCaixa>
      <CampoCaixa rotulo="O tipo novo" para="pm-tipo" nota={celular || !tipoDeAgora ? undefined : `era ${tipoDeAgora}`}>
        <input id="pm-tipo" type="text" maxlength="80" autocomplete="off" value={novoNome} oninput={(e) => (novoNome = e.currentTarget.value)} />
      </CampoCaixa>
    </div>
  {/if}
  <CampoCaixa rotulo="Por quê (a Geral lê)" para="pm-motivo" texto>
    <textarea id="pm-motivo" maxlength="500" rows={celular ? 3 : 3} value={motivo} oninput={(e) => (motivo = e.currentTarget.value)}></textarea>
  </CampoCaixa>
{/snippet}

{#snippet botao()}
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="ouro" icone="envelope" tam={celular ? "grande" : "normal"} largo ocupado={enviando} desligado={!motivo.trim()} onclick={() => void mandar()}>Mandar o pedido à Geral</Botao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={4} />
{:else if !culto}
  <Estado tipo="vazio" texto="Este culto não está mais na agenda padrão desta igreja." />
{:else if culto.pedido}
  <Estado tipo="vazio" texto={`Já há um pedido deste culto esperando a Geral (${culto.pedido.resumo}, em ${dataBr(culto.pedido.pedidoEm)}).`} />
{:else}
  <div class="pedir" class:celular>
    {#if celular}
      {@render campos()}
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} celular /></Cartao>
      {@render botao()}
    {:else}
      <Cabecalho {titulo} sub={`quem decide é a Secretaria Geral · ${dataBr(dados.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar()}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="O pedido"><div class="pilha">{@render campos()}</div></Cartao>
        <div class="col">
          <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
          {@render botao()}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .pedir { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .campo-esc { display: flex; flex-direction: column; gap: 4px; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
