/** "Meus pedidos" do delivery: com login, os do próprio cadastro; sem login, os feitos neste aparelho. */
import { buscarClientePorAuthUserId } from "./deliveryCliente";
import { listarPedidosLocais } from "./meusIdsLocais";
import { emModoToten } from "./modoCardapio";
import { SELECT_ITENS_RECOMPRA } from "./pedirDeNovo";
import { listarPedidosPublicos, type PedidoPublico } from "./pedidosPublicos";
import { supabase } from "./supabase";

export type PedidoListaDelivery = Pick<
  PedidoPublico,
  | "id"
  | "sequencia_pedido"
  | "status"
  | "status_pagamento"
  | "origem"
  | "modalidade"
  | "total"
  | "criado_em"
  | "tracking_url"
  | "pedido_itens"
>;

async function cadastroLogado(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const usuario = data.session?.user.id;
  if (!usuario) return null;
  return (await buscarClientePorAuthUserId(usuario))?.id ?? null;
}

/** Lança em caso de erro, para a tela manter o que já mostrava. */
export async function buscarPedidosDelivery(): Promise<PedidoListaDelivery[]> {
  if (emModoToten()) return []; // aparelho compartilhado

  const cadastro = await cadastroLogado();
  if (!cadastro) {
    const lista = await listarPedidosPublicos(listarPedidosLocais());
    return lista.filter((p) => p.origem === "delivery");
  }

  // quem tem login lê direto: a regra por linha só entrega os pedidos dele
  const { data, error } = await supabase
    .from("pedidos")
    .select(
      `id, sequencia_pedido, status, status_pagamento, origem, modalidade, total, criado_em, tracking_url,
       pedido_itens ( ${SELECT_ITENS_RECOMPRA} )`,
    )
    .eq("cliente_id", cadastro)
    .eq("origem", "delivery")
    .order("criado_em", { ascending: false })
    .limit(40);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as PedidoListaDelivery[];
}
