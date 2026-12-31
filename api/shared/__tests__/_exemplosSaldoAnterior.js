// O que a "Outra entrada" reconhece como saldo anterior (#339): a mesma tabela para o servidor (finSaldoAnterior.test.js) e para a tela
// (finDepartamentosTela.test.js), para os dois nunca discordarem.
module.exports = {
  E_SALDO_ANTERIOR: ["Saldo anterior", "saldo anterior", "SALDO ANTERIOR", "  Saldo   anterior  ", "Saldo anterior.", "saldoanterior", "Saldo anterior de dezembro", "Saldo anterior: caixa",
    "saldo de dezembro", "Saldo de Dezembro/2026", "Saldo de abertura", "SALDO DE ABERTURA (31/12/2026)", "Saldo inicial", "Sáldo iniciál", "\"Saldo anterior\"", "- saldo anterior"],
  NAO_E_SALDO_ANTERIOR: ["devolução de saldo", "devolução do saldo anterior", "Saldo", "saldo da venda do carro", "saldo do bazar", "saldo devolvido pela loja", "Saldos anteriores da loja",
    "saldo anteriormente emprestado", "resto do saldo de dezembro", "Saldanha inicial", "uma doação", "venda de um bem"]
};
