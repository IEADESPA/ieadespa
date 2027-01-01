<!-- 4. PREENCHER O CARGO / PÔR O DIRIGENTE (r32-posse, r32PorForm; a regra de 24/11: vale no cadastro, e o termo corre depois). O cargo vago já vem
     escrito (o "Preencher ›" da diretoria); "Quem" é procurado no cadastro de membros; "Começa em" hoje e "Termina em" 31/12 (a virada do ano; de 20 a 31/12 vem 01/01, comeco.ts).
     Quem põe cada cargo, o servidor confere de novo (shared/estrutura.js). As linhas do termo de posse (F4; r32, com a r34 e a r35: a senha, e o
     Presidente e o Secretário Geral assinam na página deles) valem para os cargos da congregação e da área (os da Geral não têm termo). O "com o
     acesso de..." (r32) desde a F5, o acesso pelo cargo, que vale quando a pessoa aceita o termo. A posse não mexe na senha dela (a senha nunca cai por
     causa de cargo: decisão final do Presidente de 08/12/2026).
     F6d (r36-varios, "Pôr no cargo: pastor da Área 4"): quem já tem um cargo ganha o outro, cada um no nível dele. Escolhida a pessoa, o servidor diz os
     cargos que ela já tem (GET estrutura/candidatos/{membroId}); com algum, a tela vira "Pôr no cargo": o aviso, "Como fica o acesso do João" (módulo,
     hoje, com o novo cargo, pelo cargo de), a regra "Um cargo não alarga o outro" e o que vai acontecer. Sem cargo nenhum, a tela de sempre.
     F6e (r36-vago "novo2", "Escolher o novo 2º tesoureiro"): o 2º vago porque o 2º subiu a 1º. O cargo ("vago desde 01/02, quando a Sueli subiu") e a
     congregação com o cadeado e a busca à esquerda; "Quem a busca achou" (só membros; o escolhido marcado, quem ainda não tem os 90 dias com o
     cadeado) e o que vai acontecer à direita; "Pôr no cargo". As datas do mandato continuam (dúvida 12: sem elas não há como pôr o fim).
     #325 (pedido dele de 30/12/2026): quem veio da planilha e ainda não tem a ficha completa aparece na busca com "falta completar a ficha"; escolhida, os
     campos que faltam abrem ali mesmo e um botão só completa a ficha (POST arrolamento/completar) e põe no cargo (POST estrutura/mandatos). Quem não
     completa cadastro vê a quem pedir. -->
<script lang="ts">
  import { untrack } from "svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Avatar from "../../comum/Avatar.svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Icone from "../../comum/Icone.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import Chip from "../../comum/Chip.svelte";
  import CamposArrolamento from "../../comum/CamposArrolamento.svelte";
  import { formInicial, montarEnvio, type CampoComErro, type FormCompletar } from "../../comum/arrolamento";
  import { pedir, qs } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import { dataBr, numero, primeiroNome } from "../../comum/formato";
  import { voltar, inicio as inicioDoModulo } from "../estado.svelte";
  import { cargoEmMinusculas } from "../perfis";
  import { avisoDoFim, comecoDoCargo, jaEDeAlguem } from "../comeco";
  import { fichaCompletaSemCargo, impedimento } from "../completarNoCargo";
  import type { AlvoPosse, Candidato, FichaACompletar, JaTem, PosseFeita } from "../tipos";

  interface Props { alvo: AlvoPosse; celular: boolean; onnome?: (nome: string) => void }
  let { alvo, celular, onnome }: Props = $props();

  const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // a data do servidor (Brasília); o relógio do aparelho só se o início ainda não chegou
  const hoje = inicioDoModulo.dados?.hoje ?? isoLocal(new Date());
  const ehDirigente = $derived(alvo.lugarTipo === "CONGREGACAO" && alvo.rotulo === "Dirigente");
  const cargoMinusculo = $derived(alvo.rotulo.charAt(0).toLowerCase() + alvo.rotulo.slice(1));
  // "1º tesoureiro de Vila Nova", "Dirigente de Monte Sião", "Secretário da Área 2", "Presidente"
  const cargoDoLugar = $derived(alvo.lugarTipo === "GLOBAL" ? alvo.rotulo
    : alvo.lugarTipo === "AREA" ? `${alvo.rotulo.replace(/ (da|de) área$/i, "")} da ${alvo.lugarNome}` : `${alvo.rotulo} de ${alvo.lugarNome}`);
  const cargoDoLugarMinusculo = $derived(cargoDoLugar.charAt(0).toLowerCase() + cargoDoLugar.slice(1));
  // F5 (r32-posse): o acesso que o cargo leva — "de dirigente de Monte Sião", "da tesouraria de Vila Nova", "da secretaria da Área 2"
  const acessoDe = $derived.by(() => {
    const funcao = cargoEmMinusculas(alvo.rotulo.replace(/^\d+º /, "").replace(/ (da|de) área$/i, ""));
    const de = /^secretári/.test(funcao) ? "da secretaria" : /^tesoureir/.test(funcao) ? "da tesouraria" : `de ${funcao}`;
    return `${de} ${alvo.lugarTipo === "AREA" ? "da" : "de"} ${alvo.lugarNome}`;
  });
  const titulo = $derived(ehDirigente ? `Pôr o dirigente de ${alvo.lugarNome}` : alvo.lugarTipo === "GLOBAL" ? `Preencher o cargo de ${alvo.rotulo}` : `Preencher o ${cargoDoLugarMinusculo}`);
  const nota = $derived(ehDirigente ? "O dirigente, o pastor de área ou a Geral põe, direto, sem esperar ninguém."
    : alvo.lugarTipo === "CONGREGACAO" ? "A diretoria da congregação, o dirigente ou a Geral põe; sem dirigente, também o pastor de área. Quem sair no meio do ano perde o cargo e o acesso na hora em que o novo é cadastrado."
    : alvo.lugarTipo === "AREA" ? (/^pastor de área$/i.test(alvo.rotulo) ? "O pastor de área, a Geral põe." : "A diretoria da área, o pastor de área ou a Geral põe.")
    : "Os cargos da Geral dão o acesso da Geral: põe quem tem, na Geral, a Estrutura e as Permissões.");

  // ---------- quem: a busca no cadastro (o servidor só devolve quem pode tomar posse deste cargo) ----------
  const MAXIMO = 15;   // quantos o servidor devolve (api/shared/estruturaDb.js, buscarCandidatos)
  let pessoa = $state<Candidato | null>(null);
  let busca = $state("");
  let achados = $state<Candidato[]>([]);
  let deFora = $state<readonly string[]>([]);   // ninguém daqui com esse nome: onde é membro quem tem (só de quem já se vê; o servidor decide)
  let buscando = $state(false);
  let erroBusca = $state("");
  let espera: ReturnType<typeof setTimeout> | undefined;
  let controle: AbortController | null = null;
  function procurar(v: string) {
    busca = v;
    recusa = "";
    clearTimeout(espera);
    controle?.abort();
    if (v.trim().length < 2) { achados = []; deFora = []; buscando = false; erroBusca = ""; return; }
    espera = setTimeout(() => void buscar(v.trim()), 250);
  }
  async function buscar(termo: string) {
    const c = new AbortController();
    controle = c;
    buscando = true; erroBusca = "";
    const r = await pedir<{ lista: Candidato[]; deFora?: readonly string[] }>("/estrutura/candidatos" + qs({ cargoId: alvo.cargoId, lugarTipo: alvo.lugarTipo, lugarId: alvo.lugarId ?? "", busca: termo }), { sinal: c.signal });
    if (c !== controle) return;
    buscando = false;
    if (!r.ok) { if (!r.cancelado) erroBusca = r.mensagem; return; }
    achados = [...r.dados.lista];
    deFora = r.dados.deFora ?? [];
  }
  // quem ainda não tem os 90 dias não é escolhido: a recusa aparece (r35-perfis) e a lista fica
  let recusa = $state("");
  function escolher(p: Candidato) {
    if (enviando) return;
    if (p.aindaNaoPode) { recusa = p.aindaNaoPode; return; }
    // r36-novo2: a lista fica, com o escolhido marcado, e a busca mostra o nome dele
    if (novo2) { pessoa = p; busca = p.nome; erro = ""; recusa = ""; }
    else { pessoa = p; achados = []; busca = ""; erro = ""; recusa = ""; }
    void lerJaTem(p);
  }
  function trocar() {
    if (enviando) return;
    pessoa = null; jaTem = null; completar = null; erro = "";
    controleJa?.abort();
  }

  const semTitulo = (n: string) => n.replace(/^(Pr|Pb|Ev|Dc)\.\s+/, "");
  // na lista (r35-perfis): "membro desde 03/05/2019" ou "membro há 78 dias · pode a partir de 13/02/2027", com a matrícula e a congregação (#325: entre
  // milhares de pessoas, é o que separa dois nomes iguais)
  const situacaoDe = (p: Candidato) => p.completar ? "falta completar a ficha"
    : p.podeAPartirDe ? `membro há ${p.diasDeMembro} dias · pode a partir de ${dataBr(p.podeAPartirDe)}`
    : p.membroDesde ? `membro desde ${dataBr(p.membroDesde)}` : p.funcao === "em comunhão" ? "membro em comunhão" : p.funcao;
  const subDaLista = (p: Candidato) => `matrícula ${numero(p.matricula)}${p.congregacao ? ` · ${p.congregacao}` : ""}${p.completar ? "" : ` · ${situacaoDe(p)}`}`;
  const subDe = (p: Candidato) => `matrícula ${numero(p.matricula)} · ${p.completar ? "veio da planilha" : p.funcao === "em comunhão" ? "membro em comunhão" : p.funcao}${p.congregacao ? ` · ${p.congregacao}` : ""}`;

  // ---------- as datas: hoje e a virada do ano ----------
  // a virada (r33-posse "virada"): o "Pôr o novo ›" já vem com o 01/01 do ano que vem (a tela é refeita a cada alvo: vale o primeiro)
  const comeco = untrack(() => comecoDoCargo(alvo, hoje));
  let inicio = $state(comeco);
  let fim = $state(`${comeco.slice(0, 4)}-12-31`);
  function mudouInicio(v: string) {
    inicio = v;
    // o mandato não passa da virada: "Começa em" noutro ano leva o "Termina em" para o 31/12 dele
    if (/^\d{4}-/.test(v) && fim.slice(0, 4) !== v.slice(0, 4)) fim = `${v.slice(0, 4)}-12-31`;
  }
  const naVirada = $derived(fim.slice(5) === "12-31");
  const acabaEm = $derived(avisoDoFim(hoje, inicio, fim));
  const tomado = $derived(jaEDeAlguem(alvo.proximo, inicio));
  const depois = $derived(inicio > hoje);
  const quando = $derived(depois ? `em ${dataBr(inicio).slice(0, 5)}` : "agora");
  const desdeQuando = $derived(depois ? `a partir de ${dataBr(inicio).slice(0, 5)}, com o termo aceito` : "desde o aceite");

  // ---------- o que vai acontecer ----------
  const artigo = (nome: string) => (/a$/i.test(primeiroNome(semTitulo(nome))) ? "a" : "o");
  const quem = $derived(pessoa ? `${artigo(pessoa.nome) === "a" ? "A" : "O"} ${primeiroNome(semTitulo(pessoa.nome))}` : "Quem você escolher");
  const ele = $derived(pessoa ? (artigo(pessoa.nome) === "a" ? "Ela" : "Ele") : "Quem você escolher");
  const comTermo = $derived(alvo.lugarTipo !== "GLOBAL");

  // ---------- F6d: a pessoa já tem cargo? (o servidor confere quem pode pôr e o alcance, como no "Dar a posse"; a falha deixa a tela de sempre) ----------
  let jaTem = $state<JaTem | null>(null);
  let controleJa: AbortController | null = null;
  async function lerJaTem(p: Candidato) {
    controleJa?.abort();
    const c = new AbortController();
    controleJa = c;
    jaTem = null; completar = null; fichaPronta = false;
    const r = await pedir<{ jaTem: JaTem | null; completar?: FichaACompletar }>(`/estrutura/candidatos/${p.membroId}` + qs({ cargoId: alvo.cargoId, lugarTipo: alvo.lugarTipo, lugarId: alvo.lugarId ?? "" }), { sinal: c.signal });
    if (c !== controleJa) return;
    if (!r.ok) { if (p.completar && !r.cancelado) erro = `${r.mensagem} Escolha a pessoa de novo.`; return; }
    jaTem = r.dados.jaTem && r.dados.jaTem.cargos.length ? r.dados.jaTem : null;
    completar = r.dados.completar ?? null;
    if (completar?.pode) { form = formInicial(completar.ficha); erroCampo = null; }
    fichaPronta = !completar;   // outra pessoa pode ter completado depois da busca
  }

  // ---------- #325: a ficha que falta completar ----------
  let completar = $state<FichaACompletar | null>(null);
  let form = $state<FormCompletar>({ situacao: "EM_COMUNHAO", formaAdmissao: "", dataAdmissao: "" });
  let erroCampo = $state<{ campo: CampoComErro; mensagem: string } | null>(null);
  let fichaPronta = $state(false);
  const falta = $derived(!!pessoa?.completar && !fichaPronta);
  const naoPode = $derived(completar?.pode ? impedimento(form, hoje) : "");
  // o botão só depois de saber o que falta; sem poder completar, ou com a situação ou a data que não deixa ter cargo, não há o que mandar
  const podeMandar = $derived(!!pessoa && !tomado && (!falta || (!!completar?.pode && !naoPode)));
  async function completarFicha(p: Candidato): Promise<boolean> {
    if (!completar?.pode) return false;
    const envio = montarEnvio(form, completar.ficha, hoje);
    if (!envio.ok) { erroCampo = { campo: envio.campo, mensagem: envio.mensagem }; return false; }
    const r = await pedir("/arrolamento/completar", { metodo: "POST", corpo: envio.corpo });
    if (!r.ok) {
      // 409: alguém completou neste meio-tempo; a pessoa é lida de novo, e o cargo fica para o próximo toque
      if (r.status === 409) await lerJaTem(p);
      erro = r.mensagem;
      return false;
    }
    completar = null; fichaPronta = true;
    return true;
  }
  // r36-varios: com quem já tem cargo, a trilha e o título do celular dizem "Pôr no cargo" (r36-novo2: o novo 2º também)
  $effect(() => { onnome?.(jaTem || novo2 ? "Pôr no cargo" : ""); });
  const juntar = (l: readonly string[]) => (l.length <= 1 ? l[0] ?? "" : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);
  // "O João já tem um cargo: 1º tesoureiro de Liberdade (nº 31). Ele continua; o novo cargo soma, cada um no nível dele." (r36)
  const avisoJa = $derived.by(() => {
    if (!jaTem) return null;
    const total = jaTem.cargos.length;
    const soCargos = jaTem.cargos.every((c) => !c.semCargo);
    const quanto = soCargos ? (total === 1 ? "um cargo" : `${total} cargos`) : total === 1 ? "um acesso dado pela Geral" : `${total} cargos e acessos`;
    return { forte: `${quem} já tem ${quanto}:`, resto: ` ${juntar(jaTem.cargos.map((c) => c.texto))}. ${total === 1 ? "Ele continua" : "Eles continuam"}; o novo cargo soma, cada um no nível dele.` };
  });
  const doNome = $derived(pessoa ? `${artigo(pessoa.nome) === "a" ? "da" : "do"} ${primeiroNome(semTitulo(pessoa.nome))}` : "");
  const doEle = $derived(pessoa && artigo(pessoa.nome) === "a" ? "dela" : "dele");
  // o cargo sem a posição e sem o nível: "pastor", "secretário" ("O acesso de pastor vale desde o aceite.")
  const liderGeral = $derived(alvo.rotulo.includes(" geral da "));   // o de um departamento (#194): sem cadeira
  const cargoSemNivel = $derived(cargoEmMinusculas(alvo.rotulo.replace(/^\d+º /, "").replace(/ (da|de) área$/i, "")));
  const acessosQueFicam = $derived.by(() => {
    if (!jaTem) return "";
    const l = jaTem.cargos.map((c) => c.acessoDe);
    return l.length === 1 ? `O acesso de ${l[0]} não muda nada enquanto isso.` : `Os acessos de ${juntar(l.map((x, i) => (i ? `de ${x}` : x)))} não mudam nada enquanto isso.`;
  });
  const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

  // ---------- F6e (r36-novo2): o novo 2º depois que o 2º subiu ----------
  const novo2 = $derived(!!alvo.subiu && alvo.posicao === 2 && alvo.lugarTipo !== "GLOBAL");
  // "Vila Nova (nº 7), Área 2" (a congregação que quem vê alcança; a área, o nome dela)
  const lugarLongo = $derived.by(() => {
    if (alvo.lugarTipo !== "CONGREGACAO") return alvo.lugarNome;
    const c = inicioDoModulo.dados?.congregacoes.find((x) => x.id === alvo.lugarId);
    return c ? `${c.nome}${c.numero ? ` (nº ${c.numero})` : ""}${c.areaNome ? `, ${c.areaNome}` : ""}` : alvo.lugarNome;
  });
  // "da Sueli" (de "a Sueli")
  const daQuemSubiu = $derived((alvo.subiu ?? "").replace(/^a /, "da ").replace(/^o /, "do "));

  // ---------- dar a posse ----------
  let erro = $state("");
  let enviando = $state(false);
  // a pessoa e as datas são as do toque: completar a ficha pode demorar, e até a resposta a tela não deixa trocar nada (#325)
  async function darPosse() {
    if (enviando) return;
    const p = pessoa;
    if (!p) { erro = "Escolha quem vai tomar posse."; return; }
    if (!inicio || !fim) { erro = "Preencha as datas do mandato."; return; }
    enviando = true; erro = "";
    const completou = falta;
    const corpo = { cargoId: alvo.cargoId, posicao: alvo.posicao, lugar: { tipo: alvo.lugarTipo, id: alvo.lugarId }, membroId: p.membroId, inicio, fim };
    if (completou && !(await completarFicha(p))) { enviando = false; return; }
    const r = await pedir<PosseFeita>("/estrutura/mandatos", { metodo: "POST", corpo });
    enviando = false;
    if (!r.ok) { erro = completou ? fichaCompletaSemCargo(r.mensagem) : r.mensagem; return; }
    ponte().avisar(`${completou ? "Ficha completa. " : ""}Pronto: ${artigo(r.dados.nome)} ${primeiroNome(semTitulo(r.dados.nome))} ${depois ? "será" : "é"} o ${cargoDoLugarMinusculo}${depois ? ` a partir de ${dataBr(inicio).slice(0, 5)}` : ""}.`, "sucesso");
    voltar();
  }
</script>

{#snippet campos()}
  {#if jaTem}
    <!-- r36-varios: o cargo e onde, cada um no seu campo, com o cadeado (já vêm escritos) -->
    <div class="campo">
      <span class="rot">O cargo</span>
      <div class="caixa fixa"><Icone nome="cadeado" tam={16} traco={2} /><span>{alvo.rotulo}</span></div>
    </div>
    <div class="campo">
      <span class="rot">Onde</span>
      <div class="caixa fixa"><Icone nome="igreja" tam={16} traco={2} /><span>{jaTem.onde}</span></div>
    </div>
  {:else}
    <div class="campo">
      <span class="rot">O cargo</span>
      <div class="caixa fixa"><Icone nome="maleta" tam={16} traco={2} /><span>{cargoDoLugar}{alvo.inicio ? ` · ${alvo.inicio.slice(0, 4)}` : alvo.vagoDesde ? ` · vago desde ${dataBr(alvo.vagoDesde).slice(0, 5)}` : " · vago"}</span></div>
    </div>
  {/if}
  <div class="campo">
    {#if pessoa}
      <span class="rot">Quem{#if !jaTem}<span class="sub">{" · procurado no cadastro de membros"}</span>{/if}</span>
      <div class="escolhido">
        <Avatar nome={semTitulo(pessoa.nome)} tam={30} cor="#15803D" />
        <span class="txt"><strong>{pessoa.nome}</strong><small class="sv-num">{jaTem && pessoa.membroDesde ? `membro desde ${pessoa.membroDesde.slice(0, 4)}` : subDe(pessoa)}</small></span>
        <button type="button" class="trocar" disabled={enviando} onclick={trocar}>Trocar</button>
      </div>
      {#if avisoJa}<Aviso><strong>{avisoJa.forte}</strong>{avisoJa.resto}</Aviso>{/if}
      {@render oQueFalta()}
    {:else}
      <label class="rot" for="posse-quem">Quem<span class="sub">{" · procurado no cadastro de membros"}</span></label>
      <div class="caixa busca"><Icone nome="busca" tam={16} traco={2} />
        <input id="posse-quem" type="search" placeholder="Nome ou matrícula" autocomplete="off" value={busca} oninput={(e) => procurar(e.currentTarget.value)} />
      </div>
      {#if recusa}
        <div class="recusa" role="alert"><Icone nome="alerta" tam={18} traco={2} /><span><strong>Ainda não pode.</strong>{recusa.replace(/^Ainda não pode\./, "")}</span></div>
      {/if}
      {#if erroBusca}<p class="msg erro" role="alert">{erroBusca}</p>
      {:else if buscando}<p class="msg">Procurando…</p>
      {:else if busca.trim().length >= 2 && !achados.length}{@render ninguem()}{/if}
      {#if achados.length}
        <ul class="achados">
          {#each achados as p (p.membroId)}
            <li><button type="button" class:trancado={!!p.aindaNaoPode} disabled={enviando} onclick={() => escolher(p)}><Avatar nome={semTitulo(p.nome)} tam={28} cor="#15803D" /><span class="txt"><strong>{p.nome}</strong><small class="sv-num">{subDaLista(p)}</small>{#if p.completar}<small class="falta">{situacaoDe(p)}</small>{/if}</span>{#if p.aindaNaoPode}<span class="cadeado" title="Ainda não tem os 90 dias de membro"><Icone nome="cadeado" tam={15} traco={2} /></span>{/if}</button></li>
          {/each}
        </ul>
        {#if achados.length === MAXIMO}<p class="nota">Aparecem os primeiros {MAXIMO}. Não achou? Escreva mais do nome.</p>{/if}
        <p class="nota">Os congregados não aparecem na busca: não têm cargo nenhum. Quem ainda não tem os 90 dias aparece com o cadeado e a data em que poderá.</p>
      {/if}
    {/if}
  </div>
  {@render datas()}
{/snippet}

<!-- #325: a ficha que falta completar, no mesmo quadro -->
{#snippet oQueFalta()}
  {#if falta && completar?.pode}
    <div class="completar">
      <p class="tit-falta"><strong>Falta completar a ficha.</strong> Preencha aqui mesmo:</p>
      <CamposArrolamento {form} {erroCampo} {hoje} empilhado ontrocar={(f) => { if (enviando) return; form = f; erroCampo = null; erro = ""; }} />
      {#if naoPode}<div class="recusa" role="alert"><Icone nome="alerta" tam={18} traco={2} /><span>{naoPode}</span></div>{/if}
    </div>
  {:else if falta && completar}
    <Aviso tom="alerta">{completar.pode ? "" : completar.motivo}</Aviso>
  {/if}
{/snippet}

{#snippet ninguem()}
  {#each deFora as texto (texto)}<p class="msg">{texto}</p>{:else}<p class="msg">Ninguém com esse nome ou matrícula pode tomar posse deste cargo.</p>{/each}
{/snippet}

{#snippet datas()}
  {#if alvo.proximo}<Aviso tom="alerta"><strong>{alvo.proximo.texto}.</strong> Para pôr alguém só até lá, mude o “Começa em”. Com a data de hoje, o acesso vale na hora.</Aviso>{/if}
  <div class="datas">
    <div class="campo">
      <label class="rot" for="posse-inicio">Começa em</label>
      <div class="caixa"><Icone nome="calendario" tam={16} traco={2} /><input id="posse-inicio" type="date" min={hoje} disabled={enviando} value={inicio} oninput={(e) => mudouInicio(e.currentTarget.value)} /></div>
    </div>
    <div class="campo">
      <label class="rot" for="posse-fim">Termina em{#if !celular && naVirada}<span class="sub">{" · a virada do ano"}</span>{/if}</label>
      <div class="caixa"><Icone nome="calendario" tam={16} traco={2} /><input id="posse-fim" type="date" min={inicio} max={`${inicio.slice(0, 4)}-12-31`} disabled={enviando} value={fim} oninput={(e) => (fim = e.currentTarget.value)} /></div>
    </div>
  </div>
  {#if acabaEm}<div class="aviso-fim"><Aviso tom="alerta">{acabaEm}</Aviso></div>{/if}
{/snippet}

<!-- r36-novo2: a busca, a lista que fica (o escolhido marcado) e o que vai acontecer -->
{#snippet buscaNovo2()}
  <div class="campo">
    <label class="rot" for="posse-quem">{`Quem vai ser o ${cargoMinusculo}`}</label>
    <div class="caixa busca"><Icone nome="busca" tam={16} traco={2} />
      <input id="posse-quem" type="search" placeholder="Nome ou matrícula" autocomplete="off" value={busca} oninput={(e) => procurar(e.currentTarget.value)} />
    </div>
    {#if recusa}
      <div class="recusa" role="alert"><Icone nome="alerta" tam={18} traco={2} /><span><strong>Ainda não pode.</strong>{recusa.replace(/^Ainda não pode\./, "")}</span></div>
    {/if}
    {@render oQueFalta()}
  </div>
{/snippet}
{#snippet achadosNovo2()}
  <Cartao titulo="Quem a busca achou">
    {#snippet direita()}<Chip tom="info">só membros</Chip>{/snippet}
    {#if erroBusca}<p class="msg erro" role="alert">{erroBusca}</p>
    {:else if buscando}<p class="msg">Procurando…</p>
    {:else if !achados.length}{#if busca.trim().length >= 2}{@render ninguem()}{:else}<p class="msg">Procure pelo nome ou pela matrícula.</p>{/if}{/if}
    {#if achados.length}
      <ul class="lista-n2">
        {#each achados as p (p.membroId)}
          {@const sel = pessoa?.membroId === p.membroId}
          <li class:sel><button type="button" aria-pressed={sel} disabled={enviando} onclick={() => escolher(p)}><Avatar nome={semTitulo(p.nome)} tam={30} cor="#15803D" />
            <span class="txt"><strong>{p.nome}</strong><small class="sv-num">{subDaLista(p)}</small>{#if p.completar}<small class="falta">{situacaoDe(p)}</small>{/if}</span>
            {#if sel}<Chip tom="ok">escolhido</Chip>{:else if p.aindaNaoPode}<span class="cadeado" title="Ainda não tem os 90 dias de membro"><Icone nome="cadeado" tam={15} traco={2} /></span>{/if}
          </button></li>
        {/each}
      </ul>
    {/if}
  </Cartao>
{/snippet}
{#snippet vaiNovo2()}
  <ul class="vai">
    <li><span class="ic"><Icone nome="doc" tam={15} traco={2.2} /></span><span>{pessoa ? quem : "Quem você escolher"} recebe o termo de posse de {cargoMinusculo}.</span></li>
    <li><span class="ic"><Icone nome="chave" tam={15} traco={2.2} /></span><span>O acesso vale {desdeQuando}: o mesmo perfil {daQuemSubiu}, só {alvo.lugarNome}.</span></li>
    <li><span class="ic"><Icone nome="grafico" tam={15} traco={2.2} /></span><span>O aviso do cargo vago sai do painel{depois ? ` ${quando}` : ""}.</span></li>
  </ul>
{/snippet}

{#snippet vai()}
  <ul class="vai">
    <li><span class="ic"><Icone nome="check" tam={15} traco={2.2} /></span><span><strong>{quem} vira {cargoMinusculo} {quando}</strong>{comTermo ? `, com o acesso ${acessoDe}` : ""}.</span></li>
    {#if comTermo}
      <li><span class="ic"><Icone nome="celular" tam={15} traco={2.2} /></span><span>{ele} recebe o termo de posse no celular e aceita com a senha.</span></li>
      {#if ehDirigente}
        <li><span class="ic"><Icone nome="escudo" tam={15} traco={2.2} /></span><span>O Presidente e o Secretário Geral assinam o termo na página deles.</span></li>
        <li><span class="ic"><Icone nome="doc" tam={15} traco={2.2} /></span><span>Aceito, o termo sai em PDF com o QR.</span></li>
      {:else}
        <li><span class="ic"><Icone nome="doc" tam={15} traco={2.2} /></span><span>Aceito, o termo sai em PDF com o QR; o Presidente e o Secretário Geral assinam na página deles.</span></li>
      {/if}
    {:else}
      <!-- #242: o cargo da Geral leva a cadeira e o acesso do papel, sem termo de posse; o do líder geral de departamento (#194), só os relatórios dele -->
      <li><span class="ic"><Icone nome="chave" tam={15} traco={2.2} /></span><span>{liderGeral ? "O cargo leva os relatórios do departamento, na igreja toda" : "O cargo leva a cadeira na Geral e o acesso dele"}, a partir de {dataBr(inicio).slice(0, 5)}.</span></li>
    {/if}
    {#if !ehDirigente}
      <li><span class="ic"><Icone nome="relogio" tam={15} traco={2.2} /></span><span>Em {dataBr(fim).slice(0, 5)} o cargo vence.{#if naVirada && alvo.lugarTipo === "CONGREGACAO"}{` Em janeiro, o dirigente ou a Geral cadastra a diretoria de ${Number(fim.slice(0, 4)) + 1}.`}{/if}</span></li>
    {/if}
  </ul>
{/snippet}

{#snippet botao()}
  {#if erro}<p class="msg erro" role="alert">{erro}</p>{/if}
  {#if falta}
    <Botao tipo="ouro" icone="check" tam="grande" largo ocupado={enviando} desligado={!podeMandar} onclick={() => void darPosse()}>Completar a ficha e pôr no cargo</Botao>
  {:else if jaTem || novo2}
    <Botao tipo="ouro" icone="chave" tam="grande" largo ocupado={enviando} desligado={!podeMandar} onclick={() => void darPosse()}>Pôr no cargo</Botao>
  {:else}
    <Botao tipo="ouro" icone="check" tam="grande" largo ocupado={enviando} desligado={!podeMandar} onclick={() => void darPosse()}>{ehDirigente ? "Pôr o dirigente" : "Dar a posse"}</Botao>
  {/if}
{/snippet}

<!-- F6d: "Como fica o acesso do João" (r36-varios): a tabela no notebook, os fatos no celular; a regra; o que vai acontecer -->
{#snippet tabelaJa(j: JaTem)}
  <Cartao pad="nenhum">
    <table class="tab">
      <thead><tr><th>Módulo</th><th>Hoje</th><th>Com o novo cargo</th><th>Pelo cargo de</th></tr></thead>
      <tbody>
        {#each j.modulos as m (m.modulo)}
          <tr>
            <td><strong class="mod">{m.nome}</strong></td>
            <td>{#if m.hoje}{m.hoje}{:else}<span class="suave">não entra</span>{/if}</td>
            <td>{#if m.depois}<strong class="dep" class:verde={m.muda}>{m.depois}</strong>{#if !m.muda}<span class="nao-muda">{" · não muda"}</span>{/if}{:else}<span class="suave">não entra</span>{/if}</td>
            <td>{m.pelo}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </Cartao>
{/snippet}
{#snippet regraJa(j: JaTem)}
  {#if j.regra}<Aviso tom="alerta"><strong>Um cargo não alarga o outro.</strong>{` ${quem} vai ver ${j.regra.ganha}, mas ${j.regra.fica}: ${j.regra.naoTraz}${j.regra.soDe ? `, e ${j.regra.soDe}` : ""}.`}</Aviso>{/if}
{/snippet}
{#snippet vaiJa()}
  <ul class="vai">
    <li><span class="ic"><Icone nome="doc" tam={15} traco={2.2} /></span><span>{comTermo ? `${ele} recebe o termo de posse de ${cargoMinusculo}. O acesso de ${cargoSemNivel} vale ${desdeQuando}.` : `${ele} vira ${cargoMinusculo} ${quando}.`}</span></li>
    <li><span class="ic"><Icone nome="chave" tam={15} traco={2.2} /></span><span>{acessosQueFicam}</span></li>
  </ul>
{/snippet}

<div class="posse" class:celular>
  {#if celular && novo2 && !jaTem}
    <div class="pilha n2">
      <div class="campo">
        <span class="rot">O cargo</span>
        <div class="caixa fixa"><Icone nome="cadeado" tam={16} traco={2} /><span>{alvo.rotulo} · {alvo.lugarNome}</span></div>
      </div>
      {@render buscaNovo2()}
      {@render datas()}
      {@render achadosNovo2()}
      <Cartao titulo="O que vai acontecer">{@render vaiNovo2()}</Cartao>
      {@render botao()}
    </div>
  {:else if celular}
    <div class="pilha">
      {@render campos()}
      {#if jaTem}
        <!-- as colunas "Hoje" e "Pelo cargo de" da tabela do notebook vão no valor de cada módulo, e "O que vai acontecer" vem também (#163, portão do PR #190) -->
        <Cartao titulo={`Como fica o acesso ${doEle}`}><Fatos celular linhas={jaTem.modulos.map((m) => [m.nome,
          `${m.depois ?? "não entra"}${m.depois && !m.muda ? " · não muda" : ""} · hoje: ${m.hoje ?? "não entra"} · pelo cargo de ${m.pelo}`] as const)} /></Cartao>
        {#if jaTem.regra}<p class="nota fora">{`${maiuscula(jaTem.regra.fica)}: ${jaTem.regra.naoTraz}.`}</p>{/if}
        <Cartao titulo="O que vai acontecer">{@render vaiJa()}</Cartao>
      {:else}
        <p class="nota fora">{nota}</p>
        <Cartao titulo="O que vai acontecer">{@render vai()}</Cartao>
      {/if}
      {@render botao()}
    </div>
  {:else if jaTem}
    <Cabecalho titulo={`Pôr no cargo: ${cargoDoLugarMinusculo}`} sub={`quem já tem um cargo ganha o outro, cada um no nível dele · ${dataBr(hoje)}`}>
      {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar()}>Cancelar</Botao>{/snippet}
    </Cabecalho>
    <div class="dois ja">
      <Cartao titulo="O cargo"><div class="pilha">{@render campos()}</div></Cartao>
      <div class="col">
        <strong class="tit-ja">{`Como fica o acesso ${doNome}`}</strong>
        {@render tabelaJa(jaTem)}
        {@render regraJa(jaTem)}
        <Cartao titulo="O que vai acontecer">{@render vaiJa()}</Cartao>
        {@render botao()}
      </div>
    </div>
  {:else if novo2}
    <Cabecalho titulo={`Escolher o novo ${cargoMinusculo}`} sub={`o cargo leva o acesso, por isso só membro com 90 dias ou mais · ${dataBr(hoje)}`}>
      {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar()}>Cancelar</Botao>{/snippet}
    </Cabecalho>
    <div class="dois n2">
      <div class="col">
        <Cartao titulo="O cargo">
          <div class="pilha">
            <div class="campo">
              <span class="rot">Cargo</span>
              <div class="caixa fixa"><Icone nome="cadeado" tam={16} traco={2} /><span>{alvo.rotulo}{alvo.vagoDesde ? ` (vago desde ${dataBr(alvo.vagoDesde).slice(0, 5)}, quando ${alvo.subiu} subiu)` : ` (vago, quando ${alvo.subiu} subiu)`}</span></div>
            </div>
            <div class="campo">
              <span class="rot">{alvo.lugarTipo === "AREA" ? "Área" : "Congregação"}</span>
              <div class="caixa fixa"><Icone nome="cadeado" tam={16} traco={2} /><span>{lugarLongo}</span></div>
            </div>
            {@render buscaNovo2()}
            {@render datas()}
          </div>
        </Cartao>
        <p class="nota fora">Os congregados não aparecem na busca: não têm cargo. Quem ainda não tem os 90 dias aparece com o cadeado e a data.</p>
      </div>
      <div class="col">
        {@render achadosNovo2()}
        <Cartao titulo="O que vai acontecer">{@render vaiNovo2()}</Cartao>
        {@render botao()}
      </div>
    </div>
  {:else}
    <Cabecalho {titulo} sub={dataBr(hoje)}>
      {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar()}>Cancelar</Botao>{/snippet}
    </Cabecalho>
    <div class="dois">
      <Cartao titulo={ehDirigente ? "O dirigente que falta" : "O cargo vago"}>
        <div class="pilha">{@render campos()}</div>
        <p class="nota">{nota}</p>
      </Cartao>
      <div class="col">
        <Cartao titulo="O que vai acontecer">{@render vai()}</Cartao>
        {@render botao()}
      </div>
    </div>
  {/if}
</div>

<style>
  .posse { display: flex; flex-direction: column; gap: 14px; }
  .dois { display: grid; grid-template-columns: 1.1fr 1fr; gap: 14px; align-items: start; }
  /* F6d (r36-varios): o cargo à esquerda, "Como fica o acesso" à direita */
  .dois.ja { grid-template-columns: minmax(0, 1fr) minmax(0, 1.55fr); }
  .tit-ja { font-size: 14.5px; color: var(--sv-titulo); }
  /* F6e (r36-novo2): o cargo à esquerda, a busca achou e o que vai acontecer à direita */
  .dois.n2 { grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); }
  .n2 .fixa { border-style: dashed; }
  .lista-n2 { list-style: none; margin: 0 -16px; padding: 0; display: flex; flex-direction: column; }
  .lista-n2 li + li { border-top: 1px solid var(--sv-linha); }
  .lista-n2 li.sel { background: #FFF8E1; box-shadow: inset 3px 0 0 #FFB800; }
  .lista-n2 button { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 46px; background: transparent; border: 0; padding: 4px 16px; font: inherit; cursor: pointer;
    text-align: left; color: inherit; }
  .lista-n2 button:focus-visible { outline: 3px solid #FFB800; outline-offset: -3px; }
  .celular .lista-n2 button { min-height: 42px; }
  .tab { width: 100%; border-collapse: collapse; font-size: 13px; table-layout: fixed; }
  .tab th { text-align: left; font-size: 12px; font-weight: 600; color: var(--sv-suave); padding: 0 14px; height: 34px; background: var(--sv-fundo); }
  .tab td { padding: 4px 14px; height: 44px; border-top: 1px solid var(--sv-linha); color: var(--sv-texto); vertical-align: middle; }
  .tab th:nth-child(1) { width: 20%; } .tab th:nth-child(2) { width: 24%; } .tab th:nth-child(3) { width: 30%; }
  .mod, .dep { color: var(--sv-titulo); font-weight: 700; }
  .dep.verde { color: #15803D; }
  .nao-muda { font-size: 11.5px; color: var(--sv-suave); }
  .suave { color: var(--sv-suave); }
  .nota.fora { margin: 0; }
  .col, .pilha { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .campo { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
  .rot { font-size: 12.5px; font-weight: 600; color: var(--sv-titulo); }
  .sub { font-weight: 400; color: var(--sv-suave); }
  .caixa { position: relative; display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 0 12px; border: 1px solid var(--sv-campo-borda); border-radius: 10px; background: var(--sv-campo); color: var(--sv-suave); }
  .caixa span, .caixa input { color: var(--sv-texto); font-size: 13.5px; }
  .caixa input { flex: 1; min-width: 0; border: 0; background: transparent; font: inherit; font-size: 13.5px; padding: 9px 0; outline: none; }
  /* a data: o ícone do desenho à esquerda; a caixa inteira abre o calendário do aparelho */
  .caixa input[type="date"]::-webkit-calendar-picker-indicator { position: absolute; inset: 0; width: auto; height: auto; opacity: 0; cursor: pointer; }
  .caixa:focus-within { border-color: #FFB800; box-shadow: 0 0 0 3px rgba(255, 184, 0, .25); }
  .fixa span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .datas { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .escolhido { display: flex; align-items: center; gap: 10px; min-height: 46px; padding: 6px 10px; border: 2px solid #FFB800; border-radius: 10px; background: var(--sv-campo); }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
  /* #325: o nome, a matrícula e a congregação inteiros (quebram a linha em vez de cortar): é o que separa dois nomes iguais */
  .txt strong { font-size: 13.5px; color: var(--sv-titulo); font-weight: 700; overflow-wrap: anywhere; }
  .txt small { font-size: 11.5px; color: var(--sv-suave); overflow-wrap: anywhere; }
  .trocar { font: inherit; font-size: 12.5px; font-weight: 700; color: var(--sv-link); background: transparent; border: 0; cursor: pointer; padding: 6px 2px; }
  .trocar:focus-visible, .achados button:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; border-radius: 6px; }
  .achados { list-style: none; margin: 0; padding: 0; border: 1px solid var(--sv-borda); border-radius: 10px; overflow: hidden; }
  .achados li + li { border-top: 1px solid var(--sv-linha); }
  .achados button { width: 100%; display: flex; align-items: center; gap: 10px; background: var(--sv-sup); border: 0; padding: 7px 10px; font: inherit; cursor: pointer; text-align: left; }
  .achados button:hover { background: var(--sv-campo); }
  .txt small.falta { color: #92400E; font-weight: 700; }
  .completar { display: flex; flex-direction: column; gap: 12px; padding: 12px; border: 1px solid var(--sv-ouro); border-radius: 10px; }
  .tit-falta { margin: 0; font-size: 13px; line-height: 1.45; color: var(--sv-texto); }
  .tit-falta strong { color: var(--sv-titulo); }
  .recusa { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: var(--sv-atr-fundo); border: 1px solid #F5B5B5; font-size: 13px; line-height: 1.45; color: var(--sv-atr); }
  .recusa :global(svg) { color: #B91C1C; margin-top: 1px; }
  .cadeado { color: var(--sv-suave); display: flex; }
  .msg { margin: 0; font-size: 12.5px; color: var(--sv-suave); }
  .erro { color: var(--sv-atr); font-weight: 600; }
  .nota { margin: 10px 0 0; font-size: 11.5px; line-height: 1.45; color: var(--sv-suave); }
  .vai { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .vai li { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; font-size: 12.5px; line-height: 1.45; color: var(--sv-texto); }
  .vai li + li { border-top: 1px solid var(--sv-linha); }
  .vai strong { color: var(--sv-titulo); }
  .ic { width: 22px; height: 22px; flex: none; border-radius: 6px; background: #E8EEFB; color: #1D4ED8; display: flex; align-items: center; justify-content: center; }
  /* no celular, a letra de 16 px nos campos: o navegador não dá zoom ao tocar */
  .celular .caixa input { font-size: 16px; }
  .celular .caixa { min-height: 44px; }
  /* no celular, o cargo fixo quebra a linha em vez de cortar com "…" (#163: a 360 px, "1º tesoureiro de Vila Nova · vago desde 01/08") */
  .celular .fixa span { white-space: normal; overflow-wrap: anywhere; padding: 6px 0; line-height: 1.35; }
</style>
