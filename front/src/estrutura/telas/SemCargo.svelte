<!-- DAR ACESSO SEM CARGO: A EXCEÇÃO (r36-varios, "Secretaria Geral · o acesso sem cargo, a exceção"; a r35 "dar", decidida por ele em 25 e 26/11).
     O normal é pôr a pessoa no cargo. Para um serviço com prazo, só a Secretaria Geral dá acesso a quem não tem cargo ali: quem (procurado no cadastro),
     com o perfil de que cargo (da congregação ou da área), onde, até quando (no máximo 31/12) e o motivo, que fica guardado. Dar pede a confirmação
     reforçada (a casca pede a senha de novo ou a chave de acesso). À direita, o que vai acontecer e os acessos sem cargo de hoje, cada um com "Tirar" (o acesso de
     quem tem cargo não se tira aqui: acaba com o cargo). No celular, como no desenho: o aviso de que é a exceção, os campos, o que vai acontecer e o
     botão; e, pela regra dele de 11/12 (#163: toda função do notebook vai ao celular), também os acessos sem cargo de hoje, com o "Tirar". O servidor confere tudo de novo (shared/estruturaSemCargoDb.js). -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { pedir, avisarFalha, qs } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr, primeiroNome } from "../../comum/formato";
  import { voltar } from "../estado.svelte";
  import { cargoEmMinusculas } from "../perfis";
  import type { AcessoSemCargo, Candidato, SemCargoDado, SemCargoTirado, TelaSemCargo } from "../tipos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let dados = $state<TelaSemCargo | null>(null);
  let erroTela = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erroTela = "";
    void (async () => {
      const r = await pedir<TelaSemCargo>("/estrutura/sem-cargo", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) {
        dados = r.dados;
        if (!ate) ate = r.dados.ateMaximo;
      } else { erroTela = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });

  const semTitulo = (n: string) => n.replace(/^(Pr|Pb|Ev|Dc)\.\s+/, "");
  const ehEla = (n: string) => /a$/i.test(primeiroNome(semTitulo(n)));
  const curta = (iso: string) => dataBr(iso).slice(0, 5);

  // ---------- quem: a busca no cadastro, na igreja toda (o rol, em comunhão; quem não tem os 90 dias vem com a data) ----------
  let pessoa = $state<Candidato | null>(null);
  let busca = $state("");
  let achados = $state<Candidato[]>([]);
  let buscando = $state(false);
  let erroBusca = $state("");
  let recusa = $state("");
  let espera: ReturnType<typeof setTimeout> | undefined;
  let controle: AbortController | null = null;
  function procurar(v: string) {
    busca = v;
    recusa = "";
    clearTimeout(espera);
    controle?.abort();
    if (v.trim().length < 2) { achados = []; buscando = false; erroBusca = ""; return; }
    espera = setTimeout(() => void buscar(v.trim()), 250);
  }
  async function buscar(termo: string) {
    const c = new AbortController();
    controle = c;
    buscando = true; erroBusca = "";
    const r = await pedir<{ lista: Candidato[] }>("/estrutura/sem-cargo/quem" + qs({ busca: termo }), { sinal: c.signal });
    if (c !== controle) return;
    buscando = false;
    if (!r.ok) { if (!r.cancelado) erroBusca = r.mensagem; return; }
    achados = [...r.dados.lista];
  }
  function escolher(p: Candidato) {
    if (p.aindaNaoPode) { recusa = p.aindaNaoPode; return; }
    pessoa = p; achados = []; busca = ""; erro = ""; recusa = "";
  }
  // "Ana Paula Reis · Vila Nova · membro desde 2015"
  const quemNoCampo = (p: Candidato) => [p.nome, p.congregacao, p.membroDesde ? `membro desde ${p.membroDesde.slice(0, 4)}` : null].filter(Boolean).join(" · ");
  const subDaLista = (p: Candidato) => p.podeAPartirDe ? `membro há ${p.diasDeMembro} dias · pode a partir de ${dataBr(p.podeAPartirDe)}`
    : [p.congregacao, p.membroDesde ? `membro desde ${dataBr(p.membroDesde)}` : null].filter(Boolean).join(" · ");

  // ---------- o perfil, o lugar, até quando e o motivo ----------
  let perfilId = $state<number | null>(null);
  let lugarId = $state<number | null>(null);
  let ate = $state("");
  let motivo = $state("");
  const perfil = $derived(dados?.perfis.find((p) => p.cargoId === perfilId) ?? null);
  const naArea = $derived(perfil?.nivel === "AREA");
  // o lugar acompanha o nível do perfil: as congregações (pelo número) ou as áreas
  const lugares = $derived(!dados ? [] : naArea ? dados.lugares.areas.map((a) => ({ id: a.id, rotulo: a.nome, nome: a.nome }))
    : dados.lugares.congregacoes.map((c) => ({ id: c.id, rotulo: c.numero == null ? c.nome : `${c.nome} (nº ${c.numero})`, nome: c.nome })));
  const lugar = $derived(lugares.find((l) => l.id === lugarId) ?? null);
  function mudouPerfil(v: string) {
    const antes = perfil?.nivel;
    perfilId = v ? Number(v) : null;
    if (perfil?.nivel !== antes) lugarId = null;
  }

  // ---------- o que vai acontecer ----------
  const ela = $derived(pessoa ? (ehEla(pessoa.nome) ? "Ela" : "Ele") : "A pessoa");
  const ondeAparece = $derived(lugar ? `${naArea ? "da" : "de"} ${lugar.nome}` : "do lugar");

  // ---------- dar ----------
  let erro = $state("");
  let enviando = $state(false);
  async function dar() {
    if (enviando || !dados) return;
    const falta = !pessoa ? "Escolha quem recebe o acesso." : !perfil ? "Escolha o perfil de que cargo." : !lugar ? "Escolha onde."
      : !ate ? "Escolha até quando." : motivo.trim().length < 10 ? "Escreva o motivo (fica guardado)." : "";
    if (falta || !pessoa || !perfil || !lugar) { erro = falta; return; }
    enviando = true; erro = "";
    const r = await pedir<SemCargoDado>("/estrutura/sem-cargo", { metodo: "POST", corpo: {
      membroId: pessoa.membroId, perfilCargoId: perfil.cargoId, lugar: { tipo: perfil.nivel, id: lugar.id }, fim: ate, motivo } });
    enviando = false;
    if (!r.ok) { erro = r.mensagem; return; }
    const nome = primeiroNome(semTitulo(r.dados.nome));
    ponte().avisar(`Pronto: ${ehEla(r.dados.nome) ? "a" : "o"} ${nome} tem o acesso em ${r.dados.lugar} até ${dataBr(r.dados.fim)}. O termo já foi para ${ehEla(r.dados.nome) ? "ela" : "ele"}.`, "sucesso");
    pessoa = null; perfilId = null; lugarId = null; motivo = ""; ate = dados.ateMaximo;
    tentativa += 1;
  }

  // ---------- tirar (com a confirmação na própria linha) ----------
  let confirmando = $state<number | null>(null);
  let tirando = $state<number | null>(null);
  async function tirar(a: AcessoSemCargo) {
    if (tirando) return;
    tirando = a.mandatoId;
    const r = await pedir<SemCargoTirado>(`/estrutura/sem-cargo/${a.mandatoId}`, { metodo: "POST", corpo: {} });
    tirando = null; confirmando = null;
    if (!r.ok) { avisarFalha(r); return; }
    ponte().avisar(`O acesso de ${r.dados.nome} em ${a.lugarNome} foi tirado. ${ehEla(r.dados.nome) ? "Ela" : "Ele"} continua membro e entra como membro.`, "sucesso");
    tentativa += 1;
  }
</script>

{#snippet campos(d: TelaSemCargo)}
  <div class="campo">
    {#if pessoa}
      <span class="rot">Quem</span>
      <button type="button" class="caixa escolhido" title="Trocar quem recebe o acesso" onclick={() => { pessoa = null; }}>
        <Icone nome="pessoa" tam={16} traco={2} /><span>{quemNoCampo(pessoa)}</span>
      </button>
    {:else}
      <label class="rot" for="sc-quem">Quem</label>
      <div class="caixa"><Icone nome="pessoa" tam={16} traco={2} />
        <input id="sc-quem" type="search" placeholder="Nome ou matrícula" autocomplete="off" value={busca} oninput={(e) => procurar(e.currentTarget.value)} />
      </div>
      {#if recusa}
        <div class="recusa" role="alert"><Icone nome="alerta" tam={18} traco={2} /><span><strong>Ainda não pode.</strong>{recusa.replace(/^Ainda não pode\./, "")}</span></div>
      {/if}
      {#if erroBusca}<p class="msg erro" role="alert">{erroBusca}</p>
      {:else if buscando}<p class="msg">Procurando…</p>
      {:else if busca.trim().length >= 2 && !achados.length}<p class="msg">Ninguém em comunhão com esse nome ou matrícula.</p>{/if}
      {#if achados.length}
        <ul class="achados">
          {#each achados as p (p.membroId)}
            <li><button type="button" class:trancado={!!p.aindaNaoPode} onclick={() => escolher(p)}><Avatar nome={semTitulo(p.nome)} tam={28} cor="#15803D" /><span class="txt"><strong>{p.nome}</strong><small class="sv-num">{subDaLista(p)}</small></span>{#if p.aindaNaoPode}<span class="cadeado" title="Ainda não tem os 90 dias de membro"><Icone nome="cadeado" tam={15} traco={2} /></span>{/if}</button></li>
          {/each}
        </ul>
      {/if}
    {/if}
  </div>
  <div class="campo">
    <label class="rot" for="sc-perfil">Com o perfil de</label>
    <div class="caixa"><Icone nome="escudo" tam={16} traco={2} />
      <select id="sc-perfil" value={perfilId ?? ""} onchange={(e) => mudouPerfil(e.currentTarget.value)}>
        <option value="" disabled>Escolha o perfil</option>
        {#each d.perfis as p (p.cargoId)}<option value={p.cargoId}>{p.rotulo}</option>{/each}
      </select>
    </div>
  </div>
  <div class="dois-campos">
    <div class="campo">
      <label class="rot" for="sc-onde">Onde</label>
      <div class="caixa"><Icone nome="igreja" tam={16} traco={2} />
        <select id="sc-onde" value={lugarId ?? ""} disabled={!perfil} onchange={(e) => (lugarId = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
          <option value="" disabled>{perfil ? (naArea ? "Escolha a área" : "Escolha a congregação") : "Escolha o perfil antes"}</option>
          {#each lugares as l (l.id)}<option value={l.id}>{l.rotulo}</option>{/each}
        </select>
      </div>
    </div>
    <div class="campo">
      <label class="rot" for="sc-ate">Até<span class="sub">{` · no máximo ${curta(d.ateMaximo)}`}</span></label>
      <div class="caixa"><Icone nome="calendario" tam={16} traco={2} /><input id="sc-ate" type="date" min={d.hoje} max={d.ateMaximo} value={ate} oninput={(e) => (ate = e.currentTarget.value)} /></div>
    </div>
  </div>
  <div class="campo">
    <label class="rot" for="sc-motivo">Motivo (fica guardado)</label>
    <textarea id="sc-motivo" class="motivo" maxlength="500" rows="2" placeholder="Para que serviço e por quê" value={motivo} oninput={(e) => (motivo = e.currentTarget.value)}></textarea>
  </div>
{/snippet}

{#snippet vai()}
  <ul class="vai">
    <li><span class="ic"><Icone nome="doc" tam={15} traco={2.2} /></span><span>{ela} recebe o termo (o modelo “outras funções”). O acesso vale desde o aceite.</span></li>
    <li><span class="ic"><Icone nome="relogio" tam={15} traco={2.2} /></span><span>{ate ? `Acaba sozinho em ${dataBr(ate)}.` : "Acaba sozinho na data marcada."}</span></li>
    <li><span class="ic"><Icone nome="chave" tam={15} traco={2.2} /></span><span>Aparece nos acessos {ondeAparece} como “dado pela Geral”.</span></li>
  </ul>
{/snippet}

{#snippet botao()}
  {#if erro}<p class="msg erro" role="alert">{erro}</p>{/if}
  <Botao tipo="ouro" icone="chave" tam="grande" largo ocupado={enviando} onclick={() => void dar()}>Dar o acesso</Botao>
{/snippet}

{#snippet hoje(d: TelaSemCargo)}
  <Cartao titulo="Os acessos sem cargo hoje" pad="justo">
    {#snippet direita()}<Chip tom="roxo">{d.semCargo.length}</Chip>{/snippet}
    {#if !d.semCargo.length}
      <p class="nota pad">Ninguém tem acesso sem cargo hoje.</p>
    {:else}
      <ul class="hoje">
        {#each d.semCargo as a (a.mandatoId)}
          <li title="Com o perfil de {cargoEmMinusculas(a.perfil)}. Motivo: {a.motivo}">
            <Avatar nome={semTitulo(a.nome)} tam={30} cor="#15803D" />
            <span class="txt"><strong>{a.nome}</strong><small>{a.lugarNome} · até {curta(a.ate)}{a.aceitoEm ? "" : " · esperando o termo"}</small></span>
            {#if confirmando === a.mandatoId}
              <span class="confirma">
                <button type="button" class="link perigo" disabled={tirando === a.mandatoId} onclick={() => void tirar(a)}>Tirar agora</button>
                <button type="button" class="link" onclick={() => (confirmando = null)}>Não</button>
              </span>
            {:else}
              <button type="button" class="link" onclick={() => (confirmando = a.mandatoId)}>Tirar</button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    <p class="nota">O acesso de quem tem cargo não se tira aqui: acaba com o cargo.</p>
  </Cartao>
{/snippet}

{#if erroTela && !dados}
  <Estado tipo="erro" texto={erroTela} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  {@const d = dados}
  <div class="sem-cargo" class:celular>
    {#if celular}
      <Aviso tom="info"><strong>É a exceção.</strong> O normal é pôr a pessoa no cargo.</Aviso>
      {@render campos(d)}
      <Cartao titulo="O que vai acontecer">{@render vai()}</Cartao>
      {@render botao()}
      {@render hoje(d)}
    {:else}
      <Cabecalho titulo="Dar acesso sem cargo: a exceção" sub="só a Secretaria Geral · para um serviço com prazo e motivo · {dataBr(d.hoje)}">
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "perfis" })}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="O acesso"><div class="pilha">{@render campos(d)}</div></Cartao>
        <div class="col">
          <Cartao titulo="O que vai acontecer">{@render vai()}</Cartao>
          {@render botao()}
          {@render hoje(d)}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .sem-cargo { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .pilha { padding-top: 4px; }
  .campo { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .sub { font-weight: 400; color: var(--sv-suave); }
  .caixa { position: relative; display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px; border: 1px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); color: var(--sv-suave); }
  .caixa span, .caixa input, .caixa select { color: var(--sv-texto); font-size: 13.5px; }
  .caixa input, .caixa select { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; font-size: 13.5px; padding: 9px 0; outline: none; appearance: none; cursor: pointer; }
  .caixa input[type="search"] { cursor: text; }
  .caixa select:disabled { color: var(--sv-suave); cursor: not-allowed; }
  .caixa input[type="date"]::-webkit-calendar-picker-indicator { position: absolute; inset: 0; width: auto; height: auto; opacity: 0; cursor: pointer; }
  .caixa:focus-within { border-color: #FFB800; box-shadow: 0 0 0 3px rgba(255, 184, 0, .25); }
  .escolhido { width: 100%; font: inherit; text-align: left; cursor: pointer; }
  .escolhido span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .escolhido:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  .dois-campos { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .motivo { font: inherit; font-size: 13.5px; line-height: 1.45; color: var(--sv-texto); background: var(--sv-campo); border: 1px solid var(--sv-campo-borda); border-radius: 10px;
    padding: 8px 12px; min-height: 52px; resize: vertical; outline: none; }
  .motivo:focus { border-color: #FFB800; box-shadow: 0 0 0 3px rgba(255, 184, 0, .25); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt small { font-size: 11.5px; color: var(--sv-suave); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* no celular, o nome e a linha de baixo quebram em vez de cortar com "…" (#163, I-4 do portão: nomes do tamanho real a 360 px) */
  .celular .txt strong, .celular .txt small { white-space: normal; overflow-wrap: anywhere; }
  .achados { list-style: none; margin: 0; padding: 0; border: 1px solid var(--sv-borda); border-radius: 10px; overflow: hidden; }
  .achados li + li { border-top: 1px solid var(--sv-linha); }
  .achados button { width: 100%; display: flex; align-items: center; gap: 10px; background: var(--sv-sup); border: 0; padding: 7px 10px; font: inherit; cursor: pointer; text-align: left; }
  .achados button:hover { background: var(--sv-campo); }
  .achados button:focus-visible { outline: 3px solid #FFB800; outline-offset: -3px; }
  .recusa { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: var(--sv-atr-fundo); border: 1px solid #F5B5B5; font-size: 13px; line-height: 1.45; color: var(--sv-atr); }
  .cadeado { color: var(--sv-suave); display: flex; }
  .msg { margin: 0; font-size: 12.5px; color: var(--sv-suave); }
  .erro { color: var(--sv-atr); font-weight: 600; }
  .vai { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .vai li { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .vai li + li { border-top: 1px solid var(--sv-linha); }
  .ic { width: 22px; height: 22px; flex: none; border-radius: 6px; background: #E8EEFB; color: #1D4ED8; display: flex; align-items: center; justify-content: center; }
  .hoje { list-style: none; margin: 0; padding: 0; }
  .hoje li { display: flex; align-items: center; gap: 10px; min-height: 42px; padding: 3px 0; }
  .hoje li + li { border-top: 1px solid var(--sv-linha); }
  .link { font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 4px 0; flex: none; }
  .link.perigo { color: #B91C1C; }
  .link:disabled { opacity: .55; cursor: progress; }
  .link:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 4px; }
  .confirma { display: flex; gap: 12px; flex: none; }
  .nota { margin: 6px 0 4px; font-size: 11.5px; line-height: 1.45; color: var(--sv-suave); }
  .nota.pad { padding: 4px 0; }
  /* no celular, a letra de 16 px nos campos: o navegador não dá zoom ao tocar */
  .celular .caixa input, .celular .caixa select, .celular .motivo { font-size: 16px; }
  .celular .caixa { min-height: 44px; }
  .celular .hoje .link { min-height: 44px; }
</style>
