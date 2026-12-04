<!-- A ABA "ENDEREÇO E SITE" DA FICHA (F2). A ficha aprovada (r32-ficha) tem o cartão "Endereço e contato" com o "Editar ›", mas o formulário não tem
     desenho: PARA CONFERIR com ele (decidido pelo simples, no jeito dos formulários aprovados da agenda): à esquerda, o endereço e o contato (a rua e o
     número, o bairro, o CEP, a cidade, o estado e o telefone da secretaria) com "Guardar"; à direita, como o site mostra a congregação (o endereço e os
     cultos, da mesma fonte) e o "Ver no site". Quem confere os dados (a secretaria, a área e a Geral) também corrige. O site muda sozinho. -->
<script lang="ts">
  import Cartao from "../../comum/Cartao.svelte";
  import Botao from "../../comum/Botao.svelte";
  import Icone from "../../comum/Icone.svelte";
  import CampoCaixa from "../partes/CampoCaixa.svelte";
  import SiteVista from "../partes/SiteVista.svelte";
  import { pedir, avisarFalha } from "../../comum/api";
  import { ponte } from "../../comum/ponte";
  import type { FichaCongregacao } from "../tipos";

  interface Props { ficha: FichaCongregacao; celular: boolean; onguardado: () => void }
  let { ficha, celular, onguardado }: Props = $props();

  const c = $derived(ficha.congregacao);
  let endereco = $state("");
  let bairro = $state("");
  let cep = $state("");
  let cidade = $state("");
  let estado = $state("");
  let telefone = $state("");
  // a congregação aberta enche o formulário (e de novo quando a ficha recarrega depois de guardar)
  $effect(() => {
    endereco = c.endereco ?? ""; bairro = c.bairro ?? ""; cep = c.cep ?? ""; cidade = c.cidade ?? ""; estado = c.estado ?? ""; telefone = c.telefone ?? "";
  });
  const mudou = $derived(endereco !== (c.endereco ?? "") || bairro !== (c.bairro ?? "") || cep !== (c.cep ?? "") || cidade !== (c.cidade ?? "")
    || estado !== (c.estado ?? "") || telefone !== (c.telefone ?? ""));

  let gravando = $state(false);
  let falha = $state("");
  async function guardar() {
    if (gravando) return;
    if (!endereco.trim()) { falha = "Escreva o endereço: a rua e o número."; return; }
    falha = "";
    gravando = true;
    const r = await pedir(`/estrutura-agenda/endereco/${c.id}`, { metodo: "POST", corpo: { endereco, bairro, cep, cidade, estado, telefone } });
    gravando = false;
    if (!r.ok) { falha = r.mensagem; avisarFalha(r); return; }
    ponte().avisar(`Guardado. O site de ${c.nome} muda sozinho.`, "sucesso");
    onguardado();
  }

  const linhaEndereco = $derived([[c.endereco, c.bairro ? `bairro ${c.bairro}` : null].filter(Boolean).join(" · "),
    [[c.cidade, c.estado].filter(Boolean).join(" - "), c.cep].filter(Boolean).join(" · ")].filter(Boolean).join("\n"));
  const textoDoSite = $derived([linhaEndereco, c.horariosTexto].filter(Boolean).join("\n"));
</script>

<div class="end" class:celular>
  <Cartao titulo="Endereço e contato">
    <form class="form" onsubmit={(e) => { e.preventDefault(); void guardar(); }}>
      <CampoCaixa rotulo="Endereço" nota="a rua e o número" para="en-rua" icone="casa">
        <input id="en-rua" type="text" maxlength="300" autocomplete="street-address" value={endereco} oninput={(e) => (endereco = e.currentTarget.value)} />
      </CampoCaixa>
      <div class="dois">
        <CampoCaixa rotulo="Bairro" para="en-bairro">
          <input id="en-bairro" type="text" maxlength="150" value={bairro} oninput={(e) => (bairro = e.currentTarget.value)} />
        </CampoCaixa>
        <CampoCaixa rotulo="CEP" para="en-cep">
          <input id="en-cep" type="text" inputmode="numeric" maxlength="10" autocomplete="postal-code" value={cep} oninput={(e) => (cep = e.currentTarget.value)} />
        </CampoCaixa>
      </div>
      <div class="dois uf">
        <CampoCaixa rotulo="Cidade" para="en-cidade">
          <input id="en-cidade" type="text" maxlength="150" value={cidade} oninput={(e) => (cidade = e.currentTarget.value)} />
        </CampoCaixa>
        <CampoCaixa rotulo="Estado" para="en-uf">
          <input id="en-uf" type="text" maxlength="2" autocapitalize="characters" value={estado} oninput={(e) => (estado = e.currentTarget.value.toUpperCase())} />
        </CampoCaixa>
      </div>
      <CampoCaixa rotulo="Telefone" nota="da secretaria" para="en-tel" icone="celular">
        <input id="en-tel" type="tel" inputmode="tel" maxlength="20" value={telefone} oninput={(e) => (telefone = e.currentTarget.value)} />
      </CampoCaixa>
      {#if falha}<p class="falha" role="alert">{falha}</p>{/if}
      <Botao tipo="ouro" icone="check" largo tam={celular ? "grande" : "normal"} ocupado={gravando} desligado={!mudou} onclick={() => void guardar()}>Guardar</Botao>
    </form>
  </Cartao>
  <div class="col">
    {#if c.site}
      <SiteVista endereco={c.site} texto={textoDoSite || "Sem endereço e sem cultos ainda."} />
      <a class="botao-linha" href={"https://" + c.site} target="_blank" rel="noopener noreferrer"><Icone nome="globo" tam={17} traco={2} />Ver no site</a>
    {:else}
      <p class="vazio">Esta congregação ainda não tem página no site.</p>
    {/if}
    <p class="nota">O site mostra o endereço e os cultos daqui e muda sozinho quando você guarda. Os cultos se mudam em “Cultos e pontos de culto”.</p>
  </div>
</div>

<style>
  .end { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  .celular { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .form { display: flex; flex-direction: column; gap: 12px; }
  .dois { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 0.7fr); gap: 10px; }
  .dois.uf { grid-template-columns: minmax(0, 1fr) 90px; }
  .col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .falha { margin: 0; font-size: 13px; font-weight: 600; color: var(--sv-atr); }
  .vazio { margin: 0; font-size: 13px; color: var(--sv-suave); }
  .nota { margin: 0; font-size: 12px; line-height: 1.4; color: var(--sv-suave); }
  .botao-linha { display: inline-flex; align-self: flex-start; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border-radius: 10px; border: 1px solid var(--sv-campo-borda);
    background: var(--sv-sup); color: var(--sv-titulo); font-size: 14px; font-weight: 600; text-decoration: none; }
  .botao-linha:focus-visible { outline: 3px solid #FFB800; outline-offset: 2px; }
  @media (max-width: 1000px) { .end { grid-template-columns: minmax(0, 1fr); } }
</style>
