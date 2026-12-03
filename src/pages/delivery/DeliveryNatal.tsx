import { Gift, Minus, Plus, TreePine } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { TagMedidaProduto } from "../../components/TagMedidaProduto";
import { Button } from "../../components/ui/button";
import {
  agruparPorCategoria,
  encomendasEncerradas,
  proximaRetiradaNatal,
  type CategoriaNatal,
  type HorarioLoja,
  type ProdutoNatal,
} from "../../lib/natal";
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

function mapProduto(row: Record<string, unknown>): ProdutoNatal {
  const rel = (row.produto_adicionais as { adicionais: unknown }[] | null) ?? [];
  const adicionais = rel
    .map((r) => r.adicionais as Record<string, unknown> | null)
    .filter((a): a is Record<string, unknown> => Boolean(a) && a?.disponivel !== false)
    .map((a) => ({
      id: String(a.id),
      nome: String(a.nome ?? ""),
      preco: Number(a.preco) || 0,
    }));
  return {
    id: String(row.id),
    nome: String(row.nome ?? ""),
    descricao: row.descricao ? String(row.descricao) : null,
    imagem_url: row.imagem_url ? String(row.imagem_url) : null,
    preco: Number(row.preco) || 0,
    medida_valor: row.medida_valor == null ? null : Number(row.medida_valor),
    medida_unidade: row.medida_unidade ? String(row.medida_unidade) : null,
    categoria_id: row.natal_categoria_id ? String(row.natal_categoria_id) : null,
    adicionais,
  };
}

export function DeliveryNatal() {
  const [produtos, setProdutos] = useState<ProdutoNatal[]>([]);
  const [categorias, setCategorias] = useState<CategoriaNatal[]>([]);
  const [horarios, setHorarios] = useState<HorarioLoja[]>([]);
  const [config, setConfig] = useState<ConfigNatal | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState(false);
  const [erroHorarios, setErroHorarios] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const itens = useNatalCartStore((s) => s.itens);

  useEffect(() => {
    void (async () => {
      setCarregando(true);
      try {
        const [prodRes, catRes, cfgRes, horRes] = await Promise.all([
          supabase
            .from("produtos")
            .select(
              "id, nome, descricao, imagem_url, preco, medida_valor, medida_unidade, natal_categoria_id, produto_adicionais ( adicionais ( id, nome, preco, disponivel ) )",
            )
            .eq("colecao_evento", "natal")
            .eq("ativo", true)
            .order("ordem")
            .order("nome"),
          supabase.from("natal_categorias").select("id, nome, ordem"),
          supabase
            .from("natal_config")
            .select("ativo, encerra_em, retirada_ate, dias_uteis_prazo")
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
            mapProduto,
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
        ? proximaRetiradaNatal(new Date(), horarios, config.dias_uteis_prazo)
        : null,
    [config, horarios],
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
  const adicionar = useNatalCartStore((s) => s.adicionar);
  const [qtd, setQtd] = useState(1);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [obs, setObs] = useState("");

  const extras = p.adicionais.filter((a) => marcados.includes(a.id));
  const unitario = p.preco + extras.reduce((s, a) => s + a.preco, 0);

  const confirmar = () => {
    adicionar({
      produtoId: p.id,
      nome: p.nome,
      preco: p.preco,
      quantidade: qtd,
      adicionais: extras,
      observacao: obs.trim(),
    });
    toast.success("Adicionado à encomenda");
    setQtd(1);
    setMarcados([]);
    setObs("");
  };

  return (
    <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden p-3 space-y-3">
      <div className="flex gap-3">
        {p.imagem_url ? (
          <img
            src={p.imagem_url}
            alt=""
            className="w-24 h-24 rounded-xl object-cover shrink-0"
          />
        ) : (
          <div className="w-24 h-24 rounded-xl bg-red-50 shrink-0" />
        )}
        <div className="min-w-0">
          <p className="font-bold leading-tight">{p.nome}</p>
          <TagMedidaProduto
            valor={p.medida_valor}
            unidade={p.medida_unidade}
            tamanho="sm"
            className="mt-1"
          />
          {p.descricao && (
            <p className="text-xs text-zinc-500 mt-1 line-clamp-3">
              {p.descricao}
            </p>
          )}
          <p className="text-sm font-black text-red-700 mt-2">
            {moeda(p.preco)}
          </p>
        </div>
      </div>

      {p.adicionais.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {p.adicionais.map((a) => {
            const on = marcados.includes(a.id);
            return (
              <button
                key={a.id}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setMarcados((atual) =>
                    on ? atual.filter((x) => x !== a.id) : [...atual, a.id],
                  )
                }
                className={`px-3 py-1.5 rounded-full text-xs border ${
                  on
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-white border-zinc-200"
                }`}
              >
                {a.nome}
                {a.preco > 0 ? ` +${moeda(a.preco)}` : ""}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2">
        <div className="flex items-center rounded-full border border-zinc-200">
          <button
            type="button"
            aria-label="Diminuir quantidade"
            className="p-2 disabled:opacity-40"
            disabled={qtd <= 1}
            onClick={() => setQtd((q) => Math.max(1, q - 1))}
          >
            <Minus size={16} />
          </button>
          <span className="w-8 text-center text-sm font-bold tabular-nums">
            {qtd}
          </span>
          <button
            type="button"
            aria-label="Aumentar quantidade"
            className="p-2"
            disabled={qtd >= QTD_MAXIMA}
            onClick={() => setQtd((q) => Math.min(QTD_MAXIMA, q + 1))}
          >
            <Plus size={16} />
          </button>
        </div>
        <Button
          className="flex-1 bg-red-700 hover:bg-red-800 text-white"
          onClick={confirmar}
        >
          Adicionar · {moeda(unitario * qtd)}
        </Button>
      </div>
      <input
        type="text"
        value={obs}
        onChange={(e) => setObs(e.target.value)}
        placeholder="Observação (opcional)"
        className="w-full rounded-xl border border-zinc-200 px-3 py-1.5 text-xs"
      />
    </div>
  );
}
