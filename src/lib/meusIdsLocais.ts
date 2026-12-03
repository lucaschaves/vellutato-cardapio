/**
 * Ids que ESTE aparelho guarda para o cliente sem login voltar ao pedido e ao chat.
 * O id é a chave de acesso: nada além dele é gravado aqui.
 * Nenhuma função lança: se o armazenamento falhar, a loja continua vendendo e só o histórico some.
 */
const CHAVE_PEDIDOS = "ids_pedidos_v1";
const CHAVE_CONVERSA = "id_conversa_v1";
const MAXIMO_PEDIDOS = 40;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function comoId(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const id = valor.toLowerCase();
  return UUID.test(id) ? id : null;
}

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function gravar(chave: string, valor: string): void {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // bloqueado, cheio ou inexistente: só o histórico se perde
  }
}

/** Mais novos primeiro, sem repetição. */
export function listarPedidosLocais(): string[] {
  try {
    const lista: unknown = JSON.parse(ler(CHAVE_PEDIDOS) ?? "[]");
    if (!Array.isArray(lista)) return [];
    const ids = lista.map(comoId).filter((id): id is string => id !== null);
    return [...new Set(ids)].slice(0, MAXIMO_PEDIDOS);
  } catch {
    return [];
  }
}

export function guardarPedidoLocal(id: string): void {
  const novo = comoId(id);
  if (!novo) return;
  const outros = listarPedidosLocais().filter((item) => item !== novo);
  gravar(CHAVE_PEDIDOS, JSON.stringify([novo, ...outros].slice(0, MAXIMO_PEDIDOS)));
}

export function guardarConversaLocal(id: string): void {
  const conversa = comoId(id);
  if (conversa) gravar(CHAVE_CONVERSA, conversa);
}

/** Para "apagar meus dados": a conversa dá acesso às mensagens. */
export function apagarConversaLocal(): void {
  try {
    localStorage.removeItem(CHAVE_CONVERSA);
  } catch {
    // sem armazenamento não há o que apagar
  }
}

export function lerConversaLocal(): string | null {
  return comoId(ler(CHAVE_CONVERSA));
}

/** Tira do aparelho os pedidos informados (ex.: ao sair do acesso por celular e CPF). */
export function removerPedidosLocais(ids: string[]): void {
  const fora = new Set(ids.map((id) => id.toLowerCase()));
  gravar(CHAVE_PEDIDOS, JSON.stringify(listarPedidosLocais().filter((id) => !fora.has(id))));
}
