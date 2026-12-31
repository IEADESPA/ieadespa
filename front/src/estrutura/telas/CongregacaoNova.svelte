<!-- A CONGREGAÇÃO NOVA (rodada 35, r35Nova, aprovada; só a Geral): o formulário simples — o nome, o número (o próximo, sozinho), a área, a abertura,
     o CEP e o número, o bairro da lista e "Veio de um ponto de culto?" — e "O que vai acontecer". Cadastra direto, quando o Presidente decide.
     Se alguém do ponto de culto tinha cargo na mãe, o fim da gravação fica na tela com os nomes (#284), em vez do aviso que some.
     "Com o meu PIN" virou "com a minha senha" (a senha própria substituiu o PIN em 03/12, como no termo de posse): o campo da senha vem antes do botão. -->
<script lang="ts">
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Botao from "../../comum/Botao.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import CampoSenha from "../../comum/CampoSenha.svelte";
  import Vai from "../../comum/Vai.svelte";
  import CaixaFeito from "../partes/CaixaFeito.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { ir, voltar } from "../estado.svelte";
  import { dataBr } from "../agenda";
  import type { BairroParaEscolher } from "../mapa";
  import { cargosDaMae, type FormNova, type NovaCadastrada } from "../igrejas";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  let form = $state<FormNova | null>(null);
  let bairros = $state<readonly BairroParaEscolher[]>([]);
  let erro = $state("");
  let tentativa = $state(0);
  let nome = $state("");
  let areaId = $state<number | null>(null);
  let abertaEm = $state("");
  let cepNumero = $state("");
  let bairroId = $state<number | null>(null);
  let pontoId = $state<number | null>(null);
  let senha = $state("");
  $effect(() => {
    void tentativa;
    const ctl = new AbortController();
    form = null; erro = "";
    void (async () => {
      const [f, b] = await Promise.all([
        pedir<FormNova>("/estrutura-igrejas/nova", { sinal: ctl.signal }),
        pedir<{ bairros: readonly BairroParaEscolher[] }>("/estrutura-mapa/escolher", { sinal: ctl.signal })
      ]);
      if (ctl.signal.aborted) return;
      if (!f.ok) { erro = f.mensagem; avisarFalha(f); return; }
      form = f.dados;
      bairros = b.ok ? b.dados.bairros : [];
      if (!abertaEm) abertaEm = f.dados.hoje;
    })();
    return () => ctl.abort();
  });

  const ponto = $derived(form?.pontos.find((p) => p.id === pontoId) ?? null);
  const area = $derived(form?.areas.find((a) => a.id === areaId) ?? null);
  // escolher o ponto de culto traz o bairro dele e a área da mãe, se ainda não foram escolhidos
  function escolherPonto(id: number | null) {
    pontoId = id;
    const p = form?.pontos.find((x) => x.id === id);
    if (!p) return;
    if (bairroId === null && p.bairroId !== null) bairroId = p.bairroId;
    if (areaId === null && p.areaId !== null) areaId = p.areaId;
  }
  const rotuloPonto = (p: FormNova["pontos"][number]) => `Sim: o de ${p.bairro ?? p.nome}, de ${p.congregacao.nome}`;
  const cepOk = $derived(!cepNumero.trim() || /^\d{5}-?\d{3}(\s*[,;]?\s*\S.{0,19})?$/.test(cepNumero.trim()));
  const pronto = $derived(nome.trim().length >= 2 && areaId !== null && /^\d{4}-\d{2}-\d{2}$/.test(abertaEm) && cepOk && senha.length > 0);

  const vai = $derived.by(() => {
    const itens: { icone: string; forte?: string; texto: string }[] = [
      { icone: "calendario", texto: "Recebe a agenda padrão da Geral sozinha, e entra no site e no mapa." },
      { icone: "maleta", texto: `A diretoria começa vaga: o pastor da ${area?.nome ?? "área"} põe o dirigente, e o painel cobra.` }
    ];
    if (ponto) itens.push({ icone: "casa", texto: `O ponto de culto de ${ponto.bairro ?? ponto.nome} sai da lista de ${ponto.congregacao.nome}.` },
      ...cargosDaMae(ponto.congregacao.nome, ponto.deixam, ponto.dirigentes));
    return itens;
  });

  let feito = $state<{ readonly titulo: string; readonly sub: string; readonly cargos: ReturnType<typeof cargosDaMae> } | null>(null);
  let enviando = $state(false);
  let falha = $state("");
  let erroSenha = $state("");
  async function cadastrar() {
    if (!pronto || enviando) return;
    falha = ""; erroSenha = "";
    enviando = true;
    const r = await pedir<NovaCadastrada>("/estrutura-igrejas/nova", { metodo: "POST",
      corpo: { nome, areaId, abertaEm, cepNumero, bairroId, pontoId, senha } });
    enviando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 429) erroSenha = r.mensagem;
      else falha = r.mensagem;
      avisarFalha(r);
      return;
    }
    senha = "";
    const n = r.dados;
    const titulo = `${n.nome} (nº ${n.numero}) cadastrada`;
    const sub = `na ${n.area}${n.membrosDoPonto ? `, com ${n.membrosDoPonto === 1 ? "1 membro" : `${n.membrosDoPonto} membros`} do ponto de culto` : ""}. Já está no site e no mapa.`;
    const cargos = cargosDaMae(n.mae ?? "", n.deixaram, ponto?.dirigentes ?? [], true);
    if (cargos.length) { feito = { titulo, sub, cargos }; return; }
    ponte().avisar(`${titulo} ${sub}`, "sucesso");
    ir({ tela: "areas" }, true);
  }
</script>

{#snippet campos()}
  <div class="nome-num" class:cel={celular}>
    <CampoCaixa rotulo="Nome*" para="nova-nome">
      <input id="nova-nome" type="text" maxlength="150" autocomplete="off" value={nome} oninput={(e) => (nome = e.currentTarget.value)} />
    </CampoCaixa>
    <CampoCaixa rotulo="Número" icone="cadeado" fixo><span class="valor">{form?.proximoNumero ?? ""}</span></CampoCaixa>
  </div>
  <div class="par">
    <CampoCaixa rotulo="Área*" para="nova-area" icone="igreja">
      <select id="nova-area" value={areaId ?? ""} onchange={(e) => (areaId = e.currentTarget.value === "" ? null : Number(e.currentTarget.value))}>
        <option value="" disabled>Escolha</option>
        {#each form?.areas ?? [] as a (a.id)}<option value={a.id}>{a.nome}</option>{/each}
      </select>
    </CampoCaixa>
    <CampoCaixa rotulo="Abertura*" para="nova-abertura" icone="calendario">
      <input id="nova-abertura" type="date" max={form?.hoje} value={abertaEm} oninput={(e) => (abertaEm = e.currentTarget.value)} />
    </CampoCaixa>
  </div>
  <div class="par">
    <CampoCaixa rotulo="CEP e número" para="nova-cep" icone="mapa">
      <input id="nova-cep" type="text" inputmode="numeric" maxlength="32" placeholder="68515-000, 120" autocomplete="off" value={cepNumero}
        aria-invalid={cepOk ? undefined : "true"} oninput={(e) => (cepNumero = e.currentTarget.value)} />
    </CampoCaixa>
    <CampoCaixa rotulo="Bairro" para="nova-bairro" icone="casas" nota={celular ? undefined : "da lista"}>
      <select id="nova-bairro" value={bairroId ?? ""} onchange={(e) => (bairroId = e.currentTarget.value === "" ? null : Number(e.currentTarget.value))}>
        <option value="">Escolha na lista</option>
        {#each bairros as b (b.bairroId)}<option value={b.bairroId}>{b.nome}</option>{/each}
      </select>
    </CampoCaixa>
  </div>
  {#if !cepOk}<p class="falha">O CEP vai como 68515-000, e o número da casa depois da vírgula (68515-000, 120).</p>{/if}
  <CampoCaixa rotulo="Veio de um ponto de culto?" para="nova-ponto" icone="casa">
    <select id="nova-ponto" value={pontoId ?? ""} onchange={(e) => escolherPonto(e.currentTarget.value === "" ? null : Number(e.currentTarget.value))}>
      <option value="">Não</option>
      {#each form?.pontos ?? [] as p (p.id)}<option value={p.id}>{rotuloPonto(p)}</option>{/each}
    </select>
  </CampoCaixa>
{/snippet}

{#snippet confirmar()}
  <CampoSenha id="nova-senha" titulo="Sua senha" sub="a mesma com que você entra no sistema" valor={senha} erro={erroSenha} {celular}
    oninput={(v) => (senha = v)} onenter={() => void cadastrar()} />
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="ouro" icone="chave" tam={celular ? "grande" : "normal"} largo ocupado={enviando} desligado={!pronto} onclick={() => void cadastrar()}>Cadastrar com a minha senha</Botao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if feito}
  <div class="nova" class:celular>
    <CaixaFeito titulo={feito.titulo} sub={feito.sub} />
    <Cartao titulo="Os cargos de quem veio do ponto de culto"><Vai itens={feito.cargos} {celular} /></Cartao>
    <div><Botao tipo="ouro" icone="igreja" tam={celular ? "grande" : "normal"} largo={celular} onclick={() => ir({ tela: "areas" }, true)}>Ver as áreas e os números</Botao></div>
  </div>
{:else if !form}
  <Estado tipo="carregando" linhas={5} />
{:else}
  <div class="nova" class:celular>
    {#if celular}
      {@render campos()}
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} celular /></Cartao>
      {@render confirmar()}
    {:else}
      <Cabecalho titulo="Congregação nova" sub={`a Geral cadastra direto, quando o Presidente decide · ${dataBr(form.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "areas" })}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="Os dados"><div class="pilha">{@render campos()}</div></Cartao>
        <div class="col">
          <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
          {@render confirmar()}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .nova { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  .nome-num { display: grid; grid-template-columns: minmax(0, 1fr) 110px; gap: 10px; }
  .nome-num.cel { grid-template-columns: minmax(0, 1fr) 92px; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
