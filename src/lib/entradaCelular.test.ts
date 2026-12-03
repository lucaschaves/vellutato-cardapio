import { beforeEach, describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({
  functions: { invoke: vi.fn() },
  auth: { getSession: vi.fn(), verifyOtp: vi.fn() },
}));
vi.mock("./supabase", () => ({ supabase: banco }));

import { cadastrarNesteAparelho, cpfDaEntrada, entrarComCelularCpf, lerEntrada, sairDaEntrada } from "./entradaCelular";

function armazenamento() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

const bia = { nome: " Bia Souza ", celular: "(11) 92222-0000", cpf: "529.982.247-25", email: "b@x.com" };

beforeEach(() => {
  vi.stubGlobal("localStorage", armazenamento());
  vi.stubGlobal("sessionStorage", armazenamento());
  banco.functions.invoke.mockReset();
  banco.auth.getSession.mockReset().mockResolvedValue({ data: { session: null } });
  banco.auth.verifyOtp.mockReset().mockResolvedValue({ error: null });
});

describe("entrar com celular e CPF", () => {
  it("pede o token ao servidor e abre a sessão", async () => {
    cadastrarNesteAparelho(bia);
    banco.functions.invoke.mockResolvedValue({ data: { ok: true, token_hash: "abc" }, error: null });
    await expect(entrarComCelularCpf("(11) 91111-0001", "529.982.247-25")).resolves.toBeNull();
    expect(banco.functions.invoke).toHaveBeenCalledWith("entrar-celular-cpf", {
      body: { celular: "11911110001", cpf: "52998224725" },
    });
    expect(banco.auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "abc", type: "magiclink" });
    expect(cpfDaEntrada()).toBe("529.982.247-25");
    expect(lerEntrada()).toBeNull(); // o cadastro só local dá lugar à conta
  });

  it("recusa devolve a mensagem e não abre sessão", async () => {
    banco.functions.invoke.mockResolvedValue({ data: { ok: false, erro: "Confira os dados." }, error: null });
    await expect(entrarComCelularCpf("11911110001", "52998224725")).resolves.toBe("Confira os dados.");
    expect(banco.auth.verifyOtp).not.toHaveBeenCalled();
    expect(cpfDaEntrada()).toBe("");
  });

  it("não troca a sessão de um administrador neste navegador", async () => {
    banco.auth.getSession.mockResolvedValue({ data: { session: { user: { app_metadata: { role: "admin" } } } } });
    await expect(entrarComCelularCpf("11911110001", "52998224725")).resolves.toMatch(/administrador/);
    expect(banco.functions.invoke).not.toHaveBeenCalled();
  });
});

describe("cadastro neste aparelho", () => {
  it("guarda no aparelho sem consultar o servidor, e sair apaga", () => {
    expect(cadastrarNesteAparelho(bia)).toBeNull();
    expect(banco.functions.invoke).not.toHaveBeenCalled();
    expect(lerEntrada()).toEqual({ nome: "Bia Souza", cadastroLocal: true });
    expect(localStorage.getItem("vellutato.entrada")).not.toContain("52998224725");
    sairDaEntrada();
    expect(lerEntrada()).toBeNull();
    expect(cpfDaEntrada()).toBe("");
  });
});
