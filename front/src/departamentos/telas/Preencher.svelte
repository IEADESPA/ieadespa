<!-- Preencher o relatório do mês (r39-relatorio): numa tela só no notebook e em abas no celular. Guarda sozinho o que se digita; o cadastro, a soma e a
     conta do dinheiro vêm travados. A EBD vai domingo a domingo, cada um com os seus matriculados. Quem preenche no lugar do local (passou do limite dele)
     usa a mesma tela, com o aviso (r39-chancelas, "a área preenche"). -->
<script lang="ts">
  import { onDestroy } from "svelte";
  import Aviso from "../../comum/Aviso.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Cabecalho from "../../comum/Cabecalho.svelte";
  import Cartao from "../../comum/Cartao.svelte";
  import { avisarFalha } from "../../comum/api";
  import { mesLongo } from "../../comum/formato";
  import { ponte } from "../../comum/ponte";
  import { lerArquivo } from "../../financeiro/caixa";
  import { emReais } from "../../financeiro/lancamentos";
  import { anexar, enviar, guardar, type Digitados } from "../acoes";
  import { ir, nav, voltar } from "../estado.svelte";
  import { caminho, contaDoMes, dia, diaDaSemana, faltaParaEnviar, lerDigitado, passosDaConta, quando, semOGrupo } from "../relatorio";
  import type { CampoDoMes, Destino, RelatorioDoMes } from "../tipos";
  import Abas from "../partes/Abas.svelte";
  import Caminho from "../partes/Caminho.svelte";
  import Dialogo from "../partes/Dialogo.svelte";
  import Divisao from "../partes/Divisao.svelte";
  import Domingos from "../partes/Domingos.svelte";
  import Etiqueta from "../partes/Etiqueta.svelte";
  import Fatos from "../partes/Fatos.svelte";
  import Numero from "../partes/Numero.svelte";
  import Origem from "../partes/Origem.svelte";

  let { r, celular, ontitulo, onmudou }: { r: RelatorioDoMes; celular: boolean; ontitulo: (t: string) => void; onmudou: (r: RelatorioDoMes) => void } = $props();

  const nomeMes = $derived(mesLongo(r.mes));
  const chave = $derived({ departamento: r.departamento.id, congregacao: r.congregacao.id, mes: r.mes });
  $effect(() => ontitulo(r.papel === "LOCAL" ? `${r.departamento.sigla} · ${nomeMes}` : `${r.congregacao.nome} · ${r.departamento.sigla}`));

  // ---- o que a pessoa digitou e ainda não foi guardado ----
  type Semana = Record<string, string> | { naoTeve: true };
  let textos = $state<Record<string, string>>({});
  let semanas = $state<Record<string, Semana>>({});
  let naConta = $state<boolean | null>(null);
  let guardando = $state(false), erro = $state("");
  let espera: ReturnType<typeof setTimeout> | undefined, saiu = false;

  const doMes = $derived(r.campos.filter((c) => !c.porDomingo));
  const semanais = $derived(r.campos.filter((c) => c.porDomingo && c.origem !== "CONTA"));
  const quantos = $derived(doMes.filter((c) => c.grupo === "CONTAGEM"));
  const doCadastro = $derived(quantos.filter((c) => c.origem === "CADASTRO"));
  const acoes = $derived(doMes.filter((c) => c.grupo === "ACOES"));
  const dinheiro = $derived(doMes.filter((c) => c.grupo === "FINANCEIRO"));
  const eventos = $derived(r.eventosEIntegracao.filter((e) => e.nome.startsWith("eventos")));
  const integracao = $derived(r.eventosEIntegracao.filter((e) => !e.nome.startsWith("eventos")));

  /** o valor que vale na tela: o digitado, se já é um número; senão, o guardado */
  const agora = (c: { nome: string; tipo?: CampoDoMes["tipo"]; valor: number }) => { const t = textos[c.nome]; return t === undefined ? c.valor : lerDigitado({ tipo: c.tipo ?? "INTEIRO" }, t) ?? c.valor; };
  const valores = $derived(Object.fromEntries(doMes.map((c) => [c.nome, agora(c)])));
  const conta = $derived(contaDoMes(r.campos, valores, r.dinheiro));
  const d = $derived({ ...r.dinheiro, naContaDaIgreja: naConta ?? r.dinheiro.naContaDaIgreja });
  const pessoas = $derived(doCadastro.reduce((s, c) => s + c.valor, 0));

  /** o domingo que já dá para guardar: não teve, ou os matriculados e os presentes, sem passar */
  function pronto(s: Semana): boolean {
    if ("naoTeve" in s) return true;
    const t = s as Record<string, string>, m = t.alunosMatriculados?.trim(), p = t.alunosPresentes?.trim();
    return !!m && !!p && /^\d+$/.test(m) && /^\d+$/.test(p) && Number(p) <= Number(m) && Object.values(t).every((x) => /^\d*$/.test(x.trim()));
  }
  function pendentes(): Digitados | null {
    const vals = Object.fromEntries(Object.entries(textos).filter(([k, t]) => lerDigitado({ tipo: r.campos.find((c) => c.nome === k)?.tipo ?? "INTEIRO" }, t) !== null));
    const doms = Object.fromEntries(Object.entries(semanas).filter(([, s]) => pronto(s)).map(([n, s]) => [n, $state.snapshot(s)]));
    const p = { ...(Object.keys(vals).length ? { valores: vals } : {}), ...(Object.keys(doms).length ? { domingos: doms as NonNullable<Digitados["domingos"]> } : {}), ...(naConta === null ? {} : { naContaDaIgreja: naConta }) };
    return Object.keys(p).length ? p : null;
  }
  /** guarda o que mudou; true quando nada ficou por guardar */
  let fila: Promise<boolean> = Promise.resolve(true);
  function guardarAgora(): Promise<boolean> {
    clearTimeout(espera);
    fila = fila.then(async () => {
      const p = pendentes();
      if (!p) return true;
      guardando = true;
      const x = await guardar(chave, p);
      guardando = false;
      if (!x.ok) { if (!saiu) { erro = x.mensagem; avisarFalha(x); } return false; }
      if (saiu) return true;
      erro = "";
      // o que mudou enquanto o pedido ia e voltava continua por guardar
      for (const [k, t] of Object.entries(p.valores ?? {})) if (textos[k] === t) delete textos[k];
      for (const [n, s] of Object.entries(p.domingos ?? {})) if (JSON.stringify(semanas[n]) === JSON.stringify(s)) delete semanas[n];
      if (naConta === p.naContaDaIgreja) naConta = null;
      onmudou(x.dados.relatorio);
      return true;
    });
    return fila;
  }
  function mudou() { clearTimeout(espera); espera = setTimeout(() => void guardarAgora(), 1200); }
  function digitar(nome: string, t: string) { textos[nome] = t; mudou(); }
  onDestroy(() => { void guardarAgora(); saiu = true; });

  // ---- a foto do comprovante ----
  let anexando = $state<Destino | null>(null);
  async function foto(destino: Destino, f: File) {
    anexando = destino;
    const a = await lerArquivo(f);
    if (typeof a === "string") { erro = a; anexando = null; return; }
    if (await guardarAgora()) {
      const x = await anexar(chave, destino, a);
      if (x.ok) { erro = ""; onmudou(x.dados.relatorio); ponte().avisar(x.dados.mensagem); } else { erro = x.mensagem; avisarFalha(x); }
    }
    anexando = null;
  }

  // ---- enviar ----
  const paraQuem = $derived(r.papel === "AREA" ? "Enviar à Geral do departamento" : r.papel === "GERAL" ? "Enviar à Secretaria Geral" : "Enviar o relatório");
  const falta = $derived(faltaParaEnviar(r, conta));
  const pode = $derived(r.acoes.includes("ENVIAR") && !falta);
  let confirmando = $state(false), enviando = $state(false);
  async function abrirEnvio() { if (await guardarAgora()) confirmando = true; }
  async function mandar() {
    enviando = true;
    const x = await enviar(chave);
    enviando = false;
    confirmando = false;
    if (x.ok) { ponte().avisar(x.dados.mensagem); onmudou(x.dados.relatorio); } else { erro = x.mensagem; avisarFalha(x); }
  }
  const linhas = (cs: readonly { rotulo: string; tipo?: CampoDoMes["tipo"]; nome: string; valor: number }[]) => cs.filter((c) => agora(c) > 0).map((c) => `${c.tipo === "MOEDA" ? emReais(agora(c)) : agora(c)} ${c.rotulo.toLowerCase()}`).join(" · ") || "nada anotado";
  const resumo = $derived.by((): [string, string | string[]][] => {
    const soma = (l: typeof eventos) => l.reduce((s, e) => s + agora(e), 0), n = soma(eventos);
    const quais = eventos.filter((e) => agora(e) > 0).map((e) => `${agora(e)} ${e.nome === "eventosGeral" ? "Geral" : e.nome === "eventosArea" ? "da área" : "local"}`).join(", ");
    const L: [string, string | string[]][] = [];
    if (doCadastro.length) L.push(["Pessoas", `${pessoas} (${doCadastro.map((c) => `${c.valor} ${c.rotulo.toLowerCase()}`).join(", ")})`]);
    const outros = quantos.filter((c) => c.origem !== "CADASTRO");
    if (outros.length) L.push([doCadastro.length ? "Mais" : "Quantos são", linhas(outros)]);
    if (acoes.length) L.push(["Ações", linhas(acoes)]);
    if (r.domingos) L.push(["Os domingos", r.campos.filter((c) => c.porDomingo && c.valor > 0).map((c) => `${c.valor} ${c.rotulo.toLowerCase()}`).join(" · ") || "nenhum com EBD"]);
    L.push(["Eventos", `${n}${n ? ` (${quais})` : ""} · integração: ${soma(integracao)}`]);
    if (dinheiro.length) L.push(["Dinheiro", [`${emReais(conta.total)} no mês`, `${conta.geral ? `${emReais(conta.geral)} para a Geral (${d.regra ?? ""}), com o comprovante` : "nada para a Geral"}`,
      conta.local ? `${emReais(conta.local)} no local, ${d.naContaDaIgreja ? "na conta da igreja, com o comprovante" : "só informação: fora da conta da igreja"}` : "nada ficou no local"]]);
    return L;
  });
  const brancos = $derived(r.emBranco.filter((n) => textos[n] === undefined).map((n) => r.campos.find((c) => c.nome === n)?.rotulo ?? n));
  const quantasFotos = $derived(new Set(r.dinheiro.comprovantes.map((c) => c.destino)).size);

  // ---- a tela ----
  /** com o dedo no dinheiro, a legenda dá lugar à conta, passo a passo (r39-relatorio, "o dinheiro") */
  let noDinheiro = $state(false);
  const noLugar = $derived(r.papel !== "LOCAL");
  const guardado = $derived(guardando ? "guardando…" : r.guardadoEm ? `guardado sozinho às ${quando(r.guardadoEm).split(" às ")[1]} de ${quando(r.guardadoEm).slice(0, 5)}` : "guarda sozinho o que você digita");
  const prazo = $derived(r.papel === "LOCAL" ? r.limites.local : r.papel === "AREA" ? r.limites.area : r.papel === "GERAL" ? r.limites.geral : r.limites.secretaria);
  type Aba = "domingos" | "pessoas" | "eventos" | "dinheiro" | "enviar";
  const abas = $derived([...(r.domingos ? [{ chave: "domingos" as Aba, rotulo: "Domingos" }] : []), ...(quantos.length || acoes.length ? [{ chave: "pessoas" as Aba, rotulo: quantos.length ? "Pessoas e ações" : "Ações" }] : []),
    { chave: "eventos" as Aba, rotulo: "Eventos" }, ...(dinheiro.length ? [{ chave: "dinheiro" as Aba, rotulo: "Dinheiro" }] : []), { chave: "enviar" as Aba, rotulo: "Enviar" }]);
  let escolhida = $state<Aba | null>(null);
  const aba = $derived(escolhida ?? abas[0]?.chave ?? "eventos");
  const proxima = $derived(abas[abas.findIndex((a) => a.chave === aba) + 1]);
  function trocarAba(a: Aba) { escolhida = a; void guardarAgora(); document.querySelector(".conteudo")?.scrollTo({ top: 0 }); }
  const de = (c: CampoDoMes) => (c.origem === "CADASTRO" ? "cad" : c.origem === "CONTA" ? "calc" : c.origem === "MES_ANTERIOR" && c.anterior !== null ? "ant" : undefined);
</script>

{#snippet campo(c: CampoDoMes)}
  <Numero rotulo={c.rotulo} tipo={c.tipo} valor={c.nome === "mensalidades" ? conta.mensalidades : c.valor} de={de(c)} travado={c.origem === "CADASTRO" || c.origem === "CONTA"} texto={textos[c.nome] ?? null}
    ondigitar={(t) => digitar(c.nome, t)} onsair={() => void guardarAgora()} />
{/snippet}
{#snippet extras(l: typeof eventos)}
  {#each l as e (e.nome)}<Numero rotulo={semOGrupo(e.rotulo)} valor={e.valor} texto={textos[e.nome] ?? null} ondigitar={(t) => digitar(e.nome, t)} onsair={() => void guardarAgora()} />{/each}
{/snippet}
{#snippet cartaoQuantos()}
  {#if quantos.length}<Cartao titulo="Quantos são" {...(doCadastro.length ? { nota: "do cadastro de Membros, hoje" } : {})}>
    <div class="g g4">{#each quantos as c (c.nome)}{@render campo(c)}{/each}{#if doCadastro.length > 1}<Numero rotulo="Total do local" valor={pessoas} de="soma" travado cadeado={false} />{/if}</div>
  </Cartao>{/if}
{/snippet}
{#snippet cartaoAcoes()}
  {#if acoes.length}<Cartao titulo="Ações"><div class="g g4">{#each acoes as c (c.nome)}{@render campo(c)}{/each}</div></Cartao>{/if}
{/snippet}
{#snippet cartaoDinheiro(estreita: boolean)}
  {#if dinheiro.length}<Cartao titulo="Dinheiro do mês">
    {#snippet direita()}<span class="total"><span class="so-largo">Total do mês&nbsp;</span><strong>{emReais(conta.total)}</strong></span>{/snippet}
    <div class="g {estreita ? 'g2' : 'g5'}">{#each dinheiro as c (c.nome)}{@render campo(c)}{/each}</div>
    <Divisao {d} {conta} {estreita} edita ocupado={anexando} onfoto={(k, f) => void foto(k, f)} onconta={(v) => { naConta = v; void guardarAgora(); }} />
  </Cartao>{/if}
{/snippet}
{#snippet cartaoConta()}
  {#if dinheiro.length}<Cartao titulo="A conta do dinheiro">
    {#snippet direita()}<Etiqueta tom="roxo">a regra</Etiqueta>{/snippet}
    <Fatos linhas={passosDaConta(r.campos, valores, r.dinheiro, conta)} />
    <p class="nota">Você digita só o que entrou{r.campos.some((c) => c.nome === "contribuintes") ? " e confere os contribuintes" : ""}. O resto é conta: não tem como errar.</p>
  </Cartao>{/if}
{/snippet}
{#snippet cartaoDomingos()}
  {#if r.domingos}<Domingos domingos={r.domingos} campos={semanais} hoje={r.hoje} {celular} bind:semanas {guardando} onmudou={mudou} onguardar={() => void guardarAgora()} />{/if}
{/snippet}
{#snippet fimDoEnvio()}
  <Botao tipo="ouro" icone="check" tam="grande" largo desligado={!pode} ocupado={enviando} onclick={() => void abrirEnvio()}>{paraQuem}</Botao>
  {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
  <p class="nota">{falta || "Depois de enviar, você não edita mais."}</p>
{/snippet}
{#snippet avisoNoLugar()}
  {#if noLugar}<Aviso tom="alerta"><strong>{r.congregacao.nome} não mandou até {dia(r.limites.local)}.</strong> {r.papel === "AREA" ? "A área preenche. Como a área preencheu, o local não edita nem confere: vai direto à Geral do departamento." : "Preencha aqui: o local e a área já não preenchem este mês."}</Aviso>{/if}
{/snippet}

{#if celular}
  <Abas itens={abas} ativa={aba} onescolher={trocarAba} rotulo="As partes do relatório" principal />
  {@render avisoNoLugar()}
  {#if aba === "domingos"}{@render cartaoDomingos()}
  {:else if aba === "pessoas"}{@render cartaoQuantos()}{@render cartaoAcoes()}
  {:else if aba === "eventos"}
    <Cartao titulo="Eventos"><div class="g g3">{@render extras(eventos)}</div></Cartao>
    <Cartao titulo="Integração"><div class="g g3">{@render extras(integracao)}</div></Cartao>
  {:else if aba === "dinheiro"}{@render cartaoDinheiro(true)}{@render cartaoConta()}
  {:else}
    <Cartao titulo="Confira e envie"><Fatos linhas={resumo} /></Cartao>
    {#if !falta}<Aviso tom="alerta"><strong>Depois de enviar, você não edita mais.</strong> {r.papel === "LOCAL" ? `A área já pode conferir e corrigir, até ${dia(r.limites.area)}; você vê aqui o que mudar.` : ""}</Aviso>{/if}
    {@render fimDoEnvio()}
    <Cartao titulo="Depois de enviar"><Caminho passos={caminho(r)} /></Cartao>
  {/if}
  {#if aba !== "enviar"}
    {#if erro}<p class="erro" role="alert">{erro}</p>{/if}
    {#if proxima}<Botao tipo={aba === "domingos" ? "linha" : "ouro"} icone="seta" largo onclick={() => trocarAba(proxima.chave)}>Próximo: {proxima.rotulo.toLowerCase()}</Botao>{/if}
    <p class="nota">{guardado.charAt(0).toUpperCase() + guardado.slice(1)} · o prazo: {diaDaSemana(prazo)}</p>
  {/if}
{:else}
  <Cabecalho titulo="Relatório de {nomeMes} · {r.departamento.sigla}{noLugar ? ` · ${r.congregacao.nome}` : ''}"
    sub={noLugar ? `o local não mandou até ${dia(r.limites.local)} · o prazo: ${diaDaSemana(prazo)} · ${guardado}` : `Congregação ${r.congregacao.nome} · o prazo: ${diaDaSemana(prazo)} · ${guardado}`}>
    {#snippet acoes()}
      <Etiqueta tom="ouro">{r.domingos ? `rascunho · ${r.domingos.length - r.domingosQueFaltam.length} de ${r.domingos.length} domingos` : "rascunho"}</Etiqueta>
      <Botao icone="voltar" onclick={() => (nav.pilha.length ? voltar() : ir({ tela: "painel" }, true))}>{nav.pilha.at(-1)?.tela === "conferir" ? "Para conferir" : "Painel"}</Botao>
    {/snippet}
  </Cabecalho>
  <div class="duas" class:ebd={!!r.domingos}>
    <div class="col">
      {@render cartaoDomingos()}
      {@render cartaoQuantos()}
      {@render cartaoAcoes()}
      {#if !r.domingos}
        <div class="meio" onfocusin={() => (noDinheiro = false)}>
          <Cartao titulo="Eventos"><div class="g g3">{@render extras(eventos)}</div></Cartao>
          <Cartao titulo="Integração"><div class="g g3">{@render extras(integracao)}</div></Cartao>
        </div>
        <div class="col" onfocusin={() => (noDinheiro = true)}>{@render cartaoDinheiro(false)}</div>
      {/if}
    </div>
    <div class="col">
      {@render avisoNoLugar()}
      {#if r.domingos}
        <Cartao titulo="Cada domingo, os seus matriculados"><p class="nota">Ausentes de cada domingo = os matriculados <strong>daquele</strong> domingo − os presentes. O mês fecha com os matriculados do último domingo.</p></Cartao>
        <Cartao titulo="Eventos e integração"><div class="g g3">{@render extras([...eventos, ...integracao])}</div></Cartao>
        {@render cartaoDinheiro(true)}
      {:else}
        {#if noDinheiro}{@render cartaoConta()}{:else}<Cartao titulo="De onde vem cada número">
          <ul class="legenda">
            {#if doCadastro.length}<li><Origem de="cad" /><span>Não se digita. Está errado? A secretaria corrige a pessoa no cadastro.</span></li>{/if}
            <li><Origem de="ant" /><span>Veio do mês passado: confira e mude só o que mudou.</span></li>
            {#if doCadastro.length > 1}<li><Origem de="soma" /><span>O sistema soma sozinho.</span></li>{/if}
            {#if dinheiro.length}<li><Origem de="calc" /><span>Pela regra do departamento: a mensalidade, a Geral e o local.</span></li>{/if}
            <li><span class="sem">sem marca</span><span>Anote o deste mês.</span></li>
          </ul>
        </Cartao>{/if}
      {/if}
      <Cartao titulo={noLugar ? "O caminho" : "Depois de enviar"}><Caminho passos={caminho(r)} /></Cartao>
      {@render fimDoEnvio()}
    </div>
  </div>
{/if}

{#if confirmando}
  <Dialogo titulo="Enviar o relatório de {nomeMes}?" onfechar={() => (confirmando = false)}>
    <Fatos linhas={resumo} />
    <Aviso tom="alerta"><strong>Depois de enviar, você não edita mais.</strong>
      {#if r.papel === "LOCAL"}A área já pode conferir e corrigir, até {dia(r.limites.area)}; você vê o que mudar.{/if}
      {#if quantasFotos}{quantasFotos === 1 ? "O comprovante vai" : `Os ${quantasFotos} comprovantes vão`} à Tesouraria Geral, que confere assim que {quantasFotos === 1 ? "chega" : "chegam"}.{/if}
      {#if brancos.length}<br />Em branco, valem zero: {brancos.join(", ")}.{/if}</Aviso>
    {#snippet botoes()}<Botao onclick={() => (confirmando = false)}>Voltar e conferir</Botao><Botao tipo="ouro" icone="check" ocupado={enviando} onclick={() => void mandar()}>Enviar</Botao>{/snippet}
  </Dialogo>
{/if}

<style>
  .duas { display: grid; grid-template-columns: minmax(0, 2.4fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .ebd { grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .meio { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; }
  .g { display: grid; gap: 10px; }
  .g2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .g3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .g4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .g5 { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .total { font-size: 13px; color: var(--sv-suave); white-space: nowrap; }
  .total strong { font-size: 15px; font-weight: 800; color: var(--sv-titulo); font-variant-numeric: tabular-nums; }
  .nota { font-size: 12.5px; color: var(--sv-suave); line-height: 1.45; }
  .erro { font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  .legenda { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .legenda li { display: flex; gap: 8px; align-items: flex-start; font-size: 12.5px; line-height: 1.35; }
  .sem { flex: none; font-size: 11px; font-weight: 700; color: var(--sv-suave); border: 1px solid var(--sv-campo-borda); border-radius: 9px; padding: 1px 7px; }
  @media (max-width: 640px) { .g4 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .so-largo { display: none; } }
</style>
