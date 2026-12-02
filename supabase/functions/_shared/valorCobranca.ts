/**
 * Valor (em reais) a cobrar no Asaas para um pedido.
 * Sem Deno nem rede: dá para testar com Vitest e com `deno test`.
 *
 * Pedido de evento (Eventos/Natal): o banco já gravou a entrada em `evento_json.valor_entrada`
 * (round() meio para cima em reais). Cobra exatamente esse valor com 50% e o total com 100%,
 * para o Asaas nunca divergir do banco. Se `valor_entrada` faltar, calcula em centavos inteiros
 * (meio para cima), nunca com ponto flutuante em reais.
 */
export type PedidoParaCobranca = {
  origem?: string | null;
  valor_total?: number | string | null;
  total?: number | string | null;
  evento_json?: { percentual_entrada?: number | string | null; valor_entrada?: number | string | null } | null;
};

const numero = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const emCentavos = (reais: number) => Math.round(reais * 100);

export function valorCobrancaEvento(pedido: PedidoParaCobranca): number {
  const total = numero(pedido.valor_total ?? pedido.total) ?? 0;
  if (pedido.origem !== "evento") return total;

  const pct = numero(pedido.evento_json?.percentual_entrada);
  if (pct !== 50) return total;

  const totalCentavos = emCentavos(total);
  const entrada = numero(pedido.evento_json?.valor_entrada);
  // confere com a metade esperada (tolerância de 1 centavo): entrada adulterada/minúscula é ignorada
  if (
    entrada !== null &&
    entrada > 0 &&
    entrada <= total &&
    Math.abs(emCentavos(entrada) - Math.round(totalCentavos / 2)) <= 1
  ) {
    return emCentavos(entrada) / 100;
  }
  return Math.round((totalCentavos * pct) / 100) / 100;
}
