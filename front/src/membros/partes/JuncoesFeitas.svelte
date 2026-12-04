<!-- AS JUNÇÕES FEITAS (dentro de Fichas repetidas, 04/12/2026): as fichas juntadas no escopo de quem vê, com quem juntou e quantos registros passaram.
     Desfazer é só da Secretaria Geral, em até 30 dias e se ninguém mexeu na ficha depois; pede o motivo (fica registrado). -->
<script lang="ts">
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import Avatar from "../../comum/Avatar.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { ir, lerContadores } from "../estado.svelte";

  interface Props { celular: boolean; ondesfeita: () => void }
  let { celular, ondesfeita }: Props = $props();

  interface Juncao {
    juncaoId: number; fica: number; sai: number; nome: string; congregacao: string | null; juntadaEm: string | null; juntadaPor: string | null;
    situacao: "FEITA" | "DESFEITA"; desfeitaEm: string | null; registrosMovidos: number; podeDesfazer: boolean;
  }
  let itens = $state<Juncao[] | null>(null);
  let dias = $state(30);
  let erro = $state("");
  let desfazendo = $state<number | null>(null);
  let motivo = $state("");
  let ocupado = $state<number | null>(null);
  const geral = ponte().sessao().geral;

  async function carregar() {
    erro = "";
    const r = await pedir<{ itens: Juncao[]; diasParaDesfazer: number }>("/fichas-repetidas/juncoes");
    if (!r.ok) { erro = r.mensagem; return; }
    itens = [...r.dados.itens];
    dias = r.dados.diasParaDesfazer || 30;
  }
  void carregar();
  async function desfazer(j: Juncao) {
    const txt = motivo.trim();
    if (txt.length < 5) { ponte().avisar("Escreva o motivo (de 5 a 300 letras).", "erro"); return; }
    ocupado = j.juncaoId;
    const r = await pedir<{ mensagem?: string }>("/fichas-repetidas/desfazer", { metodo: "POST", corpo: { juncaoId: j.juncaoId, motivo: txt } });
    ocupado = null;
    if (!r.ok) { avisarFalha(r); if (r.status === 409) void carregar(); return; }
    ponte().avisar(r.dados.mensagem ?? `Junção desfeita: a ficha ${j.sai} voltou.`, "sucesso");
    desfazendo = null; motivo = "";
    void lerContadores();
    void carregar();
    ondesfeita();
  }
</script>

<section class="sec" class:celular aria-labelledby="tit-juncoes">
  <h2 id="tit-juncoes">Junções feitas{#if itens}<span class="sv-num">{itens.length}</span>{/if}</h2>
  {#if erro}<Estado tipo="erro" texto={erro} ontentar={carregar} />
  {:else if itens === null}<div class="caixa pad"><Estado tipo="carregando" linhas={2} /></div>
  {:else if !itens.length}<div class="caixa pad"><Estado tipo="vazio" texto="Nenhuma junção de fichas no seu escopo." /></div>
  {:else}
    <ul class="caixa">
      {#each itens as j (j.juncaoId)}
        <li class="linha">
          <button type="button" class="quem" onclick={() => ir({ tela: "ficha", id: j.fica, secao: "resumo" })}>
            <Avatar nome={j.nome} tam={32} /><span><strong>{j.nome}</strong><small class="sv-num">a {j.sai} entrou na {j.fica} · {j.congregacao ?? "sem congregação"}</small></span>
          </button>
          <span class="det">
            Juntadas em {dataBr(j.juntadaEm)}{j.juntadaPor ? ` por ${j.juntadaPor}` : ""} · {j.registrosMovidos} {j.registrosMovidos === 1 ? "registro passou" : "registros passaram"}
            {#if j.situacao === "DESFEITA"}<Chip tom="neutro">Desfeita{j.desfeitaEm ? ` em ${dataBr(j.desfeitaEm)}` : ""}</Chip>{/if}
          </span>
          <div class="acoes">
            {#if j.podeDesfazer && desfazendo === j.juncaoId}
              <input class="motivo" placeholder="Motivo para desfazer" aria-label="Motivo para desfazer" maxlength="300" bind:value={motivo} />
              <Botao tipo="perigo" ocupado={ocupado === j.juncaoId} onclick={() => void desfazer(j)}>Desfazer a junção</Botao>
              <Botao tipo="texto" onclick={() => (desfazendo = null)}>Desistir</Botao>
            {:else if j.podeDesfazer}
              <Botao tipo="linha" onclick={() => { desfazendo = j.juncaoId; motivo = ""; }}>Desfazer</Botao>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
  <p class="nota">{geral ? `Desfazer devolve as duas fichas como eram, em até ${dias} dias e se ninguém mexeu na ficha depois; a credencial cancelada na junção continua cancelada.` : `Juntou por engano? Peça à Secretaria Geral: ela desfaz em até ${dias} dias.`}</p>
</section>

<style>
  .sec { display: flex; flex-direction: column; gap: 8px; }
  h2 { display: flex; align-items: center; gap: 8px; font-size: 15.5px; font-weight: 700; color: var(--sv-titulo); padding: 2px 4px 0; }
  h2 span { color: var(--sv-suave); font-size: 13px; font-weight: 600; }
  .caixa { list-style: none; margin: 0; padding: 0; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .pad { padding: 14px 18px; }
  .linha { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1.4fr) auto; gap: 14px; align-items: center; padding: 12px 18px; border-top: 1px solid var(--sv-linha); }
  .linha:first-child { border-top: 0; }
  .quem { display: flex; align-items: center; gap: 10px; border: 0; background: transparent; text-align: left; cursor: pointer; padding: 0; min-width: 0; font: inherit; }
  .quem span { display: flex; flex-direction: column; min-width: 0; }
  .quem strong { font-size: 15px; color: var(--sv-titulo); }
  .quem small { font-size: 12.5px; color: var(--sv-suave); }
  .det { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13.5px; color: var(--sv-texto); }
  .acoes { display: flex; gap: 8px; align-items: center; justify-content: flex-end; flex-wrap: wrap; }
  .motivo { height: 44px; padding: 0 12px; border: 1.5px solid var(--sv-ouro); border-radius: 10px; background: var(--sv-campo); color: var(--sv-titulo); font: inherit; min-width: 200px; }
  .nota { font-size: 13px; color: var(--sv-suave); padding: 0 4px; }
  .celular .linha { grid-template-columns: 1fr; gap: 8px; padding: 12px 14px; }
  .celular .acoes { justify-content: flex-start; }
  .celular .motivo { flex: 1 1 100%; min-width: 0; }
</style>
