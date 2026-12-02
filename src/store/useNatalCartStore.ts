import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";

export type ItemNatal = {
  idUnico: string;
  produtoId: string;
  nome: string;
  preco: number;
  quantidade: number;
  adicionais: { id: string; nome: string; preco: number }[];
  observacao: string;
};

type Estado = {
  itens: ItemNatal[];
  adicionar: (item: Omit<ItemNatal, "idUnico">) => void;
  alterarQuantidade: (idUnico: string, quantidade: number) => void;
  remover: (idUnico: string) => void;
  limpar: () => void;
};

const memoria = new Map<string, string>();
const storageEmMemoria: StateStorage = {
  getItem: (k) => memoria.get(k) ?? null,
  setItem: (k, v) => void memoria.set(k, v),
  removeItem: (k) => void memoria.delete(k),
};

function storageSeguro(): StateStorage {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* acesso bloqueado: usa memória */
  }
  return storageEmMemoria;
}

function chaveAdicionais(a: ItemNatal["adicionais"]): string {
  return a
    .map((x) => x.id)
    .sort()
    .join("|");
}

export const QTD_MAXIMA = 9999;

function limitarQtd(q: number): number {
  return Math.min(QTD_MAXIMA, Math.floor(q));
}

function novoId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export const useNatalCartStore = create<Estado>()(
  persist(
    (set) => ({
      itens: [],
      adicionar: (item) =>
        set((s) => {
          if (!Number.isFinite(item.quantidade)) return s;
          const qtdNova = Math.max(1, limitarQtd(item.quantidade));
          const chave = chaveAdicionais(item.adicionais);
          const existente = s.itens.find(
            (i) =>
              i.produtoId === item.produtoId &&
              chaveAdicionais(i.adicionais) === chave,
          );
          if (existente) {
            return {
              itens: s.itens.map((i) =>
                i.idUnico === existente.idUnico
                  ? { ...i, quantidade: limitarQtd(i.quantidade + qtdNova) }
                  : i,
              ),
            };
          }
          return { itens: [...s.itens, { ...item, quantidade: qtdNova, idUnico: novoId() }] };
        }),
      alterarQuantidade: (idUnico, quantidade) =>
        set((s) => {
          if (!Number.isFinite(quantidade)) return s;
          const q = limitarQtd(quantidade);
          return {
            itens:
              q <= 0
                ? s.itens.filter((i) => i.idUnico !== idUnico)
                : s.itens.map((i) =>
                    i.idUnico === idUnico ? { ...i, quantidade: q } : i,
                  ),
          };
        }),
      remover: (idUnico) =>
        set((s) => ({ itens: s.itens.filter((i) => i.idUnico !== idUnico) })),
      limpar: () => set({ itens: [] }),
    }),
    {
      name: "vellutato-natal-cart",
      storage: createJSONStorage(storageSeguro),
    },
  ),
);

export function totalNatal(itens: ItemNatal[]): number {
  const total = itens.reduce((soma, i) => {
    const extras = i.adicionais.reduce((s, a) => s + a.preco, 0);
    return soma + (i.preco + extras) * i.quantidade;
  }, 0);
  return Math.round(total * 100) / 100;
}
