import type { ProdutoNatal } from "./natal";

export type LinhaPedidoLoja = {
  id: string;
  produto: ProdutoNatal;
  quantidade: number;
  adicionais: string[];
  observacoes: string;
};

/** Estimativa para a tela; o banco recalcula o total. */
export function totalPedidoLoja(linhas: LinhaPedidoLoja[]): number {
  const centavos = linhas.reduce((soma, l) => {
    const extras = l.produto.adicionais.filter((a) => l.adicionais.includes(a.id)).reduce((s, a) => s + a.preco, 0);
    return soma + Math.round((l.produto.preco + extras) * 100) * l.quantidade;
  }, 0);
  return centavos / 100;
}

/** O que a equipe está passando por cima em relação ao site. Não bloqueia. */
export function avisosPedidoLoja(o: {
  agora: Date;
  ativo: boolean;
  encerraEm: string | null;
  data: string;
  prazoMinimo: string | null;
}): string[] {
  const avisos: string[] = [];
  if (!o.ativo) avisos.push("O Natal está desligado no site.");
  else if (o.encerraEm && o.agora.getTime() > new Date(o.encerraEm).getTime()) {
    avisos.push("As encomendas pelo site já encerraram.");
  }
  if (o.data && o.prazoMinimo && o.data < o.prazoMinimo) {
    avisos.push("Data antes do prazo mínimo: confirme com a cozinha se dá tempo.");
  }
  return avisos;
}
