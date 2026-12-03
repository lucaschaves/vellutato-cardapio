import { eventoComRestanteRecebido } from "./encomenda";
import { supabase } from "./supabase";

/** Marca o restante de um pedido com sinal como recebido. Devolve a mensagem de erro, ou null. */
export async function registrarRestanteRecebido(pedido: {
  id: string;
  evento_json?: object | null;
}): Promise<string | null> {
  const { data, error } = await supabase
    .from("pedidos")
    .update({
      status_pagamento: "pago",
      evento_json: eventoComRestanteRecebido(pedido.evento_json, new Date().toISOString()),
    })
    .eq("id", pedido.id)
    // só quem ainda está com sinal: dois toques não registram duas vezes
    .eq("status_pagamento", "sinal")
    .select("id");
  if (error) return `Não foi possível registrar: ${error.message}`;
  if (!data?.length) return "Este pedido já não está com restante em aberto.";
  return null;
}
