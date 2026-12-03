import { describe, expect, it } from "vitest";
import { pedidoEhVenda, valorFaturado } from "./pedidosAdmin";

const json = { percentual_entrada: 50, valor_entrada: 0.58, valor_restante: 0.58 };

describe("valorFaturado", () => {
  it("sinal conta só a entrada recebida", () => {
    expect(valorFaturado({ origem: "evento", status_pagamento: "sinal", total: 1.15, evento_json: json })).toBe(0.58);
  });
  it("restante recebido conta o total", () => {
    expect(valorFaturado({ origem: "evento", status_pagamento: "pago", total: 1.15, evento_json: json })).toBe(1.15);
  });
  it("encomenda sem pagamento não fatura", () => {
    expect(valorFaturado({ origem: "evento", status_pagamento: "aguardando", total: 100 })).toBe(0);
  });
  it("sinal sem entrada gravada usa a metade", () => {
    expect(valorFaturado({ origem: "evento", status_pagamento: "sinal", total: 100, evento_json: null })).toBe(50);
  });
  it("outros canais continuam pelo total", () => {
    expect(valorFaturado({ origem: "mesa", status_pagamento: "aguardando", total: 30 })).toBe(30);
    expect(valorFaturado({ origem: "delivery", total: 40 })).toBe(40);
  });
});

describe("pedidoEhVenda", () => {
  it("encomenda marcada como paga sem pagamento não é venda", () => {
    expect(pedidoEhVenda({ status: "pago", origem: "evento", status_pagamento: "aguardando" })).toBe(false);
    expect(pedidoEhVenda({ status: "entregue", origem: "evento", status_pagamento: "sinal" })).toBe(true);
    expect(pedidoEhVenda({ status: "pago", origem: "mesa", status_pagamento: "aguardando" })).toBe(true);
    expect(pedidoEhVenda({ status: "pendente", origem: "mesa" })).toBe(false);
  });
});
