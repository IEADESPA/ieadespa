<!-- Uma despesa aberta à direita da lista (rodada 38, "r38-acompanhar"): a que falta a nota ("Anexar a nota": a foto, "Guardar a nota"), a que
     nasceu sozinha ("Conferir e mandar": o valor deste mês, a data, o boleto, "Repete todo mês", "Não houve este mês") e as outras, só para ver
     (os fatos, com quem cadastrou, o que a Geral fez e a nota). Quem só vê as despesas lê, sem os botões. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { avisarFalha } from "../../../comum/api";
  import Estado from "../../../comum/Estado.svelte";
  import Icone from "../../../comum/Icone.svelte";
  import { ponte } from "../../../comum/ponte";
  import type { Comprovante } from "../../caixa";
  import { emReais, mesVizinho, nomeDoMes, soValor } from "../../lancamentos";
  import { dm } from "../../saldos";
  import { anexarNota, conferirNasceu, dataTexto, ETIQUETA_NASCEU, etiquetaDaSituacao, lerArquivoDaDespesa, naoHouve, oQueAGeralFez, quandoTexto, tituloDa, verDespesa,
    type Despesa, type DespesaInteira, type Nasceu } from "../../despesas";
  import Foto from "./Foto.svelte";
  import Valor from "./Valor.svelte";

  interface Props {
    celular: boolean;
    alvo: { readonly k: "despesa"; readonly d: Despesa } | { readonly k: "nasceu"; readonly n: Nasceu };
    congregacao: string;
    cadastra: boolean;
    onfeito: () => void;
  }
  let { celular, alvo, congregacao, cadastra, onfeito }: Props = $props();

  let inteira = $state.raw<DespesaInteira | null>(null);
  let falha = $state("");
  let arquivo = $state.raw<Comprovante | null>(null);
  let erro = $state("");
  let gravando = $state(false);
  const n0 = untrack(() => (alvo.k === "nasceu" ? alvo.n : null));
  let valor = $state(n0 ? (n0.valor / 100).toFixed(2).replace(".", ",") : "");
  let dia = $state(n0?.dia ?? "");
  let repete = $state(true);

  // a que nasceu: o "ver" da última da série diz desde quando repete e quem marcou (a linha "Repete" do desenho)
  let serie = $state.raw<DespesaInteira["serie"]>(null);
  $effect(() => {
    if (alvo.k !== "nasceu" || !alvo.n.ultimaId) return;
    const id = alvo.n.ultimaId;
    untrack(() => void (async () => {
      const r = await verDespesa(id);
      if (r.ok) serie = r.dados.despesa.serie ?? null;
    })());
  });
  $effect(() => {
    if (alvo.k !== "despesa") return;
    const id = alvo.d.id;
    untrack(() => void (async () => {
      const r = await verDespesa(id);
      if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
      inteira = r.dados.despesa;
    })());
  });

  async function abrirArquivo(qual: "nota" | "comprovante"): Promise<void> {
    if (alvo.k !== "despesa") return;
    const r = await lerArquivoDaDespesa(alvo.d.id, qual);
    if (!r.ok) { avisarFalha(r); return; }
    window.open(r.dados.url, "_blank", "noopener");
  }
  async function guardarNota(): Promise<void> {
    if (alvo.k !== "despesa" || !arquivo || gravando) { if (!arquivo) erro = "Tire a foto da nota ou escolha o arquivo."; return; }
    gravando = true;
    const r = await anexarNota(alvo.d.id, arquivo);
    gravando = false;
    if (!r.ok) { erro = r.mensagem; return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    onfeito();
  }
  async function mandar(): Promise<void> {
    if (alvo.k !== "nasceu" || gravando) return;
    gravando = true;
    erro = "";
    const r = await conferirNasceu(alvo.n.serieId, valor, dia, repete, arquivo);
    gravando = false;
    if (!r.ok) { erro = r.mensagem; return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    onfeito();
  }
  async function naoHouveEsteMes(): Promise<void> {
    if (alvo.k !== "nasceu" || gravando) return;
    gravando = true;
    erro = "";
    const r = await naoHouve(alvo.n.serieId);
    gravando = false;
    if (!r.ok) { erro = r.mensagem; return; }
    ponte().avisar(r.dados.mensagem, "sucesso");
    onfeito();
  }
</script>

{#snippet fatos(linhas: readonly (readonly [string, string])[])}
  <dl class="fatos" class:cel={celular}>{#each linhas as f (f[0])}<div class="f"><dt>{f[0]}</dt><dd>{f[1]}</dd></div>{/each}</dl>
{/snippet}

{#if alvo.k === "nasceu"}
  {@const n = alvo.n}
  {@const pagou = n.quemPaga === "CONGREGACAO"}
  {@const antes = nomeDoMes(mesVizinho(n.serieMes, -1))}
  <section class="car" aria-label="Conferir e mandar">
    <div class="car-topo"><h2>{celular ? tituloDa(n.tipo, nomeDoMes(n.serieMes), true) : `${n.tipo} · ${n.detalhe}`}</h2>
      <span class="etq {ETIQUETA_NASCEU.tom}">{ETIQUETA_NASCEU.texto}</span></div>
    <div class="corpo">
      {@render fatos([["Nasceu em", celular ? `01/${n.serieMes.slice(5, 7)}, sozinha` : `01/${n.serieMes.slice(5, 7)}, sozinha, da de ${antes}`],
        ["O último valor", celular ? `${emReais(n.valor)}, em ${antes}` : `${emReais(n.valor)}, o de ${antes}`],
        ...(serie?.desde ? [["Repete", celular || !serie.por ? `desde ${dataTexto(serie.desde)}` : `desde ${dataTexto(serie.desde)}, marcado por ${serie.por}`] as const] : [])])}
      {#if cadastra}
        <div class="grade">
          <label class="campo"><span class="rot">Valor deste mês<span class="obrig">*</span></span>
            <span class="dinheiro"><span aria-hidden="true">R$</span><input type="text" inputmode="decimal" value={valor} oninput={(e) => (valor = soValor((e.currentTarget as HTMLInputElement).value))} /></span>
            {#if !celular}<span class="dica">veio diferente: corrija</span>{/if}</label>
          <label class="campo"><span class="rot">{pagou ? "Pago em" : "Vence em"}<span class="obrig">*</span></span>
            <input type="date" value={dia} oninput={(e) => (dia = (e.currentTarget as HTMLInputElement).value)} /></label>
        </div>
        <Foto rotulo={pagou ? "A nota ou o recibo" : "O boleto"} {arquivo} onarquivo={(a) => (arquivo = a)} onerro={(m) => (erro = m)} />
        <button type="button" class="repete" class:on={repete} role="switch" aria-checked={repete} onclick={() => (repete = !repete)}>
          <span class="chave" class:on={repete}><span></span></span>
          <span class="t"><strong>Repete todo mês</strong>{#if !celular}<span>{repete ? "o mês que vem nasce de novo com este valor, para você conferir e mandar a nota" : "desligada: o mês que vem não nasce mais"}</span>{/if}</span>
        </button>
        {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
        <div class="bts">
          <button type="button" class="bt-ouro" style:flex="1.6" disabled={gravando} aria-busy={gravando} onclick={() => void mandar()}><Icone nome="check" tam={18} traco={2.2} />Mandar à Tesouraria Geral</button>
          {#if !celular}<button type="button" class="linha-bt" style:flex="1" disabled={gravando} onclick={() => void naoHouveEsteMes()}><Icone nome="fechar" tam={17} traco={2} />Não houve este mês</button>{/if}
        </div>
        {#if celular}<button type="button" class="linha-bt" disabled={gravando} onclick={() => void naoHouveEsteMes()}><Icone nome="fechar" tam={17} traco={2} />Não houve este mês</button>{/if}
      {/if}
    </div>
  </section>
{:else}
  {@const d = alvo.d}
  {@const e = etiquetaDaSituacao(d)}
  <section class="car" aria-label={d.faltaNota && cadastra ? "Anexar a nota" : `${d.tipo} · ${d.detalhe}`}>
    <div class="car-topo"><h2>{tituloDa(d.tipo, d.detalhe, celular)}</h2><span class="etq {e.tom}">{e.texto}</span></div>
    <div class="corpo">
      <Valor c={d.valor} tam={celular ? 22 : 24} />
      {#if falha}<Estado tipo="erro" texto={falha} />
      {:else if !inteira}<Estado tipo="carregando" linhas={3} />
      {:else}
        {@const pagou = inteira.quemPaga === "CONGREGACAO"}
        {@const cad = inteira.cadastrada}
        {@render fatos([["O detalhe", inteira.detalhe], [pagou ? "Pago em" : "Vence em", pagou ? `${dm(inteira.dia)}, por ${congregacao}` : dm(inteira.dia)],
          ["A Geral", oQueAGeralFez(inteira, celular)],
          ["Cadastrada", celular ? `${quandoTexto(cad.em)}${cad.por ? `, ${cad.por}` : ""}` : `${quandoTexto(cad.em, true)}${cad.por ? `, por ${cad.por}` : ""}${inteira.pelaArea ? " (pela área)" : ""}`]])}
        {#if inteira.foraDoPrazo}<div class="aviso-alerta"><Icone nome="alerta" tam={17} traco={2} /><div>Cadastrada depois do dia 5: entrou no mês seguinte, com advertência.</div></div>{/if}
        {#if (inteira.nota || inteira.comprovante) && !(d.faltaNota && cadastra)}
          <div class="anexos">
            {#if inteira.nota}<button type="button" class="arq" onclick={() => void abrirArquivo("nota")}><span class="doc"><Icone nome="doc" tam={18} traco={2} /></span>
              <span class="t"><strong>{inteira.nota.arquivo}</strong><span>a nota, mandada por {congregacao}</span></span></button>{/if}
            {#if inteira.comprovante}<button type="button" class="arq" onclick={() => void abrirArquivo("comprovante")}><span class="doc"><Icone nome="doc" tam={18} traco={2} /></span>
              <span class="t"><strong>{inteira.comprovante.arquivo}</strong><span>o comprovante, anexado pela Geral</span></span></button>{/if}
          </div>
        {/if}
        {#if d.faltaNota && cadastra}
          <Foto rotulo="A nota" nota={arquivo ? "chegou hoje" : ""} {arquivo} onarquivo={(a) => (arquivo = a)} onerro={(m) => (erro = m)} />
          {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
          <button type="button" class="bt-ouro" disabled={gravando} aria-busy={gravando} onclick={() => void guardarNota()}><Icone nome="check" tam={18} traco={2.2} />Guardar a nota</button>
          <span class="nota">{celular ? "Com a nota, sai de “falta a nota”." : "Com a nota, a despesa sai de “falta a nota” e vai ao Conselho Fiscal para conferir."}</span>
        {/if}
      {/if}
    </div>
  </section>
{/if}

<style>
  .corpo { display: flex; flex-direction: column; gap: 10px; padding-top: 4px; }
  .grade { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .bts { display: flex; gap: 10px; }
  .erro { font-size: 13px; color: #B91C1C; }
  .anexos { display: flex; flex-direction: column; gap: 6px; }
  .fatos { display: flex; flex-direction: column; margin: 0; }
  .fatos .f { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 10px; padding: 6px 0; }
  .fatos.cel .f { grid-template-columns: 96px minmax(0, 1fr); padding: 5px 0; }
  .fatos .f + .f { border-top: 1px solid var(--sv-linha); }
  .fatos dt { font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; }
  .fatos dd { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-titulo); line-height: 1.4; min-width: 0; }
</style>
