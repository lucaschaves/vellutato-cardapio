/**
 * Leitura de pedidos sem login (funções de `supabase/seguranca/10-somar-pedidos.sql`).
 * A chave é o id do pedido. O banco não devolve CPF, e-mail, celular inteiro nem o cadastro.
 */
import type { ItemPedidoDelivery } from "./deliveryPedido";
import { supabase } from "./supabase";

export interface PedidoPublico {
  id: string;
  sequencia_pedido: number;
  status: string;
  origem: string;
  modalidade: string | null;
  status_pagamento: string | null;
  identificador: string;
  /** Só o primeiro nome. */
  cliente_nome: string;
  /** Quatro últimos dígitos. */
  cliente_celular_final: string;
  total: number | null;
  valor_total: number | null;
  taxa_entrega: number | null;
  subtotal_itens: number | null;
  desconto_aplicado: number | null;
  agendado_para: string | null;
  criado_em: string;
  tracking_url: string | null;
  /** Ausente nas listas; nulo em pedidos com mais de 30 dias. */
  endereco_json?: Record<string, string | number | null> | null;
  /** Só no detalhe de pedido de evento/Natal: valores da entrada e do restante (sem dados pessoais). */
  evento_financeiro?: {
    percentual_entrada?: number | string | null;
    valor_entrada?: number | string | null;
    valor_restante?: number | string | null;
  } | null;
  pedido_itens: ItemPedidoDelivery[];
}

export interface CupomRetorno {
  codigo: string;
  validade: string | null;
  ativo: boolean;
}

// As funções novas ainda não estão em types/supabase.ts (gerado a partir da produção).
async function chamar<T>(funcao: string, args: Record<string, unknown>): Promise<T> {
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    f: string,
    a: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
  const { data, error } = await rpc(funcao, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export function obterPedidoPublico(pedidoId: string): Promise<PedidoPublico | null> {
  return chamar("obter_pedido_publico", { p_pedido_id: pedidoId });
}

/** Mais novos primeiro; ids que não existem são ignorados. O banco aceita até 40. */
export async function listarPedidosPublicos(ids: string[]): Promise<PedidoPublico[]> {
  if (ids.length === 0) return [];
  return (await chamar<PedidoPublico[] | null>("listar_pedidos_publicos", { p_ids: ids })) ?? [];
}

export function obterCupomRetornoPublico(pedidoId: string): Promise<CupomRetorno | null> {
  return chamar("cupom_retorno_do_pedido", { p_pedido_id: pedidoId });
}
