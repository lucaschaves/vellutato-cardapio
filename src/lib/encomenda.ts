import { cobrancaPendenteEvento, formatarValorBRL, type PedidoComEvento } from "./pedidoEvento";

const FUSO = "America/Sao_Paulo";

/**
 * Pode entrar no fechamento do caixa? Encomenda com retirada futura, pedido sem pagamento e sinal com
 * restante a receber ficam de fora. Espelha `caixa_fechar_contas_automatico` no banco.
 */
export function podeFecharNoCaixa(
  pedido: { status?: string | null; status_pagamento?: string | null; agendado_para?: string | null },
  agora = new Date(),
): boolean {
  if (pedido.status === "aguardando_pagamento") return false;
  if (pedido.status_pagamento === "sinal") return false;
  if (pedido.agendado_para && new Date(pedido.agendado_para).getTime() > agora.getTime()) return false;
  return true;
}

function diaIso(data: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(data);
}

/** "hoje às 15:00", "amanhã às 09:30" ou "qui, 24/12 às 17:00". */
export function rotuloDiaHoraAgendada(iso: string, agora = new Date()): string {
  const alvo = new Date(iso);
  const hora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" }).format(alvo);
  const dias = Math.round((Date.parse(diaIso(alvo)) - Date.parse(diaIso(agora))) / 86_400_000);
  if (dias === 0) return `hoje às ${hora}`;
  if (dias === 1) return `amanhã às ${hora}`;
  const semana = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "short" }).format(alvo).replace(".", "");
  const data = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit" }).format(alvo);
  return `${semana}, ${data} às ${hora}`;
}

export function eventoComRestanteRecebido<T extends object>(evento: T | null | undefined, quando: string) {
  return { ...((evento ?? {}) as T), restante_recebido_em: quando };
}

type EventoPagamento = { percentual_entrada?: number | string | null; restante_recebido_em?: string | null };

/** Situação do pagamento de um pedido de Eventos/Natal, para o histórico. */
export function situacaoPagamentoEvento(
  pedido: PedidoComEvento,
): { texto: string; pendente: boolean } | null {
  if (pedido.origem !== "evento") return null;
  const cobranca = cobrancaPendenteEvento(pedido);
  if (cobranca) {
    return {
      texto: `Entrada ${formatarValorBRL(cobranca.entrada)}. Falta ${formatarValorBRL(cobranca.restante)}`,
      pendente: true,
    };
  }
  if (pedido.status_pagamento !== "pago") return { texto: "Entrada não paga", pendente: false };
  const evento = pedido.evento_json as EventoPagamento | null | undefined;
  const metade = Number(evento?.percentual_entrada) === 50 || Boolean(evento?.restante_recebido_em);
  return { texto: metade ? "Pago: entrada e restante recebidos" : "Pago integralmente", pendente: false };
}
