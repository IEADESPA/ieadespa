<!-- ENVIAR O ACESSO POR E-MAIL a várias pessoas (issue #356, pedido dele de 31/12/2026): cada uma recebe a matrícula e um botão, e cria a senha dela. No
     jeito da tela irmã "Excluir fichas": quem recebe, quem fica de fora e por quê, o que vai acontecer. O servidor confere tudo de novo na hora; o que não
     couber no limite de e-mails espera a vez na fila. Depois do envio, a mesma tela diz para quem saiu, quem espera e para quem não saiu. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Vai from "../../comum/Vai.svelte";
  import { pedir, qs, avisarFalha } from "../../comum/api";
  import { dataBr } from "../../comum/formato";
  import { ir, voltar, largarEscolha } from "../estado.svelte";
  import type { EnvioAcesso, PessoaAcesso } from "../tipos";

  interface Props { ids: readonly number[]; celular: boolean }
  let { ids, celular }: Props = $props();

  let form = $state<{ readonly pessoas: readonly PessoaAcesso[]; readonly naoAchadas: readonly number[] } | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const pedidas = ids.join(",");
    const ctl = new AbortController();
    form = null; erro = "";
    void (async () => {
      const r = await pedir<NonNullable<typeof form>>("/acesso-email" + qs({ ids: pedidas }), { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      form = r.dados;
    })();
    return () => ctl.abort();
  });
  const recebem = $derived((form?.pessoas ?? []).filter((p) => !p.impede));
  const ficam = $derived((form?.pessoas ?? []).filter((p) => p.impede));
  const nPessoas = (n: number) => `${n} ${n === 1 ? "pessoa" : "pessoas"}`;
  const vai = [
    { icone: "envelope", forte: "Cada pessoa recebe um e-mail", texto: "com a matrícula dela e um botão para criar a senha." },
    { icone: "relogio", forte: "O botão vale 7 dias e uma vez só.", texto: "Se a pessoa já tinha recebido um, o antigo deixa de valer." },
    { icone: "tarefa", forte: "Saem 10 na hora.", texto: "O resto espera a vez e sai aos poucos, a cada 15 minutos, sem você precisar ficar aqui." }
  ];

  let enviando = $state(false);
  let falha = $state("");
  let feito = $state<EnvioAcesso | null>(null);
  async function enviar(quem: readonly PessoaAcesso[]) {
    if (!quem.length || enviando) return;
    enviando = true; falha = "";
    const r = await pedir<EnvioAcesso>("/acesso-email", { metodo: "POST", corpo: { matriculas: quem.map((p) => p.membroId) } });
    enviando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    feito = r.dados;
    largarEscolha();
    document.querySelector(".conteudo")?.scrollTo?.({ top: 0 });
  }
  const titulo = $derived(feito ? "Acesso por e-mail" : recebem.length ? `Enviar o acesso a ${nPessoas(recebem.length)}` : "Enviar o acesso");
</script>

{#snippet lista(quem: readonly PessoaAcesso[], porque: boolean)}
  <ul class="lista">
    {#each quem as p (p.membroId)}
      <li><strong>{p.nome}</strong><span class="sv-num">matrícula {p.membroId} · {p.congregacao ?? "sem congregação"}{!porque && p.email ? ` · ${p.email}` : ""}</span>{#if porque}<span class="porque">Por quê: {p.impede}.</span>{/if}</li>
    {/each}
  </ul>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !form}
  <Estado tipo="carregando" linhas={5} />
{:else}
  <div class="acesso" class:celular>
    {#if !celular}
      <Cabecalho {titulo} sub="a pessoa recebe no e-mail da ficha e cria a senha dela">
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "pessoas" })}>{feito ? "Voltar para Pessoas" : "Cancelar"}</Botao>{/snippet}
      </Cabecalho>
    {/if}
    {#if feito}
      {#if feito.enviados.length}<Aviso tom="ok"><strong>Enviado para {nPessoas(feito.enviados.length)}.</strong> O botão do e-mail vale até {dataBr(feito.ate)}. Quem não achar, olhe a caixa de spam.</Aviso>{/if}
      {#if feito.naFila.length}<Aviso tom="info"><strong>{nPessoas(feito.naFila.length)} na fila.</strong> {feito.naFila.length === 1 ? "O e-mail sai sozinho" : "Os e-mails saem sozinhos"}, aos poucos, das 6h às 23h. Pode fechar esta tela.</Aviso>{/if}
      {#if feito.naoSairam.length}
        <Cartao titulo="Não saiu" nota={nPessoas(feito.naoSairam.length)}>
          {@render lista(feito.naoSairam, false)}
          <Botao tipo="ouro" icone="envelope" largo ocupado={enviando} onclick={() => void enviar(feito?.naoSairam ?? [])}>Tentar de novo</Botao>
        </Cartao>
      {/if}
      {#if feito.ficam.length}<Cartao titulo="Ficou de fora" nota={nPessoas(feito.ficam.length)}>{@render lista(feito.ficam, true)}</Cartao>{/if}
      {#if feito.enviados.length}<Cartao titulo="Para quem saiu" nota={nPessoas(feito.enviados.length)}>{@render lista(feito.enviados, false)}</Cartao>{/if}
      {#if feito.naFila.length}<Cartao titulo="Na fila" nota={nPessoas(feito.naFila.length)}>{@render lista(feito.naFila, false)}</Cartao>{/if}
      {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
      <p class="nota">Em Pessoas, o filtro "Acesso" mostra quem já recebeu, quem já criou a senha e para quem não saiu.</p>
      <Botao tipo="linha" largo onclick={() => ir({ tela: "pessoas" }, true)}>Voltar para Pessoas</Botao>
    {:else}
      {#if form.naoAchadas.length}<Aviso tom="info">{form.naoAchadas.length === 1 ? `A matrícula ${form.naoAchadas[0]} não está na sua lista.` : `As matrículas ${form.naoAchadas.join(", ")} não estão na sua lista.`}</Aviso>{/if}
      {#if recebem.length}<Cartao titulo="Quem recebe" nota={nPessoas(recebem.length)}>{@render lista(recebem, false)}</Cartao>{/if}
      {#if ficam.length}<Cartao titulo="Quem fica de fora" nota={nPessoas(ficam.length)}>{@render lista(ficam, true)}</Cartao>{/if}
      {#if recebem.length}
        <Cartao titulo="O que vai acontecer"><Vai itens={vai} {celular} /></Cartao>
        {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
        <Botao tipo="ouro" icone="envelope" tam={celular ? "grande" : "normal"} largo ocupado={enviando} onclick={() => void enviar(recebem)}>Enviar o acesso a {nPessoas(recebem.length)}</Botao>
      {:else}
        <Aviso tom="alerta">Ninguém desta escolha pode receber o acesso agora.</Aviso>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .acesso { display: flex; flex-direction: column; gap: 14px; max-width: 640px; }
  .celular { gap: 10px; max-width: none; }
  .lista { list-style: none; margin: 0; padding: 0; max-height: 320px; overflow-y: auto; }
  .lista li { display: flex; flex-direction: column; gap: 2px; padding: 8px 0; font-size: 13px; color: var(--sv-suave); overflow-wrap: anywhere; }
  .lista li + li { border-top: 1px solid var(--sv-linha); }
  .lista strong { font-size: 14.5px; color: var(--sv-titulo); }
  .porque { color: var(--sv-atr); font-weight: 600; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  .nota { margin: 0; font-size: 13px; color: var(--sv-suave); }
</style>
