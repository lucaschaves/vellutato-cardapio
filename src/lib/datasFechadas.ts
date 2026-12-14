import { supabase } from "./supabase";

/** Datas (YYYY-MM-DD) em que a loja não abre, além dos dias da semana. Lista vazia se a consulta falhar: o banco recusa de qualquer forma. */
export async function buscarDatasFechadas(): Promise<string[]> {
  const { data, error } = await supabase.from("loja_datas_fechadas").select("data");
  if (error) {
    console.warn("[loja] datas fechadas:", error.message);
    return [];
  }
  return ((data ?? []) as { data: string }[]).map((d) => d.data);
}
