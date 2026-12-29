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

describe("ao desfazer, como fica o CPF, o e-mail e o celular da ficha que ficou (#201)", () => {
  test("o que tinha valor antes da junção volta a ele; o que estava vazio fica vazio, e não se diz que voltou", () => {
    expect(R.comoFicaAoDesfazer(["Cpf", "Telefone", "Email"], { Telefone: "(91) 90000-0001", Email: "teste@exemplo.org" }, [])).toEqual({ aoDeAntes: ["Telefone", "Email"], semComoAntes: ["Cpf"] });
    expect(R.comoFicaAoDesfazer(["Telefone", "Email"], { Telefone: null, Email: " " }, [])).toEqual({ aoDeAntes: [], semComoAntes: ["Telefone", "Email"] });
  });
  test("o que não ficou guardado (o CPF que a junção não trocou) não entra em nenhuma das duas listas", () => {
    expect(R.comoFicaAoDesfazer(["Cpf", "Email"], { Email: "teste@exemplo.org" }, ["Cpf"])).toEqual({ aoDeAntes: ["Email"], semComoAntes: [] });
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
    // a outra linha da mesma matrícula foi descartada na importação (só sobrou esta): veio repetida, então veio ao menos duas vezes; nunca "1 vezes"
    const so = R.fatosDoNumero({ matricula: 972015, motivo: "REPETIDA_NO_ARQUIVO", matriculaArquivo: "3310", vezes: 1, outras: [] });
    expect(so[1]).toEqual({ rotulo: "No sistema pago", valor: "3310, que veio duas vezes" });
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

describe("onde estão os números a conferir (o cartão da área e da Geral, r37-repetidas)", () => {
  const grupos = [
    { area: "Área 2", congregacao: "Vila Nova", n: 3 }, { area: "Área 2", congregacao: "Bela Vista", n: 6 }, { area: "Área 2", congregacao: "Monte Sião", n: 5 },
    { area: "Área 2", congregacao: "Cidade Jardim", n: 9 }, { area: "Área 5", congregacao: "Primavera", n: 19 }, { area: null, congregacao: "Sede", n: 14 },
    { area: "Área 7", congregacao: "Betel", n: 4 }, { area: "Área 9", congregacao: "Esperança", n: 2 }, { area: "Área 9", congregacao: "Canaã", n: 1 }
  ];
  test("a Geral: por área, as três com mais e as outras somadas; a primeira diz a congregação com mais", () => {
    expect(R.ondeEstaoOsNumeros(grupos, { geral: true })).toEqual([
      { rotulo: "Área 2", valor: "23 · Cidade Jardim tem 9" }, { rotulo: "Área 5", valor: "19" }, { rotulo: "Sede", valor: "14" },
      { rotulo: "As outras 2 áreas", valor: "7" }
    ]);
  });
  test("a área: por congregação, as três com mais e as outras somadas", () => {
    const daArea = grupos.filter((g) => g.area === "Área 2").concat([{ area: "Área 2", congregacao: "Betânia", n: 1 }]);
    expect(R.ondeEstaoOsNumeros(daArea, { geral: false })).toEqual([
      { rotulo: "Cidade Jardim", valor: "9" }, { rotulo: "Bela Vista", valor: "6" }, { rotulo: "Monte Sião", valor: "5" }, { rotulo: "As outras 2", valor: "4" }
    ]);
  });
  test("sobrou um só: aparece com o nome; a ficha sem congregação; o milhar com ponto", () => {
    expect(R.ondeEstaoOsNumeros([{ area: "Área 2", congregacao: "A", n: 1200 }, { area: "Área 2", congregacao: "B", n: 2 }, { area: "Área 2", congregacao: "C", n: 2 },
      { area: null, congregacao: null, n: 1 }], { geral: false })).toEqual([
      { rotulo: "A", valor: "1.200" }, { rotulo: "B", valor: "2" }, { rotulo: "C", valor: "2" }, { rotulo: "Sem congregação", valor: "1" }]);
    expect(R.ondeEstaoOsNumeros([], { geral: true })).toEqual([]);
    expect(R.ondeEstaoOsNumeros(null, { geral: true })).toEqual([]);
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
  test("o que mudou na ficha que ficou depois da junção, pelo nome que a tela usa (a decisão do responsável de 17/12/2026: a Geral desfaz assim mesmo e confere)", () => {
    // as partes do endereço contam uma vez só; na ordem dos campos da ficha; coluna desconhecida não aparece
    expect(R.rotulosDasColunas(["IgrejaAnterior", "EnderecoCep", "Telefone", "EnderecoCidade", "ColunaQueNaoExiste"])).toEqual(["Celular", "Endereço", "Igreja anterior"]);
    expect(R.rotulosDasColunas([])).toEqual([]);
    // o que mudou depois fica inteiro: o endereço anda com as 9 partes, a congregação com a Extensão (desfazer não deixa um endereço meio de cada)
    expect(R.camposDasColunas(["EnderecoNumero"]).flatMap((c) => c.colunas)).toEqual(["Endereco", "EnderecoLogradouro", "EnderecoNumero", "EnderecoComplemento",
      "EnderecoBairroId", "EnderecoBairroTexto", "EnderecoCidade", "EnderecoUF", "EnderecoCep"]);
    expect(R.camposDasColunas(["ExtensaoId"]).flatMap((c) => c.colunas)).toEqual(["CongregacaoId", "ExtensaoId"]);
  });
});

describe("#141: a dupla com registro reservado fora da Geral (a decisão A do responsável, 17/12/2026)", () => {
  test("o registro reservado são as quatro tabelas de sempre; fora da Geral só entra na conta o que tem nome (o portão de 17/12: nada sensível, nem \"outros registros\")", () => {
    expect([...R.RESERVADAS].sort()).toEqual(["IncidenteEnvolvidos", "MedidasCautelares", "ProcedimentosAbandono", "ProcessosDisciplinares"]);
    const contagens = [{ t: "Presencas", n: 3 }, { t: "ProcessosDisciplinares", n: 1 }, { t: "NotasPastorais", n: 2 }, { t: "IncidenteEnvolvidos", n: 1 },
      { t: "MedidasCautelares", n: 1 }, { t: "ProcedimentosAbandono", n: 2 }, { t: "TentativasContatoAbandono", n: 3 }, { t: "DenunciasOuvidoria", n: 1 }, { t: "Dizimistas", n: 1 }];
    expect(R.soComNome(contagens)).toEqual([{ t: "Presencas", n: 3 }, { t: "Dizimistas", n: 1 }]);
    // a mesma prévia de uma ficha sem nada sensível; a da Geral continua com "outros registros"
    expect(R.previaParaTela(R.soComNome(contagens))).toEqual(R.previaParaTela([{ t: "Presencas", n: 3 }, { t: "Dizimistas", n: 1 }]));
    expect(R.previaParaTela(R.soComNome(contagens)).some((p) => p.rotulo === "outros registros")).toBe(false);
    expect(R.previaParaTela(contagens).find((p) => p.rotulo === "outros registros").n).toBe(11);
    for (const t of R.RESERVADAS) expect(R.rotuloDaTabela(t)).toBeNull();
  });
  test("não há mais o aviso que só nascia do registro reservado", () => {
    expect(R.avisoDoReservado).toBeUndefined();
  });
  test("o aviso no sino da Geral: as matrículas e quem juntou, sem dizer que registro é", () => {
    const a = R.avisoDaJuncaoParaConferir({ quem: "Paulo Teste Local", matricula: 4501, fica: 1201, sai: 1202 });
    expect(a.titulo).toBe("Junção de fichas para conferir");
    expect(a.mensagem).toBe("Paulo Teste Local (matrícula 4501) juntou as fichas 1201 e 1202 (a 1202 deixou de existir). Uma delas tinha registro que só a "
      + "Secretaria Geral vê; depois da junção, ele está na 1201. Confira logo em \"Fichas repetidas\": dá para desfazer em até 30 dias.");
    // o registro que já estava na ficha que fica: o texto não diz que algo "foi junto" (o portão de 17/12, M2)
    expect(a.mensagem).not.toMatch(/foi junto/);
    expect(`${a.titulo} ${a.mensagem}`).not.toMatch(/disciplin|cautelar|incidente|abandono|processo/i);
    expect(R.avisoDaJuncaoParaConferir({ quem: "", matricula: 4501, fica: 1, sai: 2 }).mensagem).toMatch(/^A secretaria \(matrícula 4501\) juntou/);
  });
});
