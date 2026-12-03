import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  buscarClientePorAuthUserId,
  cadastroDeliveryCompleto,
  type ClienteDelivery,
} from "../lib/deliveryCliente";
import { sairDaEntrada } from "../lib/entradaCelular";

export function useDeliveryCliente() {
  const {
    usuario,
    carregando: authCarregando,
    entrarComGoogle,
    sair,
    enviarOtpSms,
    verificarOtpSms,
  } = useAuth();
  const [cliente, setCliente] = useState<ClienteDelivery | null>(null);
  const [carregando, setCarregando] = useState(true);

  const recarregar = async () => {
    if (!usuario?.id) {
      setCliente(null);
      setCarregando(false);
      return;
    }
    try {
      setCarregando(true);
      setCliente(await buscarClientePorAuthUserId(usuario.id));
    } catch (e) {
      console.error("[DELIVERY AUTH]", e);
      setCliente(null);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    if (authCarregando) return;
    void recarregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario?.id, authCarregando]);

  return {
    usuario,
    cliente,
    carregando: authCarregando || carregando,
    logado: Boolean(usuario),
    cadastroCompleto: cadastroDeliveryCompleto(cliente),
    entrarComGoogle,
    enviarOtpSms,
    verificarOtpSms,
    // sair do delivery também apaga o que ficou neste aparelho
    sair: async () => {
      sairDaEntrada();
      await sair();
    },
    recarregar,
  };
}
