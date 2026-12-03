import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ChatThread } from "../../components/chat/ChatThread";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { useChatCliente } from "../../context/ChatClienteContext";
import { useConsultaRepetida } from "../../hooks/useConsultaRepetida";
import {
  enviarMensagemCliente,
  juntarMensagens,
  listarMensagensCliente,
  obterConversaCliente,
  pontoDeBusca,
} from "../../lib/chatCliente";
import type { MensagemChat } from "../../lib/deliveryChat";
import { emModoToten } from "../../lib/modoCardapio";
import { urlDelivery } from "../../lib/urlDelivery";
import { ChatIndisponivel } from "./ChatIndisponivel";

type Situacao = "abrindo" | "pronta" | "indisponivel" | "erro";

export function DeliveryChat() {
  const { marcarLida } = useChatCliente();
  const [params] = useSearchParams();
  const pedidoId = params.get("pedido");
  const [situacao, setSituacao] = useState<Situacao>("abrindo");
  const [tentativa, setTentativa] = useState(0);
  const [conversaId, setConversaId] = useState<string | null>(null);
  const [mensagens, setMensagens] = useState<MensagemChat[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  // o que a consulta repetida lê sem reiniciar a cada mensagem
  const conversaRef = useRef<string | null>(null);
  const mensagensRef = useRef<MensagemChat[]>([]);
  const lidaRef = useRef<string | null>(null);

  const trocarConversa = useCallback((id: string | null) => {
    if (conversaRef.current === id) return;
    conversaRef.current = id;
    mensagensRef.current = [];
    setMensagens([]);
    setConversaId(id);
  }, []);

  useEffect(() => {
    let ativo = true;
    setSituacao("abrindo");
    void obterConversaCliente(pedidoId)
      .then((id) => {
        if (!ativo) return;
        trocarConversa(id);
        setSituacao(id ? "pronta" : "indisponivel");
      })
      .catch((e: unknown) => {
        console.error(e);
        if (ativo) setSituacao("erro");
      });
    return () => {
      ativo = false;
    };
  }, [pedidoId, tentativa, trocarConversa]);

  const buscar = useCallback(async () => {
    if (!conversaId) return;
    const novas = await listarMensagensCliente(conversaId, pontoDeBusca(mensagensRef.current));
    if (conversaRef.current !== conversaId) return;
    const antes = mensagensRef.current;
    const juntas = juntarMensagens(antes, novas);
    if (juntas !== antes) {
      mensagensRef.current = juntas;
      setMensagens(juntas);
    }
    const chegouDaLoja = juntas.some((m) => m.autor === "admin" && !antes.includes(m));
    if (chegouDaLoja || lidaRef.current !== conversaId) {
      await marcarLida(conversaId);
      lidaRef.current = conversaId;
    }
  }, [conversaId, marcarLida]);

  useConsultaRepetida(buscar, 5_000, situacao === "pronta" && Boolean(conversaId));

  const enviar = async () => {
    if (!conversaId || !texto.trim()) return;
    try {
      setEnviando(true);
      const usada = await enviarMensagemCliente(conversaId, texto);
      setTexto("");
      if (usada !== conversaId) trocarConversa(usada); // a consulta recomeça sozinha
      else await buscar().catch(() => undefined);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erro ao enviar");
    } finally {
      setEnviando(false);
    }
  };

  if (situacao === "abrindo") {
    return (
      <div className="flex justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-cookie-primary border-t-transparent" />
      </div>
    );
  }

  if (situacao === "indisponivel") {
    return <ChatIndisponivel totem={emModoToten()} />;
  }

  if (situacao === "erro") {
    return (
      <div className="space-y-3 py-16 text-center">
        <p className="text-sm text-zinc-500">Não foi possível abrir o chat agora.</p>
        <button
          type="button"
          className="text-sm font-semibold text-cookie-primary"
          onClick={() => setTentativa((n) => n + 1)}
        >
          Tentar de novo
        </button>
        <p>
          <Link to={urlDelivery("/pedidos")} className="text-xs text-zinc-500 underline">
            Ver meus pedidos
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-8rem)] flex-col overflow-hidden rounded-2xl border bg-background">
      <header className="flex shrink-0 items-center gap-3 border-b bg-muted/40 px-4 py-3">
        <Avatar size="lg">
          <AvatarFallback className="bg-cookie-primary text-sm font-semibold text-white">V</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold leading-tight">Vellutato</p>
          <p className="truncate text-xs text-muted-foreground">Atendimento</p>
        </div>
      </header>

      <ChatThread
        mensagens={mensagens}
        perspectiva="cliente"
        nomeCliente="Você"
        nomeLoja="Vellutato"
        texto={texto}
        onTextoChange={setTexto}
        onEnviar={() => void enviar()}
        enviando={enviando}
        placeholder="Digite sua mensagem…"
        vazio="Envie uma mensagem — respondemos por aqui."
      />
    </div>
  );
}
