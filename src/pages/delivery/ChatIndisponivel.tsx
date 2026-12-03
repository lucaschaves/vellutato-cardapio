import { MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { buscarDeliveryConfig } from "../../lib/deliveryConfig";
import { montarLinkWhatsappLoja } from "../../lib/notificacoesPedido";
import { urlDelivery } from "../../lib/urlDelivery";

/** O chat só existe depois de um pedido. Fora disso, indica o WhatsApp da loja, se houver um configurado. */
export function ChatIndisponivel({ totem }: { totem: boolean }) {
  const [whatsapp, setWhatsapp] = useState<string | null>(null);

  useEffect(() => {
    if (totem) return;
    let ativo = true;
    void buscarDeliveryConfig()
      .then((cfg) => {
        if (ativo) setWhatsapp(montarLinkWhatsappLoja(cfg.whatsapp_numero, "Olá! Tenho uma dúvida."));
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [totem]);

  return (
    <div className="mx-auto max-w-sm space-y-3 py-16 text-center">
      <MessageCircle className="mx-auto text-zinc-300" size={36} />
      <p className="text-sm text-zinc-600">
        {totem
          ? "O chat não funciona no totem. Fale com a nossa equipe."
          : "O chat fica disponível depois de um pedido feito neste aparelho."}
      </p>
      {!totem && whatsapp && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noreferrer"
          className="inline-flex rounded-full bg-[#25D366] px-4 py-2 text-sm font-bold text-white"
        >
          Falar pelo WhatsApp
        </a>
      )}
      <p>
        <Link to={urlDelivery("/")} className="text-sm font-semibold text-cookie-primary">
          Voltar ao cardápio
        </Link>
      </p>
    </div>
  );
}
