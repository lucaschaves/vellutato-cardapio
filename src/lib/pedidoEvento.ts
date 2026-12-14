/** Valores de pedidos de Eventos/Natal (entrada de 50% ou 100%) e regras de tela ligadas a eles. */

type Numerico = number | string | null | undefined;

export type FinanceiroEvento = {
  valor_entrada?: Numerico;
  valor_restante?: Numerico;
};

export type PedidoComEvento = {
  origem?: string | null;
  status_pagamento?: string | null;
  total?: Numerico;
  valor_total?: Numerico;
  /** Pedidos do painel: o JSON completo gravado pelo banco. */
  evento_json?: FinanceiroEvento | null;
  /** Pedidos públicos (cliente): só os valores, sem dados pessoais. */
  evento_financeiro?: FinanceiroEvento | null;
};

function numero(v: Numerico): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}


/**
 * Entrada paga e valor que falta cobrar na retirada.
 * Só existe para pedido de evento com sinal pago e restante > 0; senão devolve null.
 */
export function cobrancaPendenteEvento(
  pedido: PedidoComEvento,
): { entrada: number; restante: number } | null {
  if (pedido.origem !== "evento" || pedido.status_pagamento !== "sinal") return null;
  const f = pedido.evento_json ?? pedido.evento_financeiro;
  if (!f) return null;
  const entrada = numero(f.valor_entrada);
  const total = numero(pedido.total) ?? numero(pedido.valor_total);
  // total - entrada em centavos manda: criar_pedido_evento grava valor_restante por round() próprio,
  // que pode somar 1 centavo a mais (1,15 -> 0,58 + 0,58). valor_restante só entra sem entrada ou total.
  const restante =
    entrada !== null && total !== null
      ? Math.round(total * 100 - entrada * 100) / 100
      : numero(f.valor_restante);
  if (restante === null) return null;
  if (!(restante > 0)) return null;
  return { entrada: entrada ?? 0, restante };
}

export function formatarValorBRL(valor: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor).replace(/\u00a0/g, " ");
}

/** "Cobrar na retirada: R$ X,XX" ou null quando não há nada a cobrar. */
export function rotuloCobrarNaRetirada(pedido: PedidoComEvento): string | null {
  const c = cobrancaPendenteEvento(pedido);
  return c ? `Cobrar na retirada: ${formatarValorBRL(c.restante)}` : null;
}

/** Quanto já foi pago, para a loja bater o olho: null quando nada foi pago. */
export function rotuloQuantoPago(pedido: PedidoComEvento): { texto: string; parcial: boolean } | null {
  if (pedido.status_pagamento === "pago") return { texto: "PAGO 100%", parcial: false };
  if (pedido.status_pagamento !== "sinal") return null;
  const falta = cobrancaPendenteEvento(pedido)?.restante;
  return { texto: falta ? `PAGO 50% · FALTA ${formatarValorBRL(falta)}` : "PAGO 50%", parcial: true };
}

/** "Pedir de novo" não vale para Eventos/Natal: as caixas não vão para a sacola normal. */
export function podePedirDeNovo(pedido: { origem?: string | null }): boolean {
  return pedido.origem !== "evento";
}
