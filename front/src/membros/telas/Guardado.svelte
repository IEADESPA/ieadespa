<!-- O QUE FICA GUARDADO DE QUEM SAIU (r29-guardado): a régua do apagamento com as datas da pessoa e, depois de 1 ano, só o que sobrou. Ninguém manda apagar: aqui se acompanha. -->
<script lang="ts">
  import { dataBr } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import PessoaNoAlto from "../partes/PessoaNoAlto.svelte";
  import Regua from "../partes/Regua.svelte";
  import { corDaIdade } from "../minha-vida/saida";
  import { ir, nomeDaCongregacao } from "../estado.svelte";
  import { lerGuardado, reguaDe, recadoDoGuardado, comoTexto, deQuem, matricula, JA_APAGADO, type Guardado } from "../guardado";

  interface Props { id: number; celular: boolean; onnome?: (nome: string) => void }
  let { id, celular, onnome }: Props = $props();

  let dados = $state<Guardado | null>(null);
  let erro = $state("");
  async function ler(): Promise<void> {
    erro = "";
    const r = await lerGuardado(id);
    if (!r.ok) { erro = r.mensagem; return; }
    dados = r.dados;
    onnome?.(r.dados.pessoa.nome);
  }
  $effect(() => { void id; void ler(); });
  const pad = $derived(celular ? "justo" as const : "normal" as const);
</script>

{#snippet ficou(g: Guardado)}
  <Cartao titulo="O que ficou" {pad}>
    {#snippet direita()}<Chip tom="verde">para sempre</Chip>{/snippet}
    <Fatos {celular} fatos={[["Nome", g.pessoa.nome], ["Matrícula", matricula(g.pessoa.membroId)], ["Nascimento", g.pessoa.nascimento ? dataBr(g.pessoa.nascimento) : "—"], ["Data da saída", `${dataBr(g.saiuEm)} · ${comoTexto(g.como)}`]]} />
    <p class="nota">Ficam também a admissão, o batismo, o casamento e os cargos que ocupou, nos registros da igreja. A certidão é só da própria pessoa, quando ela pedir.</p>
    <p class="nota">A busca ainda acha a pessoa pelo nome e pela matrícula, para reconhecer se ela voltar.</p>
  </Cartao>
{/snippet}
{#snippet dizimos(g: Guardado)}
  {#if g.dizimos}
    {@const { de, ate } = g.dizimos}
    <Cartao titulo="Dízimos e ofertas em nome da pessoa" {pad}>
      {#snippet direita()}<Chip tom="info">a lei manda guardar</Chip>{/snippet}
      <Fatos {celular} fatos={[["Os anos", de === ate ? `${de}` : `de ${de} a ${ate}`], ["Os valores", "só a tesouraria vê"]]} />
    </Cartao>
  {/if}
{/snippet}
{#snippet apagado()}
  <Cartao titulo="O que já foi apagado" {pad}><ul class="riscos">{#each JA_APAGADO as t (t)}<li><s>{t}</s></li>{/each}</ul></Cartao>
{/snippet}

<div class="guardado" class:celular>
  {#if erro && !dados}
    <Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
  {:else if !dados}
    <Estado tipo="carregando" linhas={5} />
  {:else}
    {@const g = dados}
    {@const lugar = g.congregacao ? nomeDaCongregacao(g.congregacao) : ""}
    {#if g.etapa >= 2}
      {#if celular}{@render ficou(g)}{@render dizimos(g)}{@render apagado()}
      {:else}
        <Cabecalho titulo="A ficha de quem saiu há mais de 1 ano" sub={[g.pessoa.nome, `saiu${lugar ? ` de ${lugar}` : ""} em ${dataBr(g.saiuEm)}`, dataBr(g.hoje)].join(" · ")} />
        <div class="duas"><div class="coluna">{@render ficou(g)}{@render dizimos(g)}</div>{@render apagado()}</div>
      {/if}
    {:else}
      {@const recado = recadoDoGuardado(g, celular)}
      {#if !celular}<Cabecalho titulo="O que fica guardado de quem saiu" sub={[`a ficha ${deQuem(g.pessoa)}`, lugar, dataBr(g.hoje)].filter(Boolean).join(" · ")} />{/if}
      <PessoaNoAlto nome={g.pessoa.nome} cor={corDaIdade(null, g.pessoa.sexo)} {celular}
        sub={`matrícula ${matricula(g.pessoa.membroId)} · saiu em ${dataBr(g.saiuEm)} ${comoTexto(g.como)}${g.filhos ? `, com ${g.filhos === 1 ? "o filho" : `os ${g.filhos} filhos`}` : ""}`}>
        <Chip tom="neutro">fora do rol desde {dataBr(g.saiuEm)}</Chip>
      </PessoaNoAlto>
      <Regua partes={reguaDe(g.saiuEm, g.leva1, g.leva2, g.hoje)} {celular} />
      <Aviso tom="info"><strong>{recado[0]}</strong>{recado[1]}</Aviso>
      {#if !celular}<p class="nota">Os dízimos e ofertas em nome da pessoa ficam para a contabilidade e a lei: só a tesouraria vê os valores.</p>{/if}
    {/if}
    {#if g.cartaId}{@const cartaId = g.cartaId}<button type="button" class="link" onclick={() => ir({ tela: "cartaDaSaida", id: cartaId })}>Abrir a carta ›</button>{/if}
  {/if}
</div>

<style>
  .guardado { display: flex; flex-direction: column; gap: 12px; }
  .celular.guardado { gap: 10px; }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: start; }
  .coluna { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-suave); }
  .riscos { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  .riscos li { display: inline-flex; align-items: center; min-height: 24px; padding: 2px 9px; border: 1px solid var(--sv-borda); border-radius: 12px; font-size: 12px; color: var(--sv-suave); }
  .link { align-self: flex-start; min-height: 44px; padding: 0; border: 0; background: none; font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); cursor: pointer; }
</style>
