import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useConsultaRepetida } from "../hooks/useConsultaRepetida";
import { marcarConversaLidaCliente, resumoConversaGuardada } from "../lib/chatCliente";
import { urlDelivery } from "../lib/urlDelivery";

interface ChatClienteContextValue {
  naoLidas: number;
  marcarLida: (conversaId: string) => Promise<void>;
  recarregarNaoLidas: () => Promise<void>;
}

const ChatClienteContext = createContext<ChatClienteContextValue | null>(null);

/**
 * Avisa quando a loja responde: contador no cabeçalho e aviso na tela. Olha a conversa guardada neste
 * aparelho a cada 20 s (sem tempo real).
 */
export function ChatClienteProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [naoLidas, setNaoLidas] = useState(0);
  // quantas já eram conhecidas, por conversa; nulo antes da primeira consulta (sem aviso ao abrir o site)
  const conhecidasRef = useRef<{ id: string; total: number } | null>(null);
  const noChatRef = useRef(false);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  noChatRef.current = location.pathname === "/chat" || location.pathname.endsWith("/chat");

  const recarregarNaoLidas = useCallback(async () => {
    const conversa = await resumoConversaGuardada();
    const total = conversa?.nao_lidas_cliente ?? 0;
    const antes = conhecidasRef.current;
    conhecidasRef.current = { id: conversa?.id ?? "", total };
    setNaoLidas(total);

    const aumentou = antes !== null && total > (antes.id === conversa?.id ? antes.total : 0);
    if (!aumentou || noChatRef.current) return;
    toast.message("Nova resposta no chat", {
      id: `chat-cliente-${conversa?.id}`,
      description: "A loja respondeu sua mensagem",
      action: { label: "Abrir", onClick: () => navigateRef.current(urlDelivery("/chat")) },
      duration: 10_000,
    });
  }, []);

  useConsultaRepetida(recarregarNaoLidas, 20_000, true);

  const marcarLida = useCallback(async (conversaId: string) => {
    await marcarConversaLidaCliente(conversaId);
    conhecidasRef.current = { id: conversaId, total: 0 };
    setNaoLidas(0);
  }, []);

  return (
    <ChatClienteContext.Provider value={{ naoLidas, marcarLida, recarregarNaoLidas }}>
      {children}
    </ChatClienteContext.Provider>
  );
}

export function useChatCliente() {
  const ctx = useContext(ChatClienteContext);
  if (!ctx) {
    throw new Error("useChatCliente deve ser usado dentro de ChatClienteProvider");
  }
  return ctx;
}
