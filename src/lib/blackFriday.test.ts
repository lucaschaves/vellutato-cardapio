import { describe, expect, it } from "vitest";
import {
  campanhaVigente,
  categoriaBlackFriday,
  descontoBlackFridayUnidade,
  escolherMaiorDesconto,
  metadeUnidade,
} from "./blackFriday";

const cookies = new Set(["cookie", "brownie"]);

describe("Black Friday", () => {
  it("metade de uma unidade arredonda meio centavo para cima", () => {
    expect(metadeUnidade(10)).toBe(5);
    expect(metadeUnidade(9.99)).toBe(5);
    expect(metadeUnidade(9.9)).toBe(4.95);
  });

  it("só vale entre as datas, inclusive", () => {
    const hoje = new Date("2026-11-27T15:00:00-03:00");
    expect(campanhaVigente("2026-11-27", "2026-11-30", hoje)).toBe(true);
    expect(campanhaVigente("2026-11-28", "2026-11-30", hoje)).toBe(false);
    expect(campanhaVigente(null, "2026-11-30", hoje)).toBe(false);
  });

  it("só vale com mais de 2 itens, e a bebida não é a base", () => {
    const um = descontoBlackFridayUnidade(
      [{ produtoId: "cookie", precoBase: 13, quantidade: 1 }],
      cookies,
      true,
    );
    expect(um.valor).toBe(0);

    const dois = descontoBlackFridayUnidade(
      [
        { produtoId: "cookie", precoBase: 13, quantidade: 1 },
        { produtoId: "bebida", precoBase: 6, quantidade: 1 },
      ],
      cookies,
      true,
    );
    expect(dois).toEqual({ valor: 6.5, produtoId: "cookie" });

    const soCookies = descontoBlackFridayUnidade(
      [{ produtoId: "cookie", precoBase: 13, quantidade: 2 }],
      cookies,
      true,
    );
    expect(soCookies).toEqual({ valor: 6.5, produtoId: "cookie" });

    const comBebida = descontoBlackFridayUnidade(
      [
        { produtoId: "cookie", precoBase: 13, quantidade: 2 },
        { produtoId: "bebida", precoBase: 6, quantidade: 1 },
      ],
      cookies,
      true,
    );
    expect(comBebida).toEqual({ valor: 6.5, produtoId: "cookie" });

    const soBebidas = descontoBlackFridayUnidade(
      [{ produtoId: "bebida", precoBase: 6, quantidade: 3 }],
      cookies,
      true,
    );
    expect(soBebidas.valor).toBe(0);
  });

  it("aceita só cookies, cookie salgado e brownies", () => {
    expect(categoriaBlackFriday("Cookies", "cookies")).toBe(true);
    expect(categoriaBlackFriday("Cookie Salgado", "cookie-salgado")).toBe(true);
    expect(categoriaBlackFriday("Brownies", "brownies")).toBe(true);
    expect(categoriaBlackFriday("Bebidas Geladas", "bebidas-geladas")).toBe(
      false,
    );
    expect(categoriaBlackFriday("Caixinhas/Combos", "combos")).toBe(false);
    expect(categoriaBlackFriday("Verão", "verao")).toBe(false);
  });

  it("dá 50% em uma unidade do cookie ou brownie mais barato", () => {
    const desconto = descontoBlackFridayUnidade(
      [
        { produtoId: "cookie", precoBase: 12, quantidade: 3 },
        { produtoId: "brownie", precoBase: 8, quantidade: 2 },
      ],
      cookies,
      true,
    );
    expect(desconto).toEqual({ valor: 4, produtoId: "brownie" });
  });

  it("ignora brinde, preço zero e campanha fora da vigência", () => {
    expect(
      descontoBlackFridayUnidade(
        [{ produtoId: "cookie", precoBase: 10, quantidade: 1, ehBrinde: true }],
        cookies,
        true,
      ).valor,
    ).toBe(0);
    expect(
      descontoBlackFridayUnidade(
        [{ produtoId: "cookie", precoBase: 10, quantidade: 1 }],
        cookies,
        false,
      ).valor,
    ).toBe(0);
  });

  it("não soma com cupom: fica o maior, e no empate a Black Friday", () => {
    expect(escolherMaiorDesconto(4, 10)).toEqual({ origem: "cupom", valor: 10 });
    expect(escolherMaiorDesconto(8, 3)).toEqual({
      origem: "black_friday",
      valor: 8,
    });
    expect(escolherMaiorDesconto(5, 5)).toEqual({
      origem: "black_friday",
      valor: 5,
    });
  });
});
