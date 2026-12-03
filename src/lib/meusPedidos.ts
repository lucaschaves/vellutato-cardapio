import { listarPedidosLocais } from "./meusIdsLocais";
import { emModoToten } from "./modoCardapio";
import { listarPedidosPublicos } from "./pedidosPublicos";

export interface ItemMeuPedido {
  quantidade: number;
  nome: string;
  observacoes: string | null;
}

export interface MeuPedido {
  id: string;
  sequencia_pedido: number;
  status: string;
  total: number | null;
  identificador: string;
  criado_em: string;
  desconto_aplicado: number | null;
  itens: ItemMeuPedido[];
}

/** Pedidos feitos neste aparelho. No totem, que é compartilhado, nunca lista. */
export async function buscarMeusPedidos(): Promise<MeuPedido[]> {
  if (emModoToten()) return [];
  const lista = await listarPedidosPublicos(listarPedidosLocais());
  return lista.map((p) => ({
    id: p.id,
    sequencia_pedido: p.sequencia_pedido,
    status: p.status,
    total: p.total,
    identificador: p.identificador,
    criado_em: p.criado_em,
    desconto_aplicado: p.desconto_aplicado,
    itens: p.pedido_itens.map((i) => ({
      quantidade: i.quantidade,
      nome: i.produtos?.nome || "Item",
      observacoes: i.observacoes,
    })),
  }));
}

export const STATUS_PEDIDO_CLIENTE: Record<string, string> = {
  pendente: "Aguardando cozinha",
  em_producao: "Em preparo",
  pronto: "Pronto para retirar",
  entregue: "Entregue",
  pago: "Finalizado",
  cancelado: "Cancelado",
};
