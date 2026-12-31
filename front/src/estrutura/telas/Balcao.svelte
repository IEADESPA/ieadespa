<!-- O ACEITE NO BALCÃO (r34-balcao, com o passo de assinar de r35AsBalcao só com a senha: a resposta dele de 03/12). Para quem não usa celular: a
     secretaria (da congregação, da área ou a Geral) escolhe quem toma posse, lê as três partes junto com a pessoa e vira a tela: a PESSOA marca a frase e
     digita a senha DELA (o servidor confere a credencial dela, não a de quem atende). Fica no termo "aceito no balcão da secretaria de ..., atendida
     por ...", com a data e a hora. -->
<script lang="ts">
  import { untrack } from "svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr, primeiroNome, semAcento } from "../../comum/formato";
  import { voltar, inicio } from "../estado.svelte";
  import FraseAceite from "../partes/FraseAceite.svelte";
  import CampoSenha from "../../comum/CampoSenha.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import CaixaFeito from "../partes/CaixaFeito.svelte";
  import { anoNaLinha, tituloDaParte, depoisDoAceite } from "../termos";
  import type { AceiteFeito, TermoAberto, TermoDaLista, TermosDoNivel } from "../tipos";

  interface Props { termoId: number | null; celular: boolean }
  let { termoId, celular }: Props = $props();

  const eu = ponte().sessao().nome;
  const nivel = $derived(inicio.dados?.nivel ?? "local");
  const hoje = $derived(inicio.dados?.hoje ?? "");
  const semTitulo = (n: string) => n.replace(/^(Pr|Pb|Ev|Dc|Diác|Miss)\.\s+/, "");

  // ---------- quem toma posse: os termos sem aceite do alcance ----------
  let pendentes = $state<TermoDaLista[] | null>(null);
  let ano = $state(0);
  let erroLista = $state("");
  let tentativaLista = $state(0);
  $effect(() => {
    void tentativaLista;
    const ctl = new AbortController();
    erroLista = "";
    void (async () => {
      const r = await pedir<TermosDoNivel>("/termos-posse/lista", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { pendentes = r.dados.lista.filter((t) => !t.aceito); ano = r.dados.ano; }
      else { erroLista = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });
  // o termo já escolhido na chegada (a rota); depois, a escolha na tela
  let escolhido = $state<number | null>(untrack(() => termoId));
  let busca = $state("");
  const achados = $derived(!pendentes ? [] : !busca.trim() ? pendentes
    : pendentes.filter((t) => semAcento(`${t.pessoa} ${t.rotulo} ${t.onde}`).toLowerCase().includes(semAcento(busca.trim()).toLowerCase())));

  // ---------- o termo escolhido, com as três partes (a secretaria lê sem a qualificação) ----------
  let termo = $state<TermoAberto | null>(null);
  let erroTermo = $state("");
  $effect(() => {
    const id = escolhido;
    termo = null; erroTermo = ""; lendo = null; frase = false; senha = ""; erro = ""; feito = null;
    if (!id) return;
    const ctl = new AbortController();
    void (async () => {
      const r = await pedir<{ termo: TermoAberto }>(`/termos-posse/termo/${id}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) termo = r.dados.termo;
      else { erroTermo = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });
  // a secretaria do balcão: a da congregação do termo, a da área ou a Geral (o servidor escreve a mesma coisa no termo)
  const ondeBalcao = $derived(!termo ? "" : nivel === "geral" ? "Secretaria Geral"
    : nivel === "area" ? `secretaria da ${inicio.dados?.areas[0]?.nome ?? "área"}` : `secretaria de ${termo.onde.replace(/ \(\d+\)$/, "")}`);
  const quem = $derived(termo ? primeiroNome(semTitulo(termo.pessoa)) : "");

  let lendo = $state<number | null>(null);

  // ---------- assinar: a frase e a senha DA PESSOA ----------
  let frase = $state(false);
  let senha = $state("");
  let erro = $state("");
  let enviando = $state(false);
  let feito = $state<AceiteFeito | null>(null);
  async function assinar() {
    if (enviando || !termo) return;
    if (!frase) { erro = "A pessoa precisa marcar a frase."; return; }
    if (!senha) { erro = `Peça para ${quem} digitar a senha.`; return; }
    enviando = true; erro = "";
    const r = await pedir<AceiteFeito>(`/termos-posse/balcao/${termo.termoId}`, { metodo: "POST", corpo: { frase: true, senha } });
    enviando = false;
    senha = "";
    if (!r.ok) { erro = r.mensagem; return; }
    feito = r.dados;
    ponte().avisar(`Pronto: o termo de ${quem} foi aceito no balcão.`, "sucesso");
    if (pendentes) pendentes = pendentes.filter((t) => t.termoId !== termo!.termoId);
  }
  function outro() { escolhido = null; busca = ""; }
</script>

{#snippet pessoaEscolhida()}
  {#if termo}
    <div class="escolhido">
      <Avatar nome={semTitulo(termo.pessoa)} tam={30} cor="#15803D" />
      <span class="txt"><strong>{termo.pessoa}</strong><small>{termo.rotulo} de {termo.onde.replace(/ \(\d+\)$/, "")} · termo de {termo.ano}</small></span>
      {#if !feito}<button type="button" class="trocar" onclick={outro}>Trocar</button>{/if}
    </div>
  {/if}
{/snippet}

{#snippet escolher()}
  <div class="campo">
    <label class="rot" for="balcao-quem">Quem toma posse<span class="sub">{" · os termos ainda sem aceite"}</span></label>
    <div class="caixa"><Icone nome="busca" tam={16} traco={2} /><input id="balcao-quem" type="search" placeholder="Nome, cargo ou congregação" autocomplete="off" bind:value={busca} /></div>
    {#if erroLista}<Estado tipo="erro" texto={erroLista} ontentar={() => (tentativaLista += 1)} />
    {:else if !pendentes}<Estado tipo="carregando" linhas={3} />
    {:else if !pendentes.length}<p class="msg">Ninguém esperando o aceite agora: todos os termos do seu alcance já foram aceitos.</p>
    {:else if !achados.length}<p class="msg">Ninguém com esse nome esperando o aceite.</p>
    {:else}
      <ul class="achados">
        {#each achados.slice(0, 30) as t (t.termoId)}
          <li><button type="button" onclick={() => (escolhido = t.termoId)}><Avatar nome={semTitulo(t.pessoa)} tam={28} cor="#15803D" />
            <span class="txt"><strong>{t.pessoa}</strong><small>{anoNaLinha({ ano, lista: pendentes }, t)}{t.rotulo} · {t.onde}</small></span></button></li>
        {/each}
      </ul>
    {/if}
  </div>
{/snippet}

{#snippet partes()}
  {#if termo}
    <ul class="partes">
      {#each [0, 1, 2] as i (i)}
        <li>
          <div class="p-lin">
            <span class="ic"><Icone nome="doc" tam={16} traco={2} /></span>
            <span class="txt"><strong>{i + 1}. {i === 0 ? `O cargo · ${termo.dirigente ? "Art. 117" : termo.funcao}` : i === 1 ? "Os dados (LGPD)" : "O acesso ao sistema"}</strong>
              <small>{i === 0 ? "o serviço do cargo · muda conforme o cargo" : i === 1 ? "proteção de dados pessoais · igual para todos" : "o acesso da função · igual para todos"}</small></span>
            <button type="button" class="link" aria-expanded={lendo === i} onclick={() => (lendo = lendo === i ? null : i)}>{lendo === i ? "Fechar" : celular ? "Ler" : "Ler na tela"}</button>
          </div>
          {#if lendo === i}
            <div class="leitura">
              <strong class="l-tit">{tituloDaParte(termo, i)}</strong>
              {#if i === 0}{#each termo.parte1 ?? [] as [tit, x], k (k)}{#if tit || x}<p>{#if tit}<strong>{tit}</strong>{" "}{/if}{x}</p>{/if}{/each}
              {:else}<p>{i === 1 ? termo.parte2 : termo.parte3}</p>{/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#snippet assinarBloco()}
  {#if termo}
    <span class="instr">{quem} marca a frase e digita a própria senha. O aceite vale para as três partes.</span>
    <strong class="sub-tit">A frase, lida com {quem}</strong>
    <FraseAceite texto={termo.frase ?? ""} marcada={frase} {celular} onmudar={(v) => { frase = v; erro = ""; }} />
    <CampoSenha id="balcao-senha" titulo="A senha de {quem}" sub="só a pessoa digita" valor={senha} {erro} {celular}
      oninput={(v) => { senha = v; erro = ""; }} onenter={() => void assinar()} />
    {#if frase}<Botao tipo="ouro" icone="chave" tam="grande" largo ocupado={enviando} onclick={() => void assinar()}>Assinar as 3 partes</Botao>
    {:else}<p class="nota">Sem marcar a frase, o botão de assinar não aparece.</p>{/if}
  {/if}
{/snippet}

{#snippet feitoBloco()}
  {#if termo && feito}
    <CaixaFeito titulo="Aceito no balcão" sub="em {feito.aceitoEm}, com a senha de {quem}, atendida por {eu}." />
    <Cartao titulo="O que ficou guardado">
      <Fatos linhas={[["Onde", `balcão da ${ondeBalcao}`], ["Código", `${feito.codigo} (está no PDF e no QR)`], ["Depois", depoisDoAceite("faltam o Presidente e o Sec. Geral")]]} {celular} />
    </Cartao>
    <div class="botoes">
      <Botao tipo="ouro" icone="pessoa" onclick={outro}>Outro aceite no balcão</Botao>
      <Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "termos" })}>Voltar aos termos</Botao>
    </div>
  {/if}
{/snippet}

<div class="balcao" class:celular>
  {#if !celular}
    <Cabecalho titulo="Aceite do termo no balcão" sub="para quem não usa celular · atendida por {eu}{ondeBalcao ? `, ${ondeBalcao}` : ''} · {dataBr(hoje)}">
      {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "termos" })}>Cancelar</Botao>{/snippet}
    </Cabecalho>
  {/if}
  {#if !escolhido}
    {#if celular}{@render escolher()}{:else}<div class="estreito"><Cartao titulo="Quem toma posse">{@render escolher()}</Cartao></div>{/if}
  {:else if erroTermo}
    <Estado tipo="erro" texto={erroTermo} ontentar={outro} />
  {:else if !termo}
    <Estado tipo="carregando" linhas={5} />
  {:else if termo.aceito && !feito}
    {@render pessoaEscolhida()}
    <p class="msg">Este termo já foi aceito ({termo.aceitoEm}).</p>
    <div><Botao tipo="linha" onclick={outro}>Escolher outra pessoa</Botao></div>
  {:else if celular}
    {@render pessoaEscolhida()}
    {#if feito}{@render feitoBloco()}{:else}
      <Cartao titulo="As três partes" pad="justo">{@render partes()}</Cartao>
      {@render assinarBloco()}
      <p class="nota">Fica no termo: "aceito no balcão da {ondeBalcao}, atendida por {eu}", com a data e a hora.</p>
    {/if}
  {:else}
    <div class="dois">
      <div class="col">
        <Cartao titulo="Quem toma posse">
          <div class="pilha">
            {@render pessoaEscolhida()}
            <Fatos linhas={[["O cargo", termo.cargo], ["Mandato", termo.mandato], ["Deu a posse", termo.postoPor ? `${termo.postoPor}${termo.postoEm ? `, em ${termo.postoEm.slice(0, 5)}` : ""}` : "não registrado no sistema"],
              ["Onde", `balcão da ${ondeBalcao}: também pode ser o da área ou o da Geral`]]} />
          </div>
        </Cartao>
        {#if !feito}<Cartao titulo="As três partes, para ler junto com {quem}">{@render partes()}</Cartao>{/if}
      </div>
      <div class="col">
        {#if feito}{@render feitoBloco()}{:else}
          <Cartao titulo="Vire a tela para {quem}">
            {#snippet direita()}<span class="etiq">só a pessoa digita</span>{/snippet}
            <div class="pilha">{@render assinarBloco()}</div>
          </Cartao>
          <p class="nota">Fica no termo: "aceito no balcão da {ondeBalcao}, atendida por {eu}", com a data e a hora.</p>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .balcao { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .estreito { max-width: 620px; }
  .campo { display: flex; flex-direction: column; gap: 6px; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .sub { font-weight: 400; color: var(--sv-suave); }
  .caixa { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px; border: 1px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); color: var(--sv-suave); }
  .caixa input { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; font-size: 13.5px; padding: 9px 0; outline: none; color: var(--sv-texto); }
  .caixa:focus-within { border-color: #FFB800; box-shadow: 0 0 0 3px rgba(255, 184, 0, .25); }
  .celular .caixa input { font-size: 16px; }
  .escolhido { display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 0 10px; border: 2px solid #FFB800; border-radius: 10px; background: var(--sv-campo); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt small { font-size: 11.5px; color: var(--sv-suave); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .trocar, .link { font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 6px 2px; flex: none; }
  .achados { list-style: none; margin: 0; padding: 0; border: 1px solid var(--sv-borda); border-radius: 10px; overflow: hidden; max-height: 360px; overflow-y: auto; }
  .achados .txt small { white-space: normal; }
  .achados li + li { border-top: 1px solid var(--sv-linha); }
  .achados button { width: 100%; display: flex; align-items: center; gap: 10px; background: var(--sv-sup); border: 0; padding: 7px 10px; font: inherit; cursor: pointer; text-align: left; }
  .achados button:hover { background: var(--sv-campo); }
  .partes { list-style: none; margin: 0; padding: 0; }
  .partes li + li { border-top: 1px solid var(--sv-linha); }
  .p-lin { display: flex; align-items: center; gap: 10px; min-height: 44px; }
  .ic { width: 30px; height: 30px; flex: none; border-radius: 8px; background: #E8EEFB; color: #1D4ED8; display: flex; align-items: center; justify-content: center; }
  .leitura { margin: 0 0 10px 40px; padding: 10px 12px; border: 1px solid var(--sv-borda); border-radius: 10px; background: var(--sv-fundo); font-size: 12.5px; line-height: 1.5; color: var(--sv-texto); max-height: 320px; overflow-y: auto; }
  .celular .leitura { margin-left: 0; }
  .leitura p { margin: 0 0 6px; text-align: justify; }
  .leitura strong { color: var(--sv-titulo); }
  .l-tit { display: block; padding-bottom: 6px; }
  .instr { font-size: 13px; line-height: 1.4; color: var(--sv-texto); }
  .sub-tit { font-size: 12.5px; font-weight: 700; color: var(--sv-titulo); }
  .etiq { font-size: 11.5px; font-weight: 700; padding: 2px 8px; border-radius: 10px; background: #E3ECFD; color: #1D4ED8; white-space: nowrap; }
  .botoes { display: flex; gap: 10px; flex-wrap: wrap; }
  .msg { margin: 0; font-size: 12.5px; color: var(--sv-suave); }
  .nota { margin: 0; font-size: 11.5px; line-height: 1.45; color: var(--sv-suave); }
  @media (max-width: 1100px) { .dois { grid-template-columns: 1fr; } }
</style>
