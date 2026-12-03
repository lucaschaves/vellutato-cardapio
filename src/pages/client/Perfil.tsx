import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ClipboardList,
  Loader2,
  LogOut,
  Pencil,
  Phone,
  RefreshCw,
  UserCircle,
} from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { InputTelaCheia } from "../../components/InputTelaCheia";
import { ModalConfirmacao } from "../../components/ModalConfirmacao";
import {
  buscarMeusPedidos,
  STATUS_PEDIDO_CLIENTE,
  type MeuPedido,
} from "../../lib/meusPedidos";
import { encerrarSessaoCliente } from "../../lib/modoCardapio";
import {
  formatarDataHora,
  formatarMoeda,
  obterClasseStatus,
} from "../../lib/pedidosAdmin";
import { useConsultaRepetida } from "../../hooks/useConsultaRepetida";
import {
  formatarTelefoneDeSalvo,
  lerCelularLocalStorage,
  normalizarTelefoneParaSalvar,
  salvarCelularLocalStorage,
  telefoneDigitosCompleto,
} from "../../lib/telefone";
import { urlCardapio } from "../../lib/urlCardapio";

const STATUS_ATIVOS = new Set(["pendente", "em_producao", "pronto"]);

export function Perfil() {
  const navigate = useNavigate();
  const location = useLocation();

  const [celular, setCelular] = useState(() => lerCelularLocalStorage());
  const [nome, setNome] = useState(
    () => localStorage.getItem("cliente_nome") || "",
  );
  const [editandoNome, setEditandoNome] = useState(false);
  const [nomeEdicao, setNomeEdicao] = useState("");

  const [pedidos, setPedidos] = useState<MeuPedido[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [confirmarSair, setConfirmarSair] = useState(false);

  const celularNormalizado = normalizarTelefoneParaSalvar(celular);
  const celularValido = telefoneDigitosCompleto(celular);

  const pedidosOrdenados = useMemo(() => {
    return [...pedidos].sort((a, b) => {
      const aAtivo = STATUS_ATIVOS.has(a.status) ? 0 : 1;
      const bAtivo = STATUS_ATIVOS.has(b.status) ? 0 : 1;
      if (aAtivo !== bAtivo) return aAtivo - bAtivo;
      return (
        new Date(b.criado_em).getTime() - new Date(a.criado_em).getTime()
      );
    });
  }, [pedidos]);

  // pedidos feitos neste aparelho, independentes do celular digitado
  const carregarPedidos = useCallback(async () => {
    try {
      setPedidos(await buscarMeusPedidos());
    } finally {
      // em caso de erro a lista anterior permanece
      setCarregando(false);
    }
  }, []);

  useConsultaRepetida(carregarPedidos, 30_000, celularValido);

  /** O nome e o celular ficam só neste aparelho; vão junto no próximo pedido. */
  const guardar = (novoNome: string) => {
    setNome(novoNome);
    localStorage.setItem("cliente_nome", novoNome);
    salvarCelularLocalStorage(celular);
  };

  const identificar = () => {
    if (!celularValido) {
      toast.error("Informe um celular válido com DDD.");
      return;
    }
    if (!nome.trim()) {
      toast.error("Informe o nome.");
      return;
    }
    guardar(nome.trim());
  };

  const salvarNome = () => {
    if (!nomeEdicao.trim()) {
      toast.error("Informe um nome válido.");
      return;
    }
    guardar(nomeEdicao.trim());
    setEditandoNome(false);
    toast.success("Nome atualizado!");
  };

  const sair = () => {
    encerrarSessaoCliente();
    setCelular("");
    setNome("");
    setPedidos([]);
    setEditandoNome(false);
    toast.success("Sessão encerrada.");
  };

  const voltar = () => navigate(urlCardapio("", location.search));

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      className="fixed inset-0 z-50 bg-gray-100 dark:bg-[#121212] flex flex-col"
    >
      <header className="shrink-0 bg-white dark:bg-[#181a1b] border-b border-gray-200 dark:border-[#2a2c30] px-4 py-4 flex items-center gap-3">
        <button
          type="button"
          onClick={voltar}
          className="p-2.5 bg-gray-100 dark:bg-[#2a2c30] rounded-full text-gray-900 dark:text-white active:scale-95 transition-all"
          aria-label="Voltar"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-lg font-extrabold text-gray-950 dark:text-white flex items-center gap-2">
            <UserCircle size={20} className="text-[#6b1d2a]" />
            Minha conta
          </h1>
          <p className="text-xs text-gray-600 dark:text-gray-400">
            Dados e pedidos deste aparelho
          </p>
        </div>
        {celularValido && (
          <button
            type="button"
            onClick={() => void carregarPedidos()}
            disabled={carregando}
            className="p-2.5 bg-gray-100 dark:bg-[#2a2c30] rounded-full text-gray-700 dark:text-gray-200 active:scale-95 disabled:opacity-50"
            title="Atualizar"
          >
            <RefreshCw size={18} className={carregando ? "animate-spin" : ""} />
          </button>
        )}
      </header>

      <div className="flex-1 overflow-y-auto p-4 max-w-lg mx-auto w-full space-y-4 pb-10">
        {!celularValido && (
          <div className="bg-white dark:bg-[#181a1b] rounded-2xl p-5 border border-gray-200 dark:border-[#2a2c30] space-y-4">
            <div className="flex items-start gap-2 text-gray-700 dark:text-gray-300">
              <Phone size={18} className="text-[#6b1d2a] shrink-0 mt-0.5" />
              <p className="text-sm font-medium">
                Informe celular e nome para usar nos próximos pedidos. Eles ficam
                só neste aparelho.
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                Celular
              </label>
              <InputTelaCheia
                modo="tel"
                value={celular}
                onValorChange={(v) => {
                  setCelular(v);
                  if (telefoneDigitosCompleto(v)) salvarCelularLocalStorage(v);
                }}
                placeholder="(11) 98765-4321"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-[#2a2c30] bg-gray-50 dark:bg-[#242629] text-gray-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                Nome
              </label>
              <InputTelaCheia
                modo="texto"
                value={nome}
                onValorChange={setNome}
                placeholder="Como devemos te chamar?"
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-[#2a2c30] bg-gray-50 dark:bg-[#242629] text-gray-900 dark:text-white"
              />
            </div>
            <button
              type="button"
              onClick={identificar}
              className="w-full bg-[#6b1d2a] hover:bg-[#541622] text-white font-bold py-3 rounded-xl active:scale-[0.98] transition-all"
            >
              Guardar neste aparelho
            </button>
          </div>
        )}

        {carregando && celularValido && (
          <div className="flex justify-center py-16">
            <Loader2 className="animate-spin text-[#6b1d2a]" size={36} />
          </div>
        )}

        {!carregando && celularValido && (
          <>
            {/* Identidade */}
            <section className="bg-white dark:bg-[#181a1b] rounded-2xl p-5 border border-gray-200 dark:border-[#2a2c30] space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                    Seus dados
                  </p>
                  {!editandoNome ? (
                    <h2 className="text-xl font-black text-gray-950 dark:text-white mt-1 truncate">
                      {nome || "Sem nome"}
                    </h2>
                  ) : (
                    <InputTelaCheia
                      modo="texto"
                      value={nomeEdicao}
                      onValorChange={setNomeEdicao}
                      className="mt-2 w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-[#2a2c30] bg-gray-50 dark:bg-[#242629] text-gray-900 dark:text-white"
                    />
                  )}
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 flex items-center gap-1.5">
                    <Phone size={14} className="text-[#6b1d2a]" />
                    {formatarTelefoneDeSalvo(celularNormalizado)}
                  </p>
                </div>
                {!editandoNome ? (
                  <button
                    type="button"
                    onClick={() => {
                      setNomeEdicao(nome);
                      setEditandoNome(true);
                    }}
                    className="p-2.5 rounded-full bg-gray-100 dark:bg-[#2a2c30] text-gray-700 dark:text-gray-200"
                    title="Editar nome"
                  >
                    <Pencil size={16} />
                  </button>
                ) : null}
              </div>

              {editandoNome && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditandoNome(false)}
                    className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-[#2a2c30] font-bold text-sm"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={salvarNome}
                    className="flex-1 py-2.5 rounded-xl bg-[#6b1d2a] text-white font-bold text-sm"
                  >
                    Salvar
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setConfirmarSair(true)}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 font-bold text-sm active:scale-[0.98]"
              >
                <LogOut size={16} />
                Sair / trocar de conta
              </button>
            </section>

            <p className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-800 dark:text-amber-200">
              Pontos e cupons da sua conta estão temporariamente indisponíveis.
              Códigos de cupom continuam valendo na hora do pedido.
            </p>

            {/* Pedidos */}
            <section>
              <div className="flex items-center gap-2 mb-3 px-1">
                <ClipboardList size={18} className="text-[#6b1d2a]" />
                <h3 className="font-bold text-gray-950 dark:text-white">
                  Pedidos feitos neste aparelho
                </h3>
              </div>

              {pedidosOrdenados.length === 0 ? (
                <div className="text-center py-10 text-gray-500 bg-white dark:bg-[#181a1b] rounded-2xl border border-gray-200 dark:border-[#2a2c30]">
                  <ClipboardList size={40} className="mx-auto mb-2 opacity-20" />
                  <p className="font-medium text-sm">
                    Nenhum pedido feito neste aparelho.
                  </p>
                </div>
              ) : (
                <AnimatePresence>
                  <div className="space-y-3">
                    {pedidosOrdenados.map((pedido) => {
                      const ativo = STATUS_ATIVOS.has(pedido.status);
                      return (
                        <motion.div
                          key={pedido.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`bg-white dark:bg-[#181a1b] rounded-2xl border overflow-hidden ${
                            ativo
                              ? "border-[#6b1d2a]/50 shadow-sm shadow-[#6b1d2a]/10"
                              : "border-gray-200 dark:border-[#2a2c30]"
                          }`}
                        >
                          <div className="p-4 border-b border-gray-100 dark:border-[#2a2c30]">
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                              <span className="font-black text-gray-900 dark:text-white">
                                Pedido #{pedido.sequencia_pedido}
                              </span>
                              <span
                                className={`text-xs font-bold px-2 py-0.5 rounded-full ${obterClasseStatus(pedido.status)}`}
                              >
                                {STATUS_PEDIDO_CLIENTE[pedido.status] ||
                                  pedido.status}
                              </span>
                            </div>
                            <p className="text-xs text-gray-500">
                              {formatarDataHora(pedido.criado_em)} ·{" "}
                              {pedido.identificador}
                            </p>
                            <p className="text-lg font-black text-[#6b1d2a] mt-2">
                              {formatarMoeda(Number(pedido.total || 0))}
                            </p>
                            {Number(pedido.desconto_aplicado || 0) > 0 && (
                              <p className="text-xs text-green-600 font-medium mt-1">
                                Desconto:{" "}
                                {formatarMoeda(pedido.desconto_aplicado)}
                              </p>
                            )}
                          </div>
                          <ul className="p-4 space-y-2">
                            {pedido.itens.map((item, idx) => (
                              <li
                                key={idx}
                                className="text-sm text-gray-800 dark:text-gray-200"
                              >
                                <span className="font-bold">
                                  {item.quantidade}x
                                </span>{" "}
                                {item.nome}
                                {item.observacoes && (
                                  <p className="text-xs text-gray-500 mt-0.5">
                                    Obs: {item.observacoes}
                                  </p>
                                )}
                              </li>
                            ))}
                          </ul>
                        </motion.div>
                      );
                    })}
                  </div>
                </AnimatePresence>
              )}
            </section>
          </>
        )}
      </div>

      <ModalConfirmacao
        aberto={confirmarSair}
        titulo="Sair da conta?"
        mensagem="Sair desta conta neste aparelho? Você precisará informar o celular de novo."
        textoConfirmar="Sim"
        textoCancelar="Não"
        aoCancelar={() => setConfirmarSair(false)}
        aoConfirmar={() => {
          setConfirmarSair(false);
          sair();
        }}
      />
    </motion.div>
  );
}
