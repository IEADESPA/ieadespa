<!-- Um campo novo ou a mudança de um que existe (r39-campos-novo): o nome, o grupo, de onde vem e o tipo. No que já existe, o grupo e o tipo não mudam, e ele
     pode sair do relatório. Vale do mês que o servidor diz em diante. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import { avisarFalha } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import { guardarCampo, valeDesde, NOME_DO_GRUPO, NOME_DO_TIPO, type CampoDaRegra, type RegrasDoDepartamento } from "../regras";
  import Cartoes from "./Cartoes.svelte";
  import Folha from "./Folha.svelte";
  import Texto from "./Texto.svelte";
  let { d, campo, celular, onfechar, onguardou }: { d: RegrasDoDepartamento; campo: CampoDaRegra | null; celular: boolean; onfechar: () => void; onguardou: () => void } = $props();
  // svelte-ignore state_referenced_locally — o formulário nasce com o que existe e não acompanha a lista
  let rotulo = $state(campo?.rotulo ?? ""), vem = $state<"MES_ANTERIOR" | "ANOTA">(campo?.vem === "ANOTA" ? "ANOTA" : "MES_ANTERIOR");
  let grupo = $state<"ACOES" | "CONTAGEM">("ACOES"), tipo = $state<"NUMERO" | "DINHEIRO">("NUMERO"), tentou = $state(false), tirando = $state(false), mandando = $state(false);
  const vale = $derived(valeDesde(d.camposDe));
  async function mandar(corpo: Readonly<Record<string, unknown>>) {
    mandando = true;
    const x = await guardarCampo(d.id, corpo);
    mandando = false;
    if (!x.ok) { avisarFalha(x); return; }
    ponte().avisar(x.dados.mensagem);
    onguardou();
  }
  function guardar() {
    tentou = true;
    if (rotulo.trim()) void mandar(campo ? { campo: campo.nome, rotulo, vem } : { rotulo, grupo, vem, tipo });
  }
</script>

<Folha titulo={campo ? (tirando ? `Tirar “${campo.rotulo}”?` : `Mudar “${campo.rotulo}”`) : `Campo novo na ${d.sigla}`} tituloCelular={campo ? (tirando ? "Tirar o campo" : "Mudar o campo") : `Campo novo · ${d.sigla}`} {celular} onfechar={() => (tirando ? (tirando = false) : onfechar())}>
  {#if tirando && campo}
    <p>O relatório da {d.sigla} deixa de pedir “{campo.rotulo}” de {mesLongo(d.camposDe)} de {d.camposDe.slice(0, 4)} em diante. O que já foi anotado nos meses antigos fica guardado.</p>
  {:else}
    <Texto rotulo="Nome do campo" obrigatorio valor={rotulo} ruim={tentou && !rotulo.trim()} oninput={(v) => (rotulo = v)} />
    {#if tentou && !rotulo.trim()}<p class="falta" role="alert">Escreva o nome do campo.</p>{/if}
    {#if !campo}<Cartoes rotulo="Grupo" valor={grupo} onescolher={(v) => (grupo = v)} opcoes={[{ valor: "ACOES", rotulo: "Ações", nota: "o que fizeram no mês" }, { valor: "CONTAGEM", rotulo: "Quantos são", nota: "pessoas, famílias, cestas" }]} />{/if}
    <Cartoes rotulo="De onde vem" valor={vem} onescolher={(v) => (vem = v)} opcoes={[{ valor: "MES_ANTERIOR", rotulo: "Do mês anterior", nota: "vem preenchido; confere" }, { valor: "ANOTA", rotulo: "Anota todo mês", nota: "começa vazio" }]} />
    {#if !campo}<Cartoes rotulo="Tipo" valor={tipo} onescolher={(v) => (tipo = v)} opcoes={[{ valor: "NUMERO", rotulo: "Número" }, { valor: "DINHEIRO", rotulo: "Dinheiro" }]} />
    {:else}<p>É do grupo “{NOME_DO_GRUPO[campo.grupo]}”, em {NOME_DO_TIPO[campo.tipo]}: isso não muda. Se precisa ser outro, tire este e crie um novo.</p>{/if}
    <Aviso><strong>{vale[0]}</strong> {vale[1]}</Aviso>
  {/if}
  {#snippet botoes()}
    {#if tirando && campo}<Botao onclick={() => (tirando = false)}>Voltar</Botao><Botao tipo="perigo" ocupado={mandando} onclick={() => void mandar({ campo: campo.nome, retirar: true })}>Tirar do relatório</Botao>
    {:else}{#if campo}<Botao tipo="texto" onclick={() => (tirando = true)}>Tirar do relatório</Botao>{/if}{#if !celular}<Botao onclick={onfechar}>Cancelar</Botao>{/if}<Botao tipo="ouro" icone="check" ocupado={mandando} onclick={guardar}>{campo ? "Guardar" : "Guardar o campo"}</Botao>{/if}
  {/snippet}
</Folha>

<style>
  p { font-size: 13.5px; line-height: 1.45; color: var(--sv-suave); }
  .falta { margin-top: -8px; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
