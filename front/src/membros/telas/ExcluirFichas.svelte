<!-- EXCLUIR A FICHA que não devia ter entrado (issue #341, pedido dele de 30/12/2026): quem veio na planilha e já tinha saído do ministério. Uma (da ficha)
     ou várias (da lista de Pessoas), só a Geral, com a senha, até 31/01/2027. No jeito da tela irmã da Estrutura ("Excluir a congregação"): quem sai, quem
     não pode sair e por quê, o motivo, o que vai acontecer e a senha. O servidor confere tudo de novo na hora. Não é a saída do rol. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Vai from "../../comum/Vai.svelte";
  import Opcoes from "../../comum/Opcoes.svelte";
  import CampoSenha from "../../comum/CampoSenha.svelte";
  import { pedir, qs, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr } from "../../comum/formato";
  import { ir, voltar, largarEscolha } from "../estado.svelte";
  import type { ExclusaoRapida, FichaParaExcluir } from "../tipos";

  interface Props { ids: readonly number[]; celular: boolean }
  let { ids, celular }: Props = $props();

  type Formulario = ExclusaoRapida & { readonly fichas?: readonly FichaParaExcluir[]; readonly naoAchadas?: readonly number[] };
  let form = $state<Formulario | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const pedidas = ids.join(",");
    const ctl = new AbortController();
    form = null; erro = "";
    void (async () => {
      const r = await pedir<Formulario>("/excluir-fichas" + qs({ ids: pedidas }), { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { erro = r.mensagem; avisarFalha(r); return; }
      form = r.dados;
    })();
    return () => ctl.abort();
  });

  const fichas = $derived(form?.fichas ?? []);
  const saem = $derived(fichas.filter((f) => !f.impede.length));
  const ficam = $derived(fichas.filter((f) => f.impede.length));
  const uma = $derived(saem.length === 1);
  const nFichas = (n: number) => `${n} ${n === 1 ? "ficha" : "fichas"}`;
  const naoExistem = (ids: readonly number[]) => (ids.length === 1 ? `A matrícula ${ids[0]} não existe mais no sistema.` : `As matrículas ${ids.join(", ")} não existem mais no sistema.`);
  const mexidas = $derived(saem.filter((f) => f.naTrilha).length);   // a mudança antiga, que pode ter o nome, continua na trilha: só se diz quando é o caso
  const vai = $derived([
    { icone: "pessoa", forte: uma ? "A ficha e os dados pessoais são apagados." : "As fichas e os dados pessoais são apagados.", texto: "Não dá para desfazer." },
    { icone: "cartao", forte: uma ? `A matrícula ${saem[0]?.membroId} fica livre` : "As matrículas ficam livres", texto: "para um cadastro novo, sem nada de quem saiu." },
    { icone: "doc", forte: "Fica guardado o número,", texto: "com quem excluiu, quando e o motivo." },
    ...(mexidas ? [{ icone: "olho", forte: uma ? "Alguém já tinha mexido nesta ficha." : mexidas === 1 ? "Alguém já tinha mexido em 1 destas fichas." : `Alguém já tinha mexido em ${mexidas} destas fichas.`,
      texto: "A mudança antiga, que pode ter o nome, continua guardada na Auditoria, que só a Geral vê. Lá ela aparece como \"ficha excluída\"." }] : [])
  ]);

  let motivo = $state<string | null>(null);
  let senha = $state("");
  let enviando = $state(false);
  let falha = $state("");
  let erroSenha = $state("");
  async function excluir() {
    if (!saem.length || !motivo || !senha || enviando) return;
    falha = ""; erroSenha = "";
    enviando = true;
    const r = await pedir<{ excluidas: readonly number[]; ficam: readonly FichaParaExcluir[]; naoAchadas: readonly number[] }>("/excluir-fichas", { metodo: "POST", corpo: { matriculas: saem.map((f) => f.membroId), motivo, senha } });
    enviando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 429) erroSenha = r.mensagem;
      else falha = r.mensagem;
      avisarFalha(r);
      return;
    }
    senha = "";
    const n = r.dados.excluidas.length, k = r.dados.ficam.length, fora = r.dados.naoAchadas;
    ponte().avisar(`Pronto: ${n === 1 ? "1 ficha excluída" : `${n} fichas excluídas`}.${k ? ` ${k === 1 ? "1 ficou, porque ganhou" : `${k} ficaram, porque ganharam`} registro agora mesmo.` : ""}${fora.length ? ` ${naoExistem(fora)}` : ""}`, "sucesso");
    largarEscolha();
    ir({ tela: "pessoas" }, true);
  }
</script>

{#snippet lista(quem: readonly FichaParaExcluir[], comPorque: boolean)}
  <ul class="lista">
    {#each quem as f (f.membroId)}
      <li><strong>{f.nome}</strong><span class="sv-num">matrícula {f.membroId} · {f.congregacao ?? "sem congregação"}</span>{#if comPorque}<span class="porque">Por quê: {f.impede.join("; ")}.</span>{/if}</li>
    {/each}
  </ul>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !form}
  <Estado tipo="carregando" linhas={5} />
{:else if !form.pode}
  <Aviso tom="info">A exclusão rápida valeu até {dataBr(form.ate)}.</Aviso>
{:else if !fichas.length}
  <Estado tipo="vazio" texto="Estas fichas não existem mais." />
{:else}
  <div class="excluir" class:celular>
    {#if !celular}
      <Cabecalho titulo={fichas.length === 1 ? `Excluir a ficha: ${fichas[0]?.nome}` : ficam.length ? "Excluir fichas" : `Excluir ${nFichas(saem.length)}`} sub={`só a Secretaria Geral · até ${dataBr(form.ate)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "pessoas" })}>Cancelar</Botao>{/snippet}
      </Cabecalho>
    {/if}
    <Aviso tom="info">É só para quem entrou pela planilha e <strong>já tinha saído do ministério</strong>. Quem sai da igreja agora não se exclui: sai do rol, e o nome fica no registro.</Aviso>
    {#if form.naoAchadas?.length}<Aviso tom="info">{naoExistem(form.naoAchadas)}</Aviso>{/if}
    {#if ficam.length}
      <Cartao titulo={ficam.length === 1 ? "Esta não pode ser excluída" : "Estas não podem ser excluídas"} nota={nFichas(ficam.length)}>{@render lista(ficam, true)}</Cartao>
    {/if}
    {#if saem.length}
      <Cartao titulo="Quem sai do sistema" nota={nFichas(saem.length)}>{@render lista(saem, false)}</Cartao>
      <Cartao titulo="O motivo"><Opcoes rotulo="O motivo" valor={motivo} onescolher={(v) => (motivo = v)} opcoes={form.motivos.map((m) => ({ valor: m.chave, rotulo: m.rotulo }))} /></Cartao>
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} {celular} /></Cartao>
      <CampoSenha id="ex-ficha-senha" titulo="Sua senha" sub="a mesma com que você entra no sistema" valor={senha} erro={erroSenha} {celular}
        oninput={(v) => (senha = v)} onenter={() => void excluir()} />
      {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
      <Botao tipo="perigo" icone="fechar" tam={celular ? "grande" : "normal"} largo ocupado={enviando} desligado={!motivo || !senha} onclick={() => void excluir()}>{uma ? "Excluir a ficha com a minha senha" : `Excluir ${nFichas(saem.length)} com a minha senha`}</Botao>
    {/if}
  </div>
{/if}

<style>
  .excluir { display: flex; flex-direction: column; gap: 14px; max-width: 640px; }
  .celular { gap: 10px; max-width: none; }
  .lista { list-style: none; margin: 0; padding: 0; max-height: 320px; overflow-y: auto; }
  .lista li { display: flex; flex-direction: column; gap: 2px; padding: 8px 0; font-size: 13px; color: var(--sv-suave); }
  .lista li + li { border-top: 1px solid var(--sv-linha); }
  .lista strong { font-size: 14.5px; color: var(--sv-titulo); }
  .porque { color: var(--sv-atr); font-weight: 600; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
</style>
