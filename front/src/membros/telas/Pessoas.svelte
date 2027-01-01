<!-- 2. A LISTA DE PESSOAS (rodada 9, opção 1 "confortável"): a busca que filtra enquanto se digita (com o realce do que bate), os filtros numa
     linha em chips (o nível, a situação e o departamento), a tabela ordenada pelo cabeçalho e "Mostrar 20 / 40 / 80 por página". No celular, cartões. -->
<script lang="ts">
  import { pedir, qs } from "../../comum/api";
  import { tela } from "../../comum/tela.svelte";
  import { ponte } from "../../comum/ponte";
  import { numero, partesRealce } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Estado from "../../comum/Estado.svelte";
  import { ir, escopo, escolha, largarEscolha, largarAcesso, MAXIMO_ACESSOS, exclusaoRapida, lista, type OrdemPessoas, departamentos, cuidaDoCadastro, presoNaCongregacao, NOME_GERAL, nomeDaCongregacao } from "../estado.svelte";
  import { SITUACOES, situacaoDe, acessoDe, FILTRO_ACESSO } from "../rotulos";
  import type { Departamento, ExclusaoRapida, PaginaPessoas, PessoaLista, ResumoPainel } from "../tipos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const sessao = ponte().sessao();
  // o que está escolhido na lista mora no estado do módulo: abrir uma ficha e voltar não perde a busca (#106)
  const filtro = lista;
  let dados = $state<PaginaPessoas | null>(null);
  let carregando = $state(true);
  let erro = $state("");
  let deps = $state<readonly Departamento[]>([]);
  let resumo = $state<ResumoPainel | null>(escopo.resumo);
  let buscaDigitada = $state(filtro.busca);
  let espera: ReturnType<typeof setTimeout> | null = null;
  let controle: AbortController | null = null;

  void departamentos().then((d) => (deps = d));
  if (!escopo.resumo) void pedir<{ resumo: ResumoPainel }>("/pessoas" + qs({ resumo: 1 })).then((r) => { if (r.ok) { resumo = r.dados.resumo; escopo.resumo = r.dados.resumo; } });

  const congregacoes = $derived(resumo?.congregacoes ?? []);
  const varias = $derived(congregacoes.length > 1);
  // o cadeado é só do nível local: a área e a Geral escolhem a congregação mesmo quando há uma só
  const preso = presoNaCongregacao();
  const escolhe = $derived(congregacoes.length > 1 || (!preso && congregacoes.length > 0));
  const nomeDep = (id: number | null) => (id === null ? "" : deps.find((d) => d.departamentoId === id)?.nome ?? "");
  const totalRol = $derived(resumo?.total ?? 0);

  async function carregar() {
    controle?.abort();
    const c = new AbortController();
    controle = c;
    carregando = true;
    erro = "";
    const situacao = filtro.situacao === "SAIDAS" ? null : filtro.situacao;
    const r = await pedir<PaginaPessoas>("/pessoas" + qs({
      pagina: filtro.pagina, porPagina: filtro.porPagina, busca: filtro.busca.trim(), congregacaoId: filtro.congregacaoId, situacao,
      departamentoId: filtro.departamentoId, rol: filtro.situacao === "SAIDAS" ? "saidas" : "1", ordem: filtro.ordem, direcao: filtro.desc ? "desc" : "asc",
      acesso: filtro.acesso ?? (enviando ? "todos" : null)
    }), { sinal: c.signal });
    if (c !== controle) return;
    carregando = false;
    if (!r.ok) { if (!r.cancelado) erro = r.mensagem; return; }
    // a página guardada pode não existir mais ao voltar (fichas que saíram da lista): vai para a última
    const ultima = Math.max(1, Math.ceil(r.dados.total / filtro.porPagina));
    if (filtro.pagina > ultima) { filtro.pagina = ultima; return; }
    dados = r.dados;
  }
  $effect(() => {
    // relê quando qualquer filtro muda (a busca chega aqui já com a espera de 250 ms)
    void [filtro.acesso, enviando, filtro.busca, filtro.congregacaoId, filtro.situacao, filtro.departamentoId, filtro.porPagina, filtro.pagina, filtro.ordem, filtro.desc];
    void carregar();
  });
  function digitou(v: string) {
    buscaDigitada = v;
    if (espera) clearTimeout(espera);
    espera = setTimeout(() => { filtro.pagina = 1; filtro.busca = v; }, 250);
  }
  function ordenar(o: OrdemPessoas) {
    if (filtro.ordem === o) filtro.desc = !filtro.desc;
    else { filtro.ordem = o; filtro.desc = false; }
    filtro.pagina = 1;
  }
  const total = $derived(dados?.total ?? 0);
  const paginas = $derived(Math.max(1, Math.ceil(total / filtro.porPagina)));
  const ini = $derived(total ? (filtro.pagina - 1) * filtro.porPagina + 1 : 0);
  const fim = $derived(Math.min(total, filtro.pagina * filtro.porPagina));
  const numerosPaginas = $derived.by(() => {
    const p = filtro.pagina, n = paginas;
    const s = new Set([1, n, p - 1, p, p + 1].filter((x) => x >= 1 && x <= n));
    return [...s].sort((a, b) => a - b);
  });
  const sub = $derived.by(() => {
    const lugar = filtro.congregacaoId !== null ? `Congregação ${congregacoes.find((c) => c.congregacaoId === filtro.congregacaoId)?.nome ?? ""}`
      : sessao.geral ? NOME_GERAL : preso && congregacoes.length === 1 && congregacoes[0] ? `Congregação ${congregacoes[0].nome}` : "A área toda";
    return `${lugar} · ${numero(totalRol)} no rol`;
  });
  const colunas = $derived<readonly { chave: OrdemPessoas; rot: string }[]>(varias
    ? [{ chave: "nome", rot: "Nome" }, { chave: "matricula", rot: "Matrícula" }, { chave: "congregacao", rot: "Congregação" }, { chave: "area", rot: "Área" }, { chave: "situacao", rot: "Situação" }, { chave: "cargo", rot: "Cargo" }]
    : [{ chave: "nome", rot: "Nome" }, { chave: "matricula", rot: "Matrícula" }, { chave: "departamento", rot: "Departamento" }, { chave: "situacao", rot: "Situação" }, { chave: "cargo", rot: "Cargo" }]);
  const abrir = (p: PessoaLista) => ir({ tela: "ficha", id: p.membroId, secao: "resumo" });
  // #341: "Excluir várias" (só a Geral, até 31/01/2027): a lista vira de escolher, e o toque marca em vez de abrir a ficha
  let exclusao = $state<ExclusaoRapida | null>(null);
  void exclusaoRapida().then((x) => (exclusao = x));
  const excluindo = $derived(!!exclusao && escolha.para === "excluir");
  // #356: "Enviar o acesso" (quem cuida do cadastro): a mesma lista de escolher, só para quem ainda não tem senha
  const enviando = $derived(cuidaDoCadastro() && escolha.para === "acesso");
  const escolhendo = $derived(excluindo || enviando);
  const mostraAcesso = $derived(filtro.acesso !== null || enviando);
  function escolherParaAcesso() { largarEscolha(); escolha.para = "acesso"; filtro.acesso = "sem"; filtro.pagina = 1; }
  const daPagina = $derived((dados?.itens ?? []).filter((p) => p.acesso && p.acesso.estado !== "CRIOU" && String(p.membroId) !== sessao.matricula && !marcada(p)));
  function marcarPagina() {
    const cabem = daPagina.slice(0, MAXIMO_ACESSOS - escolha.ids.length);
    if (cabem.length < daPagina.length) ponte().avisar(`Dá para enviar a até ${MAXIMO_ACESSOS} pessoas de cada vez.`, "erro");
    escolha.ids = [...escolha.ids, ...cabem.map((p) => p.membroId)];
  }
  const marcada = (p: PessoaLista) => escolha.ids.includes(p.membroId);
  function tocar(p: PessoaLista) {
    if (!escolhendo) { abrir(p); return; }
    if (marcada(p)) escolha.ids = escolha.ids.filter((x) => x !== p.membroId);
    else if (enviando && p.acesso?.estado === "CRIOU") ponte().avisar(`${p.nome} já tem senha. Se esqueceu, usa o "Esqueci a senha" na entrada.`, "erro");
    else if (enviando && escolha.ids.length >= MAXIMO_ACESSOS) ponte().avisar(`Dá para enviar a até ${MAXIMO_ACESSOS} pessoas de cada vez.`, "erro");
    else if (excluindo && escolha.ids.length >= (exclusao?.maximo ?? 0)) ponte().avisar(`Dá para excluir até ${exclusao?.maximo} fichas de cada vez.`, "erro");
    else escolha.ids = [...escolha.ids, p.membroId];
  }
  // no celular, o cartão mostra a coluna da ordem que ele não mostrava (a congregação, a área ou o cargo), para a pessoa ver por que a lista
  // está nessa ordem (portão de 15/12, M-1); a matrícula, o departamento e a situação o cartão já mostra
  const daOrdem = (p: PessoaLista): string => filtro.ordem === "congregacao" ? p.congregacao || "sem congregação"
    : filtro.ordem === "area" ? p.areaNome || "sem área" : filtro.ordem === "cargo" ? p.funcao || "sem cargo" : "";
  const rodape = $derived(filtro.busca.trim()
    ? (total <= filtro.porPagina ? `${numero(total)} ${total === 1 ? "pessoa" : "pessoas"} com "${filtro.busca.trim()}" · todas nesta página` : `${numero(ini)} a ${numero(fim)} de ${numero(total)} com "${filtro.busca.trim()}"`)
    : total ? `${numero(ini)} a ${numero(fim)} de ${numero(total)}` : "");
</script>

{#snippet nomeRealcado(nome: string)}
  {#each partesRealce(nome, filtro.busca) as pedaco, i (i)}{#if pedaco.marca}<mark>{pedaco.t}</mark>{:else}{pedaco.t}{/if}{/each}
{/snippet}

{#snippet filtros()}
  <div class="filtros">
    <label class="busca">
      <Icone nome="busca" tam={20} traco={2.2} />
      <span class="sv-escondido">Procurar na lista: nome, matrícula ou CPF</span>
      <input type="search" value={buscaDigitada} placeholder="Nome, matrícula ou CPF" autocomplete="off" enterkeyhint="search"
        oninput={(e) => digitou((e.currentTarget as HTMLInputElement).value)} />
      {#if dados}<span class="conta sv-num">{numero(total)} de {numero(totalRol)}</span>{/if}
    </label>
    {#if escolhe}
      <Escolha rotulo={sessao.geral ? NOME_GERAL : "A área toda"} icone="mapa" valor={filtro.congregacaoId} limpavel
        opcoes={congregacoes.map((c) => ({ valor: c.congregacaoId, rotulo: nomeDaCongregacao(c.nome), sub: numero(c.total) }))} onescolher={(v) => { filtro.congregacaoId = v; filtro.pagina = 1; }} />
    {:else if congregacoes[0]}
      <Escolha rotulo={nomeDaCongregacao(congregacoes[0].nome)} icone="cadeado" estilo="trava" valor={null} opcoes={[]} onescolher={() => {}} />
    {/if}
    <Escolha rotulo="Situação" prefixo="Situação: " valor={filtro.situacao} limpavel opcoes={SITUACOES} onescolher={(v) => { filtro.situacao = v; filtro.pagina = 1; }} />
    {#if deps.length}
      <Escolha rotulo="Departamento" valor={filtro.departamentoId} limpavel opcoes={deps.map((d) => ({ valor: d.departamentoId, rotulo: d.nome }))} onescolher={(v) => { filtro.departamentoId = v; filtro.pagina = 1; }} />
    {/if}
    {#if cuidaDoCadastro()}
      <Escolha rotulo="Acesso" prefixo="Acesso: " valor={filtro.acesso} limpavel opcoes={FILTRO_ACESSO} onescolher={(v) => { filtro.acesso = v; filtro.pagina = 1; }} />
    {/if}
    <!-- no notebook, a ordem é o cabeçalho da tabela; no celular, um chip com as mesmas colunas: a mesma de novo inverte (#163) -->
    {#if celular}
      <Escolha rotulo="Ordem" prefixo="Ordem: " valor={filtro.ordem} onescolher={(v) => v && ordenar(v)}
        opcoes={colunas.map((c) => ({ valor: c.chave, rotulo: c.rot + (filtro.ordem === c.chave ? (filtro.desc ? " ↓" : " ↑") : ""), sub: filtro.ordem === c.chave ? "tocar de novo inverte" : undefined }))} />
    {/if}
  </div>
{/snippet}

{#snippet barraDoAcesso()}
  <div class="escolhendo acesso" role="region" aria-label="Enviar o acesso por e-mail">
    <p aria-live="polite"><strong>{escolha.ids.length ? `${escolha.ids.length} ${escolha.ids.length === 1 ? "escolhida" : "escolhidas"}` : "Toque em quem vai receber o acesso"}</strong>{escolha.ids.length ? "" : " por e-mail."}</p>
    {#if daPagina.length}<Botao tipo="linha" tam="pequeno" icone="check" onclick={marcarPagina}>Marcar as {daPagina.length} desta página</Botao>{/if}
    <Botao tipo="linha" tam="pequeno" onclick={largarAcesso}>Cancelar</Botao>
    <Botao tipo="ouro" tam="pequeno" icone="envelope" desligado={!escolha.ids.length} onclick={() => ir({ tela: "acesso", ids: [...escolha.ids] })}>Continuar</Botao>
  </div>
{/snippet}

{#snippet barraDaEscolha()}
  <div class="escolhendo" role="region" aria-label="Excluir várias fichas">
    <p aria-live="polite"><strong>{escolha.ids.length ? `${escolha.ids.length} ${escolha.ids.length === 1 ? "escolhida" : "escolhidas"}` : "Toque em quem já tinha saído"}</strong>{escolha.ids.length ? "" : " do ministério."}</p>
    <Botao tipo="linha" tam="pequeno" onclick={largarEscolha}>Cancelar</Botao>
    <Botao tipo="perigo" tam="pequeno" icone="fechar" desligado={!escolha.ids.length} onclick={() => ir({ tela: "excluir", ids: [...escolha.ids] })}>{escolha.ids.length > 1 ? `Excluir ${escolha.ids.length} fichas` : "Excluir a ficha"}</Botao>
  </div>
{/snippet}

{#snippet caixinha(sim: boolean)}<span class="caixinha" class:sim class:enviar={enviando} aria-hidden="true">{#if sim}<Icone nome="check" tam={14} traco={3} />{/if}</span>{/snippet}

{#snippet dica()}
  <p class="dica">Esta busca filtra só esta lista enquanto você digita. O <strong>Ctrl K</strong>, lá em cima, procura no sistema todo (pessoas, relatórios, eventos).</p>
{/snippet}

<div class="pessoas" class:celular>
  {#if !tela.celular}
    <Cabecalho titulo="Pessoas" {sub}>
      {#snippet acoes()}
        {#if exclusao && !escolhendo}<Botao tipo="linha" icone="fechar" onclick={() => (escolha.para = "excluir")}>Excluir várias</Botao>{/if}
        {#if cuidaDoCadastro() && !escolhendo}<Botao tipo="linha" icone="envelope" onclick={escolherParaAcesso}>Enviar o acesso</Botao>{/if}
        {#if cuidaDoCadastro()}<Botao tipo="ouro" icone="mais" onclick={() => ir({ tela: "cadastrar" }, true)}>Cadastrar pessoa</Botao>{/if}
      {/snippet}
    </Cabecalho>
  {/if}
  {@render filtros()}
  {#if enviando}{@render barraDoAcesso()}
  {:else if excluindo}{@render barraDaEscolha()}
  {:else if !celular}{@render dica()}
  {:else if cuidaDoCadastro() && tela.celular}
    <div class="varias">
      <Botao tipo="linha" tam="pequeno" icone="envelope" onclick={escolherParaAcesso}>Enviar o acesso</Botao>
      {#if exclusao}<Botao tipo="linha" tam="pequeno" icone="fechar" onclick={() => (escolha.para = "excluir")}>Excluir várias</Botao>{/if}
    </div>
  {/if}

  {#if erro}
    <Estado tipo="erro" texto={erro} ontentar={carregar} />
  {:else if !dados && carregando}
    <div class="caixa"><div class="pad"><Estado tipo="carregando" linhas={6} /></div></div>
  {:else if dados && !dados.itens.length}
    <div class="caixa"><div class="pad"><Estado tipo="vazio" texto={filtro.busca ? "Ninguém com esse nome, matrícula ou CPF nesta lista." : "Ninguém com esses filtros."} /></div></div>
  {:else if dados}
    {#if celular}
      <ul class="cartoes" class:apagado={carregando}>
        {#each dados.itens as p (p.membroId)}
          {@const s = situacaoDe(p)}
          <li><button type="button" aria-pressed={escolhendo ? marcada(p) : undefined} onclick={() => tocar(p)}>
            {#if escolhendo}{@render caixinha(marcada(p))}{/if}
            <Avatar nome={p.nome} foto={p.fotoUrl} tam={40} />
            <span class="cn"><strong>{@render nomeRealcado(p.nome)}</strong><small class="sv-num">{p.membroId}{nomeDep(p.departamentoId) ? " · " + nomeDep(p.departamentoId) : ""}{daOrdem(p) ? " · " + daOrdem(p) : ""}</small></span>
            {#if mostraAcesso && p.acesso}{@const a = acessoDe(p.acesso)}<Chip tom={a.tom}>{a.rotulo.replace("acesso enviado", "enviado")}</Chip>{:else}<Chip tom={s.tom}>{s.rotulo}</Chip>{/if}
          </button></li>
        {/each}
      </ul>
      <p class="mostrando">Mostrando {numero(fim - ini + 1)} de {numero(total)}</p>
      {#if paginas > 1}
        <div class="pag-cel">
          <Botao tipo="linha" tam="pequeno" desligado={filtro.pagina <= 1} onclick={() => filtro.pagina--}>Anteriores</Botao>
          <span class="sv-num">{filtro.pagina} de {paginas}</span>
          <Botao tipo="linha" tam="pequeno" desligado={filtro.pagina >= paginas} onclick={() => filtro.pagina++}>Próximas</Botao>
        </div>
      {/if}
      {@render dica()}
    {:else}
      <div class="caixa">
        <table class:apagado={carregando}>
          <thead><tr>
            {#each colunas.filter((c) => !mostraAcesso || c.chave !== "situacao") as c (c.chave)}
              <th aria-sort={filtro.ordem === c.chave ? (filtro.desc ? "descending" : "ascending") : "none"}>
                <button type="button" onclick={() => ordenar(c.chave)}>{c.rot}{#if filtro.ordem === c.chave}<span class="seta" class:desc={filtro.desc} aria-hidden="true">↑</span>{/if}</button>
              </th>
            {/each}
            {#if mostraAcesso}<th class="so-texto">Acesso</th>{/if}
          </tr></thead>
          <tbody>
            {#each dados.itens as p (p.membroId)}
              {@const s = situacaoDe(p)}
              <tr class:marcada={escolhendo && marcada(p)} class:enviar={enviando} onclick={() => tocar(p)}>
                <td><button type="button" class="nome" aria-pressed={escolhendo ? marcada(p) : undefined} onclick={(e) => { e.stopPropagation(); tocar(p); }}>{#if escolhendo}{@render caixinha(marcada(p))}{/if}<Avatar nome={p.nome} foto={p.fotoUrl} tam={28} /><span>{@render nomeRealcado(p.nome)}</span></button></td>
                <td class="sv-num">{p.membroId}</td>
                {#if varias}<td>{p.congregacao ?? "—"}</td><td>{p.areaNome ?? "—"}</td>{:else}<td>{nomeDep(p.departamentoId) || "—"}</td>{/if}
                {#if !mostraAcesso}<td><Chip tom={s.tom}>{s.rotulo}</Chip></td>{/if}
                <td>{p.funcao || "—"}</td>
                {#if mostraAcesso}<td>{#if p.acesso}{@const a = acessoDe(p.acesso)}<Chip tom={a.tom}>{a.rotulo}</Chip>{/if}</td>{/if}
              </tr>
            {/each}
          </tbody>
        </table>
        <div class="rodape">
          <span>{rodape}</span>
          <div class="por-pag">
            <span>Mostrar</span>
            <div class="seg" role="radiogroup" aria-label="Quantos por página">
              {#each [20, 40, 80] as n (n)}<button type="button" role="radio" aria-checked={filtro.porPagina === n} onclick={() => { filtro.porPagina = n; filtro.pagina = 1; }}>{n}</button>{/each}
            </div>
            <span>por página</span>
            {#if paginas > 1}
              <nav class="pags" aria-label="Páginas">
                <button type="button" aria-label="Página anterior" disabled={filtro.pagina <= 1} onclick={() => filtro.pagina--}>‹</button>
                {#each numerosPaginas as n, i (n)}
                  {#if i > 0 && n - (numerosPaginas[i - 1] ?? n) > 1}<span class="gap">…</span>{/if}
                  <button type="button" class:atual={n === filtro.pagina} aria-current={n === filtro.pagina ? "page" : undefined} onclick={() => (filtro.pagina = n)}>{n}</button>
                {/each}
                <button type="button" aria-label="Próxima página" disabled={filtro.pagina >= paginas} onclick={() => filtro.pagina++}>›</button>
              </nav>
            {/if}
          </div>
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .pessoas { display: flex; flex-direction: column; gap: 12px; }
  .filtros { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .busca {
    display: flex; align-items: center; gap: 10px; height: 46px; width: 368px; max-width: 100%; padding: 0 14px; border: 2px solid var(--sv-titulo); border-radius: 12px;
    background: var(--sv-sup); color: var(--sv-titulo);
  }
  :global(html[data-tema="escuro"]) .busca { border-color: var(--sv-ouro); }
  .busca input { flex: 1; min-width: 0; border: 0; outline: 0; padding: 0; height: 40px; border-radius: 0; background: transparent; color: var(--sv-titulo); font: inherit; font-size: 16px; }
  .busca:focus-within { box-shadow: 0 0 0 3px rgba(255, 184, 0, .45); }
  .conta { font-size: 13px; color: var(--sv-suave); white-space: nowrap; }
  .dica { font-size: 13px; color: var(--sv-suave); }
  .dica strong { color: var(--sv-texto); }
  /* #341: escolher várias para excluir */
  .escolhendo { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 10px 14px; border: 1px solid var(--sv-atr); border-radius: 12px; background: var(--sv-sup); font-size: 14px; color: var(--sv-texto); }
  .escolhendo.acesso { border-color: var(--sv-info-borda); background: var(--sv-info-fundo); }
  .escolhendo p { flex: 1; min-width: 180px; margin: 0; }
  .escolhendo strong { color: var(--sv-titulo); }
  .varias { display: flex; gap: 8px; flex-wrap: wrap; }
  .caixinha { width: 22px; height: 22px; flex: none; border: 2px solid var(--sv-campo-borda); border-radius: 6px; background: var(--sv-sup); color: #fff; display: flex; align-items: center; justify-content: center; }
  .caixinha.sim { background: var(--sv-atr); border-color: var(--sv-atr); }
  .caixinha.sim.enviar { background: var(--sv-escolha); border-color: var(--sv-escolha); color: var(--sv-escolha-texto); }
  tbody tr.marcada td { background: var(--sv-atr-fundo); }
  tbody tr.marcada.enviar td { background: var(--sv-info-fundo); }
  .caixa { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  .pad { padding: 14px 18px; }
  table { width: 100%; border-collapse: collapse; font-size: 15px; transition: opacity .15s ease; }
  .apagado { opacity: .55; }
  th { text-align: left; font-size: 14px; font-weight: 600; color: var(--sv-suave); padding: 0; background: var(--sv-campo); border-bottom: 1px solid var(--sv-borda); }
  th.so-texto { padding: 0 18px; }
  th button { display: flex; align-items: center; gap: 4px; width: 100%; height: 40px; padding: 0 18px; border: 0; background: transparent; cursor: pointer; font-weight: 600; color: inherit; text-align: left; }
  th[aria-sort="ascending"] button, th[aria-sort="descending"] button { color: var(--sv-titulo); }
  .seta { display: inline-block; transition: transform .15s ease; }
  .seta.desc { transform: rotate(180deg); }
  td { padding: 0 18px; height: 51px; border-top: 1px solid var(--sv-linha); color: var(--sv-texto); }
  tbody tr:first-child td { border-top: 0; }
  tbody tr { cursor: pointer; }
  @media (hover: hover) { tbody tr:hover td { background: var(--sv-campo); } }
  .nome { display: flex; align-items: center; gap: 10px; border: 0; background: transparent; padding: 0; cursor: pointer; font-weight: 700; color: var(--sv-titulo); text-align: left; }
  mark { background: #FDE68A; color: inherit; border-radius: 3px; padding: 0 1px; }
  :global(html[data-tema="escuro"]) mark { background: #7A5800; }
  .rodape { display: flex; align-items: center; gap: 12px; justify-content: space-between; padding: 10px 16px; border-top: 1px solid var(--sv-linha); font-size: 13.5px; color: var(--sv-suave); flex-wrap: wrap; }
  .por-pag { display: flex; align-items: center; gap: 10px; color: var(--sv-texto); }
  .seg { display: flex; border: 1px solid var(--sv-borda); border-radius: 9px; overflow: hidden; }
  .seg button { width: 36px; height: 32px; border: 0; background: var(--sv-sup); font-weight: 700; font-size: 14px; cursor: pointer; color: var(--sv-titulo); }
  .seg button[aria-checked="true"] { background: var(--sv-escolha); color: var(--sv-escolha-texto); }
  .pags { display: flex; gap: 6px; align-items: center; margin-left: 10px; }
  .pags button { min-width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--sv-borda); background: var(--sv-sup); cursor: pointer; font-weight: 600; font-size: 13.5px; color: var(--sv-titulo); }
  .pags button.atual { background: var(--sv-escolha); color: var(--sv-escolha-texto); border-color: var(--sv-escolha); }
  .pags button:disabled { opacity: .4; cursor: default; }
  .gap { color: var(--sv-suave); }
  .celular .busca { width: 100%; }
  .celular .filtros { gap: 8px; }
  .cartoes { list-style: none; margin: 0; padding: 0 14px; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); }
  .cartoes li + li { border-top: 1px solid var(--sv-linha); }
  .cartoes button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 62px; border: 0; background: transparent; text-align: left; cursor: pointer; padding: 8px 0; }
  .cn { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .cn strong { font-size: 15.5px; color: var(--sv-titulo); }
  .cn small { font-size: 13px; color: var(--sv-suave); }
  .mostrando { font-size: 14px; color: var(--sv-suave); }
  .pag-cel { display: flex; align-items: center; justify-content: space-between; gap: 10px; color: var(--sv-texto); font-size: 14px; }
</style>
