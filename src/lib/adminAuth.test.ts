import { describe, expect, it } from "vitest";
import type { Session } from "@supabase/supabase-js";
import { destinoSemAcessoAoPainel } from "./adminAuth";

const sessao = (role?: string) => ({ user: { app_metadata: role ? { role } : { origem: "celular_cpf" } } }) as unknown as Session;

describe("acesso ao painel", () => {
  it("sem sessão vai para o login", () => {
    expect(destinoSemAcessoAoPainel(null)).toBe("/login");
  });
  it("cliente logado também vai para o login, não para a loja", () => {
    expect(destinoSemAcessoAoPainel(sessao())).toBe("/login");
  });
  it("administrador entra", () => {
    expect(destinoSemAcessoAoPainel(sessao("admin"))).toBeNull();
  });
});
