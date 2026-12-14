import { describe, expect, it } from "vitest";
import { rotuloQuantoPago } from "./pedidoEvento";

describe("rotuloQuantoPago", () => {
  it("mostra 100% em pedido pago", () => {
    expect(rotuloQuantoPago({ origem: "delivery", status_pagamento: "pago" })).toEqual({ texto: "PAGO 100%", parcial: false });
  });
  it("mostra 50% e quanto falta na entrada", () => {
    expect(rotuloQuantoPago({ origem: "evento", status_pagamento: "sinal", total: 100, evento_json: { valor_entrada: 50 } })).toEqual({
      texto: "PAGO 50% · FALTA R$ 50,00",
      parcial: true,
    });
  });
  it("não marca pedido sem pagamento", () => {
    expect(rotuloQuantoPago({ status_pagamento: "aguardando" })).toBeNull();
    expect(rotuloQuantoPago({ status_pagamento: "na_loja" })).toBeNull();
  });
});
