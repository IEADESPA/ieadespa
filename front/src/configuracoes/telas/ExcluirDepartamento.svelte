<!-- EXCLUIR O DEPARTAMENTO CRIADO POR ENGANO (decisão dele de 30/12/2026, #244): para onde volta cada pessoa, o que acontece e o porquê, que fica guardado. A folha é
     irmã do "Criar outro". Quem conta é o servidor (GET departamentos-igreja/previa-excluir); com história (líder, quem serve, relatório, dinheiro), ele recusa. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Vai from "../../comum/Vai.svelte";
  import { pedir } from "../../comum/api";
  import { numero, plural } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import CampoCaixa from "../../estrutura/partes/CampoCaixa.svelte";
  import Linha from "../../estrutura/partes/Linha.svelte";
  import { ir, nav } from "../estado.svelte";

  interface Previa { readonly nome: string; readonly tipo: "DEPARTAMENTO" | "SECRETARIA_ADJUNTA"; readonly total: number; readonly semDepartamento: number;
    readonly destinos: readonly { readonly nome: string; readonly pessoas: number }[]; readonly voltam: readonly { readonly nome: string; readonly fica: string }[] }
  let { celular }: { celular: boolean } = $props();

  const id = nav.departamento;
  let previa = $state<Previa | null>(null), recusa = $state(""), erro = $state(""), porQue = $state(""), enviando = $state(false);
  async function ler() {
    recusa = "";
    const r = await pedir<Previa>(`/departamentos-igreja/previa-excluir/${id}`);
    if (r.ok) previa = r.dados; else recusa = r.mensagem;
  }
  void ler();

  const pessoas = (n: number) => `${numero(n)} ${plural(n, "pessoa", "pessoas")}`;
  const secretaria = $derived(previa?.tipo === "SECRETARIA_ADJUNTA");
  const vai = $derived([
    { icone: "pessoas", texto: previa?.total ? "Cada pessoa volta para o departamento da idade dela. Sem a data de nascimento na ficha, volta para o de antes." : "Ninguém muda de departamento: não há pessoas nele." },
    { icone: "dinheiro", texto: `O centro de custo ${secretaria ? "dela" : "dele"} sai do Financeiro. Não há nenhum lançamento nele.` },
    { icone: "relogio", texto: "O porquê fica guardado, com a data e quem excluiu." }
  ]);
  async function excluir() {
    if (enviando || !previa) return;
    enviando = true; erro = "";
    const r = await pedir<{ nome: string; voltaram: number }>(`/departamentos-igreja/excluir/${id}`, { metodo: "POST", corpo: { porQue } });
    enviando = false;
    if (!r.ok) { if (!r.jaAvisado) erro = r.mensagem; return; }
    const n = r.dados.voltaram;
    ponte().avisar(`${r.dados.nome}: ${secretaria ? "excluída" : "excluído"}.${n ? ` ${pessoas(n)} ${plural(n, "voltou", "voltaram")} para o departamento da idade.` : ""}`, "sucesso");
    ir("departamentos");
  }
</script>

{#if !celular}
  <Cabecalho titulo={previa ? `Excluir ${previa.nome}` : "Excluir"} sub="só a Secretaria Geral · para o que foi criado por engano">
    {#snippet acoes()}<Botao icone="voltar" onclick={() => ir("departamentos")}>Cancelar</Botao>{/snippet}
  </Cabecalho>
{/if}
{#if recusa}<Estado tipo="erro" texto={recusa} ontentar={() => void ler()} />
{:else if !previa}<Estado tipo="carregando" linhas={5} />
{:else}
  <div class="duas" class:celular>
    <div class="col">
      <Cartao titulo={celular ? `Excluir ${previa.nome}` : "Para onde vão as pessoas"}>
        {#if previa.total}
          <ul>
            {#each previa.destinos as d (d.nome)}<Linha titulo={d.nome} sub={previa.voltam.find((v) => v.nome === d.nome)?.fica.replace(/^/, "volta a ser ") ?? ""}>{#snippet direita()}<span class="n">{pessoas(d.pessoas)}</span>{/snippet}</Linha>{/each}
            {#if previa.semDepartamento}<Linha titulo="Sem departamento" sub="falta a data de nascimento ou o sexo na ficha">{#snippet direita()}<span class="n">{pessoas(previa?.semDepartamento ?? 0)}</span>{/snippet}</Linha>{/if}
          </ul>
        {:else}<p class="nota">Não há pessoas nele.</p>{/if}
        <CampoCaixa rotulo="Por que excluir" para="depPorQueExcluir" nota="fica guardado" obrig texto><textarea id="depPorQueExcluir" rows="2" maxlength="500" required bind:value={porQue}></textarea></CampoCaixa>
      </Cartao>
      {#if erro}<Aviso tom="erro">{erro}</Aviso>{/if}
      <Botao tipo="perigo" largo ocupado={enviando} onclick={() => void excluir()}>{previa.total ? "Excluir e devolver as pessoas" : "Excluir"}</Botao>
    </div>
    <div class="col"><Cartao titulo="O que acontece se excluir"><Vai itens={vai} {celular} /></Cartao></div>
  </div>
{/if}

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .duas.celular { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .col { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .celular .col { gap: 10px; }
  ul { list-style: none; margin: 0; padding: 0; }
  .n { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.4; color: var(--sv-suave); }
</style>
