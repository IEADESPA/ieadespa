<!-- Os comprovantes dos departamentos (#194; r39-dinheiro): a Tesouraria Geral confere no extrato a parte da Geral e o que ficou no local, na conta da igreja.
     Bate com a conta do relatório: lança sozinho no centro de custo. Não bate: nada entra, e a congregação é avisada com o motivo. À esquerda, a fila;
     à direita, o comprovante aberto. Os lançados do mês, com quem conferiu; tocar na entrada mostra a conta, a foto e o estorno. -->
<script lang="ts">
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { avisarFalha } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import Abas from "../../departamentos/partes/Abas.svelte";
  import Dialogo from "../../departamentos/partes/Dialogo.svelte";
  import Etiqueta from "../../departamentos/partes/Etiqueta.svelte";
  import Fatos from "../../departamentos/partes/Fatos.svelte";
  import Motivo from "../../departamentos/partes/Motivo.svelte";
  import Numeros from "../../departamentos/partes/Numeros.svelte";
  import Sigla from "../../departamentos/partes/Sigla.svelte";
  import { centavos, diaDaSemana, mesesParaEscolher, quando } from "../../departamentos/relatorio";
  import { barra, soVeOFinanceiro } from "../estado.svelte";
  import { emReais } from "../lancamentos";
  import FotoDoComprovante from "../partes/FotoDoComprovante.svelte";
  import { avisoDoNaoBate, chaveDa, conferir, contaTexto, daAba, enviadoTexto, esperam, estornar, lancamento, lerComprovantes, linhasLancadas, naoBate, numerosDoMes, subDaLinha, tituloDaParte,
    type Aba, type Comprovantes, type Lancado, type Parte } from "../comprovantesDeptos";

  let { celular }: { celular: boolean } = $props();
  const soVe = soVeOFinanceiro();
  let d = $state.raw<Comprovantes | null>(null), erro = $state(""), mes = $state(""), departamento = $state<number | null>(null);
  let aba = $state<Aba>("conferir"), aberta = $state(""), gravando = $state(false);
  // o "não bate" que se escreve: a foto, o valor visto e o motivo
  let marcando = $state(false), foto = $state(0), visto = $state(""), motivo = $state(""), tentou = $state(false);
  let lancado = $state.raw<Lancado | null>(null), estornando = $state(false), quantos = $state(40);

  const partes = $derived(d ? daAba(d, aba, departamento) : []);
  const p = $derived(partes.find((x) => chaveDa(x) === aberta) ?? partes[0] ?? null);
  const abas = $derived(d ? ([["conferir", celular ? "Conferir" : "Para conferir"], ["nao-bate", "Não bate"], ["lancados", "Lançados"]] as const).map(([chave, rotulo]) => ({ chave, rotulo,
    n: chave === "lancados" ? linhasLancadas(d as Comprovantes, departamento).length : daAba(d as Comprovantes, chave, departamento).length })) : []);
  const linhas = $derived(d ? linhasLancadas(d, departamento) : []);
  const oitos = $derived([...new Map([...(d?.fila ?? []), ...(d?.lancados ?? [])].map((x) => [x.departamento.id, x.departamento])).values()].sort((a, b) => a.id - b.id));

  $effect(() => { barra.tituloCelular = "Comprovantes"; return () => { barra.tituloCelular = null; }; });

  let vez = 0;
  async function ler(): Promise<void> {
    const meu = ++vez;
    erro = "";
    const r = await lerComprovantes(mes);
    if (meu !== vez) return;
    if (!r.ok) { erro = r.mensagem || "Não deu para ler os comprovantes agora."; avisarFalha(r); return; }
    d = r.dados; mes = r.dados.mes;
  }
  void ler();

  function limpar() { marcando = false; visto = ""; motivo = ""; tentou = false; }
  function abrir(x: Parte) { aberta = chaveDa(x); limpar(); if (celular) document.querySelector(".conteudo")?.scrollTo({ top: 0 }); }
  function trocarAba(a: Aba) { aba = a; aberta = ""; quantos = 40; limpar(); }
  function marcar(x: Parte) { foto = esperam(x)[0]?.id ?? 0; marcando = true; }

  async function mandar(oQue: () => ReturnType<typeof conferir>): Promise<void> {
    if (gravando) return;
    gravando = true;
    const r = await oQue();
    gravando = false;
    if (r.ok) { ponte().avisar(r.dados.mensagem); aberta = ""; lancado = null; limpar(); } else avisarFalha(r);
    // também na recusa: outra pessoa pode ter conferido antes
    if (r.ok || !r.cancelado) await ler();
  }
  const vistoCerto = $derived(visto.trim() !== "" && centavos(visto) !== null);
  function devolver() { tentou = true; if (vistoCerto && motivo.trim()) void mandar(() => naoBate(foto, visto, motivo.trim())); }
  function estornarEste() { tentou = true; const x = lancado; if (x && motivo.trim()) void mandar(() => estornar(x.id, motivo.trim())); }
  function fecharLancado() { lancado = null; estornando = false; limpar(); }
</script>

{#snippet escolhas()}{@render oMes()}{@render osOito()}{/snippet}
{#snippet oMes()}
  <Escolha rotulo="O mês" icone="calendario" valor={mes} opcoes={mesesParaEscolher(d?.hoje ?? "").map((m) => ({ valor: m, rotulo: `${mesLongo(m).charAt(0).toUpperCase()}${mesLongo(m).slice(1)} de ${m.slice(0, 4)}` }))} onescolher={(m) => { if (m) { mes = m; aberta = ""; void ler(); } }} />
{/snippet}
{#snippet osOito()}
  <Escolha rotulo="Os 8 · a Igreja toda" icone="mapa" limpavel valor={departamento} opcoes={oitos.map((x) => ({ valor: x.id, rotulo: x.sigla }))} onescolher={(v) => { departamento = v; aberta = ""; limpar(); }} />
{/snippet}

{#snippet lista(titulo: string, itens: readonly Parte[])}
  <Cartao {titulo}>
    {#snippet direita()}<Etiqueta tom="azul">{itens.length}</Etiqueta>{/snippet}
    <ul class="fila">
      {#each itens.slice(0, quantos) as x (chaveDa(x))}
        <li><button type="button" class:sel={!celular && x === p} aria-current={!celular && x === p ? "true" : undefined} onclick={() => abrir(x)}>
          <Sigla sigla={x.departamento.sigla} tam={32} />
          <span class="tx"><strong>{x.departamento.sigla} · {x.congregacao.nome}</strong><small>{subDaLinha(x, mes)}</small></span><b>{emReais(x.parte)}</b>
        </button></li>
      {/each}
    </ul>
    {#if itens.length > quantos}<div><Botao tipo="texto" onclick={() => (quantos += 60)}>Ver mais {itens.length - quantos}</Botao></div>{/if}
  </Cartao>
{/snippet}

{#snippet asFotos(x: Parte)}
  {#each x.comprovantes as k (k.id)}
    <FotoDoComprovante id={k.id} nome={k.arquivo} nota={x.comprovantes.length < 2 ? "" : k.situacao === "CONFERIDO" ? `${emReais(k.valor)}, já lançado` : `nesta foto, ${emReais(k.esperado)}`} />
  {/each}
{/snippet}

{#snippet oAberto(x: Parte)}
  {@const ruim = x.comprovantes.find((k) => k.situacao === "NAO_BATE")}
  {@const vai = lancamento(x)}
  <Cartao titulo={tituloDaParte(x, celular)}>
    {#snippet direita()}{#if ruim || marcando}<Etiqueta tom="verm">não bate</Etiqueta>{:else}<Etiqueta tom="ouro">para conferir</Etiqueta>{/if}{/snippet}
    <div class="corpo">
      {@render asFotos(x)}
      {#if ruim}
        <Fatos linhas={[["A conta do relatório", contaTexto(x)], ["O comprovante", `${emReais(ruim.valorVisto)}, na foto de ${quando(ruim.enviadoEm).slice(0, 5)}`], ["O que não bateu", ruim.motivo ?? ""], ["Marcado", `${quando(ruim.conferidoEm).slice(0, 5)}, por ${ruim.conferidoPor ?? "Tesouraria Geral"}`]]} />
        <Aviso tom="alerta"><strong>Nada é lançado até bater.</strong> A congregação já foi avisada. Assim que ela corrigir ou mandar a foto certa, volta para “{celular ? "Conferir" : "Para conferir"}”.</Aviso>
      {:else if marcando}
        <Fatos linhas={[["A conta do relatório", contaTexto(x)]]} />
        {#if esperam(x).length > 1}<div class="campo"><span class="lb">Qual das fotos</span><Escolha rotulo="Qual das fotos" valor={foto} opcoes={esperam(x).map((k) => ({ valor: k.id, rotulo: `a de ${quando(k.enviadoEm).slice(0, 5)}, de ${emReais(k.esperado)}` }))} onescolher={(v) => { if (v) foto = v; }} /></div>{/if}
        <div class="campo"><label for="cd-visto">O valor no comprovante<span aria-hidden="true">*</span></label>
          <input id="cd-visto" inputmode="decimal" autocomplete="off" placeholder="70,00" required value={visto} aria-invalid={tentou && !vistoCerto} oninput={(e) => (visto = e.currentTarget.value)} /></div>
        <Motivo rotulo="O que não bateu" valor={motivo} oninput={(v) => (motivo = v)} />
        {#if tentou && (!vistoCerto || !motivo.trim())}<p class="falta" role="alert">{!vistoCerto ? "Diga o valor que está na foto (0,00, se não é um comprovante)." : "Escreva o que não bateu."}</p>{/if}
        <Aviso tom="alerta"><strong>Nada é lançado até bater.</strong> {avisoDoNaoBate(x, d?.hoje ?? "")}</Aviso>
        <div class="botoes"><Botao desligado={gravando} onclick={limpar}>Voltar</Botao><button type="button" class="ruim" disabled={gravando} aria-busy={gravando} onclick={devolver}><Icone nome="alerta" tam={18} traco={2} />Não bate: avisar e devolver</button></div>
      {:else}
        <Fatos linhas={[["A conta do relatório", contaTexto(x)], ["Enviado", enviadoTexto(x)]]} />
        <div class="lanca"><span class="rot">Conferido, lança sozinho</span><span class="oq">Entrada no centro de custo <strong>{vai.centro}</strong> · {vai.resto}</span><strong class="mais">+ {emReais(vai.valor)}</strong></div>
        {#if !soVe}<div class="botoes"><span class="largo"><Botao tipo="ouro" icone="check" largo ocupado={gravando} onclick={() => { const k = esperam(x)[0]; if (k) void mandar(() => conferir(k.id)); }}>{celular ? "Conferido: lançar" : "Conferido no extrato: lançar"}</Botao></span>
          <button type="button" class="ruim" disabled={gravando} onclick={() => marcar(x)}><Icone nome="alerta" tam={18} traco={2} />Não bate</button></div>{/if}
      {/if}
    </div>
  </Cartao>
{/snippet}

{#snippet osLancados()}
  {@const numeros = numerosDoMes(d as Comprovantes, departamento)}
  <Numeros itens={celular ? [{ ...numeros[1]!, nota: `${linhas.length} ${linhas.length === 1 ? "comprovante" : "comprovantes"}` }, numeros[2]!] : numeros} {celular} />
  {#if celular}<div class="escolhas">{@render escolhas()}</div>{/if}
  {#if !linhas.length}<Aviso>Nada lançado de {mesLongo(mes)} ainda. O que se confere no extrato aparece aqui.</Aviso>
  {:else if celular}
    <Cartao><ul class="fila">{#each linhas.slice(0, quantos) as x (x.id)}<li><button type="button" onclick={() => (lancado = x)}><span class="tx"><strong>{x.centro}</strong><small>{x.quando} · {x.deOnde}</small></span><b class="mais">+ {emReais(x.valor)}</b></button></li>{/each}</ul></Cartao>
  {:else}
    <div class="quadro"><table>
      <thead><tr><th scope="col">Quando</th><th scope="col">Centro de custo</th><th scope="col">De onde</th><th scope="col">Valor</th><th scope="col">Quem conferiu</th></tr></thead>
      <tbody>{#each linhas.slice(0, quantos) as x (x.id)}<tr><th scope="row">{x.quando}</th><td><button type="button" onclick={() => (lancado = x)}>{x.centro}</button></td><td>{x.deOnde}</td><td class="mais">+ {emReais(x.valor)}</td><td>{x.quem}</td></tr>{/each}</tbody>
    </table></div>
  {/if}
  {#if linhas.length > quantos}<div><Botao tipo="texto" onclick={() => (quantos += 60)}>Ver mais {linhas.length - quantos}</Botao></div>{/if}
  <Aviso>Cada entrada leva à conta do relatório e ao comprovante de onde veio: toque nela. O que fica no local, na conta da igreja, também é conferido aqui antes de entrar no saldo do departamento na congregação.</Aviso>
{/snippet}

<div class="cd" class:celular>
  {#if erro && !d}<Estado tipo="erro" texto={erro} ontentar={() => void ler()} />
  {:else if !d}<Estado tipo="carregando" linhas={5} />
  {:else}
    {#if !celular}
      <Cabecalho titulo="Comprovantes dos departamentos · {mesLongo(mes)}" sub="a da Geral e a do local, na conta da igreja: confira assim que chega · hoje, {diaDaSemana(d.hoje)}/{d.hoje.slice(0, 4)}">{#snippet acoes()}{@render osOito()}{/snippet}</Cabecalho>
      <div class="barra"><nav class="abas" aria-label="As partes dos comprovantes">{#each abas as a (a.chave)}<button type="button" aria-current={a.chave === aba ? "page" : undefined} onclick={() => trocarAba(a.chave)}>{a.rotulo}<span class="n">{a.n}</span></button>{/each}</nav>{@render oMes()}</div>
    {:else}<Abas itens={abas.map((a) => ({ chave: a.chave, rotulo: `${a.rotulo} ${a.n}` }))} ativa={aba} onescolher={trocarAba} rotulo="As partes dos comprovantes" />{/if}
    {#if aba === "lancados"}{@render osLancados()}
    {:else if !p}<Aviso tom="ok"><strong>{aba === "conferir" ? "Nenhum comprovante espera a conferência." : "Tudo bateu."}</strong> {aba === "conferir" ? "O comprovante chega aqui assim que a congregação envia o relatório." : "O que não bate com a conta do relatório fica aqui até a congregação acertar."}</Aviso>{#if celular}<div class="escolhas">{@render escolhas()}</div>{/if}
    {:else if celular}
      {#key chaveDa(p)}{@render oAberto(p)}{/key}
      {#if partes.length > 1}{@render lista("Os outros", partes.filter((x) => x !== p))}{/if}
      <div class="escolhas">{@render escolhas()}</div>
    {:else}<div class="duas">{@render lista(`Os comprovantes de ${mesLongo(mes)}`, partes)}{#key chaveDa(p)}{@render oAberto(p)}{/key}</div>{/if}
    {#if lancado}
      {@const x = lancado}
      <Dialogo titulo={tituloDaParte(x.parte, false)} onfechar={fecharLancado}>
        <FotoDoComprovante id={x.id} nome={x.foto.arquivo} />
        <Fatos linhas={[["A entrada", `${emReais(x.valor)} em ${x.quando}, em ${x.centro}`], ["A conta do relatório", contaTexto(x.parte)], ["Enviado", enviadoTexto(x.parte)], ["Conferido", `por ${x.quem}`]]} />
        {#if estornando}<Motivo rotulo="O motivo do estorno" valor={motivo} oninput={(v) => (motivo = v)} />
          {#if tentou && !motivo.trim()}<p class="falta" role="alert">Escreva o motivo do estorno.</p>{/if}
          <p class="nota">Nada se apaga: o estorno entra hoje no livro do centro de custo, com o motivo, e o comprovante volta para a conferência.</p>{/if}
        {#snippet botoes()}<Botao onclick={() => (estornando ? (estornando = false, limpar()) : fecharLancado())}>{estornando ? "Voltar" : "Fechar"}</Botao>
          {#if !soVe}<button type="button" class="ruim" disabled={gravando} aria-busy={gravando} onclick={() => (estornando ? estornarEste() : (estornando = true))}>{estornando ? "Estornar com o motivo" : "Estornar"}</button>{/if}{/snippet}
      </Dialogo>
    {/if}
  {/if}
</div>

<style>
  /* as peças dos Departamentos (etiqueta, marca dos 8) trazem as cores deles; o resto é do Financeiro */
  .cd { display: flex; flex-direction: column; gap: 14px; --dep-azul: #1D4ED8; --dep-azul-fundo: #E3ECFD; --dep-verde: #0F766E; --dep-verde-fundo: #DDF3EF; --dep-marca: #BE185D; --dep-marca-fundo: #FCE7F3; }
  :global(html[data-tema="escuro"]) .cd { --dep-azul: #93B4F8; --dep-azul-fundo: #1E3A6E; --dep-verde: #5EEAD4; --dep-verde-fundo: #0F3D3A; --dep-marca: #F9A8D4; --dep-marca-fundo: #4A1530; }
  .celular { gap: 10px; }
  .barra { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--sv-borda); }
  .abas { display: flex; align-self: flex-end; }
  .abas button { border: 0; background: transparent; min-height: 40px; padding: 0 14px 6px; font-size: 14.5px; font-weight: 600; color: var(--sv-suave); cursor: pointer; display: inline-flex; align-items: center; gap: 7px; }
  .abas .n { min-width: 20px; padding: 1px 6px; border-radius: 10px; border: 1px solid var(--sv-borda); font-size: 12px; font-weight: 700; color: var(--sv-titulo); }
  .abas [aria-current] { font-weight: 700; color: var(--sv-titulo); box-shadow: inset 0 -3px 0 var(--sv-mod); }
  .abas [aria-current] .n { background: var(--sv-ouro); border-color: var(--sv-ouro); color: var(--sv-ouro-texto); }
  .duas { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); gap: 14px; align-items: start; }
  .escolhas { display: flex; flex-wrap: wrap; gap: 8px; }
  .fila { list-style: none; margin: 0 -16px; padding: 0; }
  .fila li + li { border-top: 1px solid var(--sv-linha); }
  .fila button { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 47px; padding: 6px 16px 6px 13px; border: 0; border-left: 3px solid transparent; background: transparent; text-align: left; cursor: pointer; }
  .fila button:hover { background: var(--sv-campo); }
  .fila .sel, .fila .sel:hover { background: var(--sv-alerta-fundo); border-left-color: var(--sv-ouro); }
  .tx { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .tx strong { font-size: 13.5px; font-weight: 600; color: var(--sv-titulo); overflow-wrap: anywhere; }
  .tx small { font-size: 12px; color: var(--sv-suave); }
  .fila b { flex: none; font-size: 13.5px; font-weight: 700; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .corpo { display: flex; flex-direction: column; gap: 10px; }
  .lanca { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: center; padding: 10px 12px; border: 1px dashed var(--sv-campo-borda); border-radius: 12px; font-size: 13px; color: var(--sv-texto); line-height: 1.4; }
  .lanca .rot { grid-column: 1 / -1; font-size: 12.5px; font-weight: 800; letter-spacing: .02em; text-transform: uppercase; color: var(--sv-suave); }
  .lanca strong { color: var(--sv-titulo); }
  .mais, .lanca .mais, .fila .mais { color: var(--sv-ok); font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .botoes { display: flex; gap: 10px; }
  .largo { flex: 1.8; min-width: 0; display: flex; }
  .largo > :global(.b) { flex: 1; }
  .ruim { display: inline-flex; align-items: center; justify-content: center; gap: 8px; flex: 1; min-height: 44px; padding: 0 16px; border: 1px solid var(--sv-atr); border-radius: 12px; background: transparent; color: var(--sv-atr); font-size: 14.5px; font-weight: 700; line-height: 1.2; cursor: pointer; }
  .ruim:hover:not(:disabled) { background: var(--sv-atr-fundo); }
  .ruim:disabled { opacity: .55; cursor: default; }
  .campo { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
  label, .lb { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  label span { color: var(--sv-atr); }
  input { width: 100%; height: 42px; border: 1px solid var(--sv-campo-borda); border-radius: 8px; background: var(--sv-campo); padding: 0 11px; font: inherit; font-size: 13.5px; color: var(--sv-titulo); }
  input:focus { outline: none; border-color: var(--sv-ouro); box-shadow: inset 0 0 0 1px var(--sv-ouro); }
  input[aria-invalid="true"] { border-color: var(--sv-atr); }
  .falta { font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  .nota { font-size: 13px; color: var(--sv-suave); line-height: 1.45; }
  .quadro { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: var(--sv-raio); overflow: hidden; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; color: var(--sv-texto); }
  th, td { padding: 8px 14px; height: 38px; text-align: left; }
  thead th { font-size: 12.5px; font-weight: 700; color: var(--sv-suave); background: var(--sv-fundo); }
  tbody tr { border-top: 1px solid var(--sv-linha); }
  tbody th { font-weight: 700; color: var(--sv-titulo); }
  td button { border: 0; background: transparent; padding: 0; min-height: 24px; font-weight: 600; color: var(--sv-link); cursor: pointer; text-align: left; }
  @media (max-width: 640px) { input { font-size: 16px; } .ruim { padding: 0 10px; } }
</style>
