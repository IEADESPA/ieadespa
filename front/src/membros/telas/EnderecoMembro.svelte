<!-- O ENDEREÇO DO MEMBRO (rodada 33, r33Ficha, aprovada; o módulo Membros): "Marta Souza · endereço", o bairro conta para o mapa da área e da Geral.
     À esquerda, o endereço: o CEP ("o geral da cidade", quando é o 68515-000), o número, a rua e o bairro escolhido na lista de Parauapebas (a busca; "O bairro
     não está na lista: pedir à Geral"). À direita, "O alfinete da casa" (só a congregação vê): começa no meio do bairro e a secretaria arrasta até a casa
     (erro de uns 50 m não tem problema). "Salvar o endereço" grava o endereço e, se o alfinete andou, o lugar da casa (nessa ordem: o lugar vale para a casa
     nova). Abre pelo lápis do endereço na ficha e pelo mapa da Estrutura ("Escolher o bairro").
     PARA CONFERIR (diário F9): o complemento, a cidade e a UF ficam guardados e se abrem em "Complemento e cidade" (o desenho mostra só o CEP, o número, a
     rua e o bairro; as congregações de fora de Parauapebas escrevem o bairro, porque a lista é só de Parauapebas); quem não é da congregação (a área, a
     Geral) não vê o alfinete: só o endereço. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Campo from "../../comum/Campo.svelte";
  import Icone from "../../comum/Icone.svelte";
  import EscolhaBairro from "../../comum/EscolhaBairro.svelte";
  import DesenhoMapa from "../../comum/DesenhoMapa.svelte";
  import { pedir, qs, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { temLugar, type Lugar } from "../../comum/projecao";
  import { voltar } from "../estado.svelte";
  import type { CamposFicha, PaginaPessoas, PessoaLista } from "../tipos";

  interface Props { id: number; celular: boolean; onnome: (n: string) => void }
  let { id, celular, onnome }: Props = $props();

  interface Bairro { readonly bairroId: number; readonly nome: string; readonly rural?: boolean }
  interface Alfinete {
    readonly membro: { readonly lat: number | null; readonly lng: number | null; readonly origem: string };
    readonly bairro: { readonly bairroId: number; readonly nome: string; readonly lat: number | null; readonly lng: number | null } | null;
    readonly bairros: readonly { readonly bairroId: number; readonly nome: string; readonly lat: number; readonly lng: number }[];
  }
  const CIDADE = "Parauapebas", CEP_GERAL = "68515-000";
  const limpo = (t: string | null | undefined) => (t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

  let pessoa = $state<PessoaLista | null>(null);
  let valorLido = $state<string | null>(null);
  let pode = $state(true);
  let motivo = $state("");
  let bairros = $state<readonly Bairro[]>([]);
  let alfinete = $state<Alfinete | null>(null);
  let erro = $state("");
  let tentativa = $state(0);

  // o formulário
  let cep = $state(""), numero = $state(""), rua = $state(""), complemento = $state(""), cidade = $state(CIDADE), uf = $state("PA");
  let bairroId = $state<number | null>(null);
  let busca = $state("");
  /** o nome que vai como pedido à Geral (o bairro que não está na lista) */
  let pedido = $state<string | null>(null);
  let maisCampos = $state(false);
  let lugar = $state<Lugar | null>(null);
  let lugarDe = $state<Lugar | null>(null);
  let arrastou = $state(false);

  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    pessoa = null; erro = ""; alfinete = null;
    void (async () => {
      const [p, c, b, a] = await Promise.all([
        pedir<PaginaPessoas>("/pessoas" + qs({ pagina: 1, porPagina: 1, matricula: id }), { sinal: ctl.signal }),
        pedir<CamposFicha>(`/pessoas/${id}/ficha/campos`, { sinal: ctl.signal }),
        pedir<{ bairros: readonly Bairro[] }>("/estrutura-mapa/escolher", { sinal: ctl.signal }),
        pedir<Alfinete>(`/estrutura-mapa/membro/${id}`, { sinal: ctl.signal })
      ]);
      if (ctl.signal.aborted) return;
      if (!p.ok) { erro = p.mensagem; return; }
      const achada = p.dados.itens[0];
      if (!achada) { erro = "Matrícula não encontrada."; return; }
      const campo = c.ok ? c.dados.campos.find((x) => x.chave === "endereco") : undefined;
      valorLido = campo?.valor ?? null;
      pode = campo ? campo.pode : false;
      motivo = campo?.motivo ?? (c.ok ? "" : c.mensagem);
      // a lista dos bairros: a da Estrutura (com a zona rural); sem a permissão dela, a do cadastro (a mesma tabela), só a cidade da lista
      if (b.ok) bairros = b.dados.bairros;
      else {
        const v = await pedir<{ bairros: readonly (Bairro & { cidade: string })[] }>("/pessoas" + qs({ lista: "bairros" }), { sinal: ctl.signal });
        if (ctl.signal.aborted) return;
        bairros = v.ok ? v.dados.bairros.filter((x) => limpo(x.cidade) === limpo(CIDADE)) : [];
      }
      alfinete = a.ok ? a.dados : null;
      pessoa = achada;
      onnome(achada.nome);
      cep = achada.enderecoCep ?? ""; numero = achada.enderecoNumero ?? ""; rua = achada.enderecoLogradouro ?? ""; complemento = achada.enderecoComplemento ?? "";
      cidade = achada.enderecoCidade || CIDADE; uf = achada.enderecoUF || "PA";
      bairroId = achada.enderecoBairroId ?? null;
      busca = bairroId ? "" : achada.enderecoBairroTexto ?? "";
      maisCampos = !!complemento || limpo(cidade) !== limpo(CIDADE);
      const l = alfinete && temLugar(alfinete.membro) ? { lat: alfinete.membro.lat, lng: alfinete.membro.lng } : null;
      lugar = l; lugarDe = l; arrastou = false;
    })();
    return () => ctl.abort();
  });

  const hoje = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const naCidade = $derived(limpo(cidade) === limpo(CIDADE));
  const escolhido = $derived(bairros.find((b) => b.bairroId === bairroId) ?? null);
  const primeiroNome = $derived((pessoa?.nome ?? "").split(" ")[0] ?? "");
  // "a casa da Marta", "a casa do João" (r33Ficha); sem o sexo na ficha, "de"
  const daPessoa = $derived(`${pessoa?.sexo === "F" ? "da" : pessoa?.sexo === "M" ? "do" : "de"} ${primeiroNome}`);
  const nomeCurto = $derived((pessoa?.nome ?? "").split(" ").slice(0, 2).join(" "));
  const cepGeral = $derived(cep.replace(/\D/g, "") === CEP_GERAL.replace(/\D/g, ""));
  // trocar o bairro leva o alfinete ao meio do novo (se ninguém arrastou ainda)
  function escolher(b: Bairro) {
    bairroId = b.bairroId; pedido = null; busca = "";
    const meio = alfinete?.bairros.find((x) => x.bairroId === b.bairroId);
    if (meio && !arrastou) { lugar = { lat: meio.lat, lng: meio.lng }; lugarDe = lugar; }
  }
  function pedirAGeral(nome: string) { pedido = nome; bairroId = null; busca = nome; }
  const meioDoBairro = $derived.by<Lugar | null>(() => {
    const m = alfinete?.bairros.find((x) => x.bairroId === bairroId);
    return m ? { lat: m.lat, lng: m.lng } : null;
  });

  let gravando = $state(false);
  const mudouEndereco = $derived(!!pessoa && (cep !== (pessoa.enderecoCep ?? "") || numero !== (pessoa.enderecoNumero ?? "") || rua !== (pessoa.enderecoLogradouro ?? "")
    || complemento !== (pessoa.enderecoComplemento ?? "") || cidade !== (pessoa.enderecoCidade || CIDADE) || uf !== (pessoa.enderecoUF || "PA")
    || bairroId !== (pessoa.enderecoBairroId ?? null) || (!bairroId && busca.trim() !== (pessoa.enderecoBairroTexto ?? ""))));
  async function salvar() {
    if (!pessoa || gravando) return;
    gravando = true;
    try {
      if (mudouEndereco) {
        const bairroTexto = bairroId ? "" : busca.trim();
        const valor = { logradouro: rua.trim(), numero: numero.trim(), complemento: complemento.trim(), bairroId, bairroTexto, cidade: bairroId ? CIDADE : cidade.trim(), uf: bairroId ? "PA" : uf.trim(), cep: cep.trim() };
        const r = await pedir<{ valor?: string | null }>(`/pessoas/${id}/ficha/campo`, { metodo: "POST", corpo: { campo: "endereco", valor, valorLido } });
        if (!r.ok) { avisarFalha(r); return; }
        if (pedido && pessoa.congregacaoId) {
          const q = await pedir<{ jaPedido: boolean }>(`/estrutura-mapa/pedir-bairro/${pessoa.congregacaoId}`, { metodo: "POST", corpo: { nome: pedido } });
          if (!q.ok) avisarFalha(q);
        }
      }
      if (alfinete && lugar && arrastou) {
        const r = await pedir<{ sucesso: true }>(`/estrutura-mapa/ponto/${id}`, { metodo: "POST", corpo: { lat: Math.round(lugar.lat * 1e6) / 1e6, lng: Math.round(lugar.lng * 1e6) / 1e6 } });
        if (!r.ok) { avisarFalha(r); return; }
      }
      ponte().avisar(pedido ? `Endereço salvo. “${pedido}” foi pedido à Geral.` : "Endereço salvo.", "sucesso");
      voltar({ tela: "ficha", id, secao: "dados" });
    } finally {
      gravando = false;
    }
  }
</script>

{#snippet campos()}
  <div class="dupla">
    <Campo rotulo="CEP" valor={cep} oninput={(v) => (cep = v)} inputmode="numeric" maxlength={9} nota={cepGeral ? "o geral da cidade" : undefined} />
    <Campo rotulo="Número" valor={numero} oninput={(v) => (numero = v)} maxlength={20} />
  </div>
  <Campo rotulo="Rua" valor={rua} oninput={(v) => (rua = v)} maxlength={200} />
  {#if naCidade}
    <EscolhaBairro {bairros} valor={bairroId} {busca} {celular} onbuscar={(t) => { busca = t; if (pedido && t.trim() !== pedido) pedido = null; }} onescolher={escolher}
      onpedir={pessoa?.congregacaoId ? pedirAGeral : undefined} />
    {#if pedido}<p class="nota pedido"><Icone nome="ajudaQ" tam={15} traco={2} />“{pedido}” vai como pedido à Geral. Até ela pôr na lista, a ficha fica com o nome escrito.</p>{/if}
  {:else}
    <Campo rotulo="Bairro" valor={busca} oninput={(v) => (busca = v)} maxlength={150} dica={`a lista dos bairros é só de ${CIDADE}`} />
  {/if}
  {#if maisCampos}
    <Campo rotulo="Complemento" valor={complemento} oninput={(v) => (complemento = v)} opcional maxlength={100} />
    {#if !bairroId}
      <div class="dupla">
        <Campo rotulo="Cidade" valor={cidade} oninput={(v) => (cidade = v)} maxlength={150} />
        <Campo rotulo="UF" valor={uf} oninput={(v) => (uf = v.toUpperCase())} maxlength={2} />
      </div>
    {/if}
  {:else}
    <button type="button" class="link" onclick={() => (maisCampos = true)}>Complemento e cidade ›</button>
  {/if}
{/snippet}

{#snippet mapa(largura: number, altura: number)}
  {#if alfinete && lugar}
    <DesenhoMapa {largura} {altura} minimoKm={4} moldura={[lugar, ...(lugarDe ? [lugarDe] : [])]} rotulo={`O alfinete da casa de ${pessoa?.nome ?? ""}`}
      bairros={alfinete.bairros} area={meioDoBairro ? { ...meioDoBairro, km: 0.6 } : null}
      arrasto={{ lugar, de: arrastou ? lugarDe : null, rotulo: celular ? `a casa ${daPessoa}` : `solte onde é a casa ${daPessoa}`,
        rotuloLargura: Math.max(110, Math.round((celular ? 12 + primeiroNome.length : 22 + primeiroNome.length) * 6.6 + 18)) }}
      onmover={(l) => { lugar = l; arrastou = true; }} />
  {/if}
{/snippet}

{#snippet aviso()}
  {#if alfinete && lugar}
    <div class="alerta" role="note"><Icone nome="alerta" tam={17} traco={2} />
      <span>
        {#if alfinete.membro.origem === "CASA" && !arrastou}O alfinete está na casa {daPessoa}, onde a secretaria soltou. A casa mudou? Arraste de novo.
        {:else if celular}{cepGeral ? "O CEP é o geral da cidade: o alfinete começou no meio do bairro. " : "O alfinete começou no meio do bairro. "}Arraste até a casa.
        {:else}{#if cepGeral}<strong>O CEP é o geral da cidade</strong>, que não diz a rua. Por isso o alfinete{:else}O alfinete{/if} começou no meio do bairro{escolhido ? ` ${escolhido.nome}` : ""}. Arraste até a casa {daPessoa}: erro de uns 50 m não tem problema.{/if}
      </span>
    </div>
  {:else if alfinete && !lugar}
    <p class="nota">O alfinete aparece quando o bairro escolhido tem o meio marcado no mapa (a Geral marca em “Bairros da cidade”).</p>
  {/if}
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !pessoa}
  <Estado tipo="carregando" linhas={5} />
{:else if !pode}
  <Estado tipo="vazio" texto={motivo || "Você não muda o endereço desta ficha."} />
{:else}
  <div class="endereco" class:celular>
    {#if !celular}<Cabecalho titulo={`${nomeCurto} · endereço`} sub={`ficha do membro · o bairro conta para o mapa da área e da Geral · ${hoje}`}>
      {#snippet acoes()}
        <Botao tipo="linha" icone="voltar" desligado={gravando} onclick={() => voltar({ tela: "ficha", id, secao: "dados" })}>Cancelar</Botao>
        <Botao tipo="ouro" icone="check" ocupado={gravando} desligado={!mudouEndereco && !arrastou} onclick={() => void salvar()}>Salvar o endereço</Botao>
      {/snippet}
    </Cabecalho>{/if}
    <!-- os campos ficam num lugar só, nos dois desenhos: trocar de desenho não os monta de novo (#319) -->
    <div class={celular ? "solto" : "dois"} class:so-um={!alfinete}>
      <Cartao titulo="Endereço" solto={celular}>
        {#snippet direita()}<span class="etiq ouro">editando</span>{/snippet}
        <div class={celular ? "solto" : "pilha"}>{@render campos()}</div>
      </Cartao>
      {#if celular}
        {@render mapa(362, 150)}
        {@render aviso()}
        <Botao tipo="ouro" icone="check" tam="grande" largo ocupado={gravando} desligado={!mudouEndereco && !arrastou} onclick={() => void salvar()}>Salvar o endereço</Botao>
      {:else if alfinete}
        <Cartao titulo="O alfinete da casa">
          {#snippet direita()}<span class="etiq azul">só a congregação vê</span>{/snippet}
          {@render mapa(432, 330)}
          {@render aviso()}
        </Cartao>
      {/if}
    </div>
  </div>
{/if}

<style>
  .endereco { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .solto { display: contents; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr); gap: 14px; align-items: start; }
  .dois.so-um { grid-template-columns: minmax(0, 560px); }
  @media (max-width: 900px) { .dois { grid-template-columns: minmax(0, 1fr); } }
  .pilha { display: flex; flex-direction: column; gap: 10px; padding-top: 4px; }
  .dupla { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 0.7fr); gap: 10px; }
  .etiq { display: inline-flex; align-items: center; height: 24px; padding: 0 9px; border-radius: 12px; font-size: 12px; font-weight: 700; white-space: nowrap; flex: none; }
  .ouro { background: #FFF4D1; color: #8A5A00; }
  .azul { background: #E3ECFD; color: #1D4ED8; }
  .alerta { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: #FFF8E1; border: 1px solid #F2D27A; font-size: 13px; line-height: 1.4; color: var(--sv-texto); }
  .alerta :global(svg) { flex: none; color: #7A5800; }
  .alerta strong { color: var(--sv-titulo); }
  .nota { margin: 0; font-size: 12px; color: var(--sv-suave); line-height: 1.4; }
  .pedido { display: flex; gap: 6px; align-items: flex-start; }
  .link { font: inherit; align-self: flex-start; font-size: 12.5px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; padding: 4px 0; cursor: pointer; }
  .link:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 6px; }
</style>
