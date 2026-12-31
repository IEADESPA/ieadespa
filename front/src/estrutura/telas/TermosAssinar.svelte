<!-- TERMOS PARA ASSINAR (r34-pres e r34-secg; o passo de assinar de r35AsPres só com a senha: a resposta dele de 03/12). Só o Presidente e o Secretário
     Geral: os termos do ano de todo mundo, com os números, as pílulas (prontos para eu assinar, esperando a pessoa, já assinei), a área, o cargo e o ano,
     e a tabela com a caixa de marcar; "Assinar os N marcados com a minha senha" assina o lote de uma vez (não precisa abrir um por um). O Secretário Geral
     abre um termo ao lado (a coluna do Presidente diz se ele já assinou). No celular: três números, a lista e o botão; tocar num termo abre o termo, que
     pode ser assinado sozinho. Assinar: a frase e "Sua senha"; o servidor assina só o que ainda está pronto. Pela regra dele de 11/12 (#163: toda função
     do notebook vai ao celular), o celular também tem os outros números do notebook (numa 2ª linha), as pílulas da situação, "Ver todos" e
     "Marcar todos" / "Desmarcar todos". -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Chip from "../../comum/Chip.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr, numero, plural } from "../../comum/formato";
  import { ir } from "../estado.svelte";
  import FraseAceite from "../partes/FraseAceite.svelte";
  import CampoSenha from "../../comum/CampoSenha.svelte";
  import CaixaFeito from "../partes/CaixaFeito.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import Assinaturas from "../partes/Assinaturas.svelte";
  import { anoNaLinha, anosDaLista, baixarPdf } from "../termos";
  import type { GrupoTermo, LoteAssinado, LoteDoAssinante, TermoAberto, TermoDoLote } from "../tipos";

  interface Props { celular: boolean; onnome: (n: string) => void }
  let { celular, onnome }: Props = $props();

  // ---------- o lote ----------
  let dados = $state<LoteDoAssinante | null>(null);
  let erro = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erro = "";
    void (async () => {
      const r = await pedir<LoteDoAssinante>("/termos-posse/assinar", { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) { dados = r.dados; marcarTodos(); }
      else { erro = r.mensagem; avisarFalha(r); }
    })();
    return () => ctl.abort();
  });
  const pres = $derived(dados?.papel === "PRESIDENTE");

  // ---------- os filtros (r34: as pílulas da situação | a área, o cargo e o ano) ----------
  type Situacao = "PRONTOS" | "ESPERANDO" | "ASSINEI";
  const SITUACOES: readonly { valor: Situacao; rotulo: string }[] = [
    { valor: "PRONTOS", rotulo: "Prontos para eu assinar" }, { valor: "ESPERANDO", rotulo: "Esperando a pessoa" }, { valor: "ASSINEI", rotulo: "Já assinei" }
  ];
  let situacao = $state<Situacao>("PRONTOS");
  let area = $state<number | null>(null);
  let grupo = $state<GrupoTermo | null>(null);
  const SEM_AREA = -1;
  const areas = $derived.by(() => {
    const m = new Map<number, string>();
    for (const t of dados?.lista ?? []) m.set(t.areaId ?? SEM_AREA, t.area);
    return [...m.entries()].map(([valor, rotulo]) => ({ valor, rotulo }));
  });
  const ROTULO_GRUPO: Record<GrupoTermo, string> = { AREA: "Diretorias das áreas", DIRIGENTE: "Dirigentes", LOCAL: "Diretorias locais", OUTRAS: "Outras funções" };
  const grupos = $derived((["AREA", "DIRIGENTE", "LOCAL", "OUTRAS"] as const).filter((g) => dados?.lista.some((t) => t.grupo === g)).map((g) => ({ valor: g, rotulo: ROTULO_GRUPO[g] })));
  const naSituacao = (t: TermoDoLote, s: Situacao) => (s === "PRONTOS" ? t.pronto : s === "ESPERANDO" ? !t.aceito : t.euAssinei);
  const linhas = $derived((dados?.lista ?? []).filter((t) => naSituacao(t, situacao) && (area === null || (t.areaId ?? SEM_AREA) === area) && (grupo === null || t.grupo === grupo)));
  const nomeDaArea = $derived(area === null ? "Todas as áreas" : (areas.find((a) => a.valor === area)?.rotulo ?? ""));

  // ---------- marcar (r34: todos os prontos da tela vêm marcados) ----------
  let marcados = $state<Set<number>>(new Set());
  function marcarTodos() { marcados = new Set(linhas.filter((t) => t.pronto).map((t) => t.termoId)); }
  function filtrar(f: () => void) { f(); aberto = null; todas = false; marcarTodos(); }
  const prontosNaTela = $derived(linhas.filter((t) => t.pronto));
  const marcadosNaTela = $derived(prontosNaTela.filter((t) => marcados.has(t.termoId)));
  const todosMarcados = $derived(prontosNaTela.length > 0 && marcadosNaTela.length === prontosNaTela.length);
  function alternar(id: number) { const s = new Set(marcados); if (s.has(id)) s.delete(id); else s.add(id); marcados = s; }
  // no celular, 6 na tela e "Ver todos"
  const LIMITE_CEL = 6;
  let todas = $state(false);
  const visiveis = $derived(todas ? linhas : linhas.slice(0, LIMITE_CEL));
  const vazioTexto = $derived(situacao === "PRONTOS" ? "Nenhum termo pronto para você assinar agora." : situacao === "ESPERANDO" ? "Ninguém esperando o aceite."
    : "Você ainda não assinou nenhum termo deste ano.");
  function alternarTodos() { marcados = todosMarcados ? new Set() : new Set(prontosNaTela.map((t) => t.termoId)); }

  // ---------- o termo aberto (ao lado, o Secretário Geral; no celular, a tela do termo) ----------
  let aberto = $state<number | null>(null);
  let termo = $state<TermoAberto | null>(null);
  let erroTermo = $state("");
  let tentativaTermo = $state(0);
  $effect(() => {
    const id = aberto;
    void tentativaTermo;
    termo = null; erroTermo = "";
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
  const linhaAberta = $derived(dados?.lista.find((t) => t.termoId === aberto) ?? null);
  const ondeComArea = (t: TermoDoLote) => (t.areaId && t.onde !== t.area ? `${t.onde}, ${t.area}` : t.onde);
  function abrir(t: TermoDoLote) {
    // o Presidente lê o termo inteiro (a tela do PDF); o Secretário Geral abre ao lado; no celular, os dois abrem a tela do termo
    if (pres && !celular) ir({ tela: "termo", termoId: t.termoId, de: "assinar" });
    else aberto = aberto === t.termoId && !celular ? null : t.termoId;
  }
  const faltaVoce = (a: { papel: string }) => (a.papel === dados?.papelNome ? "falta você" : "ainda não assinou");
  let baixando = $state(false);
  let erroPdf = $state("");
  async function baixar(id: number) {
    if (baixando) return;
    baixando = true; erroPdf = "";
    erroPdf = await baixarPdf(id);
    baixando = false;
  }

  // ---------- assinar (r35AsPres só com a senha) ----------
  let fase = $state<"lista" | "assinar" | "feito">("lista");
  let paraAssinar = $state<TermoDoLote[]>([]);
  let frase = $state(false);
  let senha = $state("");
  let erroSenha = $state("");
  let enviando = $state(false);
  let feito = $state<LoteAssinado | null>(null);
  function irAssinar(lista: readonly TermoDoLote[]) {
    if (!lista.length) return;
    paraAssinar = [...lista]; frase = false; senha = ""; erroSenha = ""; feito = null; fase = "assinar";
    const conteudo = document.querySelector(".conteudo");
    if (conteudo) conteudo.scrollTop = 0;
  }
  const n = $derived(paraAssinar.length);
  const textoFrase = $derived(n === 1 ? `Assino o termo marcado pelo sistema da IEADESPA, como ${dados?.papelNome ?? ""}, com a minha senha.`
    : `Assino os ${n} termos marcados pelo sistema da IEADESPA, como ${dados?.papelNome ?? ""}, com a minha senha.`);
  const areaDoLote = $derived.by(() => {
    const nomes = [...new Set(paraAssinar.map((t) => t.area))];
    return nomes.length === 1 ? nomes[0]! : "várias áreas";
  });
  async function assinar() {
    if (enviando || !n) return;
    if (!frase) { erroSenha = "Marque a frase para assinar."; return; }
    if (!senha) { erroSenha = "Digite a sua senha."; return; }
    enviando = true; erroSenha = "";
    const r = await pedir<LoteAssinado>("/termos-posse/assinar", { metodo: "POST", corpo: { termoIds: paraAssinar.map((t) => t.termoId), frase: true, senha } });
    enviando = false;
    senha = "";
    if (!r.ok) { erroSenha = r.mensagem; return; }
    feito = r.dados;
    fase = "feito";
    ponte().avisar(`Pronto: ${plural(r.dados.assinados, "1 termo assinado", `${r.dados.assinados} termos assinados`)}.`, "sucesso");
  }
  // a barra de cima (r35-pres: "Termos para assinar › Assinar"; no celular, "Assinar 14 termos" e "Termo aberto")
  $effect(() => { onnome(fase === "assinar" ? (n === 1 ? "Assinar 1 termo" : `Assinar ${n} termos`) : fase === "lista" && celular && aberto ? "Termo aberto" : ""); });
  function voltarALista() { fase = "lista"; aberto = null; feito = null; tentativa += 1; }
</script>

{#snippet caixa(on: boolean, rotulo: string, onclick: () => void, desligada = false)}
  <button type="button" class="cx" class:on role="checkbox" aria-checked={on} aria-label={rotulo} disabled={desligada} {onclick}>{#if on}<Icone nome="check" tam={13} traco={3} />{/if}</button>
{/snippet}

{#snippet etiqueta(assinou: boolean)}
  {#if assinou}<Chip tom="ok">assinou</Chip>{:else}<Chip tom="pendente">ainda não</Chip>{/if}
{/snippet}

{#snippet pilulas()}
  <div class="filtro" role="group" aria-label="Que termos mostrar">
    {#each SITUACOES as s (s.valor)}<button type="button" class:on={situacao === s.valor} aria-pressed={situacao === s.valor} onclick={() => filtrar(() => (situacao = s.valor))}>{s.rotulo}</button>{/each}
  </div>
{/snippet}

{#snippet filtros()}
  <div class="filtros">
    {@render pilulas()}
    <span class="sep" aria-hidden="true"></span>
    {#if areas.length > 1}<Escolha rotulo="Todas as áreas" opcoes={areas} valor={area} limpavel onescolher={(v) => filtrar(() => (area = v))} />{/if}
    {#if grupos.length > 1}<Escolha rotulo="Todos os cargos" opcoes={grupos} valor={grupo} limpavel onescolher={(v) => filtrar(() => (grupo = v))} />{/if}
    <span class="ano">Ano {dados ? anosDaLista(dados) : ""}</span>
  </div>
{/snippet}

{#snippet termoAberto(cel: boolean)}
  {#if erroTermo}<Estado tipo="erro" texto={erroTermo} ontentar={() => (tentativaTermo += 1)} />
  {:else if !termo || !linhaAberta}<Estado tipo="carregando" linhas={4} />
  {:else}
    {@const t = termo}
    <Cartao titulo="{t.pessoa} · {cel ? t.rotulo : 'aberto'}">
      {#snippet direita()}{#if cel}<Chip tom="info">aberto</Chip>{:else}<button type="button" class="link" onclick={() => (aberto = null)}>Fechar</button>{/if}{/snippet}
      <div class="ab">
        <Fatos linhas={cel ? [["Onde", ondeComArea(linhaAberta)], ["Modelo", t.modelo], ["Mandato", t.mandato]] : [["Cargo", t.cargo], ["Modelo", t.modelo], ["Mandato", t.mandato]]} celular={cel} />
        <Assinaturas lista={t.assinaturas} celular={cel} faltaTexto={faltaVoce} />
        {#if erroPdf}<p class="erro" role="alert">{erroPdf}</p>{/if}
        <div class="ab-bt" class:cel>
          <Botao tipo="linha" icone="doc" onclick={() => ir({ tela: "termo", termoId: t.termoId, de: "assinar" })}>{cel ? "Ler inteiro" : "Ler o termo inteiro"}</Botao>
          <Botao tipo="linha" icone="doc" ocupado={baixando} onclick={() => void baixar(t.termoId)}>{cel ? "Baixar PDF" : "Baixar o PDF"}</Botao>
        </div>
      </div>
    </Cartao>
  {/if}
{/snippet}

{#snippet blocoAssinar(cel: boolean)}
  <FraseAceite texto={textoFrase} marcada={frase} celular={cel} onmudar={(v) => { frase = v; erroSenha = ""; }} />
  <CampoSenha id="lote-senha" titulo="Sua senha" sub="a mesma com que você entra no sistema" valor={senha} erro={erroSenha} celular={cel}
    oninput={(v) => { senha = v; erroSenha = ""; }} onenter={() => void assinar()} />
  {#if frase}<Botao tipo="ouro" icone="chave" tam={cel ? "grande" : "normal"} largo ocupado={enviando} onclick={() => void assinar()}>{n === 1 ? "Assinar o termo" : `Assinar os ${n} termos`}</Botao>
  {:else}<p class="nota">Sem marcar a frase, o botão de assinar não aparece.</p>{/if}
{/snippet}

{#if erro && !dados}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !dados}
  <Estado tipo="carregando" linhas={6} />
{:else}
  {@const d = dados}
  <div class="lote" class:celular>
    {#if fase === "feito" && feito}
      {#if !celular}<Cabecalho titulo="Termos assinados" sub="{d.papelNome} · {dataBr(d.hoje)}" />{/if}
      <CaixaFeito titulo={plural(feito.assinados, "1 termo assinado", `${numero(feito.assinados)} termos assinados`)} sub="em {dataBr(d.hoje)}, com a sua senha, como {d.papelNome}." />
      {#if feito.deFora}<p class="nota">{plural(feito.deFora, "1 ficou de fora", `${feito.deFora} ficaram de fora`)}: a lista mudou enquanto você conferia (o mandato foi encerrado ou o termo já estava assinado).</p>{/if}
      <div><Botao tipo="linha" icone="voltar" onclick={voltarALista}>Voltar à lista</Botao></div>
    {:else if fase === "assinar"}
      {#if celular}
        <div class="aviso-cel"><strong>{n === 1 ? "1 termo" : `${n} termos`} {areaDoLote === "várias áreas" ? "de várias áreas" : `da ${areaDoLote}`}</strong>, {n === 1 ? "já aceito pela pessoa" : "todos já aceitos pela pessoa"}.</div>
        {@render blocoAssinar(true)}
        <button type="button" class="link" onclick={() => (fase = "lista")}>‹ Voltar à lista</button>
      {:else}
        <Cabecalho titulo={n === 1 ? "Assinar o termo marcado" : `Assinar os ${n} termos marcados`} sub="o {d.papelNome} · a sua senha, uma vez para o lote · {dataBr(d.hoje)}">
          {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => (fase = "lista")}>Voltar à lista</Botao>{/snippet}
        </Cabecalho>
        <div class="dois">
          <Cartao titulo="{n === 1 ? 'O marcado' : `Os ${n} marcados`} · {areaDoLote}">
            {#snippet direita()}<Chip tom="ok">prontos</Chip>{/snippet}
            <ul class="marc">
              {#each paraAssinar.slice(0, 6) as t (t.termoId)}
                <li><span class="cx on mini" aria-hidden="true"><Icone nome="check" tam={12} traco={3} /></span><span class="txt"><strong>{t.pessoa} · {t.rotulo}</strong><small>{anoNaLinha(d, t)}{t.onde} · aceitou em {t.aceitoEm}</small></span></li>
              {/each}
            </ul>
            {#if n > 6}<p class="nota">e mais {n - 6}.</p>{/if}
          </Cartao>
          <Cartao titulo="Assinar"><div class="ass">{@render blocoAssinar(false)}</div></Cartao>
        </div>
      {/if}
    {:else if celular && aberto}
      <button type="button" class="link" onclick={() => (aberto = null)}>‹ Voltar à lista{marcadosNaTela.length ? ` · ${marcadosNaTela.length} marcados` : ""}</button>
      {@render termoAberto(true)}
      {#if linhaAberta?.pronto}
        <Botao tipo="ouro" icone="chave" tam="grande" largo onclick={() => irAssinar([linhaAberta!])}>Assinar só este com a minha senha</Botao>
        {#if marcadosNaTela.length > 1}<p class="nota">Ou volte à lista e assine os {marcadosNaTela.length} marcados de uma vez.</p>{/if}
      {/if}
    {:else if celular}
      <div class="nums tres">
        {#if pres}
          <div class="num"><strong class="sv-num ouro">{numero(d.numeros.prontos)}</strong><span>prontos</span></div>
          <div class="num"><strong class="sv-num">{numero(d.numeros.esperandoPessoa)}</strong><span>esperando</span></div>
          <div class="num"><strong class="sv-num">{numero(d.numeros.euAssinei)}</strong><span>já assinei</span></div>
        {:else}
          <div class="num"><strong class="sv-num ouro">{numero(d.numeros.prontos)}</strong><span>prontos</span></div>
          <div class="num"><strong class="sv-num">{numero(d.numeros.euAssinei)}</strong><span>já assinei</span></div>
          <div class="num"><strong class="sv-num">{numero(d.numeros.esperandoPessoa)}</strong><span>esperando</span></div>
        {/if}
      </div>
      <div class="nums dois-n">
        <div class="num"><strong class="sv-num">{numero(d.numeros.termos)}</strong><span>termos de {anosDaLista(d)}</span></div>
        {#if pres}<div class="num"><strong class="sv-num">{numero(d.numeros.aceitos)}</strong><span>já aceitos pela pessoa</span></div>
        {:else}<div class="num"><strong class="sv-num">{numero(d.numeros.presidenteAssinou)}</strong><span>o Presidente já assinou</span></div>{/if}
      </div>
      {@render pilulas()}
      <div class="filtros">
        {#if areas.length > 1}<Escolha rotulo="Todas as áreas" opcoes={areas.map((a) => ({ ...a, rotulo: `${a.rotulo} · ${d.lista.filter((t) => t.pronto && (t.areaId ?? SEM_AREA) === a.valor).length}` }))} valor={area} limpavel onescolher={(v) => filtrar(() => (area = v))} />{/if}
        {#if grupos.length > 1}<Escolha rotulo="Todos os cargos" opcoes={grupos} valor={grupo} limpavel onescolher={(v) => filtrar(() => (grupo = v))} />{/if}
      </div>
      {#if !linhas.length}
        <Estado tipo="vazio" texto={vazioTexto} />
      {:else}
        <Cartao pad="justo">
          <ul class="lista-cel">
            {#each visiveis as t (t.termoId)}
              <li>
                <button type="button" class="abre" onclick={() => abrir(t)}><span class="txt"><strong>{t.pessoa} · {t.rotulo}</strong><small>{anoNaLinha(d, t)}{t.onde} · deu a posse: {t.deuPosse.replace(/^(Pr|Ev|Pb)\. /, "") || "—"}</small></span></button>
                {#if t.pronto}{@render caixa(marcados.has(t.termoId), `Marcar o termo de ${t.pessoa}`, () => alternar(t.termoId))}{/if}
              </li>
            {/each}
          </ul>
          {#if !todas && linhas.length > LIMITE_CEL}<button type="button" class="link mais" onclick={() => (todas = true)}>Ver todos ({linhas.length}) ›</button>{/if}
        </Cartao>
        <p class="nota">{visiveis.length} de {linhas.length} na tela{prontosNaTela.length ? ` · ${todosMarcados ? "todos marcados" : `${marcadosNaTela.length} marcados`}` : ""} · toque num termo para abrir.</p>
        {#if prontosNaTela.length}<button type="button" class="link mais" onclick={alternarTodos}>{todosMarcados ? "Desmarcar todos" : "Marcar todos"}</button>{/if}
        {#if marcadosNaTela.length}<Botao tipo="ouro" icone="chave" tam="grande" largo onclick={() => irAssinar(marcadosNaTela)}>Assinar {marcadosNaTela.length === 1 ? "o marcado" : `os ${marcadosNaTela.length}`} com a minha senha</Botao>{/if}
      {/if}
    {:else}
      <Cabecalho titulo="Termos para assinar: o {d.papelNome}"
        sub={pres ? `os termos de ${anosDaLista(d)} de todo mundo, com quem tomou posse e quem deu a posse · ${dataBr(d.hoje)}` : `a mesma lista do Presidente, com a assinatura dele ao lado · ${dataBr(d.hoje)}`} />
      <div class="nums">
        <div class="num"><strong class="sv-num">{numero(d.numeros.termos)}</strong><span>termos de {anosDaLista(d)}</span></div>
        {#if pres}
          <div class="num"><strong class="sv-num">{numero(d.numeros.aceitos)}</strong><span>já aceitos pela pessoa</span></div>
          <div class="num"><strong class="sv-num ouro">{numero(d.numeros.prontos)}</strong><span>prontos para eu assinar</span></div>
          <div class="num"><strong class="sv-num">{numero(d.numeros.esperandoPessoa)}</strong><span>esperando a pessoa</span></div>
        {:else}
          <div class="num"><strong class="sv-num">{numero(d.numeros.presidenteAssinou)}</strong><span>o Presidente já assinou</span></div>
          <div class="num"><strong class="sv-num ouro">{numero(d.numeros.prontos)}</strong><span>prontos para eu assinar</span></div>
          <div class="num"><strong class="sv-num">{numero(d.numeros.euAssinei)}</strong><span>já assinei</span></div>
        {/if}
      </div>
      {@render filtros()}
      {#snippet tabela()}
        <Cartao pad="nenhum">
          {#if !linhas.length}
            <p class="vazio">{situacao === "PRONTOS" ? "Nenhum termo pronto para você assinar agora." : situacao === "ESPERANDO" ? "Ninguém esperando o aceite." : "Você ainda não assinou nenhum termo deste ano."}</p>
          {:else}
            <table class="tab" class:secg={!pres}>
              <thead><tr>
                <th class="c-cx">{#if prontosNaTela.length}{@render caixa(todosMarcados, "Marcar todos os prontos", alternarTodos)}{/if}</th>
                <th>Quem tomou posse</th><th>Cargo e onde</th>
                {#if pres}<th>Aceitou em</th><th>Deu a posse</th>{:else}<th class="c-pres">Presidente</th>{/if}
                <th class="c-ab"><span class="sr">Abrir</span></th>
              </tr></thead>
              <tbody>
                {#each linhas as t (t.termoId)}
                  <tr class:aberta={aberto === t.termoId}>
                    <td class="c-cx">{#if t.pronto}{@render caixa(marcados.has(t.termoId), `Marcar o termo de ${t.pessoa}`, () => alternar(t.termoId))}{/if}</td>
                    <td><strong class="nome">{t.pessoa}</strong></td>
                    <td><span class="dois-l">{t.rotulo}<small>{anoNaLinha(d, t)}{t.onde}</small></span></td>
                    {#if pres}<td>{t.aceitoEm || "—"}</td><td>{t.deuPosse || "—"}</td>{:else}<td class="c-pres">{@render etiqueta(t.presidenteAssinou)}</td>{/if}
                    <td class="c-ab">{#if aberto === t.termoId}<Chip tom="info">aberto</Chip>{:else}<button type="button" class="link" onclick={() => abrir(t)}>Abrir</button>{/if}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {/if}
        </Cartao>
        {#if prontosNaTela.length}
          <div class="rodape">
            <span class="conta">{#if pres}{@render caixa(todosMarcados, "Marcar todos os prontos", alternarTodos)}{/if}<strong>{marcadosNaTela.length} de {prontosNaTela.length} marcados</strong><span class="suave"> · {nomeDaArea}{pres ? ", prontos para assinar" : ""}</span></span>
            <Botao tipo="ouro" icone="chave" desligado={!marcadosNaTela.length} onclick={() => irAssinar(marcadosNaTela)}>Assinar os {marcadosNaTela.length} marcados com a minha senha</Botao>
          </div>
        {/if}
        <p class="nota">{pres ? "Não precisa abrir um por um: o texto de cada cargo é o modelo que a Geral cuida. Abra só o que quiser conferir. O acesso de cada um já vale desde o aceite dele; a assinatura dos dois completa o termo."
          : "A ordem dos dois não importa: você assina antes ou depois do Presidente. Não precisa abrir um por um; abra só o que quiser conferir."}</p>
      {/snippet}
      {#if !pres && aberto}
        <div class="lado"><div class="col">{@render tabela()}</div><div class="col">{@render termoAberto(false)}</div></div>
      {:else}
        {@render tabela()}
      {/if}
    {/if}
  </div>
{/if}

<style>
  .lote { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .nums { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  .nums.tres { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .num { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 14px; padding: 10px 14px; line-height: 1.25; min-width: 0; display: flex; flex-direction: column; }
  .num strong { font-size: 24px; font-weight: 700; color: var(--sv-titulo); white-space: nowrap; }
  .num strong.ouro { color: #8A5A00; }
  .num span { font-size: 12.5px; color: var(--sv-suave); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .celular .num { border-radius: 12px; padding: 7px 10px; line-height: 1.2; }
  .celular .num strong { font-size: 19px; }
  .celular .num span { font-size: 11.5px; white-space: normal; }
  .nums.dois-n { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .filtros { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .filtro { display: flex; gap: 6px; flex-wrap: wrap; }
  .filtro button { font: inherit; height: 28px; padding: 0 10px; border-radius: 14px; border: 1px solid var(--sv-borda); background: var(--sv-sup); color: var(--sv-texto); font-size: 12.5px; cursor: pointer; }
  .celular .filtro button { height: 34px; padding: 0 12px; font-size: 13px; }
  .filtro button.on { background: var(--sv-escolha); color: var(--sv-escolha-texto); border-color: var(--sv-escolha); }
  .sep { width: 1px; height: 22px; background: var(--sv-linha); }
  .ano { display: inline-flex; align-items: center; height: 28px; padding: 0 10px; border-radius: 14px; border: 1px solid var(--sv-borda); background: var(--sv-sup); font-size: 12.5px; color: var(--sv-texto); }
  .tab { width: 100%; border-collapse: collapse; font-size: 13.5px; table-layout: fixed; }
  .tab th { text-align: left; font-size: 12.5px; font-weight: 700; color: var(--sv-suave); padding: 0 12px; height: 38px; background: var(--sv-fundo); }
  .tab td { padding: 6px 12px; height: 46px; border-top: 1px solid var(--sv-linha); color: var(--sv-texto); vertical-align: middle; overflow: hidden; text-overflow: ellipsis; }
  .tab tr.aberta td { background: var(--sv-info-fundo); }
  .c-cx { width: 44px; }
  .c-ab { width: 84px; text-align: right; }
  .c-pres { width: 116px; }
  .nome { font-weight: 700; color: var(--sv-titulo); }
  .dois-l { display: flex; flex-direction: column; gap: 2px; line-height: 1.3; min-width: 0; }
  .dois-l small { font-size: 12px; color: var(--sv-suave); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cx { width: 20px; height: 20px; border-radius: 6px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; flex: none; padding: 0;
    border: 1.5px solid var(--sv-campo-borda); background: var(--sv-sup); color: #FFFFFF; cursor: pointer; }
  .cx.on { background: var(--sv-ok); border-color: var(--sv-ok); }
  .cx.mini { width: 18px; height: 18px; cursor: default; }
  .cx:focus-visible { outline: 3px solid var(--sv-titulo); outline-offset: 2px; }
  .rodape { display: flex; align-items: center; gap: 14px; }
  .conta { flex: 1; display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--sv-titulo); }
  .suave { color: var(--sv-suave); }
  .nota { margin: 0; font-size: 12px; line-height: 1.45; color: var(--sv-suave); }
  .vazio { font-size: 13px; color: var(--sv-suave); padding: 14px 16px; margin: 0; }
  .link { font: inherit; font-size: 13px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 4px 0; text-align: left; }
  .link.mais { align-self: flex-start; min-height: 44px; }
  .erro { margin: 0; font-size: 12.5px; font-weight: 600; color: var(--sv-atr); }
  .lado { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .ab { display: flex; flex-direction: column; gap: 10px; padding-top: 2px; }
  .ab-bt { display: flex; gap: 8px; flex-wrap: wrap; }
  .ab-bt.cel { display: grid; grid-template-columns: 1fr 1fr; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 14px; align-items: start; }
  .ass { display: flex; flex-direction: column; gap: 12px; padding-top: 4px; }
  .marc { list-style: none; margin: 0; padding: 0; }
  .marc li { display: flex; align-items: center; gap: 10px; min-height: 42px; padding: 4px 0; }
  .marc li + li { border-top: 1px solid var(--sv-linha); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt small { font-size: 12px; color: var(--sv-suave); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* no celular, o nome e a linha de baixo quebram em vez de cortar com "…" (#163, I-4 do portão: nomes do tamanho real a 360 px) */
  .celular .txt strong, .celular .txt small { white-space: normal; overflow-wrap: anywhere; }
  .lista-cel { list-style: none; margin: 0; padding: 0; }
  .lista-cel li { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 4px 0; }
  .lista-cel li + li { border-top: 1px solid var(--sv-linha); }
  .abre { flex: 1; min-width: 0; display: flex; border: 0; background: transparent; padding: 0; font: inherit; text-align: left; cursor: pointer; }
  .aviso-cel { padding: 10px 12px; border-radius: 12px; background: var(--sv-info-fundo); font-size: 13px; line-height: 1.45; color: var(--sv-texto); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
