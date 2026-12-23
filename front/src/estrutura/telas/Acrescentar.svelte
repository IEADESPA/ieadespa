<!-- ACRESCENTAR UM CULTO (rodada 33, r33Acrescentar, aprovada): fora do padrão da Geral, só desta congregação. Entra na hora, sem esperar ninguém, e
     o site já mostra; a Geral vê que a congregação acrescentou. Com `acrescentadoId`, a mesma tela muda ou tira um culto acrescentado (PARA CONFERIR:
     o desenho mostra o lápis, não a tela de mudar; aqui é o mesmo formulário com "Guardar" e "Tirar este culto"). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import Vai from "../../comum/Vai.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { voltar } from "../estado.svelte";
  import { DIAS, DIAS_MIN, horaBr, dataBr, opcoesRepete, type CultosCongregacao, type Repete } from "../agenda";

  interface Props { congregacaoId: number; acrescentadoId: number | null; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, acrescentadoId, celular, onnome }: Props = $props();

  let dados = $state<CultosCongregacao | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  let dia = $state<number | null>(null);
  let hora = $state("");
  let nome = $state("");
  let repete = $state<Repete>("SEMANA");
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    dados = null; erro = "";
    void (async () => {
      const r = await pedir<CultosCongregacao>(`/estrutura-agenda/congregacao/${congregacaoId}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      dados = r.dados;
      onnome(r.dados.congregacao.nome);
      const a = acrescentadoId ? r.dados.acrescentados.find((x) => x.id === acrescentadoId) : null;
      if (a) { dia = a.dia; hora = a.hora; nome = a.nome; repete = a.repete; }
    })();
    return () => ctl.abort();
  });
  const editando = $derived(acrescentadoId !== null);
  const achou = $derived(!editando || !!dados?.acrescentados.some((x) => x.id === acrescentadoId));
  const igreja = $derived(dados ? (dados.congregacao.ehSede ? "a Sede" : dados.congregacao.nome) : "");
  const emIgreja = $derived(dados ? (dados.congregacao.ehSede ? "na Sede" : `em ${dados.congregacao.nome}`) : "");
  const repetes = $derived(opcoesRepete(dia ?? 0));
  const pronto = $derived(dia !== null && /^\d{2}:\d{2}$/.test(hora) && nome.trim().length > 0);

  let enviando = $state(false);
  let falha = $state("");
  const quandoTexto = () => `${DIAS_MIN[dia ?? 0]}, às ${horaBr(hora)}`;
  async function guardar() {
    if (!pronto || enviando) return;
    falha = "";
    enviando = true;
    const corpo = { dia, hora, nome, repete };
    const r = editando
      ? await pedir(`/estrutura-agenda/acrescentado/${acrescentadoId}`, { metodo: "POST", corpo })
      : await pedir(`/estrutura-agenda/acrescentar/${congregacaoId}`, { metodo: "POST", corpo });
    enviando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    ponte().avisar(editando ? `Guardado. O site já mostra ${quandoTexto()}.` : `Acrescentado. O site já mostra ${quandoTexto()}.`, "sucesso");
    voltar();
  }
  async function tirar() {
    if (!editando || enviando) return;
    if (!window.confirm(`Tirar o culto de ${DIAS_MIN[dia ?? 0]}, às ${horaBr(hora)} (${nome})? O site deixa de mostrar.`)) return;
    enviando = true;
    const r = await pedir(`/estrutura-agenda/tirar-acrescentado/${acrescentadoId}`, { metodo: "POST" });
    enviando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    ponte().avisar("Pronto: o culto saiu da agenda e do site.", "sucesso");
    voltar();
  }
  const vai = $derived([
    { icone: "check", forte: "Entra na hora,", texto: "sem esperar ninguém, e o site já mostra." },
    { icone: "grafico", texto: `A Geral vê no painel que ${igreja} acrescentou um culto.` },
    { icone: "lapis", texto: "Os acrescentados, a própria congregação muda ou tira quando quiser." }
  ]);
</script>

{#snippet campos()}
  <div class="par">
    <CampoCaixa rotulo="Dia" para="ac-dia" icone="calendario">
      <select id="ac-dia" value={dia ?? ""} onchange={(e) => (dia = e.currentTarget.value === "" ? null : Number(e.currentTarget.value))}>
        <option value="" disabled>Escolha</option>
        {#each DIAS as d, i (i)}<option value={i}>{d}</option>{/each}
      </select>
    </CampoCaixa>
    <CampoCaixa rotulo="Hora" para="ac-hora" icone="relogio">
      <input id="ac-hora" type="time" step="300" value={hora} oninput={(e) => (hora = e.currentTarget.value)} />
    </CampoCaixa>
  </div>
  <CampoCaixa rotulo="Nome do culto" para="ac-nome">
    <input id="ac-nome" type="text" maxlength="80" autocomplete="off" value={nome} oninput={(e) => (nome = e.currentTarget.value)} />
  </CampoCaixa>
  <CampoCaixa rotulo="Repete" para="ac-repete">
    <select id="ac-repete" value={repete} onchange={(e) => (repete = e.currentTarget.value as Repete)}>
      {#each repetes as o (o.valor)}<option value={o.valor}>{o.rotulo}</option>{/each}
    </select>
  </CampoCaixa>
{/snippet}

{#snippet botoes()}
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="ouro" icone={editando ? "check" : "mais"} tam={celular ? "grande" : "normal"} largo ocupado={enviando} desligado={!pronto} onclick={() => void guardar()}>{editando ? "Guardar" : "Acrescentar"}</Botao>
  {#if editando}<Botao tipo="perigo" icone="fechar" largo desligado={enviando} onclick={() => void tirar()}>Tirar este culto</Botao>{/if}
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={4} />
{:else if !achou}
  <Estado tipo="vazio" texto="Este culto acrescentado não está mais na agenda." />
{:else}
  <div class="acr" class:celular>
    {#if celular}
      {@render campos()}
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} celular /></Cartao>
      {@render botoes()}
    {:else}
      <Cabecalho titulo={editando ? `Mudar um culto acrescentado ${emIgreja}` : `Acrescentar um culto ${emIgreja}`} sub={`fora do padrão da Geral, só desta congregação · ${dataBr(dados.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar()}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo={editando ? "O culto acrescentado" : "O culto novo"}><div class="pilha">{@render campos()}</div></Cartao>
        <div class="col">
          <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
          {@render botoes()}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .acr { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
