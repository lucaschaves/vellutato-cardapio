import { afterEach, describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: { rpc: banco.rpc } }));
vi.mock("./errosCliente", () => ({
  lancarErroRpcPedido: (erro: { message: string }) => {
    throw new Error(erro.message);
  },
}));

import { criarPedidoCompletoPublico, criarPedidoDeliveryPublico, criarPedidoEventoPublico, criarPedidoNatalPublico } from "./checkoutPublico";
import { revalidarCuponsAplicados, validarCupom, type CupomValidado } from "./cupons";

const cupom = (n: number): CupomValidado => ({
  id: `cupom-${n}`, codigo: `C${n}`, tipo: "fixo", valor: n, desconto: n, usos: 0, acumulativo: true,
});
const base = {
  cliente_nome: "Ana Teste", cliente_celular: "11900000001", cupom_id: null, desconto: 0,
  identificador: "RETIRADA", total: 10, valor_total: 10, itens: [],
};
const delivery = {
  ...base, modalidade: "retirada" as const, status_pagamento: "na_loja" as const, taxa_entrega: 0,
  subtotal_itens: 10, cpf_nota: null, endereco: null, distancia_km: null,
};
const ultima = () => banco.rpc.mock.lastCall as [string, Record<string, unknown>];
const ok = () => banco.rpc.mockResolvedValue({ data: { pedido_id: "p1", sequencia_pedido: 1 }, error: null });

afterEach(() => vi.clearAllMocks());

describe("criar pedido sem id de cadastro", () => {
  it("delivery: nomes dos parâmetros, e-mail e cupons juntos", async () => {
    ok();
    const r = await criarPedidoDeliveryPublico({ ...delivery, cupom_id: "cupom-1" }, { email: "a@exemplo.test", cupons: [cupom(1), cupom(2)] });
    expect(r.pedido_id).toBe("p1");
    const [funcao, args] = ultima();
    expect(funcao).toBe("criar_pedido_delivery_publico");
    expect(Object.keys(args).sort()).toEqual([
      "p_acrescimo_clima", "p_agendado_para", "p_cliente_celular", "p_cliente_nome", "p_cpf_nota", "p_cupom_id",
      "p_cupons", "p_desconto", "p_desconto_frete", "p_distancia_km", "p_email", "p_endereco_json",
      "p_identificador", "p_itens", "p_modalidade", "p_status_pagamento", "p_subtotal_itens", "p_taxa_entrega",
      "p_total", "p_valor_total",
    ]);
    expect(args.p_cupons).toEqual([{ cupom_id: "cupom-1", desconto: 1 }, { cupom_id: "cupom-2", desconto: 2 }]);
    expect(args.p_email).toBe("a@exemplo.test");
  });

  it("sem cupom e sem e-mail manda nulos", async () => {
    ok();
    await criarPedidoDeliveryPublico(delivery);
    expect(ultima()[1]).toMatchObject({ p_cupons: null, p_email: null, p_agendado_para: null, p_desconto_frete: 0 });
  });

  it("mesa, balcão e totem", async () => {
    ok();
    await criarPedidoCompletoPublico({ ...base, origem: "mesa", identificador: "Mesa 1" }, { cupons: [] });
    const [funcao, args] = ultima();
    expect(funcao).toBe("criar_pedido_completo_publico");
    expect(Object.keys(args).sort()).toEqual([
      "p_agendado_para", "p_cliente_celular", "p_cliente_nome", "p_cupom_id", "p_cupons", "p_desconto",
      "p_identificador", "p_itens", "p_origem", "p_total", "p_valor_total",
    ]);
    expect(args.p_cupons).toBeNull();
  });

  it("evento repassa os parâmetros e os avisos", async () => {
    banco.rpc.mockResolvedValue({ data: { pedido_id: "p2", avisos: ["limite"] }, error: null });
    const r = await criarPedidoEventoPublico({ p_cliente_nome: "Ana Teste" });
    expect(r).toEqual({ pedido_id: "p2", avisos: ["limite"] });
    expect(ultima()).toEqual(["criar_pedido_evento_publico", { p_cliente_nome: "Ana Teste" }]);
  });

  it("natal chama o RPC próprio sem id de cadastro", async () => {
    banco.rpc.mockResolvedValue({ data: { pedido_id: "p3", total: 30, valor_entrada: 15 }, error: null });
    const r = await criarPedidoNatalPublico({ p_cliente_nome: "Ana Teste" });
    expect(r).toEqual({ pedido_id: "p3", total: 30, valor_entrada: 15 });
    const [funcao, args] = ultima();
    expect(funcao).toBe("criar_pedido_natal_publico");
    expect(args).not.toHaveProperty("p_cliente_id");
  });

  it("erro do banco é tratado como hoje", async () => {
    banco.rpc.mockResolvedValue({ data: null, error: { message: "LOJA_FECHADA: fechada" } });
    await expect(criarPedidoDeliveryPublico(delivery)).rejects.toThrow("LOJA_FECHADA");
    await expect(criarPedidoCompletoPublico({ ...base, origem: "balcao" })).rejects.toThrow("LOJA_FECHADA");
    await expect(criarPedidoEventoPublico({})).rejects.toThrow("LOJA_FECHADA");
    await expect(criarPedidoNatalPublico({})).rejects.toThrow("LOJA_FECHADA");
  });
});

describe("cupom conferido pelo celular", () => {
  const resposta = { data: { ok: true, cupom: { id: "x", codigo: "ABC", tipo: "fixo", valor: 2, desconto: 2, usos: 0 } }, error: null };

  it("manda o celular só com dígitos, nunca um id", async () => {
    banco.rpc.mockResolvedValue(resposta);
    const r = await validarCupom(" abc ", 10, "(11) 90000-0001");
    expect(r.ok).toBe(true);
    expect(ultima()).toEqual(["validar_cupom_publico", { p_codigo: "ABC", p_subtotal: 10, p_celular: "11900000001" }]);
  });

  it("celular incompleto ou ausente vai nulo", async () => {
    banco.rpc.mockResolvedValue(resposta);
    await validarCupom("ABC", 10, "(11) 9");
    expect(ultima()[1].p_celular).toBeNull();
    await validarCupom("ABC", 10);
    expect(ultima()[1].p_celular).toBeNull();
  });

  it("revalidar usa o mesmo caminho", async () => {
    banco.rpc.mockResolvedValue(resposta);
    await revalidarCuponsAplicados([cupom(1)], 10, "11900000001");
    expect(ultima()[0]).toBe("validar_cupom_publico");
  });
});
