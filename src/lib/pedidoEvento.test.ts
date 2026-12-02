import { describe, expect, it } from "vitest";
import {
  cobrancaPendenteEvento,
  formatarValorBRL,
  podePedirDeNovo,
  rotuloCobrarNaRetirada,
} from "./pedidoEvento";

const base = { origem: "evento", status_pagamento: "sinal", total: 100 };

describe("cobrancaPendenteEvento", () => {
  it("usa valor_restante do evento_json quando há sinal pago", () => {
    const r = cobrancaPendenteEvento({
      ...base,
      evento_json: { percentual_entrada: 50, valor_entrada: 50, valor_restante: 50 },
    });
    expect(r).toEqual({ entrada: 50, restante: 50 });
  });

  it("cai para total - valor_entrada quando valor_restante falta", () => {
    const r = cobrancaPendenteEvento({
      ...base,
      total: 16.01,
      evento_json: { valor_entrada: 8.01 },
    });
    expect(r?.restante).toBe(8);
    expect(r?.entrada).toBe(8.01);
  });

  it("Eventos: restante = total - entrada, não o valor_restante duplicado (1,15 -> 0,57)", () => {
    const r = cobrancaPendenteEvento({
      ...base,
      total: 1.15,
      evento_json: { valor_entrada: 0.58, valor_restante: 0.58 },
    });
    expect(r).toEqual({ entrada: 0.58, restante: 0.57 });
  });

  it("usa valor_restante só quando falta entrada ou total", () => {
    const r = cobrancaPendenteEvento({ origem: "evento", status_pagamento: "sinal", evento_json: { valor_restante: 12 } });
    expect(r).toEqual({ entrada: 0, restante: 12 });
  });

  it("aceita números como string", () => {
    const r = cobrancaPendenteEvento({
      ...base,
      evento_json: { valor_entrada: "40.00", valor_restante: "60.00" },
    });
    expect(r).toEqual({ entrada: 40, restante: 60 });
  });

  it("nada quando o pedido está pago", () => {
    expect(
      cobrancaPendenteEvento({
        ...base,
        status_pagamento: "pago",
        evento_json: { valor_entrada: 100, valor_restante: 0 },
      }),
    ).toBeNull();
  });

  it("nada quando ainda aguarda a entrada", () => {
    expect(
      cobrancaPendenteEvento({
        ...base,
        status_pagamento: "aguardando",
        evento_json: { valor_entrada: 50, valor_restante: 50 },
      }),
    ).toBeNull();
  });

  it("nada quando o restante é zero", () => {
    expect(
      cobrancaPendenteEvento({ ...base, evento_json: { valor_entrada: 100, valor_restante: 0 } }),
    ).toBeNull();
  });

  it("nada para origem que não é evento", () => {
    expect(
      cobrancaPendenteEvento({
        ...base,
        origem: "delivery",
        evento_json: { valor_entrada: 50, valor_restante: 50 },
      }),
    ).toBeNull();
  });

  it("tolera evento_json nulo ou sem valores", () => {
    expect(cobrancaPendenteEvento({ ...base, evento_json: null })).toBeNull();
    expect(cobrancaPendenteEvento({ ...base })).toBeNull();
    expect(cobrancaPendenteEvento({ ...base, evento_json: {} })).toBeNull();
  });

  it("lê o resumo financeiro público (evento_financeiro)", () => {
    const r = cobrancaPendenteEvento({
      ...base,
      evento_financeiro: { valor_entrada: 30, valor_restante: 70 },
    });
    expect(r).toEqual({ entrada: 30, restante: 70 });
  });
});

describe("rotuloCobrarNaRetirada / formatarValorBRL", () => {
  it("formata em pt-BR", () => {
    expect(formatarValorBRL(8.5).replace(/\s/g, " ")).toBe("R$ 8,50");
  });
  it("monta o rótulo ou null", () => {
    expect(
      rotuloCobrarNaRetirada({ ...base, evento_json: { valor_entrada: 50, valor_restante: 50 } })?.replace(/\s/g, " "),
    ).toBe("Cobrar na retirada: R$ 50,00");
    expect(rotuloCobrarNaRetirada({ ...base, status_pagamento: "pago" })).toBeNull();
  });
});

describe("podePedirDeNovo", () => {
  it("esconde para pedidos de evento (Eventos e Natal)", () => {
    expect(podePedirDeNovo({ origem: "evento" })).toBe(false);
  });
  it("permite para os demais", () => {
    expect(podePedirDeNovo({ origem: "delivery" })).toBe(true);
    expect(podePedirDeNovo({ origem: null })).toBe(true);
    expect(podePedirDeNovo({})).toBe(true);
  });
});
