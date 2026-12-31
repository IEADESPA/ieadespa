<!-- O MEU TERMO DE POSSE (F4: r34-posse "pessoa" e r35-assinar, adaptada à resposta dele de 03/12: só a senha, nada de código por e-mail). Abre da
     Minha vida (o cartão "Termo de posse para aceitar"), no lugar da minha ficha: "Minha vida na igreja › Termo de posse".
     As três partes se leem uma por vez (O cargo, Os dados (LGPD), O acesso ao sistema) e o aceite é um só, na 3ª, com a frase marcada e a senha. Sem
     marcar a frase, o botão de assinar não aparece. Aceito, a tela mostra o que ficou guardado (o código, o aparelho, o que falta) e o PDF.
     Desde a F5 (o acesso pelo cargo, 04/12): o aceite liga o acesso na hora. A resposta traz o acesso ("O seu acesso de 1º secretário já vale.", r35-assinar;
     no mandato do ano que vem, "vale a partir de 01/01") e a MESMA sessão com o crachá novo, que a casca aplica (ponte.sessaoNova) sem sair da tela. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Icone from "../../comum/Icone.svelte";
  import { pedir } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { tela } from "../../comum/tela.svelte";
  import PassosTermo from "../partes/PassosTermo.svelte";
  import FraseAceite from "../partes/FraseAceite.svelte";
  import CampoSenha from "../../comum/CampoSenha.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import CaixaFeito from "../partes/CaixaFeito.svelte";
  import { PARTES, tituloDaParte, depoisDoAceite, baixarPdf } from "../termos";
  import { dataBr } from "../../comum/formato";
  import type { AceiteFeito, MeuTermo } from "../tipos";

  interface Props { termoId: number; onfechar: () => void }
  let { termoId, onfechar }: Props = $props();
  const celular = $derived(tela.celular);

  let termo = $state<MeuTermo | null>(null);
  let erroLer = $state("");
  let tentativa = $state(0);
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    erroLer = "";
    void (async () => {
      const r = await pedir<{ termo: MeuTermo }>(`/termos-posse/meu/${termoId}`, { sinal: ctl.signal });
      if (ctl.signal.aborted) return;
      if (r.ok) termo = r.dados.termo;
      else if (!r.cancelado) erroLer = r.mensagem;
    })();
    return () => ctl.abort();
  });

  // o caminho do topo: "Minha vida na igreja › Termo de posse"; o ← (celular) volta à minha ficha
  $effect(() => {
    ponte().trilha([{ rotulo: "Minha vida na igreja", ir: onfechar }, { rotulo: "Termo de posse" }], "Termo de posse", onfechar);
  });

  // ---------- ler as três partes, uma por vez ----------
  let parte = $state(0);
  function irParte(i: number) {
    parte = i;
    document.querySelector(".conteudo")?.scrollTo?.({ top: 0 });
  }
  const clausulas = $derived(termo ? termo.parte1.slice(1).filter(([t, x]) => t || x) : []);
  // no celular, a caixa só diz "role para ler tudo" quando o texto passa dela e ainda não se chegou ao fim
  let maisAbaixo = $state(false);
  function medirRolagem(el: HTMLElement) {
    const medir = () => { maisAbaixo = el.scrollHeight - el.scrollTop - el.clientHeight > 8; };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    el.addEventListener("scroll", medir, { passive: true });
    return () => { ro.disconnect(); el.removeEventListener("scroll", medir); };
  }

  // ---------- assinar: a frase marcada e a senha ----------
  let frase = $state(false);
  let senha = $state("");
  let erro = $state("");
  let enviando = $state(false);
  let feito = $state<AceiteFeito | null>(null);
  async function assinar() {
    if (enviando || !termo) return;
    if (!frase) { erro = "Marque a frase para assinar."; return; }
    if (!senha) { erro = "Digite a sua senha."; return; }
    enviando = true; erro = "";
    const r = await pedir<AceiteFeito>(`/termos-posse/meu/${termoId}`, { metodo: "POST", corpo: { frase: true, senha } });
    enviando = false;
    senha = "";
    if (!r.ok) { erro = r.mensagem; return; }
    feito = r.dados;
    if (r.dados.entrada) ponte().sessaoNova?.(r.dados.entrada);   // F5: o menu já mostra o que é do cargo
    ponte().avisar("Termo assinado.", "sucesso");
    tentativa += 1;   // relê o termo: as assinaturas e o que falta
    document.querySelector(".conteudo")?.scrollTo?.({ top: 0 });
  }
  function naoAceito() {
    ponte().avisar("O termo ficou sem o seu aceite. Quem pôs você no cargo vê que falta.", "sucesso");
    onfechar();
  }

  // ---------- assinado: o que ficou guardado e o PDF ----------
  let baixando = $state(false);
  let erroPdf = $state("");
  async function pdf() {
    if (baixando) return;
    baixando = true; erroPdf = "";
    erroPdf = await baixarPdf(termoId);
    baixando = false;
  }
  const aceito = $derived(!!termo?.aceito || !!feito);
  // F5 (r35-assinar): o acesso que o aceite ligou; só logo depois de assinar (ao reabrir o termo, o menu já diz)
  const acessoTexto = $derived.by(() => {
    const a = feito?.acesso;
    if (!a) return "";
    if (celular) return a.vale ? " O seu acesso já vale." : ` O seu acesso vale a partir de ${dataBr(a.aPartirDe)}.`;
    const cargo = a.rotulo.charAt(0).toLowerCase() + a.rotulo.slice(1);
    return a.vale ? ` O seu acesso de ${cargo} já vale.` : ` O seu acesso de ${cargo} vale a partir de ${dataBr(a.aPartirDe)}.`;
  });
  const guardado = $derived.by((): (readonly [string, string])[] => {
    if (!termo) return [];
    const codigo = feito?.codigo ?? termo.codigo;
    const aparelho = feito?.aparelho ?? termo.aparelho ?? "aparelho não identificado";
    return [["Código", `${codigo} (está no PDF e no QR)`], ["Aparelho", aparelho], ["Depois", depoisDoAceite(termo.falta)]];
  });
  const fatosDoCargo = $derived.by((): (readonly [string, string])[] => {
    if (!termo) return [];
    return [["O cargo", termo.cargo], ["Mandato", termo.mandato],
      ["Deu a posse", termo.postoPor ? `${termo.postoPor}${termo.postoEm ? `, em ${termo.postoEm}` : ""}` : "não registrado no sistema"],
      // r37-modelo ("pessoa"): de que modelo vem a parte 1
      ...(termo.modeloDaParte1 ? [["A parte 1", termo.modeloDaParte1] as const] : []),
      ["Depois", "assinam o Presidente e o Secretário Geral"]];
  });
</script>

<!-- o texto de uma parte (a 1ª sem a qualificação, que tem o CPF e o endereço: essa fica no PDF) -->
{#snippet texto(i: number)}
  {#if termo}
    {#if i === 0}
      {#each clausulas as [tit, x], k (k)}<p class="clausula">{#if tit}<strong>{tit}</strong>{" "}{/if}{x}</p>{/each}
    {:else}
      <p class="clausula">{i === 1 ? termo.parte2 : termo.parte3}</p>
    {/if}
  {/if}
{/snippet}

{#snippet leitura(i: number)}
  {#if celular}
    {#key i}<div class="leitura" class:mais={maisAbaixo}><div class="rola" {@attach medirRolagem}>{@render texto(i)}</div></div>{/key}
  {:else}
    <div class="texto">{@render texto(i)}</div>
  {/if}
{/snippet}

{#snippet proxima(i: number)}
  <Botao tipo="ouro" icone="seta" tam="grande" largo={celular} onclick={() => irParte(i + 1)}>{i === 0 ? "Li. Próxima: LGPD" : "Li. Próxima: o acesso"}</Botao>
{/snippet}

{#snippet assinarBloco()}
  <CampoSenha id="meu-termo-senha" titulo="Sua senha" sub="a mesma com que você entra no sistema" valor={senha} {erro} {celular}
    oninput={(v) => { senha = v; erro = ""; }} onenter={() => void assinar()} />
  {#if frase}
    <Botao tipo="ouro" icone="chave" tam="grande" largo ocupado={enviando} onclick={() => void assinar()}>Assinar as 3 partes</Botao>
  {/if}
  <Botao tipo="linha" icone="fechar" largo={celular} onclick={naoAceito}>Não aceito</Botao>
{/snippet}

{#snippet assinadoTela()}
  {#if termo}
    {#if !celular}<Cabecalho titulo="O seu termo de {termo.ano} está assinado" sub={termo.aceitoEm || feito?.aceitoEm || ""} />{/if}
    <CaixaFeito titulo="Assinado" sub="em {termo.aceitoEm || feito?.aceitoEm}, com a sua senha.{acessoTexto}" />
    <div class="assinado">
      <Cartao titulo={celular ? "O que ficou guardado" : "O que ficou guardado com a sua assinatura"}>
        <Fatos linhas={guardado} {celular} />
      </Cartao>
      <Botao tipo="linha" icone="doc" largo={celular} ocupado={baixando} onclick={() => void pdf()}>Baixar o PDF</Botao>
      {#if erroPdf}<p class="erro" role="alert">{erroPdf}</p>{/if}
    </div>
  {/if}
{/snippet}

<div class="sv meu-termo" class:celular>
  {#if erroLer && !termo}
    <Estado tipo="erro" texto={erroLer} ontentar={() => (tentativa += 1)} />
  {:else if !termo}
    <Estado tipo="carregando" linhas={5} />
  {:else if aceito}
    {@render assinadoTela()}
  {:else if !termo.aberto}
    {#if !celular}<Cabecalho titulo="O seu termo de {termo.ano}" sub={termo.cargo} />{/if}
    <Aviso tom="alerta">O mandato deste cargo já acabou: o termo não se aceita mais.</Aviso>
    <div><Botao tipo="linha" icone="voltar" onclick={onfechar}>Voltar à minha ficha</Botao></div>
  {:else if celular}
    <!-- r34Aceitar / r33Aceitar no celular: uma parte por vez, o texto rolando na caixa; o aceite na 3ª (r35AsPessoa) -->
    {#if parte === 0}
      <Aviso tom="info">{termo.postoPor ?? "A secretaria"} pôs você como <strong>{termo.cargo}</strong>. São 3 partes e um aceite só, no fim.</Aviso>
    {/if}
    <PassosTermo atual={parte} celular onir={irParte} />
    <strong class="tit-parte">{parte + 1} de 3 · {tituloDaParte(termo, parte)}</strong>
    {@render leitura(parte)}
    {#if parte < 2}
      {@render proxima(parte)}
      <p class="nota">O aceite com a sua senha vem na 3ª parte e vale para as três.</p>
    {:else}
      <strong class="tit-parte">Assinar as 3 partes</strong>
      <FraseAceite texto={termo.frase} marcada={frase} celular onmudar={(v) => { frase = v; erro = ""; }} />
      {#if !frase}<p class="nota">Sem marcar a frase, o botão de assinar não aparece.</p>{/if}
      {@render assinarBloco()}
      <p class="nota">Depois, assinam o Presidente e o Secretário Geral.</p>
    {/if}
  {:else if parte < 2}
    <!-- r34Aceitar no notebook: a lista das três partes com os fatos do cargo à esquerda e a parte de agora à direita -->
    <Cabecalho titulo="O seu termo de {termo.ano} para aceitar"
      sub="todo mundo que trabalha na igreja e usa o sistema assina o seu{termo.postoEm ? ` · chegou em ${termo.postoEm}` : ''}" />
    <PassosTermo atual={parte} celular={false} onir={irParte} />
    <div class="dois lendo">
      <Cartao titulo="As três partes">
        {#snippet direita()}<span class="etiq ouro">lendo a {parte + 1}ª</span>{/snippet}
        <ul class="partes">
          {#each PARTES as p, i (p.nome)}
            <li class:sel={i === parte}>
              {#if i < parte}<span class="circ lida"><Icone nome="check" tam={14} traco={3} /></span>
              {:else}<span class="circ" class:agora={i === parte}>{i + 1}</span>{/if}
              <span class="ptxt"><strong>{p.nome}</strong><small>{p.sub}</small></span>
              {#if i === parte}<span class="etiq ouro">lendo</span>
              {:else if i < parte}<button type="button" class="link" onclick={() => irParte(i)}>Ler de novo</button>{/if}
            </li>
          {/each}
        </ul>
        <div class="fatos-cargo"><Fatos linhas={fatosDoCargo} /></div>
      </Cartao>
      <Cartao titulo="{parte + 1} de 3 · {tituloDaParte(termo, parte)}">
        {@render leitura(parte)}
        <div class="rodape">
          <span>{parte === 0 ? "A parte 1 é a do seu cargo. O aceite com a sua senha vem na 3ª e vale para as três." : "O aceite com a sua senha vem na 3ª e vale para as três."}</span>
          {@render proxima(parte)}
        </div>
      </Cartao>
    </div>
  {:else}
    <!-- r35AsPessoa no notebook (só a senha): a 3ª parte e a frase à esquerda; assinar à direita -->
    <Cabecalho titulo="O seu termo de {termo.ano}: assinar" sub="com a sua senha · {termo.cargo}" />
    <PassosTermo atual={2} celular={false} onir={irParte} />
    <div class="dois assinando">
      <Cartao titulo="3 de 3 · {tituloDaParte(termo, 2)}">
        {@render leitura(2)}
        <strong class="sub-tit">E a frase que fica no termo</strong>
        <FraseAceite texto={termo.frase} marcada={frase} onmudar={(v) => { frase = v; erro = ""; }} />
        <p class="nota">Sem marcar a frase, o botão de assinar não aparece.</p>
      </Cartao>
      <Cartao titulo="Assinar as 3 partes">
        <div class="pilha">
          {@render assinarBloco()}
          <p class="nota">O sistema guarda com a assinatura o dia, a hora, o aparelho e o resumo do texto. Depois, assinam o Presidente e o Secretário Geral.</p>
        </div>
      </Cartao>
    </div>
  {/if}
</div>

<style>
  .meu-termo { display: flex; flex-direction: column; gap: 14px; animation: aparece .18s ease-out; }
  .celular { gap: 12px; padding: 12px 14px; }
  .dois { display: grid; gap: 14px; align-items: start; }
  .lendo { grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr); }
  .assinando { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); }
  .assinado { display: flex; flex-direction: column; gap: 12px; max-width: 560px; }
  .celular .assinado { max-width: none; }
  .pilha { display: flex; flex-direction: column; gap: 14px; padding-top: 4px; }
  .texto, .rola { font-size: 13px; line-height: 1.5; color: var(--sv-texto); }
  .clausula { margin: 0 0 6px; text-align: justify; }
  .clausula strong { color: var(--sv-titulo); }
  /* no celular, o texto rola dentro da caixa (r33Leitura) */
  .leitura { position: relative; flex: none; border: 1px solid var(--sv-borda); border-radius: 12px; background: var(--sv-sup); overflow: hidden; }
  .rola { max-height: 330px; overflow-y: auto; padding: 12px 14px; font-size: 12.5px; }
  .leitura.mais .rola { padding-bottom: 40px; }
  .leitura.mais::after { content: "role para ler tudo ▾"; position: absolute; left: 0; right: 0; bottom: 0; height: 46px; display: flex; align-items: flex-end; justify-content: center;
    padding-bottom: 6px; font-size: 11.5px; font-weight: 700; color: var(--sv-link); background: linear-gradient(rgba(255, 255, 255, 0), var(--sv-sup) 62%); pointer-events: none; }
  .tit-parte { font-size: 14px; color: var(--sv-titulo); }
  .sub-tit { display: block; font-size: 12.5px; font-weight: 700; color: var(--sv-titulo); padding: 8px 0 6px; }
  .rodape { display: flex; align-items: center; gap: 10px; border-top: 1px solid var(--sv-linha); padding-top: 10px; margin-top: 8px; }
  .rodape span { flex: 1; font-size: 12.5px; color: var(--sv-suave); }
  .partes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .partes li { display: flex; align-items: center; gap: 10px; min-height: 50px; padding: 0 8px; border-radius: 10px; }
  .partes li + li { border-top: 1px solid var(--sv-linha); }
  .partes li.sel { background: var(--sv-ouro-tinta); }
  .circ { width: 26px; height: 26px; border-radius: 13px; flex: none; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 800;
    border: 1.5px solid var(--sv-campo-borda); color: var(--sv-suave); box-sizing: border-box; }
  .circ.agora { background: #FFB800; border-color: #FFB800; color: #0A2342; }
  .circ.lida { background: var(--sv-ok); border-color: var(--sv-ok); color: #FFFFFF; }
  .ptxt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.3; }
  .ptxt strong { font-size: 13.5px; color: var(--sv-titulo); }
  .ptxt small { font-size: 11.5px; color: var(--sv-suave); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .fatos-cargo { padding-top: 8px; }
  .etiq { font-size: 11.5px; font-weight: 700; padding: 2px 8px; border-radius: 10px; white-space: nowrap; }
  .etiq.ouro { background: var(--sv-pend-fundo); color: var(--sv-pend); }
  .link { border: 0; background: transparent; font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); cursor: pointer; padding: 4px 2px; }
  .nota { margin: 0; font-size: 11.5px; line-height: 1.45; color: var(--sv-suave); }
  .erro { margin: 0; font-size: 12.5px; font-weight: 600; color: var(--sv-atr); }
  @keyframes aparece { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
</style>
