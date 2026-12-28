<!-- A DIRETORIA DE JANEIRO (r33-posse "janeiro", aprovada em 25/11/2026): "A diretoria de Vila Nova para 2027" — o dirigente cadastra a do ano novo, um
     cargo por vez (o pastor de área, a da área). O aviso de que os cargos do ano que passou venceram em 31/12 (e "Você continua, porque a Geral renovou",
     só para quem a Geral renovou); a lista "A diretoria de 2027" (quem está, com "valendo" ou "termo pendente"; o vago, com o "Preencher ›" para quem
     põe aquele cargo) e "Como funciona". No celular: o aviso curto, a lista e a nota "Toque em “Preencher” para pôr cada cargo.". -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Mais from "../partes/Mais.svelte";
  import Vai from "../../comum/Vai.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { dataBr } from "../../comum/formato";
  import { ir, inicio } from "../estado.svelte";
  import type { DiretoriaDoAno, LinhaDoAno } from "../tipos";

  interface Props { tipo: "congregacao" | "area"; id: number | null; celular: boolean; onnome?: (nome: string) => void }
  let { tipo, id, celular, onnome }: Props = $props();

  // sem lugar escolhido: o da pessoa (a primeira congregação do escopo; o pastor, a primeira área)
  const lugarId = $derived(id ?? (tipo === "area" ? inicio.dados?.areas[0]?.id : inicio.dados?.congregacoes[0]?.id) ?? null);

  let dados = $state<DiretoriaDoAno | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const alvo = lugarId;
    if (alvo === null) { erro = tipo === "area" ? "Nenhuma área no seu acesso." : "Nenhuma congregação no seu acesso."; return; }
    const ctl = new AbortController();
    void (async () => {
      const r = await pedir<DiretoriaDoAno>(`/estrutura/diretoria-do-ano/${alvo}${tipo === "area" ? "?tipo=area" : ""}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { dados = r.dados; erro = ""; }
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });
  $effect(() => { if (dados) onnome?.(dados.lugar.nome); });

  // o nome sem o título, para as iniciais (Pr. Abel Nogueira → AN)
  const semTitulo = (n: string) => n.replace(/^(Pr|Pb|Ev|Dc)\.\s+/, "");
  const daArea = $derived(dados?.lugar.tipo === "AREA");
  const quem = $derived(daArea ? "o pastor de área" : "o dirigente");
  const algumPreencher = $derived(!!dados && dados.linhas.some((l) => l.estado === "VAGO" && l.podePreencher));

  // o "Preencher ›" leva ao formulário do cargo vago (r32-posse), com o cargo e o lugar já escritos
  function preencher(l: LinhaDoAno) {
    if (!dados) return;
    ir({ tela: "preencher", alvo: { cargoId: l.cargoId, posicao: l.posicao, lugarTipo: dados.lugar.tipo, lugarId: dados.lugar.id, rotulo: l.rotulo,
      lugarNome: dados.lugar.nome, vagoDesde: l.vagoDesde ?? null, jaPosto: !!l.proximo } });
  }
</script>

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  {@const d = dados}
  <div class="ano" class:celular>
    {#if !celular}
      <Cabecalho titulo={`A diretoria ${daArea ? "da" : "de"} ${d.lugar.nome} para ${d.ano}`} sub={`${quem} cadastra no ano novo, um cargo por vez · ${dataBr(d.hoje)}`} />
    {/if}
    {#if d.vagos > 0}
      <Aviso tom="alerta">
        {#if celular}
          <strong>Os cargos de {d.deAno} venceram em 31/12.</strong> Quem está vago não tem o acesso do cargo até você preencher.
        {:else}
          <strong>Os cargos de {d.deAno} venceram em 31/12, às 23h59.</strong>
          {d.voceRenovado ? "Você continua, porque a Geral renovou." : ""}
          A diretoria, você cadastra agora, cargo por cargo: até lá, o cargo vago fica sem o acesso que dava{d.tesoureiroVago ? ` (o ${d.tesoureiroVago.charAt(0).toLowerCase()}${d.tesoureiroVago.slice(1)} não entra na tesouraria)` : ""}.
        {/if}
      </Aviso>
    {/if}
    <div class="dois">
      <Cartao titulo={`A diretoria de ${d.ano}`} pad="justo">
        {#snippet direita()}
          {#if d.vagos > 0}<Etiq tom="verm">{d.vagos} de {d.total} {d.vagos === 1 ? "vago" : "vagos"}</Etiq>{:else}<Etiq tom="verde">completa</Etiq>{/if}
        {/snippet}
        <ul class="linhas">
          {#each d.linhas as l (l.chave)}
            <li style:min-height="{celular ? 46 : 50}px">
              {#if l.estado === "VAGO"}
                <span class="ic-vago" aria-hidden="true"><Icone nome="maleta" tam={17} traco={2} /></span>
              {:else}
                <Avatar nome={semTitulo(l.nome ?? "")} tam={32} cor="#15803D" />
              {/if}
              <span class="txt"><strong>{l.titulo}</strong>{#if l.sub}<small>{l.sub}</small>{/if}{#if l.proximo}<small class="depois">{l.proximo.texto}</small>{/if}</span>
              {#if l.estado === "VAGO"}
                {#if l.podePreencher}<Mais onclick={() => preencher(l)} rotulo={`Preencher: ${l.rotulo}`}>Preencher ›</Mais>{/if}
              {:else if l.estado === "TERMO"}
                <Etiq tom="ouro">{celular ? "termo" : "termo pendente"}</Etiq>
              {:else}
                <Etiq tom="verde">{celular ? "ok" : "valendo"}</Etiq>
              {/if}
            </li>
          {/each}
        </ul>
      </Cartao>
      {#if !celular}
        <Cartao titulo="Como funciona">
          <Vai itens={[
            { icone: "pessoa", texto: `Você escolhe cada um no cadastro de membros: pode ser quem estava em ${d.deAno} ou outra pessoa.` },
            { icone: "celular", texto: `Cada um recebe o termo de ${d.ano} e aceita no celular ou no balcão.` },
            { icone: "check", texto: "O cargo vale no cadastro e o acesso, desde o aceite; o painel cobra o termo até lá." }
          ]} />
        </Cartao>
      {/if}
    </div>
    {#if celular && algumPreencher}<p class="nota">Toque em “Preencher” para pôr cada cargo.</p>{/if}
  </div>
{/if}

<style>
  .ano { display: flex; flex-direction: column; gap: 14px; }
  .celular.ano { gap: 10px; }
  .dois { display: grid; gap: 14px; align-items: start; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); }
  .celular .dois { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .linhas { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  li { display: flex; align-items: center; gap: 10px; padding: 4px 0; }
  li + li { border-top: 1px solid var(--sv-linha); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt small { font-size: 11.5px; color: var(--sv-suave); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt small.depois { white-space: normal; }
  .ic-vago { width: 32px; height: 32px; border-radius: 9px; flex: none; background: var(--sv-atr-fundo); color: #B91C1C; display: flex; align-items: center; justify-content: center; }
  .nota { font-size: 12px; color: var(--sv-suave); line-height: 1.4; margin: 0; }
  @media (max-width: 1100px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
