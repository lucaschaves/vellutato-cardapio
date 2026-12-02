import { Button } from "../ui/button";
import { Input } from "../ui/input";

export type FaixaEventoForm = {
  qtd: string;
  tipo: "percentual" | "fixo";
  valor: string;
};

export type ColecaoEvento = "evento" | "natal";

export type CategoriaNatalOpcao = { id: string; nome: string };

export type FormEventoProduto = {
  canal: boolean;
  colecao: ColecaoEvento;
  categoriaNatalId: string;
  unidades: string;
  sabores: string;
  minSabores: string;
  maxSabores: string;
  dias: string;
  limite: string;
  faixas: FaixaEventoForm[];
};

export const FORM_EVENTO_VAZIO: FormEventoProduto = {
  canal: false,
  colecao: "evento",
  categoriaNatalId: "",
  unidades: "25",
  sabores: "",
  minSabores: "1",
  maxSabores: "3",
  dias: "2",
  limite: "",
  faixas: [],
};

type Props = {
  valor: FormEventoProduto;
  onChange: (valor: FormEventoProduto) => void;
  categoriasNatal?: CategoriaNatalOpcao[];
};

export function CamposProdutoEvento({
  valor,
  onChange,
  categoriasNatal = [],
}: Props) {
  const set = (parcial: Partial<FormEventoProduto>) =>
    onChange({ ...valor, ...parcial });

  return (
    <div className="p-4 rounded-lg border border-amber-200 bg-amber-50/60 dark:bg-amber-950/20 dark:border-amber-900 space-y-3">
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="font-medium">Produto de evento</span>
          <span className="block text-xs text-gray-500">
            Só aparece na página Eventos. Sempre encomenda, vendido por caixa.
          </span>
        </span>
        <input
          type="checkbox"
          checked={valor.canal}
          onChange={(e) =>
            set(
              e.target.checked
                ? { canal: true }
                : { canal: false, colecao: "evento", categoriaNatalId: "" },
            )
          }
        />
      </label>
      {valor.canal && (
        <label className="block text-xs font-semibold text-gray-500">
          Onde o produto aparece
          <select
            className="mt-1 h-9 w-full rounded-md border bg-white px-2 text-sm"
            value={valor.colecao}
            onChange={(e) =>
              set({ colecao: e.target.value === "natal" ? "natal" : "evento" })
            }
          >
            <option value="evento">Evento</option>
            <option value="natal">Natal</option>
          </select>
        </label>
      )}
      {valor.canal && valor.colecao === "natal" && (
        <label className="block text-xs font-semibold text-gray-500">
          Categoria de Natal
          <select
            className="mt-1 h-9 w-full rounded-md border bg-white px-2 text-sm"
            value={valor.categoriaNatalId}
            onChange={(e) => set({ categoriaNatalId: e.target.value })}
          >
            <option value="">Selecione...</option>
            {categoriasNatal.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
          {categoriasNatal.length === 0 && (
            <span className="mt-1 block font-normal">
              Nenhuma categoria de Natal cadastrada. Crie em Natal no menu.
            </span>
          )}
        </label>
      )}
      {valor.canal && valor.colecao === "evento" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-gray-500">
            Unidades na caixa
            <Input
              className="mt-1"
              inputMode="numeric"
              value={valor.unidades}
              onChange={(e) => set({ unidades: e.target.value })}
            />
          </label>
          <label className="text-xs font-semibold text-gray-500">
            Dias de antecedência
            <Input
              className="mt-1"
              inputMode="numeric"
              value={valor.dias}
              onChange={(e) => set({ dias: e.target.value })}
            />
          </label>
          <label className="text-xs font-semibold text-gray-500">
            Mín. sabores
            <Input
              className="mt-1"
              inputMode="numeric"
              value={valor.minSabores}
              onChange={(e) => set({ minSabores: e.target.value })}
            />
          </label>
          <label className="text-xs font-semibold text-gray-500">
            Máx. sabores
            <Input
              className="mt-1"
              inputMode="numeric"
              value={valor.maxSabores}
              onChange={(e) => set({ maxSabores: e.target.value })}
            />
          </label>
          <label className="text-xs font-semibold text-gray-500 sm:col-span-2">
            Limite de caixas por dia (vazio = sem limite; o cliente ainda pode pedir)
            <Input
              className="mt-1"
              inputMode="numeric"
              value={valor.limite}
              onChange={(e) => set({ limite: e.target.value })}
            />
          </label>
          <label className="text-xs font-semibold text-gray-500 sm:col-span-2">
            Sabores (um por linha)
            <textarea
              className="mt-1 w-full rounded-md border border-gray-200 bg-white p-2 text-sm min-h-24"
              value={valor.sabores}
              onChange={(e) => set({ sabores: e.target.value })}
            />
          </label>
          <div className="sm:col-span-2 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-500">
                Desconto por quantidade de caixas
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  set({
                    faixas: [
                      ...valor.faixas,
                      { qtd: "3", tipo: "percentual", valor: "10" },
                    ],
                  })
                }
              >
                Faixa
              </Button>
            </div>
            {valor.faixas.map((faixa, i) => (
              <div key={i} className="flex flex-wrap gap-2 items-end">
                <Input
                  className="w-20"
                  value={faixa.qtd}
                  onChange={(e) => {
                    const faixas = valor.faixas.slice();
                    faixas[i] = { ...faixa, qtd: e.target.value };
                    set({ faixas });
                  }}
                  placeholder="Qtd"
                />
                <select
                  className="h-9 rounded-md border px-2 text-sm"
                  value={faixa.tipo}
                  onChange={(e) => {
                    const faixas = valor.faixas.slice();
                    faixas[i] = {
                      ...faixa,
                      tipo: e.target.value === "fixo" ? "fixo" : "percentual",
                    };
                    set({ faixas });
                  }}
                >
                  <option value="percentual">%</option>
                  <option value="fixo">R$</option>
                </select>
                <Input
                  className="w-24"
                  value={faixa.valor}
                  onChange={(e) => {
                    const faixas = valor.faixas.slice();
                    faixas[i] = { ...faixa, valor: e.target.value };
                    set({ faixas });
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    set({ faixas: valor.faixas.filter((_, j) => j !== i) })
                  }
                >
                  Remover
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * `eraNatal`: o produto editado hoje é de Natal no banco. Só Natal (ou a saída
 * do Natal) envia `colecao_evento`/`natal_categoria_id`; assim salvar produto
 * comum ou de Eventos continua funcionando antes das migrations do Natal.
 */
export function formEventoParaPayload(
  form: FormEventoProduto,
  opcoes: { eraNatal?: boolean } = {},
) {
  if (form.colecao === "natal") {
    // Produto de Natal: sem caixa/sabores. canal_evento = true é o que o
    // isola da home normal; os demais campos evento_* ficam nos padrões.
    return {
      canal_evento: true,
      colecao_evento: "natal" as ColecaoEvento,
      natal_categoria_id: form.categoriaNatalId || null,
      evento_unidades_caixa: null as number | null,
      evento_sabores: [] as string[],
      evento_min_sabores: 1,
      evento_max_sabores: 1,
      evento_descontos: [] as {
        qtd_min_caixas: number;
        tipo: "percentual" | "fixo";
        valor: number;
      }[],
      evento_limite_caixas_dia: null as number | null,
      evento_dias_antecedencia: 0,
    };
  }
  const sabores = form.sabores
    .split(/\n|,/)
    .map((s) => s.trim())
    .filter(Boolean);
  const faixas = form.faixas
    .map((f) => ({
      qtd_min_caixas: Math.max(1, parseInt(f.qtd, 10) || 1),
      tipo: f.tipo,
      valor: Number(String(f.valor).replace(",", ".")) || 0,
    }))
    .filter((f) => f.valor > 0);
  const limite = form.limite.trim();
  const limpaNatal = opcoes.eraNatal
    ? {
        colecao_evento: "evento" as ColecaoEvento,
        natal_categoria_id: null as string | null,
      }
    : {};
  return {
    ...limpaNatal,
    canal_evento: form.canal,
    evento_unidades_caixa: form.canal
      ? Math.max(1, parseInt(form.unidades, 10) || 1)
      : null,
    evento_sabores: sabores,
    evento_min_sabores: Math.max(1, parseInt(form.minSabores, 10) || 1),
    evento_max_sabores: Math.max(
      1,
      parseInt(form.maxSabores, 10) || parseInt(form.minSabores, 10) || 1,
    ),
    evento_descontos: faixas,
    evento_limite_caixas_dia: limite ? Math.max(1, parseInt(limite, 10) || 1) : null,
    evento_dias_antecedencia: Math.max(0, parseInt(form.dias, 10) || 0),
  };
}

export function formEventoDeProduto(data: {
  canal_evento?: boolean | null;
  colecao_evento?: string | null;
  natal_categoria_id?: string | null;
  evento_unidades_caixa?: number | null;
  evento_sabores?: unknown;
  evento_min_sabores?: number | null;
  evento_max_sabores?: number | null;
  evento_descontos?: unknown;
  evento_limite_caixas_dia?: number | null;
  evento_dias_antecedencia?: number | null;
}): FormEventoProduto {
  const sabores = Array.isArray(data.evento_sabores)
    ? data.evento_sabores.map((s) => String(s)).join("\n")
    : "";
  const faixas = Array.isArray(data.evento_descontos)
    ? data.evento_descontos.map((raw) => {
        const o = raw as Record<string, unknown>;
        return {
          qtd: String(o.qtd_min_caixas ?? ""),
          tipo: (o.tipo === "fixo" ? "fixo" : "percentual") as
            | "percentual"
            | "fixo",
          valor: String(o.valor ?? ""),
        };
      })
    : [];
  return {
    canal: Boolean(data.canal_evento),
    colecao: data.colecao_evento === "natal" ? "natal" : "evento",
    categoriaNatalId: data.natal_categoria_id ?? "",
    unidades: String(data.evento_unidades_caixa ?? 25),
    sabores,
    minSabores: String(data.evento_min_sabores ?? 1),
    maxSabores: String(data.evento_max_sabores ?? 3),
    dias: String(data.evento_dias_antecedencia ?? 2),
    limite:
      data.evento_limite_caixas_dia == null
        ? ""
        : String(data.evento_limite_caixas_dia),
    faixas,
  };
}
