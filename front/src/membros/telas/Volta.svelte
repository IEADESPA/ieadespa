<!-- UMA VOLTA (r29-volta e r31-volta): o cadastro que chegou é de quem saiu do rol. A pessoa volta com a mesma matrícula e sem os cargos; a tela diz o que estava
     guardado, o que veio agora e o que se preenche de novo. -->
<script lang="ts">
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import PessoaNoAlto from "../partes/PessoaNoAlto.svelte";
  import FilhosDaSaida from "../minha-vida/FilhosDaSaida.svelte";
  import { corDaIdade } from "../minha-vida/saida";
  import { ir, voltar, lerContadores, nomeDaCongregacao, congregacoesDestino, falhasCatalogo } from "../estado.svelte";
  import { lerVolta, confirmarVolta, tituloDaVolta, subDaVolta, saiuDaVolta, foraDoRol, reconheceu, fichaDaVolta, ele, matricula, type Volta } from "../guardado";

  interface Props { id: number; celular: boolean; onnome?: (nome: string) => void }
  let { id, celular, onnome }: Props = $props();

  let volta = $state<Volta | null>(null);
  let marcados = $state<readonly number[]>([]);
  let erro = $state("");
  let enviando = $state(false);
  // #370: a congregação do cadastro fechou; a Geral escolhe outra, entre as abertas (o mesmo campo da Fila)
  let congregacaoId = $state(0);
  let abertas = $state<readonly { congregacaoId: number; nome: string }[]>([]);

  async function ler(): Promise<void> {
    const r = await lerVolta(id);
    if (!r.ok) { volta = null; erro = r.mensagem; return; }
    volta = r.dados.volta;
    marcados = r.dados.volta.filhos.map((f) => f.membroId);
    congregacaoId = 0;
    if (r.dados.volta.fechada) void congregacoesDestino().then((c) => (abertas = c));
    onnome?.(r.dados.volta.pessoa.nome);
  }
  $effect(() => { void id; erro = ""; void ler(); });

  async function confirmar(v: Volta): Promise<void> {
    if (enviando) return;
    if (v.fechada && !congregacaoId) { erro = "A congregação deste cadastro fechou. Escolha outra congregação."; return; }
    enviando = true; erro = "";
    const r = await confirmarVolta(v, marcados, congregacaoId);
    enviando = false;
    if (!r.ok) {
      erro = r.mensagem;
      if (r.status === 409) void ler();   // o cadastro mudou: a tela mostra o de agora, com o recado à vista
      return;
    }
    ponte().avisar(r.dados.mensagem, "sucesso");
    void lerContadores();
    ir({ tela: "fila" }, true);
    ir({ tela: "ficha", id: r.dados.matricula, secao: "resumo" });
  }
  const pad = $derived(celular ? "justo" as const : "normal" as const);
  const situacao = (v: Volta): string => (v.situacao === "EM_COMUNHAO" ? "membro em comunhão" : v.situacao === "ARROLAMENTO" ? "ficha a completar" : v.pessoa.sexo === "F" ? "congregada" : "congregado");
</script>

{#snippet como(v: Volta)}
  <Cartao titulo={`Como ${ele(v.pessoa.sexo)} volta`} {pad}>
    <Fatos {celular} fatos={[["Matrícula", `${matricula(v.pessoa.membroId)}, a mesma de antes`], ["Situação", situacao(v), v.situacao === "EM_COMUNHAO" ? "verde" : v.situacao === "CONGREGADO" ? "info" : "pendente"],
      ["Data de entrada", `${dataBr(v.entrada)}, a data nova`], ["Como entrou", "Reconciliação"], ["Cargos", v.etapa >= 2 ? "nenhum" : "nenhum: não voltam"],
      ["Integração", celular ? "passa de novo" : "passa de novo, como um membro novo"]]} />
  </Cartao>
{/snippet}
{#snippet filhos(v: Volta)}
  {#if v.filhos.length}
    <Cartao titulo={`${v.filhos.length === 1 ? "O filho que saiu" : "Os filhos que saíram"} com ${ele(v.pessoa.sexo)}`} {pad}>
      <FilhosDaSaida filhos={v.filhos} bind:marcados {celular} />
      <p class="nota">Voltam junto, se {ele(v.pessoa.sexo)} marcar.</p>
    </Cartao>
  {/if}
{/snippet}
{#snippet confirma(v: Volta)}
  {#if v.fechada}
    <p class="nota">A congregação fechou: escolha outra.</p>
    <Escolha rotulo="Escolha a congregação" estilo="campo" larga valor={congregacaoId || null} opcoes={abertas.map((c) => ({ valor: c.congregacaoId, rotulo: nomeDaCongregacao(c.nome) }))} onescolher={(k) => { congregacaoId = k ?? 0; erro = ""; }} />
    {#if falhasCatalogo.destinos}<p class="erro" role="alert">{falhasCatalogo.destinos}</p>{/if}
  {/if}
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <Botao tipo="ouro" icone="check" largo ocupado={enviando} onclick={() => void confirmar(v)}>Confirmar a volta</Botao>
{/snippet}

<div class="volta" class:celular>
  {#if !volta}
    {#if erro}<Estado tipo="erro" texto={erro} ontentar={() => { erro = ""; void ler(); }} />
      <Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "fila" })}>Voltar à fila</Botao>
    {:else}<Estado tipo="carregando" linhas={5} />{/if}
  {:else}
    {@const v = volta}
    {@const recado = reconheceu(v, celular)}
    {#if !celular}
      <Cabecalho titulo={tituloDaVolta(v)} sub={subDaVolta(v)}>{#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "fila" })}>Não é {v.etapa >= 2 ? "a mesma pessoa" : ele(v.pessoa.sexo)}</Botao>{/snippet}</Cabecalho>
    {/if}
    <Aviso tom="info"><strong>{recado[0]}</strong>{recado[1]}</Aviso>
    {#if celular}
      {@render como(v)}
      {@render filhos(v)}
      {@render confirma(v)}
    {:else}
      <PessoaNoAlto nome={v.pessoa.nome} cor={corDaIdade(v.pessoa.idade, v.pessoa.sexo)} {celular}
        sub={[`matrícula ${matricula(v.pessoa.membroId)}`, v.pessoa.idade !== null ? `${v.pessoa.idade} anos` : "", saiuDaVolta(v)].filter(Boolean).join(" · ")}><Chip tom="neutro">{foraDoRol(v)}</Chip></PessoaNoAlto>
      <div class="duas">
        <div class="coluna">{@render como(v)}{@render filhos(v)}</div>
        <div class="coluna">
          <Cartao titulo={`A ficha ${v.pessoa.sexo === "M" ? "dele" : v.pessoa.sexo === "F" ? "dela" : "da pessoa"}`}>
            {#each fichaDaVolta(v) as g (g.titulo)}
              <div class="grupo"><h4><i class={g.tom}></i>{g.titulo}</h4><ul>{#each g.itens as t (t)}<li>{t}</li>{/each}</ul></div>
            {/each}
            {#if v.inteira && v.cargos.length}<p class="nota">Quem sai perde os cargos. Para ter um cargo de novo, {ele(v.pessoa.sexo)} faz o caminho inteiro, como qualquer membro (o protocolo da função).</p>{/if}
          </Cartao>
          {@render confirma(v)}
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .volta { display: flex; flex-direction: column; gap: 12px; }
  .celular.volta { gap: 10px; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: start; }
  .coluna { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .grupo { display: flex; flex-direction: column; gap: 5px; }
  h4 { display: flex; align-items: center; gap: 7px; margin: 0; font-size: 12.5px; font-weight: 700; color: var(--sv-titulo); }
  h4 i { flex: none; width: 8px; height: 8px; border-radius: 4px; }
  h4 i.azul { background: var(--sv-mod); } h4 i.ouro { background: var(--sv-ouro); } h4 i.verde { background: #166534; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  li { min-height: 24px; padding: 3px 10px; border: 1px solid var(--sv-borda); border-radius: 12px; background: var(--sv-sup); font-size: 12px; font-weight: 600; line-height: 1.35; color: var(--sv-texto); }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .erro { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
