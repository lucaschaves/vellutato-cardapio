import { beforeEach, describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: banco }));

import { cadastrarNesteAparelho, cpfDaEntrada, entrarComCelularCpf, lerEntrada, sairDaEntrada } from "./entradaCelular";
import { guardarPedidoLocal, listarPedidosLocais } from "./meusIdsLocais";

function armazenamento() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

const P1 = "00000000-0000-4000-9000-000000000001";
const P2 = "00000000-0000-4000-9000-000000000002";
const MEU = "00000000-0000-4000-9000-000000000009";

describe("entrada por celular e CPF", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", armazenamento());
    vi.stubGlobal("sessionStorage", armazenamento());
    banco.rpc.mockReset();
  });

  it("guarda nome, pontos e pedidos neste aparelho; o CPF só na sessão", async () => {
    banco.rpc.mockResolvedValue({ data: { ok: true, nome: "Ana", email: "a@x.com", pontos: 7, pedidos: [P1, P2] }, error: null });
    await expect(entrarComCelularCpf("(11) 91111-0001", "529.982.247-25")).resolves.toBeNull();
    expect(banco.rpc).toHaveBeenCalledWith("entrar_celular_cpf", { p_celular: "11911110001", p_cpf: "52998224725" });
    expect(lerEntrada()).toMatchObject({ nome: "Ana", pontos: 7 });
    expect(listarPedidosLocais()).toEqual([P1, P2]);
    expect(cpfDaEntrada()).toBe("529.982.247-25");
    expect(localStorage.getItem("vellutato.entrada")).not.toContain("52998224725");
  });

  it("recusa devolve a mensagem e não guarda nada", async () => {
    banco.rpc.mockResolvedValue({ data: { ok: false, erro: "Confira os dados." }, error: null });
    await expect(entrarComCelularCpf("11911110001", "52998224725")).resolves.toBe("Confira os dados.");
    expect(lerEntrada()).toBeNull();
    expect(listarPedidosLocais()).toEqual([]);
  });

  it("sair tira o que a entrada trouxe e mantém o que já era do aparelho", async () => {
    guardarPedidoLocal(MEU);
    banco.rpc.mockResolvedValue({ data: { ok: true, nome: "Ana", pontos: 0, pedidos: [P1] }, error: null });
    await entrarComCelularCpf("11911110001", "52998224725");
    sairDaEntrada();
    expect(listarPedidosLocais()).toEqual([MEU]);
    expect(lerEntrada()).toBeNull();
    expect(cpfDaEntrada()).toBe("");
  });
});

describe("cadastro neste aparelho", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", armazenamento());
    vi.stubGlobal("sessionStorage", armazenamento());
    banco.rpc.mockReset();
  });

  it("guarda no aparelho sem consultar nem gravar no banco", () => {
    expect(cadastrarNesteAparelho({ nome: " Bia Souza ", celular: "(11) 92222-0000", cpf: "529.982.247-25", email: "b@x.com" })).toBeNull();
    expect(banco.rpc).not.toHaveBeenCalled();
    expect(lerEntrada()).toMatchObject({ nome: "Bia Souza", cadastroLocal: true, pedidos: [] });
    expect(cpfDaEntrada()).toBe("529.982.247-25");
    expect(localStorage.getItem("vellutato.entrada")).not.toContain("52998224725");
  });
});
