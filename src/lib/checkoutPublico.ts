/**
 * Pedido feito pelo cliente (funções de `supabase/seguranca/14-somar-checkout.sql`).
 * Vão só nome e celular: o banco acha ou cria o cadastro e NÃO devolve o id. Os cupons vão junto,
 * são conferidos antes e anexados na mesma operação. O painel continua usando as funções antigas.
 */
import type { CupomValidado } from "./cupons";
import type { NovoPedidoDelivery } from "./deliveryPedido";
import { lancarErroRpcPedido } from "./errosCliente";
import type { NovoPedidoCompleto } from "./pedidos";
import { supabase } from "./supabase";

export interface PedidoCriado {
  pedido_id: string;
  sequencia_pedido: number;
}

export interface EventoCriado {
  pedido_id?: string;
  avisos?: string[];
  total?: number;
  valor_entrada?: number;
}

async function criar<T>(
  funcao: string,
  args: Record<string, unknown>,
  props: Record<string, unknown>,
): Promise<T> {
  // funções ainda fora de types/supabase.ts (gerado a partir da produção)
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    f: string,
    a: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
  const { data, error } = await rpc(funcao, args);
  if (error) lancarErroRpcPedido(error, "criar_pedido", { props });
  return data as T;
}

function listaCupons(cupons?: CupomValidado[]) {
  return cupons?.length ? cupons.map((c) => ({ cupom_id: c.id, desconto: c.desconto })) : null;
}

export function criarPedidoDeliveryPublico(
  pedido: Omit<NovoPedidoDelivery, "cliente_id">,
  opts: { email?: string | null; cupons?: CupomValidado[]; observacao?: string } = {},
): Promise<PedidoCriado> {
  const args = {
      p_cliente_nome: pedido.cliente_nome,
      p_cliente_celular: pedido.cliente_celular,
      p_cupom_id: pedido.cupom_id,
      p_desconto: pedido.desconto,
      p_identificador: pedido.identificador,
      p_total: pedido.total,
      p_valor_total: pedido.valor_total,
      p_itens: pedido.itens,
      p_modalidade: pedido.modalidade,
      p_status_pagamento: pedido.status_pagamento,
      p_taxa_entrega: pedido.taxa_entrega,
      p_subtotal_itens: pedido.subtotal_itens,
      p_cpf_nota: pedido.cpf_nota,
      p_endereco_json: pedido.endereco,
      p_distancia_km: pedido.distancia_km,
      p_desconto_frete: pedido.desconto_frete ?? 0,
      p_acrescimo_clima: pedido.acrescimo_clima ?? 0,
      p_agendado_para: pedido.agendado_para || null,
      p_email: opts.email?.trim() || null,
      p_cupons: listaCupons(opts.cupons),
    };
  const props = { modalidade: pedido.modalidade };
  const observacao = opts.observacao?.trim();
  // sem observação, o caminho é o de sempre
  return observacao
    ? criar("criar_pedido_delivery_observado", { p_args: args, p_observacao: observacao }, props)
    : criar("criar_pedido_delivery_publico", args, props);
}

/** Mesa, balcão e totem. */
export function criarPedidoCompletoPublico(
  pedido: Omit<NovoPedidoCompleto, "cliente_id">,
  opts: { cupons?: CupomValidado[] } = {},
): Promise<PedidoCriado> {
  return criar(
    "criar_pedido_completo_publico",
    {
      p_cliente_nome: pedido.cliente_nome,
      p_cliente_celular: pedido.cliente_celular,
      p_cupom_id: pedido.cupom_id,
      p_desconto: pedido.desconto,
      p_origem: pedido.origem,
      p_identificador: pedido.identificador,
      p_total: pedido.total,
      p_valor_total: pedido.valor_total,
      p_itens: pedido.itens,
      p_agendado_para: pedido.agendado_para || null,
      p_cupons: listaCupons(opts.cupons),
    },
    { origem: pedido.origem },
  );
}

/** Encomenda de evento: os parâmetros são os da função, sem `p_cliente_id`. */
export function criarPedidoEventoPublico(args: Record<string, unknown>): Promise<EventoCriado> {
  return criar("criar_pedido_evento_publico", args, { origem: "evento" });
}

/** Encomenda de Natal: preço e total são calculados no banco; nada de valores vindos do cliente. */
export function criarPedidoNatalPublico(args: Record<string, unknown>): Promise<EventoCriado> {
  return criar("criar_pedido_natal_publico", args, { origem: "evento" });
}
