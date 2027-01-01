<!-- REABRIR UMA CONGREGAÇÃO FECHADA (#277, decisões dele de 30/12/2026; só a Geral, pelo cartão "Fechadas" de "Áreas e números"), no jeito de "Fechar ou
     juntar". Nenhuma congregação se exclui: a fechada guarda o nome e o número, e um ponto de culto novo pode adotar os dois, em outra área e outro
     endereço. Ela volta com o MESMO número e sem ninguém de antes: os membros que saíram ficam onde estão, os cargos começam vagos e o passado fica
     como estava. "Veio de um ponto de culto?" faz o mesmo que na congregação nova: traz o bairro e a área, e os membros ligados ao ponto passam.
     Se alguém do ponto de culto tinha cargo na mãe, a tela diz os nomes antes e, no fim, fica com eles (#284), como na congregação nova. -->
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
  import { cargosDaMae, comNumero, rotuloPonto, type FormReabrir, type Reaberta } from "../igrejas";

  interface Props { congregacaoId: number; celular: boolean; onnome: (n: string) => void }
  let { congregacaoId, celular, onnome }: Props = $props();

  let form = $state<FormReabrir | null>(null);
  let bairros = $state<readonly BairroParaEscolher[]>([]);
  let erro = $state("");
  let tentativa = $state(0);
  let areaId = $state<number | null>(null);
  let em = $state("");
  let endereco = $state("");
  let bairroId = $state<number | null>(null);
  let pontoId = $state<number | null>(null);
  let motivo = $state("");
  let senha = $state("");
  $effect(() => {
    void tentativa;
    const id = congregacaoId;
    const ctl = new AbortController();
    form = null; erro = "";
    void (async () => {
      const [f, b] = await Promise.all([
        pedir<FormReabrir>(`/estrutura-igrejas/reabrir/${id}`, { sinal: ctl.signal }),
        pedir<{ bairros: readonly BairroParaEscolher[] }>("/estrutura-mapa/escolher", { sinal: ctl.signal })
      ]);
      if (ctl.signal.aborted) return;
      const falhou = !f.ok ? f : !b.ok ? b : null;
      if (falhou && !falhou.ok) { erro = falhou.mensagem; avisarFalha(falhou); return; }
      if (!f.ok || !b.ok) return;
      form = f.dados; bairros = b.dados.bairros;
      if (!em) em = f.dados.hoje;
      const a = f.dados.antes;
      areaId = a.areaId; endereco = a.endereco; bairroId = b.dados.bairros.some((x) => x.bairroId === a.bairroId) ? a.bairroId : null;
    })();
    return () => ctl.abort();
  });
  // o caminho do topo: "Áreas e números › Monte Belo › Reabrir"
  $effect(() => { if (form) onnome(form.congregacao.nome); });

  const area = $derived(form?.areas.find((a) => a.id === areaId) ?? null);
  const ponto = $derived(form?.pontos.find((p) => p.id === pontoId) ?? null);
  // o lugar de antes vem preenchido; o ponto de culto traz o bairro dele e a área da mãe, e o endereço de antes sai
  function escolherPonto(id: number | null) {
    pontoId = id;
    const p = form?.pontos.find((x) => x.id === id);
    if (!p) return;
    if (p.bairroId !== null) bairroId = p.bairroId;
    if (p.areaId !== null) areaId = p.areaId;
    if (endereco === form?.antes.endereco) endereco = "";
  }
  // de quando fechou até hoje: reabrir vale na hora
  const dataOk = $derived(!!form && /^\d{4}-\d{2}-\d{2}$/.test(em) && em <= form.hoje && (!form.congregacao.fechadaEm || em >= form.congregacao.fechadaEm));
  const outroLugar = $derived(!!form && (endereco.trim() !== form.antes.endereco.trim() || bairroId !== form.antes.bairroId));
  const pronto = $derived(!!area && dataOk && endereco.trim().length > 0 && bairroId !== null && motivo.trim().length > 0 && senha.length > 0);

  const vai = $derived.by(() => {
    if (!form) return [];
    const c = form.congregacao;
    return [
      { icone: "igreja", forte: c.numero === null ? `${c.nome} volta com o mesmo nome.` : `${c.nome} volta com o mesmo número, o ${c.numero}.`, texto: "Nenhuma outra congregação muda de número." },
      ponto ? { icone: "pessoas", forte: "Os membros de antes não voltam:", texto: "continuam onde estão." }
        : { icone: "pessoas", forte: "Ela volta vazia:", texto: "os membros que saíram continuam onde estão." },
      ...(ponto ? [{ icone: "casa", texto: `O ponto de culto de ${ponto.bairro ?? ponto.nome} sai da lista de ${ponto.congregacao.nome}, e os membros dele passam para ${c.nome}.` },
        ...cargosDaMae(ponto.congregacao.nome, ponto.deixam, ponto.dirigentes)] : []),
      { icone: "chave", texto: `Os cargos começam vagos: o pastor da ${area?.nome ?? "área"} põe o dirigente.` },
      ...(outroLugar ? [{ icone: "mapa", texto: "O CEP, o telefone e o lugar no mapa de antes saem: ponha os novos na ficha dela." }] : []),
      { icone: "doc", texto: "O histórico e o dinheiro de antes ficam com a área e o nome daquela época." }
    ];
  });

  let feito = $state<{ readonly titulo: string; readonly sub: string; readonly cargos: ReturnType<typeof cargosDaMae> } | null>(null);
  let enviando = $state(false);
  let falha = $state("");
  let erroSenha = $state("");
  async function reabrir() {
    if (!pronto || enviando) return;
    falha = ""; erroSenha = "";
    enviando = true;
    const r = await pedir<Reaberta>(`/estrutura-igrejas/reabrir/${congregacaoId}`, { metodo: "POST",
      corpo: { areaId, em, endereco: endereco.trim(), bairroId, pontoId, motivo: motivo.trim(), senha } });
    enviando = false;
    if (!r.ok) {
      if (r.status === 422 || r.status === 429) erroSenha = r.mensagem;
      else falha = r.mensagem;
      avisarFalha(r);
      return;
    }
    senha = "";
    const n = r.dados.membrosDoPonto;
    const titulo = `${comNumero(r.dados.nome, r.dados.numero)} reabriu`;
    const sub = `na ${r.dados.area}${n ? `, com ${n === 1 ? "1 membro" : `${n} membros`} do ponto de culto` : ""}.`;
    const cargos = cargosDaMae(r.dados.mae ?? "", r.dados.deixaram, ponto?.dirigentes ?? [], true);
    if (cargos.length) { feito = { titulo, sub, cargos }; return; }
    ponte().avisar(`Pronto: ${titulo} ${sub}`, "sucesso");
    ir({ tela: "ficha", congregacaoId, aba: "resumo" }, true);
  }
</script>

{#snippet campos()}
  {@const c = form!.congregacao}
  <CampoCaixa rotulo="Reabre" icone="cadeado" fixo>
    <span class="valor">{comNumero(c.nome, c.numero)}{c.fechadaEm ? ` · fechada em ${dataBr(c.fechadaEm)}` : " · fechada"}</span>
  </CampoCaixa>
  <div class="par">
    <CampoCaixa rotulo="Área" para="re-area" icone="igreja" obrig>
      <select id="re-area" value={areaId ?? ""} onchange={(e) => (areaId = Number(e.currentTarget.value))}>
        <option value="" disabled>Escolha</option>
        {#each form!.areas as a (a.id)}<option value={a.id}>{a.nome}</option>{/each}
      </select>
    </CampoCaixa>
    <CampoCaixa rotulo="Reabre em" para="re-em" icone="calendario" obrig>
      <input id="re-em" type="date" min={c.fechadaEm ?? undefined} max={form!.hoje} value={em} aria-invalid={dataOk ? undefined : "true"} oninput={(e) => (em = e.currentTarget.value)} />
    </CampoCaixa>
  </div>
  {#if em && !dataOk}<p class="falha">{c.fechadaEm ? `A data vai do dia em que fechou (${dataBr(c.fechadaEm)}) até hoje.` : "A data vai até hoje."}</p>{/if}
  <CampoCaixa rotulo="Endereço" para="re-rua" nota="a rua e o número" icone="mapa" obrig>
    <input id="re-rua" type="text" maxlength="300" autocomplete="off" value={endereco} oninput={(e) => (endereco = e.currentTarget.value)} />
  </CampoCaixa>
  <CampoCaixa rotulo="Bairro" para="re-bairro" icone="casas" obrig>
    <select id="re-bairro" value={bairroId ?? ""} onchange={(e) => (bairroId = Number(e.currentTarget.value))}>
      <option value="" disabled>Escolha na lista</option>
      {#each bairros as b (b.bairroId)}<option value={b.bairroId}>{b.nome}</option>{/each}
    </select>
  </CampoCaixa>
  <CampoCaixa rotulo="Veio de um ponto de culto?" para="re-ponto" icone="casa">
    <select id="re-ponto" value={pontoId ?? ""} onchange={(e) => escolherPonto(e.currentTarget.value === "" ? null : Number(e.currentTarget.value))}>
      <option value="">Não</option>
      {#each form!.pontos as p (p.id)}<option value={p.id}>{rotuloPonto(p)}</option>{/each}
    </select>
  </CampoCaixa>
  <CampoCaixa rotulo="Motivo" para="re-motivo" icone="doc" obrig>
    <input id="re-motivo" type="text" maxlength="300" autocomplete="off" value={motivo} oninput={(e) => (motivo = e.currentTarget.value)} />
  </CampoCaixa>
{/snippet}

{#snippet confirmar()}
  <CampoSenha id="re-senha" titulo="Sua senha" sub="a mesma com que você entra no sistema" valor={senha} erro={erroSenha} {celular}
    oninput={(v) => (senha = v)} onenter={() => void reabrir()} />
  {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
  <Botao tipo="ouro" icone="chave" tam={celular ? "grande" : "normal"} largo ocupado={enviando} desligado={!pronto} onclick={() => void reabrir()}>Reabrir com a minha senha</Botao>
{/snippet}

{#if erro}
  <Estado tipo="erro" texto={erro} ontentar={() => (tentativa += 1)} />
{:else if feito}
  <div class="reabrir" class:celular>
    <CaixaFeito titulo={feito.titulo} sub={feito.sub} />
    <Cartao titulo="Os cargos de quem veio do ponto de culto"><Vai itens={feito.cargos} {celular} /></Cartao>
    <div><Botao tipo="ouro" icone="igreja" tam={celular ? "grande" : "normal"} largo={celular} onclick={() => ir({ tela: "ficha", congregacaoId, aba: "resumo" }, true)}>Ver a ficha dela</Botao></div>
  </div>
{:else if !form}
  <Estado tipo="carregando" linhas={5} />
{:else}
  <div class="reabrir" class:celular>
    {#if celular}
      {@render campos()}
      <Cartao titulo="O que vai acontecer"><Vai itens={vai} celular /></Cartao>
      {@render confirmar()}
    {:else}
      <Cabecalho titulo={`Reabrir: ${form.congregacao.nome}`} sub={`só a Secretaria Geral · ${dataBr(form.hoje)}`}>
        {#snippet acoes()}<Botao tipo="linha" icone="voltar" onclick={() => voltar({ tela: "areas" })}>Cancelar</Botao>{/snippet}
      </Cabecalho>
      <div class="dois">
        <Cartao titulo="Onde ela reabre"><div class="pilha">{@render campos()}</div></Cartao>
        <div class="col">
          <Cartao titulo="O que vai acontecer"><Vai itens={vai} /></Cartao>
          {@render confirmar()}
        </div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .reabrir { display: flex; flex-direction: column; gap: 14px; }
  .celular { gap: 10px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 14px; align-items: start; }
  .col, .pilha { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .col { gap: 14px; }
  .pilha { padding-top: 4px; }
  .par { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  @media (max-width: 1000px) { .dois { grid-template-columns: minmax(0, 1fr); } }
</style>
