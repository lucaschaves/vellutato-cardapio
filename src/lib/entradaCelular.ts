/**
 * Acesso PROVISÓRIO por celular + CPF, até o login completo. O banco só responde para o CPF que aparece nos
 * pedidos pagos daquele cadastro e limita as tentativas. Não cria sessão: traz nome, pontos e pedidos
 * recentes para este aparelho.
 */
import { formatarCpf } from "./deliveryCliente";
import { apagarDadosDeliveryLocal, salvarGuestDeliveryLocal } from "./deliveryGuestStorage";
import { guardarPedidoLocal, listarPedidosLocais, removerPedidosLocais } from "./meusIdsLocais";
import { supabase } from "./supabase";
import { formatarTelefoneBr } from "./telefone";

const CHAVE = "vellutato.entrada";
const CHAVE_CPF = "vellutato.entrada-cpf";

export type Entrada = {
  nome: string;
  pontos: number;
  pedidos: string[];
  /** Cadastro feito agora, só neste aparelho: o banco passa a conhecer no primeiro pedido pago. */
  cadastroLocal?: boolean;
};

type Resposta = {
  ok?: boolean;
  erro?: string;
  nome?: string;
  email?: string | null;
  pontos?: number;
  pedidos?: string[];
};

export function lerEntrada(): Entrada | null {
  try {
    const e = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Entrada | null;
    return e?.nome ? e : null;
  } catch {
    return null;
  }
}

/** CPF informado nesta visita (some ao fechar o navegador). */
export function cpfDaEntrada(): string {
  try {
    return sessionStorage.getItem(CHAVE_CPF) ?? "";
  } catch {
    return "";
  }
}

/** Devolve a mensagem de erro, ou null quando entrou. */
export async function entrarComCelularCpf(celular: string, cpf: string): Promise<string | null> {
  const digitos = celular.replace(/\D/g, "");
  const cpfDigitos = cpf.replace(/\D/g, "");
  const { data, error } = await supabase.rpc("entrar_celular_cpf", { p_celular: digitos, p_cpf: cpfDigitos });
  if (error) return "Não foi possível entrar agora. Tente novamente.";
  const r = (data ?? {}) as Resposta;
  if (!r.ok || !r.nome) return r.erro ?? "Não foi possível entrar.";
  try {
    const jaTinha = new Set(listarPedidosLocais());
    const trazidos = (r.pedidos ?? []).filter((id) => !jaTinha.has(id));
    // guarda do mais antigo para o mais novo: a lista local fica com o mais novo primeiro
    [...(r.pedidos ?? [])].reverse().forEach(guardarPedidoLocal);
    salvarGuestDeliveryLocal({ nome: r.nome, telefone: formatarTelefoneBr(digitos), email: r.email ?? "" });
    localStorage.setItem(CHAVE, JSON.stringify({ nome: r.nome, pontos: Number(r.pontos) || 0, pedidos: trazidos }));
    sessionStorage.setItem(CHAVE_CPF, formatarCpf(cpfDigitos));
  } catch {
    return "Este navegador não permite guardar o acesso.";
  }
  return null;
}

export function sairDaEntrada(): void {
  const entrada = lerEntrada();
  try {
    if (entrada) removerPedidosLocais(entrada.pedidos ?? []);
    apagarDadosDeliveryLocal();
    localStorage.removeItem(CHAVE);
    sessionStorage.removeItem(CHAVE_CPF);
  } catch {
    /* sem armazenamento não há o que apagar */
  }
}

/**
 * Cadastro rápido: fica só neste aparelho e preenche os checkouts. Nada vai ao banco aqui, para ninguém
 * "reservar" o celular de outra pessoa. Devolve a mensagem de erro, ou null.
 */
export function cadastrarNesteAparelho(dados: {
  nome: string;
  celular: string;
  cpf: string;
  email: string;
}): string | null {
  const nome = dados.nome.trim();
  try {
    salvarGuestDeliveryLocal({ nome, telefone: dados.celular, email: dados.email });
    localStorage.setItem(CHAVE, JSON.stringify({ nome, pontos: 0, pedidos: [], cadastroLocal: true }));
    sessionStorage.setItem(CHAVE_CPF, formatarCpf(dados.cpf.replace(/D/g, "")));
  } catch {
    return "Este navegador não permite guardar o cadastro.";
  }
  return null;
}
