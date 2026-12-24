import { motion } from "framer-motion";
import {
  AlertCircle,
  Film,
  Image as ImageIcon,
  Save,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { AdminPageShell } from "../../components/AdminPageShell";
import { GradeRegrasEncomenda } from "../../components/admin/GradeRegrasEncomenda";
import { Button } from "../../components/ui/button";
import { supabase } from "../../lib/supabase";
import { ifoodSyncProdutoSilencioso } from "../../lib/ifoodAdmin";
import {
  isUnidadeMedida,
  LABELS_UNIDADE_MEDIDA,
  UNIDADES_MEDIDA,
  type UnidadeMedidaProduto,
} from "../../lib/produtoMedida";
import { medidaParaPayload, mostrarCampoMedida } from "../../lib/natalAdmin";
import {
  buscarEstoqueProntoHoje,
  buscarRegrasEncomendaProduto,
  buscarRegrasTemplate,
  limparRegrasEncomendaProduto,
  listarTemplatesEncomenda,
  montarGradeRegras,
  salvarEstoqueProntoHoje,
  salvarRegrasEncomendaProduto,
  templateIdEfetivo,
  TEMPLATE_ENCOMENDA_PADRAO_ID,
  type RegraEncomendaDiaEditavel,
  type TemplateEncomenda,
} from "../../lib/encomendaProgramada";
import { CamposFotosExtras } from "../../components/admin/CamposFotosExtras";
import { fotosExtrasParaPayload, listaFotos } from "../../lib/fotosProduto";
import {
  CamposProdutoEvento,
  FORM_EVENTO_VAZIO,
  formEventoDeProduto,
  formEventoParaPayload,
  type FormEventoProduto,
} from "../../components/admin/CamposProdutoEvento";

interface Categoria {
  id: string;
  nome: string;
}

function PreviewRegrasTemplate({ templateId }: { templateId: string }) {
  const [regras, setRegras] = useState<RegraEncomendaDiaEditavel[]>(
    montarGradeRegras(),
  );
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let ativo = true;
    void buscarRegrasTemplate(templateIdEfetivo(templateId))
      .then((db) => {
        if (ativo) setRegras(montarGradeRegras(db));
      })
      .catch(() => {
        if (ativo) setRegras(montarGradeRegras());
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [templateId]);

  if (carregando) {
    return (
      <p className="text-xs text-gray-500 animate-pulse">Carregando regras…</p>
    );
  }

  return (
    <div className="space-y-2 opacity-90">
      <p className="text-xs text-gray-500">Regras do template selecionado:</p>
      <GradeRegrasEncomenda
        regras={regras}
        onChange={() => {}}
        somenteLeitura
      />
    </div>
  );
}

export function GerenciamentoCatalogo() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const produtoEditandoId = searchParams.get("editar");

  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [categoriasNatal, setCategoriasNatal] = useState<
    Array<{ id: string; nome: string }>
  >([]);
  const [salvando, setSalvando] = useState(false);
  const [carregandoProduto, setCarregandoProduto] = useState(false);

  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [preco, setPreco] = useState("");
  const [precoDelivery, setPrecoDelivery] = useState("");
  const [precoIfood, setPrecoIfood] = useState("");
  const [precoPromocional, setPrecoPromocional] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [controlarEstoque, setControlarEstoque] = useState(true);
  const [quantidadeEstoque, setQuantidadeEstoque] = useState("0");
  const [emPromocao, setEmPromocao] = useState(false);
  const [destaque, setDestaque] = useState(false);
  const [ativo, setAtivo] = useState(true);
  const [tipo, setTipo] = useState<"simples" | "combo">("simples");
  const [fichaProdutoId, setFichaProdutoId] = useState("");
  const [fichaEmbViagem, setFichaEmbViagem] = useState("");
  const [fichaEmbDelivery, setFichaEmbDelivery] = useState("");
  const [fichaEmbLevar, setFichaEmbLevar] = useState("");
  const [fichasProduto, setFichasProduto] = useState<
    Array<{ id: string; nome: string; status: string; custo_calculado: number | null }>
  >([]);
  const [fichasEmb, setFichasEmb] = useState<
    Array<{ id: string; nome: string; status: string; custo_calculado: number | null }>
  >([]);
  const [disponibilidade, setDisponibilidade] = useState<
    "loja" | "levar" | "ambos"
  >("ambos");
  const [medidaValor, setMedidaValor] = useState("");
  const [medidaUnidade, setMedidaUnidade] = useState<UnidadeMedidaProduto | "">(
    "",
  );
  const [encomendaProgramada, setEncomendaProgramada] = useState(false);
  const [evento, setEvento] = useState<FormEventoProduto>(FORM_EVENTO_VAZIO);
  // Produto editado é de Natal no banco: só então o payload mexe nas colunas de Natal.
  const [eraNatal, setEraNatal] = useState(false);
  const [encomendaTemplateId, setEncomendaTemplateId] = useState("");
  const [estoqueProntoHoje, setEstoqueProntoHoje] = useState("0");
  const [personalizarRegrasProduto, setPersonalizarRegrasProduto] =
    useState(false);
  const [regrasProduto, setRegrasProduto] = useState<RegraEncomendaDiaEditavel[]>(
    montarGradeRegras(),
  );
  const [templatesEncomenda, setTemplatesEncomenda] = useState<
    TemplateEncomenda[]
  >([]);

  const [imagemFila, setImagemFila] = useState<File | null>(null);
  const [videoFila, setVideoFila] = useState<File | null>(null);
  const [imagemUrlAtual, setImagemUrlAtual] = useState<string | null>(null);
  // Fotos extras: o que veio do banco, o que fica e o que será enviado.
  const [fotosExtrasOriginais, setFotosExtrasOriginais] = useState<string[]>([]);
  const [fotosExtras, setFotosExtras] = useState<string[]>([]);
  const [fotosExtrasFila, setFotosExtrasFila] = useState<File[]>([]);
  const [videoUrlAtual, setVideoUrlAtual] = useState<string | null>(null);

  const modoEdicao = Boolean(produtoEditandoId);

  useEffect(() => {
    async function carregarCategorias() {
      const { data, error } = await supabase
        .from("categorias")
        .select("id, nome")
        .order("ordem");
      if (error) {
        console.error(
          "[ERRO - CATÁLOGO] Falha ao carregar categorias:",
          error.message,
        );
      } else {
        setCategorias(data || []);
        if (!produtoEditandoId && data && data.length > 0) {
          setCategoriaId(data[0].id);
        }
      }
    }
    carregarCategorias();
  }, [produtoEditandoId]);

  useEffect(() => {
    async function carregarCategoriasNatal() {
      const { data, error } = await supabase
        .from("natal_categorias")
        .select("id, nome")
        .order("ordem");
      if (error) {
        // Tabela ainda não criada (site publicado antes da migration): segue sem categorias, sem alarde.
        const tabelaAusente =
          error.code === "42P01" ||
          error.code === "PGRST205" ||
          /natal_categorias/i.test(error.message);
        console.error(
          "[ERRO - CATÁLOGO] Falha ao carregar categorias de Natal:",
          error.message,
        );
        if (!tabelaAusente) {
          toast.error("Não foi possível carregar as categorias de Natal.");
        }
      } else {
        setCategoriasNatal(data || []);
      }
    }
    void carregarCategoriasNatal();
  }, []);

  // Produtos de Natal usam a categoria "natal" do cardápio (categoria_id é
  // NOT NULL); cria a linha se o seed ainda não existir.
  const obterCategoriaNatalId = async (): Promise<string> => {
    const { data: existente, error } = await supabase
      .from("categorias")
      .select("id")
      .eq("slug", "natal")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (existente?.id) return existente.id;

    const { data: ultima } = await supabase
      .from("categorias")
      .select("ordem")
      .order("ordem", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data: criada, error: erroInsert } = await supabase
      .from("categorias")
      .insert({
        nome: "Natal",
        slug: "natal",
        ordem: typeof ultima?.ordem === "number" ? ultima.ordem + 1 : 1,
        black_friday: false,
      })
      .select("id")
      .single();
    if (erroInsert) throw new Error(erroInsert.message);
    return criada.id;
  };

  useEffect(() => {
    async function carregarFichas() {
      const { data } = await supabase
        .from("fichas_tecnicas")
        .select("id, nome, tipo, escopo, status, custo_calculado")
        .neq("status", "arquivada")
        .order("nome");
      const rows = (data ?? []) as Array<{
        id: string;
        nome: string;
        tipo: string;
        escopo: string | null;
        status: string;
        custo_calculado: number | null;
      }>;
      setFichasProduto(rows.filter((r) => r.tipo === "produto"));
      setFichasEmb(
        rows.filter((r) => r.tipo === "embalagem" && r.escopo === "item"),
      );
    }
    void carregarFichas();
  }, []);

  useEffect(() => {
    void listarTemplatesEncomenda()
      .then(setTemplatesEncomenda)
      .catch(() => setTemplatesEncomenda([]));
  }, []);

  useEffect(() => {
    if (!produtoEditandoId) {
      limparFormulario(false);
      return;
    }

    async function carregarProduto() {
      try {
        setCarregandoProduto(true);
        const { data, error } = await supabase
          .from("produtos")
          .select("*")
          .eq("id", produtoEditandoId)
          .single();

        if (error) throw error;
        if (!data) throw new Error("Produto não encontrado.");

        setNome(data.nome);
        setDescricao(data.descricao || "");
        setPreco(String(data.preco));
        setPrecoDelivery(
          data.preco_delivery != null
            ? String(data.preco_delivery)
            : String(data.preco),
        );
        setPrecoIfood(
          data.preco_ifood != null
            ? String(data.preco_ifood)
            : String(data.preco),
        );
        setPrecoPromocional(
          data.preco_promocional != null ? String(data.preco_promocional) : "",
        );
        setCategoriaId(data.categoria_id);
        setControlarEstoque(
          Boolean(data.encomenda_programada) || Boolean(data.controlar_estoque),
        );
        setQuantidadeEstoque(String(data.quantidade_estoque ?? 0));
        setEmPromocao(data.em_promocao);
        setDestaque(Boolean(data.destaque));
        setAtivo(data.ativo);
        setTipo(data.tipo === "combo" ? "combo" : "simples");
        setDisponibilidade(
          data.disponibilidade === "loja" || data.disponibilidade === "levar"
            ? data.disponibilidade
            : "ambos",
        );
        setMedidaValor(
          data.medida_valor != null ? String(data.medida_valor) : "",
        );
        setMedidaUnidade(
          isUnidadeMedida(data.medida_unidade) ? data.medida_unidade : "",
        );
        setImagemUrlAtual(data.imagem_url);
        const extras = listaFotos(null, (data as { fotos_extras?: unknown }).fotos_extras);
        setFotosExtrasOriginais(extras);
        setFotosExtras(extras);
        setFotosExtrasFila([]);
        setVideoUrlAtual(data.video_url);
        setImagemFila(null);
        setVideoFila(null);
        setFichaProdutoId(data.ficha_produto_id ?? "");
        setFichaEmbViagem(data.ficha_embalagem_viagem_id ?? "");
        setFichaEmbDelivery(data.ficha_embalagem_delivery_id ?? "");
        setFichaEmbLevar(data.ficha_embalagem_levar_rapido_id ?? "");
        setEncomendaProgramada(Boolean(data.encomenda_programada));
        setEvento(formEventoDeProduto(data));
        setEraNatal(
          (data as { colecao_evento?: string | null }).colecao_evento === "natal",
        );
        setEncomendaTemplateId(
          data.encomenda_template_id ?? TEMPLATE_ENCOMENDA_PADRAO_ID,
        );
        if (data.encomenda_programada && produtoEditandoId) {
          const [qtd, regrasDb] = await Promise.all([
            buscarEstoqueProntoHoje(produtoEditandoId),
            buscarRegrasEncomendaProduto(produtoEditandoId),
          ]);
          setEstoqueProntoHoje(String(qtd));
          setPersonalizarRegrasProduto(regrasDb.length > 0);
          setRegrasProduto(montarGradeRegras(regrasDb));
        } else {
          setEstoqueProntoHoje("0");
          setPersonalizarRegrasProduto(false);
          setRegrasProduto(montarGradeRegras());
        }
      } catch (erro: unknown) {
        const mensagem = erro instanceof Error ? erro.message : String(erro);
        console.error("[ERRO - CATÁLOGO] Falha ao carregar produto:", mensagem);
        toast.error("Não foi possível carregar o produto para edição.");
        setSearchParams({});
      } finally {
        setCarregandoProduto(false);
      }
    }

    carregarProduto();
  }, [produtoEditandoId, setSearchParams]);

  const limparFormulario = (manterCategoria = true) => {
    setNome("");
    setDescricao("");
    setPreco("");
    setPrecoDelivery("");
    setPrecoIfood("");
    setPrecoPromocional("");
    setControlarEstoque(true);
    setQuantidadeEstoque("0");
    setEmPromocao(false);
    setDestaque(false);
    setAtivo(true);
    setTipo("simples");
    setFichaProdutoId("");
    setFichaEmbViagem("");
    setFichaEmbDelivery("");
    setFichaEmbLevar("");
    setDisponibilidade("ambos");
    setMedidaValor("");
    setMedidaUnidade("");
    setEncomendaProgramada(false);
    setEvento(FORM_EVENTO_VAZIO);
    setEraNatal(false);
    setEncomendaTemplateId(TEMPLATE_ENCOMENDA_PADRAO_ID);
    setEstoqueProntoHoje("0");
    setPersonalizarRegrasProduto(false);
    setRegrasProduto(montarGradeRegras());
    setImagemFila(null);
    setVideoFila(null);
    setImagemUrlAtual(null);
    setVideoUrlAtual(null);
    setFotosExtrasOriginais([]);
    setFotosExtras([]);
    setFotosExtrasFila([]);
    if (manterCategoria && categorias.length > 0) {
      setCategoriaId(categorias[0].id);
    }
  };

  const cancelarEdicao = () => {
    setSearchParams({});
    limparFormulario();
  };

  const fazerUploadMidia = async (
    arquivo: File,
    pasta: "imagens" | "videos",
  ): Promise<string | null> => {
    try {
      const limiteMb = pasta === "videos" ? 15 : 5;
      if (arquivo.size > limiteMb * 1024 * 1024) {
        throw new Error(
          `O arquivo ${arquivo.name} excede o limite de ${limiteMb}MB.`,
        );
      }

      const extensao = arquivo.name.split(".").pop();
      const nomeLimpo = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${extensao}`;
      const caminho = `${pasta}/${nomeLimpo}`;

      const { data, error } = await supabase.storage
        .from("cardapio-midia")
        .upload(caminho, arquivo, { cacheControl: "3600", upsert: false });

      if (error) throw new Error(error.message);

      const { data: publicUrlData } = supabase.storage
        .from("cardapio-midia")
        .getPublicUrl(data.path);

      return publicUrlData.publicUrl;
    } catch (erro: unknown) {
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      console.error(`[ERRO - UPLOAD DE ${pasta.toUpperCase()}]`, mensagem);
      toast.error(`Falha ao enviar mídia: ${mensagem}`);
      return null;
    }
  };

  const salvarProduto = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!modoEdicao && !imagemFila) {
      toast.error("É obrigatório enviar uma imagem de capa para o produto.");
      return;
    }

    if (modoEdicao && !imagemFila && !imagemUrlAtual) {
      toast.error("O produto precisa de uma imagem de capa.");
      return;
    }

    try {
      setSalvando(true);

      let imagemUrl = imagemUrlAtual;
      if (imagemFila) {
        imagemUrl = await fazerUploadMidia(imagemFila, "imagens");
        if (!imagemUrl) throw new Error("Upload da imagem falhou.");
      }

      const extrasFinais = [...fotosExtras];
      for (const arquivo of fotosExtrasFila) {
        const url = await fazerUploadMidia(arquivo, "imagens");
        if (!url) throw new Error("Upload de foto extra falhou.");
        extrasFinais.push(url);
      }

      let videoUrl = videoUrlAtual;
      if (videoFila) {
        videoUrl = await fazerUploadMidia(videoFila, "videos");
        if (!videoUrl) throw new Error("Upload do vídeo falhou.");
      }

      const precoNumerico = parseFloat(preco.replace(",", "."));
      const precoDeliveryNumerico = parseFloat(
        (precoDelivery.trim() || preco).replace(",", "."),
      );
      const precoIfoodNumerico = parseFloat(
        (precoIfood.trim() || preco).replace(",", "."),
      );
      const precoPromoNumerico =
        emPromocao && precoPromocional.trim()
          ? parseFloat(precoPromocional.replace(",", "."))
          : null;

      if (
        !Number.isFinite(precoNumerico) ||
        (!evento.canal &&
          (!Number.isFinite(precoDeliveryNumerico) ||
            !Number.isFinite(precoIfoodNumerico)))
      ) {
        toast.error(
          evento.canal
            ? "Informe o preço da caixa."
            : "Informe preços válidos para loja, delivery e iFood.",
        );
        setSalvando(false);
        return;
      }

      const medidaTrim = medidaValor.trim().replace(",", ".");
      let medidaValorNum: number | null = null;
      let medidaUnidadeDb: UnidadeMedidaProduto | null = null;
      if (medidaTrim || medidaUnidade) {
        if (!medidaTrim || !medidaUnidade) {
          toast.error("Informe o valor e a unidade da medida, ou deixe ambos vazios.");
          setSalvando(false);
          return;
        }
        medidaValorNum = parseFloat(medidaTrim);
        if (!Number.isFinite(medidaValorNum) || medidaValorNum <= 0) {
          toast.error("A medida deve ser um número maior que zero.");
          setSalvando(false);
          return;
        }
        medidaUnidadeDb = medidaUnidade;
      }

      const produtoNatal = evento.canal && evento.colecao === "natal";
      if (produtoNatal && !evento.categoriaNatalId) {
        toast.error("Selecione a categoria de Natal do produto.");
        setSalvando(false);
        return;
      }

      if (evento.canal && !produtoNatal) {
        const cfg = formEventoParaPayload(evento);
        if (!cfg.evento_sabores.length) {
          toast.error("Informe ao menos um sabor na caixa de evento.");
          setSalvando(false);
          return;
        }
        if (cfg.evento_min_sabores > cfg.evento_max_sabores) {
          toast.error("O mínimo de sabores não pode ser maior que o máximo.");
          setSalvando(false);
          return;
        }
      }

      const produtoEvento = evento.canal;
      const categoriaIdFinal = produtoNatal
        ? await obterCategoriaNatalId()
        : categoriaId;
      const payload = {
        nome,
        descricao,
        preco: precoNumerico,
        preco_delivery: produtoEvento ? precoNumerico : precoDeliveryNumerico,
        preco_ifood: produtoEvento ? precoNumerico : precoIfoodNumerico,
        preco_promocional: produtoEvento ? null : precoPromoNumerico,
        em_promocao: produtoEvento
          ? false
          : emPromocao && precoPromoNumerico != null,
        destaque: produtoEvento ? false : destaque,
        categoria_id: categoriaIdFinal,
        imagem_url: imagemUrl,
        ...fotosExtrasParaPayload(fotosExtrasOriginais, extrasFinais),
        video_url: videoUrl,
        controlar_estoque: produtoEvento && !produtoNatal
          ? false
          : controlarEstoque || (!produtoNatal && tipo === "simples" && encomendaProgramada),
        quantidade_estoque: produtoEvento && !produtoNatal
          ? 0
          : controlarEstoque && (produtoNatal || !encomendaProgramada)
            ? parseInt(quantidadeEstoque, 10)
            : 0,
        ativo,
        tipo: produtoEvento ? "simples" : tipo,
        disponibilidade: produtoEvento ? "levar" : disponibilidade,
        ...medidaParaPayload(evento, medidaValorNum, medidaUnidadeDb),
        ficha_produto_id:
          produtoEvento || tipo !== "combo" ? fichaProdutoId || null : null,
        ficha_embalagem_viagem_id: produtoEvento ? null : fichaEmbViagem || null,
        ficha_embalagem_delivery_id: produtoEvento
          ? null
          : fichaEmbDelivery || null,
        ficha_embalagem_levar_rapido_id: produtoEvento
          ? null
          : fichaEmbLevar || null,
        encomenda_programada: produtoEvento
          ? false
          : tipo === "simples"
            ? encomendaProgramada
            : false,
        encomenda_template_id: produtoEvento
          ? null
          : tipo === "simples" && encomendaProgramada
            ? templateIdEfetivo(encomendaTemplateId)
            : null,
        ...formEventoParaPayload(evento, { eraNatal }),
      };

      let produtoIdSalvo = produtoEditandoId;

      if (modoEdicao && produtoEditandoId) {
        const { error: dbError } = await supabase
          .from("produtos")
          .update(payload)
          .eq("id", produtoEditandoId);

        if (dbError) throw new Error(dbError.message);

        if (encomendaProgramada && tipo === "simples") {
          await salvarEstoqueProntoHoje(
            produtoEditandoId,
            parseInt(estoqueProntoHoje, 10) || 0,
          );
          if (personalizarRegrasProduto) {
            await salvarRegrasEncomendaProduto(produtoEditandoId, regrasProduto);
          } else {
            await limparRegrasEncomendaProduto(produtoEditandoId);
          }
        }

        ifoodSyncProdutoSilencioso(produtoEditandoId);
        toast.success("Produto atualizado com sucesso!");
        if (tipo === "combo") {
          navigate(`/admin/combos?produto=${produtoEditandoId}`);
        } else {
          navigate("/admin/estoque");
        }
      } else {
        const { data: maxOrdemRow } = await supabase
          .from("produtos")
          .select("ordem")
          .eq("categoria_id", categoriaIdFinal)
          .order("ordem", { ascending: false })
          .limit(1)
          .maybeSingle();

        const proximaOrdem =
          typeof maxOrdemRow?.ordem === "number" ? maxOrdemRow.ordem + 1 : 0;

        const { data: criado, error: dbError } = await supabase
          .from("produtos")
          .insert({ ...payload, ordem: proximaOrdem })
          .select("id")
          .single();

        if (dbError) throw new Error(dbError.message);

        produtoIdSalvo = criado?.id;
        if (produtoIdSalvo && encomendaProgramada && tipo === "simples") {
          await salvarEstoqueProntoHoje(
            produtoIdSalvo,
            parseInt(estoqueProntoHoje, 10) || 0,
          );
          if (personalizarRegrasProduto) {
            await salvarRegrasEncomendaProduto(produtoIdSalvo, regrasProduto);
          }
        }

        toast.success("Produto cadastrado com sucesso!");
        if (tipo === "combo" && criado?.id) {
          navigate(`/admin/combos?produto=${criado.id}`);
        } else {
          limparFormulario();
        }
      }
    } catch (erro: unknown) {
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      console.error("[ERRO FATAL - CADASTRO PRODUTO]", mensagem);
      toast.error(`Erro ao salvar produto: ${mensagem}`);
    } finally {
      setSalvando(false);
    }
  };

  if (carregandoProduto) {
    return (
      <div className="min-h-full flex items-center justify-center">
        <div className="animate-spin h-8 w-8 border-4 border-cookie-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <AdminPageShell
      title={modoEdicao ? "Editar Produto" : "Adicionar Produto"}
      description={
        modoEdicao
          ? "Altere os dados do item no cardápio digital."
          : "Cadastre um novo item no cardápio digital."
      }
      footer={
        <>
          {modoEdicao && (
            <Button type="button" variant="outline" onClick={cancelarEdicao}>
              <X size={16} className="mr-2" /> Cancelar edição
            </Button>
          )}
          <Button
            type="submit"
            form="form-catalogo-produto"
            disabled={salvando}
            className="bg-cookie-primary text-white font-bold"
          >
            {salvando ? (
              <div className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full" />
            ) : (
              <>
                <Save size={18} className="mr-2" />{" "}
                {modoEdicao ? "Salvar Alterações" : "Salvar Produto"}
              </>
            )}
          </Button>
        </>
      }
      contentClassName="pb-2"
    >
      <form
        id="form-catalogo-produto"
        onSubmit={salvarProduto}
        className="grid grid-cols-1 md:grid-cols-2 gap-8"
      >
        <div className="space-y-5">
          <CamposProdutoEvento
            valor={evento}
            categoriasNatal={categoriasNatal}
            onChange={(proximo) => {
              setEvento(proximo);
              if (proximo.canal) {
                setTipo("simples");
                setDestaque(false);
                setEmPromocao(false);
                setControlarEstoque(false);
                setEncomendaProgramada(false);
              }
            }}
          />

          {!evento.canal && (
          <>
          <div>
            <label className="block text-sm font-medium mb-1 dark:text-gray-300">
              Tipo
            </label>
            <select
              value={tipo}
              onChange={(e) =>
                setTipo(e.target.value === "combo" ? "combo" : "simples")
              }
              className="w-full px-4 py-3 rounded-lg border dark:bg-[#1a1815] dark:border-gray-700 outline-none focus:ring-2 focus:ring-cookie-primary"
            >
              <option value="simples">Produto simples</option>
              <option value="combo">Combo (cliente escolhe itens)</option>
            </select>
            {tipo === "combo" && (
              <p className="mt-1 text-xs text-gray-500">
                Após salvar, você configura os grupos (Cookie, Brownie…) em
                Combos.
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 dark:text-gray-300">
              Disponibilidade
            </label>
            <select
              value={disponibilidade}
              onChange={(e) => {
                const valor = e.target.value;
                setDisponibilidade(
                  valor === "loja" || valor === "levar" ? valor : "ambos",
                );
              }}
              className="w-full px-4 py-3 rounded-lg border dark:bg-[#1a1815] dark:border-gray-700 outline-none focus:ring-2 focus:ring-cookie-primary"
            >
              <option value="ambos">Loja e levar</option>
              <option value="loja">Só para comer aqui</option>
              <option value="levar">Só para levar</option>
            </select>
          </div>
          </>
          )}

          <div>
            <label className="block text-sm font-medium mb-1 dark:text-gray-300">
              {evento.canal && evento.colecao === "evento"
                ? "Nome da caixa"
                : "Nome do Produto"}
            </label>
            <input
              required
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="w-full px-4 py-3 rounded-lg border dark:bg-[#1a1815] dark:border-gray-700 outline-none focus:ring-2 focus:ring-cookie-primary"
              placeholder="Ex: Cookie Clássico com Nutella"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 dark:text-gray-300">
              Descrição
            </label>
            <textarea
              required
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className="w-full px-4 py-3 rounded-lg border dark:bg-[#1a1815] dark:border-gray-700 outline-none focus:ring-2 focus:ring-cookie-primary"
              placeholder="Ex: Cookie crocante # Recheio de Nutella # 90g"
            />
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {evento.canal
                ? evento.colecao === "natal"
                  ? "Texto curto que aparece na página de Natal."
                  : "Texto curto que aparece na vitrine de eventos."
                : <>Use <span className="font-bold">#</span> para quebrar a linha na
              exibição do cardápio.</>}
            </p>
          </div>

          {evento.canal ? (
            <div>
              <label className="block text-sm font-medium mb-1 dark:text-gray-300">
                {evento.colecao === "natal" ? "Preço (R$)" : "Preço da caixa (R$)"}
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={preco}
                onChange={(e) => setPreco(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border dark:bg-[#1a1815] dark:border-gray-700 outline-none focus:ring-2 focus:ring-cookie-primary"
              />
            </div>
          ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1 dark:text-gray-300">
                Preço loja (R$)
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={preco}
                onChange={(e) => {
                  setPreco(e.target.value);
                  if (!precoDelivery) setPrecoDelivery(e.target.value);
                  if (!precoIfood) setPrecoIfood(e.target.value);
                }}
                className="w-full px-4 py-3 rounded-lg border dark:bg-[#1a1815] dark:border-gray-700 outline-none focus:ring-2 focus:ring-cookie-primary"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 dark:text-gray-300">
                Preço delivery (R$)
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={precoDelivery}
                onChange={(e) => setPrecoDelivery(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border dark:bg-[#1a1815] dark:border-gray-700 outline-none focus:ring-2 focus:ring-cookie-primary"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 dark:text-gray-300">
                Preço iFood (R$)
              </label>
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={precoIfood}
                onChange={(e) => setPrecoIfood(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border dark:bg-[#1a1815] dark:border-gray-700 outline-none focus:ring-2 focus:ring-cookie-primary"
              />
            </div>
          </div>
          )}

          {!(evento.canal && evento.colecao === "natal") && (
          <div>
            <label className="block text-sm font-medium mb-1 dark:text-gray-300">
              Categoria
            </label>
            <select
              value={categoriaId}
              onChange={(e) => setCategoriaId(e.target.value)}
              className="w-full px-4 py-3 rounded-lg border dark:bg-[#1a1815] dark:border-gray-700 outline-none focus:ring-2 focus:ring-cookie-primary"
            >
              {categorias.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.nome}
                </option>
              ))}
            </select>
          </div>
          )}

          {mostrarCampoMedida(evento) && (
          <div>
            <label className="block text-sm font-medium mb-1 dark:text-gray-300">
              Medida (peso / volume)
            </label>
            <div className="grid grid-cols-2 gap-4">
              <input
                type="number"
                step="any"
                min="0"
                value={medidaValor}
                onChange={(e) => setMedidaValor(e.target.value)}
                className="w-full px-4 py-3 rounded-lg border dark:bg-[#1a1815] dark:border-gray-700 outline-none focus:ring-2 focus:ring-cookie-primary"
                placeholder="Ex: 85"
              />
              <select
                value={medidaUnidade}
                onChange={(e) => {
                  const v = e.target.value;
                  setMedidaUnidade(isUnidadeMedida(v) ? v : "");
                }}
                className="w-full px-4 py-3 rounded-lg border dark:bg-[#1a1815] dark:border-gray-700 outline-none focus:ring-2 focus:ring-cookie-primary"
              >
                <option value="">Sem medida</option>
                {UNIDADES_MEDIDA.map((u) => (
                  <option key={u} value={u}>
                    {LABELS_UNIDADE_MEDIDA[u]}
                  </option>
                ))}
              </select>
            </div>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Aparece como tag no cardápio (ex: 85g, 250ml). Deixe vazio se não
              quiser exibir.
            </p>
          </div>
          )}

          {tipo !== "combo" && (
            <div className="space-y-3 rounded-lg border border-gray-100 p-4 dark:border-gray-800">
              <p className="font-medium dark:text-gray-300">Ficha técnica</p>
              <p className="text-xs text-gray-500">
                Sem ficha o produto vende normalmente; só não baixa insumo nem
                calcula CMV.
              </p>
              <select
                className="w-full rounded-lg border px-4 py-3 dark:border-gray-700 dark:bg-[#1a1815]"
                value={fichaProdutoId}
                onChange={(e) => setFichaProdutoId(e.target.value)}
              >
                <option value="">Sem ficha de produto</option>
                {fichasProduto.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                    {f.status !== "ativa" ? ` (${f.status})` : ""}
                    {f.custo_calculado != null
                      ? ` · R$ ${Number(f.custo_calculado).toFixed(2)}`
                      : ""}
                  </option>
                ))}
              </select>
              {(() => {
                const f = fichasProduto.find((x) => x.id === fichaProdutoId);
                const precoN = parseFloat(preco.replace(",", "."));
                if (!f || f.custo_calculado == null || !Number.isFinite(precoN) || precoN <= 0) {
                  return null;
                }
                const m = ((precoN - f.custo_calculado) / precoN) * 100;
                return (
                  <p className="text-xs text-muted-foreground">
                    Margem vs preço: {m.toFixed(1)}% (sem embalagem de pedido)
                  </p>
                );
              })()}
              {!evento.canal && (
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  [
                    ["Viagem", fichaEmbViagem, setFichaEmbViagem],
                    ["Delivery", fichaEmbDelivery, setFichaEmbDelivery],
                    ["Levar (comer logo)", fichaEmbLevar, setFichaEmbLevar],
                  ] as const
                ).map(([label, val, set]) => (
                  <div key={label}>
                    <label className="mb-1 block text-xs text-gray-500">
                      Embalagem {label}
                    </label>
                    <select
                      className="w-full rounded-lg border px-3 py-2 text-sm dark:border-gray-700 dark:bg-[#1a1815]"
                      value={val}
                      onChange={(e) => set(e.target.value)}
                    >
                      <option value="">—</option>
                      {fichasEmb.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              )}
            </div>
          )}
          {tipo === "combo" && (
            <p className="text-xs text-gray-500">
              Combo não tem ficha própria: a baixa usa as fichas dos produtos
              escolhidos.
            </p>
          )}

          {!evento.canal && (
          <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-100 dark:border-gray-800 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-medium dark:text-gray-300">
                Em promoção?
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={emPromocao}
                  onChange={(e) => setEmPromocao(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cookie-primary" />
              </label>
            </div>

            {emPromocao && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
              >
                <label className="block text-xs text-gray-500 mb-1">
                  Preço promocional (R$)
                </label>
                <input
                  required={emPromocao}
                  type="number"
                  step="0.01"
                  min="0"
                  value={precoPromocional}
                  onChange={(e) => setPrecoPromocional(e.target.value)}
                  className="w-full px-3 py-2 rounded border dark:bg-[#1a1815] dark:border-gray-700"
                />
              </motion.div>
            )}

            <div className="flex items-center justify-between border-t border-gray-200 dark:border-gray-700 pt-4">
              <div>
                <span className="font-medium dark:text-gray-300">
                  Destacar no cardápio?
                </span>
                <p className="text-xs text-gray-500 mt-0.5">
                  Aparece no início do cardápio com destaque visual.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={destaque}
                  onChange={(e) => setDestaque(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500" />
              </label>
            </div>
          </div>
          )}

          <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg border border-gray-100 dark:border-gray-800 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-medium dark:text-gray-300">
                {evento.canal ? "Visível em Eventos?" : "Visível no cardápio?"}
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={ativo}
                  onChange={(e) => setAtivo(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-500" />
              </label>
            </div>

            {(!evento.canal || evento.colecao === "natal") && (
            <>
            <div className="flex items-center justify-between">
              <span className="font-medium dark:text-gray-300">
                Controlar estoque?
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={controlarEstoque}
                  onChange={(e) => setControlarEstoque(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cookie-primary" />
              </label>
            </div>

            {controlarEstoque && (evento.canal || !encomendaProgramada) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
              >
                <label className="block text-xs text-gray-500 mb-1">
                  Quantidade em estoque
                </label>
                <input
                  type="number"
                  min="0"
                  value={quantidadeEstoque}
                  onChange={(e) => setQuantidadeEstoque(e.target.value)}
                  className="w-full px-3 py-2 rounded border dark:bg-[#1a1815] dark:border-gray-700"
                />
              </motion.div>
            )}
            </>
            )}

            {!evento.canal && tipo === "simples" && (
              <>
                <div className="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-700">
                  <span className="font-medium dark:text-gray-300">
                    Encomenda programada?
                  </span>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={encomendaProgramada}
                      onChange={(e) => {
                        const ativo = e.target.checked;
                        setEncomendaProgramada(ativo);
                        if (ativo) setControlarEstoque(true);
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500" />
                  </label>
                </div>

                {encomendaProgramada && (
                  <div className="space-y-4 pl-1 border-l-2 border-amber-400/60 ml-1 pl-4">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">
                        Template de regras
                      </label>
                      <select
                        value={encomendaTemplateId}
                        disabled={personalizarRegrasProduto}
                        onChange={(e) => setEncomendaTemplateId(e.target.value)}
                        className="w-full px-3 py-2 rounded border dark:bg-[#1a1815] dark:border-gray-700 disabled:opacity-60"
                      >
                        {templatesEncomenda.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nome}
                            {t.id === TEMPLATE_ENCOMENDA_PADRAO_ID
                              ? " (padrão)"
                              : ""}
                          </option>
                        ))}
                      </select>
                      <p className="text-xs text-gray-500 mt-1">
                        <Link
                          to="/admin/encomenda"
                          className="text-cookie-primary font-semibold underline"
                        >
                          Configurar horários e prazos
                        </Link>{" "}
                        (templates reutilizáveis).
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs text-gray-500 mb-1">
                        Unidades prontas hoje (controle de estoque)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={estoqueProntoHoje}
                        onChange={(e) => setEstoqueProntoHoje(e.target.value)}
                        className="w-full px-3 py-2 rounded border dark:bg-[#1a1815] dark:border-gray-700"
                      />
                      <p className="text-xs text-gray-500 mt-1">
                        Conta como estoque na Gestão de Estoque e no cardápio.
                        Vendidas primeiro, mesmo depois do horário limite.
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium dark:text-gray-300">
                        Regras só deste produto
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={personalizarRegrasProduto}
                          onChange={async (e) => {
                            const ativo = e.target.checked;
                            setPersonalizarRegrasProduto(ativo);
                            if (ativo) {
                              setRegrasProduto(montarGradeRegras());
                            } else {
                              try {
                                const db = await buscarRegrasTemplate(
                                  templateIdEfetivo(encomendaTemplateId),
                                );
                                setRegrasProduto(montarGradeRegras(db));
                              } catch {
                                setRegrasProduto(montarGradeRegras());
                              }
                            }
                          }}
                          className="sr-only peer"
                        />
                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500" />
                      </label>
                    </div>

                    {personalizarRegrasProduto ? (
                      <div className="space-y-2">
                        <p className="text-xs text-gray-500">
                          Sobrescreve o template acima para este produto.
                        </p>
                        <GradeRegrasEncomenda
                          regras={regrasProduto}
                          onChange={setRegrasProduto}
                        />
                      </div>
                    ) : (
                      <PreviewRegrasTemplate templateId={encomendaTemplateId} />
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-2xl p-6 flex flex-col items-center justify-center bg-gray-50 dark:bg-[#1a1815]/50 relative transition-colors hover:border-cookie-primary min-h-[160px]">
            <input
              type="file"
              accept="image/*"
              required={!modoEdicao && !imagemUrlAtual}
              onChange={(e) => setImagemFila(e.target.files?.[0] || null)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />

            {imagemFila ? (
              <div className="text-center">
                <div className="w-16 h-16 mx-auto bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-2">
                  <ImageIcon />
                </div>
                <p className="font-medium text-sm line-clamp-1">
                  {imagemFila.name}
                </p>
                <p className="text-xs text-gray-500">Nova imagem selecionada</p>
              </div>
            ) : imagemUrlAtual ? (
              <div className="text-center">
                <img
                  src={imagemUrlAtual}
                  alt="Capa atual"
                  className="w-24 h-24 object-cover rounded-lg mx-auto mb-2 border"
                />
                <p className="font-medium text-sm">Imagem atual</p>
                <p className="text-xs text-gray-500">Toque para substituir</p>
              </div>
            ) : (
              <div className="text-center pointer-events-none">
                <Upload className="mx-auto text-gray-400 mb-2" size={32} />
                <p className="font-medium text-sm">Upload da Imagem de Capa</p>
                <p className="text-xs text-gray-500 mt-1">
                  Obrigatório. Formato 4:5. Máx 5MB.
                </p>
              </div>
            )}
          </div>

          <CamposFotosExtras
            urls={fotosExtras}
            arquivos={fotosExtrasFila}
            onChange={(urls, arquivos) => {
              setFotosExtras(urls);
              setFotosExtrasFila(arquivos);
            }}
          />

          {!evento.canal && (
          <div className="border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-2xl p-6 flex flex-col items-center justify-center bg-gray-50 dark:bg-[#1a1815]/50 relative transition-colors hover:border-cookie-primary min-h-[160px]">
            <input
              type="file"
              accept="video/mp4"
              onChange={(e) => setVideoFila(e.target.files?.[0] || null)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />

            {videoFila ? (
              <div className="text-center">
                <div className="w-16 h-16 mx-auto bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mb-2">
                  <Film />
                </div>
                <p className="font-medium text-sm line-clamp-1">
                  {videoFila.name}
                </p>
                <p className="text-xs text-gray-500">Novo vídeo selecionado</p>
              </div>
            ) : videoUrlAtual ? (
              <div className="text-center">
                <div className="w-16 h-16 mx-auto bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mb-2">
                  <Film />
                </div>
                <p className="font-medium text-sm">Vídeo atual cadastrado</p>
                <p className="text-xs text-gray-500">Toque para substituir</p>
              </div>
            ) : (
              <div className="text-center pointer-events-none">
                <Film className="mx-auto text-gray-400 mb-2" size={32} />
                <p className="font-medium text-sm">
                  Upload de Vídeo (Estilo Reels)
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Opcional. Apenas MP4 vertical. Máx 15MB.
                </p>
              </div>
            )}
          </div>
          )}

          <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-4 flex gap-3 text-sm text-yellow-800 dark:text-yellow-200">
            <AlertCircle className="shrink-0" size={20} />
            <p>
              {modoEdicao
                ? "Na edição, a mídia só é substituída se você selecionar um novo arquivo."
                : "Ao salvar, os arquivos serão enviados para os servidores em nuvem. Não feche a página durante o processo."}
            </p>
          </div>
        </div>
      </form>
    </AdminPageShell>
  );
}
