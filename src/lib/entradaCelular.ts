/**
 * Login PROVISÓRIO por celular + CPF, até o login completo. O servidor confere (só vale o CPF dos pedidos
 * pagos, com limite de tentativas) e abre uma sessão de verdade: pontos, cupons, endereços e pedidos.
 */
import { sessaoEhAdmin } from "./adminAuth";
import { formatarCpf } from "./deliveryCliente";
import { apagarDadosDeliveryLocal, salvarGuestDeliveryLocal } from "./deliveryGuestStorage";
import { supabase } from "./supabase";

const CHAVE = "vellutato.entrada";
const CHAVE_CPF = "vellutato.entrada-cpf";

/** Cadastro feito só neste aparelho: o banco passa a conhecer no primeiro pedido pago. */
export type Entrada = { nome: string; cadastroLocal: true };

type Resposta = { ok?: boolean; erro?: string; token_hash?: string };

export function lerEntrada(): Entrada | null {
  try {
    const e = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Entrada | null;
    return e?.nome && e.cadastroLocal ? e : null;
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

function guardarCpf(cpf: string): void {
  try {
    sessionStorage.setItem(CHAVE_CPF, formatarCpf(cpf));
  } catch {
    /* sem armazenamento: o CPF é pedido de novo no pagamento */
  }
}

/** Devolve a mensagem de erro, ou null quando entrou. */
export async function entrarComCelularCpf(celular: string, cpf: string): Promise<string | null> {
  const { data: atual } = await supabase.auth.getSession();
  if (sessaoEhAdmin(atual.session)) {
    return "Este navegador está com a conta de administrador. Saia dela ou use uma aba anônima.";
  }
  const digitos = celular.replace(/\D/g, "");
  const cpfDigitos = cpf.replace(/\D/g, "");
  const falha = "Não foi possível entrar agora. Tente novamente.";
  const { data, error } = await supabase.functions.invoke("entrar-celular-cpf", {
    body: { celular: digitos, cpf: cpfDigitos },
  });
  if (error) return falha;
  const r = (data ?? {}) as Resposta;
  if (!r.ok || !r.token_hash) return r.erro ?? falha;
  // antes de abrir a sessão: as telas que reagem ao login já encontram o CPF
  guardarCpf(cpfDigitos);
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* sem armazenamento */
  }
  const sessao = await supabase.auth.verifyOtp({ token_hash: r.token_hash, type: "magiclink" });
  return sessao.error ? falha : null;
}

/** Apaga o que o acesso deixou neste aparelho (a sessão é encerrada por quem chama). */
export function sairDaEntrada(): void {
  try {
    apagarDadosDeliveryLocal();
    localStorage.removeItem(CHAVE);
    sessionStorage.removeItem(CHAVE_CPF);
  } catch {
    /* sem armazenamento não há o que apagar */
  }
}

/** Cadastro rápido: fica só neste aparelho, para ninguém "reservar" o celular de outra pessoa. */
export function cadastrarNesteAparelho(dados: {
  nome: string;
  celular: string;
  cpf: string;
  email: string;
}): string | null {
  const nome = dados.nome.trim();
  try {
    salvarGuestDeliveryLocal({ nome, telefone: dados.celular, email: dados.email });
    localStorage.setItem(CHAVE, JSON.stringify({ nome, cadastroLocal: true }));
  } catch {
    return "Este navegador não permite guardar o cadastro.";
  }
  guardarCpf(dados.cpf.replace(/\D/g, ""));
  return null;
}
