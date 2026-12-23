<!-- O valor que leva a despesa ao Presidente (rodada 38, "r38-tipos", perfil "pres", versão única; em Regras e cadastros, Parâmetros): só o
     Presidente muda, com a confirmação de quem é ("Guardar com a minha senha"; a casca pede a senha quando o servidor responde 428); a Tesouraria
     Geral só vê ("só ver"). As mudanças, com quem e quando (a de partida: "o primeiro valor"). À direita, "Como funciona" e o aviso; no celular, só
     o cartão. O servidor confere tudo de novo (o assento do Presidente na Diretoria). -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../../comum/api";
  import Estado from "../../../comum/Estado.svelte";
  import Icone from "../../../comum/Icone.svelte";
  import { ponte } from "../../../comum/ponte";
  import Vai from "../../../comum/Vai.svelte";
  import { hojeBrasilia } from "../../blocos";
  import { soVeOFinanceiro } from "../../estado.svelte";
  import { diaComSemana, emReais } from "../../lancamentos";
  import { dataTexto, lerLimite, mudarLimite, type Limite } from "../../despesas";
  import Fatos from "./Fatos.svelte";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const soVe = soVeOFinanceiro();
  const hoje = hojeBrasilia();
  let limite = $state.raw<Limite | null>(null);
  let falha = $state("");
  let valor = $state("");
  let erro = $state("");
  let gravando = $state(false);
  let pedido = 0;

  /** só o Presidente muda (quem só vê o Financeiro, nunca) */
  const muda = $derived(!!limite?.ehPresidente && !soVe);
  const atual = $derived(limite?.valor ?? null);
  const atualTexto = $derived(atual !== null ? emReais(atual) : "—");
  /** o valor no campo, sem o "R$" (o campo já mostra): "5.000,00" */
  const noCampo = (c: number): string => emReais(c).replace(/^R\$\s*/, "");

  async function carregar(): Promise<void> {
    const n = ++pedido;
    const r = await lerLimite();
    if (n !== pedido) return;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    falha = "";
    limite = r.dados;
    valor = r.dados.valor !== null ? noCampo(r.dados.valor) : "";
  }
  $effect(() => { untrack(() => void carregar()); });

  async function guardar(): Promise<void> {
    if (gravando || !muda) return;
    if (!valor.trim()) { erro = "Confira o valor: maior que zero, com até 2 casas."; return; }
    gravando = true;
    erro = "";
    const r = await mudarLimite(valor.trim());
    gravando = false;
    if (!r.ok) { if (!r.cancelado) erro = r.mensagem; return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    await carregar();
  }

  /** as mudanças, da mais nova à primeira: "de R$ 1.500,00 para R$ 2.000,00, por Pr. Samuel Araújo" ou "R$ 1.500,00, o primeiro valor" */
  const mudancas = $derived((limite?.mudancas ?? []).map((m, i, l): readonly [string, string] => {
    const antes = l[i + 1];
    const por = m.por ? `, por ${m.por}` : "";
    return [dataTexto(m.em) || "—", m.inicial ? `${emReais(m.valor)}, o primeiro valor` : antes ? `de ${emReais(antes.valor)} para ${emReais(m.valor)}${por}` : `${emReais(m.valor)}${por}`];
  }));
</script>

{#snippet cartao()}
  <section class="car" aria-label="A despesa que vai ao Presidente">
    <div class="car-topo"><h2>{celular ? "Vai ao Presidente" : "A despesa que vai ao Presidente"}</h2>
      {#if muda}<span class="etq roxo">só o Presidente muda</span>{:else}<span class="etq azul">só ver</span>{/if}</div>
    <div class="corpo">
      {#if muda}
        <label class="campo"><span class="rot">Toda despesa acima de<span class="obrig">*</span></span>
          <span class="dinheiro"><span aria-hidden="true">R$</span><input type="text" inputmode="decimal" bind:value={valor} oninput={() => (erro = "")} autocomplete="off" class:erro={!!erro} /></span>
          <span class="dica">vai ao Presidente depois que a Tesouraria Geral aceita</span></label>
        {#if erro}<span class="erro-campo" role="alert">{erro}</span>{/if}
        <button type="button" class="bt-ouro" disabled={gravando} onclick={() => void guardar()}><Icone nome="chave" tam={18} traco={2.2} />Guardar com a minha senha</button>
      {:else}
        <Fatos {celular} linhas={[["Vai ao Presidente", `toda despesa acima de ${atualTexto}`]]} />
        <p class="nota">Só o Presidente muda este valor.</p>
      {/if}
      <span class="rotulo">As mudanças</span>
      {#if mudancas.length}<Fatos {celular} linhas={mudancas} />{:else}<p class="nota">Nenhuma mudança ainda.</p>{/if}
    </div>
  </section>
{/snippet}

{#if falha}<Estado tipo="erro" texto={falha} ontentar={() => void carregar()} />
{:else if !limite}<Estado tipo="carregando" linhas={4} />
{:else if celular}
  {@render cartao()}
{:else}
  <header class="cab-pag"><div class="textos"><h1>Parâmetros · as despesas</h1><p>o valor que leva a despesa ao Presidente · {diaComSemana(hoje)}</p></div>
    <div class="acoes"><span class="nivel"><Icone nome="mapa" tam={17} traco={2} />{limite.ehPresidente ? "Igreja toda" : "Sede administrativa"}</span></div></header>
  <div class="dois" style:grid-template-columns="minmax(0, 1fr) minmax(0, 1fr)">
    {@render cartao()}
    <div class="col">
      <section class="car" aria-label="Como funciona">
        <div class="car-topo"><h2>Como funciona</h2></div>
        <Vai itens={[{ icone: "igreja", texto: "A congregação cadastra a despesa." }, { icone: "check", texto: "A Tesouraria Geral aceita e marca fixa ou comum." },
          { icone: "chave", texto: `Acima de ${atualTexto}, vai ${limite.ehPresidente ? "a você" : "ao Presidente"}: autorizar ou não, com o motivo.` },
          { icone: "dinheiro", texto: "Autorizada, a Tesouraria Geral paga ou repõe." }]} />
      </section>
      <div class="aviso-info"><Icone nome="ajudaQ" tam={17} traco={2} /><p>A Tesouraria Geral vê este valor, mas não muda.</p></div>
    </div>
  </div>
{/if}

<style>
  .corpo { display: flex; flex-direction: column; gap: 8px; }
  .rotulo { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
</style>
