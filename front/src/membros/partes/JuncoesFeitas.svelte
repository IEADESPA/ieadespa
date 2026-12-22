<!-- Aba 3 de Fichas repetidas (r37-repetidas): as JUNÇÕES FEITAS no escopo de quem vê, as mais novas primeiro — quem juntou, quantos registros passaram e se
     ainda dá para desfazer. Desfazer é só da Secretaria Geral, em até 30 dias; pede o motivo e a confirmação de quem é (a casca pede a senha: 428). Se mexeram
     na ficha que ficou depois da junção, a Geral desfaz assim mesmo e o que mudou depois fica como está: a tela diz o quê, para ela conferir (a decisão do
     responsável de 17/12/2026; antes, não dava para desfazer). A congregação e a área veem a regra ao lado. -->
<script lang="ts">
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { plural } from "../../comum/formato";
  import Avatar from "../../comum/Avatar.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Estado from "../../comum/Estado.svelte";
  import OQueAcontece from "./OQueAcontece.svelte";
  import { ir } from "../estado.svelte";
  import type { CaixaRepetidas, EscopoRepetidas, JuncaoFeita } from "../tipos";
  import type { TomChip } from "../../comum/tipos";

  interface Props { caixa: CaixaRepetidas<JuncaoFeita>; dias: number; nivel: EscopoRepetidas["nivel"]; celular: boolean; ontentar: () => void; ondesfeita: () => void }
  let { caixa, dias, nivel, celular, ontentar, ondesfeita }: Props = $props();

  const geral = $derived(nivel === "GERAL");
  let escolhida = $state<number | null>(null);
  const desfazendo = $derived(geral ? (caixa.itens.find((j) => j.juncaoId === escolhida && j.podeDesfazer) ?? null) : null);
  let motivo = $state("");
  let erroMotivo = $state("");
  let ocupado = $state(false);

  /** "2027-01-12" -> "12/01" */
  const ddmm = (iso: string | null): string => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? ""); return m ? `${m[3]}/${m[2]}` : ""; };
  const registros = (n: number) => `${n} ${plural(n, "registro passou", "registros passaram")}`;
  const faltam = (n: number) => (n <= 0 ? "termina hoje" : n === 1 ? "falta 1 dia" : `faltam ${n} dias`);
  const mexeram = (j: JuncaoFeita) => (j.mexeuEm ? `mexeram na ficha em ${ddmm(j.mexeuEm)}` : "mexeram na ficha depois");
  const emLista = (itens: readonly string[]) => new Intl.ListFormat("pt-BR", { style: "long", type: "conjunction" }).format(itens);
  /** a terceira linha: quando e quem juntou, quantos registros passaram e (em vermelho, se não dá mais) até quando dá para desfazer */
  function nota(j: JuncaoFeita): { base: string; fim: string; verm: boolean } {
    const quando = `juntadas em ${ddmm(j.juntadaDia)}`;
    if (j.estado === "DESFEITA") return { base: `${quando} · desfeita em ${ddmm(j.desfeitaDia)} pela Secretaria Geral${j.motivoDesfazer ? ` · motivo: ${j.motivoDesfazer}` : ""}`, fim: "", verm: false };
    const base = `${quando}${j.juntadaPor ? ` por ${j.juntadaPor}` : ""} · ${registros(j.registrosMovidos)}`;
    if (j.estado === "PODE") return { base, fim: `até ${ddmm(j.prazoAte)} · ${faltam(j.faltamDias)}`, verm: false };
    if (j.estado === "MEXEU") return { base, fim: `até ${ddmm(j.prazoAte)} · ${faltam(j.faltamDias)} · ${mexeram(j)}`, verm: false };
    if (j.estado === "OCUPADO") return { base, fim: `o número ${j.sai} já é de outra pessoa`, verm: true };
    return { base, fim: `passou dos ${dias} dias em ${ddmm(j.prazoAte)}`, verm: true };
  }
  /** a etiqueta da direita (a Geral, na que dá para desfazer, tem o botão) */
  function etiqueta(j: JuncaoFeita): { texto: string; tom: TomChip } | null {
    if (j.estado === "DESFEITA") return { texto: `desfeita em ${ddmm(j.desfeitaDia)}`, tom: "roxo" };
    if (!geral) {
      if (j.estado === "PODE" || j.estado === "MEXEU") return { texto: `até ${ddmm(j.prazoAte)}`, tom: "info" };
      return { texto: j.estado === "PRAZO" ? "passou do prazo" : "não dá mais", tom: "atrasado" };
    }
    if (j.estado === "PODE" || j.estado === "MEXEU") return desfazendo?.juncaoId === j.juncaoId ? { texto: "desfazendo", tom: "pendente" } : null;
    if (j.estado === "OCUPADO") return { texto: "não dá: número já usado", tom: "atrasado" };
    return { texto: `passou dos ${dias} dias`, tom: "atrasado" };
  }

  function abrir(j: JuncaoFeita) { escolhida = j.juncaoId; motivo = ""; erroMotivo = ""; }
  function desistir() { escolhida = null; motivo = ""; erroMotivo = ""; }
  async function desfazer(j: JuncaoFeita) {
    const txt = motivo.trim();
    if (txt.length < 5) { erroMotivo = "Escreva o motivo (de 5 a 300 letras)."; return; }
    if (ocupado) return;
    ocupado = true;
    const r = await pedir<{ mensagem?: string }>("/fichas-repetidas/desfazer", { metodo: "POST", corpo: { juncaoId: j.juncaoId, motivo: txt } });
    ocupado = false;
    if (!r.ok) { avisarFalha(r); if (r.status === 409) ondesfeita(); return; }
    ponte().avisar(r.dados.mensagem ?? `Junção desfeita: a ficha ${j.sai} voltou.`, "sucesso");
    escolhida = null; motivo = ""; erroMotivo = "";
    ondesfeita();
  }
  /** o que volta para a ficha que sai e, na que ficou, o de antes da junção — menos o que não fica guardado (o CPF): ela fica sem, e a Geral cadastra de novo */
  function textoDaVolta(j: JuncaoFeita): string {
    const aoDeAntes = j.voltamParaASai.filter((x) => !j.ficaSemAoDesfazer.includes(x) && !j.semComoAntes.includes(x));
    return `O que a ${j.fica} recebeu depois da junção e era da ${j.sai} (${emLista(j.voltamParaASai)}) volta para a ${j.sai}.`
      + (aoDeAntes.length ? ` Na ${j.fica}, ${emLista(aoDeAntes)} ${plural(aoDeAntes.length, "volta", "voltam")} ao de antes da junção.` : "")
      + (j.semComoAntes.length ? ` A ${j.fica} fica sem ${emLista(j.semComoAntes)}, como era antes da junção.` : "")
      + (j.ficaSemAoDesfazer.length ? ` A ${j.fica} fica sem ${emLista(j.ficaSemAoDesfazer)} (o de antes não fica guardado): cadastre de novo.` : "");
  }
  const resto = $derived(Math.max(0, caixa.total - caixa.itens.length));
  /** a primeira linha: as duas voltam como eram, menos o que não volta (o CPF que não fica guardado, #201) e o que mudou depois */
  function textoDasDuas(j: JuncaoFeita): string {
    const semCpf = j.ficaSemAoDesfazer.length ? `o ${emLista(j.ficaSemAoDesfazer)} da ${j.fica}` : "";
    if (!j.editadosDepois.length) return semCpf ? `As duas fichas voltam como eram (a ${j.fica} e a ${j.sai}), menos ${semCpf}.` : `As duas fichas voltam como eram: a ${j.fica} e a ${j.sai}.`;
    return `As duas fichas voltam como eram (a ${j.fica} e a ${j.sai}), menos ${semCpf ? `${semCpf} e o que mudou depois nela` : `o que mudou depois na ${j.fica}`}: ${emLista(j.editadosDepois)} ${
      plural(j.editadosDepois.length, "fica como está", "ficam como estão")}. Confira as duas fichas depois.`;
  }
  const vai = (j: JuncaoFeita) => [
    { icone: "pessoas", texto: textoDasDuas(j) },
    ...(j.voltamParaASai.length ? [{ icone: "transferir", texto: textoDaVolta(j) }] : []),
    { icone: "transferir", texto: j.registrosMovidos === 0 ? `Nenhum registro passou para a ${j.fica}.`
      : j.registrosMovidos === 1 ? `O registro que passou volta para a ${j.sai}.` : `Os ${j.registrosMovidos} registros que passaram voltam para a ${j.sai}.` },
    { icone: "cartao", texto: "A credencial cancelada na junção continua cancelada." }
  ];
</script>

{#if caixa.erro}<Estado tipo="erro" texto={caixa.erro} {ontentar} />
{:else if !caixa.lido}<div class="r-caixa pad"><Estado tipo="carregando" linhas={3} /></div>
{:else}
  <div class="r-dois" class:celular class:geral>
    {#if !caixa.itens.length}<div class="r-caixa pad"><Estado tipo="vazio" texto="Nenhuma junção de fichas no seu escopo." /></div>
    {:else}
      <div class="r-caixa">
        <ul class="r-lista">
          {#each caixa.itens as j (j.juncaoId)}
            {@const e = etiqueta(j)}
            {@const t = nota(j)}
            {@const sel = desfazendo?.juncaoId === j.juncaoId}
            <li class="jun" class:r-sel={sel}>
              <Avatar nome={j.nome} tam={celular ? 28 : 32} />
              <div class="tx">
                <button type="button" class="nome" onclick={() => ir({ tela: "ficha", id: j.fica, secao: "resumo" })}>{j.nome}</button>
                <small class="sv-num">a {j.sai} entrou na {j.fica} · {j.congregacao ?? "sem congregação"}</small>
                {#if !celular}<span class="nota sv-num">{t.base}{#if t.fim}{" · "}<span class:verm={t.verm}>{t.fim}</span>{/if}</span>{/if}
              </div>
              <span class="acao">
                {#if e}<Chip tom={e.tom}>{e.texto}</Chip>
                {:else if j.podeDesfazer}<Botao tipo="perigo" tam="pequeno" onclick={() => abrir(j)}>Desfazer</Botao>{/if}
              </span>
            </li>
          {/each}
        </ul>
        {#if resto > 0}<p class="r-pe sv-num">+ {resto} {plural(resto, "junção", "junções")} · as mais novas primeiro</p>{/if}
      </div>
    {/if}

    {#if desfazendo}
      {@const j = desfazendo}
      <section class="r-cartao" aria-labelledby="tit-desfazer">
        <div class="r-topo"><h2 id="tit-desfazer">{celular ? `Desfazer: ${j.nome}` : `Desfazer a junção de ${j.nome}`}</h2><Chip tom="info">até {ddmm(j.prazoAte)}</Chip></div>
        <OQueAcontece itens={vai(j)} {celular} />
        <label class="r-rot" for="motivo-desfazer">O motivo<span class="obr" aria-hidden="true">*</span></label>
        <textarea id="motivo-desfazer" class="r-campo" rows="2" maxlength="300" required aria-invalid={erroMotivo ? true : undefined}
          aria-describedby={erroMotivo ? "erro-desfazer" : undefined} bind:value={motivo} oninput={() => (erroMotivo = "")}></textarea>
        {#if erroMotivo}<small id="erro-desfazer" class="erro">{erroMotivo}</small>{/if}
        <div class="botoes">
          <span class="cresce"><Botao tipo="perigo" icone="voltar" largo {ocupado} onclick={() => void desfazer(j)}>Desfazer a junção</Botao></span>
          <button type="button" class="r-desistir" onclick={desistir}>Desistir</button>
        </div>
      </section>
    {:else}
      <section class="r-cartao" aria-labelledby="tit-quem-desfaz">
        <div class="r-topo"><h2 id="tit-quem-desfaz">Quem desfaz uma junção</h2></div>
        <p class="regra">Só a Secretaria Geral, em até {dias} dias. Se mexeram na ficha depois, o que mudou fica como está, para conferir. O motivo fica registrado.</p>
        <p class="r-nota">{nivel === "LOCAL" ? `Juntou por engano? Peça à Secretaria Geral: ela desfaz em até ${dias} dias.` : "A área vê as junções das congregações dela; quem desfaz é a Geral."}</p>
      </section>
    {/if}
  </div>
{/if}

<style>
  .pad { padding: 14px 18px; }
  .r-dois { grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); }
  .r-dois.geral { grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); }
  ul.r-lista { padding: 0 14px; }

  .jun { display: flex; align-items: center; gap: 10px; padding: 8px 0; }
  .jun + .jun { border-top: 1px solid var(--sv-linha); }
  .jun.r-sel { margin: 0 -14px; padding: 8px 14px; }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .nome {
    border: 0; background: transparent; padding: 0; font: inherit; text-align: left; cursor: pointer; font-size: 13.5px; font-weight: 600; color: var(--sv-titulo);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;
  }
  @media (hover: hover) { .nome:hover { text-decoration: underline; } }
  .nome:focus-visible { outline: 2px solid var(--sv-mod); outline-offset: 2px; border-radius: 4px; }
  .tx small { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nota { font-size: 12px; color: var(--sv-texto); margin-top: 1px; }
  .verm { color: var(--sv-atr); }
  .acao { flex: none; display: flex; justify-content: flex-end; }
  .regra { font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .erro { font-size: 12px; font-weight: 600; color: var(--sv-atr); }
  .botoes { display: flex; gap: 10px; align-items: center; }
  .cresce { flex: 1; min-width: 0; display: flex; }
  .botoes :global(button.b) { height: 40px; font-size: 14px; border-radius: 10px; border-width: 1.5px; }

  .celular.r-dois, .celular.r-dois.geral { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .celular ul.r-lista { padding: 0 12px; }
  .celular .jun { min-height: 50px; padding: 0; }
  .celular .jun.r-sel { margin: 0 -12px; padding: 0 12px; }
  .celular .botoes :global(button.b) { height: 42px; }
</style>
