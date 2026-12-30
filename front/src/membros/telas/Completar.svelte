<!-- COMPLETAR O ARROLAMENTO (rodada 28, aprovada em 23/11/2026): a secretaria escolhe a situação e como e quando a pessoa entrou (a função eclesiástica só
     aparece para ler: regra dele de 24/11/2026, só a Câmara de liderança e a academia a mudam); ao
     completar, a pessoa sai do grupo "arrolamento a completar" e, em comunhão, vota com 18 anos e 90 dias de entrada. Depois, vai direto para a próxima. A congregação, a área e a Geral
     completam, cada uma só no seu escopo (o servidor confere: api/Arrolamento). Toda ficha do arrolamento tem congregação e ela não muda aqui (G3, decisão
     dele de 24/11/2026: sem congregação não há importação; a de antes da regra volta com o porquê, sem o formulário).
     Os campos em comum/CamposArrolamento.svelte e as regras da tela em comum/arrolamento.ts; o servidor confere tudo de novo. -->
<script lang="ts">
  import { pedir, qs, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr, numero } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import CamposArrolamento from "../../comum/CamposArrolamento.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import { ir, voltar } from "../estado.svelte";
  import type { RespostaFichaArrolamento } from "../tipos";
  import { corDoDepartamento, depoisDe, diaPorExtenso, formInicial, hojeIso, lerRespostaFicha, montarEnvio, notaDaData, type CampoComErro, type FormCompletar } from "../../comum/arrolamento";

  interface Props { matricula: number | null; congregacaoId: number | null; celular: boolean; onnome: (n: string) => void }
  let { matricula, congregacaoId, celular, onnome }: Props = $props();

  const hoje = hojeIso();
  let resp = $state<RespostaFichaArrolamento | null>(null);
  let erro = $state("");
  let form = $state<FormCompletar>({ situacao: "EM_COMUNHAO", formaAdmissao: "", dataAdmissao: "" });
  let erroCampo = $state<{ campo: CampoComErro; mensagem: string } | null>(null);
  let enviando = $state(false);

  const ficha = $derived(resp?.ficha ?? null);
  const depois = $derived(depoisDe(form.situacao));
  const nota = $derived(notaDaData(form.situacao, form.dataAdmissao));

  let seq = 0;
  async function abrir(q: Record<string, number | null>) {
    const meu = ++seq;
    erro = "";
    erroCampo = null;
    const r = await pedir<unknown>("/arrolamento/ficha" + qs(q));
    if (meu !== seq) return;
    if (!r.ok) { if (!r.cancelado) erro = r.mensagem; resp = null; return; }
    const lida = lerRespostaFicha(r.dados);
    resp = lida;
    if (lida.ficha) {
      form = formInicial(lida.ficha);
      onnome(lida.ficha.nome);
    }
    document.querySelector(".conteudo")?.scrollTo?.({ top: 0 });
  }
  function primeira() {
    if (matricula) return abrir({ matricula });
    return abrir({ congregacaoId });
  }
  void primeira();

  function pular() { if (resp?.proxima) void abrir({ matricula: resp.proxima.matricula }); }
  function trocar(novo: FormCompletar) {
    form = novo;
    erroCampo = null;
  }

  async function completar() {
    if (!ficha || enviando) return;
    const envio = montarEnvio(form, ficha, hoje);
    if (!envio.ok) { erroCampo = { campo: envio.campo, mensagem: envio.mensagem }; return; }
    enviando = true;
    const r = await pedir<{ mensagem?: string; proxima: { matricula: number; nome: string } | null }>("/arrolamento/completar", { metodo: "POST", corpo: envio.corpo });
    enviando = false;
    if (!r.ok) { avisarFalha(r); return; }
    ponte().avisar(r.dados.mensagem ?? "Arrolamento completado.", "sucesso");
    if (r.dados.proxima) void abrir({ matricula: r.dados.proxima.matricula });
    else resp = { ficha: null, proxima: null, andamento: resp?.andamento ? { ...resp.andamento, completadas: resp.andamento.completadas + 1, faltam: Math.max(0, resp.andamento.faltam - 1) } : null };
  }

  const sub = $derived.by(() => {
    if (!ficha) return "";
    const lugar = ficha.congregacao ?? "Sem congregação";
    const a = resp?.andamento;
    return `${lugar}${a ? ` · ${numero(a.completadas)} de ${numero(a.vieram)} já completadas` : ""} · ${diaPorExtenso(hoje)}`;
  });
  const linhaQuem = $derived(ficha ? [`matrícula ${numero(ficha.matricula)}`, ficha.idade !== null ? `${ficha.idade} anos` : "", ficha.departamento ?? "", "veio do sistema pago"].filter(Boolean).join(" · ") : "");
</script>

{#snippet quem()}
  {#if ficha}
    <div class="quem">
      <Avatar nome={ficha.nome} tam={celular ? 32 : 36} cor={corDoDepartamento(ficha.departamento)} />
      <span class="quem-t"><strong>{ficha.nome}</strong><small>{linhaQuem}</small></span>
      {#if !celular}<Chip tom="pendente">arrolamento a completar</Chip>{/if}
    </div>
  {/if}
{/snippet}

{#snippet campos()}
  <CamposArrolamento {form} {erroCampo} {hoje} empilhado={celular} ontrocar={trocar} />
{/snippet}

<!-- a função eclesiástica: só para ler, quando a ficha já tem (regra dele de 24/11/2026: só a Câmara de liderança e a academia mudam; o arrolamento não grava) -->
{#snippet funcao()}
  {#if ficha?.funcao}
    <div class="grupo">
      <span class="rot">Função eclesiástica <span class="dica">· só a Câmara de liderança e a academia mudam</span></span>
      <p class="so-ler">{ficha.funcao}</p>
    </div>
  {/if}
{/snippet}

{#snippet muda()}
  <div class="muda">
    <div class="lado"><small>Antes</small><Chip tom="pendente">arrolamento a completar</Chip><small>sem voto</small></div>
    <span class="seta"><Icone nome="seta" tam={18} traco={2.2} /></span>
    <div class="lado"><small>Depois</small><Chip tom={depois.tom}>{depois.rotulo}</Chip><small class:voto={form.situacao === "EM_COMUNHAO"}>{depois.voto}</small></div>
  </div>
{/snippet}

{#snippet botao()}
  <Botao tipo="ouro" icone="check" largo tam={celular ? "grande" : "normal"} ocupado={enviando} onclick={completar}>Completar e ir para a próxima</Botao>
{/snippet}

<div class="completar" class:celular>
  {#if !celular}
    <Cabecalho titulo="Completar o arrolamento" {sub}>
      {#snippet acoes()}
        {#if ficha}<Botao tipo="linha" icone="seta" desligado={!resp?.proxima || enviando} onclick={pular}>Pular esta</Botao>{/if}
      {/snippet}
    </Cabecalho>
  {/if}

  {#if erro}
    <Estado tipo="erro" texto={erro} ontentar={() => void primeira()} />
    <div><Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "painel" })}>Voltar</Botao></div>
  {:else if !resp}
    <Estado tipo="carregando" linhas={5} />
  {:else if !ficha}
    <Cartao>
      <div class="fim">
        <span class="fim-ic"><Icone nome="check" tam={22} traco={2.4} /></span>
        <div><strong>Não falta nenhuma ficha aqui.</strong><p>Todas as que vieram do sistema pago já foram completadas.</p></div>
      </div>
      <div><Botao tipo="ouro" onclick={() => ir({ tela: "painel" }, true)}>Voltar ao painel</Botao></div>
    </Cartao>
  {:else}
    {@render quem()}
    <!-- o formulário fica num lugar só, nos dois desenhos: trocar de desenho não o monta de novo (#319) -->
    <div class={celular ? "solto" : "colunas"}>
      <Cartao titulo="O que falta" nota="o sistema pago não trouxe" solto={celular}>
        <div class={celular ? "solto" : "form"}>
          {@render campos()}
          {@render funcao()}
        </div>
      </Cartao>
      {#if celular}
        {@render muda()}
        {@render botao()}
        <!-- o "Pular esta" do cabeçalho do notebook, embaixo do botão principal no celular (#163) -->
        <Botao tipo="linha" icone="seta" largo desligado={!resp?.proxima || enviando} onclick={pular}>Pular esta</Botao>
      {:else}
        <div class="dir">
          <Cartao titulo="Ao completar">
            <div class="ao">
              {@render muda()}
              {#if nota}<p class="nota">{nota}</p>{/if}
              {@render botao()}
              {#if resp.proxima}<p class="prox">A próxima: {resp.proxima.nome} (nº {numero(resp.proxima.matricula)})</p>{/if}
            </div>
          </Cartao>
          <Cartao titulo="O que veio do sistema pago">
            <dl class="fatos">
              <div><dt>Nome</dt><dd>{ficha.nome}</dd></div>
              <div><dt>Matrícula</dt><dd class="sv-num">{numero(ficha.matricula)}</dd></div>
              <div><dt>Nascimento</dt><dd class:nada={!ficha.nascimento}>{dataBr(ficha.nascimento) || "não veio"}</dd></div>
              <div><dt>Congregação</dt><dd class:nada={!ficha.congregacao}>{ficha.congregacao ?? "não veio"}</dd></div>
              <div><dt>Departamento</dt><dd class:nada={!ficha.departamento}>{ficha.departamento ?? "não veio"}</dd></div>
            </dl>
          </Cartao>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .completar { display: flex; flex-direction: column; gap: 14px; }
  .celular.completar { gap: 12px; }
  .quem { display: flex; align-items: center; gap: 10px; min-height: 62px; padding: 4px 16px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .celular .quem { min-height: 56px; padding: 4px 12px; }
  .quem-t { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .quem-t strong { font-size: 15px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .quem-t small { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (min-width: 641px) { .celular .quem-t small { white-space: normal; } }   /* o tablet com o menu aberto (#319) */
  .solto { display: contents; }
  .colunas { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .dir { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .form { display: flex; flex-direction: column; gap: 14px; }
  .grupo { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .rot { font-size: 14px; font-weight: 700; color: var(--sv-titulo); }
  .dica { font-size: 12.5px; font-weight: 400; color: var(--sv-suave); }
  .so-ler { margin: 0; font-size: 14px; color: var(--sv-titulo); }
  .muda { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .lado { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; line-height: 1.3; }
  .lado small { font-size: 12.5px; color: var(--sv-suave); }
  .lado small.voto { font-weight: 700; color: #166534; }
  :global(html[data-tema="escuro"]) .lado small.voto { color: #86EFAC; }
  .seta { color: var(--sv-suave); display: flex; }
  /* no celular, o antes e o depois numa linha só, como no desenho */
  .celular .muda { flex-wrap: nowrap; gap: 6px; }
  .celular .muda :global(.chip) { font-size: 11.5px; padding: 3px 8px; }
  .ao { display: flex; flex-direction: column; gap: 10px; }
  .nota { font-size: 13px; color: var(--sv-suave); line-height: 1.4; }
  .prox { font-size: 13px; color: var(--sv-suave); }
  .fatos { display: flex; flex-direction: column; margin: 0; }
  .fatos div { display: grid; grid-template-columns: 128px minmax(0, 1fr); gap: 10px; align-items: center; min-height: 30px; border-top: 1px solid var(--sv-linha); font-size: 13.5px; }
  .fatos div:first-child { border-top: 0; }
  .fatos dt { color: var(--sv-suave); }
  .fatos dd { margin: 0; color: var(--sv-titulo); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .fatos dd.nada { font-weight: 400; color: var(--sv-suave); }
  .fim { display: flex; gap: 12px; align-items: flex-start; }
  .fim-ic { width: 40px; height: 40px; border-radius: 12px; background: var(--sv-ok-fundo); color: var(--sv-ok); display: flex; align-items: center; justify-content: center; flex: none; }
  .fim strong { font-size: 15.5px; color: var(--sv-titulo); }
  .fim p { font-size: 13.5px; color: var(--sv-suave); margin-top: 2px; }
  @media (max-width: 1100px) { .colunas { grid-template-columns: 1fr; } }
</style>
