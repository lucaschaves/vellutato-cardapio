import { supabase } from "./supabase";
import { hojeLoja } from "./eventos";

/** Mais de 2 itens no carrinho (quantidade somada, sem brindes). */
export const ITENS_MINIMOS_BLACK_FRIDAY = 2;

const CATEGORIAS_BLACK_FRIDAY = new Set([
  "cookies",
  "cookie salgado",
  "cookies salgados",
  "brownies",
]);

function normalizarCategoria(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/-/g, " ");
}

/** Só Cookies, Cookie Salgado e Brownies. Bebidas e combos ficam de fora. */
export function categoriaBlackFriday(
  nome: string,
  slug?: string | null,
): boolean {
  if (CATEGORIAS_BLACK_FRIDAY.has(normalizarCategoria(nome))) return true;
  return Boolean(
    slug && CATEGORIAS_BLACK_FRIDAY.has(normalizarCategoria(slug)),
  );
}

/** Metade de uma unidade, em reais com 2 casas (meio centavo sobe). */
export function metadeUnidade(preco: number): number {
  const centavos = Math.round((preco + Number.EPSILON) * 100);
  if (centavos <= 0) return 0;
  return Math.round(centavos / 2) / 100;
}

export function campanhaVigente(
  inicio: string | null | undefined,
  fim: string | null | undefined,
  agora = new Date(),
): boolean {
  if (!inicio || !fim) return false;
  const hoje = hojeLoja(agora);
  return hoje >= inicio && hoje <= fim;
}

export type ItemBlackFriday = {
  produtoId: string;
  precoBase: number;
  quantidade: number;
  ehBrinde?: boolean;
};

export type DescontoBlackFriday = {
  valor: number;
  produtoId: string | null;
};

function itemPago(item: ItemBlackFriday): boolean {
  if (item.ehBrinde || item.quantidade <= 0) return false;
  const preco = Number(item.precoBase);
  return Number.isFinite(preco) && preco > 0;
}

function quantidadeItensCarrinho(itens: ItemBlackFriday[]): number {
  return itens.reduce(
    (acc, item) => (itemPago(item) ? acc + item.quantidade : acc),
    0,
  );
}

/**
 * 50% de uma unidade do cookie, cookie salgado ou brownie mais barato
 * (preço do produto, sem adicionais nem escolhas de combo). Quantidade não
 * multiplica. Bebida e combo continuam no carrinho, mas não entram na conta.
 */
export function descontoBlackFridayUnidade(
  itens: ItemBlackFriday[],
  idsElegiveis: ReadonlySet<string>,
  vigente: boolean,
): DescontoBlackFriday {
  if (
    !vigente ||
    idsElegiveis.size === 0 ||
    quantidadeItensCarrinho(itens) < ITENS_MINIMOS_BLACK_FRIDAY
  ) {
    return { valor: 0, produtoId: null };
  }

  let menor: { preco: number; produtoId: string } | null = null;
  for (const item of itens) {
    if (item.ehBrinde || item.quantidade <= 0) continue;
    if (!idsElegiveis.has(item.produtoId)) continue;
    const preco = Number(item.precoBase);
    if (!Number.isFinite(preco) || preco <= 0) continue;
    if (!menor || preco < menor.preco) {
      menor = { preco, produtoId: item.produtoId };
    }
  }

  if (!menor) return { valor: 0, produtoId: null };
  return { valor: metadeUnidade(menor.preco), produtoId: menor.produtoId };
}

export type OrigemDescontoPedido = "black_friday" | "cupom" | "nenhum";

export type EscolhaDescontoPedido = {
  origem: OrigemDescontoPedido;
  valor: number;
};

/** Não acumula: no empate fica a Black Friday (não consome o cupom). */
export function escolherMaiorDesconto(
  blackFriday: number,
  cupom: number,
): EscolhaDescontoPedido {
  const bf = Math.max(0, Number(blackFriday) || 0);
  const cp = Math.max(0, Number(cupom) || 0);
  if (bf <= 0 && cp <= 0) return { origem: "nenhum", valor: 0 };
  if (bf >= cp) return { origem: "black_friday", valor: bf };
  return { origem: "cupom", valor: cp };
}

export type CampanhaBlackFriday = {
  vigente: boolean;
  inicio: string | null;
  fim: string | null;
  idsElegiveis: Set<string>;
};

export async function carregarCampanhaBlackFriday(): Promise<CampanhaBlackFriday> {
  const [configRes, catRes] = await Promise.all([
    supabase
      .from("loja_config")
      .select("black_friday_inicio, black_friday_fim")
      .eq("id", 1)
      .maybeSingle(),
    supabase
      .from("categorias")
      .select("id, nome, slug")
      .eq("black_friday", true),
  ]);

  if (configRes.error) throw new Error(configRes.error.message);
  if (catRes.error) throw new Error(catRes.error.message);

  const inicio = configRes.data?.black_friday_inicio ?? null;
  const fim = configRes.data?.black_friday_fim ?? null;
  const vigente = campanhaVigente(inicio, fim);
  const categoriaIds = (catRes.data ?? [])
    .filter((c) => categoriaBlackFriday(c.nome, c.slug))
    .map((c) => c.id);
  const idsElegiveis = new Set<string>();

  if (vigente && categoriaIds.length > 0) {
    const { data, error } = await supabase
      .from("produtos")
      .select("id")
      .in("categoria_id", categoriaIds);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) idsElegiveis.add(row.id);
  }

  return { vigente, inicio, fim, idsElegiveis };
}

export async function calcularDescontoBlackFridayAtual(
  itens: ItemBlackFriday[],
): Promise<DescontoBlackFriday & { vigente: boolean }> {
  const campanha = await carregarCampanhaBlackFriday();
  const desconto = descontoBlackFridayUnidade(
    itens,
    campanha.idsElegiveis,
    campanha.vigente,
  );
  return { ...desconto, vigente: campanha.vigente };
}
