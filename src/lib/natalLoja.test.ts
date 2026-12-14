import { describe, expect, it } from "vitest";
import { avisosPedidoLoja, totalPedidoLoja } from "./natalLoja";

const produto = {
  id: "p", nome: "Cookietone", descricao: null, imagem_url: null, preco: 59.9, medida_valor: null, medida_unidade: null,
  categoria_id: null, adicionais: [{ id: "a", nome: "Nutella", preco: 7.5 }, { id: "b", nome: "Doce", preco: 5 }],
};

describe("pedido de Natal pela loja", () => {
  it("soma só os recheios marcados, por unidade", () => {
    expect(totalPedidoLoja([{ id: "1", produto, quantidade: 3, adicionais: ["a"], observacoes: "" }])).toBe(202.2);
  });
  it("avisa encerramento e prazo curto, sem avisos no caso normal", () => {
    const base = { agora: new Date("2026-12-20T12:00:00-03:00"), ativo: true, encerraEm: null, data: "2026-12-23", prazoMinimo: "2026-12-22" };
    expect(avisosPedidoLoja(base)).toEqual([]);
    expect(avisosPedidoLoja({ ...base, encerraEm: "2026-12-19T23:00:00-03:00", data: "2026-12-21" })).toHaveLength(2);
  });
});
