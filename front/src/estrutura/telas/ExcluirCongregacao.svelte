<!-- EXCLUIR A CONGREGAÇÃO desativada e vazia (issue #333, pedido dele de 30/12/2026; só a Geral, com a senha), no jeito das telas vizinhas ("Fechar ou
     juntar", r35Juntar). Vazia: o que vai acontecer e a senha. Com alguma coisa: o que ela ainda tem e o caminho para "Fechar ou juntar" (o servidor confere
     de novo na hora). Nada se apaga: a volta é em "Áreas e números", no cartão das excluídas. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Vai from "../../comum/Vai.svelte";
  import CampoSenha from "../partes/CampoSenha.svelte";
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
    const { nome } = form.congregacao;
    return [
      { icone: "igreja", forte: `${nome} some do sistema:`, texto: "das listas, do site, do mapa e das contagens." },
      { icone: "doc", texto: "As outras congregações continuam com o número que têm." },
      { icone: "voltar", forte: "Nada se apaga.", texto: "Se ela voltar um dia, é só trazer de volta em “Áreas e números”." }
    ];
  });

  let senha = $state("");
  let enviando = $state(false);
  let falha = $state("");
  let erroSenha = $state("");
  async function excluir() {
    if (!vazia || !senha || enviando) return;
    falha = ""; erroSenha = "";
    enviando = true;
    const r = await pedir<{ sucesso: true; congregacao: string }>(`/estrutura-igrejas/excluir/${congregacaoId}`, { metodo: "POST", corpo: { senha } });
    enviando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 429) erroSenha = r.mensagem;
      else falha = r.mensagem;
      avisarFalha(r);
      return;
    }
    senha = "";
    ponte().avisar(`Pronto: ${r.dados.congregacao} foi excluída.`, "sucesso");
    void lerInicio();   // a lista do "Vendo" sem ela
    ir({ tela: "areas" }, true);
  }
</script>

{#snippet oQueTem(f: FormExcluir)}
  <Cartao titulo="O que ela ainda tem">
    <ul class="tem">{#each f.tem as x (x.chave)}<li>{x.texto}</li>{/each}</ul>
    <p class="texto">Só dá para excluir a congregação vazia. Tire o que falta ou, para passar os membros para outra congregação, use “Fechar ou juntar”.</p>
  </Cartao>
  <Botao tipo="ouro" icone="saida" tam={celular ? "grande" : "normal"} largo onclick={() => ir({ tela: "juntar", congregacaoId }, true)}>Ir para “Fechar ou juntar”</Botao>
{/snippet}

{#snippet confirmar()}
  <Cartao titulo="O que vai acontecer"><Vai itens={vai} {celular} /></Cartao>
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
      {@render confirmar()}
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
  .texto { margin: 0; font-size: 13px; line-height: 1.45; color: var(--sv-texto); }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
