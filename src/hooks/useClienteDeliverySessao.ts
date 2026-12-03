import { useCallback } from "react";
import { useDeliveryCliente } from "./useDeliveryCliente";
import { apagarDadosDeliveryLocal } from "../lib/deliveryGuestStorage";

/**
 * Cadastro da sessão do delivery. Só quem tem login tem cadastro aqui: o celular não prova identidade.
 * Sem login, o que existe é o que este aparelho guardou (`deliveryGuestStorage`, `meusIdsLocais`).
 */
export function useClienteDeliverySessao() {
  const { cliente, carregando, sair } = useDeliveryCliente();

  const limparSessaoLocal = useCallback(async () => {
    apagarDadosDeliveryLocal();
    try {
      await sair();
    } catch {
      /* sem sessão Auth */
    }
  }, [sair]);

  return { cliente, carregando, limparSessaoLocal };
}
