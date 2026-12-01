import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  apagarConversaLocal,
  guardarConversaLocal,
  guardarPedidoLocal,
  lerConversaLocal,
  listarPedidosLocais,
} from "./meusIdsLocais";

/** uuid inventado e previsível: id(1), id(2)... */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function armazenamentoFalso() {
  const dados = new Map<string, string>();
  return {
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => void dados.set(k, String(v)),
    removeItem: (k: string) => void dados.delete(k),
  };
}

let armazenamento: ReturnType<typeof armazenamentoFalso>;

beforeEach(() => {
  armazenamento = armazenamentoFalso();
  vi.stubGlobal("localStorage", armazenamento);
});
afterEach(() => vi.unstubAllGlobals());

describe("pedidos guardados no aparelho", () => {
  it("começa vazio", () => {
    expect(listarPedidosLocais()).toEqual([]);
  });

  it("guarda do mais novo para o mais antigo", () => {
    guardarPedidoLocal(id(1));
    guardarPedidoLocal(id(2));
    expect(listarPedidosLocais()).toEqual([id(2), id(1)]);
    expect(JSON.parse(armazenamento.getItem("ids_pedidos_v1")!)).toEqual([id(2), id(1)]);
  });

  it("não repete: o pedido guardado de novo volta para o topo", () => {
    guardarPedidoLocal(id(1));
    guardarPedidoLocal(id(2));
    guardarPedidoLocal(id(1).toUpperCase());
    expect(listarPedidosLocais()).toEqual([id(1), id(2)]);
  });

  it("mantém no máximo 40, descartando o mais antigo", () => {
    for (let n = 1; n <= 41; n++) guardarPedidoLocal(id(n));
    const lista = listarPedidosLocais();
    expect(lista).toHaveLength(40);
    expect(lista[0]).toBe(id(41));
    expect(lista).not.toContain(id(1));
  });

  it("ignora o que não é uuid", () => {
    for (const ruim of ["", "123", "nao-e-uuid", `${id(1)} extra`]) guardarPedidoLocal(ruim);
    guardarPedidoLocal(undefined as unknown as string);
    expect(listarPedidosLocais()).toEqual([]);
  });

  it.each(["{quebrado", '"texto"', "{}", "null"])("conteúdo inválido (%s) vira lista vazia", (valor) => {
    armazenamento.setItem("ids_pedidos_v1", valor);
    expect(listarPedidosLocais()).toEqual([]);
    guardarPedidoLocal(id(1));
    expect(listarPedidosLocais()).toEqual([id(1)]);
  });

  it("filtra itens inválidos, repetidos e excedentes gravados por fora", () => {
    const muitos = [5, 5, ...Array.from({ length: 50 }, (_, n) => n + 100)].map(id);
    armazenamento.setItem("ids_pedidos_v1", JSON.stringify([7, null, "x", ...muitos]));
    const lista = listarPedidosLocais();
    expect(lista).toHaveLength(40);
    expect(lista.slice(0, 2)).toEqual([id(5), id(100)]);
  });
});

describe("conversa guardada no aparelho", () => {
  it("guarda e lê a última", () => {
    expect(lerConversaLocal()).toBeNull();
    guardarConversaLocal(id(1));
    guardarConversaLocal(id(2));
    expect(lerConversaLocal()).toBe(id(2));
    expect(armazenamento.getItem("id_conversa_v1")).toBe(id(2));
  });

  it("pode ser esquecida", () => {
    guardarConversaLocal(id(1));
    apagarConversaLocal();
    expect(lerConversaLocal()).toBeNull();
  });

  it("ignora o que não é uuid, ao gravar e ao ler", () => {
    guardarConversaLocal(id(1));
    guardarConversaLocal("qualquer");
    expect(lerConversaLocal()).toBe(id(1));
    armazenamento.setItem("id_conversa_v1", "qualquer");
    expect(lerConversaLocal()).toBeNull();
  });
});

describe("armazenamento com problema nunca derruba a loja", () => {
  const usar = () => {
    guardarPedidoLocal(id(1));
    guardarConversaLocal(id(2));
    apagarConversaLocal();
    return [listarPedidosLocais(), lerConversaLocal()];
  };

  it("bloqueado ou cheio", () => {
    const falha = () => {
      throw new Error("bloqueado");
    };
    vi.stubGlobal("localStorage", { getItem: falha, setItem: falha, removeItem: falha });
    expect(usar).not.toThrow();
    expect(usar()).toEqual([[], null]);
  });

  it("inexistente", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(usar()).toEqual([[], null]);
  });
});
