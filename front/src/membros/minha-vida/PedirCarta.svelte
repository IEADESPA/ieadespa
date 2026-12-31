<!-- "Pedir a minha carta" (r31-pedido, com a cidade, e r29-confirmar): o membro sai do rol na hora, com a carta de mudança, sem ninguém aprovar.
     Passo 1: para qual cidade (da lista das cidades do Brasil; em branco, Parauapebas - PA) e quais filhos menores vão junto, com o histórico que a carta
     leva. Passo 2: o que acontece na hora e depois, e a confirmação com a senha da pessoa (no desenho, o PIN, que o login novo trocou pela senha). Passo 3 é a casca só das
     cartas ("Minhas cartas", MinhasCartas.svelte), aberta pela ponte com a sessão nova. Tudo o que a tela diz vem da prévia (api/MinhaSaida). -->
<script lang="ts">
  import { onMount } from "svelte";
  import { ponte } from "../../comum/ponte";
  import { tela } from "../../comum/tela.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Caminho from "../../comum/Caminho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Estado from "../../comum/Estado.svelte";
  import CampoCidade from "./CampoCidade.svelte";
  import FilhosDaSaida from "./FilhosDaSaida.svelte";
  import {
    lerPrevia, sair, fatosDaPrevia, subDaPessoa, corDaIdade, tomDaSituacao, oQueAconteceNaHora, oQueVemDepois, quemSai, comArtigo,
    type Previa, type Sexo, type Linha
  } from "./saida";

  const PASSOS = [["Para onde e quem vai", "a cidade e os filhos"], ["Conferir e confirmar", "vale na hora"], ["As cartas prontas", "em PDF"]] as const;

  let previa = $state<Previa | null>(null);
  let erro = $state("");
  let passo = $state<1 | 2>(1);
  let cidade = $state("");
  let campoCidade = $state<CampoCidade | null>(null);
  let marcados = $state<readonly number[]>([]);
  let senha = $state("");
  let enviando = $state(false);
  let erroSair = $state("");

  async function carregar(): Promise<void> {
    erro = "";
    const r = await lerPrevia();
    if (!r.ok) { erro = r.mensagem; return; }
    previa = r.dados;
    marcados = r.dados.filhos.map((f) => f.membroId);
  }
  onMount(() => { void carregar(); });

  const filhosMarcados = $derived(previa ? previa.filhos.filter((f) => marcados.includes(f.membroId)) : []);
  const celular = $derived(tela.celular);

  // o caminho do topo ("Minha vida › Pedir a minha carta"); o ← do celular volta um passo
  $effect(() => {
    const p = ponte();
    // no passo 1, o ☰ do topo, como no desenho; no passo 2, o ← volta ao passo 1
    const voltar = passo === 2 ? () => irPasso(1) : null;
    p.trilha([{ rotulo: "Minha vida", ir: () => p.irMeuPainel("minhavida") }, { rotulo: "Pedir a minha carta" }], "Pedir a minha carta", voltar);
  });
  function irPasso(n: 1 | 2): void {
    passo = n;
    erroSair = "";
    document.querySelector(".conteudo")?.scrollTo?.({ top: 0 });
  }

  async function continuar(): Promise<void> {
    if ((await campoCidade?.conferir()) == null) return;
    irPasso(2);
  }

  async function confirmar(): Promise<void> {
    if (enviando || !previa) return;
    erroSair = "";
    if (!senha) { erroSair = "Digite a sua senha."; return; }
    enviando = true;
    const r = await sair({ destino: cidade, filhos: filhosMarcados.map((f) => f.membroId), senha });
    enviando = false;
    if (!r.ok) { erroSair = r.mensagem; senha = ""; return; }
    const p = ponte();
    if (p.entrarSoNasCartas) p.entrarSoNasCartas(r.dados.token);
    else p.avisar("Pronto: você saiu. Entre de novo para baixar as cartas.", "sucesso");
  }

  const conjugeArtigo = (s: Sexo): { art: string; ela: string; dela: string; quem: string } =>
    s === "M" ? { art: "O", ela: "ele", dela: "dele", quem: "seu marido" } : { art: "A", ela: "ela", dela: "dela", quem: "sua esposa" };
</script>

{#snippet linhas(lista: readonly Linha[])}
  <ul class="vai">
    {#each lista as l, i (i)}
      <li><span class="mini"><Icone nome={l[0]} tam={15} traco={2} /></span><span>{l[1]}</span></li>
    {/each}
  </ul>
{/snippet}

{#snippet onde()}
  <CampoCidade bind:this={campoCidade} bind:cidade rotulo="Para qual cidade você vai?" {celular}
    nota={celular ? "Só a cidade, sem o nome da igreja. Em branco, fica Parauapebas - PA." : "Só a cidade e o estado, sem o nome da igreja. Se deixar em branco, fica Parauapebas - PA."} />
{/snippet}

{#snippet quemVai(pr: Previa)}
  {#if pr.filhos.length || pr.conjuge}
    <Cartao titulo="Quem sai com você" pad={celular ? "justo" : "normal"}>
      {#if pr.filhos.length}
        <FilhosDaSaida filhos={pr.filhos} bind:marcados {celular} />
        <p class="nota">{celular ? "Só os filhos com menos de 18 anos. Cada um ganha a carta dele." : "Só os filhos com menos de 18 anos. Cada um ganha a carta dele, com o histórico dele."}</p>
      {/if}
      {#if pr.conjuge}
        {@const c = conjugeArtigo(pr.conjuge.sexo)}
        {@const nome = comArtigo(pr.conjuge).slice(2)}
        <Aviso tom="info">
          {#if celular}{c.art} {nome} pede a carta {c.dela} no celular {c.dela}.
          {:else}<strong>{c.art} {nome}, {c.quem}, é maior de idade:</strong> {c.ela} pede a carta {c.dela} no celular {c.dela}.{/if}
        </Aviso>
      {/if}
    </Cartao>
  {/if}
{/snippet}

{#snippet historico(pr: Previa)}
  <Cartao titulo="A carta leva o seu histórico">
    <div class="eu">
      <Avatar nome={pr.pessoa.nome} tam={36} cor={corDaIdade(pr.pessoa.idade, pr.pessoa.sexo)} />
      <span class="quem"><strong>{pr.pessoa.nome}</strong><small>{subDaPessoa(pr)}</small></span>
      {#if pr.situacao.rotulo}<Chip tom={tomDaSituacao(pr.situacao.codigo)}>{pr.situacao.rotulo}</Chip>{/if}
    </div>
    <dl class="fatos">
      {#each fatosDaPrevia(pr) as f (f[0])}<div><dt>{f[0]}</dt><dd>{f[1]}</dd></div>{/each}
    </dl>
    <p class="nota">Vem da sua ficha, com as datas. Alguma data errada? Peça a correção antes, em “Minha ficha”.</p>
  </Cartao>
{/snippet}

{#snippet confirmacao()}
  <div class="campo-pin">
    <label for="senha-da-saida">Para confirmar, digite a sua senha</label>
    <div class="caixa-pin"><Icone nome="cadeado" tam={16} traco={2} />
      <input id="senha-da-saida" type="password" autocomplete="current-password" maxlength={200} bind:value={senha}
        onkeydown={(e) => { if (e.key === "Enter") void confirmar(); }} /></div>
  </div>
  {#if erroSair}<p class="erro-texto" role="alert">{erroSair}</p>{/if}
  <Botao tipo="ouro" icone="check" largo ocupado={enviando} onclick={() => void confirmar()}>Confirmar a minha saída</Botao>
{/snippet}

<div class="sv pedir-carta" class:celular>
  {#if erro && !previa}
    <Estado tipo="erro" texto={erro} ontentar={carregar} />
  {:else if !previa}
    <Estado tipo="carregando" linhas={5} />
  {:else}
    {@const pr = previa}
    {@const dia = pr.dia.split("-").reverse().join("/")}
    {#if passo === 1}
      {#if !celular}<Cabecalho titulo="Pedir a minha carta de mudança" sub={`Minha vida · você sai na hora, com a carta em PDF · ninguém precisa aprovar · ${dia}`} />{/if}
      <Caminho passos={PASSOS} agora={1} {celular} rotulo="Os passos do pedido da carta" />
      {#if celular}
        <Cartao titulo="Para onde você vai?" pad="justo"><div class="onde">{@render onde()}</div></Cartao>
        {@render quemVai(pr)}
        <Botao tipo="ouro" icone="seta" largo onclick={() => void continuar()}>Continuar</Botao>
      {:else}
        <div class="duas">
          <div class="coluna">
            <Cartao titulo="Para onde você vai?"><div class="onde">{@render onde()}</div></Cartao>
            {@render quemVai(pr)}
          </div>
          <div class="coluna">
            {@render historico(pr)}
            <Botao tipo="ouro" icone="seta" largo onclick={() => void continuar()}>Continuar</Botao>
          </div>
        </div>
      {/if}
    {:else}
      {@const quantas = 1 + filhosMarcados.length}
      {#if !celular}
        <Cabecalho titulo="Conferir e confirmar" sub={`Minha vida · ${quemSai(pr, filhosMarcados)} · ninguém precisa aprovar · ${dia}`}>
          {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => irPasso(1)}>Voltar</Botao>{/snippet}
        </Cabecalho>
      {/if}
      <Caminho passos={PASSOS} agora={2} {celular} rotulo="Os passos do pedido da carta" onvoltar={() => irPasso(1)} />
      {#if celular}
        <Cartao titulo="O que acontece na hora" pad="justo">{@render linhas(oQueAconteceNaHora(pr, filhosMarcados, true))}</Cartao>
        <p class="nota">{quantas > 1 ? "As cartas ficam" : "A carta fica"} aqui por 30 dias. Depois, os seus dados começam a ser apagados, sozinhos. Com 1 ano, ficam só o seu nome e a sua matrícula.</p>
        <Aviso tom="alerta"><strong>Não tem volta pelo aplicativo.</strong> Se mudar de ideia, volta como quem volta, sem os cargos.</Aviso>
        {@render confirmacao()}
      {:else}
        <div class="duas">
          <Cartao titulo="O que acontece na hora">
            {#snippet direita()}<Chip tom="verde">vale na hora</Chip>{/snippet}
            {@render linhas(oQueAconteceNaHora(pr, filhosMarcados, false))}
          </Cartao>
          <div class="coluna">
            <Cartao titulo="E depois">{@render linhas(oQueVemDepois(pr, quantas))}</Cartao>
            <Aviso tom="alerta"><strong>Não tem volta pelo aplicativo.</strong> Se mudar de ideia, você volta como qualquer um que volta: a mesma matrícula, sem os cargos.</Aviso>
            {@render confirmacao()}
          </div>
        </div>
      {/if}
    {/if}
  {/if}
</div>

<style>
  .pedir-carta { display: flex; flex-direction: column; gap: 12px; }
  .celular.pedir-carta { padding: 16px; gap: 10px; }
  .duas { display: grid; grid-template-columns: 1.1fr 1fr; gap: 14px; align-items: start; }
  .coluna { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .celular .onde { padding-bottom: 10px; }
  .campo-pin { position: relative; display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  label { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .caixa-pin { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 11px; border: 1px solid var(--sv-campo-borda); border-radius: 9px;
    background: var(--sv-campo); color: var(--sv-suave); }
  .caixa-pin:focus-within { border-color: var(--sv-ouro); box-shadow: 0 0 0 3px rgba(255, 184, 0, .35); }
  .caixa-pin input { flex: 1; min-width: 0; width: auto; height: 38px; margin: 0; padding: 0; border: 0; border-radius: 0; box-shadow: none; background: transparent;
    color: var(--sv-titulo); font: inherit; font-size: 14px; outline: none; }
  .celular .caixa-pin input { font-size: 16px; }
  .nota { margin: 0; font-size: 12px; color: var(--sv-suave); line-height: 1.45; }
  .erro-texto { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); line-height: 1.4; }
  .quem { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .quem strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .quem small { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .eu { display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 4px 14px; border: 1px solid var(--sv-borda); border-radius: 14px; background: var(--sv-sup); }
  .fatos { margin: 0; display: flex; flex-direction: column; }
  .fatos div { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 10px; padding: 6px 0; border-top: 1px solid var(--sv-linha); }
  .fatos div:first-child { border-top: none; }
  .fatos dt { font-size: 12.5px; color: var(--sv-suave); line-height: 1.4; }
  .fatos dd { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-titulo); line-height: 1.4; min-width: 0; }
  .vai { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .vai li { display: flex; align-items: flex-start; gap: 10px; padding: 7px 0; border-top: 1px solid var(--sv-linha); font-size: 13px; line-height: 1.35; color: var(--sv-texto); }
  .celular .vai li { padding: 6px 0; font-size: 12.5px; }
  .celular .vai { padding-bottom: 6px; }
  .vai li:first-child { border-top: none; }
  .vai li > span:last-child { flex: 1; min-width: 0; padding-top: 3px; }
  .mini { width: 26px; height: 26px; border-radius: 8px; flex: none; display: flex; align-items: center; justify-content: center; background: var(--sv-mod-fundo); color: var(--sv-mod); }
</style>
