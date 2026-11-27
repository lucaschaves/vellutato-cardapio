import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Home,
  Maximize,
  Minimize,
  Monitor,
  Moon,
  Plus,
  Settings,
  ShoppingBag,
  Sparkles,
  Sun,
  Tag,
  Type,
  UserCircle,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { version } from "../../../package.json";
import {
  BannerBlackFriday,
  FaixaBlackFriday,
} from "../../components/BannerBlackFriday";
import { CarrinhoLateral } from "../../components/CarrinhoLateral";
import { InatividadeToten } from "../../components/InatividadeToten";
import { LogoMarca } from "../../components/LogoMarca";
import { ModalConfirmacao } from "../../components/ModalConfirmacao";
import { TagMedidaProduto } from "../../components/TagMedidaProduto";
import { useTelaCheia } from "../../hooks/useTelaCheia";
import { lembrarMesaAnalytics, track } from "../../lib/analytics";
import { formatarDescricaoComQuebras } from "../../lib/descricaoProduto.tsx";
import {
  lerTipoConsumo,
  limparTipoConsumo,
  produtoCompativelComModo,
  rotuloModoConsumo,
  type DisponibilidadeProduto,
  type ModoConsumoItem,
} from "../../lib/disponibilidadeProduto";
import { obterQuantidadeErros } from "../../lib/errorLogger";
import { produtoEstaEsgotado } from "../../lib/estoque";
import {
  buscarDisponibilidadeEncomendaLote,
  type DisponibilidadeEncomenda,
} from "../../lib/encomendaProgramada";
import { buscarStatusLoja, type StatusLoja } from "../../lib/lojaStatus";
import {
  emModoToten,
  lerContextoCardapio,
  limparIdentificacaoCliente,
  marcarModoToten,
  urlBoasVindasCardapio,
} from "../../lib/modoCardapio";
import {
  lerEscalaFonte,
  lerTemaEscuro,
  salvarEscalaFonte,
  salvarTemaEscuro,
  type EscalaFonte,
} from "../../lib/preferenciasExibicao";
import { supabase } from "../../lib/supabase";
import { urlCardapio, urlItemProduto } from "../../lib/urlCardapio";
import { useCartStore } from "../../store/useCartStore";

interface Categoria {
  id: string;
  nome: string;
  icone?: string | null;
  quantidade_produtos?: number;
}

interface Produto {
  id: string;
  nome: string;
  descricao?: string;
  preco: number;
  preco_promocional?: number | null;
  imagem_url: string;
  categoria_id: string;
  ativo: boolean;
  em_promocao: boolean;
  destaque?: boolean;
  ordem?: number | null;
  medida_valor?: number | null;
  medida_unidade?: string | null;
  controlar_estoque?: boolean;
  quantidade_estoque?: number;
  encomenda_programada?: boolean;
  disponibilidade?: DisponibilidadeProduto;
}

/** Categoria virtual no topo do cardápio (não existe em `categorias`). */
const CATEGORIA_DESTAQUES_ID = "__destaques__";
const CATEGORIA_DESTAQUES_NOME = "Especiais";

function ordenarProdutosCategoria(a: Produto, b: Produto) {
  const diff = (a.ordem ?? 0) - (b.ordem ?? 0);
  if (diff !== 0) return diff;
  return a.nome.localeCompare(b.nome, "pt-BR");
}

function ImagemProdutoCard({ src, alt }: { src: string; alt: string }) {
  const [carregada, setCarregada] = useState(false);

  return (
    <>
      {!carregada && (
        <div
          className="absolute inset-0 bg-gray-300 dark:bg-gray-700 animate-pulse"
          aria-hidden
        />
      )}

      <img
        src={src || "/placeholder.jpg"}
        alt={alt}
        loading="lazy"
        onLoad={() => setCarregada(true)}
        onError={() => setCarregada(true)}
        className={`object-cover w-full h-full group-hover:scale-105 transition-all duration-500 ${
          carregada ? "opacity-100" : "opacity-0"
        }`}
      />
    </>
  );
}

function SkeletonCategorias() {
  return (
    <div className="flex gap-2 px-4 pb-1 overflow-hidden">
      {Array.from({ length: 5 }).map((_, indice) => (
        <div
          key={indice}
          className="h-9 w-24 rounded-full bg-gray-200 dark:bg-[#2a2c30] animate-pulse shrink-0"
        />
      ))}
    </div>
  );
}

function SkeletonGridProdutos() {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
      {Array.from({ length: 10 }).map((_, indice) => (
        <div
          key={indice}
          className="bg-white dark:bg-[#242629] border border-gray-200 dark:border-[#3a3c40] rounded-[1.5rem] p-3"
        >
          <div className="aspect-square rounded-[1rem] bg-gray-300 dark:bg-gray-700 animate-pulse mb-3" />
          <div className="h-4 bg-gray-300 dark:bg-gray-700 animate-pulse rounded mb-2 mx-1" />
          <div className="h-3 bg-gray-200 dark:bg-gray-800 animate-pulse rounded w-2/3 mx-1" />
        </div>
      ))}
    </div>
  );
}

export function FeedProdutos() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [dispEncomenda, setDispEncomenda] = useState<
    Record<string, DisponibilidadeEncomenda>
  >({});
  const [categoriaAtiva, setCategoriaAtiva] = useState<string>("all");
  const [carregando, setCarregando] = useState(true);

  const [carrinhoAberto, setCarrinhoAberto] = useState(false);
  const [modalOpcoesAberto, setModalOpcoesAberto] = useState(false);
  const [modalVoltarHomeAberto, setModalVoltarHomeAberto] = useState(false);

  const { telaCheia, alternarTelaCheia } = useTelaCheia();
  const [temaEscuro, setTemaEscuro] = useState(() => lerTemaEscuro());
  const [escalaFonte, setEscalaFonte] = useState<EscalaFonte>(() =>
    lerEscalaFonte(),
  );
  const [modoToten, setModoToten] = useState(() => emModoToten());

  const alternarModoToten = () => {
    const novo = !modoToten;
    marcarModoToten(novo);
    setModoToten(novo);
    if (novo) {
      toast.success(
        "Modo totem ativado. Ao finalizar pedidos, a tela volta ao vídeo inicial.",
      );
    } else {
      toast.success("Modo totem desativado.");
    }
  };

  const navigate = useNavigate();
  const location = useLocation();
  const contextoCardapio = lerContextoCardapio(location.search);
  const ehLayoutMesa = contextoCardapio.tipo === "mesa";
  const naPaginaItem = /\/item\//.test(location.pathname);
  const quantidadeTotalCarrinho = useCartStore((state) =>
    state.obterQuantidadeTotal(),
  );
  const limparCarrinho = useCartStore((state) => state.limparCarrinho);
  const [quantidadeErros, setQuantidadeErros] = useState(() =>
    obterQuantidadeErros(),
  );
  const [statusLoja, setStatusLoja] = useState<StatusLoja | null>(null);

  useEffect(() => {
    lembrarMesaAnalytics(contextoCardapio.mesa);
    track("page_view", {
      props: { path: location.pathname, mesa: contextoCardapio.mesa },
    });
  }, [contextoCardapio.mesa, location.pathname]);

  // Status da loja (horário de funcionamento) — atualiza a cada minuto
  useEffect(() => {
    let ativo = true;
    const consultar = () => {
      void buscarStatusLoja().then((status) => {
        if (ativo) setStatusLoja(status);
      });
    };
    consultar();
    const intervalo = window.setInterval(consultar, 60_000);
    return () => {
      ativo = false;
      window.clearInterval(intervalo);
    };
  }, []);

  useEffect(() => {
    salvarTemaEscuro(temaEscuro);
  }, [temaEscuro]);

  useEffect(() => {
    salvarEscalaFonte(escalaFonte);
  }, [escalaFonte]);

  useEffect(() => {
    if (modalOpcoesAberto) {
      setQuantidadeErros(obterQuantidadeErros());
    }
  }, [modalOpcoesAberto]);

  // Sem escolha comer/levar, volta ao onboarding (preserva ?mesa=)
  useEffect(() => {
    if (!lerTipoConsumo()) {
      navigate(`${urlBoasVindasCardapio()}${location.search}`, {
        replace: true,
      });
    }
  }, [location.search, navigate]);

  useEffect(() => {
    async function carregarCardapio() {
      try {
        setCarregando(true);

        const { data: dataCat, error: errCat } = await supabase
          .from("categorias")
          .select("*")
          .order("ordem");
        if (errCat) throw new Error(errCat.message);

        const { data: dataProd, error: errProd } = await supabase
          .from("produtos")
          .select("*")
          .eq("ativo", true);
        if (errProd) throw new Error(errProd.message);

        const todos = (dataProd || []) as Produto[];
        const idsEncomenda = todos
          .filter((p) => p.encomenda_programada)
          .map((p) => p.id);
        let mapaDisp: Record<string, DisponibilidadeEncomenda> = {};
        if (idsEncomenda.length > 0) {
          try {
            mapaDisp = await buscarDisponibilidadeEncomendaLote(idsEncomenda);
          } catch {
            mapaDisp = {};
          }
        }
        setDispEncomenda(mapaDisp);

        const produtosDoBanco = todos.filter(
          (p) =>
            !(p as { canal_evento?: boolean }).canal_evento &&
            !produtoEstaEsgotado(p, mapaDisp[p.id]),
        );

        const categoriasComItens = (dataCat || [])
          .map((cat) => ({
            ...cat,
            quantidade_produtos: produtosDoBanco.filter(
              (p) => p.categoria_id === cat.id,
            ).length,
          }))
          .filter((cat) => cat.quantidade_produtos > 0);

        setProdutos(produtosDoBanco);
        setCategorias(categoriasComItens);
      } catch (erro: any) {
        console.error(
          "[ERRO DO SISTEMA - CARREGAMENTO DE PRODUTOS]",
          erro.message || erro,
        );
      } finally {
        setCarregando(false);
      }
    }
    carregarCardapio();
  }, []);

  const confirmarVoltarHome = () => {
    limparCarrinho();
    limparIdentificacaoCliente();
    limparTipoConsumo();
    setCarrinhoAberto(false);
    setModalVoltarHomeAberto(false);
    navigate(urlBoasVindasCardapio());
  };

  const tipoConsumo: ModoConsumoItem | null = lerTipoConsumo();

  const produtosFiltrados = tipoConsumo
    ? produtos.filter((p) =>
        produtoCompativelComModo(p.disponibilidade, tipoConsumo),
      )
    : [];

  const produtosDestaque = produtosFiltrados
    .filter((p) => p.destaque)
    .slice()
    .sort(ordenarProdutosCategoria);

  const categoriasBase = categorias
    .map((cat) => ({
      ...cat,
      quantidade_produtos: produtosFiltrados.filter(
        (p) => p.categoria_id === cat.id,
      ).length,
    }))
    .filter((cat) => cat.quantidade_produtos > 0);

  const categoriasFiltradas: Categoria[] =
    produtosDestaque.length > 0
      ? [
          {
            id: CATEGORIA_DESTAQUES_ID,
            nome: CATEGORIA_DESTAQUES_NOME,
            quantidade_produtos: produtosDestaque.length,
          },
          ...categoriasBase,
        ]
      : categoriasBase;

  const renderCardProduto = (
    produto: Produto,
    variante: "normal" | "destaque" = "normal",
  ) => {
    const esgotado = produtoEstaEsgotado(produto, dispEncomenda[produto.id]);
    const ehEncomenda =
      produto.encomenda_programada &&
      dispEncomenda[produto.id]?.modo === "encomenda";
    const temPromocao =
      produto.em_promocao &&
      produto.preco_promocional != null &&
      produto.preco_promocional > 0;
    const precoExibido = temPromocao
      ? (produto.preco_promocional as number)
      : produto.preco;
    const ehDestaque = variante === "destaque";
    const mostrarTagEspecial = Boolean(produto.destaque);

    const esquerdaTags =
      temPromocao && mostrarTagEspecial
        ? "left-[9.5rem]"
        : temPromocao || mostrarTagEspecial
          ? "left-[4.75rem]"
          : "left-2";

    return (
      <motion.article
        key={`${variante}-${produto.id}`}
        onClick={() => navigate(urlItemProduto(produto.id, location.search))}
        className={`bg-white dark:bg-[#242629] shadow-sm rounded-[1.5rem] p-3 flex flex-col h-full cursor-pointer select-none active:scale-[0.98] transition-all group ${
          esgotado ? "opacity-75" : ""
        } ${
          ehDestaque
            ? "border-2 border-amber-400/80 dark:border-amber-500/50"
            : "border border-gray-200 dark:border-[#3a3c40]"
        }`}
      >
        <motion.div
          layoutId={
            ehDestaque
              ? `produto-destaque-midia-${produto.id}`
              : `produto-midia-${produto.id}`
          }
          className={`w-full mb-3 mt-1 rounded-[1rem] overflow-hidden bg-gray-100 dark:bg-[#181a1b] relative ${
            ehDestaque ? "aspect-[3/2] sm:aspect-[5/4]" : "aspect-square"
          }`}
        >
          {temPromocao && !esgotado && (
            <div className="absolute top-2 left-2 z-20 bg-[#6b1d2a] text-white text-[0.6875rem] font-black uppercase tracking-wider px-2.5 py-1 rounded-md flex items-center gap-1 shadow-md">
              <Tag size={10} strokeWidth={3} />
              PROMO
            </div>
          )}

          {mostrarTagEspecial && !esgotado && (
            <div
              className={`absolute top-2 z-20 bg-amber-500 text-white text-[0.6875rem] font-black uppercase tracking-wider px-2.5 py-1 rounded-md flex items-center gap-1 shadow-md ${
                temPromocao ? "left-[4.75rem]" : "left-2"
              }`}
            >
              <Sparkles size={10} strokeWidth={3} />
              Especial
            </div>
          )}

          {!esgotado && (
            <TagMedidaProduto
              valor={produto.medida_valor}
              unidade={produto.medida_unidade}
              variante="overlay"
              tamanho="sm"
              className={`absolute top-2 z-20 ${esquerdaTags}`}
            />
          )}

          {esgotado && (
            <div className="absolute inset-0 z-30 bg-black/50 flex items-center justify-center">
              <span className="bg-gray-900 text-white text-xs font-black uppercase tracking-wider px-3 py-1.5 rounded-lg">
                Esgotado
              </span>
            </div>
          )}

          {!esgotado && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                navigate(urlItemProduto(produto.id, location.search));
              }}
              className={`absolute top-2 right-2 z-20 p-2 rounded-full text-white shadow-md active:scale-90 transition-all ${
                ehDestaque
                  ? "bg-amber-500 hover:bg-amber-600"
                  : "bg-[#6b1d2a] hover:bg-[#541622]"
              }`}
              aria-label="Adicionar item"
            >
              <Plus size={18} strokeWidth={3} />
            </button>
          )}

          <ImagemProdutoCard src={produto.imagem_url} alt={produto.nome} />
        </motion.div>

        <div className="flex-1 flex flex-col px-1.5 pb-1.5">
          <h3
            className={`font-extrabold text-gray-950 dark:text-white mb-1.5 line-clamp-3 leading-snug ${
              ehDestaque ? "text-sm sm:text-base md:text-lg" : "text-sm md:text-base"
            }`}
          >
            {produto.nome}
          </h3>
          {ehEncomenda && !esgotado && (
            <span className="text-[0.65rem] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400 mb-1">
              Sob encomenda
            </span>
          )}
          <TagMedidaProduto
            valor={produto.medida_valor}
            unidade={produto.medida_unidade}
            tamanho="sm"
            className="mb-1.5 self-start"
          />

          <p
            className={`font-extrabold text-[#6b1d2a] leading-snug ${
              ehDestaque ? "text-sm sm:text-base md:text-lg" : "text-sm md:text-base"
            }`}
          >
            {esgotado ? (
              <span className="text-gray-500 dark:text-gray-400 font-medium">
                Indisponível no momento.
              </span>
            ) : (
              <>
                R$ {precoExibido.toFixed(2)}
                {temPromocao && (
                  <span className="ml-1.5 text-xs font-medium text-gray-500 dark:text-gray-400 line-through">
                    R$ {produto.preco.toFixed(2)}
                  </span>
                )}
              </>
            )}
          </p>

          <p
            className={`mt-1 text-gray-700 dark:text-gray-200 leading-snug font-medium whitespace-pre-line ${
              ehDestaque
                ? "line-clamp-2 text-sm"
                : "hidden md:block line-clamp-2 text-xs md:text-sm"
            }`}
          >
            {esgotado
              ? "Indisponível no momento."
              : formatarDescricaoComQuebras(produto.descricao) ||
                "Toque para personalizar e ver detalhes."}
          </p>
        </div>
      </motion.article>
    );
  };

  const produtosPorCategoria = categoriasFiltradas
    .map((categoria) => ({
      categoria,
      produtos:
        categoria.id === CATEGORIA_DESTAQUES_ID
          ? produtosDestaque
          : produtosFiltrados
              .filter((p) => p.categoria_id === categoria.id)
              .slice()
              .sort(ordenarProdutosCategoria),
    }))
    .filter((grupo) => grupo.produtos.length > 0);

  const produtosExibidos =
    categoriaAtiva === "all"
      ? produtosFiltrados.slice().sort(ordenarProdutosCategoria)
      : categoriaAtiva === CATEGORIA_DESTAQUES_ID
        ? produtosDestaque
        : produtosFiltrados
            .filter((p) => p.categoria_id === categoriaAtiva)
            .slice()
            .sort(ordenarProdutosCategoria);

  const ehAbaDestaques = categoriaAtiva === CATEGORIA_DESTAQUES_ID;

  if (ehLayoutMesa && naPaginaItem) {
    return <Outlet />;
  }

  return (
    <div
      className={`min-h-screen font-sans transition-colors duration-300 selection:bg-[#6b1d2a]/30 ${
        ehLayoutMesa
          ? "bg-[#f4f4f5] text-zinc-900 pb-32"
          : "bg-gray-100 dark:bg-[#121212] text-gray-950 dark:text-gray-100 pb-32"
      }`}
    >
      <BannerBlackFriday />
      {/* Header Fixo */}
      <header
        className={`sticky top-0 z-30 border-b shadow-sm pb-4 pt-4 transition-colors duration-300 ${
          ehLayoutMesa
            ? "bg-white border-zinc-200"
            : "bg-white dark:bg-[#181a1b] border-gray-200 dark:border-[#2a2c30]"
        }`}
      >
        {!ehLayoutMesa && (
        <div className="px-5 flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            {!modoToten && (
              <button
                onClick={() => navigate(urlCardapio("perfil", location.search))}
                className="p-2.5 bg-gray-100 dark:bg-[#2a2c30] rounded-full text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white active:scale-95 transition-transform"
                aria-label="Minha conta"
              >
                <UserCircle size={20} />
              </button>
            )}

            <button
              onClick={() => setModalOpcoesAberto(true)}
              className="p-2.5 bg-gray-100 dark:bg-[#2a2c30] rounded-full text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white active:scale-95 transition-transform"
              aria-label="Abrir opções de exibição"
            >
              <Settings size={20} />
            </button>

            {!contextoCardapio.sessaoPersistente && modoToten && (
              <button
                onClick={() => setModalVoltarHomeAberto(true)}
                className="p-2.5 bg-gray-100 dark:bg-[#2a2c30] rounded-full text-gray-600 dark:text-gray-300 hover:text-[#6b1d2a] active:scale-95 transition-transform"
                aria-label="Limpar tudo e voltar ao início"
                title="Voltar ao início"
              >
                <Home size={20} />
              </button>
            )}
          </div>

          <div className="flex-1 text-center min-w-0 px-2 flex flex-col items-center">
            <LogoMarca size={36} className="mb-0.5" />
            <p className="text-[0.6875rem] font-bold uppercase tracking-wider text-[#6b1d2a]">
              {[
                "Cardápio",
                tipoConsumo ? rotuloModoConsumo(tipoConsumo) : null,
                contextoCardapio.tipo === "mesa"
                  ? contextoCardapio.rotuloDestino
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          <button
            onClick={() => setCarrinhoAberto(true)}
            className={`relative rounded-full active:scale-95 transition-all duration-300 ${
              quantidadeTotalCarrinho > 0
                ? "p-4 bg-[#6b1d2a] text-white shadow-lg shadow-[#6b1d2a]/35 scale-110"
                : "p-3 bg-gray-100 dark:bg-[#2a2c30] text-gray-900 dark:text-white"
            }`}
            aria-label={
              quantidadeTotalCarrinho > 0
                ? `Abrir carrinho com ${quantidadeTotalCarrinho} itens`
                : "Abrir carrinho"
            }
          >
            {quantidadeTotalCarrinho > 0 && (
              <span className="absolute inset-0 rounded-full bg-[#6b1d2a] animate-ping opacity-25" />
            )}
            <ShoppingBag
              size={quantidadeTotalCarrinho > 0 ? 28 : 24}
              className="relative z-10"
            />
            {quantidadeTotalCarrinho > 0 && (
              <span className="absolute -top-1.5 -right-1.5 z-20 bg-white text-[#6b1d2a] text-xs font-black min-w-6 h-6 px-1 flex items-center justify-center rounded-full shadow-md border-2 border-[#6b1d2a]">
                {quantidadeTotalCarrinho > 99 ? "99+" : quantidadeTotalCarrinho}
              </span>
            )}
          </button>
        </div>
        )}

        {/* Abas de Navegação */}
        <nav className="flex overflow-x-auto hide-scrollbar gap-2 max-lg:landscape:gap-1.5 px-4 max-lg:landscape:px-3 pb-1 max-w-full snap-x snap-mandatory">
          {carregando ? (
            <SkeletonCategorias />
          ) : (
            <>
              <button
                onClick={() => setCategoriaAtiva("all")}
                className={`shrink-0 snap-start inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors lg:landscape:hidden max-lg:landscape:px-2.5 max-lg:landscape:py-1.5 max-lg:landscape:text-[0.6875rem] max-lg:landscape:gap-1 ${
                  categoriaAtiva === "all"
                    ? "bg-gray-950 border-gray-950 text-white dark:bg-[#323438] dark:border-[#5a5c60]"
                    : "bg-white border-gray-300 text-gray-900 dark:bg-[#222426] dark:border-[#3a3c40] dark:text-gray-100"
                }`}
              >
                Todos
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[0.625rem] font-black max-lg:landscape:px-1 max-lg:landscape:py-0 ${
                    categoriaAtiva === "all"
                      ? "bg-white/20 text-white"
                      : "bg-gray-100 dark:bg-[#2a2c30] text-gray-700 dark:text-gray-200"
                  }`}
                >
                  {produtosFiltrados.length}
                </span>
              </button>

              {categoriasFiltradas.map((cat) => {
                const ehDestaques = cat.id === CATEGORIA_DESTAQUES_ID;
                const ativa = categoriaAtiva === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setCategoriaAtiva(cat.id)}
                    className={`shrink-0 snap-start inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors lg:landscape:hidden max-lg:landscape:px-2.5 max-lg:landscape:py-1.5 max-lg:landscape:text-[0.6875rem] max-lg:landscape:gap-1 ${
                      ativa
                        ? ehDestaques
                          ? "bg-amber-500 border-amber-500 text-white"
                          : "bg-gray-950 border-gray-950 text-white dark:bg-[#323438] dark:border-[#5a5c60]"
                        : ehDestaques
                          ? "bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-200"
                          : "bg-white border-gray-300 text-gray-900 dark:bg-[#222426] dark:border-[#3a3c40] dark:text-gray-100"
                    }`}
                  >
                    {ehDestaques ? (
                      <Sparkles size={12} strokeWidth={2.5} />
                    ) : (
                      cat.icone && <span>{cat.icone}</span>
                    )}
                    {cat.nome}
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[0.625rem] font-black max-lg:landscape:px-1 max-lg:landscape:py-0 ${
                        ativa
                          ? "bg-white/20 text-white"
                          : ehDestaques
                            ? "bg-amber-200/80 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100"
                            : "bg-gray-100 dark:bg-[#2a2c30] text-gray-700 dark:text-gray-200"
                      }`}
                    >
                      {cat.quantidade_produtos}
                    </span>
                  </button>
                );
              })}

              <button
                onClick={() => setCategoriaAtiva("all")}
                className={`hidden lg:landscape:flex shrink-0 snap-start flex-col items-start px-5 py-2.5 rounded-2xl min-w-[6.25rem] transition-colors border ${
                  categoriaAtiva === "all"
                    ? "bg-gray-950 border-gray-950 text-white dark:bg-[#323438] dark:border-[#5a5c60]"
                    : "bg-white border-gray-300 text-gray-900 dark:bg-[#222426] dark:border-[#3a3c40] dark:text-gray-100 hover:border-[#6b1d2a]/40"
                }`}
              >
                <span className="text-sm font-bold">Todos</span>
                <span
                  className={`text-xs font-semibold ${categoriaAtiva === "all" ? "text-gray-200" : "text-gray-600 dark:text-gray-300"}`}
                >
                  {produtosFiltrados.length} Itens
                </span>
              </button>

              {categoriasFiltradas.map((cat) => {
                const ehDestaques = cat.id === CATEGORIA_DESTAQUES_ID;
                const ativa = categoriaAtiva === cat.id;
                return (
                  <button
                    key={`desktop-${cat.id}`}
                    onClick={() => setCategoriaAtiva(cat.id)}
                    className={`hidden lg:landscape:flex shrink-0 snap-start flex-col items-start px-5 py-2.5 rounded-2xl min-w-[7.5rem] transition-colors border ${
                      ativa
                        ? ehDestaques
                          ? "bg-amber-500 border-amber-500 text-white"
                          : "bg-gray-950 border-gray-950 text-white dark:bg-[#323438] dark:border-[#5a5c60]"
                        : ehDestaques
                          ? "bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-200"
                          : "bg-white border-gray-300 text-gray-900 dark:bg-[#222426] dark:border-[#3a3c40] dark:text-gray-100 hover:border-[#6b1d2a]/40"
                    }`}
                  >
                    <span className="text-sm font-bold whitespace-nowrap inline-flex items-center gap-1.5">
                      {ehDestaques ? (
                        <Sparkles size={14} strokeWidth={2.5} />
                      ) : (
                        cat.icone && <span>{cat.icone}</span>
                      )}
                      {cat.nome}
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        ativa
                          ? "text-white/80"
                          : ehDestaques
                            ? "text-amber-800/80 dark:text-amber-200/80"
                            : "text-gray-600 dark:text-gray-300"
                      }`}
                    >
                      {cat.quantidade_produtos} Itens
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </nav>
      </header>

      {statusLoja && !statusLoja.aberta && (
        <div className="sticky top-0 z-20 bg-cookie-primary text-white text-center text-sm font-bold px-5 py-2.5">
          Estamos fechados no momento.
          {statusLoja.motivo ? ` ${statusLoja.motivo}` : ""} Você pode ver o
          cardápio, mas não é possível enviar pedidos agora.
        </div>
      )}

      <FaixaBlackFriday />

      {/* Grid de Produtos */}
      <main className="max-w-6xl mx-auto mt-6 px-5">
        {carregando ? (
          <SkeletonGridProdutos />
        ) : categoriaAtiva === "all" ? (
          <div className="space-y-10">
            {produtosPorCategoria.map(
              ({ categoria, produtos: itens }, indice) => {
                const ehDestaques = categoria.id === CATEGORIA_DESTAQUES_ID;
                return (
                  <section
                    key={categoria.id}
                    id={`categoria-${categoria.id}`}
                    className={`scroll-mt-36 ${
                      indice > 0
                        ? "pt-2 border-t-2 border-gray-200 dark:border-[#2f3135]"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 mb-5 px-1">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-1.5 h-8 rounded-full shrink-0 ${
                            ehDestaques ? "bg-amber-500" : "bg-[#6b1d2a]"
                          }`}
                        />
                        <div className="min-w-0">
                          <h2 className="text-lg md:text-xl font-black text-gray-950 dark:text-white truncate inline-flex items-center gap-2">
                            {ehDestaques && (
                              <Sparkles
                                size={20}
                                className="text-amber-500 shrink-0"
                              />
                            )}
                            {categoria.nome}
                          </h2>
                          {ehDestaques && (
                            <p className="text-xs md:text-sm text-amber-800/80 dark:text-amber-200/70 font-medium mt-0.5">
                              Seleção da casa
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-xs md:text-sm font-bold px-3 py-1.5 rounded-full border ${
                          ehDestaques
                            ? "text-amber-900 dark:text-amber-100 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800"
                            : "text-gray-700 dark:text-gray-200 bg-white dark:bg-[#242629] border-gray-200 dark:border-[#3a3c40]"
                        }`}
                      >
                        {itens.length} {itens.length === 1 ? "item" : "itens"}
                      </span>
                    </div>

                    <div
                      className={
                        ehDestaques
                          ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                          : "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4"
                      }
                    >
                      {itens.map((produto) =>
                        renderCardProduto(
                          produto,
                          ehDestaques ? "destaque" : "normal",
                        ),
                      )}
                    </div>
                  </section>
                );
              },
            )}
          </div>
        ) : (
          <div
            className={
              ehAbaDestaques
                ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                : "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4"
            }
          >
            {produtosExibidos.map((produto) =>
              renderCardProduto(
                produto,
                ehAbaDestaques ? "destaque" : "normal",
              ),
            )}
          </div>
        )}
      </main>

      {/* Modal de Opções */}
      <AnimatePresence>
        {modalOpcoesAberto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-[#242629] w-full max-w-sm rounded-[2rem] p-6 shadow-2xl border border-gray-200 dark:border-[#323438]"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  Opções -{" "}
                  <span className="text-sm text-gray-500 dark:text-gray-400">
                    {version}
                  </span>
                </h2>
                <button
                  onClick={() => setModalOpcoesAberto(false)}
                  className="p-2 bg-gray-100 dark:bg-[#181a1b] rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 text-gray-700 dark:text-gray-300">
                    {temaEscuro ? <Moon size={20} /> : <Sun size={20} />}
                    <span className="font-medium">Tema Visual</span>
                  </div>
                  <button
                    onClick={() => setTemaEscuro(!temaEscuro)}
                    className="px-4 py-2 bg-gray-100 dark:bg-[#181a1b] rounded-xl text-sm font-bold text-gray-900 dark:text-white active:scale-95 transition-transform"
                  >
                    {temaEscuro ? "Escuro" : "Claro"}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 text-gray-700 dark:text-gray-300">
                    {telaCheia ? (
                      <Minimize size={20} />
                    ) : (
                      <Maximize size={20} />
                    )}
                    <span className="font-medium">Tela Cheia</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void alternarTelaCheia()}
                    className="px-4 py-2 bg-gray-100 dark:bg-[#181a1b] rounded-xl text-sm font-bold text-gray-900 dark:text-white active:scale-95 transition-transform"
                  >
                    {telaCheia ? "Sair" : "Ativar"}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 text-gray-700 dark:text-gray-300">
                    <Monitor size={20} />
                    <div>
                      <span className="font-medium block">Modo Totem</span>
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        Vídeo inicial e limpeza a cada pedido
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={alternarModoToten}
                    className={`px-4 py-2 rounded-xl text-sm font-bold active:scale-95 transition-transform ${
                      modoToten
                        ? "bg-[#6b1d2a] text-white"
                        : "bg-gray-100 dark:bg-[#181a1b] text-gray-900 dark:text-white"
                    }`}
                  >
                    {modoToten ? "Ativo" : "Desativado"}
                  </button>
                </div>

                <div className="pt-2 border-t border-gray-100 dark:border-[#323438]">
                  <div className="flex items-center gap-3 text-gray-700 dark:text-gray-300 mb-4">
                    <Type size={20} />
                    <span className="font-medium">Tamanho da Fonte</span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setEscalaFonte(100)}
                      className={`flex-1 py-2 rounded-xl text-sm font-bold transition-colors border ${escalaFonte === 100 ? "bg-[#6b1d2a] text-white border-[#6b1d2a]" : "bg-gray-100 dark:bg-[#181a1b] text-gray-600 dark:text-gray-400 border-transparent"}`}
                    >
                      Padrão
                    </button>
                    <button
                      onClick={() => setEscalaFonte(110)}
                      className={`flex-1 py-2 rounded-xl text-base font-bold transition-colors border ${escalaFonte === 110 ? "bg-[#6b1d2a] text-white border-[#6b1d2a]" : "bg-gray-100 dark:bg-[#181a1b] text-gray-600 dark:text-gray-400 border-transparent"}`}
                    >
                      Média
                    </button>
                    <button
                      onClick={() => setEscalaFonte(120)}
                      className={`flex-1 py-2 rounded-xl text-lg font-bold transition-colors border ${escalaFonte === 120 ? "bg-[#6b1d2a] text-white border-[#6b1d2a]" : "bg-gray-100 dark:bg-[#181a1b] text-gray-600 dark:text-gray-400 border-transparent"}`}
                    >
                      Grande
                    </button>
                  </div>
                </div>

                <div className="pt-2 border-t border-gray-100 dark:border-[#323438]">
                  <button
                    type="button"
                    onClick={() => {
                      setModalOpcoesAberto(false);
                      navigate(urlCardapio("/erros", location.search));
                    }}
                    className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 dark:bg-[#181a1b] hover:bg-gray-100 dark:hover:bg-[#2a2c30] transition-colors"
                  >
                    <div className="flex items-center gap-3 text-gray-700 dark:text-gray-300">
                      <AlertTriangle size={20} className="text-amber-500" />
                      <span className="font-medium">Registro de Erros</span>
                    </div>
                    {quantidadeErros > 0 && (
                      <span className="bg-amber-500 text-white text-xs font-bold min-w-6 h-6 px-1.5 flex items-center justify-center rounded-full">
                        {quantidadeErros > 99 ? "99+" : quantidadeErros}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <Outlet />

      {!ehLayoutMesa && (
        <CarrinhoLateral
          aberto={carrinhoAberto}
          aoFechar={() => setCarrinhoAberto(false)}
          mesa={contextoCardapio.mesa}
          rotuloDestino={contextoCardapio.rotuloDestino}
        />
      )}

      <ModalConfirmacao
        aberto={modalVoltarHomeAberto}
        titulo="Voltar ao início?"
        mensagem="O carrinho e os dados do cliente serão limpos. Deseja encerrar este pedido e voltar para a tela inicial?"
        textoConfirmar="Sim, limpar e voltar"
        textoCancelar="Continuar pedido"
        aoConfirmar={confirmarVoltarHome}
        aoCancelar={() => setModalVoltarHomeAberto(false)}
      />

      {!ehLayoutMesa && <InatividadeToten />}
    </div>
  );
}
