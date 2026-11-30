import { useCallback, useState } from "react";
import { buscarPedidosDelivery } from "../lib/listaPedidosDelivery";
import { pedidoEmAndamento } from "../lib/pedidoStatusCliente";
import { useConsultaRepetida } from "./useConsultaRepetida";

/** Contagem de pedidos em andamento do cliente (badge do header). */
export function usePedidosDeliveryAtivosCount() {
  const [count, setCount] = useState(0);

  const carregar = useCallback(async () => {
    const lista = await buscarPedidosDelivery();
    setCount(
      lista.filter((p) =>
        pedidoEmAndamento({
          status: p.status,
          status_pagamento: p.status_pagamento,
          tracking_url: p.tracking_url,
        }),
      ).length,
    );
  }, []);

  useConsultaRepetida(carregar, 30_000, true);

  return count;
}
