/**
 * Chat do cliente (funções de `supabase/seguranca/12-somar-chat.sql`). Só existe depois de um pedido:
 * a conversa é aberta com o id do PEDIDO e depois acessada pelo id da conversa, guardado no aparelho.
 * No totem, que é compartilhado, não há chat. O chat do painel é outro (`deliveryChat.ts`).
 */
import type { MensagemChat } from "./deliveryChat";
import { buscarPedidosDelivery } from "./listaPedidosDelivery";
import { guardarConversaLocal, lerConversaLocal, listarPedidosLocais } from "./meusIdsLocais";
import { emModoToten } from "./modoCardapio";
import { supabase } from "./supabase";

export interface ResumoConversa {
  status: "aberta" | "fechada";
  pedido_id: string | null;
  nao_lidas_cliente: number;
}

const CODIGO_INDISPONIVEL = "P0002";
const MAXIMO_TENTATIVAS = 3;
const FOLGA_MS = 30_000;

class ErroChat extends Error {
  readonly codigo?: string;
  constructor(mensagem: string, codigo?: string) {
    super(mensagem);
    this.codigo = codigo;
  }
}

// funções ainda fora de types/supabase.ts (gerado a partir da produção)
async function chamar<T>(funcao: string, args: Record<string, unknown>): Promise<T> {
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    f: string,
    a: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
  const { data, error } = await rpc(funcao, args);
  if (error) throw new ErroChat(error.message, error.code);
  return data as T;
}

const indisponivel = (erro: unknown) => erro instanceof ErroChat && erro.codigo === CODIGO_INDISPONIVEL;

const resumo = (conversaId: string) =>
  chamar<ResumoConversa | null>("resumo_conversa_publica", { p_conversa_id: conversaId });

/** Resumo da conversa deste aparelho, para o aviso de mensagem nova. */
export async function resumoConversaGuardada(): Promise<(ResumoConversa & { id: string }) | null> {
  if (emModoToten()) return null;
  const id = lerConversaLocal();
  if (!id) return null;
  const dados = await resumo(id);
  return dados ? { ...dados, id } : null;
}

async function pedidosCandidatos(
  pedidoDaTela?: string | null,
  pedidoDaEncerrada?: string | null,
): Promise<string[]> {
  if (pedidoDaTela) return [pedidoDaTela];
  const doAparelho = listarPedidosLocais();
  // quem entrou por um link pode não ter pedido guardado: o da conversa encerrada continua valendo
  const conhecidos = [...(pedidoDaEncerrada ? [pedidoDaEncerrada] : []), ...doAparelho];
  const lista = conhecidos.length > 0 ? conhecidos : (await buscarPedidosDelivery()).map((p) => p.id);
  return [...new Set(lista)].slice(0, MAXIMO_TENTATIVAS);
}

/** Conversa aberta deste aparelho, ou uma nova ligada a um pedido. `null`: ainda não há chat. */
export async function obterConversaCliente(pedidoDaTela?: string | null): Promise<string | null> {
  if (emModoToten()) return null;
  const guardada = lerConversaLocal();
  // erro de rede aqui é lançado: criar outra esconderia as mensagens da conversa atual
  const anterior = guardada ? await resumo(guardada) : null;
  if (guardada && anterior?.status === "aberta") return guardada;

  for (const pedidoId of await pedidosCandidatos(pedidoDaTela, anterior?.pedido_id)) {
    try {
      const nova = await chamar<string>("abrir_conversa_publica", { p_pedido_id: pedidoId });
      guardarConversaLocal(nova);
      return nova;
    } catch (erro) {
      if (!indisponivel(erro)) throw erro; // pedido sem cadastro: tenta o seguinte
    }
  }
  return null;
}

export async function listarMensagensCliente(
  conversaId: string,
  depois: string | null,
): Promise<MensagemChat[]> {
  return (
    (await chamar<MensagemChat[] | null>("listar_mensagens_publicas", {
      p_conversa_id: conversaId,
      p_depois: depois,
    })) ?? []
  );
}

/** Envia e devolve a conversa usada: se a loja encerrou a atual, segue em uma nova. */
export async function enviarMensagemCliente(conversaId: string, texto: string): Promise<string> {
  const corpo = texto.trim();
  if (!corpo) return conversaId;
  const enviar = (id: string) =>
    chamar<string>("enviar_mensagem_publica", { p_conversa_id: id, p_texto: corpo });
  try {
    await enviar(conversaId);
    return conversaId;
  } catch (erro) {
    if (!indisponivel(erro)) throw erro;
    const nova = await obterConversaCliente();
    if (!nova) throw erro;
    await enviar(nova);
    return nova;
  }
}

export async function marcarConversaLidaCliente(conversaId: string): Promise<void> {
  await chamar("marcar_conversa_lida_cliente", { p_conversa_id: conversaId });
}

/** Junta sem repetir, em ordem de horário. Sem novidade, devolve a própria lista. */
export function juntarMensagens(atuais: MensagemChat[], novas: MensagemChat[]): MensagemChat[] {
  const conhecidas = new Set(atuais.map((m) => m.id));
  const ineditas = novas.filter((m) => !conhecidas.has(m.id));
  if (ineditas.length === 0) return atuais;
  return [...atuais, ...ineditas].sort(
    (a, b) => Date.parse(a.criado_em) - Date.parse(b.criado_em) || a.id.localeCompare(b.id),
  );
}

/**
 * De onde buscar na próxima consulta: 30 s antes da última mensagem conhecida. Uma mensagem pode ser
 * gravada com horário um pouco anterior ao de outra já recebida; as repetidas são descartadas ao juntar.
 */
export function pontoDeBusca(mensagens: MensagemChat[]): string | null {
  const ultima = mensagens.at(-1);
  return ultima ? new Date(Date.parse(ultima.criado_em) - FOLGA_MS).toISOString() : null;
}
