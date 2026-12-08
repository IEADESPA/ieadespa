// As regras puras da tela "Fichas repetidas" como aprovada na rodada 37 (r37-repetidas, 08/12/2026): o motivo de cada dupla e quem junta, a ordem da lista,
// os fatos do número a conferir (o que a importação gravou) e o estado de cada junção feita (desfazer: só a Geral, em até 30 dias, se ninguém mexeu depois).
const R = require("../juntarFichas");

describe("onde está a dupla e quem junta", () => {
  test("a mesma congregação: a secretaria da congregação; duas congregações da mesma área: a área; áreas diferentes (ou sem área): a Geral", () => {
    expect(R.ondeEstaDupla({ congA: 1, congB: 1, areaA: 2, areaB: 2 })).toBe("MESMA");
    expect(R.ondeEstaDupla({ congA: 1, congB: 3, areaA: 2, areaB: 2 })).toBe("CONGREGACOES");
    expect(R.ondeEstaDupla({ congA: 1, congB: 3, areaA: 2, areaB: 5 })).toBe("AREAS");
    expect(R.ondeEstaDupla({ congA: 1, congB: 3, areaA: null, areaB: null })).toBe("AREAS");
    expect(R.ondeEstaDupla({ congA: null, congB: null, areaA: null, areaB: null })).toBe("AREAS");
    expect(R.QUEM_JUNTA.MESMA).toBe("CONGREGACAO");
    expect(R.QUEM_JUNTA.CONGREGACOES).toBe("AREA");
    expect(R.QUEM_JUNTA.AREAS).toBe("GERAL");
  });
});

describe("o motivo da dupla (o texto da linha)", () => {
  test("mesmo nome e nascimento, na mesma congregação, em duas congregações da área e em áreas diferentes", () => {
    expect(R.motivoDaDupla({ motivo: "NOME_NASCIMENTO", onde: "MESMA" })).toBe("mesmo nome e mesma data de nascimento");
    expect(R.motivoDaDupla({ motivo: "NOME_NASCIMENTO", onde: "CONGREGACOES", areaNome: "Área 2" })).toBe("mesmo nome e nascimento · duas congregações da Área 2");
    expect(R.motivoDaDupla({ motivo: "NOME_NASCIMENTO", onde: "AREAS" })).toBe("mesmo nome e nascimento · áreas diferentes");
  });
  test("o nome parecido com o mesmo nascimento", () => {
    expect(R.motivoDaDupla({ motivo: "NOME_PARECIDO", onde: "AREAS" })).toBe("mesmo nascimento, nome parecido · áreas diferentes");
    expect(R.motivoDaDupla({ motivo: "NOME_PARECIDO", onde: "MESMA" })).toBe("mesmo nascimento, nome parecido");
  });
  test("a marcada por alguém: quem marcou e o dia (sem o nome, só o dia)", () => {
    expect(R.motivoDaDupla({ motivo: "MARCADA", onde: "MESMA", marcadaPor: "Débora Lima", marcadaEm: "2027-01-28" })).toBe("marcada por Débora Lima em 28/01");
    expect(R.motivoDaDupla({ motivo: "MARCADA", onde: "MESMA", marcadaPor: null, marcadaEm: "2027-01-28T13:00:00" })).toBe("marcada como repetida em 28/01");
    expect(R.motivoDaDupla({ motivo: "MARCADA", onde: "AREAS" })).toBe("marcada como repetida");
  });
});

describe("a ordem da lista", () => {
  const d = (nome, onde, podeJuntar) => ({ onde, podeJuntar, pessoas: [{ nome }, { nome }] });
  test("a Geral vê primeiro as de áreas diferentes (que só ela junta); depois pelo nome", () => {
    const l = R.ordenarDuplas([d("Ana", "MESMA", true), d("Raimundo", "AREAS", true), d("José", "CONGREGACOES", true), d("Francisca", "AREAS", true)], { geral: true });
    expect(l.map((x) => x.pessoas[0].nome)).toEqual(["Francisca", "Raimundo", "Ana", "José"]);
  });
  test("a área e a congregação veem primeiro as que podem juntar; a que vai para a Geral fica no fim", () => {
    const l = R.ordenarDuplas([d("Raimundo", "AREAS", false), d("José", "CONGREGACOES", true), d("Ana", "MESMA", true)], { geral: false });
    expect(l.map((x) => x.pessoas[0].nome)).toEqual(["Ana", "José", "Raimundo"]);
  });
});

describe("o número a conferir: a nota da linha e os fatos do cartão", () => {
  test("a nota: o que a importação escreveu, dizendo que ganhou o número novo (ou que outra pessoa confere, na própria ficha)", () => {
    expect(R.notaDoNumero("A matrícula 4521 veio repetida no arquivo do sistema pago: confira o número.", false))
      .toBe("A matrícula 4521 veio repetida no arquivo do sistema pago: ganhou o número novo.");
    expect(R.notaDoNumero("Veio sem matrícula do sistema pago: confira o número.", true)).toBe("Veio sem matrícula do sistema pago: outra pessoa da secretaria confere.");
    expect(R.notaDoNumero(null, false)).toBe("Confira o número da matrícula.");
  });
  test("a matrícula que veio duas vezes no arquivo: a outra pessoa e o número que ela ganhou (só se estiver no escopo de quem vê)", () => {
    const f = R.fatosDoNumero({ matricula: 972112, motivo: "REPETIDA_NO_ARQUIVO", matriculaArquivo: "4521", vezes: 2,
      outras: [{ matricula: 972118, nome: "Rosa Souza", noEscopo: true }] });
    expect(f).toEqual([
      { rotulo: "Número novo", valor: "972112 · fica com ele" },
      { rotulo: "No sistema pago", valor: "4521, que veio duas vezes" },
      { rotulo: "A outra 4521", valor: "Rosa Souza · ganhou a 972118" }
    ]);
    const fora = R.fatosDoNumero({ matricula: 972112, motivo: "REPETIDA_NO_ARQUIVO", matriculaArquivo: "4521", vezes: 3,
      outras: [{ matricula: 4521, nome: "Rosa Souza", noEscopo: false }, { matricula: 972119, nome: "Outra Pessoa", noEscopo: true }] });
    expect(fora[1]).toEqual({ rotulo: "No sistema pago", valor: "4521, que veio 3 vezes" });
    expect(fora[2]).toEqual({ rotulo: "As outras 4521", valor: "uma ficha de outra congregação · e mais 1" });
    expect(JSON.stringify(fora)).not.toContain("Rosa");
  });
  test("a outra que ficou com o número do arquivo diz 'ficou com a'", () => {
    const f = R.fatosDoNumero({ matricula: 972112, motivo: "REPETIDA_NO_ARQUIVO", matriculaArquivo: "4521", vezes: 2, outras: [{ matricula: 4521, nome: "Rosa Souza", noEscopo: true }] });
    expect(f[2]).toEqual({ rotulo: "A outra 4521", valor: "Rosa Souza · ficou com a 4521" });
  });
  test("a matrícula que já era de outra ficha, a zerada, a vazia e a que não é número", () => {
    expect(R.fatosDoNumero({ matricula: 972130, motivo: "DE_OUTRA_FICHA", matriculaArquivo: "1180", dono: { matricula: 1180, nome: "Maria do Socorro Lima", noEscopo: true } }))
      .toEqual([{ rotulo: "Número novo", valor: "972130 · fica com ele" }, { rotulo: "No sistema pago", valor: "1180, que já era de outra ficha" },
        { rotulo: "A 1180", valor: "Maria do Socorro Lima · já tinha a 1180" }]);
    expect(R.fatosDoNumero({ matricula: 972131, motivo: "DE_OUTRA_FICHA", matriculaArquivo: "1180", dono: { matricula: 1180, nome: "X", noEscopo: false } })[2])
      .toEqual({ rotulo: "A 1180", valor: "é de uma ficha de outra congregação" });
    expect(R.fatosDoNumero({ matricula: 972140, motivo: "ZERO", matriculaArquivo: "0" })[1]).toEqual({ rotulo: "No sistema pago", valor: "0" });
    expect(R.fatosDoNumero({ matricula: 972141, motivo: "VAZIA", matriculaArquivo: null })[1]).toEqual({ rotulo: "No sistema pago", valor: "sem matrícula" });
    expect(R.fatosDoNumero({ matricula: 972142, motivo: "INVALIDA", matriculaArquivo: "12a" })[1]).toEqual({ rotulo: "No sistema pago", valor: "12a (não é um número)" });
  });
  test("sem a linha da importação (a pendência veio de outro lugar): só o número", () => {
    expect(R.fatosDoNumero({ matricula: 972150, motivo: null })).toEqual([{ rotulo: "Número novo", valor: "972150 · fica com ele" }]);
  });
});

describe("o estado de cada junção feita", () => {
  const hoje = new Date("2027-02-01T12:00:00Z");
  const base = { situacao: "FEITA", juntadaEm: "2027-01-12T15:00:00Z", temArquivo: true, mexeu: false, numeroOcupado: false, hoje, dias: 30 };
  test("dentro dos 30 dias e ninguém mexeu: dá para desfazer, até o dia certo e quantos dias faltam", () => {
    expect(R.estadoDaJuncao(base)).toEqual({ estado: "PODE", prazoAte: "2027-02-11", faltamDias: 10 });
  });
  test("passou dos 30 dias: o dia em que passou", () => {
    expect(R.estadoDaJuncao({ ...base, juntadaEm: "2026-12-30T15:00:00Z" })).toEqual({ estado: "PRAZO", prazoAte: "2027-01-29", faltamDias: 0 });
    // a limpeza dos 30 dias já tirou o que a junção guardava: também passou do prazo
    expect(R.estadoDaJuncao({ ...base, temArquivo: false }).estado).toBe("PRAZO");
  });
  test("mexeram na ficha que ficou depois da junção; o número que saiu já foi dado a outra pessoa; a desfeita", () => {
    expect(R.estadoDaJuncao({ ...base, mexeu: true }).estado).toBe("MEXEU");
    expect(R.estadoDaJuncao({ ...base, numeroOcupado: true }).estado).toBe("OCUPADO");
    expect(R.estadoDaJuncao({ ...base, situacao: "DESFEITA" }).estado).toBe("DESFEITA");
  });
});
