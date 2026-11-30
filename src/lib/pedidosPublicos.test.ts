import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  getSession: vi.fn(),
}));
const totem = vi.hoisted(() => ({ ativo: false }));
const conta = vi.hoisted(() => ({ buscar: vi.fn() }));

vi.mock("./supabase", () => ({
  supabase: { rpc: banco.rpc, from: banco.from, auth: { getSession: banco.getSession } },
}));
vi.mock("./modoCardapio", () => ({ emModoToten: () => totem.ativo }));
vi.mock("./deliveryCliente", () => ({ buscarClientePorAuthUserId: conta.buscar }));
vi.mock("./errosCliente", () => ({
  ErroTecnicoCheckout: Error,
  lancarErroRpcPedido: vi.fn(),
  reportarErroCliente: vi.fn(),
}));
vi.mock("./meusIdsLocais", () => ({ listarPedidosLocais: vi.fn(() => ["id-a", "id-b"]) }));

import { buscarCupomRetornoDoPedido, buscarPedidoDelivery } from "./deliveryPedido";
import { buscarPedidosDelivery } from "./listaPedidosDelivery";
import { buscarMeusPedidos } from "./meusPedidos";
import { buscarItensPedidoParaRecompra } from "./pedirDeNovo";
import { listarPedidosLocais } from "./meusIdsLocais";

const pedido = (extra: Record<string, unknown> = {}) => ({
  id: "id-a",
  sequencia_pedido: 7,
  status: "pendente",
  status_pagamento: "pago",
  origem: "delivery",
  identificador: "DELIVERY",
  total: 20,
  desconto_aplicado: null,
  criado_em: "2026-11-30T12:00:00Z",
  pedido_itens: [{ quantidade: 2, observacoes: "sem nozes", produtos: { nome: "Item T" } }],
  ...extra,
});

/** consulta direta encadeada: devolve `linhas` no fim e registra os filtros */
function consultaDireta(linhas: unknown[]) {
  const filtros: unknown[][] = [];
  const cadeia: Record<string, unknown> = {};
  for (const metodo of ["select", "eq", "order"]) {
    cadeia[metodo] = (...args: unknown[]) => {
      filtros.push([metodo, ...args]);
      return cadeia;
    };
  }
  cadeia.limit = async () => ({ data: linhas, error: null });
  banco.from.mockReturnValue(cadeia);
  return filtros;
}

beforeEach(() => {
  totem.ativo = false;
  banco.getSession.mockResolvedValue({ data: { session: null } });
});
afterEach(() => vi.clearAllMocks());

describe("pedido pelo id", () => {
  it("usa a função pública", async () => {
    banco.rpc.mockResolvedValue({ data: pedido(), error: null });
    expect((await buscarPedidoDelivery("id-a")).sequencia_pedido).toBe(7);
    expect(banco.rpc).toHaveBeenCalledWith("obter_pedido_publico", { p_pedido_id: "id-a" });
    expect(banco.from).not.toHaveBeenCalled();
  });

  it("inexistente ou com erro do banco lança", async () => {
    banco.rpc.mockResolvedValueOnce({ data: null, error: null });
    await expect(buscarPedidoDelivery("x")).rejects.toThrow("Pedido não encontrado");
    banco.rpc.mockResolvedValueOnce({ data: null, error: { message: "sem sinal" } });
    await expect(buscarPedidoDelivery("x")).rejects.toThrow("sem sinal");
  });

  it("itens para pedir de novo vêm do mesmo lugar", async () => {
    banco.rpc.mockResolvedValue({ data: pedido(), error: null });
    expect(await buscarItensPedidoParaRecompra("id-a")).toHaveLength(1);
    expect(banco.from).not.toHaveBeenCalled();
  });

  it("cupom de retorno: função pública; erro ou ausência viram nulo", async () => {
    banco.rpc.mockResolvedValueOnce({ data: { codigo: "V", validade: null, ativo: true }, error: null });
    expect(await buscarCupomRetornoDoPedido("id-a")).toEqual({ codigo: "V", validade: null, ativo: true });
    expect(banco.rpc).toHaveBeenCalledWith("cupom_retorno_do_pedido", { p_pedido_id: "id-a" });
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    banco.rpc.mockResolvedValueOnce({ data: null, error: { message: "x" } });
    expect(await buscarCupomRetornoDoPedido("id-a")).toBeNull();
    aviso.mockRestore();
  });
});

describe("meus pedidos (mesa)", () => {
  it("lista só os ids do aparelho, sem celular, no formato da tela", async () => {
    banco.rpc.mockResolvedValue({ data: [pedido()], error: null });
    const [primeiro] = await buscarMeusPedidos();
    expect(banco.rpc).toHaveBeenCalledWith("listar_pedidos_publicos", { p_ids: ["id-a", "id-b"] });
    expect(primeiro).toMatchObject({ id: "id-a", identificador: "DELIVERY", total: 20 });
    expect(primeiro.itens).toEqual([{ quantidade: 2, nome: "Item T", observacoes: "sem nozes" }]);
  });

  it("sem nada guardado, nem consulta", async () => {
    vi.mocked(listarPedidosLocais).mockReturnValueOnce([]);
    expect(await buscarMeusPedidos()).toEqual([]);
    expect(banco.rpc).not.toHaveBeenCalled();
  });

  it("no totem não mostra pedido nenhum", async () => {
    totem.ativo = true;
    expect(await buscarMeusPedidos()).toEqual([]);
    expect(await buscarPedidosDelivery()).toEqual([]);
    expect(banco.rpc).not.toHaveBeenCalled();
    expect(banco.from).not.toHaveBeenCalled();
  });
});

describe("lista do delivery", () => {
  it("sem login: pedidos do aparelho, só os de delivery", async () => {
    banco.rpc.mockResolvedValue({ data: [pedido(), pedido({ id: "id-b", origem: "mesa" })], error: null });
    expect((await buscarPedidosDelivery()).map((p) => p.id)).toEqual(["id-a"]);
    expect(banco.from).not.toHaveBeenCalled();
  });

  it("logado com cadastro: consulta direta pelo próprio cadastro", async () => {
    banco.getSession.mockResolvedValue({ data: { session: { user: { id: "usuario" } } } });
    conta.buscar.mockResolvedValue({ id: "meu-cadastro" });
    const filtros = consultaDireta([pedido()]);
    expect(await buscarPedidosDelivery()).toHaveLength(1);
    expect(conta.buscar).toHaveBeenCalledWith("usuario");
    expect(filtros).toContainEqual(["eq", "cliente_id", "meu-cadastro"]);
    expect(filtros).toContainEqual(["eq", "origem", "delivery"]);
    expect(banco.rpc).not.toHaveBeenCalled();
  });

  it("logado sem cadastro (ex.: a conta da loja) usa o aparelho", async () => {
    banco.getSession.mockResolvedValue({ data: { session: { user: { id: "admin" } } } });
    conta.buscar.mockResolvedValue(null);
    banco.rpc.mockResolvedValue({ data: [pedido()], error: null });
    expect(await buscarPedidosDelivery()).toHaveLength(1);
    expect(banco.from).not.toHaveBeenCalled();
  });

  it("erro do banco é lançado, para a tela manter a lista anterior", async () => {
    banco.rpc.mockResolvedValue({ data: null, error: { message: "sem sinal" } });
    await expect(buscarPedidosDelivery()).rejects.toThrow("sem sinal");
  });
});
