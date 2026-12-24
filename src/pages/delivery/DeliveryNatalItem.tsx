import { Check, Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { GaleriaFotos } from "../../components/GaleriaFotos";
import { useFotosExtras } from "../../hooks/useFotosExtras";
import { listaFotos } from "../../lib/fotosProduto";
import { TagMedidaProduto } from "../../components/TagMedidaProduto";
import { Button } from "../../components/ui/button";
import { rotuloAdicionaisProduto } from "../../lib/adicionaisProduto";
import {
  alternarAdicionalNatal,
  COLUNAS_PRODUTO_NATAL,
  erroAdicionaisNatal,
  mapProdutoNatal,
  natalVisivel,
  type ProdutoNatal,
} from "../../lib/natal";
import { supabase } from "../../lib/supabase";
import { urlDelivery } from "../../lib/urlDelivery";
import { QTD_MAXIMA, useNatalCartStore } from "../../store/useNatalCartStore";

function moeda(valor: number) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

type Carga =
  | { estado: "carregando" }
  | { estado: "erro" }
  | { estado: "pronto"; produto: ProdutoNatal | null; aberto: boolean };

export function DeliveryNatalItem() {
  const { id } = useParams<{ id: string }>();
  const [tentativa, setTentativa] = useState(0);
  const [carga, setCarga] = useState<Carga>({ estado: "carregando" });

  useEffect(() => {
    if (!id) return;
    let ativo = true;
    void (async () => {
      setCarga({ estado: "carregando" });
      const [prodRes, cfgRes] = await Promise.all([
        supabase
          .from("produtos")
          .select(COLUNAS_PRODUTO_NATAL)
          .eq("id", id)
          .eq("colecao_evento", "natal")
          .eq("ativo", true)
          .maybeSingle(),
        supabase.from("natal_config").select("ativo, encerra_em").limit(1).maybeSingle(),
      ]);
      if (!ativo) return;
      if (prodRes.error || cfgRes.error) {
        setCarga({ estado: "erro" });
        return;
      }
      setCarga({
        estado: "pronto",
        produto: prodRes.data
          ? mapProdutoNatal(prodRes.data as unknown as Record<string, unknown>)
          : null,
        aberto: natalVisivel(
          cfgRes.data as { ativo: boolean; encerra_em: string | null } | null,
          new Date(),
        ),
      });
    })();
    return () => {
      ativo = false;
    };
  }, [id, tentativa]);

  if (carga.estado === "carregando") {
    return <p className="text-sm text-zinc-500">Carregando…</p>;
  }
  if (carga.estado === "erro") {
    return (
      <div className="space-y-3 py-10 text-center" role="alert">
        <p className="font-bold">Não foi possível carregar o produto.</p>
        <Button variant="outline" onClick={() => setTentativa((t) => t + 1)}>
          Tentar novamente
        </Button>
      </div>
    );
  }
  if (!carga.produto) {
    return (
      <div className="space-y-3 py-10 text-center">
        <p className="font-bold">Este produto de Natal não está disponível.</p>
        <Button asChild variant="outline">
          <Link to={urlDelivery("/natal")}>Ver o cardápio de Natal</Link>
        </Button>
      </div>
    );
  }
  return <PaginaProduto key={carga.produto.id} produto={carga.produto} aberto={carga.aberto} />;
}

function PaginaProduto({ produto: p, aberto }: { produto: ProdutoNatal; aberto: boolean }) {
  const navigate = useNavigate();
  const adicionar = useNatalCartStore((s) => s.adicionar);
  const [qtd, setQtd] = useState(1);
  const jaNaEncomenda = useNatalCartStore((s) =>
    s.itens.reduce((n, i) => (i.produtoId === p.id ? n + i.quantidade : n), 0),
  );
  // quanto ainda dá para pôr na encomenda; sem controle de estoque vale só o limite do carrinho
  const restante = p.estoque == null ? QTD_MAXIMA : Math.max(0, p.estoque - jaNaEncomenda);
  const maximo = Math.min(QTD_MAXIMA, restante);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [obs, setObs] = useState("");
  const fotosExtras = useFotosExtras(p.id);

  // Vindo de uma lista rolada, o produto abre no topo.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const extras = p.adicionais.filter((a) => marcados.includes(a.id));
  const unitario = p.preco + extras.reduce((s, a) => s + a.preco, 0);

  const confirmar = () => {
    const erro = erroAdicionaisNatal(p, marcados);
    if (erro) {
      toast.error(erro);
      return;
    }
    adicionar({
      produtoId: p.id,
      nome: p.nome,
      preco: p.preco,
      quantidade: qtd,
      adicionais: extras,
      observacao: obs.trim(),
    });
    toast.success("Adicionado à encomenda");
    navigate(urlDelivery("/natal"));
  };

  return (
    <div className="pb-28 -mt-2">
      <GaleriaFotos
        key={p.id}
        fotos={listaFotos(p.imagem_url, fotosExtras)}
        nome={p.nome}
        className="bg-red-50"
      >
        <TagMedidaProduto
          valor={p.medida_valor}
          unidade={p.medida_unidade}
          variante="overlay"
          tamanho="md"
          className="absolute top-3 right-3 z-10"
        />
      </GaleriaFotos>

      <div className="mt-4 space-y-1">
        <h1 className="text-2xl font-black leading-tight">{p.nome}</h1>
        <TagMedidaProduto
          valor={p.medida_valor}
          unidade={p.medida_unidade}
          tamanho="lg"
          className="mt-2"
        />
        {p.descricao && <p className="text-sm text-zinc-500">{p.descricao}</p>}
        <p className="text-xl font-black text-red-700 pt-1">{moeda(p.preco)}</p>
      </div>

      {!aberto && (
        <p className="mt-6 rounded-2xl bg-red-50 p-4 text-sm font-bold text-red-700">
          Encomendas de Natal encerradas
        </p>
      )}

      {aberto && p.adicionais.length > 0 && (
        <section className="mt-6 space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-500">
              Recheios
            </h2>
            <span className="text-xs text-zinc-400">
              (
              {rotuloAdicionaisProduto({
                obrigatorio: p.adicional_obrigatorio,
                maximo: p.adicional_maximo,
              })}
              )
            </span>
            <div className="h-px flex-1 bg-zinc-200" />
          </div>
          <div className="space-y-2">
            {p.adicionais.map((a) => {
              const ativo = marcados.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() =>
                    setMarcados((atual) => alternarAdicionalNatal(atual, a.id, p.adicional_maximo))
                  }
                  className={`w-full flex items-center justify-between gap-3 p-4 rounded-2xl border-2 transition active:scale-[0.99] ${
                    ativo ? "border-red-700 bg-red-50" : "border-zinc-200 bg-white"
                  }`}
                >
                  <span className="flex items-center gap-2 font-semibold text-sm">
                    {ativo && <Check size={16} className="text-red-700 shrink-0" />}
                    {a.nome}
                  </span>
                  <span
                    className={`text-sm font-bold shrink-0 ${ativo ? "text-red-700" : "text-zinc-500"}`}
                  >
                    + {moeda(a.preco)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {aberto && (
        <label className="mt-6 block text-xs font-bold uppercase tracking-widest text-zinc-500">
          Observação (opcional)
          <textarea
            rows={2}
            value={obs}
            onChange={(e) => setObs(e.target.value)}
            className="mt-2 w-full rounded-2xl border border-zinc-200 bg-white p-3 text-sm font-normal normal-case tracking-normal text-zinc-900"
          />
        </label>
      )}

      {aberto && p.estoque != null && p.estoque > 0 && p.estoque <= 5 && (
        <p className="mt-3 text-sm font-bold text-red-700">Restam {p.estoque}.</p>
      )}

      {aberto && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-zinc-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="max-w-3xl mx-auto flex items-center gap-3">
            <div className="flex items-center gap-1 rounded-2xl border border-zinc-200 bg-zinc-50 p-1">
              <button
                type="button"
                className="h-11 w-11 rounded-xl bg-white shadow-sm flex items-center justify-center disabled:opacity-40"
                onClick={() => setQtd((q) => Math.max(1, q - 1))}
                disabled={qtd <= 1}
                aria-label="Diminuir"
              >
                <Minus size={18} />
              </button>
              <span className="font-black w-8 text-center text-base tabular-nums">{qtd}</span>
              <button
                type="button"
                className="h-11 w-11 rounded-xl bg-white shadow-sm flex items-center justify-center disabled:opacity-40"
                onClick={() => setQtd((q) => Math.min(maximo, q + 1))}
                disabled={qtd >= maximo}
                aria-label="Aumentar"
              >
                <Plus size={18} />
              </button>
            </div>
            <Button
              className="h-13 flex-1 rounded-2xl bg-red-700 hover:bg-red-800 text-white font-bold"
              onClick={confirmar}
              disabled={restante <= 0}
            >
              {p.estoque === 0
                ? "Esgotado"
                : restante <= 0
                  ? "Tudo já está na encomenda"
                  : `Adicionar · ${moeda(unitario * qtd)}`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
