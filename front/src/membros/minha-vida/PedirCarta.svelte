<!-- "Pedir a minha carta" (r31-pedido, com a cidade, e r29-confirmar): o membro sai do rol na hora, com a carta de mudança, sem ninguém aprovar.
     Passo 1: para qual cidade (da lista das cidades do Brasil; em branco, Parauapebas - PA) e quais filhos menores vão junto, com o histórico que a carta
     leva. Passo 2: o que acontece na hora e depois, e a confirmação com o PIN (ou com o código no e-mail, para quem não tem PIN). Passo 3 é a casca só das
     cartas ("Minhas cartas", MinhasCartas.svelte), aberta pela ponte com a sessão nova. Tudo o que a tela diz vem da prévia (api/MinhaSaida). -->
<script lang="ts">
  import { onMount, tick } from "svelte";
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
  import type { TomChip } from "../../comum/tipos";
  import { corDoDepartamento } from "../arrolamento";
  import {
    lerPrevia, pedirCodigo, sair, buscarCidades, cidadeEscolhida, fatosDaPrevia, subDaPessoa, subDoFilho, oQueAconteceNaHora, oQueVemDepois, quemSai, comArtigo,
    type Previa, type Sexo, type Linha
  } from "./saida";

  const PASSOS = [["Para onde e quem vai", "a cidade e os filhos"], ["Conferir e confirmar", "vale na hora"], ["As cartas prontas", "em PDF"]] as const;
  const MENSAGEM_DESTINO = "Escolha a cidade e o estado da lista (por exemplo, Marabá - PA), sem o nome da igreja. Em branco, fica Parauapebas - PA.";

  let previa = $state<Previa | null>(null);
  let erro = $state("");
  let passo = $state<1 | 2>(1);
  // a cidade: escreve, a lista mostra as 4 primeiras que começam assim, e escolhe
  let cidade = $state("");
  let sugestoes = $state<readonly string[]>([]);
  let ativa = $state(-1);
  let listaAberta = $state(false);
  let erroCidade = $state("");
  let pedidoBusca = 0;
  let marcados = $state<readonly number[]>([]);
  // a confirmação: o PIN, ou o código no e-mail (quem não tem PIN, ou esqueceu)
  let modo = $state<"PIN" | "CODIGO">("PIN");
  let pin = $state("");
  let codigo = $state("");
  let avisoCodigo = $state("");
  let mandando = $state(false);
  let enviando = $state(false);
  let erroSair = $state("");
  const ID_LISTA = "lista-cidades-carta";

  async function carregar(): Promise<void> {
    erro = "";
    const r = await lerPrevia();
    if (!r.ok) { erro = r.mensagem; return; }
    previa = r.dados;
    marcados = r.dados.filhos.map((f) => f.membroId);
    modo = r.dados.confirmarCom;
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

  async function escrever(v: string): Promise<void> {
    cidade = v;
    erroCidade = "";
    const meu = ++pedidoBusca;
    let achadas: readonly string[] = [];
    try { achadas = await buscarCidades(v, 4); } catch { achadas = []; }
    if (meu !== pedidoBusca) return;
    sugestoes = achadas;
    ativa = achadas.length ? 0 : -1;
    listaAberta = achadas.length > 0;
  }
  function escolher(c: string): void {
    cidade = c;
    pedidoBusca++;
    sugestoes = [];
    listaAberta = false;
    erroCidade = "";
  }
  function teclar(e: KeyboardEvent): void {
    if (!listaAberta || !sugestoes.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); ativa = (ativa + 1) % sugestoes.length; }
    else if (e.key === "ArrowUp") { e.preventDefault(); ativa = (ativa - 1 + sugestoes.length) % sugestoes.length; }
    else if (e.key === "Enter" && ativa >= 0) { e.preventDefault(); escolher(sugestoes[ativa] ?? cidade); }
    else if (e.key === "Escape") listaAberta = false;
  }
  // o pedaço que a pessoa escreveu, em negrito (r31: "<strong>Mara</strong>bá - PA")
  const escrito = $derived(cidade.trim().length);

  function marcar(id: number): void {
    marcados = marcados.includes(id) ? marcados.filter((x) => x !== id) : [...marcados, id];
  }

  async function continuar(): Promise<void> {
    let c: string | null;
    try { c = await cidadeEscolhida(cidade); } catch { erroCidade = "Não deu para conferir a cidade agora. Confira a internet e tente de novo."; return; }
    if (c === null) { erroCidade = MENSAGEM_DESTINO; return; }
    cidade = c;
    listaAberta = false;
    irPasso(2);
  }

  async function mandarCodigo(): Promise<void> {
    if (mandando) return;
    mandando = true;
    erroSair = "";
    const r = await pedirCodigo();
    mandando = false;
    if (!r.ok) { erroSair = r.mensagem; return; }
    modo = "CODIGO";
    avisoCodigo = r.dados.mensagem;
    await tick();
    document.getElementById("codigo-da-saida")?.focus();
  }

  async function confirmar(): Promise<void> {
    if (enviando || !previa) return;
    erroSair = "";
    const valor = (modo === "PIN" ? pin : codigo).trim();
    if (!valor) { erroSair = modo === "PIN" ? "Digite o seu PIN." : "Digite o código que chegou no seu e-mail."; return; }
    enviando = true;
    const r = await sair({ destino: cidade, filhos: filhosMarcados.map((f) => f.membroId), ...(modo === "PIN" ? { pin: valor } : { codigo: valor }) });
    enviando = false;
    if (!r.ok) { erroSair = r.mensagem; pin = ""; return; }
    const p = ponte();
    if (p.entrarSoNasCartas) p.entrarSoNasCartas(r.dados.token);
    else p.avisar("Pronto: você saiu. Entre de novo para baixar as cartas.", "sucesso");
  }

  // a cor do círculo de iniciais pelo departamento da idade (r28: Crianças, Adolescentes, Varões ou Senhoras)
  const corDaIdade = (idade: number | null, sexo: Sexo): string =>
    corDoDepartamento(idade !== null && idade < 12 ? "Crianças" : idade !== null && idade < 18 ? "Adolescentes" : sexo === "F" ? "Senhoras" : "Varões");
  const tomDaSituacao = (codigo: string): TomChip => (codigo === "COMUNHAO" ? "verde" : codigo === "PAZ" ? "info" : "atrasado");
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

{#snippet campoCidade()}
  <div class="campo-cidade">
    <label for="cidade-da-carta">Para qual cidade você vai?{#if !celular}<span class="nota-rot">{" · cidade e estado"}</span>{/if}</label>
    <div class="caixa-cidade" class:erro={!!erroCidade}>
      <Icone nome="mapa" tam={16} traco={2} />
      <input id="cidade-da-carta" type="text" role="combobox" autocomplete="off" spellcheck="false" placeholder="Parauapebas - PA" value={cidade}
        aria-autocomplete="list" aria-expanded={listaAberta} aria-controls={ID_LISTA} aria-activedescendant={listaAberta && ativa >= 0 ? `${ID_LISTA}-${ativa}` : undefined}
        aria-invalid={erroCidade ? true : undefined} aria-describedby="cidade-da-carta-nota"
        oninput={(e) => void escrever((e.currentTarget as HTMLInputElement).value)} onkeydown={teclar} onblur={() => (listaAberta = false)} />
    </div>
    {#if listaAberta}
      <ul class="lista" id={ID_LISTA} role="listbox" aria-label="Cidades">
        {#each sugestoes as c, i (c)}
          <li id="{ID_LISTA}-{i}" role="option" aria-selected={i === ativa} class:ativa={i === ativa}
            onmousedown={(e) => { e.preventDefault(); escolher(c); }} onmouseenter={() => (ativa = i)}>
            <Icone nome="mapa" tam={15} traco={2} /><span><strong>{c.slice(0, escrito)}</strong>{c.slice(escrito)}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
  <p class="nota" id="cidade-da-carta-nota" class:erro-texto={!!erroCidade} role={erroCidade ? "alert" : undefined}>
    {erroCidade || (celular ? "Só a cidade, sem o nome da igreja. Em branco, fica Parauapebas - PA." : "Só a cidade e o estado, sem o nome da igreja. Se deixar em branco, fica Parauapebas - PA.")}
  </p>
{/snippet}

{#snippet quemVai(pr: Previa)}
  {#if pr.filhos.length || pr.conjuge}
    <Cartao titulo="Quem sai com você" pad={celular ? "justo" : "normal"}>
      {#if pr.filhos.length}
        <div class="pessoas">
          {#each pr.filhos as f, i (f.membroId)}
            <label class="pessoa" class:primeira={i === 0}>
              <Avatar nome={f.nome} tam={celular ? 30 : 32} cor={corDaIdade(f.idade, f.sexo)} />
              <span class="quem"><strong>{f.nome}</strong><small>{subDoFilho(f)}</small></span>
              <input type="checkbox" class="escondido" checked={marcados.includes(f.membroId)} onchange={() => marcar(f.membroId)} />
              <span class="caixa" class:marcada={marcados.includes(f.membroId)} aria-hidden="true">{#if marcados.includes(f.membroId)}<Icone nome="check" tam={13} traco={3} />{/if}</span>
            </label>
          {/each}
        </div>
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

{#snippet confirmacao(pr: Previa)}
  {#if modo === "PIN"}
    <div class="campo-pin">
      <label for="pin-da-saida">Para confirmar, digite o seu PIN</label>
      <div class="caixa-pin"><Icone nome="cadeado" tam={16} traco={2} />
        <input id="pin-da-saida" type="password" inputmode="numeric" autocomplete="off" maxlength={4} bind:value={pin}
          onkeydown={(e) => { if (e.key === "Enter") void confirmar(); }} /></div>
    </div>
  {:else}
    <div class="campo-pin">
      <label for="codigo-da-saida">Para confirmar, digite o código que chegou no seu e-mail</label>
      <div class="caixa-pin"><Icone nome="cadeado" tam={16} traco={2} />
        <input id="codigo-da-saida" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength={6} bind:value={codigo}
          onkeydown={(e) => { if (e.key === "Enter") void confirmar(); }} /></div>
      <p class="nota">{avisoCodigo || (pr.emailMascarado ? `O código vai para ${pr.emailMascarado}.` : "")}
        <button type="button" class="link" onclick={() => void mandarCodigo()} aria-busy={mandando}>{avisoCodigo ? "Mandar de novo" : "Mandar o código"}</button></p>
    </div>
  {/if}
  {#if erroSair}
    <p class="erro-texto" role="alert">{erroSair}
      {#if modo === "PIN" && pr.emailMascarado}<button type="button" class="link" onclick={() => void mandarCodigo()} aria-busy={mandando}>Confirmar com o código no e-mail</button>{/if}</p>
  {/if}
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
        <Cartao titulo="Para onde você vai?" pad="justo"><div class="onde">{@render campoCidade()}</div></Cartao>
        {@render quemVai(pr)}
        <Botao tipo="ouro" icone="seta" largo onclick={() => void continuar()}>Continuar</Botao>
      {:else}
        <div class="duas">
          <div class="coluna">
            <Cartao titulo="Para onde você vai?"><div class="onde">{@render campoCidade()}</div></Cartao>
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
        <p class="nota">{quantas > 1 ? "As cartas ficam" : "A carta fica"} aqui por 30 dias. Depois, os seus dados começam a ser apagados, aos poucos.</p>
        <Aviso tom="alerta"><strong>Não tem volta pelo aplicativo.</strong> Se mudar de ideia, volta como quem volta, sem os cargos.</Aviso>
        {@render confirmacao(pr)}
      {:else}
        <div class="duas">
          <Cartao titulo="O que acontece na hora">
            {#snippet direita()}<Chip tom="verde">vale na hora</Chip>{/snippet}
            {@render linhas(oQueAconteceNaHora(pr, filhosMarcados, false))}
          </Cartao>
          <div class="coluna">
            <Cartao titulo="E depois">{@render linhas(oQueVemDepois(pr, quantas))}</Cartao>
            <Aviso tom="alerta"><strong>Não tem volta pelo aplicativo.</strong> Se mudar de ideia, você volta como qualquer um que volta: a mesma matrícula, sem os cargos.</Aviso>
            {@render confirmacao(pr)}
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
  .onde { display: flex; flex-direction: column; gap: 8px; position: relative; z-index: 3; }
  .celular .onde { padding-bottom: 10px; gap: 7px; }
  .campo-cidade, .campo-pin { position: relative; display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  label { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .nota-rot { font-weight: 400; color: var(--sv-suave); }
  .caixa-cidade, .caixa-pin { display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 11px; border: 1px solid var(--sv-campo-borda); border-radius: 9px;
    background: var(--sv-campo); color: var(--sv-suave); }
  .caixa-cidade:focus-within, .caixa-pin:focus-within { border-color: var(--sv-ouro); box-shadow: 0 0 0 3px rgba(255, 184, 0, .35); }
  .caixa-cidade.erro { border-color: var(--sv-atr); }
  .caixa-cidade input, .caixa-pin input { flex: 1; min-width: 0; width: auto; height: 38px; margin: 0; padding: 0; border: 0; border-radius: 0; box-shadow: none; background: transparent;
    color: var(--sv-titulo); font: inherit; font-size: 14px; outline: none; }
  .caixa-pin input { letter-spacing: .3em; }
  .celular .caixa-cidade input, .celular .caixa-pin input { font-size: 16px; }
  .caixa-cidade input::placeholder { color: var(--sv-suave); }
  .lista { position: absolute; left: 0; right: 0; top: 100%; margin: 4px 0 0; padding: 6px; list-style: none; background: var(--sv-sup); border: 1px solid var(--sv-borda);
    border-radius: 12px; box-shadow: 0 12px 32px rgba(0, 0, 0, .18); display: flex; flex-direction: column; gap: 2px; z-index: 5; }
  .lista li { display: flex; align-items: center; gap: 9px; min-height: 40px; padding: 0 10px; border-radius: 9px; font-size: 14px; color: var(--sv-titulo); cursor: pointer; }
  .celular .lista li { min-height: 44px; }
  .lista li :global(svg) { color: var(--sv-suave); flex: none; }
  .lista li strong { font-weight: 700; }
  .lista li.ativa { background: var(--sv-info-fundo); }
  .nota { margin: 0; font-size: 12px; color: var(--sv-suave); line-height: 1.45; }
  .erro-texto { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); line-height: 1.4; }
  .pessoas { display: flex; flex-direction: column; }
  .pessoa { display: flex; align-items: center; gap: 10px; min-height: 46px; border-top: 1px solid var(--sv-linha); cursor: pointer; font-weight: 400; }
  .celular .pessoa { min-height: 44px; }
  .pessoa.primeira { border-top: none; }
  .quem { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .quem strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .quem small { font-size: 11.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .escondido { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
  .caixa { width: 20px; height: 20px; border-radius: 6px; flex: none; display: flex; align-items: center; justify-content: center; border: 1.5px solid var(--sv-campo-borda);
    color: #FFFFFF; }
  .caixa.marcada { background: #0A2342; border-color: #0A2342; }
  .pessoa:has(.escondido:focus-visible) .caixa { outline: 3px solid var(--sv-ouro); outline-offset: 2px; }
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
  .link { background: none; border: 0; padding: 0 0 0 4px; font: inherit; font-size: inherit; font-weight: 700; color: var(--sv-link); cursor: pointer; }
</style>
