import { describe, expect, it } from "vitest";
import {
  agruparPorCategoria,
  alternarAdicionalNatal,
  destinoProdutoEvento,
  erroAdicionaisNatal,
  mapProdutoNatal,
  encomendasEncerradas,
  limiteRetiradaNatal,
  mensagemErroNatal,
  natalVisivel,
  chamadaPrazoNatal,
  proximaRetiradaNatal,
  type HorarioLoja,
  type ProdutoNatal,
} from "./natal";

// Aberta todos os dias, exceto segunda (dia_semana = 1).
const horarios: HorarioLoja[] = Array.from({ length: 7 }, (_, d) => ({
  dia_semana: d,
  aberto: d !== 1,
  abre: "09:00",
  fecha: d === 3 ? "18:30" : "19:00",
}));

describe("proximaRetiradaNatal", () => {
  it("sábado conta terça como 2º dia aberto (segunda fechada)", () => {
    expect(
      proximaRetiradaNatal(new Date("2026-12-05T12:00:00-03:00"), horarios),
    ).toBe("2026-12-08");
  });

  it("domingo vai para quarta", () => {
    expect(
      proximaRetiradaNatal(new Date("2026-12-06T12:00:00-03:00"), horarios),
    ).toBe("2026-12-09");
  });

  it("quinta vai para sábado", () => {
    expect(
      proximaRetiradaNatal(new Date("2026-12-10T12:00:00-03:00"), horarios),
    ).toBe("2026-12-12");
  });

  it("quarta vai para sexta", () => {
    expect(
      proximaRetiradaNatal(new Date("2026-12-02T12:00:00-03:00"), horarios),
    ).toBe("2026-12-04");
  });

  it("compra em dia fechado conta a partir de terça", () => {
    expect(
      proximaRetiradaNatal(new Date("2026-12-07T12:00:00-03:00"), horarios),
    ).toBe("2026-12-09");
  });

  it("retorna null se todos os dias estão fechados", () => {
    const fechada = horarios.map((h) => ({ ...h, aberto: false }));
    expect(
      proximaRetiradaNatal(new Date("2026-12-02T12:00:00-03:00"), fechada),
    ).toBeNull();
  });
});

describe("encomendasEncerradas", () => {
  const limite = "2026-12-22T23:59:59-03:00";

  it("no instante exato ainda está aberta", () => {
    expect(encomendasEncerradas(new Date(limite), limite)).toBe(false);
  });

  it("um segundo depois encerra", () => {
    expect(
      encomendasEncerradas(new Date("2026-12-23T00:00:00-03:00"), limite),
    ).toBe(true);
  });

  it("sem data de encerramento nunca encerra", () => {
    expect(encomendasEncerradas(new Date("2030-01-01T00:00:00Z"), null)).toBe(
      false,
    );
  });
});

describe("limiteRetiradaNatal", () => {
  it("no dia de retiradaAte usa o horário dela", () => {
    expect(
      limiteRetiradaNatal("2026-12-24", "2026-12-24T17:00:00-03:00", horarios),
    ).toBe("17:00");
  });

  it("em outro dia usa o fecha da loja", () => {
    expect(
      limiteRetiradaNatal("2026-12-23", "2026-12-24T17:00:00-03:00", horarios),
    ).toBe("18:30");
  });
});

describe("agruparPorCategoria", () => {
  const base = {
    descricao: null,
    imagem_url: null,
    preco: 10,
    medida_valor: null,
    medida_unidade: null,
    adicionais: [],
  };
  const p = (id: string, categoria_id: string | null): ProdutoNatal => ({
    ...base,
    id,
    nome: id,
    categoria_id,
  });

  it("ordena por ordem e descarta categorias vazias", () => {
    const grupos = agruparPorCategoria(
      [p("a", "c2"), p("b", "c1"), p("c", "c2")],
      [
        { id: "c2", nome: "Dois", ordem: 2 },
        { id: "c3", nome: "Vazia", ordem: 0 },
        { id: "c1", nome: "Um", ordem: 1 },
      ],
    );
    expect(grupos.map((g) => g.categoria.id)).toEqual(["c1", "c2"]);
    expect(grupos[1].produtos.map((x) => x.id)).toEqual(["a", "c"]);
  });
});

describe("mensagemErroNatal", () => {
  it("remove o código do servidor", () => {
    expect(
      mensagemErroNatal(new Error("PRAZO_INVALIDO: Escolha outra data.")),
    ).toBe("Escolha outra data.");
  });

  it("mensagem sem código volta como está", () => {
    expect(mensagemErroNatal(new Error("Falha de rede"))).toBe("Falha de rede");
  });

  it("entrada que não é Error usa a mensagem padrão", () => {
    expect(mensagemErroNatal("x")).toBe("Não foi possível encomendar.");
    expect(mensagemErroNatal(null)).toBe("Não foi possível encomendar.");
  });
});

describe("natalVisivel", () => {
  const agora = new Date("2026-12-10T12:00:00Z");

  it("false sem configuração", () => {
    expect(natalVisivel(null, agora)).toBe(false);
  });

  it("false quando inativo", () => {
    expect(natalVisivel({ ativo: false, encerra_em: null }, agora)).toBe(false);
  });

  it("false depois do encerramento", () => {
    expect(
      natalVisivel({ ativo: true, encerra_em: "2026-12-10T11:59:00Z" }, agora),
    ).toBe(false);
  });

  it("true ativo antes do encerramento ou sem data", () => {
    expect(
      natalVisivel({ ativo: true, encerra_em: "2026-12-20T00:00:00Z" }, agora),
    ).toBe(true);
    expect(natalVisivel({ ativo: true, encerra_em: null }, agora)).toBe(true);
  });
});

describe("destinoProdutoEvento", () => {
  it("produto de Natal vai para a página própria do produto", () => {
    expect(destinoProdutoEvento({ id: "p1", canal_evento: true, colecao_evento: "natal" })).toBe("/natal/item/p1");
    // mesmo se alguém desligar o canal no admin, Natal só pela página de Natal
    expect(destinoProdutoEvento({ id: "p1", canal_evento: false, colecao_evento: "natal" })).toBe("/natal/item/p1");
    expect(destinoProdutoEvento({ canal_evento: true, colecao_evento: "natal" })).toBe("/natal");
  });

  it("caixa de evento vai para /eventos", () => {
    expect(destinoProdutoEvento({ canal_evento: true, colecao_evento: "evento" })).toBe("/eventos");
    expect(destinoProdutoEvento({ canal_evento: true, colecao_evento: null })).toBe("/eventos");
  });

  it("produto normal fica na página do item", () => {
    expect(destinoProdutoEvento({ canal_evento: false, colecao_evento: "evento" })).toBeNull();
    expect(destinoProdutoEvento({})).toBeNull();
  });
});

describe("chamadaPrazoNatal", () => {
  const fim = "2026-12-20T23:00:00-03:00";
  it("conta os dias do calendário da loja", () => {
    expect(chamadaPrazoNatal(new Date("2026-12-03T10:00:00-03:00"), fim)).toBe(
      "Faltam 17 dias para encomendar",
    );
  });
  it("avisa a véspera e o último dia, mesmo perto da meia-noite UTC", () => {
    expect(chamadaPrazoNatal(new Date("2026-12-19T22:30:00-03:00"), fim)).toBe(
      "Encomendas terminam amanhã",
    );
    expect(chamadaPrazoNatal(new Date("2026-12-20T08:00:00-03:00"), fim)).toBe(
      "Hoje é o último dia para encomendar",
    );
  });
  it("não inventa urgência sem data ou depois do fim", () => {
    expect(chamadaPrazoNatal(new Date("2026-12-03T10:00:00-03:00"), null)).toBeNull();
    expect(chamadaPrazoNatal(new Date("2026-12-21T10:00:00-03:00"), fim)).toBeNull();
  });
});

describe("recheios do produto de Natal", () => {
  it("marca e desmarca sem limite", () => {
    expect(alternarAdicionalNatal([], "a", null)).toEqual(["a"]);
    expect(alternarAdicionalNatal(["a"], "b", null)).toEqual(["a", "b"]);
    expect(alternarAdicionalNatal(["a", "b"], "a", null)).toEqual(["b"]);
  });
  it("com máximo 1 troca a escolha; com máximo cheio não adiciona", () => {
    expect(alternarAdicionalNatal(["a"], "b", 1)).toEqual(["b"]);
    expect(alternarAdicionalNatal(["a", "b"], "c", 2)).toEqual(["a", "b"]);
  });
  it("exige recheio só quando o produto é obrigatório e tem opções", () => {
    const opcoes = [{ id: "a", nome: "A", preco: 4 }];
    expect(erroAdicionaisNatal({ adicional_obrigatorio: true, adicionais: opcoes }, [])).toMatch(/pelo menos/);
    expect(erroAdicionaisNatal({ adicional_obrigatorio: true, adicionais: [] }, [])).toBeNull();
    expect(erroAdicionaisNatal({ adicional_obrigatorio: false, adicionais: opcoes }, [])).toBeNull();
    expect(erroAdicionaisNatal({ adicional_maximo: 1, adicionais: opcoes }, ["a", "b"])).toMatch(/no máximo 1/);
  });
});

describe("mapProdutoNatal", () => {
  it("converte a linha do banco e esconde recheio indisponível", () => {
    const p = mapProdutoNatal({
      id: "p1", nome: "Cookie", preco: "16", natal_categoria_id: "c1", adicional_maximo: 1,
      produto_adicionais: [
        { adicionais: { id: "a", nome: "Nutella", preco: "4", disponivel: true } },
        { adicionais: { id: "b", nome: "Bueno", preco: 3, disponivel: false } },
      ],
    });
    expect(p).toMatchObject({ id: "p1", preco: 16, categoria_id: "c1", adicional_maximo: 1, adicional_obrigatorio: false });
    expect(p.adicionais).toEqual([{ id: "a", nome: "Nutella", preco: 4 }]);
  });
});
