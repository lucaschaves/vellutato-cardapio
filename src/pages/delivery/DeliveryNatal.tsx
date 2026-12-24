import { Gift, Minus, Plus, Trash2, TreePine } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { TagMedidaProduto } from "../../components/TagMedidaProduto";
import { Button } from "../../components/ui/button";
import {
  agruparPorCategoria,
  COLUNAS_PRODUTO_NATAL,
  mapProdutoNatal,
  encomendasEncerradas,
  primeiraRetiradaNatal,
  type CategoriaNatal,
  type HorarioLoja,
  type ProdutoNatal,
} from "../../lib/natal";
import { hojeLoja } from "../../lib/eventos";
import { buscarDatasFechadas } from "../../lib/datasFechadas";
import { supabase } from "../../lib/supabase";
import { urlDelivery } from "../../lib/urlDelivery";
import {
  QTD_MAXIMA,
  totalNatal,
  useNatalCartStore,
} from "../../store/useNatalCartStore";

type ConfigNatal = {
  ativo: boolean;
  encerra_em: string | null;
  retirada_ate: string | null;
  dias_uteis_prazo: number;
  corte_hora?: string | null;
  pronta_entrega?: { datas?: string[]; antecedencia_horas?: number; categorias?: string[] } | null;
};

const FUSO = "America/Sao_Paulo";

function moeda(valor: number) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function partesData(iso: string) {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const pega = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  return {
    dia: pega("day"),
    mes: pega("month"),
    hora: pega("hour"),
    minuto: pega("minute"),
  };
}

function formatarEncerramento(iso: string) {
  const p = partesData(iso);
  return `${p.dia}/${p.mes} às ${p.hora}:${p.minuto}`;
}

function formatarRetiradaAte(iso: string) {
  const p = partesData(iso);
  const hora = p.minuto === "00" ? `${p.hora}h` : `${p.hora}:${p.minuto}`;
  return `${p.dia}/${p.mes} às ${hora}`;
}

function formatarDataIso(iso: string) {
  return iso.split("-").reverse().join("/");
}

export function DeliveryNatal() {
  const [produtos, setProdutos] = useState<ProdutoNatal[]>([]);
  const [categorias, setCategorias] = useState<CategoriaNatal[]>([]);
  const [horarios, setHorarios] = useState<HorarioLoja[]>([]);
  const [config, setConfig] = useState<ConfigNatal | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState(false);
  const [erroHorarios, setErroHorarios] = useState(false);
  const [fechadas, setFechadas] = useState<string[]>([]);

  useEffect(() => {
    void buscarDatasFechadas().then(setFechadas);
  }, []);
  const [tentativa, setTentativa] = useState(0);
  const itens = useNatalCartStore((s) => s.itens);
  const alterarQuantidade = useNatalCartStore((s) => s.alterarQuantidade);
  const remover = useNatalCartStore((s) => s.remover);

  useEffect(() => {
    void (async () => {
      setCarregando(true);
      try {
        const [prodRes, catRes, cfgRes, horRes] = await Promise.all([
          supabase
            .from("produtos")
            .select(COLUNAS_PRODUTO_NATAL)
            .eq("colecao_evento", "natal")
            .eq("ativo", true)
            .order("ordem")
            .order("nome"),
          supabase.from("natal_categorias").select("id, nome, ordem"),
          supabase
            .from("natal_config")
            .select("*")
            .limit(1)
            .maybeSingle(),
          supabase
            .from("loja_horarios")
            .select("dia_semana, aberto, abre, fecha"),
        ]);
        if (prodRes.error) throw prodRes.error;
        if (catRes.error) throw catRes.error;
        if (cfgRes.error) throw cfgRes.error;
        setErroHorarios(Boolean(horRes.error));
        setProdutos(
          ((prodRes.data || []) as unknown as Record<string, unknown>[]).map(
            mapProdutoNatal,
          ),
        );
        setCategorias((catRes.data || []) as CategoriaNatal[]);
        setConfig((cfgRes.data as ConfigNatal | null) ?? null);
        setHorarios((horRes.data || []) as HorarioLoja[]);
        setErroCarga(false);
      } catch {
        setErroCarga(true);
        toast.error("Não foi possível carregar o cardápio de Natal.");
      } finally {
        setCarregando(false);
      }
    })();
  }, [tentativa]);

  // Com erro de carga não sabemos o estado real: não mostrar "encerradas".
  const encerrado =
    erroCarga ||
    !config?.ativo ||
    encomendasEncerradas(new Date(), config.encerra_em);

  const retirada = useMemo(
    () =>
      config
        ? primeiraRetiradaNatal(new Date(), horarios, config, fechadas)
        : null,
    [config, horarios, fechadas],
  );

  const grupos = useMemo(() => {
    const agrupados = agruparPorCategoria(produtos, categorias);
    const semCategoria = produtos.filter(
      (p) => !p.categoria_id || !categorias.some((c) => c.id === p.categoria_id),
    );
    return semCategoria.length
      ? [
          ...agrupados,
          {
            categoria: { id: "outros", nome: "Outros", ordem: 9999 },
            produtos: semCategoria,
          },
        ]
      : agrupados;
  }, [produtos, categorias]);

  // pronta entrega: aviso enquanto houver data que ainda não passou
  const datasProntas = (config?.pronta_entrega?.datas ?? []).filter((d) => d >= hojeLoja(new Date()));
  const nomesProntos = categorias
    .filter((c) => config?.pronta_entrega?.categorias?.includes(c.id))
    .map((c) => c.nome);

  const qtdTotal = itens.reduce((s, i) => s + i.quantidade, 0);

  return (
    <div className="space-y-5 pb-28">
      <div className="rounded-3xl bg-gradient-to-br from-red-100 via-white to-emerald-50 border border-red-200 p-5">
        <p className="text-xs font-bold uppercase tracking-wide text-red-700 flex items-center gap-1">
          <TreePine size={14} className="text-emerald-700" /> Natal
        </p>
        <h1 className="text-2xl font-black mt-1 text-red-800">
          Encomendas de Natal
        </h1>
        {!carregando && erroCarga && (
          <div className="mt-2 space-y-2" role="alert">
            <p className="text-sm font-bold text-red-700">
              Não foi possível carregar as encomendas de Natal.
            </p>
            <Button
              variant="outline"
              className="border-red-700 text-red-700"
              onClick={() => setTentativa((t) => t + 1)}
            >
              Tentar novamente
            </Button>
          </div>
        )}
        {!carregando && !erroCarga && encerrado && (
          <p className="mt-2 text-sm font-bold text-red-700">
            Encomendas de Natal encerradas
          </p>
        )}
        {!carregando && !encerrado && config && (
          <div className="mt-2 space-y-1 text-sm text-zinc-700">
            {config.encerra_em && (
              <p className="font-semibold text-red-700">
                Encomendas até {formatarEncerramento(config.encerra_em)}
              </p>
            )}
            {retirada && (
              <p>Retirada a partir de {formatarDataIso(retirada)}.</p>
            )}
            {erroHorarios && (
              <p className="text-amber-700">
                Não foi possível carregar os horários da loja; a data mínima de
                retirada não pôde ser calculada.
              </p>
            )}
            {datasProntas.length > 0 && nomesProntos.length > 0 && (
              <p className="font-bold text-red-800">
                Pronta entrega em {datasProntas.map((d) => d.split("-").reverse().slice(0, 2).join("/")).join(", ")}:{" "}
                {nomesProntos.join(" e ")} com retirada a partir de {config.pronta_entrega?.antecedencia_horas ?? 2}h depois do pedido.
              </p>
            )}
            {config.retirada_ate && (
              <p className="text-emerald-800">
                Retirada até {formatarRetiradaAte(config.retirada_ate)}
              </p>
            )}
          </div>
        )}
      </div>

      {carregando && <p className="text-sm text-zinc-500">Carregando…</p>}
      {!carregando && !encerrado && produtos.length === 0 && (
        <p className="text-sm text-zinc-500">
          Nenhum produto de Natal disponível no momento.
        </p>
      )}

      {!encerrado && grupos.length > 1 && (
        <nav className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {grupos.map((g) => (
            <a
              key={g.categoria.id}
              href={`#natal-cat-${g.categoria.id}`}
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById(`natal-cat-${g.categoria.id}`)
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="shrink-0 px-3 py-1.5 rounded-full text-sm font-semibold border border-emerald-700 text-emerald-800 bg-white hover:bg-emerald-50"
            >
              {g.categoria.nome}
            </a>
          ))}
        </nav>
      )}

      {!encerrado &&
        grupos.map((g) => (
          <section
            key={g.categoria.id}
            id={`natal-cat-${g.categoria.id}`}
            className="space-y-3 scroll-mt-[calc(var(--delivery-header-h,56px)+1rem)]"
          >
            <h2 className="text-lg font-black text-red-800 flex items-center gap-1">
              <Gift size={16} className="text-emerald-700" />
              {g.categoria.nome}
            </h2>
            <div className="grid gap-3">
              {g.produtos.map((p) => (
                <CartaoProdutoNatal key={p.id} produto={p} />
              ))}
            </div>
          </section>
        ))}

      {!encerrado && itens.length > 0 && (
        <section className="bg-white rounded-2xl border border-zinc-200 p-4 space-y-3">
          <h2 className="font-bold">Sua encomenda</h2>
          {itens.map((item) => {
            const estoque = produtos.find((p) => p.id === item.produtoId)?.estoque ?? null;
            const noCarrinho = itens.reduce((n, i) => (i.produtoId === item.produtoId ? n + i.quantidade : n), 0);
            return (
            <div key={item.idUnico} className="flex items-start justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="font-semibold">{item.nome}</p>
                {estoque != null && noCarrinho > estoque && (
                  <p className="text-xs font-bold text-red-700">
                    {estoque === 0 ? "Esgotou. Remova para continuar." : `Restam só ${estoque}. Diminua a quantidade.`}
                  </p>
                )}
                {(item.adicionais.length > 0 || item.observacao) && (
                  <p className="text-xs text-zinc-500">
                    {[item.adicionais.map((a) => a.nome).join(", "), item.observacao]
                      .filter(Boolean)
                      .join(". ")}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-label={`Diminuir ${item.nome}`}
                  className="p-2 disabled:opacity-40"
                  disabled={item.quantidade <= 1}
                  onClick={() => alterarQuantidade(item.idUnico, item.quantidade - 1)}
                >
                  <Minus size={14} />
                </button>
                <span className="w-6 text-center font-bold tabular-nums">{item.quantidade}</span>
                <button
                  type="button"
                  aria-label={`Aumentar ${item.nome}`}
                  className="p-2 disabled:opacity-40"
                  disabled={item.quantidade >= QTD_MAXIMA || (estoque != null && noCarrinho >= estoque)}
                  onClick={() => alterarQuantidade(item.idUnico, item.quantidade + 1)}
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  aria-label={`Remover ${item.nome}`}
                  className="p-2 text-zinc-400"
                  onClick={() => remover(item.idUnico)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            );
          })}
        </section>
      )}

      {!encerrado && itens.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 p-3 bg-white/95 border-t border-red-200 backdrop-blur">
          <div className="mx-auto max-w-2xl flex items-center gap-3">
            <div className="text-sm leading-tight">
              <p className="font-bold">
                {qtdTotal} {qtdTotal === 1 ? "item" : "itens"}
              </p>
              <p className="text-red-700 font-black">
                {moeda(totalNatal(itens))}
              </p>
            </div>
            <Button
              asChild
              className="flex-1 bg-red-700 hover:bg-red-800 text-white"
            >
              <Link to={urlDelivery("/natal/checkout")}>
                Continuar encomenda
              </Link>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function CartaoProdutoNatal({ produto: p }: { produto: ProdutoNatal }) {
  return (
    <Link
      to={urlDelivery(`/natal/item/${p.id}`)}
      className="flex gap-3 w-full bg-white rounded-2xl border border-zinc-200 p-3 text-left transition hover:border-red-300 active:scale-[0.99]"
    >
      <div className="relative h-28 w-28 shrink-0 rounded-xl overflow-hidden bg-red-50">
        {p.imagem_url ? (
          <img src={p.imagem_url} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-red-200">
            <Gift size={28} />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0 flex flex-col">
        <h3 className="font-bold leading-snug text-sm">{p.nome}</h3>
        {p.estoque === 0 ? (
          <span className="self-start rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] font-bold text-white">Esgotado</span>
        ) : p.estoque != null && p.estoque <= 5 ? (
          <span className="text-[11px] font-bold text-red-700">Restam {p.estoque}</span>
        ) : null}
        <TagMedidaProduto
          valor={p.medida_valor}
          unidade={p.medida_unidade}
          tamanho="sm"
          className="mt-1 self-start"
        />
        {p.descricao && (
          <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">{p.descricao}</p>
        )}
        <p className="mt-auto pt-2 font-black text-red-700">{moeda(p.preco)}</p>
      </div>
    </Link>
  );
}
