<!-- 7. O CADASTRO RÁPIDO (rodada 9, opção 1 "uma tela só"): poucos campos, e o cadastro vai para a fila; nada preso embaixo (o botão fica no fim).
     Além do desenho, o CPF e o e-mail (opcionais) já adiantam a fila; o celular é opcional. O sexo e o estado civil, que o servidor exige para entrar no rol,
     não estão nesta tela: completam-se na Fila de cadastros (#278). O botão diz "a fila", e não "a secretaria" como no desenho: quem usa já é a secretaria. -->
<script lang="ts">
  import { pedir } from "../../comum/api";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Campo from "../../comum/Campo.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { ir, congregacoesDoCadastro, lerContadores, presoNaCongregacao, MATRICULAS_TRAVADAS } from "../estado.svelte";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const f = $state({ nome: "", dataNascimento: "", cpf: "", email: "", telefone: "", congregacaoId: null as number | null, autorizo: false });
  let congs = $state<{ congregacaoId: number; nome: string }[]>([]);
  let enviando = $state(false);
  let erro = $state("");
  let resultado = $state<{ matricula: number | null; pendencias: string[] } | null>(null);
  // as congregações do escopo de quem cadastra, com ou sem gente no rol (#113; não o resumo do painel, que esconde a congregação vazia)
  let erroCongs = $state("");
  let travadas = $state(false);   // #114: as matrículas novas ainda não começaram (o aviso ao abrir, não só a recusa ao enviar)
  function lerCongregacoes() {
    erroCongs = "";
    void congregacoesDoCadastro().then((x) => {
      if (!x.ok) { erroCongs = x.mensagem; return; }
      congs = x.dados.congregacoes.map((c) => ({ congregacaoId: c.congregacaoId, nome: c.nome }));
      travadas = x.dados.matriculasLiberadas === false;
      if (congs.length === 1 && congs[0]) f.congregacaoId = congs[0].congregacaoId;
    });
  }
  lerCongregacoes();
  const nomeCong = $derived(congs.find((c) => c.congregacaoId === f.congregacaoId)?.nome ?? "");

  async function enviar() {
    erro = "";
    if (f.nome.trim().length < 3) { erro = "Escreva o nome completo."; return; }
    if (!f.dataNascimento) { erro = "Informe o nascimento."; return; }
    if (!f.congregacaoId) { erro = "Escolha a congregação."; return; }
    if (!f.autorizo) { erro = "Marque a autorização para a Igreja guardar os dados."; return; }
    enviando = true;
    // o líder recebe as pendências fora do preCadastro, e só os campos que faltam (api/PreCadastros, resultadoParaQuemLancou)
    const x = await pedir<{ matricula?: number | null; pendencias?: { rotulo: string }[]; preCadastro?: { pendencias?: { rotulo: string }[] } }>("/pre-cadastros", { metodo: "POST", corpo: {
      nome: f.nome.trim(), dataNascimento: f.dataNascimento, cpf: f.cpf.trim() || null, email: f.email.trim() || null, telefone: f.telefone.trim() || null,
      congregacaoId: f.congregacaoId, consentimentoDaPessoa: true } });
    enviando = false;
    if (!x.ok) { erro = x.mensagem; return; }
    resultado = { matricula: x.dados.matricula ?? null, pendencias: (x.dados.preCadastro?.pendencias ?? x.dados.pendencias ?? []).map((p, i) => (i ? p.rotulo.charAt(0).toLowerCase() + p.rotulo.slice(1) : p.rotulo)) };
    Object.assign(f, { nome: "", dataNascimento: "", cpf: "", email: "", telefone: "", autorizo: false });
    void lerContadores();
  }
</script>

<div class="rapido" class:celular>
  {#if !celular}<Cabecalho titulo="Cadastro rápido" sub="Só o essencial; a secretaria confere e completa o resto" />{/if}
  {#if travadas}<Aviso tom="alerta"><strong>{MATRICULAS_TRAVADAS.titulo}</strong> {MATRICULAS_TRAVADAS.texto}</Aviso>{/if}
  {#if resultado}
    {#if resultado.matricula}
      <Aviso tom="ok"><strong>Entrou no rol</strong> com a matrícula {resultado.matricula}.
        {#snippet acao()}<Botao tipo="linha" tam="pequeno" onclick={() => ir({ tela: "ficha", id: resultado!.matricula!, secao: "resumo" })}>Abrir a ficha</Botao>{/snippet}</Aviso>
    {:else}
      <Aviso tom="info"><strong>Está na fila de cadastros.</strong> {resultado.pendencias.join("; ") || "Falta conferir"}.</Aviso>
    {/if}
    <div><Botao tipo="linha" icone="mais" onclick={() => (resultado = null)}>Cadastrar outra pessoa</Botao></div>
  {:else}
    <form class="form" onsubmit={(e) => { e.preventDefault(); void enviar(); }}>
      {#if celular && nomeCong}<p class="onde">{nomeCong}</p>{/if}
      <Campo rotulo="Nome completo" obrigatorio valor={f.nome} oninput={(v) => (f.nome = v)} autocomplete="name" />
      <Campo rotulo="Nascimento" obrigatorio tipo="date" valor={f.dataNascimento} oninput={(v) => (f.dataNascimento = v)} />
      <Campo rotulo="CPF" opcional valor={f.cpf} oninput={(v) => (f.cpf = v)} inputmode="numeric" maxlength={14} dica="Se já tiver, falta menos para completar na fila." />
      <Campo rotulo="E-mail" opcional tipo="email" valor={f.email} oninput={(v) => (f.email = v)} dica="É por onde ela cria a senha." />
      <Campo rotulo="Celular" opcional tipo="tel" valor={f.telefone} oninput={(v) => (f.telefone = v)} inputmode="tel" />
      <div class="grupo"><span class="rot">Congregação <span class="obr">*</span></span>
        {#if erroCongs}<Estado tipo="erro" texto="Não deu para ler as congregações: {erroCongs}" ontentar={lerCongregacoes} />{/if}
        {#if congs.length === 1 && presoNaCongregacao()}<Escolha rotulo={nomeCong} estilo="trava" larga valor={null} opcoes={[]} onescolher={() => {}} />
        {:else}<Escolha rotulo="Escolha a congregação" estilo="campo" larga valor={f.congregacaoId} opcoes={congs.map((c) => ({ valor: c.congregacaoId, rotulo: c.nome }))} onescolher={(v) => (f.congregacaoId = v)} />{/if}
      </div>
      <label class="autorizo"><input type="checkbox" bind:checked={f.autorizo} /><span>Autorizo a Igreja a guardar estes dados para o cadastro de membros.</span></label>
      {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
      <Botao tipo="ouro" tam="grande" largo ocupado={enviando} onclick={() => void enviar()}>Enviar para a fila</Botao>
      <Aviso tom="info">A secretaria de <strong>{nomeCong || "sua congregação"}</strong> confere e aceita. A matrícula sai no aceite.</Aviso>
    </form>
  {/if}
</div>

<style>
  .rapido { display: flex; flex-direction: column; gap: 14px; }
  .form { max-width: 520px; display: flex; flex-direction: column; gap: 14px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); padding: 20px; }
  .celular .form { background: transparent; border: 0; padding: 0; max-width: none; }
  .onde { font-size: 13.5px; color: var(--sv-suave); }
  .grupo { display: flex; flex-direction: column; gap: 6px; }
  .rot { font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  .obr { color: var(--sv-atr); }
  .autorizo { display: flex; gap: 10px; align-items: flex-start; font-size: 14px; color: var(--sv-texto); line-height: 1.4; }
  .autorizo input { width: 20px; height: 20px; margin: 0; flex: none; accent-color: #0A2342; }
  .erro { color: var(--sv-atr); font-weight: 600; font-size: 14px; }
</style>
