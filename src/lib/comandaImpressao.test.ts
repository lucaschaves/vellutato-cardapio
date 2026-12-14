import { describe, expect, it } from "vitest";
import {
  montarComandaImpressao,
  rotuloAgendamentoComanda,
  rotuloModalidadeComanda,
  rotuloOrigemComanda,
  rotuloPagamentoComanda,
  rotuloQtdPedidosCliente,
} from "./comandaImpressao";
import { configPadrao, criarBloco } from "./impressaoConfig";

describe("rótulos da comanda", () => {
  it("origem e modalidade delivery/retirada", () => {
    expect(rotuloOrigemComanda("delivery")).toBe("DELIVERY");
    expect(rotuloModalidadeComanda("delivery", "retirada")).toBe(
      "RETIRADA NA LOJA",
    );
    expect(rotuloModalidadeComanda("delivery", "entrega")).toBe("ENTREGA");
    expect(rotuloModalidadeComanda("mesa", "retirada")).toBeNull();
  });

  it("pagamento pago vs na_loja vs caixa", () => {
    expect(rotuloPagamentoComanda("pago").destaque).toContain("PAGO 100%");
    expect(rotuloPagamentoComanda("na_loja").destaque).toContain(
      "PAGAR NA LOJA",
    );
    expect(rotuloPagamentoComanda("nao_aplicavel").destaque).toContain(
      "PAGAR NO CAIXA",
    );
  });

  it("agendamento retirada/entrega", () => {
    const iso = "2026-08-12T21:30:00.000Z"; // 18:30 America/Sao_Paulo (UTC-3)
    expect(rotuloAgendamentoComanda(iso, "retirada")).toBe(
      "AGENDADO RETIRADA 18:30",
    );
    expect(rotuloAgendamentoComanda(iso, "entrega")).toBe(
      "AGENDADO ENTREGA 18:30",
    );
    expect(rotuloAgendamentoComanda(null)).toBeNull();
  });

  it("qtd. de pedidos do cliente", () => {
    expect(rotuloQtdPedidosCliente(1)).toBe("PRIMEIRO PEDIDO");
    expect(rotuloQtdPedidosCliente(5)).toBe("5º PEDIDO DO CLIENTE");
    expect(rotuloQtdPedidosCliente(0)).toBeNull();
    expect(rotuloQtdPedidosCliente(null)).toBeNull();
  });
});

describe("montarComandaImpressao — destaques", () => {
  it("evidencia origem, retirada e PAGO 100% no texto", () => {
    const comanda = montarComandaImpressao({
      id: "p1",
      sequencia_pedido: 42,
      origem: "delivery",
      modalidade: "retirada",
      status_pagamento: "pago",
      identificador: "Retirada",
      cliente_nome: "Ana",
      cliente_celular: "48999999999",
      criado_em: "2026-08-07T15:00:00.000Z",
      total: 50,
      desconto_aplicado: 0,
      pedido_itens: [
        {
          quantidade: 1,
          preco_unitario: 50,
          modo_consumo: "levar",
          produtos: { nome: "Gelato" },
          pedido_item_adicionais: [],
          pedido_item_combo_escolhas: [],
        },
      ],
    });

    const texto = comanda.texto_comanda;
    expect(texto).toContain("ORIGEM: DELIVERY");
    expect(texto).toContain("RETIRADA NA LOJA");
    expect(texto).toContain("PAGO 100%");
    expect(comanda.pagamento_rotulo).toBe("PAGO 100%");
    expect(comanda.modalidade_rotulo).toBe("RETIRADA NA LOJA");
    expect(comanda.versao).toBe(4);
  });

  it("mesa sem modalidade mostra PAGAR NO CAIXA", () => {
    const comanda = montarComandaImpressao({
      id: "p2",
      sequencia_pedido: 7,
      origem: "mesa",
      status_pagamento: "nao_aplicavel",
      identificador: "Mesa 3",
      cliente_nome: "João",
      total: 20,
      pedido_itens: [
        {
          quantidade: 1,
          preco_unitario: 20,
          modo_consumo: "loja",
          produtos: { nome: "Cafe" },
        },
      ],
    });

    expect(comanda.texto_comanda).toContain("ORIGEM: MESA");
    expect(comanda.texto_comanda).toContain("PAGAR NO CAIXA");
    expect(comanda.texto_comanda).not.toContain("RETIRADA");
    expect(comanda.texto_comanda).not.toContain("AGENDADO");
  });

  it("pedido agendado impresso com horário de retirada", () => {
    const comanda = montarComandaImpressao({
      id: "p3",
      sequencia_pedido: 99,
      origem: "delivery",
      modalidade: "retirada",
      status_pagamento: "pago",
      identificador: "Retirada",
      cliente_nome: "Bia",
      criado_em: "2026-08-12T15:00:00.000Z",
      agendado_para: "2026-08-12T21:30:00.000Z",
      total: 30,
      pedido_itens: [
        {
          quantidade: 1,
          preco_unitario: 30,
          modo_consumo: "levar",
          produtos: { nome: "Sorvete" },
        },
      ],
    });

    expect(comanda.texto_comanda).toContain("AGENDADO RETIRADA 18:30");
    expect(comanda.agendamento_rotulo).toBe("AGENDADO RETIRADA 18:30");
  });

  it("campo cliente_qtd_pedidos no layout configurável", () => {
    const config = configPadrao();
    const bloco = criarBloco("campo");
    bloco.campo = "cliente_qtd_pedidos";
    config.via_cozinha.blocos = [bloco];
    config.via_cliente.ativa = false;

    const primeiro = montarComandaImpressao(
      {
        id: "p4",
        sequencia_pedido: 1,
        origem: "delivery",
        cliente_nome: "Ana",
        total: 10,
        clientes: { total_pedidos: 1 },
        pedido_itens: [
          {
            quantidade: 1,
            preco_unitario: 10,
            modo_consumo: "levar",
            produtos: { nome: "Cookie" },
          },
        ],
      },
      config,
    );
    expect(primeiro.vias[0]?.texto).toContain("PRIMEIRO PEDIDO");

    const recorrente = montarComandaImpressao(
      {
        id: "p5",
        sequencia_pedido: 2,
        origem: "delivery",
        cliente_nome: "Ana",
        total: 10,
        clientes: { total_pedidos: 4 },
        pedido_itens: [
          {
            quantidade: 1,
            preco_unitario: 10,
            modo_consumo: "levar",
            produtos: { nome: "Cookie" },
          },
        ],
      },
      config,
    );
    expect(recorrente.vias[0]?.texto).toContain("4º PEDIDO DO CLIENTE");
  });
});

describe("comanda de evento com entrada paga", () => {
  const pedidoEvento = (status: string, restante: number) => ({
    id: "ev1",
    sequencia_pedido: 9,
    origem: "evento",
    status_pagamento: status,
    cliente_nome: "Bia",
    total: 100,
    evento_json: { percentual_entrada: 50, valor_entrada: 100 - restante, valor_restante: restante },
    pedido_itens: [
      {
        quantidade: 1,
        preco_unitario: 100,
        modo_consumo: "loja",
        produtos: { nome: "Caixa de Natal" },
        pedido_item_adicionais: [],
        pedido_item_combo_escolhas: [],
      },
    ],
  });

  it("sinal com resto: imprime Cobrar na retirada nas duas vias", () => {
    const c = montarComandaImpressao(pedidoEvento("sinal", 50));
    expect(c.cobrar_na_retirada?.replace(/\s/g, " ")).toBe("Cobrar na retirada: R$ 50,00");
    expect(c.pagamento_rotulo).toBe("PAGO 50%");
    for (const via of c.vias) expect(via.texto).toContain("COBRAR NA RETIRADA: R$ 50,00");
  });

  it("pago: não imprime a linha", () => {
    const c = montarComandaImpressao(pedidoEvento("pago", 0));
    expect(c.cobrar_na_retirada).toBeNull();
    expect(c.texto_comanda).not.toContain("COBRAR NA RETIRADA");
  });
});
