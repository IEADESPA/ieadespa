<!-- EXCLUIR A CONGREGAÇÃO desativada e vazia (issue #333, pedido dele de 30/12/2026; só a Geral, com a senha), no jeito das telas vizinhas ("Fechar ou
     juntar", r35Juntar). Vazia: o que vai acontecer e a senha. Com alguma coisa: o que ela ainda tem e o caminho para "Fechar ou juntar" (o servidor confere
     de novo na hora). As outras descem um número na hora (resposta dele de 30/12/2026): a tela diz quantas e mostra o antes e o depois. Nada se apaga: a volta é em "Áreas e números", no cartão das excluídas. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Vai from "../../comum/Vai.svelte";
  import CampoSenha from "../../comum/CampoSenha.svelte";
  import Mais from "../partes/Mais.svelte";
  import NumeracaoNova from "../partes/NumeracaoNova.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { ir, voltar, lerInicio } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import { comNumero, type FormExcluir } from "../igrejas";

  interface Props { congregacaoId: number; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, celular, onnome }: Props = $props();

  let form = $state<FormExcluir | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const id = congregacaoId;
    const ctl = new AbortController();
    form = null; erro = "";
    void (async () => {
      const r = await pedir<FormExcluir>(`/estrutura-igrejas/excluir/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      form = r.dados;
    })();
    return () => ctl.abort();
  });
  $effect(() => { if (form) onnome(form.congregacao.nome); });

  const vazia = $derived(!!form && !form.sede && form.tem.length === 0);
  const vai = $derived.by(() => {
    if (!form) return [];
    const { nome } = form.congregacao, k = form.numeracao.length;
    return [
      { icone: "igreja", forte: `${nome} some do sistema:`, texto: "das listas, do site, do mapa e das contagens." },
      k === 0 ? { icone: "doc", texto: "Nenhuma congregação vem depois dela: a numeração não muda." }
        : { icone: "doc", forte: k === 1 ? "1 congregação desce um número," : `${k} congregações descem um número,`, texto: `na hora, para não ficar buraco na lista${form.numeracao.some((x) => x.fechada) ? ". A fechada, que guarda o número dela, desce junto" : ""}.` },
      { icone: "voltar", forte: "Nada se apaga.", texto: "Se ela voltar um dia, é só trazer de volta em “Áreas e números”: ela entra no fim da lista, com o próximo número." }
    ];
  });

  let vendoNumeros = $state(false);
  let senha = $state("");
  let enviando = $state(false);
  let falha = $state("");
  let erroSenha = $state("");
  async function excluir() {
    if (!vazia || !senha || enviando) return;
    falha = ""; erroSenha = "";
    enviando = true;
    const r = await pedir<{ sucesso: true; congregacao: string; desceram: number }>(`/estrutura-igrejas/excluir/${congregacaoId}`, { metodo: "POST", corpo: { senha } });
    enviando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 429) erroSenha = r.mensagem;
      else falha = r.mensagem;
      avisarFalha(r);
      return;
    }
    senha = "";
    ponte().avisar(`Pronto: ${r.dados.congregacao} foi excluída.${r.dados.desceram ? ` ${r.dados.desceram === 1 ? "1 congregação desceu" : `${r.dados.desceram} congregações desceram`} um número.` : ""}`, "sucesso");
    void lerInicio();   // a lista do "Vendo" sem ela
    ir({ tela: "areas" }, true);
  }
</script>

{#snippet oQueTem(f: FormExcluir)}
  <Cartao titulo="O que ela ainda tem">
    <ul class="tem">{#each f.tem as x (x.chave)}<li>{x.texto}</li>{/each}</ul>
    <p class="texto">Só dá para excluir a congregação vazia. {f.congregacao.fechada ? "Tire antes o que falta: as pessoas, por exemplo, passam para outra congregação."
      : "Tire o que falta ou, para passar os membros para outra congregação, use “Fechar ou juntar”."}</p>
  </Cartao>
  {#if !f.congregacao.fechada}
    <Botao tipo="ouro" icone="saida" tam={celular ? "grande" : "normal"} largo onclick={() => ir({ tela: "juntar", congregacaoId }, true)}>Ir para “Fechar ou juntar”</Botao>
  {/if}
{/snippet}

{#snippet confirmar(f: FormExcluir)}
  <Cartao titulo="O que vai acontecer"><Vai itens={vai} {celular} /></Cartao>
  {#if f.numeracao.length}
    <div class="ver"><Mais onclick={() => (vendoNumeros = !vendoNumeros)}>{vendoNumeros ? "Esconder a numeração nova" : "Ver a numeração nova ›"}</Mais></div>
    {#if vendoNumeros}<Cartao titulo="Antes e depois"><NumeracaoNova lista={f.numeracao} {celular} /></Cartao>{/if}
  {/if}
  <CampoSenha id="ex-senha" titulo="Sua senha" sub="a mesma com que você entra no sistema" valor={senha} erro={erroSenha} {celular}
    oninput={(v) => (senha = v)} onenter={() => void excluir()} />
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="perigo" icone="fechar" tam={celular ? "grande" : "normal"} largo ocupado={enviando} desligado={!senha} onclick={() => void excluir()}>Excluir com a minha senha</Botao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !form}
  <Estado tipo="carregando" linhas={4} />
{:else}
  {@const c = form.congregacao}
  {@const nome = comNumero(c.nome, c.numero)}
  <div class="excluir" class:celular>
    {#if !celular}
      <Cabecalho titulo={`Excluir: ${c.nome}`} sub={`só a Secretaria Geral · só a congregação vazia · ${dataBr(form.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "ficha", congregacaoId, aba: "resumo" })}>Cancelar</Botao>{/snippet}
      </Cabecalho>
    {/if}
    {#if form.sede}
      <Aviso tom="info">A Sede não se exclui.</Aviso>
    {:else if vazia}
      <Aviso tom="info">{nome} está vazia: sem pessoas, cargos, pontos de culto nem dinheiro.</Aviso>
      {@render confirmar(form)}
    {:else}
      <Aviso tom="erro">{nome} ainda não pode ser excluída.</Aviso>
      {@render oQueTem(form)}
    {/if}
  </div>
{/if}

<style>
  .excluir { display: flex; flex-direction: column; gap: 14px; max-width: 640px; }
  .celular { gap: 10px; max-width: none; }
  .tem { margin: 0 0 10px; padding-left: 18px; font-size: 13.5px; line-height: 1.6; color: var(--sv-titulo); font-weight: 600; }
  .ver { margin-top: -6px; }
  .texto { margin: 0; font-size: 13px; line-height: 1.45; color: var(--sv-texto); }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
