import { beforeEach, describe, expect, it } from "vitest";
import { totalNatal, useNatalCartStore } from "./useNatalCartStore";

const base = {
  produtoId: "p1",
  nome: "Panetone",
  preco: 16,
  quantidade: 1,
  adicionais: [] as { id: string; nome: string; preco: number }[],
  observacao: "",
};

describe("useNatalCartStore", () => {
  beforeEach(() => useNatalCartStore.getState().limpar());

  it("soma a quantidade do mesmo produto com os mesmos adicionais", () => {
    const { adicionar } = useNatalCartStore.getState();
    adicionar(base);
    adicionar({ ...base, quantidade: 2 });
    const { itens } = useNatalCartStore.getState();
    expect(itens).toHaveLength(1);
    expect(itens[0].quantidade).toBe(3);
  });

  it("adicionais diferentes viram itens separados", () => {
    const { adicionar } = useNatalCartStore.getState();
    adicionar(base);
    adicionar({
      ...base,
      adicionais: [{ id: "a1", nome: "Cartão", preco: 3 }],
    });
    expect(useNatalCartStore.getState().itens).toHaveLength(2);
  });

  it("alterarQuantidade(id, 0) remove o item", () => {
    useNatalCartStore.getState().adicionar(base);
    const id = useNatalCartStore.getState().itens[0].idUnico;
    useNatalCartStore.getState().alterarQuantidade(id, 0);
    expect(useNatalCartStore.getState().itens).toHaveLength(0);
  });

  it("totalNatal soma adicionais por unidade", () => {
    const total = totalNatal([
      {
        ...base,
        idUnico: "x",
        quantidade: 2,
        adicionais: [{ id: "a1", nome: "Cartão", preco: 3 }],
      },
    ]);
    expect(total).toBe(38);
  });
});
