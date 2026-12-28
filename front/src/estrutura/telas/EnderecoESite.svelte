<!-- A ABA "ENDEREÇO E SITE" DA FICHA (rodada 37, r37Endereco, aprovada em 08/12/2026). À esquerda, "Endereço e contato": o endereço (a rua e o
     número), o bairro da LISTA de Parauapebas (a mesma da ficha do membro; "Não achei o bairro: pedir à Geral"), o CEP (o geral da cidade não diz a
     rua), o telefone da secretaria, a cidade e o estado (vêm do bairro da lista: só para ler), "O lugar no mapa" e "Guardar". À direita, como o site
     mostra, a nota, quem muda (a congregação: a nota; a área, na congregação sem dirigente: o aviso) e, para a Geral, "Quem mudou o endereço".
     A observação dele (08/12): NÃO há alfinete da igreja. O lugar é o LINK do Google Maps, e só a Secretaria Geral põe ou muda; a congregação e a área
     só veem e abrem. O lugar (para o site achar a congregação mais perto) sai do link, no servidor, quando a Geral guarda.
     #222 (decisão dele, 22/12/2026): o endereço vai ao site, então SÓ A GERAL guarda. A congregação e a área mudam os mesmos campos, escrevem o porquê e
     mandam o PEDIDO, como nos cultos (PedirMudanca.svelte); a ficha e o site ficam com o de hoje até a Geral aceitar, em "Pedidos de mudança".
     #233: aceito um endereço novo, a Geral cai aqui (`conferirMapa`), com o aviso para conferir o lugar no mapa, que não muda junto. -->
<script lang="ts">
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Estado from "../../comum/Estado.svelte";
  import EscolhaBairro from "../../comum/EscolhaBairro.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import SiteVista from "../partes/SiteVista.svelte";
  import Etiq from "../partes/Etiq.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import HojeEPedido from "../partes/HojeEPedido.svelte";
  import Mais from "../partes/Mais.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { inicio, ir } from "../estado.svelte";
  import { DIAS_MIN, horaBr, dataBr, type EnderecoNoPedido } from "../agenda";
  import type { BairroParaEscolher } from "../mapa";
  import type { FichaCongregacao } from "../tipos";

  interface FormEndereco {
    readonly endereco: string | null; readonly bairroId: number | null; readonly bairro: string | null; readonly cidade: string | null; readonly estado: string | null;
    readonly cep: string | null; readonly telefone: string | null; readonly mapsUrl: string | null; readonly temLugar: boolean; readonly podeMudarLink: boolean;
    readonly quemMudou?: readonly { readonly quando: string; readonly quem: string; readonly oQue: string }[];
    readonly pedido: (EnderecoNoPedido & { readonly id: number; readonly motivo: string; readonly pedidoPor: string | null; readonly pedidoEm: string | null }) | null;
    readonly recusa: { readonly motivo: string; readonly em: string | null } | null;
  }
  interface Props { ficha: FichaCongregacao; conferirMapa: boolean; celular: boolean; onguardado: () => void }
  let { ficha, conferirMapa, celular, onguardado }: Props = $props();

  const c = $derived(ficha.congregacao);
  const nivel = $derived(inicio.dados?.nivel ?? "local");
  const CIDADE = "Parauapebas", UF = "PA";

  let form = $state<FormEndereco | null>(null);
  let bairros = $state<readonly BairroParaEscolher[]>([]);
  let erro = $state("");
  let tentativa = $state(0);
  let endereco = $state("");
  let bairroId = $state<number | null>(null);
  let busca = $state("");
  let lista = $state(false);
  let cep = $state("");
  let telefone = $state("");
  let link = $state("");
  let mudandoLink = $state(false);
  let motivo = $state("");
  let conferido = $state(false);   // guardou depois do aviso do mapa: ele não volta
  // o servidor diz quem é a Geral (a mesma conta que recusa a gravação dos outros)
  const geral = $derived(!!form?.podeMudarLink);
  $effect(() => {
    const id = c.id;
    void tentativa;
    const ctl = new AbortController();
    form = null; erro = "";
    void (async () => {
      const [f, b] = await Promise.all([
        pedir<FormEndereco>(`/estrutura-agenda/endereco/${id}`, { sinal: ctl.signal }),
        pedir<{ bairros: readonly BairroParaEscolher[] }>("/estrutura-mapa/escolher", { sinal: ctl.signal })
      ]);
      if (ctl.signal.aborted) return;
      if (!f.ok) { erro = f.mensagem; avisarFalha(f); return; }
      form = f.dados;
      bairros = b.ok ? b.dados.bairros : [];
      endereco = f.dados.endereco ?? ""; bairroId = f.dados.bairroId; busca = ""; lista = false; cep = f.dados.cep ?? ""; telefone = f.dados.telefone ?? "";
      link = f.dados.mapsUrl ?? ""; mudandoLink = false; erroCep = ""; motivo = "";
    })();
    return () => ctl.abort();
  });

  const escolhido = $derived(bairros.find((b) => b.bairroId === bairroId) ?? null);
  const nomeDoBairro = $derived(escolhido?.nome ?? (bairroId === null ? "" : form?.bairro ?? ""));
  const mudou = $derived(!!form && (endereco.trim() !== (form.endereco ?? "") || bairroId !== form.bairroId || cep.trim() !== (form.cep ?? "")
    || telefone.trim() !== (form.telefone ?? "") || (mudandoLink && link.trim() !== (form.mapsUrl ?? ""))));
  const editando = $derived(mudou || lista);
  // a área e a Geral cuidam da ficha da congregação sem dirigente (r37: o aviso da área)
  const areaCuida = $derived(nivel === "area" && ficha.diretoria.linhas.some((l) => l.rotulo === "Dirigente" && l.vago));

  function escolher(b: { readonly bairroId: number }) { bairroId = b.bairroId; busca = ""; lista = false; }
  // o bairro que não está na lista: o pedido vai à Geral agora (o bairro é obrigatório; quando ela puser na lista, escolhe-se aqui)
  async function pedirAGeral(nome: string) {
    const r = await pedir<{ jaPedido: boolean }>(`/estrutura-mapa/pedir-bairro/${c.id}`, { metodo: "POST", corpo: { nome } });
    if (!r.ok) { avisarFalha(r); return; }
    ponte().avisar(r.dados.jaPedido ? `“${nome}” já foi pedido à Geral. Quando ela puser na lista, escolha aqui.` : `“${nome}” foi pedido à Geral. Quando ela puser na lista, escolha aqui.`, "sucesso");
  }

  let erroCep = $state("");
  const conferirCep = () => {
    const d = cep.replace(/\D/g, "");
    erroCep = cep.trim() && (d.length !== 8 || !/^\d{5}-?\d{3}$/.test(cep.trim())) ? "O CEP tem 8 números" : "";
  };

  let gravando = $state(false);
  let falha = $state("");
  async function guardar() {
    if (gravando || !form) return;
    conferirCep();
    if (!endereco.trim()) { falha = "Escreva o endereço: a rua e o número."; return; }
    if (bairroId === null) { falha = "Escolha o bairro da lista."; lista = true; return; }
    if (erroCep) { falha = ""; return; }
    if (geral && mudandoLink && !link.trim()) { falha = "Cole o link do Google Maps da igreja."; return; }
    if (!geral && !motivo.trim()) { falha = "Escreva o por quê: a Geral lê."; return; }
    falha = "";
    gravando = true;
    // o link só vai quando a Geral o muda; fora da Geral, o que vai é o pedido, com o porquê e a ficha que estava na tela (se ela mudou enquanto isso, 409)
    const foiGeral = geral;
    const corpo = { endereco: endereco.trim(), bairroId, cep: cep.trim(), telefone: telefone.trim(),
      ...(!foiGeral ? { motivo: motivo.trim(), visto: { endereco: form.endereco, bairroId: form.bairroId, bairro: form.bairro, cep: form.cep, telefone: form.telefone } } : mudandoLink ? { mapsUrl: link.trim() } : {}) };
    const r = await pedir(`/estrutura-agenda/${foiGeral ? "endereco" : "pedir-endereco"}/${c.id}`, { metodo: "POST", corpo });
    gravando = false;
    // 409: outra pessoa da congregação já mandou, ou a Geral mudou a ficha; a tela abre de novo com o de agora
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); if (r.status === 409) tentativa += 1; return; }
    ponte().avisar(foiGeral ? `Guardado. O site de ${c.nome} muda sozinho.` : "Pedido mandado. A Secretaria Geral responde, e você vê aqui.", "sucesso");
    tentativa += 1;
    if (foiGeral) { conferido = true; onguardado(); }
  }

  // fora da Geral, o site continua com o de hoje até ela aceitar: a prévia mostra o de hoje
  const noSite = $derived(geral || !form ? { endereco: endereco.trim(), bairro: nomeDoBairro, cep: cep.trim(), telefone: telefone.trim() }
    : { endereco: form.endereco ?? "", bairro: form.bairro ?? "", cep: form.cep ?? "", telefone: form.telefone ?? "" });
  // como o site mostra (na Geral, o que está no formulário): o nome, o endereço, a cidade, o CEP e o telefone; no computador, também os cultos e os pontos de culto
  // (o ponto sem o endereço da casa)
  const pontosDoSite = $derived(ficha.pontos.map((p) => [p.bairro ?? p.nome, p.diaSemana === null ? "" : DIAS_MIN[p.diaSemana], p.hora ? `às ${horaBr(p.hora)}` : ""]
    .filter(Boolean).join(", ")).join(" · "));
  const textoDoSite = $derived([
    `Congregação ${c.nome}`,
    [noSite.endereco, noSite.bairro ? `bairro ${noSite.bairro}` : ""].filter(Boolean).join(" · "),
    [`${CIDADE} - ${UF}`, noSite.cep, noSite.telefone].filter(Boolean).join(" · "),
    // o texto da agenda já traz a linha dos pontos de culto (a mesma do site); só o texto antigo, sem a agenda, precisa dela aqui (não repetir)
    ...(celular ? [] : [c.horariosTexto ?? "", pontosDoSite && !/(^|\n)Pontos de culto:/.test(c.horariosTexto ?? "") ? `Pontos de culto: ${pontosDoSite}` : ""])
  ].filter(Boolean).join("\n"));
  const quemMuda = $derived(`Pedem a mudança: o dirigente e a secretaria de ${c.nome} e ${c.area ? `o pastor da ${c.area.nome}` : "o pastor da área"}. Quem muda é a Secretaria Geral.`);
</script>

{#snippet bairroCampo()}
  {#if lista}
    <EscolhaBairro {bairros} valor={bairroId} {busca} {celular} rotulo="Bairro*" nota="da lista de Parauapebas" id="en-bairro" maximo={celular ? 3 : 4}
      onbuscar={(t) => (busca = t)} onescolher={escolher} onpedir={nivel === "geral" ? undefined : (n) => void pedirAGeral(n)} textoPedir="Não achei o bairro: pedir à Geral" />
  {:else}
    <CampoCaixa rotulo="Bairro" obrig nota="da lista" icone="casas">
      <button type="button" class="abre" aria-haspopup="listbox" aria-expanded="false" onclick={() => (lista = true)}>
        <span class:vazio={!nomeDoBairro}>{nomeDoBairro || "Escolha na lista"}</span><Icone nome="setaBaixo" tam={14} traco={2} />
      </button>
    </CampoCaixa>
  {/if}
{/snippet}

{#snippet cepCampo()}
  <CampoCaixa rotulo="CEP" para="en-cep" erro={erroCep || undefined} dica={celular ? undefined : "o CEP geral da cidade: o site mostra a rua escrita"}>
    <input id="en-cep" type="text" inputmode="numeric" maxlength="9" autocomplete="postal-code" value={cep} oninput={(e) => { cep = e.currentTarget.value; if (erroCep) conferirCep(); }}
      onblur={conferirCep} aria-invalid={!!erroCep} />
  </CampoCaixa>
{/snippet}

{#snippet telefoneCampo()}
  <CampoCaixa rotulo="Telefone" para="en-tel" icone="celular" nota={celular ? undefined : "da secretaria"}>
    <input id="en-tel" type="tel" inputmode="tel" maxlength="20" value={telefone} oninput={(e) => (telefone = e.currentTarget.value)} />
  </CampoCaixa>
{/snippet}

{#snippet lugarNoMapa(f: FormEndereco)}
  <div class="mapa">
    <span class="ic-mapa"><Icone nome="mapa" tam={17} traco={2} /></span>
    <span class="mapa-txt"><strong>O lugar no mapa</strong>{f.mapsUrl ? (f.podeMudarLink ? " · o link do Google Maps" : " · o link do Google Maps, posto pela Secretaria Geral") : f.podeMudarLink ? " · ainda sem o link do Google Maps" : " · a Secretaria Geral ainda não pôs o link"}</span>
    {#if f.podeMudarLink}
      {#if !mudandoLink}<Mais onclick={() => (mudandoLink = true)} rotulo="Mudar o link do Google Maps da igreja">{f.mapsUrl ? "Mudar o link ›" : "Pôr o link ›"}</Mais>{/if}
    {:else if f.mapsUrl}
      <a class="abrir" href={f.mapsUrl} target="_blank" rel="noopener noreferrer">Abrir no mapa ›</a>
    {/if}
  </div>
  {#if f.podeMudarLink && mudandoLink}
    <CampoCaixa rotulo="Link do Google Maps" para="en-link" icone="mapa" obrig dica="Abra a igreja no Google Maps e cole o endereço da barra do navegador (o que tem @ e os números).">
      <input id="en-link" type="url" inputmode="url" maxlength="500" autocomplete="off" spellcheck="false" placeholder="Cole aqui o link do Google Maps" value={link} oninput={(e) => (link = e.currentTarget.value)} />
    </CampoCaixa>
  {/if}
{/snippet}

{#snippet esperando(f: FormEndereco, p: NonNullable<FormEndereco["pedido"]>)}
  <Cartao titulo="Endereço e contato">
    {#snippet direita()}<Etiq tom="ouro">esperando a Geral</Etiq>{/snippet}
    <div class="form">
      <HojeEPedido hoje={f} sugerido={p} />
      <Fatos {celular} linhas={[["Por quê", p.motivo], ["Pedido por", [p.pedidoPor ?? "—", p.pedidoEm ? `em ${dataBr(p.pedidoEm.slice(0, 10), true)}` : ""].filter(Boolean).join(", ")]]} />
      {@render lugarNoMapa(f)}
      <p class="nota">Até a Secretaria Geral responder, vale o de hoje, na ficha e no site.</p>
    </div>
  </Cartao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if !form}
  <Estado tipo="carregando" linhas={5} />
{:else}
  {@const f = form}
  <div class="end" class:celular>
    {#if !geral && f.pedido}{@render esperando(f, f.pedido)}
    {:else}
    <Cartao titulo="Endereço e contato">
      {#snippet direita()}{#if editando}<Etiq tom="ouro">editando</Etiq>{/if}{/snippet}
      <form class="form" onsubmit={(e) => { e.preventDefault(); void guardar(); }}>
        {#if geral && f.pedido}
          {@const pedidoId = f.pedido.id}
          <Aviso tom="alerta"><strong>A congregação pediu para mudar o endereço.</strong> O pedido espera a sua resposta.
            {#snippet acao()}<Mais onclick={() => ir({ tela: "pedidosAgenda", pedidoId: null, enderecoId: pedidoId })}>Ver o pedido ›</Mais>{/snippet}</Aviso>
        {:else if geral && conferirMapa && !conferido}
          <Aviso tom="alerta"><strong>O endereço mudou. Confira o lugar no mapa.</strong> {f.mapsUrl ? "Abra o mapa: se ainda mostra a casa antiga, mude o link aqui embaixo." : "Esta congregação ainda não tem o link do Google Maps: ponha aqui embaixo."}
            {#snippet acao()}{#if f.mapsUrl}<a class="abrir" href={f.mapsUrl} target="_blank" rel="noopener noreferrer">Abrir no mapa ›</a>{/if}{/snippet}</Aviso>
        {:else if !geral && f.recusa}
          <Aviso tom="alerta"><strong>A Geral recusou o último pedido{f.recusa.em ? `, em ${dataBr(f.recusa.em.slice(0, 10), true)}` : ""}:</strong> {f.recusa.motivo}</Aviso>
        {/if}
        <CampoCaixa rotulo="Endereço" obrig para="en-rua" nota="a rua e o número" icone="casa">
          <input id="en-rua" type="text" maxlength="300" autocomplete="street-address" value={endereco} oninput={(e) => (endereco = e.currentTarget.value)} />
        </CampoCaixa>
        {#if celular}
          {@render bairroCampo()}
          <div class="par">{@render cepCampo()}{@render telefoneCampo()}</div>
        {:else}
          <div class="bairro-cep">{@render bairroCampo()}{@render cepCampo()}</div>
          <div class="tel-uf">
            {@render telefoneCampo()}
            <CampoCaixa rotulo="Cidade" para="en-cidade"><input id="en-cidade" type="text" readonly value={CIDADE} title="A cidade vem do bairro da lista" /></CampoCaixa>
            <CampoCaixa rotulo="Estado" para="en-uf"><input id="en-uf" type="text" readonly value={UF} title="O estado vem do bairro da lista" /></CampoCaixa>
          </div>
        {/if}
        {@render lugarNoMapa(f)}
        {#if !geral && mudou}
          <CampoCaixa rotulo="Por quê (a Geral lê)" para="en-motivo" obrig texto>
            <textarea id="en-motivo" maxlength="500" rows="3" value={motivo} oninput={(e) => (motivo = e.currentTarget.value)}></textarea>
          </CampoCaixa>
        {/if}
        {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
        <Botao tipo="ouro" icone={geral ? "check" : "envelope"} largo tam={celular ? "grande" : "normal"} ocupado={gravando} desligado={!mudou || (!geral && !motivo.trim())}
          onclick={() => void guardar()}>{geral ? "Guardar" : "Mandar o pedido à Geral"}</Botao>
        {#if !geral}<p class="nota">O endereço vai ao site: nada muda na ficha nem no site até a Secretaria Geral aceitar.</p>{/if}
      </form>
    </Cartao>
    {/if}
    {#if !(celular && lista)}
      <div class="col">
        <SiteVista endereco={c.site ?? ""} texto={textoDoSite} />
        {#if !celular}
          <p class="nota">O site mostra o endereço, o telefone e os cultos daqui, e muda sozinho quando {geral ? "você guarda" : "a Geral aceita"}. Os cultos se mudam em “Cultos e pontos de culto”.</p>
          {#if nivel !== "geral" && !areaCuida}<p class="nota">{quemMuda}</p>{/if}
        {/if}
        <!-- também no celular (#204): o caso desta congregação, não a regra geral -->
        {#if areaCuida}<Aviso tom="alerta"><strong>{c.nome} está sem dirigente:</strong> enquanto isso, a área cuida da ficha e pede a mudança do endereço.</Aviso>{/if}
        <!-- a Geral: "Quem mudou o endereço", também no celular (#163, o notebook é o padrão) -->
        {#if f.quemMudou}
          <Cartao titulo="Quem mudou o endereço">
            {#if f.quemMudou.length}
              <Fatos linhas={f.quemMudou.map((x) => [dataBr(x.quando), `${x.quem}: ${x.oQue}`] as const)} />
            {:else}<p class="nota">Ninguém mudou o endereço pelo sistema ainda.</p>{/if}
          </Cartao>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .end { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .celular { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .form { display: flex; flex-direction: column; gap: 10px; padding-top: 4px; }
  .bairro-cep { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: 10px; align-items: start; }
  .tel-uf { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 70px; gap: 10px; }
  /* o CEP e o telefone lado a lado (r37) só quando os dois cabem inteiros: o telefone pede ~186 px (os 15 caracteres de "(94) 99100-0707" na letra
     de 16 px do celular, o ícone e a borda) e o CEP ~110 px; sem lugar (o celular de 360 px), cada um vai para a sua linha (#163, 15/12/2026) */
  .par { display: flex; flex-wrap: wrap; gap: 10px; }
  .par > :global(:first-child) { flex: 1 1 110px; }
  .par > :global(:last-child) { flex: 1 1 186px; }
  .abre { font: inherit; flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; height: 38px; padding: 0; border: 0; background: transparent; cursor: pointer;
    font-size: 13.5px; color: var(--sv-texto); text-align: left; }
  .abre span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .abre .vazio { color: var(--sv-suave); }
  .abre :global(svg) { color: var(--sv-suave); }
  .abre:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 6px; }
  .mapa { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 10px; background: var(--sv-fundo); border: 1px solid var(--sv-borda); }
  .ic-mapa { display: flex; color: #15803D; }
  .mapa-txt { flex: 1; min-width: 0; font-size: 12.5px; line-height: 1.35; color: var(--sv-texto); }
  .mapa-txt strong { color: var(--sv-titulo); }
  .abrir { flex: none; font-size: 13px; font-weight: 700; color: var(--sv-link); text-decoration: none; white-space: nowrap; }
  .abrir:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 4px; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  .nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  input[readonly] { color: var(--sv-suave); cursor: default; }
  @media (max-width: 1000px) { .end { grid-template-columns: minmax(0, 1fr); } }
</style>
