<!-- 11. FICHAS REPETIDAS, como aprovada na rodada 37 (r37-repetidas, 08/12/2026): quatro abas, cada uma numa tela — "Parecem a mesma pessoa" (as duplas,
     com "Comparar"), "Números a conferir" (a importação deu número novo), "Junções feitas" (desfazer: só a Secretaria Geral) e "Marcar duas fichas".
     No notebook, as abas com o número de cada uma; no celular, as pílulas. As três listas são lidas ao abrir (os números das abas). -->
<script lang="ts">
  import { pedir } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { plural } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import { ir, lerContadores, type AbaRepetidas } from "../estado.svelte";
  import type { CaixaRepetidas, DuplaRepetida, EscopoRepetidas, FatoRotulado, JuncaoFeita, NumeroAConferir } from "../tipos";
  import ParecemAMesma from "../partes/ParecemAMesma.svelte";
  import NumerosAConferir from "../partes/NumerosAConferir.svelte";
  import JuncoesFeitas from "../partes/JuncoesFeitas.svelte";
  import MarcarRepetidas from "../partes/MarcarRepetidas.svelte";

  interface Props { aba: AbaRepetidas; celular: boolean }
  let { aba, celular }: Props = $props();

  const sessao = ponte().sessao();
  let escopo = $state<EscopoRepetidas | null>(null);
  // até o escopo chegar do servidor, o nível vem da sessão (o servidor confere tudo de novo)
  const nivel = $derived<EscopoRepetidas["nivel"]>(escopo?.nivel ?? (sessao.geral ? "GERAL" : String(sessao.nivel ?? "").toUpperCase() === "AREA" ? "AREA" : "LOCAL"));

  const duplas = $state<CaixaRepetidas<DuplaRepetida>>({ itens: [], total: 0, lido: false, erro: "" });
  const numeros = $state<CaixaRepetidas<NumeroAConferir> & { ondeEstao: FatoRotulado[] }>({ itens: [], total: 0, lido: false, erro: "", ondeEstao: [] });
  const juncoes = $state<CaixaRepetidas<JuncaoFeita> & { dias: number }>({ itens: [], total: 0, lido: false, erro: "", dias: 30 });

  async function lerDuplas() {
    duplas.erro = "";
    const r = await pedir<{ itens: DuplaRepetida[]; total: number; escopo: EscopoRepetidas }>("/fichas-repetidas");
    if (!r.ok) { duplas.erro = r.mensagem; return; }
    Object.assign(duplas, { itens: [...r.dados.itens], total: Number(r.dados.total) || 0, lido: true });
    escopo = r.dados.escopo ?? null;
  }
  async function lerNumeros() {
    numeros.erro = "";
    const r = await pedir<{ itens: NumeroAConferir[]; total: number; ondeEstao?: FatoRotulado[] }>("/fichas-repetidas/numeros");
    if (!r.ok) { numeros.erro = r.mensagem; return; }
    Object.assign(numeros, { itens: [...r.dados.itens], total: Number(r.dados.total) || 0, ondeEstao: [...(r.dados.ondeEstao ?? [])], lido: true });
  }
  async function lerJuncoes() {
    juncoes.erro = "";
    const r = await pedir<{ itens: JuncaoFeita[]; total: number; diasParaDesfazer: number }>("/fichas-repetidas/juncoes");
    if (!r.ok) { juncoes.erro = r.mensagem; return; }
    Object.assign(juncoes, { itens: [...r.dados.itens], total: Number(r.dados.total) || 0, dias: Number(r.dados.diasParaDesfazer) || 30, lido: true });
  }
  void lerDuplas();
  void lerNumeros();
  void lerJuncoes();

  // desfazer devolve a dupla à lista; marcar põe uma dupla nova; conferir tira um número: as abas e o menu se atualizam
  function depoisDeDesfazer() { void lerJuncoes(); void lerDuplas(); void lerContadores(); }
  function depoisDeMarcar() { void lerDuplas(); void lerContadores(); }
  function depoisDeConferir() { void lerNumeros(); void lerContadores(); }

  const ABAS: readonly { chave: AbaRepetidas; rotulo: string; curto: string; peso: number }[] = [
    { chave: "parecidas", rotulo: "Parecem a mesma pessoa", curto: "Parecidas", peso: 1.15 },
    { chave: "numeros", rotulo: "Números a conferir", curto: "Números", peso: 1.1 },
    { chave: "juncoes", rotulo: "Junções feitas", curto: "Junções", peso: 1 },
    { chave: "marcar", rotulo: "Marcar duas fichas", curto: "Marcar", peso: 0.85 }
  ];
  const conta = (k: AbaRepetidas): number | null =>
    k === "parecidas" ? (duplas.lido ? duplas.total : null) : k === "numeros" ? (numeros.lido ? numeros.total : null) : k === "juncoes" ? (juncoes.lido ? juncoes.total : null) : null;
  const trocar = (k: AbaRepetidas) => { if (k !== aba) ir({ tela: "repetidas", aba: k }, true); };
  // as setas trocam de aba (o padrão das abas para quem usa o teclado)
  function teclas(ev: KeyboardEvent) {
    if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
    const i = ABAS.findIndex((x) => x.chave === aba);
    const prox = ABAS[(i + (ev.key === "ArrowRight" ? 1 : ABAS.length - 1)) % ABAS.length];
    if (!prox) return;
    ev.preventDefault();
    trocar(prox.chave);
    queueMicrotask(() => document.getElementById(`aba-rep-${prox.chave}`)?.focus());
  }

  // o alto da tela: quem vê, a frase da tela e o dia de hoje (Brasília)
  const hoje = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date());
  const quemVe = $derived.by(() => {
    if (nivel === "GERAL") return "Secretaria Geral · a igreja toda";
    const n = escopo?.congregacoes ?? 0;
    if (nivel === "AREA") return `${escopo?.area ?? "Área"}${n ? ` · ${n} ${plural(n, "congregação", "congregações")}` : ""}`;
    return escopo?.congregacao ? `Congregação ${escopo.congregacao}` : n > 1 ? `${n} congregações` : "";
  });
  const sub = $derived(`${quemVe ? `${quemVe} · ` : ""}a mesma pessoa em duas fichas: junte antes da assembleia geral · ${hoje}`);
</script>

<div class="rep" class:celular>
  {#if !celular}
    <Cabecalho titulo="Fichas repetidas" {sub} />
    <div class="abas" role="tablist" aria-label="Fichas repetidas" tabindex="-1" onkeydown={teclas}>
      {#each ABAS as a (a.chave)}
        {@const n = conta(a.chave)}
        <button type="button" role="tab" id="aba-rep-{a.chave}" aria-selected={aba === a.chave} aria-controls="painel-rep" tabindex={aba === a.chave ? 0 : -1} onclick={() => trocar(a.chave)}>
          {a.rotulo}{#if n !== null}<span class="n sv-num">{n}</span>{/if}
        </button>
      {/each}
    </div>
  {:else}
    <div class="pils" role="tablist" aria-label="Fichas repetidas" tabindex="-1" onkeydown={teclas}>
      {#each ABAS as a (a.chave)}
        {@const n = conta(a.chave)}
        <button type="button" role="tab" id="aba-rep-{a.chave}" aria-selected={aba === a.chave} aria-controls="painel-rep" aria-label={a.rotulo} tabindex={aba === a.chave ? 0 : -1}
          style:flex-grow={a.peso} onclick={() => trocar(a.chave)}>
          {a.curto}{#if n !== null}<span class="n sv-num">{n}</span>{/if}
        </button>
      {/each}
    </div>
  {/if}

  <div class="painel" id="painel-rep" role="tabpanel" aria-labelledby="aba-rep-{aba}">
    {#if aba === "parecidas"}
      <ParecemAMesma caixa={duplas} {nivel} {escopo} {celular} ontentar={() => void lerDuplas()} />
    {:else if aba === "numeros"}
      <NumerosAConferir caixa={numeros} ondeEstao={numeros.ondeEstao} {nivel} {celular} ontentar={() => void lerNumeros()} onconferido={depoisDeConferir} />
    {:else if aba === "juncoes"}
      <JuncoesFeitas caixa={juncoes} dias={juncoes.dias} {nivel} {celular} ontentar={() => void lerJuncoes()} ondesfeita={depoisDeDesfazer} />
    {:else}
      <MarcarRepetidas {nivel} {escopo} {celular} onmarcada={depoisDeMarcar} />
    {/if}
  </div>
</div>

<style>
  .rep { display: flex; flex-direction: column; gap: 14px; }
  .painel { display: flex; flex-direction: column; gap: 12px; min-width: 0; }

  /* as abas do notebook (r37Abas): a escolhida em negrito com a faixa azul do Membros; o número no círculo (dourado na escolhida) */
  .abas { display: flex; gap: 2px; border-bottom: 1px solid var(--sv-borda); margin-top: -4px; }
  .abas button {
    height: 38px; padding: 0 14px; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; border: 0; background: transparent; cursor: pointer;
    font: inherit; font-size: 14px; font-weight: 500; color: var(--sv-suave); -webkit-tap-highlight-color: transparent;
  }
  .abas button[aria-selected="true"] { font-weight: 700; color: var(--sv-titulo); box-shadow: inset 0 -3px 0 var(--sv-mod); }
  @media (hover: hover) { .abas button:hover:not([aria-selected="true"]) { color: var(--sv-titulo); } }
  .abas button:focus-visible { outline: 2px solid var(--sv-mod); outline-offset: -2px; border-radius: 6px; }
  .abas .n {
    min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; box-sizing: border-box; font-size: 11.5px; font-weight: 800; display: inline-flex; align-items: center;
    justify-content: center; background: var(--sv-fundo); color: var(--sv-suave); border: 1px solid var(--sv-borda);
  }
  .abas button[aria-selected="true"] .n { background: var(--sv-ouro); color: #0A2342; border-color: var(--sv-ouro); }

  /* as pílulas do celular (r37Pils): cabem na largura; a escolhida no marinho com o número dourado */
  .pils { display: flex; gap: 6px; }
  .pils button {
    position: relative; flex: 1 1 0; min-width: 0; height: 32px; border-radius: 16px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;
    gap: 4px; padding: 0 6px; font: inherit; font-size: 12.5px; font-weight: 700; white-space: nowrap; cursor: pointer; border: 1px solid var(--sv-borda);
    color: var(--sv-texto); background: var(--sv-sup); -webkit-tap-highlight-color: transparent; touch-action: manipulation;
  }
  /* o alvo do dedo passa de 44 px sem mudar o desenho */
  .pils button::after { content: ""; position: absolute; inset: -6px 0; }
  .pils .n { font-size: 11px; font-weight: 800; color: var(--sv-suave); }
  .pils button[aria-selected="true"] { background: #0A2342; border-color: #0A2342; color: #FFFFFF; }
  .pils button[aria-selected="true"] .n { color: #FFB800; }
  :global(html[data-tema="escuro"]) .pils button[aria-selected="true"] { background: var(--sv-ouro); border-color: var(--sv-ouro); color: #0A2342; }
  :global(html[data-tema="escuro"]) .pils button[aria-selected="true"] .n { color: #0A2342; }
  .pils button:focus-visible { outline: 2px solid var(--sv-mod); outline-offset: 2px; }

  /* as peças que as quatro abas dividem (só dentro desta tela) */
  .rep :global(.r-caixa) { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; min-width: 0; }
  :where(.rep) :global(.r-lista) { list-style: none; margin: 0; padding: 0; }
  .rep :global(.r-pe) { display: flex; align-items: center; min-height: 36px; padding: 0 16px; border-top: 1px solid var(--sv-linha); font-size: 12.5px; color: var(--sv-suave); }
  :where(.rep) :global(.r-cartao) {
    background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); padding: 11px 14px; display: flex; flex-direction: column; gap: 8px; min-width: 0;
  }
  .rep :global(.r-cartao h2) { margin: 0; font-size: 15px; font-weight: 700; color: var(--sv-titulo); flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rep :global(.r-topo) { display: flex; align-items: center; gap: 8px; min-height: 24px; }
  .rep :global(.r-nota) { font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .rep :global(.r-dois) { display: grid; gap: 14px; align-items: start; }
  .rep :global(.r-sel) { background: var(--sv-alerta-fundo); box-shadow: inset 3px 0 0 var(--sv-ouro); }
  .rep :global(.r-rot) { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .rep :global(.r-rot .obr) { color: var(--sv-atr); }
  .rep :global(.r-rot .opc) { font-weight: 400; color: var(--sv-suave); }
  .rep :global(.r-campo) {
    width: 100%; min-height: 38px; padding: 0 11px; border: 1px solid var(--sv-campo-borda); border-radius: 9px; box-sizing: border-box; background: var(--sv-campo);
    color: var(--sv-texto); font: inherit; font-size: 13.5px; line-height: 1.4;
  }
  .rep :global(textarea.r-campo) { padding: 8px 11px; resize: vertical; min-height: 58px; }
  .rep :global(.r-campo:focus) { outline: none; border: 2px solid var(--sv-ouro); padding-left: 10px; }
  .rep :global(textarea.r-campo:focus) { padding: 7px 10px; }
  /* no celular a letra do campo fica em 16 px: menor que isso, o iPhone aumenta a página ao tocar */
  .celular :global(.r-campo) { font-size: 16px; }
  .celular :global(textarea.r-campo) { min-height: 84px; }
  .rep :global(.r-desistir) {
    border: 0; background: transparent; padding: 0 4px; min-height: 40px; font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); cursor: pointer; white-space: nowrap;
  }
  /* #319: com pouco espaço ao lado do menu, a matrícula, a congregação e a data quebram a linha em vez de sumir nas reticências */
  @media (min-width: 641px) { .painel { container-type: inline-size; } }
  @container (max-width: 1000px) { .rep :global(.tx strong), .rep :global(.tx small), .rep :global(.tx .nome) { white-space: normal; } }
</style>
