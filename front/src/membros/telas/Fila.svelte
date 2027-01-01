<!-- 6. A ESTEIRA DE CADASTROS (rodada 10; notebook opção 1 "quadro por quem completa", celular opção 2 "esteira com os números"): quem chega com o
     mínimo entra sozinho, menos quem vem pelo site, que espera a secretaria aceitar (#100); na fila fica só quem tem pendência, em colunas por quem completa, com o ícone de onde veio. Tocar no cartão abre o que falta. -->
<script lang="ts">
  import { tick } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { pedir, qs, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { haQuanto, idade, numero, plural, dataBr } from "../../comum/formato";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Escolha from "../../comum/Escolha.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Chip from "../../comum/Chip.svelte";
  import Estado from "../../comum/Estado.svelte";
  import Campo from "../../comum/Campo.svelte";
  import Dado from "../../comum/Dado.svelte";
  import Opcoes from "../../comum/Opcoes.svelte";
  import { ir, escopo, contadores, lerContadores, textoEscopo, presoNaCongregacao, nomeDaCongregacao, congregacoesDestino, falhasCatalogo } from "../estado.svelte";
  import { origemDe, estadoCivil, ESTADO_CIVIL } from "../rotulos";
  import type { PaginaPreCadastros, PreCadastro } from "../tipos";

  interface Props { celular: boolean }
  let { celular }: Props = $props();

  const sessao = ponte().sessao();
  // a fila e os sozinhos crescem de 50 em 50, lidos sempre do começo: o total é o do servidor, o mesmo do menu (com mais de 50, a tela dizia "50")
  const PASSO = 50, TETO = 1000;   // o teto é o do servidor (api/shared/preCadastroDb.js)
  let limite = $state(PASSO);
  let limiteSozinhos = $state(PASSO);
  let trazendo = $state<"" | "fila" | "sozinhos" | "descartados">("");
  let raiz = $state<HTMLElement>();
  let painel = $state<HTMLElement>();
  let fila = $state<PreCadastro[]>([]);
  let filaTotal = $state(0);
  // quem entrou sozinho (#281) ou veio pelo site e foi aceito (#100) nos últimos 7 dias: o servidor escolhe e conta pelo dia de Belém; a secretaria passa a matrícula a cada um
  let sozinhos = $state<PreCadastro[]>([]);
  let sozinhosTotal = $state<number | null>(0);   // null = não deu para ler: a tela não diz um número (o zero seria mentira)
  let sozinhosHoje = $state(0);
  let verTodos = $state(false);
  // os descartados dos últimos 7 dias, só para ler (achar um engano): só se pede quando a pessoa abre a lista
  let verDescartados = $state(false);
  let descartados = $state<PaginaPreCadastros | null>(null);
  let falhouDescartados = $state(false);
  let limiteDescartados = $state(PASSO);
  async function lerDescartados() {
    const x = await pedir<PaginaPreCadastros>("/pre-cadastros" + qs({ caixa: "descartados", porPagina: limiteDescartados }));
    falhouDescartados = !x.ok;
    descartados = x.ok ? x.dados : null;
  }
  // "Ver mais", como na fila: se falha, a lista fica e o botão continua (com o foco); se traz, o foco vai para o primeiro que chegou
  async function maisDescartados() {
    if (trazendo) return;
    const tinha = descartados?.itens.length ?? 0;
    trazendo = "descartados";
    const x = await pedir<PaginaPreCadastros>("/pre-cadastros" + qs({ caixa: "descartados", porPagina: limiteDescartados + PASSO }));
    if (x.ok) { limiteDescartados += PASSO; descartados = x.dados; }
    trazendo = "";
    await tick();
    (raiz?.querySelectorAll<HTMLElement>(".descartados li")[tinha] ?? raiz?.querySelector<HTMLElement>('[data-mais="descartados"] button'))?.focus();
  }
  function alternarDescartados() {
    verDescartados = !verDescartados;
    if (verDescartados) void lerDescartados();
  }
  let carregando = $state(true);
  let erro = $state("");
  let aberto = $state<PreCadastro | null>(null);
  const comp = $state({ cpf: "", email: "", dataNascimento: "", sexo: "", estadoCivil: "", nome: "", congregacaoId: 0, responsavel: false, naoRepete: false, motivo: "" });
  // #370: a congregação do cadastro fechou; a Geral escolhe outra, entre as abertas
  let abertas = $state<readonly { congregacaoId: number; nome: string }[]>([]);
  let resolvendo = $state(false);
  let erroResolver = $state("");
  // o recado de um cartão que saiu da fila no meio (o 409 "já foi resolvido": outra pessoa aceitou ou descartou), à vista no lugar dele até abrir outro
  let avisoFora = $state("");

  let leitura = 0;
  async function carregar(mais = false): Promise<boolean> {
    const minha = ++leitura;
    carregando = true; erro = "";
    const [f, a] = await Promise.all([
      pedir<PaginaPreCadastros>("/pre-cadastros" + qs({ caixa: "fila", porPagina: limite })),
      pedir<PaginaPreCadastros>("/pre-cadastros" + qs({ caixa: "sozinhos", porPagina: limiteSozinhos }))
    ]);
    if (minha !== leitura) return true;   // outra leitura começou depois: vale a dela
    carregando = false;
    if (!f.ok) { if (mais) avisarFalha(f); else erro = f.mensagem; return false; }
    fila = [...f.dados.itens];
    filaTotal = contadores.fila = f.dados.total;
    // o cartão aberto passa a ser o da lista nova (a versão e as pendências de agora): depois de um 409 "tente de novo" (#156: os campos já
    // ficaram guardados), tentar de novo não esbarra na versão velha; se ele saiu da fila, fecha, e o recado dele fica à vista fora do cartão
    if (aberto) {
      const antes = aberto;
      aberto = fila.find((p) => p.preCadastroId === antes.preCadastroId) ?? null;
      if (!aberto && erroResolver) { avisoFora = `${antes.nome}: ${erroResolver}`; erroResolver = ""; }
    }
    sozinhos = a.ok ? [...a.dados.itens] : [];
    sozinhosTotal = a.ok ? a.dados.total : null;
    sozinhosHoje = a.ok ? a.dados.hoje ?? 0 : 0;
    return true;
  }
  void carregar();
  // "Ver mais": mais 50 da mesma lista; o foco vai para o primeiro que chegou (o botão desce, ou some no fim)
  async function verMais(lista: "fila" | "sozinhos") {
    if (trazendo) return;
    const tinha = new Set((lista === "fila" ? fila : sozinhos).map((p) => p.preCadastroId));
    trazendo = lista;
    if (lista === "fila") limite += PASSO; else limiteSozinhos += PASSO;
    const veio = await carregar(true);
    if (!veio) { if (lista === "fila") limite -= PASSO; else limiteSozinhos -= PASSO; }
    trazendo = "";
    await tick();
    const itens = [...(raiz?.querySelectorAll<HTMLElement>(lista === "fila" ? ".card" : ".ent") ?? [])];
    (itens.find((e) => !tinha.has(Number(e.dataset.id))) ?? raiz?.querySelector<HTMLElement>(`[data-mais="${lista}"] button`))?.focus();
  }

  // #124: o nome completo, o e-mail e o celular de outra ficha também pedem a pergunta "é a mesma pessoa?" (a pendência vem junto da ficha que já existe)
  const PARECIDA = ["POSSIVEL_REPETICAO", "CPF_REPETIDO", "CPF_EM_OUTRO_PRECADASTRO", "NOME_REPETIDO", "EMAIL_REPETIDO", "TELEFONE_REPETIDO"];
  const ehParecida = (p: PreCadastro) => (p.pendencias ?? []).some((x) => PARECIDA.includes(x.codigo));
  // a coluna "a pessoa completa": chamada pelo e-mail e o link ainda vale (vencido volta para a secretaria)
  const comAPessoa = (p: PreCadastro) => !!p.pedidoPessoa && !p.pedidoPessoa.vencido && !ehParecida(p);
  const pessoaCompleta = $derived(fila.filter(comAPessoa));
  const voceCompleta = $derived(fila.filter((p) => !ehParecida(p) && !comAPessoa(p)));
  // sem campo para completar: a secretaria confere (e confirma o que for o caso) e aceita. É assim com quem vem pelo site, que espera o aceite (#100)
  const SO_CONFERIR = ["VEIO_DO_SITE", "MENOR_DE_IDADE", "POSSIVEL_REPETICAO"];
  const soAceitar = (p: PreCadastro) => (p.pendencias ?? []).every((x) => SO_CONFERIR.includes(x.codigo));
  // o que a própria pessoa pode completar (o resto é com a secretaria)
  const DA_PESSOA = ["FALTA_CPF", "FALTA_NASCIMENTO", "FALTA_SEXO", "FALTA_ESTADO_CIVIL"];
  const podePedirAPessoa = (p: PreCadastro) => !!p.email && p.situacao === "PENDENTE" && (p.pendencias ?? []).some((x) => DA_PESSOA.includes(x.codigo)) && !comAPessoa(p);
  let pedindo = $state(false);
  async function pedirAPessoa() {
    if (!aberto || pedindo) return;
    const alvo = aberto;
    pedindo = true;
    const x = await pedir<{ mensagem: string; preCadastro?: PreCadastro }>(`/pre-cadastros/${alvo.preCadastroId}/pedir-pessoa`, { metodo: "POST", corpo: {} });
    pedindo = false;
    if (!x.ok) { if (aberto === alvo) erroResolver = x.mensagem; else avisarFalha(x); return; }
    ponte().avisar(x.dados.mensagem, "sucesso");
    if (aberto === alvo) void seguir(alvo); else void carregar();
  }
  const parecidas = $derived(fila.filter(ehParecida));
  const parcial = $derived(fila.length < filaTotal);   // a conta de cada coluna é só dos que estão na tela: leva o "+"
  const NADA_POR_ENQUANTO = "Ninguém entre os que estão na tela.";
  const conta = (n: number) => `${numero(n)}${parcial ? "+" : ""}`;
  const congs = $derived(escopo.resumo?.congregacoes ?? []);
  const lugar = $derived(textoEscopo(escopo.resumo));
  const sub = $derived(`${lugar ? lugar + " · " : ""}${sozinhosTotal === null ? "" : `${numero(sozinhosHoje)} ${plural(sozinhosHoje, "entrou sozinho ou pelo site", "entraram sozinhos ou pelo site")} hoje, ${numero(sozinhosTotal)} em 7 dias · `}${numero(filaTotal)} com pendência`);
  const oQueFalta = (p: PreCadastro) => {
    const r = (p.pendencias ?? []).filter((x) => x.codigo !== "VEIO_DO_SITE").map((x) => x.rotulo.split(":")[0]!.replace(/^Falta /, "falta ").replace(/ \(.*\)$/, ""));
    const rep = p.repetido;
    if (rep && "matricula" in rep && rep.volta) return `é uma volta: ${rep.nome} (${rep.matricula}) saiu do rol`;
    if (rep && "matricula" in rep) return `parecida com ${rep.nome} (${rep.matricula})`;
    if (rep && "foraDoEscopo" in rep) return "o CPF já está numa ficha de fora do seu escopo: a Secretaria Geral confere";
    if (rep && "preCadastroId" in rep) return "repete outro pré-cadastro aberto";
    return r.join(" · ") || "confira os dados e aceite";
  };
  const nomeComIdade = (p: PreCadastro) => { const a = idade(p.dataNascimento); return a !== null && a < 18 ? `${p.nome} (${a} anos)` : p.nome; };

  // o celular inteiro, para a secretaria ligar: "91988887777" -> "(91) 98888-7777"
  const telefoneBr = (t: string | null | undefined) => (t ?? "").replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");
  // o painel abre embaixo da lista (com 50 cartões, fora da vista): a tela e o foco vão até ele e, ao fechar, voltam ao cartão
  const cartoes = () => [...(raiz?.querySelectorAll<HTMLElement>(".card") ?? [])];
  const focarCartao = (id: number | undefined) => cartoes().find((e) => Number(e.dataset.id) === id)?.focus();
  async function fechar() {
    const id = aberto?.preCadastroId;
    aberto = null;
    await tick();
    focarCartao(id);
  }
  // resolvido um, o foco vai ao próximo da lista
  async function seguir(feito: PreCadastro) {
    const ids = cartoes().map((e) => Number(e.dataset.id)), i = ids.indexOf(feito.preCadastroId);
    aberto = null;
    await carregar();
    await tick();
    if (!aberto) focarCartao(ids[i + 1] ?? ids[i - 1]);
  }
  async function abrir(p: PreCadastro) {
    aberto = p; erroResolver = ""; avisoFora = "";
    Object.assign(comp, { cpf: "", email: "", dataNascimento: p.dataNascimento ?? "", sexo: p.sexo ?? "", estadoCivil: "", nome: p.nome, congregacaoId: 0, responsavel: false, naoRepete: false, motivo: "" });
    if (tem("CONGREGACAO_FECHADA")) void congregacoesDestino().then((c) => (abertas = c));
    await tick();
    painel?.scrollIntoView({ block: "start" });
    painel?.focus({ preventScroll: true });
  }
  const tem = (c: string) => (aberto?.pendencias ?? []).some((x) => x.codigo === c);
  async function resolver(acao: "completar" | "aceitar" | "descartar") {
    if (!aberto || resolvendo) return;
    const alvo = aberto;
    erroResolver = "";
    if (acao !== "descartar" && tem("CONGREGACAO_FECHADA") && !comp.congregacaoId) { erroResolver = "A congregação deste cadastro fechou. Escolha outra congregação."; return; }
    resolvendo = true;
    const campos: Record<string, string | number> = {};
    if (tem("CONGREGACAO_FECHADA")) campos.congregacaoId = comp.congregacaoId;
    if (tem("FALTA_CPF") && comp.cpf.trim()) campos.cpf = comp.cpf.trim();
    if (tem("FALTA_EMAIL") && comp.email.trim()) campos.email = comp.email.trim();
    if (tem("FALTA_NASCIMENTO") && comp.dataNascimento) campos.dataNascimento = comp.dataNascimento;
    if (tem("FALTA_SEXO") && comp.sexo) campos.sexo = comp.sexo;
    if (tem("FALTA_ESTADO_CIVIL") && comp.estadoCivil) campos.estadoCivil = comp.estadoCivil;
    if (tem("FALTA_NOME") && comp.nome.trim()) campos.nome = comp.nome.trim();
    const corpo = acao === "descartar" ? { motivo: comp.motivo.trim(), versao: aberto.versao }
      : { ...(acao === "completar" ? { campos } : {}), versao: aberto.versao, ...(comp.naoRepete ? { naoERepeticao: true } : {}), ...(comp.responsavel ? { responsavelConfirmado: true } : {}) };
    const x = await pedir<{ situacao?: string; matricula?: number; mensagem?: string }>(`/pre-cadastros/${alvo.preCadastroId}/${acao}`, { metodo: "POST", corpo });
    resolvendo = false;
    if (!x.ok) { if (aberto === alvo) erroResolver = x.mensagem; else if (!x.jaAvisado) ponte().avisar(`${alvo.nome}: ${x.mensagem}`, "erro"); if (x.status === 409 || acao === "aceitar") void carregar(); return; }   // recusado, o aceite pode ter achado outra pendência: a lista a traz
    ponte().avisar(acao === "descartar" ? "Pré-cadastro descartado." : x.dados.matricula ? `Entrou no rol com a matrícula ${x.dados.matricula}.` : (x.dados.mensagem ?? "Salvo. Ainda falta resolver o resto."), "sucesso");
    if (aberto === alvo) void seguir(alvo); else void carregar();
    void lerContadores();
    if (acao === "descartar" && verDescartados) void lerDescartados();
  }

  // descartar vários de uma vez (#338): só os que vieram pelo site e que a pessoa pode resolver, até 200 (o máximo do servidor)
  const VARIOS = 200;
  const FALSO = "Cadastro falso";   // o mesmo do servidor (MOTIVO_FALSO, em api/shared/preCadastro.js): com ele, o descarte devolve a vaga no limite do dia
  let varios = $state<"" | "escolher" | "confirmar">("");
  let barra = $state<HTMLElement>();
  const marcados = new SvelteSet<number>();
  const doSite = $derived(fila.filter((p) => p.origem === "SITE" && p.podeResolver !== false));
  const comAtencao = $derived(doSite.filter((p) => p.conferirAtencao));
  const escolhidos = $derived(doSite.filter((p) => marcados.has(p.preCadastroId)));
  async function irParaBarra() { await tick(); barra?.focus({ preventScroll: true }); barra?.scrollIntoView({ block: "nearest" }); }
  async function abrirVarios() {
    aberto = null; avisoFora = ""; erroResolver = ""; marcados.clear(); comp.motivo = "";
    varios = "escolher";
    // a tela mostra 50 por vez: aqui, os 200 que cabem num descarte
    if (limite < VARIOS && filaTotal > limite) { limite = VARIOS; await carregar(true); }
    void irParaBarra();
  }
  async function fecharVarios() {
    varios = ""; erroResolver = ""; marcados.clear();
    await tick();
    raiz?.querySelector<HTMLElement>("[data-varios] button")?.focus();
  }
  function marcar(lista: readonly PreCadastro[]) { marcados.clear(); for (const p of lista.slice(0, VARIOS)) marcados.add(p.preCadastroId); }
  function alternar(p: PreCadastro) {
    if (marcados.delete(p.preCadastroId)) return;
    if (escolhidos.length < VARIOS) marcados.add(p.preCadastroId); else ponte().avisar(`Até ${VARIOS} de cada vez.`);
  }
  function passoVarios(passo: "escolher" | "confirmar") { erroResolver = ""; varios = passo; void irParaBarra(); }
  async function descartarVarios() {
    if (resolvendo) return;
    resolvendo = true; erroResolver = "";
    const x = await pedir<{ descartados: number; ficaram: number }>("/pre-cadastros/varios/descartar", { metodo: "POST",
      corpo: { itens: escolhidos.map((p) => ({ id: p.preCadastroId, versao: p.versao })), motivo: comp.motivo.trim() } });
    resolvendo = false;
    if (!x.ok) { erroResolver = x.mensagem; if (x.status === 409) void carregar(); return; }
    const { descartados: n, ficaram } = x.dados;
    ponte().avisar(`${numero(n)} ${plural(n, "cadastro descartado", "cadastros descartados")}.${ficaram ? ` ${numero(ficaram)} ${plural(ficaram, "ficou na fila: mudou", "ficaram na fila: mudaram")} enquanto você olhava.` : ""}`, "sucesso");
    marcados.clear(); comp.motivo = "";
    varios = "escolher";
    void lerContadores();
    if (verDescartados) void lerDescartados();
    await carregar();
    if (doSite.length) void irParaBarra(); else void fecharVarios();
  }
</script>

{#snippet cartao(p: PreCadastro)}
  {@const o = origemDe(p.origem)}
  {@const marcado = marcados.has(p.preCadastroId)}
  <button type="button" class="card" data-id={p.preCadastroId} class:sel={aberto?.preCadastroId === p.preCadastroId || (varios && marcado)} role={varios ? "checkbox" : undefined}
    aria-checked={varios ? marcado : undefined} disabled={!!varios && (varios === "confirmar" || !doSite.includes(p))} onclick={() => (varios ? alternar(p) : void abrir(p))}>
    <strong>{#if varios && doSite.includes(p)}<span class="caixa" class:marcado>{#if marcado}<Icone nome="check" tam={14} traco={3} />{/if}</span>{/if}{nomeComIdade(p)}</strong>
    {#if p.conferirAtencao}<Chip tom="pendente">conferir com atenção</Chip>{/if}
    <span class="origem"><Icone nome={o.icone} tam={15} traco={2} />{o.texto}</span>
    <span class="falta">{oQueFalta(p)}</span>
    <small>{haQuanto(p.criadoEm)} · {comAPessoa(p) ? `e-mail enviado ${haQuanto(p.pedidoPessoa?.em ?? p.criadoEm)}` : p.podeResolver === false ? "a Geral resolve" : ehParecida(p) ? "você: é a mesma pessoa?" : "você"}{sessao.geral || congs.length > 1 ? ` · ${p.congregacao ?? ""}` : ""}</small>
  </button>
{/snippet}

{#snippet resolverPainel()}
  {#if aberto}
    <section class="resolver" tabindex="-1" bind:this={painel} aria-label="Resolver o cadastro de {aberto.nome}">
      <div class="r-topo"><strong>{aberto.nome}</strong><button type="button" class="fechar" aria-label="Fechar" onclick={() => void fechar()}><Icone nome="fechar" tam={18} traco={2.4} /></button></div>
      <ul class="pend">{#each aberto.pendencias ?? [] as x (x.codigo)}<li>{x.rotulo} <small>· {x.quem}</small></li>{/each}</ul>
      {#if aberto.repetido && "matricula" in aberto.repetido}
        {@const rep = aberto.repetido}
        {#if rep.volta}
          {@const id = aberto.preCadastroId}
          <Aviso tom="info"><strong>É uma volta:</strong> {rep.nome} (matrícula {rep.matricula}{rep.congregacao ? `, ${rep.congregacao}` : ""}) saiu do rol.
            {#snippet acao()}<Botao tipo="ouro" tam="pequeno" onclick={() => ir({ tela: "volta", id })}>Ver a volta</Botao>{/snippet}
          </Aviso>
        {:else}<Aviso tom="alerta">Parece com <strong>{rep.nome}</strong> (matrícula {rep.matricula}{rep.congregacao ? `, ${rep.congregacao}` : ""}).
          {#snippet acao()}<Botao tipo="linha" tam="pequeno" onclick={() => ir({ tela: "ficha", id: rep.matricula, secao: "resumo" })}>Ver a ficha</Botao>{/snippet}
        </Aviso>{/if}
      {:else if aberto.repetido && "foraDoEscopo" in aberto.repetido}
        <Aviso tom="alerta">{aberto.repetido.mensagem}</Aviso>
      {:else if aberto.repetido}
        <Aviso tom="alerta">Este cadastro repete outro pré-cadastro que ainda está aberto: corrija junto com o mais antigo.</Aviso>
      {/if}
      {#if aberto.conferirAtencao}<Aviso tom="alerta"><strong>Confira com atenção.</strong> O site não conseguiu confirmar este envio. Pode ser um celular antigo: antes de aceitar, fale com a pessoa.</Aviso>{/if}
      {#if aberto.origem === "SITE"}
        {@const anos = idade(aberto.dataNascimento)}
        <div class="r-dados">
          <Dado rotulo="Nascimento" valor={anos === null ? null : `${dataBr(aberto.dataNascimento)} · ${anos} ${plural(anos, "ano", "anos")}`} vazio="não informado" />
          <Dado rotulo="CPF" valor={aberto.cpfMascarado} vazio="não informado" />
          <Dado rotulo="Celular" valor={telefoneBr(aberto.telefone)} vazio="não informado" />
          <Dado rotulo="E-mail" valor={aberto.email} vazio="não informado" />
          <Dado rotulo="Sexo" valor={aberto.sexo === "F" ? "Feminino" : aberto.sexo === "M" ? "Masculino" : null} vazio="não informado" />
          <Dado rotulo="Estado civil" valor={estadoCivil(aberto.estadoCivil, aberto.sexo)} vazio="não informado" />
          <Dado rotulo="Congregação" valor={aberto.congregacao ? nomeDaCongregacao(aberto.congregacao) : null} vazio="não informada" />
        </div>
      {/if}
      {#if aberto.podeResolver !== false}
        <div class="r-campos">
          {#if tem("CONGREGACAO_FECHADA")}
            <Escolha rotulo="Escolha a congregação" estilo="campo" larga valor={comp.congregacaoId || null} opcoes={abertas.map((c) => ({ valor: c.congregacaoId, rotulo: nomeDaCongregacao(c.nome) }))} onescolher={(v) => { comp.congregacaoId = v ?? 0; erroResolver = ""; }} />
            {#if falhasCatalogo.destinos}<p class="erro" role="alert">{falhasCatalogo.destinos}</p>{/if}
          {/if}
          {#if tem("FALTA_NOME")}<Campo rotulo="Nome completo" valor={comp.nome} oninput={(v) => (comp.nome = v)} />{/if}
          {#if tem("FALTA_CPF")}<Campo rotulo="CPF" valor={comp.cpf} oninput={(v) => (comp.cpf = v)} inputmode="numeric" />{/if}
          {#if tem("FALTA_EMAIL")}<Campo rotulo="E-mail" tipo="email" valor={comp.email} oninput={(v) => (comp.email = v)} />{/if}
          {#if tem("FALTA_NASCIMENTO")}<Campo rotulo="Nascimento" tipo="date" valor={comp.dataNascimento} oninput={(v) => (comp.dataNascimento = v)} />{/if}
          {#if tem("FALTA_SEXO")}<Opcoes rotulo="Sexo" valor={comp.sexo || null} opcoes={[{ valor: "F", rotulo: "Feminino" }, { valor: "M", rotulo: "Masculino" }]} onescolher={(v) => (comp.sexo = v)} />{/if}
          {#if tem("FALTA_ESTADO_CIVIL")}<Escolha rotulo="Estado civil" estilo="campo" larga valor={comp.estadoCivil || null} opcoes={Object.entries(ESTADO_CIVIL).map(([v, [m]]) => ({ valor: v, rotulo: m }))} onescolher={(v) => (comp.estadoCivil = v ?? "")} />{/if}
          {#if tem("MENOR_DE_IDADE")}<label class="conf"><input type="checkbox" bind:checked={comp.responsavel} /> O responsável pela criança consentiu.</label>{/if}
          {#if tem("POSSIVEL_REPETICAO")}<label class="conf"><input type="checkbox" bind:checked={comp.naoRepete} /> Conferi: não é a mesma pessoa da ficha parecida.</label>{/if}
        </div>
        {#if erroResolver}<p class="erro" role="alert">{erroResolver}</p>{/if}
        {#if comAPessoa(aberto)}<Aviso tom="info">A pessoa recebeu o e-mail para completar (o link vale até {dataBr(aberto.pedidoPessoa?.expiraEm ?? "")}). Você pode completar aqui mesmo assim.</Aviso>
        {:else if podePedirAPessoa(aberto)}<div class="r-pessoa"><Botao tipo="linha" icone="envelope" ocupado={pedindo} onclick={() => void pedirAPessoa()}>Pedir à pessoa pelo e-mail</Botao><small>Ela completa o que é dela num link que vale 7 dias.</small></div>{/if}
        {#if aberto.origem === "SITE"}<div class="r-pessoa"><Botao tipo="linha" onclick={() => (comp.motivo = FALSO)}>É cadastro falso</Botao><small>Escreve o motivo; depois, toque em Descartar.</small></div>{/if}
        <div class="r-acoes">
          <Campo rotulo="Motivo para descartar" opcional valor={comp.motivo} oninput={(v) => (comp.motivo = v)} />
          <div class="r-botoes">
            <Botao tipo="linha" desligado={!comp.motivo.trim()} ocupado={resolvendo} onclick={() => void resolver("descartar")}>Descartar</Botao>
            <Botao tipo="ouro" icone="check" ocupado={resolvendo} onclick={() => void resolver(aberto && soAceitar(aberto) ? "aceitar" : "completar")}>{soAceitar(aberto) ? "Aceitar" : "Completar e aceitar"}</Botao>
          </div>
        </div>
      {:else}
        <p class="nota">Este cadastro é de outra congregação: quem completa é a secretaria de lá (ou a Geral).</p>
      {/if}
    </section>
  {:else if avisoFora}
    <Aviso tom="erro">{avisoFora}</Aviso>
  {/if}
{/snippet}

<!-- com mais de 50: quantos estão na tela e em que ordem (em cima); o "Ver mais", no fim da lista -->
{#snippet quantos()}
  {#if filaTotal > PASSO}<p class="quantos" role="status">{parcial ? `Mostrando ${numero(fila.length)} de ${numero(filaTotal)}: primeiro os que repetem outro cadastro, depois os mais antigos.${fila.length >= TETO ? " Os outros aparecem conforme você resolve estes." : ""}` : `Mostrando todos os ${numero(filaTotal)}.`}</p>{/if}
{/snippet}
{#snippet maisDaFila()}
  {#if limite < Math.min(filaTotal, TETO)}<div data-mais="fila"><Botao tipo="linha" largo ocupado={trazendo === "fila"} onclick={() => void verMais("fila")}>Ver mais {numero(Math.min(PASSO, filaTotal - limite))}</Botao></div>{/if}
{/snippet}

<!-- descartar vários de uma vez (#338): primeiro escolhe (tocando nos cartões ou pelos botões), depois confirma com o motivo -->
{#snippet descarteDeVarios()}
  {#if !varios}
    {#if doSite.length > 1}<div data-varios><Botao tipo="linha" largo={celular} onclick={() => void abrirVarios()}>Descartar vários do site</Botao></div>{/if}
  {:else}
    <section class="varios" tabindex="-1" bind:this={barra} aria-label="Descartar vários do site">
      {#if varios === "escolher"}
        <div class="r-topo"><strong role="status">{escolhidos.length ? `${numero(escolhidos.length)} ${plural(escolhidos.length, "escolhido", "escolhidos")}` : "Toque nos cadastros falsos"}</strong>
          <button type="button" class="fechar" aria-label="Fechar" onclick={() => void fecharVarios()}><Icone nome="fechar" tam={18} traco={2.4} /></button></div>
        <div class="v-botoes">
          <Botao tam="pequeno" onclick={() => marcar(doSite)}>Todos do site ({numero(Math.min(doSite.length, VARIOS))})</Botao>
          {#if comAtencao.length}<Botao tam="pequeno" onclick={() => marcar(comAtencao)}>Só "conferir com atenção" ({numero(Math.min(comAtencao.length, VARIOS))})</Botao>{/if}
          {#if escolhidos.length}<Botao tam="pequeno" onclick={() => marcados.clear()}>Desmarcar</Botao>{/if}
          <span class="v-fim"><Botao tipo="perigo" tam="pequeno" desligado={!escolhidos.length} onclick={() => passoVarios("confirmar")}>Descartar{escolhidos.length ? ` ${numero(escolhidos.length)}` : ""}</Botao></span>
        </div>
      {:else}
        <strong>Descartar {numero(escolhidos.length)} {plural(escolhidos.length, "cadastro", "cadastros")} do site?</strong>
        <p class="nota">{plural(escolhidos.length, "Ele sai", "Eles saem")} da fila e {plural(escolhidos.length, "não volta", "não voltam")}. Por 7 dias, {plural(escolhidos.length, "aparece", "aparecem")} em "Descartados".</p>
        <div class="r-pessoa"><Botao tipo="linha" desligado={resolvendo} onclick={() => (comp.motivo = FALSO)}>{plural(escolhidos.length, "É cadastro falso", "São cadastros falsos")}</Botao><small>Escreve o motivo; depois, toque em Sim, descartar.</small></div>
        <Campo rotulo="Motivo" valor={comp.motivo} oninput={(v) => (comp.motivo = v)} />
        <div class="v-botoes">
          <Botao tipo="perigo" desligado={!comp.motivo.trim() || !escolhidos.length} ocupado={resolvendo} onclick={() => void descartarVarios()}>Sim, descartar</Botao>
          <Botao desligado={resolvendo} onclick={() => passoVarios("escolher")}>Voltar</Botao>
        </div>
      {/if}
      {#if erroResolver}<p class="erro" role="alert">{erroResolver}</p>{/if}
    </section>
  {/if}
{/snippet}

<!-- os descartados dos últimos 7 dias, só para ler: quem descartou, o motivo e o contato, para refazer pelo Cadastro rápido se foi engano -->
{#snippet osDescartados()}
  <section class="descartados">
    <button type="button" class="mais" aria-expanded={verDescartados} onclick={alternarDescartados}>{verDescartados ? "Esconder os descartados" : "Descartados em 7 dias"}</button>
    {#if verDescartados}
      {#if falhouDescartados}<Estado tipo="erro" texto="Não deu para ler os descartados." ontentar={() => void lerDescartados()} />
      {:else if !descartados}<Estado tipo="carregando" linhas={2} />
      {:else}
        <p class="nota">{descartados.total ? 'Foi engano? Faça de novo pelo "Cadastro rápido".' : "Ninguém nos últimos 7 dias."}{descartados.total > descartados.itens.length ? ` Mostrando os ${numero(descartados.itens.length)} mais novos de ${numero(descartados.total)}.` : ""}</p>
        <ul>
          {#each descartados.itens as p (p.preCadastroId)}
            <li tabindex="-1"><strong>{nomeComIdade(p)}</strong><span>{p.motivoDescarte || "sem motivo escrito"} · {haQuanto(p.decididoEm)}{p.descartadoPor ? `, por ${p.descartadoPor}` : ""}</span>
              <small>{[origemDe(p.origem).texto, p.dataNascimento ? `nascimento ${dataBr(p.dataNascimento)}` : "", telefoneBr(p.telefone), p.email, p.congregacao].filter(Boolean).join(" · ")}</small></li>
          {/each}
        </ul>
        {#if limiteDescartados < Math.min(descartados.total, TETO)}<div data-mais="descartados"><Botao tipo="linha" largo ocupado={trazendo === "descartados"} onclick={() => void maisDescartados()}>Ver mais {numero(Math.min(PASSO, descartados.total - limiteDescartados))}</Botao></div>{/if}
      {/if}
    {/if}
  </section>
{/snippet}

<!-- quem entrou sozinho ou pelo site nos últimos 7 dias (tocar abre a ficha): a 4ª coluna do notebook; no celular, embaixo da lista (#163) -->
{#snippet entraram()}
  <section class="col"><h2><i class="d verde"></i>Entraram sozinhos ou pelo site em 7 dias{#if sozinhosTotal !== null}<span class="sv-num">{numero(sozinhosTotal)}</span>{/if}</h2>
    <div class="entraram">
      {#each verTodos ? sozinhos : sozinhos.slice(0, 3) as p (p.preCadastroId)}
        {@const o = origemDe(p.origem)}
        <button type="button" class="ent" data-id={p.preCadastroId} onclick={() => p.matricula && ir({ tela: "ficha", id: p.matricula, secao: "resumo" })}>
          <Avatar nome={p.nome} tam={30} /><span><strong>{p.nome}</strong><small>{o.texto}{p.matricula ? ` · matrícula ${p.matricula}` : ""} · {haQuanto(p.decididoEm)}</small></span><span class="ok"><Icone nome="check" tam={16} traco={2.6} /></span>
        </button>
      {:else}{#if sozinhosTotal === null}<Estado tipo="erro" texto="Não deu para ler quem entrou." ontentar={() => void carregar()} />{:else}<p class="vazio">Ninguém nos últimos 7 dias.</p>{/if}{/each}
      {#if verTodos && limiteSozinhos < Math.min(sozinhosTotal ?? 0, TETO)}<div data-mais="sozinhos"><Botao tipo="linha" largo ocupado={trazendo === "sozinhos"} onclick={() => void verMais("sozinhos")}>Ver mais {numero(Math.min(PASSO, (sozinhosTotal ?? 0) - limiteSozinhos))}</Botao></div>{/if}
      {#if sozinhos.length > 3}<button type="button" class="mais" aria-expanded={verTodos} onclick={() => (verTodos = !verTodos)}>{verTodos ? "Mostrar menos" : `+ ${numero((sozinhosTotal ?? 0) - 3)} mais em 7 dias`}</button>{/if}
    </div></section>
{/snippet}

<div class="fila" class:celular bind:this={raiz}>
  {#if !celular}
    <Cabecalho titulo="Esteira de cadastros" {sub}>
      {#snippet acoes()}
        <Botao tipo="linha" icone="mais" onclick={() => ir({ tela: "rapido" })}>Cadastro rápido</Botao>
        {#if presoNaCongregacao() && congs.length === 1 && congs[0]}<Escolha rotulo={nomeDaCongregacao(congs[0].nome)} icone="cadeado" estilo="trava" valor={null} opcoes={[]} onescolher={() => {}} />{/if}
      {/snippet}
    </Cabecalho>
  {/if}
  <div class="regra"><Icone nome="check" tam={18} traco={2.6} /><span><strong>Entra sozinho</strong> quem tem 18 anos ou mais, chega com o mínimo (nome, CPF, e-mail, nascimento, sexo, estado civil e congregação) e não repete nem parece com ninguém: a matrícula nasce na hora. O sistema não avisa a pessoa: a secretaria passa a matrícula para ela criar a senha em "Primeiro acesso". <strong>Quem vem pelo site espera a secretaria aceitar.</strong> O Cadastro rápido sempre vai para a fila.</span></div>
  {#if erro}<Estado tipo="erro" texto={erro} ontentar={() => void carregar()} />
  {:else if carregando && !fila.length}<Estado tipo="carregando" linhas={5} />
  {:else}
    {#if celular}
      <div class="esteira" aria-label="O caminho do cadastro: quem entrou sozinho ou pelo site nos últimos 7 dias e quem está na fila">
        <div><strong class="sv-num">{sozinhosTotal === null ? "–" : numero(filaTotal + sozinhosTotal)}</strong><span>ao todo</span></div><Icone nome="seta" tam={14} traco={2} />
        <div><strong class="sv-num">{sozinhosTotal === null ? "–" : numero(sozinhosTotal)}</strong><span>sozinhos ou site em 7 dias</span></div><Icone nome="seta" tam={14} traco={2} />
        <div class="ouro"><strong class="sv-num">{numero(filaTotal)}</strong><span>com pendência</span></div>
      </div>
      <Botao tipo="linha" icone="mais" largo onclick={() => ir({ tela: "rapido" })}>Cadastro rápido</Botao>
      {@render descarteDeVarios()}
      {@render quantos()}
      <div class="lista-cel">
        {#each fila as p (p.preCadastroId)}{@render cartao(p)}{:else}<Estado tipo="vazio" texto="Nenhum cadastro com pendência." />{/each}
      </div>
    {:else}
      {@render descarteDeVarios()}
      {@render quantos()}
      <div class="quadro">
        <section class="col"><h2><i class="d marrom"></i>Você confere e aceita<span class="sv-num">{conta(voceCompleta.length)}</span></h2>
          {#each voceCompleta as p (p.preCadastroId)}{@render cartao(p)}{:else}<p class="vazio">{parcial ? NADA_POR_ENQUANTO : "Nada aqui."}</p>{/each}</section>
        <section class="col"><h2><i class="d azul"></i>Falta dado: a pessoa completa<span class="sv-num">{conta(pessoaCompleta.length)}</span></h2>
          {#each pessoaCompleta as p (p.preCadastroId)}{@render cartao(p)}{:else}<p class="vazio">{parcial ? NADA_POR_ENQUANTO : 'Ninguém esperando. Abra um cadastro que tem e-mail e use "Pedir à pessoa".'}</p>{/each}</section>
        <section class="col"><h2><i class="d vermelho"></i>Parecida com outra ficha<span class="sv-num">{conta(parecidas.length)}</span></h2>
          {#each parecidas as p (p.preCadastroId)}{@render cartao(p)}{:else}<p class="vazio">{parcial ? NADA_POR_ENQUANTO : "Nada aqui."}</p>{/each}</section>
        {@render entraram()}
      </div>
    {/if}
    <!-- o cadastro aberto fica num lugar só, nos dois desenhos: trocar de desenho não o monta de novo (#319) -->
    {@render maisDaFila()}
    {@render resolverPainel()}
    {#if celular}{@render entraram()}{/if}
    {@render osDescartados()}
  {/if}
</div>

<style>
  .fila { display: flex; flex-direction: column; gap: 14px; }
  .regra { display: flex; align-items: flex-start; gap: 10px; padding: 10px 14px; border-radius: 12px; background: var(--sv-ok-caixa); border: 1px solid var(--sv-ok-borda); color: var(--sv-ok); }
  .regra span { flex: 1; font-size: 13.5px; line-height: 1.45; color: var(--sv-texto); }
  .regra strong { color: var(--sv-titulo); }
  .quadro { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; align-items: start; }
  .col { background: var(--sv-linha); border-radius: var(--sv-raio); padding: 10px; display: flex; flex-direction: column; gap: 8px; }
  .col h2 { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 700; color: var(--sv-titulo); padding: 2px 4px 4px; }
  .col h2 span { margin-left: auto; color: var(--sv-suave); font-size: 13px; }
  .d { width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex: none; }
  .marrom { background: #B45309; } .azul { background: #1D4ED8; } .vermelho { background: #B91C1C; } .verde { background: #15803D; }
  .card { display: flex; flex-direction: column; gap: 4px; text-align: left; background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 12px; cursor: pointer; width: 100%; transition: border-color .15s ease, transform .12s ease; }
  .card:active { transform: scale(.98); }
  .card.sel { border-color: var(--sv-ouro); box-shadow: 0 0 0 2px var(--sv-ouro); }
  .card strong { font-size: 15px; color: var(--sv-titulo); }
  .card:disabled { opacity: .5; cursor: default; }
  .card > :global(.chip) { align-self: flex-start; }
  .caixa { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; margin-right: 8px; vertical-align: -4px; border: 2px solid var(--sv-campo-borda); border-radius: 6px; background: var(--sv-sup); }
  .caixa.marcado { background: var(--sv-ouro); border-color: var(--sv-ouro); color: #0A2342; }
  .varios { position: sticky; top: 80px; z-index: 4; background: var(--sv-sup); border: 2px solid var(--sv-ouro); border-radius: var(--sv-raio); padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; outline: none; }
  .celular .varios { top: 60px; }
  .varios strong { font-size: 16px; color: var(--sv-titulo); }
  .v-botoes { display: flex; flex-wrap: wrap; gap: 8px; }
  .v-fim { margin-left: auto; }
  .origem { display: flex; align-items: center; gap: 6px; font-size: 13.5px; color: var(--sv-texto); }
  .falta { font-size: 13.5px; font-weight: 700; color: var(--sv-pend); }
  .card small { font-size: 12.5px; color: var(--sv-suave); }
  .quantos { font-size: 13.5px; line-height: 1.4; color: var(--sv-texto); }
  .vazio { font-size: 13px; color: var(--sv-suave); padding: 6px 4px; }
  .entraram { background: var(--sv-sup); border: 1px solid var(--sv-borda); border-radius: 12px; padding: 4px 12px; display: flex; flex-direction: column; }
  .ent { display: flex; align-items: center; gap: 10px; padding: 9px 0; border: 0; border-top: 1px solid var(--sv-linha); background: transparent; text-align: left; cursor: pointer; }
  .ent:first-child { border-top: 0; }
  .ent span:nth-child(2) { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .ent strong { font-size: 14px; color: var(--sv-titulo); }
  .ent small { font-size: 12.5px; color: var(--sv-suave); }
  .ok { color: var(--sv-ok); display: flex; }
  .mais { border: 0; background: transparent; text-align: left; cursor: pointer; min-height: 44px; font-size: 13px; font-weight: 700; color: var(--sv-link); padding: 8px 0; border-top: 1px solid var(--sv-linha); }
  .resolver { background: var(--sv-sup); border: 2px solid var(--sv-ouro); border-radius: var(--sv-raio); padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; max-width: 760px; }
  .descartados .mais { border-top: 0; }
  .descartados ul { margin: 6px 0 0; padding: 0; list-style: none; max-width: 760px; }
  .descartados li { display: flex; flex-direction: column; gap: 2px; padding: 10px 0; border-top: 1px solid var(--sv-borda); font-size: 13.5px; color: var(--sv-texto); overflow-wrap: anywhere; }
  .descartados strong { font-size: 15px; color: var(--sv-titulo); }
  .descartados small { font-size: 12.5px; color: var(--sv-suave); }
  .resolver { scroll-margin-top: 84px; outline: none; }
  .r-dados { display: grid; grid-template-columns: 1fr 1fr; column-gap: 24px; }
  .r-dados :global(.rot) { width: 92px; }
  .r-topo { display: flex; align-items: center; }
  .r-topo strong { flex: 1; font-size: 17px; color: var(--sv-titulo); }
  .fechar { border: 0; background: transparent; color: var(--sv-suave); cursor: pointer; display: flex; padding: 6px; }
  .pend { margin: 0; padding-left: 18px; font-size: 14px; color: var(--sv-texto); display: flex; flex-direction: column; gap: 3px; }
  .pend small { color: var(--sv-suave); }
  .r-campos { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .conf { display: flex; gap: 8px; align-items: center; font-size: 14px; color: var(--sv-texto); grid-column: 1 / -1; }
  .r-acoes { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; border-top: 1px solid var(--sv-linha); padding-top: 12px; }
  .r-acoes > :global(.campo) { flex: 1; min-width: 200px; }
  .r-botoes { display: flex; gap: 8px; }
  .erro { color: var(--sv-atr); font-weight: 600; font-size: 14px; }
  .nota { font-size: 13.5px; color: var(--sv-suave); }
  .esteira { display: flex; align-items: center; gap: 4px; color: var(--sv-suave); }
  .esteira div { flex: 1; min-width: 0; border-radius: 10px; padding: 8px 10px; background: var(--sv-sup); border: 1px solid var(--sv-borda); display: flex; flex-direction: column; }
  .esteira div.ouro { background: var(--sv-ouro); border-color: var(--sv-ouro); }
  .esteira strong { font-size: 19px; font-weight: 800; color: var(--sv-titulo); }
  .esteira .ouro strong, .esteira .ouro span { color: #0A2342; }
  .esteira span { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .03em; color: var(--sv-suave); }
  .lista-cel { display: flex; flex-direction: column; gap: 8px; }
  .celular .r-campos, .celular .r-dados { grid-template-columns: 1fr; }
  @media (max-width: 1100px) { .quadro { grid-template-columns: 1fr 1fr; } }
  .r-pessoa { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
  .r-pessoa small { color: var(--sv-suave); font-size: 12.5px; }
</style>
