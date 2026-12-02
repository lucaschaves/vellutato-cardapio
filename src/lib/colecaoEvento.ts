type ErroPostgrest = { code?: string | null; message?: string | null } | null | undefined;

/**
 * True quando a consulta falhou porque a coluna `produtos.colecao_evento` ainda
 * não existe no banco (site publicado antes das migrations do Natal).
 * 42703 = undefined_column; PGRST204 = coluna fora do schema cache.
 */
export function colunaColecaoAusente(erro: ErroPostgrest): boolean {
  if (!erro) return false;
  if (erro.code === "42703") return true;
  return /colecao_evento/i.test(erro.message ?? "");
}

/**
 * Roda a consulta com o filtro de coleção; se a coluna não existe, repete UMA
 * vez sem o filtro (antes da migration não há produto de Natal, então nada vaza).
 * `montar(true)` = com filtro `colecao_evento`, `montar(false)` = sem.
 */
export async function consultarComFallbackColecao<
  R extends { error: ErroPostgrest },
>(montar: (comColecao: boolean) => PromiseLike<R>): Promise<R> {
  const primeira = await montar(true);
  if (colunaColecaoAusente(primeira.error)) return montar(false);
  return primeira;
}
