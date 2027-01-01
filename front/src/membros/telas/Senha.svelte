<!-- A SENHA PARA ENTRAR. Primeiro, o ACESSO POR E-MAIL (issue #356, pedido dele de 31/12/2026): a pessoa recebe a matrícula e um botão, e cria a senha dela;
     sem e-mail na ficha, a secretaria cadastra ali mesmo e envia. Quem já tem senha não recebe (usa o "Esqueci a senha").
     Depois, como segunda opção, a SENHA PROVISÓRIA (r37-senha "semEmail", aprovada em 08/12/2026; login novo, #120), que a secretaria gera para quem não tem
     e-mail ou perdeu o acesso a ele. A provisória vale 7 dias e uma vez só: com ela a
     pessoa entra e cria a senha dela, que só ela sabe (app: "Crie a sua senha"). Quem gera, o servidor confere (api/GestaoPinMembro): a pessoa no escopo,
     nunca a própria e, para quem tem cargo, a secretaria do nível de cima, com a confirmação recente (shared/nivelDoCargo.js); a recusa vem em português.
     Pela decisão final do Presidente (08/12/2026), a senha nunca cai por causa de cargo: a provisória é só esta, pedida pela pessoa à secretaria. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Campo from "../../comum/Campo.svelte";
  import { pedir, qs } from "../../comum/api";
  import { dataBr, primeiroNome } from "../../comum/formato";
  import { voltar } from "../estado.svelte";
  import { acessoDe } from "../rotulos";
  import type { EnvioAcesso, PaginaPessoas, PessoaAcesso, PessoaLista } from "../tipos";

  interface Props { id: number; celular: boolean; onnome: (nome: string) => void }
  let { id, celular, onnome }: Props = $props();

  interface Gerada { senhaProvisoria: string; nome: string; validadeDias: number; avisadoPorEmail: boolean; mensagem?: string }

  const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hoje = isoLocal(new Date());

  let pessoa = $state<PessoaLista | null>(null);
  let acesso = $state<PessoaAcesso | null>(null);
  let erroLer = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erroLer = "";
    void (async () => {
      const r = await pedir<PaginaPessoas>("/pessoas" + qs({ pagina: 1, porPagina: 1, matricula: id }), { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!r.ok) { if (!r.cancelado) erroLer = r.mensagem; return; }
      const a = await pedir<{ pessoas: readonly PessoaAcesso[] }>("/acesso-email" + qs({ ids: id }), { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (!a.ok) { if (!a.cancelado) erroLer = a.mensagem; return; }
      acesso = a.dados.pessoas[0] ?? null;
      const p = r.dados.itens.find((x) => x.membroId === id) ?? null;
      if (!p) { erroLer = "Pessoa não encontrada."; return; }
      pessoa = p;
      onnome(p.nome);
    })();
    return () => ctl.abort();
  });

  // "a Sueli" / "o Paulo"; "dela" / "dele"
  const ela = $derived(pessoa?.sexo === "F");
  const curto = $derived(pessoa ? primeiroNome(pessoa.nome) : "");
  const aNome = $derived(`${ela ? "a" : "o"} ${curto}`);
  const daNome = $derived(`${ela ? "da" : "do"} ${curto}`);
  const dela = $derived(ela ? "dela" : "dele");
  // o e-mail da ficha, sem mostrar inteiro: "deb•••@gmail.com"
  const emailCurto = $derived.by(() => {
    const e = pessoa?.email?.trim();
    if (!e) return null;
    const [local = "", dominio = ""] = e.split("@");
    return `${local.slice(0, 3)}•••@${dominio}`;
  });
  const sub = $derived(pessoa ? `ficha do membro · ${pessoa.congregacao ?? "sem congregação"}${pessoa.funcao ? ` · ${pessoa.funcao}${pessoa.cargoDesde ? ` desde ${dataBr(pessoa.cargoDesde)}` : ""}` : ""} · hoje, ${dataBr(hoje)}` : "");

  // ---------- #356: o acesso por e-mail (sem e-mail na ficha: grava o e-mail pela mesma rota do lápis da ficha e envia) ----------
  const temSenha = $derived(acesso?.acesso.estado === "CRIOU");
  const jaFoi = $derived(acesso !== null && ["ENVIADO", "NA_FILA"].includes(acesso.acesso.estado));
  const semEmail = $derived(!pessoa?.email?.trim());
  let novoEmail = $state("");
  let enviando = $state(false);
  let erroEnvio = $state("");
  let saiu = $state<{ readonly naFila: boolean; readonly ate: string } | null>(null);
  async function enviarAcesso() {
    if (enviando || !pessoa) return;
    const email = novoEmail.trim();
    erroEnvio = ""; saiu = null;
    if (semEmail && !email) { erroEnvio = `Escreva o e-mail ${daNome}.`; return; }
    enviando = true;
    if (semEmail) {
      // confere de novo antes de gravar: se a pessoa ganhou um cargo ou saiu do rol com esta tela aberta, o e-mail não entra na ficha à toa
      const a = await pedir<{ pessoas: readonly PessoaAcesso[] }>("/acesso-email" + qs({ ids: id }));
      if (!a.ok) { enviando = false; erroEnvio = a.mensagem; return; }
      acesso = a.dados.pessoas[0] ?? acesso;
      if (acesso?.impede && !acesso.soFaltaEmail) { enviando = false; return; }
      const g = await pedir<{ valor?: string | null }>(`/pessoas/${id}/ficha/campo`, { metodo: "POST", corpo: { campo: "email", valor: email, valorLido: pessoa.email } });
      if (!g.ok) { enviando = false; erroEnvio = g.mensagem; return; }
      pessoa = { ...pessoa, email: g.dados.valor ?? email };
      novoEmail = "";
    }
    const r = await pedir<EnvioAcesso>("/acesso-email", { metodo: "POST", corpo: { matriculas: [id] } });
    enviando = false;
    if (!r.ok) { erroEnvio = r.mensagem; return; }
    const e = r.dados;
    const agora = [...e.enviados, ...e.naFila, ...e.naoSairam, ...e.ficam][0];
    if (agora) acesso = agora;
    if (e.ficam[0]) erroEnvio = `Não dá para enviar: ${e.ficam[0].impede}.`;
    else if (e.naoSairam.length) erroEnvio = "O e-mail não saiu agora. Confira o endereço e tente de novo.";
    else saiu = { naFila: e.naFila.length > 0, ate: e.ate };
  }

  // ---------- gerar: a confirmação na própria tela; a senha aparece UMA vez ----------
  let confirmando = $state(false);
  let gerando = $state(false);
  let erro = $state("");
  let gerada = $state<Gerada | null>(null);
  async function gerar() {
    if (gerando) return;
    gerando = true; erro = "";
    const r = await pedir<Gerada>("/gestao/pin-membro", { metodo: "POST", corpo: { membroId: id } });
    gerando = false; confirmando = false;
    if (!r.ok) { erro = r.mensagem; return; }
    gerada = r.dados;
  }
  const ate = $derived.by(() => {
    if (!gerada) return "";
    const d = new Date();
    d.setDate(d.getDate() + gerada.validadeDias);
    return dataBr(isoLocal(d)).slice(0, 5);
  });
</script>

{#snippet fatos()}
  <dl class="fatos" class:celular>
    <div><dt>Quem</dt><dd class="sv-num">{pessoa?.nome} · {id}</dd></div>
    <div><dt>O cargo</dt><dd>{pessoa?.funcao ?? "não tem"}</dd></div>
    <div><dt>E-mail na ficha</dt><dd>{emailCurto ?? "não tem"}</dd></div>
    {#if acesso}{@const a = acessoDe(acesso.acesso)}<div><dt>O acesso</dt><dd><Chip tom={a.tom}>{a.rotulo}</Chip></dd></div>{/if}
  </dl>
{/snippet}

{#snippet cartaoAcesso()}
  <Cartao titulo="Acesso por e-mail">
    {@render fatos()}
    {#if saiu}
      <Aviso tom={saiu.naFila ? "info" : "ok"}>{#if saiu.naFila}<strong>Está na fila.</strong> O limite de e-mails desta hora acabou: o e-mail {daNome} sai sozinho daqui a pouco.
        {:else}<strong>Enviado para {emailCurto}.</strong> {ela ? "Ela" : "Ele"} toca no botão do e-mail e cria a senha {dela}. Vale até {dataBr(saiu.ate)}. Se não achar, olhe a caixa de spam.{/if}</Aviso>
    {:else if temSenha}
      <Aviso tom="ok"><strong>{`${ela ? "A" : "O"} ${curto} já tem senha.`}</strong> Se esqueceu, usa o "Esqueci a senha" na entrada: o código vai para o e-mail {dela}.</Aviso>
    {:else if acesso?.impede && !acesso.soFaltaEmail}
      <Aviso tom="alerta">Não dá para enviar: {acesso.impede}.</Aviso>
    {:else}
      {#if semEmail}
        <Campo rotulo={`O e-mail ${daNome}`} tipo="email" inputmode="email" valor={novoEmail} oninput={(v) => (novoEmail = v)} placeholder="nome@gmail.com" maxlength={150}
          dica={`Fica na ficha ${dela}. Confira com ${ela ? "ela" : "ele"} antes: é para esse endereço que vai o acesso.`} />
      {/if}
      <Botao tipo="ouro" icone="envelope" largo ocupado={enviando} onclick={() => void enviarAcesso()}>{semEmail ? "Cadastrar o e-mail e enviar o acesso" : jaFoi ? "Enviar de novo" : "Enviar o acesso por e-mail"}</Botao>
      <p class="nota">{jaFoi ? "O e-mail de antes deixa de valer quando sai um novo." : `${ela ? "Ela" : "Ele"} recebe a matrícula e um botão para criar a senha ${dela}. Ninguém precisa ditar senha. Vale 7 dias e uma vez só.`}</p>
    {/if}
    {#if erroEnvio}<p class="msg erro" role="alert">{erroEnvio}</p>{/if}
  </Cartao>
{/snippet}

{#snippet cartaoSenha()}
  <Cartao titulo="Ou uma senha provisória">
    {#snippet direita()}{#if gerada}<Chip tom="ok">gerada agora</Chip>{/if}{/snippet}
    {#if gerada}
      <div class="gerada" aria-live="polite">
        <span class="g-rot">A senha provisória {daNome}</span>
        <strong class="g-senha sv-num">{gerada.senhaProvisoria}</strong>
        <span class="g-rot">vale {gerada.validadeDias} dias (até {ate}) e uma vez só</span>
      </div>
      <p class="nota">{celular ? `Entregue em mãos ou por telefone. Ao entrar, ${ela ? "ela" : "ele"} cria a senha ${dela}.`
        : `Entregue em mãos ou por telefone, nunca por foto em grupo. Ao entrar com ela, ${aNome} cria a senha ${dela}, que só ${ela ? "ela" : "ele"} sabe. Fica registrado quem gerou.`}{gerada.avisadoPorEmail ? ` ${ela ? "Ela" : "Ele"} recebeu um aviso no e-mail.` : ""}</p>
    {:else if confirmando}
      <p class="confirma">{`A senha de agora ${daNome} deixa de valer e as sessões abertas ${dela} se encerram. Gerar a provisória?`}</p>
      <div class="botoes">
        <Botao tipo="ouro" icone="chave" ocupado={gerando} onclick={() => void gerar()}>Gerar agora</Botao>
        <Botao tipo="linha" onclick={() => (confirmando = false)}>Não</Botao>
      </div>
    {:else}
      <p class="nota">Só para quem não tem e-mail ou não consegue abrir o dele.</p>
      <Botao tipo="linha" icone="chave" largo onclick={() => { confirmando = true; erro = ""; }}>Gerar a senha provisória</Botao>
      <p class="nota">Ela aparece uma vez só, aqui. Entregue em mãos ou por telefone, nunca por foto em grupo.</p>
    {/if}
    {#if erro}<p class="msg erro" role="alert">{erro}</p>{/if}
  </Cartao>
{/snippet}

<div class="senha" class:celular>
  {#if erroLer}
    <Estado tipo="erro" texto={erroLer} ontentar={() => tentativa++} />
  {:else if !pessoa}
    <Estado tipo="carregando" linhas={5} />
  {:else if celular}
    {@render cartaoAcesso()}
    {@render cartaoSenha()}
  {:else}
    <Cabecalho titulo={`${pessoa.nome} · a senha para entrar`} {sub}>
      {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "ficha", id, secao: "resumo" })}>Voltar à ficha</Botao>{/snippet}
    </Cabecalho>
    <div class="dois">
      {@render cartaoAcesso()}
      <div class="coluna">
      {@render cartaoSenha()}
      <Cartao titulo="Quem envia o acesso ou gera a provisória">
        <dl class="fatos regra">
          <div><dt>Cargo da congregação</dt><dd>a área</dd></div>
          <div><dt>Cargo da área</dt><dd>a Secretaria Geral</dd></div>
          <div><dt>Cargo da Geral</dt><dd>outra pessoa da Secretaria Geral, nunca a própria; o Presidente é avisado</dd></div>
          <div><dt>Membro sem cargo</dt><dd>a secretaria da congregação</dd></div>
        </dl>
      </Cartao>
      </div>
    </div>
  {/if}
</div>

<style>
  .senha { display: flex; flex-direction: column; gap: 14px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .coluna { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
  .fatos { display: flex; flex-direction: column; margin: 0; }
  .fatos div { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: 10px; padding: 6px 0; }
  .fatos.regra div { grid-template-columns: 104px minmax(0, 1fr); }
  .fatos.celular div { grid-template-columns: 82px minmax(0, 1fr); padding: 5px 0; }
  .fatos div + div { border-top: 1px solid var(--sv-linha); }
  dt { font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; }
  dd { margin: 0; font-size: 13px; font-weight: 700; color: var(--sv-titulo); line-height: 1.4; min-width: 0; overflow-wrap: anywhere; }
  .gerada { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 12px; border-radius: 12px; border: 2px dashed #FFB800; background: #FFF8E1; }
  .g-rot { font-size: 12px; color: var(--sv-suave); }
  .g-senha { font-size: 30px; letter-spacing: 4px; color: var(--sv-titulo); font-weight: 800; }
  .celular .g-senha { font-size: 26px; }
  .nota { margin: 0; font-size: 12px; line-height: 1.45; color: var(--sv-suave); }
  .confirma { margin: 0; font-size: 13px; line-height: 1.45; color: var(--sv-texto); }
  .botoes { display: flex; gap: 8px; flex-wrap: wrap; }
  .msg { margin: 0; font-size: 12.5px; }
  .erro { color: var(--sv-atr); font-weight: 600; }
</style>
