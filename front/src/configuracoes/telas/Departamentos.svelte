<!-- OS DEPARTAMENTOS E AS SECRETARIAS (r41-deptos "lista", aprovada em 22/12/2026): os departamentos, por idade, e as secretarias, por serviço, com as pessoas de
     cada um e quem lidera na Geral. "Abrir ›" leva à Estrutura, onde se põe quem lidera (a resposta dele: é lá que a pessoa aceita o termo). O que se criou pela
     tela tem "Excluir" enquanto ninguém o usa (o aviso do "Criar outro"). -->
<script lang="ts">
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Tabela from "../../comum/Tabela.svelte";
  import { pedir } from "../../comum/api";
  import { numero } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import Etiq from "../../estrutura/partes/Etiq.svelte";
  import Linha from "../../estrutura/partes/Linha.svelte";
  import Mais from "../../estrutura/partes/Mais.svelte";
  import { ir } from "../estado.svelte";

  interface Dep { readonly id: number; readonly nome: string; readonly sigla: string; readonly tipo: "DEPARTAMENTO" | "SECRETARIA_ADJUNTA"; readonly quem: string; readonly pessoas: number;
    readonly lider: string | null; readonly cargo: string; readonly podeExcluir: boolean }
  let { celular }: { celular: boolean } = $props();

  let lista = $state<readonly Dep[] | null>(null);
  let erro = $state("");
  async function ler() {
    erro = "";
    const r = await pedir<{ departamentos: Dep[] }>("/departamentos-igreja");
    if (r.ok) lista = r.dados.departamentos;
    else erro = r.mensagem;
  }
  void ler();

  const grupos = $derived([
    { titulo: "departamentos", cel: "Departamentos · por idade", cab: "Quem é dele", itens: (lista ?? []).filter((d) => d.tipo === "DEPARTAMENTO") },
    { titulo: "secretarias", cel: "Secretarias · por serviço", cab: "O que ela faz", itens: (lista ?? []).filter((d) => d.tipo !== "DEPARTAMENTO") }
  ]);
  const abrir = (d: Dep) => ponte().abrirEstrutura?.({ tela: "departamentos", departamentoId: d.id });

  // o 1º toque pergunta, o 2º exclui
  let perguntando = $state<number | null>(null);
  let enviando = $state(false);
  async function excluir(d: Dep) {
    if (perguntando !== d.id) { perguntando = d.id; return; }
    if (enviando) return;
    enviando = true;
    const r = await pedir(`/departamentos-igreja/excluir/${d.id}`, { metodo: "POST" });
    enviando = false; perguntando = null;
    if (r.ok) ponte().avisar(`${d.nome}: excluído.`, "sucesso");
    else if (!r.jaAvisado) ponte().avisar(r.mensagem, "erro");
    await ler();
  }
</script>

{#snippet tirar(d: Dep)}
  {#if d.podeExcluir}<Mais onclick={() => void excluir(d)} rotulo={`Excluir ${d.nome}`}>{perguntando === d.id ? "Excluir mesmo?" : "Excluir"}</Mais>{/if}
{/snippet}

{#if !celular}
  <Cabecalho titulo="Departamentos e secretarias" sub="departamento cuida de pessoas, pela idade · secretaria cuida de um serviço">
    {#snippet acoes()}<Botao icone="mais" onclick={() => ir("criar")}>Criar outro</Botao>{/snippet}
  </Cabecalho>
{/if}
{#if erro}<Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
{:else if !lista}<Estado tipo="carregando" linhas={8} />
{:else if celular}
  {#each grupos as g (g.titulo)}
    <Cartao titulo={g.cel}>
      {#snippet direita()}<Etiq tom="azul">{g.itens.length}</Etiq>{/snippet}
      <ul>
        {#each g.itens as d (d.id)}
          <Linha titulo={d.nome} sub={d.quem} alt={43} rotulo={`Abrir ${d.nome}`} onabrir={() => abrir(d)}>
            {#snippet direita()}{@render tirar(d)}<span class="n">{numero(d.pessoas)}</span><span class="seta" aria-hidden="true">›</span>{/snippet}
          </Linha>
        {/each}
      </ul>
    </Cartao>
  {/each}
  <Botao icone="mais" largo onclick={() => ir("criar")}>Criar outro (pede o porquê)</Botao>
  <p class="nota">Estes 8 são da Igreja: não se excluem. Coral, casais e bandas ficam em “Equipes”.</p>
{:else}
  {#each grupos as g (g.titulo)}
    <section>
      <h2>{`${g.titulo === "secretarias" ? "As" : "Os"} ${g.itens.length} ${g.titulo}`}</h2>
      <Tabela rotulo={g.titulo} cab={["Nome", g.cab, "Pessoas", "Quem lidera na Geral", ""]} larguras={["32%", "25%", "118px", "", "84px"]}>
        {#each g.itens as d (d.id)}
          <tr>
            <td>{d.nome}{#if d.sigla !== d.nome}{" "}<span class="sigla">· {d.sigla}</span>{/if}{#if d.podeExcluir}{" "}{@render tirar(d)}{/if}</td>
            <td>{d.quem}</td><td>{numero(d.pessoas)}</td>
            <td>{#if d.lider}{d.lider}<small>{d.cargo}</small>{:else}<Etiq tom="verm">sem líder</Etiq>{/if}</td>
            <td><Mais onclick={() => abrir(d)} rotulo={`Abrir ${d.nome}`}>Abrir ›</Mais></td>
          </tr>
        {/each}
      </Tabela>
    </section>
  {/each}
  <p class="nota">Estes 8 são da Igreja: muda-se o nome e quem lidera, mas não se excluem. Cada um vai ganhar a tela dele no futuro. Coral, louvor, casais, bandas e coreografia ficam em “Equipes”, na Estrutura.</p>
{/if}

<style>
  section { display: flex; flex-direction: column; gap: 7px; }
  h2 { font-size: 15px; font-weight: 700; color: var(--sv-titulo); }
  ul { list-style: none; margin: 0; padding: 0; }
  .n { font-size: 12.5px; color: var(--sv-suave); }
  .seta { font-size: 18px; font-weight: 700; color: var(--sv-link); }
  .nota { margin: 0; font-size: 12.5px; line-height: 1.4; color: var(--sv-suave); }
</style>
