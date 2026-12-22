<!-- O mês que se vê ("fevereiro de 2027"): do de agora até janeiro de 2027. -->
<script lang="ts">
  import Escolha from "../../comum/Escolha.svelte";
  import { mesLongo } from "../../comum/formato";
  import { hojeAqui, mes, trocarMes } from "../estado.svelte";
  import { mesesParaEscolher } from "../relatorio";
  const opcoes = mesesParaEscolher(hojeAqui()).map((m) => ({ valor: m, rotulo: `${mesLongo(m)} de ${m.slice(0, 4)}` }));
</script>

<Escolha rotulo="O mês" icone="calendario" {opcoes} valor={mes.agora} onescolher={(v) => { if (v) trocarMes(v); }} />
