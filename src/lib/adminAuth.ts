import type { Session, User } from "@supabase/supabase-js";

/** Staff da loja: app_metadata.role definido só via Dashboard / service_role. */
export function usuarioEhAdmin(user: User | null | undefined): boolean {
  if (!user) return false;
  const role = (user.app_metadata as { role?: string } | undefined)?.role;
  return role === "admin";
}

export function sessaoEhAdmin(sessao: Session | null | undefined): boolean {
  return usuarioEhAdmin(sessao?.user);
}

/**
 * Para onde mandar quem tentou abrir o painel; null = pode entrar. Quem está com sessão de cliente neste
 * navegador (ex.: entrou por celular e CPF) também vai ao login, para trocar pela conta da loja.
 */
export function destinoSemAcessoAoPainel(sessao: Session | null | undefined): "/login" | null {
  return sessaoEhAdmin(sessao) ? null : "/login";
}
