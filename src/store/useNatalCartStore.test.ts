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

  it("merge acima de 9999 trava em 9999", () => {
    const { adicionar } = useNatalCartStore.getState();
    adicionar({ ...base, quantidade: 9000 });
    adicionar({ ...base, quantidade: 5000 });
    expect(useNatalCartStore.getState().itens[0].quantidade).toBe(9999);
  });

  it("alterarQuantidade com NaN nao altera nada", () => {
    useNatalCartStore.getState().adicionar({ ...base, quantidade: 2 });
    const id = useNatalCartStore.getState().itens[0].idUnico;
    useNatalCartStore.getState().alterarQuantidade(id, NaN);
    expect(useNatalCartStore.getState().itens[0].quantidade).toBe(2);
  });

  it("alterarQuantidade positivo define e limita a quantidade", () => {
    useNatalCartStore.getState().adicionar(base);
    const id = useNatalCartStore.getState().itens[0].idUnico;
    useNatalCartStore.getState().alterarQuantidade(id, 5.7);
    expect(useNatalCartStore.getState().itens[0].quantidade).toBe(5);
    useNatalCartStore.getState().alterarQuantidade(id, 50000);
    expect(useNatalCartStore.getState().itens[0].quantidade).toBe(9999);
  });

  it("remover tira o item", () => {
    useNatalCartStore.getState().adicionar(base);
    const id = useNatalCartStore.getState().itens[0].idUnico;
    useNatalCartStore.getState().remover(id);
    expect(useNatalCartStore.getState().itens).toHaveLength(0);
  });

  it("ordem dos adicionais nao separa o item", () => {
    const a = { id: "a1", nome: "A", preco: 1 };
    const b = { id: "b1", nome: "B", preco: 2 };
    const { adicionar } = useNatalCartStore.getState();
    adicionar({ ...base, adicionais: [a, b] });
    adicionar({ ...base, adicionais: [b, a] });
    const { itens } = useNatalCartStore.getState();
    expect(itens).toHaveLength(1);
    expect(itens[0].quantidade).toBe(2);
  });

  it("totalNatal arredonda para 2 casas", () => {
    expect(
      totalNatal([{ ...base, idUnico: "x", preco: 0.1, quantidade: 3 }]),
    ).toBe(0.3);
  });
});
