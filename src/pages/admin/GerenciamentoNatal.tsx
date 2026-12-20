import { Gift, Loader2, PlusCircle, Save, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AdminPageShell } from "../../components/AdminPageShell";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Switch } from "../../components/ui/switch";
import { inputSpParaIso, isoParaInputSp } from "../../lib/natalAdmin";
import { supabase } from "../../lib/supabase";

interface ConfigNatal {
  ativo: boolean;
  encerra_em: string | null;
  retirada_ate: string;
  anuncio_produto_id?: string | null;
  dias_uteis_prazo: number;
  corte_hora?: string | null;
}

interface CategoriaNatal {
  id: string;
  nome: string;
  ordem: number;
}

function formatarDataHora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  });
}

function mensagemErro(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro);
}

export function GerenciamentoNatal() {
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [config, setConfig] = useState<ConfigNatal | null>(null);
  const [ativo, setAtivo] = useState(false);
  const [encerraEm, setEncerraEm] = useState("");
  const [anuncioId, setAnuncioId] = useState("");
  const [produtosNatal, setProdutosNatal] = useState<{ id: string; nome: string }[]>([]);
  const [salvandoConfig, setSalvandoConfig] = useState(false);

  const [categorias, setCategorias] = useState<CategoriaNatal[]>([]);
  const [novoNome, setNovoNome] = useState("");
  const [novaOrdem, setNovaOrdem] = useState("");
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  // Edição local (nome/ordem) por categoria, antes de salvar.
  const [edicoes, setEdicoes] = useState<
    Record<string, { nome: string; ordem: string }>
  >({});

  const carregar = useCallback(async () => {
    try {
      const [cfgRes, catRes, prodRes] = await Promise.all([
        supabase
          .from("natal_config")
          .select("*")
          .maybeSingle(),
        supabase
          .from("natal_categorias")
          .select("id, nome, ordem")
          .order("ordem", { ascending: true }),
        supabase
          .from("produtos")
          .select("id, nome")
          .eq("colecao_evento", "natal")
          .eq("ativo", true)
          .order("nome"),
      ]);
      if (prodRes.error) throw new Error(prodRes.error.message);
      if (cfgRes.error) throw new Error(cfgRes.error.message);
      if (catRes.error) throw new Error(catRes.error.message);
      if (!cfgRes.data) {
        throw new Error("Configuração do Natal não encontrada (natal_config).");
      }
      setConfig(cfgRes.data);
      setAtivo(cfgRes.data.ativo);
      setEncerraEm(isoParaInputSp(cfgRes.data.encerra_em));
      setCategorias(catRes.data ?? []);
      setProdutosNatal(prodRes.data ?? []);
      setAnuncioId(cfgRes.data.anuncio_produto_id ?? "");
      setEdicoes({});
      setErroCarga(null);
    } catch (erro: unknown) {
      const mensagem = mensagemErro(erro);
      console.error("[ERRO - NATAL] Falha ao carregar:", mensagem);
      setErroCarga(mensagem);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const salvarConfig = async () => {
    if (encerraEm.trim() && !inputSpParaIso(encerraEm)) {
      toast.warning("Data de encerramento inválida.");
      return;
    }
    try {
      setSalvandoConfig(true);
      const { error } = await supabase
        .from("natal_config")
        .update({ ativo, encerra_em: inputSpParaIso(encerraEm), anuncio_produto_id: anuncioId || null })
        .eq("id", true);
      if (error) throw new Error(error.message);
      toast.success("Configuração do Natal salva!");
      await carregar();
    } catch (erro: unknown) {
      console.error("[ERRO - NATAL] Falha ao salvar:", mensagemErro(erro));
      toast.error("Erro ao salvar a configuração do Natal.");
    } finally {
      setSalvandoConfig(false);
    }
  };

  const proximaOrdem = () =>
    categorias.reduce((m, c) => Math.max(m, c.ordem), 0) + 1;

  const criarCategoria = async () => {
    const nome = novoNome.trim();
    if (!nome) {
      toast.warning("Informe o nome da categoria.");
      return;
    }
    const ordem = novaOrdem.trim() ? parseInt(novaOrdem, 10) : proximaOrdem();
    if (Number.isNaN(ordem)) {
      toast.warning("Ordem inválida.");
      return;
    }
    try {
      setCriando(true);
      const { error } = await supabase
        .from("natal_categorias")
        .insert({ nome, ordem });
      if (error) throw new Error(error.message);
      toast.success("Categoria criada!");
      setNovoNome("");
      setNovaOrdem("");
      await carregar();
    } catch (erro: unknown) {
      console.error("[ERRO - NATAL] criar categoria:", mensagemErro(erro));
      toast.error("Erro ao criar a categoria.");
    } finally {
      setCriando(false);
    }
  };

  const salvarCategoria = async (cat: CategoriaNatal) => {
    const ed = edicoes[cat.id];
    if (!ed) return;
    const nome = ed.nome.trim();
    const ordem = parseInt(ed.ordem, 10);
    if (!nome) {
      toast.warning("O nome não pode ficar vazio.");
      return;
    }
    if (Number.isNaN(ordem)) {
      toast.warning("Ordem inválida.");
      return;
    }
    try {
      setOcupadoId(cat.id);
      const { error } = await supabase
        .from("natal_categorias")
        .update({ nome, ordem })
        .eq("id", cat.id);
      if (error) throw new Error(error.message);
      toast.success("Categoria atualizada!");
      await carregar();
    } catch (erro: unknown) {
      console.error("[ERRO - NATAL] salvar categoria:", mensagemErro(erro));
      toast.error("Erro ao salvar a categoria.");
    } finally {
      setOcupadoId(null);
    }
  };

  const excluirCategoria = async (cat: CategoriaNatal) => {
    try {
      setOcupadoId(cat.id);
      const { count, error: erroCount } = await supabase
        .from("produtos")
        .select("id", { count: "exact", head: true })
        .eq("natal_categoria_id", cat.id);
      if (erroCount) throw new Error(erroCount.message);
      if ((count ?? 0) > 0) {
        toast.error(
          `Não é possível excluir "${cat.nome}": há ${count} produto(s) nesta categoria. Mova ou remova os produtos antes.`,
        );
        return;
      }
      if (!window.confirm(`Excluir a categoria "${cat.nome}"?`)) return;
      const { error } = await supabase
        .from("natal_categorias")
        .delete()
        .eq("id", cat.id);
      if (error) throw new Error(error.message);
      toast.success("Categoria excluída.");
      await carregar();
    } catch (erro: unknown) {
      console.error("[ERRO - NATAL] excluir categoria:", mensagemErro(erro));
      toast.error("Erro ao excluir a categoria.");
    } finally {
      setOcupadoId(null);
    }
  };

  if (carregando && !config) {
    return (
      <div className="flex items-center justify-center py-20 text-gray-400">
        <Loader2 className="animate-spin mr-2" size={20} />
        Carregando Natal...
      </div>
    );
  }

  if (erroCarga || !config) {
    return (
      <AdminPageShell title="Natal" description="Configuração do Natal.">
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <p className="font-bold">Não foi possível carregar o Natal.</p>
          <p className="mt-1">{erroCarga}</p>
          <Button
            className="mt-3"
            variant="outline"
            onClick={() => {
              setCarregando(true);
              void carregar();
            }}
          >
            Tentar novamente
          </Button>
        </div>
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell
      title={
        <span className="flex items-center gap-2">
          <Gift className="text-[#6b1d2a]" size={26} />
          Natal
        </span>
      }
      description="Liga ou desliga a página de Natal, define o encerramento das encomendas e organiza as categorias."
    >
      <div className="space-y-8 max-w-2xl">
        <section className="space-y-4 rounded-lg border p-4">
          <h2 className="font-bold">Encomendas de Natal</h2>
          <label className="flex items-center justify-between gap-3">
            <span>
              <span className="font-medium">Natal ativo</span>
              <span className="block text-xs text-gray-500">
                Quando desligado, a página de Natal não aceita pedidos.
              </span>
            </span>
            <Switch checked={ativo} onCheckedChange={setAtivo} />
          </label>

          <label className="block text-sm font-medium">
            Encerrar encomendas em (horário de Brasília)
            <Input
              className="mt-1 max-w-xs"
              type="datetime-local"
              value={encerraEm}
              onChange={(e) => setEncerraEm(e.target.value)}
            />
            <span className="mt-1 block text-xs font-normal text-gray-500">
              Deixe vazio para não encerrar antes: sem data, as encomendas
              ficam abertas até o fim da retirada (
              {formatarDataHora(config.retirada_ate)}).
            </span>
          </label>

          <label className="block text-sm font-medium">
            Produto anunciado no cardápio do delivery
            <select
              className="mt-1 block h-10 w-full max-w-xs rounded-md border border-zinc-200 bg-white px-3 text-sm"
              value={anuncioId}
              onChange={(e) => setAnuncioId(e.target.value)}
            >
              <option value="">Sem anúncio</option>
              {produtosNatal.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs font-normal text-gray-500">
              Aparece depois do 6º produto, marcado como encomenda de Natal.
            </span>
          </label>

          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <span className="text-xs font-semibold text-gray-500">
                Retirada até (somente leitura)
              </span>
              <p>{formatarDataHora(config.retirada_ate)}</p>
            </div>
            <div>
              <span className="text-xs font-semibold text-gray-500">
                Prazo para retirar (somente leitura)
              </span>
              <p>
                {config.corte_hora
                  ? `Pedido até ${config.corte_hora.slice(0, 5)} retira no dia seguinte`
                  : `${config.dias_uteis_prazo} dias úteis`}
              </p>
            </div>
          </div>
          <p className="text-xs text-gray-500">
            A data final de retirada e o prazo em dias úteis ficam na tabela
            natal_config e não são editáveis por aqui.
          </p>

          <Button
            onClick={() => void salvarConfig()}
            disabled={salvandoConfig}
            className="bg-cookie-primary text-white font-bold"
          >
            {salvandoConfig ? (
              <Loader2 className="animate-spin mr-2" size={16} />
            ) : (
              <Save size={16} className="mr-2" />
            )}
            Salvar
          </Button>
        </section>

        <section className="space-y-4 rounded-lg border p-4">
          <h2 className="font-bold">Categorias de Natal</h2>

          {categorias.length === 0 && (
            <p className="text-sm text-gray-500">
              Nenhuma categoria cadastrada ainda.
            </p>
          )}

          <ul className="space-y-2">
            {categorias.map((cat) => {
              const ed = edicoes[cat.id] ?? {
                nome: cat.nome,
                ordem: String(cat.ordem),
              };
              const alterado =
                ed.nome !== cat.nome || ed.ordem !== String(cat.ordem);
              return (
                <li key={cat.id} className="flex flex-wrap items-end gap-2">
                  <label className="text-xs font-semibold text-gray-500 flex-1 min-w-40">
                    Nome
                    <Input
                      className="mt-1"
                      value={ed.nome}
                      onChange={(e) =>
                        setEdicoes((p) => ({
                          ...p,
                          [cat.id]: { ...ed, nome: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label className="text-xs font-semibold text-gray-500 w-24">
                    Ordem
                    <Input
                      className="mt-1"
                      inputMode="numeric"
                      value={ed.ordem}
                      onChange={(e) =>
                        setEdicoes((p) => ({
                          ...p,
                          [cat.id]: { ...ed, ordem: e.target.value },
                        }))
                      }
                    />
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!alterado || ocupadoId === cat.id}
                    onClick={() => void salvarCategoria(cat)}
                  >
                    Salvar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Excluir ${cat.nome}`}
                    disabled={ocupadoId === cat.id}
                    onClick={() => void excluirCategoria(cat)}
                  >
                    <Trash2 size={16} />
                  </Button>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-end gap-2 border-t pt-4">
            <label className="text-xs font-semibold text-gray-500 flex-1 min-w-40">
              Nova categoria
              <Input
                className="mt-1"
                value={novoNome}
                onChange={(e) => setNovoNome(e.target.value)}
                placeholder="Ex: Panetones"
              />
            </label>
            <label className="text-xs font-semibold text-gray-500 w-24">
              Ordem
              <Input
                className="mt-1"
                inputMode="numeric"
                value={novaOrdem}
                onChange={(e) => setNovaOrdem(e.target.value)}
                placeholder={String(proximaOrdem())}
              />
            </label>
            <Button
              type="button"
              disabled={criando}
              onClick={() => void criarCategoria()}
            >
              <PlusCircle size={16} className="mr-2" /> Adicionar
            </Button>
          </div>
        </section>
      </div>
    </AdminPageShell>
  );
}
