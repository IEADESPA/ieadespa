<!-- Despesa nova (rodada 38, "r38-cadastro", versão única; o campo "Tipo" aberto é o "r38-tipos", perfil da congregação): o tipo da lista da
     Tesouraria Geral e o detalhe, o valor, a data (vence em, ou pago em), quem paga, "Repete todo mês" e a foto da nota ou do boleto, que pode vir
     depois (até o fechamento). À direita, "Como fica" o caixa da congregação, "O caminho" e o prazo (o dia 5 do mês seguinte; depois, cai no outro
     mês, com advertência). A área cadastra em nome de uma congregação dela (o campo "Congregação"). No celular, um embaixo do outro, com o "Como
     fica" curto; com a data fora do prazo, o aviso no alto. O servidor confere tudo de novo. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../../comum/api";
  import Icone from "../../../comum/Icone.svelte";
  import { ponte } from "../../../comum/ponte";
  import type { Comprovante } from "../../caixa";
  import { centavos, emReais, nomeDoMes, soValor } from "../../lancamentos";
  import { dm } from "../../saldos";
  import { cadastrar, comoFica, iconeDoTipo, lerTipos, mesQueEntra, negTexto, type QuemPaga, type TipoDespesa } from "../../despesas";
  import Foto from "./Foto.svelte";

  interface Props {
    celular: boolean;
    /** a congregação de quem cadastra; a área escolhe (null) */
    congregacao: { readonly id: number; readonly nome: string } | null;
    /** a área: as congregações dela, para o campo "Congregação" */
    congregacoes: readonly { readonly id: number; readonly nome: string }[];
    /** o caixa da congregação escolhida (null: ainda sem congregação) e o valor do Presidente */
    caixa: number | null;
    limite: number | null;
    quem: string;
    hoje: string;
    onescolher: (id: number) => void;
    onfeito: () => void;
    oncancelar: () => void;
  }
  let { celular, congregacao, congregacoes, caixa, limite, quem, hoje, onescolher, onfeito, oncancelar }: Props = $props();

  const pelaArea = untrack(() => congregacao === null);
  let tipos = $state.raw<readonly TipoDespesa[]>([]);
  let tipoId = $state<number | null>(null);
  let listaAberta = $state(false);
  let detalhe = $state("");
  let valor = $state("");
  let dia = $state("");
  let quemPaga = $state<QuemPaga>("GERAL");
  let repete = $state(false);
  let nota = $state.raw<Comprovante | null>(null);
  let erro = $state("");
  let gravando = $state(false);
  let escolhida = $state<number | null>(null);

  const tipo = $derived(tipos.find((t) => t.id === tipoId) ?? null);
  const pagou = $derived(quemPaga === "CONGREGACAO");
  const nome = $derived(congregacao?.nome ?? congregacoes.find((c) => c.id === escolhida)?.nome ?? "a congregação");
  const v = $derived(centavos(valor) ?? 0);
  const prazo = $derived(mesQueEntra(dia, hoje));
  const fora = $derived(!!prazo && prazo.entra !== prazo.doDia);
  const conta = $derived(caixa === null ? null : comoFica(caixa, v, pagou, nome));
  const proximoDia1 = $derived(prazo ? `01/${prazo.entra.slice(5, 7) === "12" ? "01" : String(Number(prazo.entra.slice(5, 7)) + 1).padStart(2, "0")}` : "");

  $effect(() => {
    untrack(() => void (async () => {
      const r = await lerTipos(true);
      if (!r.ok) { avisarFalha(r); return; }
      tipos = r.dados.tipos;
    })());
  });

  function escolherTipo(t: TipoDespesa): void {
    tipoId = t.id;
    listaAberta = false;
  }
  function teclaNaLista(ev: KeyboardEvent): void {
    if (ev.key === "Escape") { listaAberta = false; return; }
    if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
    ev.preventDefault();
    const itens = [...(ev.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>("[role='option']")];
    const i = itens.indexOf(document.activeElement as HTMLButtonElement);
    itens[(i + (ev.key === "ArrowDown" ? 1 : itens.length - 1)) % itens.length]?.focus();
  }

  async function mandar(): Promise<void> {
    if (gravando) return;
    const congregacaoId = congregacao?.id ?? escolhida;
    if (!congregacaoId) { erro = "Escolha a congregação."; return; }
    if (!tipoId) { erro = "Escolha o tipo da despesa."; return; }
    gravando = true;
    erro = "";
    const r = await cadastrar({ congregacaoId: pelaArea ? congregacaoId : undefined, tipoId, detalhe, valor, dia, quemPaga, repete }, nota);
    gravando = false;
    if (!r.ok) { erro = r.mensagem; return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    onfeito();
  }
</script>

{#snippet campoTipo()}
  <div class="campo tipo">
    <span class="rot">Tipo<span class="obrig">*</span>{#if !celular}<span class="nt">&nbsp;· a lista da Tesouraria Geral</span>{/if}</span>
    <button type="button" class="caixa escolher" class:foco={listaAberta} aria-haspopup="listbox" aria-expanded={listaAberta} aria-label="Tipo{tipo ? `: ${tipo.nome}` : ''}"
      onclick={() => (listaAberta = !listaAberta)}>
      <span class="tx" class:vazio={!tipo}>{tipo?.nome ?? "Escolha"}</span><Icone nome="setaBaixo" tam={15} traco={2.2} />
    </button>
    {#if listaAberta}
      <div class="lista-tipos" role="listbox" tabindex="-1" aria-label="Os tipos de despesa" onkeydown={teclaNaLista}>
        {#each tipos as t (t.id)}
          <button type="button" role="option" aria-selected={t.id === tipoId} class:marcado={t.id === tipoId} onclick={() => escolherTipo(t)}>
            <Icone nome={iconeDoTipo(t.nome)} tam={16} traco={2} /><span class="n">{t.nome}</span>{#if t.exemplo}<span class="ex">{t.exemplo}</span>{/if}
          </button>
        {/each}
      </div>
      <span class="nota">{celular ? "Não achou? Use “Outras” e escreva o que foi." : "Não achou o tipo? Use “Outras” e escreva o que foi no detalhe; a Tesouraria Geral pode criar o tipo."}</span>
    {/if}
  </div>
{/snippet}

{#snippet campoTexto(rotulo: string, valorAtual: string, mudar: (x: string) => void, o: { tipo?: string; dica?: string; erroAbaixo?: string; espaco?: string; modo?: "decimal" | "text" })}
  <label class="campo">
    <span class="rot">{rotulo}<span class="obrig">*</span></span>
    {#if o.modo === "decimal"}
      <span class="dinheiro"><span aria-hidden="true">R$</span><input class:erro={!!o.erroAbaixo} type="text" inputmode="decimal" placeholder={o.espaco ?? ""} value={valorAtual}
        oninput={(e) => mudar((e.currentTarget as HTMLInputElement).value)} /></span>
    {:else}
      <input class:erro={!!o.erroAbaixo} type={o.tipo ?? "text"} inputmode={o.modo} placeholder={o.espaco ?? ""} value={valorAtual} oninput={(e) => mudar((e.currentTarget as HTMLInputElement).value)} />
    {/if}
    {#if o.erroAbaixo}<span class="erro-campo"><Icone nome="alerta" tam={13} traco={2.2} />{o.erroAbaixo}</span>{:else if o.dica}<span class="dica">{o.dica}</span>{/if}
  </label>
{/snippet}

{#snippet formulario()}
  {#if pelaArea}
    <label class="campo">
      <span class="rot">Congregação<span class="obrig">*</span></span>
      <select class="caixa" value={escolhida ?? ""} onchange={(e) => { escolhida = Number((e.currentTarget as HTMLSelectElement).value) || null; if (escolhida) onescolher(escolhida); }}>
        <option value="" disabled>Escolha a congregação</option>
        {#each congregacoes as c (c.id)}<option value={c.id}>{c.nome}</option>{/each}
      </select>
      {#if !celular}<span class="dica">só as {congregacoes.length} congregações da área</span>{/if}
    </label>
  {/if}
  <div class="grade" style:grid-template-columns={celular ? "1fr 1.25fr" : "1fr 1.5fr"}>
    {@render campoTipo()}
    {@render campoTexto("O detalhe", detalhe, (x) => (detalhe = x.slice(0, 120)), { espaco: tipo?.exemplo ?? "" })}
  </div>
  <div class="grade" style:grid-template-columns="1fr 1fr">
    {@render campoTexto("Valor", valor, (x) => (valor = soValor(x)), { espaco: "0,00", modo: "decimal" })}
    {@render campoTexto(pagou ? "Pago em" : "Vence em", dia, (x) => (dia = x), { tipo: "date",
      erroAbaixo: fora && prazo ? (celular ? `de ${nomeDoMes(prazo.doDia)}: cai em ${nomeDoMes(prazo.entra)}` : `despesa de ${nomeDoMes(prazo.doDia)} depois do dia 5: cai em ${nomeDoMes(prazo.entra)}, com advertência`) : "" })}
  </div>
  <div class="campo">
    <span class="rot">Quem paga<span class="obrig">*</span></span>
    <div class="escolha" role="radiogroup" aria-label="Quem paga">
      <button type="button" role="radio" aria-checked={!pagou} onclick={() => (quemPaga = "GERAL")}><span class="bola"></span>
        <span class="t"><strong>A Geral vai pagar</strong>{#if !celular}<span>mande o boleto: a Geral paga, do caixa da congregação</span>{/if}</span></button>
      <button type="button" role="radio" aria-checked={pagou} onclick={() => (quemPaga = "CONGREGACAO")}><span class="bola"></span>
        <span class="t"><strong>{pelaArea && !escolhida ? "A congregação" : nome} já pagou</strong>{#if !celular}<span>a Geral repõe, do caixa da congregação</span>{/if}</span></button>
    </div>
    {#if pagou}<span class="nota">Só para receber de volta. O gasto do dinheiro que ficou com a congregação não se lança.</span>{/if}
  </div>
  <button type="button" class="repete" class:on={repete} role="switch" aria-checked={repete} onclick={() => (repete = !repete)}>
    <span class="chave" class:on={repete}><span></span></span>
    <span class="t"><strong>Repete todo mês{#if celular && repete && proximoDia1}<span class="sub-cel">&nbsp;· nasce em {proximoDia1}</span>{/if}</strong>
      {#if !celular}<span>{repete && proximoDia1 ? `em ${proximoDia1} nasce de novo com este valor, para você conferir o valor e mandar a nota` : "para o aluguel, a luz, a internet"}</span>{/if}</span>
  </button>
  <Foto rotulo={pagou ? "A nota ou o recibo" : "O boleto ou a nota"} nota="a foto; pode mandar depois" arquivo={nota} onarquivo={(a) => (nota = a)} onerro={(m) => (erro = m)}>
    {#snippet aviso()}<span class="aviso-nota"><Icone nome="relogio" tam={13} traco={2.2} />Pode mandar depois, mas sem a nota a Geral não {pagou ? "repõe" : "paga"}: o dinheiro sai do caixa da igreja.</span>{/snippet}
  </Foto>
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <div class="bts">
    <button type="button" class="bt-ouro" style:flex="1.6" disabled={gravando} aria-busy={gravando} onclick={() => void mandar()}><Icone nome="check" tam={18} traco={2.2} />Mandar à Tesouraria Geral</button>
    {#if !celular}<button type="button" class="linha-bt" style:flex="1" onclick={oncancelar}><Icone nome="fechar" tam={17} traco={2} />Cancelar</button>{/if}
  </div>
{/snippet}

{#snippet comoFicaCartao()}
  {#if conta && caixa !== null}
    <section class="car" aria-label="Como fica">
      <div class="car-topo"><h2>Como fica</h2></div>
      {#if celular}
        <div class="lin" class:falta={conta.falta > 0} class:soma={!conta.falta}><span class="r">O caixa: {negTexto(caixa)} → </span><span class="v">{negTexto(conta.depois)}</span></div>
        <div class="dest" class:ouro={!conta.cobre} class:verde={conta.cobre}><Icone nome={conta.cobre ? "check" : "alerta"} tam={17} traco={2.2} />
          <div>{#if conta.cobre}<strong>O caixa cobre.</strong> {conta.resto}{:else if caixa <= 0}<strong>{conta.forte}</strong> A despesa espera entrar dinheiro.{:else}<strong>O caixa não cobre tudo, mas tem saldo:</strong> a Geral {pagou ? "repõe" : "paga"} os {emReais(v)} inteiros. Os {emReais(conta.falta)} se recompõem com o que entrar.{/if}</div></div>
      {:else}
        <div class="lin"><span class="r">O caixa de {nome} hoje</span><span class="v">{negTexto(caixa)}</span></div>
        <div class="lin"><span class="r">Esta despesa</span><span class="v">− {emReais(v)}</span></div>
        <div class="lin" class:falta={conta.falta > 0} class:soma={!conta.falta}><span class="r">{conta.falta ? "O caixa fica em (a recompor)" : "O caixa fica em"}</span><span class="v">{negTexto(conta.depois)}</span></div>
        <div class="dest" class:ouro={!conta.cobre} class:verde={conta.cobre}><Icone nome={conta.cobre ? "check" : "alerta"} tam={17} traco={2.2} /><div><strong>{conta.forte}</strong> {conta.resto}</div></div>
        <p class="txt"><strong>Se a Geral aceitar como fixa</strong> (como o aluguel): sai do repasse, antes de dividir os 60% da Geral e os 40% da congregação.</p>
        <p class="txt suave">Com o caixa zerado, a Geral não paga nem repõe: a despesa espera entrar dinheiro. Quem marca fixa ou comum é a Tesouraria Geral, ao aceitar{limite !== null ? `; acima de ${emReais(limite)}, decide o Presidente` : ""}.</p>
      {/if}
    </section>
  {/if}
{/snippet}

{#snippet caminho()}
  {@const passos = [["Cadastrada", "hoje", "agora"], ["A Tesouraria Geral aceita", "e marca fixa ou comum", "depois"], [pagou ? "A Geral repõe" : "A Geral paga", `do caixa de ${nome}`, "depois"],
    ["A nota", nota ? "já mandada" : `antes de a Geral ${pagou ? "repor" : "pagar"}`, nota ? "ok" : "depois"], ...(repete && proximoDia1 ? [[`Em ${proximoDia1}, de novo`, `com ${emReais(v)}: conferir`, "depois"]] : [])]}
  <section class="car" aria-label="O caminho">
    <div class="car-topo"><h2>O caminho</h2></div>
    <ol class="passos">
      {#each passos as p, i (p[0])}<li><span class="bola {p[2]}">{i + 1}</span><span class="pn" class:agora={p[2] === "agora"}>{p[0]}</span><span class="pd">{p[1]}</span></li>{/each}
    </ol>
  </section>
{/snippet}

{#snippet avisoPrazo()}
  {#if fora && prazo}
    <div class="aviso-alerta"><Icone nome="alerta" tam={17} traco={2} /><div>{#if celular}De {nomeDoMes(prazo.doDia)}, depois do dia 5: entra em {nomeDoMes(prazo.entra)}, com advertência.{:else}<strong>Despesa de {nomeDoMes(prazo.doDia)} cadastrada em {dm(hoje)}, depois do dia 5.</strong> Ela entra em {nomeDoMes(prazo.entra)}, com advertência. O Conselho Fiscal vê a advertência.{/if}</div></div>
  {:else if !celular}
    <div class="prazo"><Icone nome="calendario" tam={15} traco={2} /><span>O prazo: até o <strong>dia 5</strong> do mês seguinte.</span></div>
  {/if}
{/snippet}

{#if celular}
  {@render avisoPrazo()}
  <div class="form-cel">{@render formulario()}</div>
  {#if !fora}{@render comoFicaCartao()}{/if}
{:else}
  <div class="dois" style:grid-template-columns="minmax(0, 1.35fr) minmax(0, 1fr)">
    <section class="car" aria-label="Despesa nova">
      <div class="car-topo"><h2>{pelaArea ? "Despesa nova, em nome de uma congregação" : `Despesa nova de ${nome}`}</h2><span class="etq azul">cadastra: {quem}</span></div>
      <div class="form">{@render formulario()}</div>
    </section>
    <div class="col">{@render comoFicaCartao()}{@render caminho()}{@render avisoPrazo()}</div>
  </div>
{/if}

<style>
  .form, .form-cel { display: flex; flex-direction: column; gap: 10px; }
  .form-cel { gap: 10px; }
  .grade { display: grid; gap: 10px; }
  .tipo { position: relative; }
  .escolher { display: flex; align-items: center; gap: 8px; text-align: left; }
  .escolher .tx { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .escolher .tx.vazio { color: var(--sv-suave); }
  .lista-tipos { background: var(--sv-sup); border: 1px solid var(--sv-campo-borda); border-radius: 10px; box-shadow: 0 8px 24px rgba(10, 35, 66, .16); padding: 4px 0;
    display: flex; flex-direction: column; max-height: 360px; overflow: auto; }
  .lista-tipos button { display: flex; align-items: center; gap: 9px; min-height: 34px; padding: 0 12px; border: 0; background: transparent; font-size: 13.5px; color: var(--sv-titulo);
    text-align: left; color: var(--sv-titulo); }
  .lista-tipos button :global(svg) { color: #0F766E; flex: none; }
  .lista-tipos .n { flex: 1; font-weight: 500; }
  .lista-tipos .ex { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 55%; }
  .lista-tipos .marcado, .lista-tipos button:hover, .lista-tipos button:focus-visible { background: #FFF8E1; outline: none; }
  .lista-tipos .marcado .n { font-weight: 700; }
  .aviso-nota { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #8A5A00; }
  .sub-cel { font-weight: 400; font-size: 12px; color: var(--sv-suave); }
  .bts { display: flex; gap: 10px; }
  .erro { font-size: 13px; color: #B91C1C; }
  .txt { font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .txt strong { color: var(--sv-titulo); }
  .txt.suave { font-size: 12px; color: var(--sv-suave); }
  .prazo { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: var(--sv-texto); }
  .prazo :global(svg) { color: var(--sv-icone); flex: none; }
  .prazo strong { color: var(--sv-titulo); }
  .passos { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .passos li { display: flex; align-items: center; gap: 10px; min-height: 34px; }
  .passos li + li { border-top: 1px solid var(--sv-linha); }
  .passos .pn { flex: 1; min-width: 0; font-size: 13px; font-weight: 600; color: var(--sv-titulo); }
  .passos .pn.agora { font-weight: 700; }
  .passos .pd { font-size: 12px; color: var(--sv-suave); white-space: nowrap; }
  .bola { width: 22px; height: 22px; border-radius: 11px; flex: none; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800; box-sizing: border-box; }
  .bola.ok { background: #166534; color: #FFFFFF; }
  .bola.agora { background: #FFB800; color: #0A2342; }
  .bola.depois { border: 1.5px solid var(--sv-campo-borda); color: var(--sv-suave); }
</style>
