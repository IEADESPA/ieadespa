<!-- O módulo Membros: a tela de agora, o caminho no topo e, no celular, a fileira de pílulas (Painel, Pessoas, Fila, Transferências). -->
<script lang="ts">
  import { onMount } from "svelte";
  import { ponte, type ParteTrilha } from "../comum/ponte";
  import { tela, poucoEspaco } from "../comum/tela.svelte";
  import Pilulas from "../comum/Pilulas.svelte";
  import EmConstrucao from "../comum/EmConstrucao.svelte";
  import Cabecalho from "../comum/Cabecalho.svelte";
  import Estado from "../comum/Estado.svelte";
  import Aviso from "../comum/Aviso.svelte";
  import { nav, ir, voltar, contadores, escopo, textoEscopo, lerContadores, cuidaDoCadastro, type Rota } from "./estado.svelte";
  import Painel from "./telas/Painel.svelte";
  // as outras telas vêm em pedaços próprios, baixados na primeira vez que a pessoa abre cada uma (a lista e a ficha já vêm logo depois do painel, com o
  // aparelho parado): entrar em Membros baixa só o painel
  const telas = {
    pessoas: () => import("./telas/Pessoas.svelte"), ficha: () => import("./telas/Ficha.svelte"), cadastrar: () => import("./telas/Cadastrar.svelte"),
    fila: () => import("./telas/Fila.svelte"), rapido: () => import("./telas/CadastroRapido.svelte"), transferencias: () => import("./telas/Transferencias.svelte"),
    transferir: () => import("./telas/Transferir.svelte"), transferencia: () => import("./telas/Transferencia.svelte"), sugestoes: () => import("./telas/Sugestoes.svelte"),
    repetidas: () => import("./telas/Repetidas.svelte"), juntar: () => import("./telas/Juntar.svelte"), senha: () => import("./telas/Senha.svelte"),
    carteirinhas: () => import("./carteirinhas/Carteirinhas.svelte"), editor: () => import("./carteirinhas/Editor.svelte"),
    importar: () => import("./telas/Importar.svelte"), completar: () => import("./telas/Completar.svelte"),
    endereco: () => import("./telas/EnderecoMembro.svelte"), excluir: () => import("./telas/ExcluirFichas.svelte"),
    acesso: () => import("./telas/EnviarAcesso.svelte")
  };
  onMount(() => {
    // logo depois do painel: a lista e a ficha (as próximas telas de quase todo mundo) já ficam no aparelho
    // (se a pré-carga falhar, nada a fazer agora: a tela é pedida de novo quando a pessoa abrir)
    const t = setTimeout(() => { telas.pessoas().catch(() => undefined); telas.ficha().catch(() => undefined); }, 400);
    return () => clearTimeout(t);
  });

  let nomeDaTela = $state("");
  // o espaço da tela ao lado do menu (#319): com pouco, no tablet ou no notebook com zoom, vale o desenho do celular, que já cabe em 640 px
  let largura = $state(0);
  // a ficha tem o próprio menu à direita; as outras desta lista, colunas lado a lado que não encolhem
  const ESPACO: Partial<Record<typeof nav.rota.tela, number>> = { ficha: 820, transferir: 820, juntar: 820, completar: 820, repetidas: 900, importar: 900 };
  const apertada = $derived(poucoEspaco(largura, ESPACO[nav.rota.tela]));
  void lerContadores();

  type Pilula = "painel" | "pessoas" | "fila" | "transferencias";
  const pilulaDe = (r: Rota): Pilula | null => (r.tela === "painel" || r.tela === "pessoas" || r.tela === "fila" || r.tela === "transferencias" ? r.tela : null);
  const pilula = $derived(pilulaDe(nav.rota));
  // quem só vê ("pessoas_ver", #147) não tem a fila de cadastros no menu do notebook; no celular, também não tem a pílula (#163)
  const pilulas = $derived<{ chave: Pilula; rotulo: string; n?: number }[]>([{ chave: "painel", rotulo: "Painel" }, { chave: "pessoas", rotulo: "Pessoas" },
    ...(cuidaDoCadastro() ? [{ chave: "fila" as const, rotulo: "Fila", n: contadores.fila }] : []), { chave: "transferencias", rotulo: "Transferências" }]);

  // o caminho do topo, o título do celular e o ← de cada tela
  $effect(() => {
    const r = nav.rota;
    const p = ponte();
    const m = (rotulo: string, rota: Rota): ParteTrilha => ({ rotulo, ir: () => ir(rota, true) });
    const raiz: ParteTrilha = { ...m("Membros", { tela: "painel" }), aqui: r.tela === "painel" };
    let partes: ParteTrilha[] = [raiz];
    let titulo = "Membros";
    switch (r.tela) {
      case "painel": partes.push({ rotulo: "Painel executivo" }); break;
      case "pessoas": partes.push({ rotulo: "Pessoas" }); titulo = "Pessoas"; break;
      case "ficha": partes.push(m("Pessoas", { tela: "pessoas" }), { rotulo: nomeDaTela || "Ficha" }); titulo = "Ficha da pessoa"; break;
      // r33Ficha: "Membros › Marta Souza › Endereço" (no celular, "Endereço · Marta Souza")
      case "endereco": partes.push({ rotulo: nomeDaTela || "Ficha", ir: () => voltar({ tela: "ficha", id: r.id, secao: "dados" }) }, { rotulo: "Endereço" }); titulo = nomeDaTela ? `Endereço · ${nomeDaTela.split(" ").slice(0, 2).join(" ")}` : "Endereço"; break;
      case "senha": partes.push(m("Pessoas", { tela: "pessoas" }), { rotulo: nomeDaTela || "A senha para entrar" }); titulo = nomeDaTela || "A senha para entrar"; break;
      case "excluir": titulo = r.ids.length === 1 ? "Excluir a ficha" : "Excluir fichas"; partes.push(m("Pessoas", { tela: "pessoas" }), { rotulo: titulo }); break;
      case "acesso": titulo = "Enviar o acesso"; partes.push(m("Pessoas", { tela: "pessoas" }), { rotulo: "Enviar o acesso por e-mail" }); break;
      case "cadastrar": partes.push({ rotulo: "Cadastrar" }); titulo = "Cadastrar pessoa"; break;
      case "fila": partes.push({ rotulo: "Fila de cadastros" }); titulo = "Fila de cadastros"; break;
      case "rapido": partes.push(m("Fila de cadastros", { tela: "fila" }), { rotulo: "Cadastro rápido" }); titulo = "Cadastro rápido"; break;
      case "transferencias": partes.push({ rotulo: "Transferências" }); titulo = "Transferências"; break;
      case "transferir": partes.push(m("Transferências", { tela: "transferencias", aba: "chegando" }), { rotulo: "Novo pedido" }); titulo = "Transferência"; break;
      case "transferencia": partes.push(m("Transferências", { tela: "transferencias", aba: "chegando" }), { rotulo: nomeDaTela || "Pedido" }); titulo = "Pedido de transferência"; break;
      case "desligamentos": partes.push({ rotulo: "Desligamentos" }); titulo = "Desligamentos"; break;
      case "repetidas": partes.push({ rotulo: "Fichas repetidas" }); titulo = "Fichas repetidas"; break;
      case "juntar": partes.push(m("Fichas repetidas", { tela: "repetidas", aba: "parecidas" }), { rotulo: nomeDaTela || "Juntar" }); titulo = "Juntar fichas"; break;
      case "sugestoes": partes.push({ rotulo: "Sugestões de alteração" }); titulo = "Sugestões"; break;
      case "importar": partes.push({ rotulo: "Importar do sistema pago" }); titulo = "Importar"; break;
      case "completar": partes.push(m("Pessoas", { tela: "pessoas" }), { rotulo: nomeDaTela || "Completar o arrolamento" }); titulo = "Completar"; break;
      case "carteirinhas": partes.push(m("Carteirinhas", { tela: "carteirinhas", congregacaoId: null }), { rotulo: nomeDaTela || (r.congregacaoId === null ? "Modelos" : "Imprimir") }); titulo = "Carteirinhas"; break;
      case "editor": partes.push(m("Carteirinhas", { tela: "carteirinhas", congregacaoId: null }), { rotulo: "Modelos" }, { rotulo: nomeDaTela || "Editor" }); titulo = "Editor do modelo"; break;
    }
    const interna = pilulaDe(r) === null;
    p.trilha(partes, titulo, interna ? () => voltar({ tela: "painel" }) : null);
  });
  $effect(() => { const t = textoEscopo(escopo.resumo); if (t) ponte().escopoDoModulo(t); });
  // a mesma tela com outra parte (a ficha trocando de seção, a caixa trocando de aba) não é montada de novo
  // "Tentar de novo" de uma tela que não baixou: a tentativa entra na chave e a tela é montada (e pedida) outra vez
  let tentativa = $state(0);
  $effect(() => { void nav.rota; tentativa = 0; });
  function registrar(e: unknown): string { console.error("tela de Membros não baixou", e); return ""; }
  const chaveTela = $derived(`${tentativa}:` + (nav.rota.tela === "ficha" ? `ficha-${nav.rota.id}` : nav.rota.tela === "transferencias" || nav.rota.tela === "repetidas" ? nav.rota.tela : JSON.stringify(nav.rota)));
  // a tela de dentro avisa o nome da pessoa (para o caminho do topo)
  $effect(() => { void chaveTela; nomeDaTela = ""; });
</script>

{#snippet esperando()}<Estado tipo="carregando" linhas={4} />{/snippet}
{#snippet falhou()}<Estado tipo="erro" texto={tentativa > 0 ? "Esta tela não abriu de novo. O sistema pode ter sido atualizado: recarregue a página." : "Não deu para abrir esta tela agora. Confira a internet e tente de novo."} ontentar={() => (tentativa += 1)} />{/snippet}

<div class="sv membros" class:celular={apertada} bind:clientWidth={largura}>
  {#if tela.celular && pilula}
    <div class="pilulas-topo">
      <Pilulas rotulo="Telas de Membros" ativa={pilula} onescolher={(k) => ir(k === "transferencias" ? { tela: k, aba: "chegando" } : { tela: k }, true)}
        itens={pilulas} />
    </div>
  {/if}
  <div class="tela" class:telefone={tela.celular}>
    {#key chaveTela}
      {#if nav.rota.tela === "painel"}<Painel celular={apertada} />
      {:else if nav.rota.tela === "pessoas"}{#await telas.pessoas()}{@render esperando()}{:then m}<m.default celular={apertada} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "ficha"}{@const r = nav.rota}{#await telas.ficha()}{@render esperando()}{:then m}<m.default id={r.id} secao={r.secao} celular={apertada} onnome={(n: string) => (nomeDaTela = n)} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "endereco"}{@const r = nav.rota}{#await telas.endereco()}{@render esperando()}{:then m}<m.default id={r.id} celular={apertada} onnome={(n: string) => (nomeDaTela = n)} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "cadastrar"}{#await telas.cadastrar()}{@render esperando()}{:then m}<m.default celular={apertada} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "fila"}{#await telas.fila()}{@render esperando()}{:then m}<m.default celular={apertada} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "rapido"}{#await telas.rapido()}{@render esperando()}{:then m}<m.default celular={apertada} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "transferencias"}{@const r = nav.rota}{#await telas.transferencias()}{@render esperando()}{:then m}<m.default aba={r.aba} celular={apertada} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "transferir"}{@const r = nav.rota}{#await telas.transferir()}{@render esperando()}{:then m}<m.default membroId={r.membroId} celular={apertada} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "transferencia"}{@const r = nav.rota}{#await telas.transferencia()}{@render esperando()}{:then m}<m.default id={r.id} celular={apertada} onnome={(n: string) => (nomeDaTela = n)} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "senha"}{@const r = nav.rota}{#await telas.senha()}{@render esperando()}{:then m}<m.default id={r.id} celular={apertada} onnome={(n: string) => (nomeDaTela = n)} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "excluir"}{@const r = nav.rota}{#await telas.excluir()}{@render esperando()}{:then m}<m.default ids={r.ids} celular={apertada} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "acesso"}{@const r = nav.rota}{#await telas.acesso()}{@render esperando()}{:then m}<m.default ids={r.ids} celular={apertada} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "sugestoes"}{#await telas.sugestoes()}{@render esperando()}{:then m}<m.default celular={apertada} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "importar"}{#await telas.importar()}{@render esperando()}{:then m}<m.default celular={apertada} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "completar"}{@const r = nav.rota}{#await telas.completar()}{@render esperando()}{:then m}<m.default matricula={r.matricula} congregacaoId={r.congregacaoId} celular={apertada} onnome={(n: string) => (nomeDaTela = n)} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "repetidas"}{@const r = nav.rota}{#await telas.repetidas()}{@render esperando()}{:then m}<m.default aba={r.aba} celular={apertada} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "juntar"}{@const r = nav.rota}{#await telas.juntar()}{@render esperando()}{:then m}<m.default a={r.a} b={r.b} celular={apertada} onnome={(n: string) => (nomeDaTela = n)} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "desligamentos"}
        <div class="pilha">
          {#if !apertada}<Cabecalho titulo="Desligamentos" sub="Quem sai do rol: a pedido, por falecimento ou pelo processo da Igreja" />{/if}
          <!-- #118: a frase de hoje, até a saída do rol nova (#78) entrar; o caminho antigo saiu do menu. No topo, o que fazer até lá (decisões
               dele de 04/12/2026): anotar e guardar só na secretaria da congregação; a baixa vem com a saída nova; a carta de mudança sai no papel -->
          <Aviso tom="info"><strong>Até a saída nova:</strong> quando alguém sair do rol, anote a matrícula, o nome, a data e o motivo (sem CPF nem endereço) e guarde na secretaria da congregação; a baixa no sistema vem com a saída nova. A carta de mudança sai no papel, pela secretaria.</Aviso>
          <EmConstrucao titulo="Desligamentos" texto="Ainda não dá para dar baixa pelo sistema de quem saiu do rol (a pedido, por falecimento ou pelo processo da Igreja). Esta tela já foi desenhada e aprovada e entra com a saída nova; até lá, a ficha continua no rol." />
        </div>
      {:else if nav.rota.tela === "carteirinhas"}{@const r = nav.rota}{#await telas.carteirinhas()}{@render esperando()}{:then m}<m.default congregacaoId={r.congregacaoId} celular={apertada} onnome={(n: string) => (nomeDaTela = n)} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {:else if nav.rota.tela === "editor"}{@const r = nav.rota}{#await telas.editor()}{@render esperando()}{:then m}<m.default modeloId={r.modeloId} celular={tela.celular} onnome={(n: string) => (nomeDaTela = n)} />{:catch e}{registrar(e)}{@render falhou()}{/await}
      {/if}
    {/key}
  </div>
</div>

<style>
  .membros { display: flex; flex-direction: column; min-height: 100%; }
  .tela { display: flex; flex-direction: column; gap: 14px; animation: aparece .18s ease-out; }
  .pilha { display: flex; flex-direction: column; gap: 14px; }
  .telefone { padding: 16px; }
  .pilulas-topo { position: sticky; top: 0; z-index: 5; }
  @keyframes aparece { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
</style>
