import { supabase } from "./supabase";

/** Fotos além da capa (`produtos.imagem_url`): até 4 por produto no total. */
export const MAX_FOTOS_EXTRAS = 3;

/** Capa primeiro; ignora vazios e repetidas. */
export function listaFotos(
  capa: string | null | undefined,
  extras: unknown,
): string[] {
  const todas = [capa, ...(Array.isArray(extras) ? extras : [])]
    .filter((f): f is string => typeof f === "string" && f.trim() !== "");
  return [...new Set(todas)].slice(0, MAX_FOTOS_EXTRAS + 1);
}

/** Só envia a coluna quando as extras mudaram: salvar produto não depende da migration. */
export function fotosExtrasParaPayload(
  antes: string[],
  depois: string[],
): { fotos_extras?: string[] } {
  const novas = depois.slice(0, MAX_FOTOS_EXTRAS);
  const igual = antes.length === novas.length && antes.every((f, i) => f === novas[i]);
  return igual ? {} : { fotos_extras: novas };
}

/** Consulta à parte: sem a coluna no banco (ou com erro), o produto mostra só a capa. */
export async function buscarFotosExtras(produtoId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("produtos")
    .select("fotos_extras")
    .eq("id", produtoId)
    .maybeSingle();
  if (error) return [];
  const extras = (data as { fotos_extras?: unknown } | null)?.fotos_extras;
  return listaFotos(null, extras);
}
