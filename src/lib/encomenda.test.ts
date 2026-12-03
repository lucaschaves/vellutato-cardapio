import { describe, expect, it } from "vitest";
import {
  eventoComRestanteRecebido,
  podeFecharNoCaixa,
  rotuloDiaHoraAgendada,
  situacaoPagamentoEvento,
} from "./encomenda";

const agora = new Date("2026-12-03T23:59:00-03:00");

describe("podeFecharNoCaixa", () => {
  it("nunca fecha encomenda com retirada futura", () => {
    expect(podeFecharNoCaixa({ status: "pendente", status_pagamento: "pago", agendado_para: "2026-12-23T15:00:00-03:00" }, agora)).toBe(false);
  });
  it("nunca fecha pedido sem pagamento nem com restante a receber", () => {
    expect(podeFecharNoCaixa({ status: "aguardando_pagamento", status_pagamento: "aguardando" }, agora)).toBe(false);
    expect(podeFecharNoCaixa({ status: "pronto", status_pagamento: "sinal", agendado_para: "2026-12-01T15:00:00-03:00" }, agora)).toBe(false);
  });
  it("fecha o pedido comum e o agendado que já passou", () => {
    expect(podeFecharNoCaixa({ status: "pronto", status_pagamento: "pago", agendado_para: null }, agora)).toBe(true);
    expect(podeFecharNoCaixa({ status: "entregue", status_pagamento: null, agendado_para: "2026-12-03T15:00:00-03:00" }, agora)).toBe(true);
  });
});

describe("rotuloDiaHoraAgendada", () => {
  const base = new Date("2026-12-03T10:00:00-03:00");
  it("diz hoje, amanhã ou o dia da semana com a data", () => {
    expect(rotuloDiaHoraAgendada("2026-12-03T15:00:00-03:00", base)).toBe("hoje às 15:00");
    expect(rotuloDiaHoraAgendada("2026-12-04T09:30:00-03:00", base)).toBe("amanhã às 09:30");
    expect(rotuloDiaHoraAgendada("2026-12-24T17:00:00-03:00", base)).toBe("qui, 24/12 às 17:00");
  });
});

describe("pagamento de evento", () => {
  const json = { percentual_entrada: 50, valor_entrada: 50, valor_restante: 50 };
  const pedido = { origem: "evento", total: 100, evento_json: json };
  it("distingue sem pagamento, falta receber, recebido e integral", () => {
    expect(situacaoPagamentoEvento({ ...pedido, status_pagamento: "aguardando" })?.texto).toBe("Entrada não paga");
    expect(situacaoPagamentoEvento({ ...pedido, status_pagamento: "sinal" })?.texto).toBe("Entrada R$ 50,00. Falta R$ 50,00");
    expect(situacaoPagamentoEvento({ ...pedido, status_pagamento: "pago", evento_json: eventoComRestanteRecebido(json, "2026-12-24T18:00:00Z") })?.texto).toBe("Pago: entrada e restante recebidos");
    expect(situacaoPagamentoEvento({ ...pedido, status_pagamento: "pago", evento_json: { percentual_entrada: 100 } })?.texto).toBe("Pago integralmente");
    expect(situacaoPagamentoEvento({ origem: "delivery", status_pagamento: "pago" })).toBeNull();
  });
  it("registrar o restante preserva os dados do pedido", () => {
    expect(eventoComRestanteRecebido(json, "x")).toEqual({ ...json, restante_recebido_em: "x" });
  });
});
