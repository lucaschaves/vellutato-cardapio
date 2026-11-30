import { guardarPedidoLocal } from "../lib/meusIdsLocais";
import { AnimatePresence, motion } from "framer-motion";
import {
  Gift,
  ArrowLeft,
  ArrowRight,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { InputTelaCheia } from "./InputTelaCheia";
import { SeletorHorarioPedido } from "./SeletorHorarioPedido";
import { useLayoutCarrinhoSplit } from "../hooks/useLayoutCarrinhoSplit";
import { useRevalidarCupomCarrinho } from "../hooks/useRevalidarCupomCarrinho";
import {
  buscarClientePorCelular,
  buscarCuponsDoCliente,
  rotuloCupomResumo,
  upsertCliente,
  type CupomCliente,
} from "../lib/clientes";
import {
  calcularDescontoBlackFridayAtual,
  escolherMaiorDesconto,
} from "../lib/blackFriday";
import { anexarCuponsPedido, validarCupom } from "../lib/cupons";
import { useBlackFriday } from "../hooks/useBlackFriday";
import { criarPedidoCompleto } from "../lib/pedidos";
import { mensagemToastCliente } from "../lib/errosCliente";
import {
  buscarDisponibilidadeEncomendaLote,
  buscarEncomendasRestantesNoDiaLote,
  carrinhoExigeAgendamentoEncomenda,
  carrinhoTemProdutoEncomenda,
  minimoRetiradaEncomendaCarrinho,
  modoEncomendaPorAgendamento,
  pedidoUsaVagaEncomenda,
  pisoProducaoEncomendaCarrinho,
  resumoItensEncomenda,
  type DisponibilidadeEncomenda,
} from "../lib/encomendaProgramada";
import {
  obterQuantidadeMaximaCarrinho,
  quantidadeProdutoNoCarrinho,
  type ProdutoComEstoque,
} from "../lib/estoque";
import { lembrarClienteAnalytics, track } from "../lib/analytics";
import { dataKeyDeIso } from "../lib/lojaAgendamento";
import { buscarStatusLoja, type StatusLoja } from "../lib/lojaStatus";
import { supabase } from "../lib/supabase";
import { somarDeltasCombo } from "../lib/combos";
import {
  lerCelularLocalStorage,
  normalizarTelefoneParaSalvar,
  salvarCelularLocalStorage,
  telefoneDigitosCompleto,
} from "../lib/telefone";
import { urlCardapio } from "../lib/urlCardapio";
import { urlBoasVindasCardapio } from "../lib/modoCardapio";
import {
  lerTipoConsumo,
  montarOrigemIdentificadorPedido,
  rotuloModoConsumo,
} from "../lib/disponibilidadeProduto";
import { formatarDescricaoComQuebras } from "../lib/descricaoProduto.tsx";
import { cn } from "../lib/utils";
import { useCartStore } from "../store/useCartStore";

interface CarrinhoLateralProps {
  aberto: boolean;
  aoFechar: () => void;
  /** Número da mesa na URL (só identificação na cozinha) */
  mesa: string | null;
  rotuloDestino?: string;
}

type EtapaMobileCarrinho = "itens" | "identificacao";

export function CarrinhoLateral({
  aberto,
  aoFechar,
  mesa,
  rotuloDestino,
}: CarrinhoLateralProps) {
  const {
    itens,
    removerItem,
    alterarQuantidade,
    obterSubtotal,
    obterDescontoCupom,
    limparCarrinho,
    cuponsAplicados,
    aplicarCupom,
    removerCupom,
  } = useCartStore();

  const layoutSplitMedia = useLayoutCarrinhoSplit();
  const blackFriday = useBlackFriday();
  const [layoutSplit, setLayoutSplit] = useState(layoutSplitMedia);
  const navigate = useNavigate();
  const tipoConsumo = lerTipoConsumo();
  const destinoExibicao = rotuloDestino || (mesa ? `Mesa ${mesa}` : "Balcão");
  const textoDestinoCarrinho = [
    tipoConsumo ? rotuloModoConsumo(tipoConsumo) : null,
    mesa ? destinoExibicao : null,
  ]
    .filter(Boolean)
    .join(" · ") || "Seu pedido";
  const textoPagamento = "Pagamento no balcão/caixa";

  const [nomeCliente, setNomeCliente] = useState(
    () => localStorage.getItem("cliente_nome") || "",
  );
  const [celularCliente, setCelularCliente] = useState(() =>
    lerCelularLocalStorage(),
  );
  const [codigoCupom, setCodigoCupom] = useState("");
  const [validandoCupom, setValidandoCupom] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [etapaMobile, setEtapaMobile] = useState<EtapaMobileCarrinho>("itens");
  const [buscandoCliente, setBuscandoCliente] = useState(false);
  const [statusLoja, setStatusLoja] = useState<StatusLoja | null>(null);
  const [agendadoPara, setAgendadoPara] = useState<string | null>(null);
  const [diasAgendaveisOk, setDiasAgendaveisOk] = useState(true);
  const [dispCarrinho, setDispCarrinho] = useState<
    Record<string, DisponibilidadeEncomenda>
  >({});
  const [metaEstoque, setMetaEstoque] = useState<
    Record<string, ProdutoComEstoque>
  >({});
  const [restantesDia, setRestantesDia] = useState<Record<string, number>>(
    {},
  );
  const [clienteIdReconhecido, setClienteIdReconhecido] = useState<
    string | null
  >(null);
  const [cuponsCliente, setCuponsCliente] = useState<CupomCliente[]>([]);
  const [carregandoCuponsCliente, setCarregandoCuponsCliente] = useState(false);
  const [mostrarCuponsCliente, setMostrarCuponsCliente] = useState(false);

  // Consulta o horário de funcionamento sempre que o carrinho abre
  useEffect(() => {
    if (!aberto) return;
    let ativo = true;
    buscarStatusLoja().then((status) => {
      if (ativo) setStatusLoja(status);
    });
    return () => {
      ativo = false;
    };
  }, [aberto]);

  const lojaFechada = statusLoja !== null && !statusLoja.aberta;
  const minRetirada = useMemo(
    () => minimoRetiradaEncomendaCarrinho(itens),
    [itens],
  );
  const pisoProducao = useMemo(
    () => pisoProducaoEncomendaCarrinho(itens),
    [itens],
  );
  const temProdutoEncomenda = useMemo(
    () => carrinhoTemProdutoEncomenda(itens),
    [itens],
  );
  const exigeAgendamento = useMemo(
    () => carrinhoExigeAgendamentoEncomenda(itens) || lojaFechada,
    [itens, lojaFechada],
  );
  const mostrarSeletorHorario = temProdutoEncomenda || lojaFechada;

  useEffect(() => {
    if (!aberto) return;
    let cancelado = false;
    void (async () => {
      const ids = [...new Set(itens.map((i) => i.produtoId))];
      if (ids.length === 0) {
        setDispCarrinho({});
        setMetaEstoque({});
        return;
      }
      const { data: prods } = await supabase
        .from("produtos")
        .select(
          "id, controlar_estoque, quantidade_estoque, encomenda_programada",
        )
        .in("id", ids);
      if (cancelado) return;
      const meta: Record<string, ProdutoComEstoque> = {};
      const idsEnc: string[] = [];
      for (const p of prods || []) {
        meta[p.id as string] = p;
        if (p.encomenda_programada) idsEnc.push(p.id as string);
      }
      setMetaEstoque(meta);
      if (idsEnc.length === 0) {
        setDispCarrinho({});
        return;
      }
      try {
        const map = await buscarDisponibilidadeEncomendaLote(idsEnc);
        if (!cancelado) setDispCarrinho(map);
      } catch {
        if (!cancelado) setDispCarrinho({});
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [aberto, itens]);

  useEffect(() => {
    if (!aberto) return;
    let cancelado = false;
    void (async () => {
      const idsEnc = Object.keys(dispCarrinho);
      if (idsEnc.length === 0) {
        setRestantesDia({});
        return;
      }
      const precisa = idsEnc.some((id) => {
        const modoItem = itens.find((i) => i.produtoId === id)?.modoEncomenda;
        return pedidoUsaVagaEncomenda(agendadoPara, {
          estoquePronto: dispCarrinho[id]?.estoque_pronto,
          modoItem,
        });
      });
      if (!precisa) {
        setRestantesDia({});
        return;
      }
      const dataKey =
        dataKeyDeIso(agendadoPara) ||
        dataKeyDeIso(pisoProducao) ||
        dataKeyDeIso(new Date().toISOString());
      if (!dataKey) {
        setRestantesDia({});
        return;
      }
      try {
        const map = await buscarEncomendasRestantesNoDiaLote(idsEnc, dataKey);
        if (!cancelado) setRestantesDia(map);
      } catch {
        if (!cancelado) setRestantesDia({});
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [aberto, agendadoPara, dispCarrinho, itens, pisoProducao]);

  const maxLinhaCarrinho = (item: {
    idUnico: string;
    produtoId: string;
    quantidade: number;
    modoEncomenda?: "pronto" | "encomenda";
  }): number | null => {
    const meta = metaEstoque[item.produtoId] ?? {
      encomenda_programada: Boolean(item.modoEncomenda),
      controlar_estoque: true,
    };
    const disp = dispCarrinho[item.produtoId];
    const forcarEncomenda = pedidoUsaVagaEncomenda(agendadoPara, {
      estoquePronto: disp?.estoque_pronto,
      modoItem: item.modoEncomenda,
    });
    const maxTotal = obterQuantidadeMaximaCarrinho(meta, disp, {
      agendadoPara,
      restantesNoDia: forcarEncomenda
        ? (restantesDia[item.produtoId] ?? disp?.encomendas_restantes)
        : null,
      forcarEncomenda,
    });
    if (maxTotal == null) return null;
    const outros = quantidadeProdutoNoCarrinho(
      itens,
      item.produtoId,
      item.idUnico,
    );
    return Math.max(0, maxTotal - outros);
  };

  useRevalidarCupomCarrinho(celularCliente, nomeCliente, aberto);

  // Congela o layout enquanto o carrinho está aberto — teclado no tablet
  // altera viewport/orientation e fazia o split piscar.
  useEffect(() => {
    if (!aberto) {
      setLayoutSplit(layoutSplitMedia);
    }
  }, [aberto, layoutSplitMedia]);

  useEffect(() => {
    if (!aberto) setEtapaMobile("itens");
  }, [aberto]);

  useEffect(() => {
    localStorage.setItem("cliente_nome", nomeCliente);
    salvarCelularLocalStorage(celularCliente);
  }, [nomeCliente, celularCliente]);

  const reconhecerClientePorTelefone = async (celularFormatado: string) => {
    if (!telefoneDigitosCompleto(celularFormatado)) return;

    try {
      setBuscandoCliente(true);
      const cliente = await buscarClientePorCelular(celularFormatado);
      if (cliente) {
        setNomeCliente(cliente.nome);
        setClienteIdReconhecido(cliente.id);
        toast.success(`Olá de novo, ${cliente.nome.split(" ")[0]}!`);
      } else {
        setClienteIdReconhecido(null);
        setCuponsCliente([]);
        setMostrarCuponsCliente(false);
      }
    } catch {
      /* opcional — não bloqueia checkout */
    } finally {
      setBuscandoCliente(false);
    }
  };

  const handleCelularChange = (formatado: string) => {
    setCelularCliente(formatado);
    if (!telefoneDigitosCompleto(formatado)) {
      setClienteIdReconhecido(null);
      setCuponsCliente([]);
      setMostrarCuponsCliente(false);
      return;
    }
    void reconhecerClientePorTelefone(formatado);
  };

  useEffect(() => {
    if (!clienteIdReconhecido) {
      setCuponsCliente([]);
      setCarregandoCuponsCliente(false);
      return;
    }
    let ativo = true;
    setCarregandoCuponsCliente(true);
    void buscarCuponsDoCliente(clienteIdReconhecido)
      .then((lista) => {
        if (!ativo) return;
        setCuponsCliente(lista);
        if (lista.length > 0) setMostrarCuponsCliente(false);
      })
      .catch(() => {
        if (ativo) setCuponsCliente([]);
      })
      .finally(() => {
        if (ativo) setCarregandoCuponsCliente(false);
      });
    return () => {
      ativo = false;
    };
  }, [clienteIdReconhecido]);

  // Se o carrinho abrir com celular já salvo, reconhece o cliente.
  useEffect(() => {
    if (!aberto) return;
    if (!telefoneDigitosCompleto(celularCliente)) return;
    if (clienteIdReconhecido) return;
    void reconhecerClientePorTelefone(celularCliente);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir
  }, [aberto]);

  const subtotal = obterSubtotal();
  const descontoCupom = obterDescontoCupom();
  const infoBlackFriday = blackFriday.calcular(itens);
  const escolhaDesconto = escolherMaiorDesconto(
    infoBlackFriday.valor,
    descontoCupom,
  );
  const descontoPedido = escolhaDesconto.valor;
  const totalFinal = Math.max(0, subtotal - descontoPedido);

  const totalOriginal = itens.reduce((acc, item) => {
    const precoCheio = item.originalPrice || item.precoBase;
    const adicionais =
      item.adicionais?.reduce((soma, a) => soma + a.preco, 0) || 0;
    const deltas = somarDeltasCombo(item.escolhasCombo || []);
    return acc + (precoCheio + adicionais + deltas) * item.quantidade;
  }, 0);

  const economiaPromocional = Math.max(totalOriginal - subtotal, 0);
  const economia = totalOriginal - totalFinal;

  const alterarQuantidadeItem = (idUnico: string, novaQuantidade: number) => {
    const item = itens.find((i) => i.idUnico === idUnico);
    if (!item) return;
    if (novaQuantidade <= 0) {
      removerItem(idUnico);
      return;
    }
    if (item.modoEncomenda === "pronto" || item.modoEncomenda === "encomenda") {
      const maxLinha = maxLinhaCarrinho(item);
      if (maxLinha != null && novaQuantidade > maxLinha) {
        toast.error(
          maxLinha <= 0
            ? `Limite do dia atingido para ${item.nome}.`
            : `Máximo neste horário: ${maxLinha} de ${item.nome}.`,
        );
        return;
      }
    }
    alterarQuantidade(idUnico, novaQuantidade);
  };

  const handleAplicarCupom = async (codigo?: string) => {
    const codigoUsar = (codigo ?? codigoCupom).trim();
    if (!codigoUsar) {
      toast.error("Informe um código de cupom.");
      return;
    }
    if (!telefoneDigitosCompleto(celularCliente)) {
      toast.error("Informe o celular antes de aplicar o cupom.");
      return;
    }
    if (!nomeCliente.trim()) {
      toast.error("Informe o nome para vincular o cupom ao seu cadastro.");
      return;
    }

    try {
      setValidandoCupom(true);
      const celularNorm = normalizarTelefoneParaSalvar(celularCliente);
      const clienteId =
        clienteIdReconhecido ||
        (await upsertCliente(nomeCliente, celularNorm));

      const resultado = await validarCupom(codigoUsar, subtotal, clienteId);

      if (resultado.ok === false) {
        toast.error(resultado.erro);
        return;
      }

      const aplicado = aplicarCupom(resultado.cupom);
      if (!aplicado.ok) {
        toast.error(aplicado.erro);
        return;
      }
      if (aplicado.modo === "substituido") {
        toast.success(
          `Cupom ${resultado.cupom.codigo} aplicado (substituiu o anterior — cupons não acumulativos).`,
        );
      } else if (aplicado.modo === "empilhado") {
        toast.success(`Cupom ${resultado.cupom.codigo} combinado!`);
      } else {
        toast.success(`Cupom ${resultado.cupom.codigo} aplicado!`);
      }
      setCodigoCupom("");
      setMostrarCuponsCliente(false);
    } catch (erro: unknown) {
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      console.error("[ERRO - CUPOM]", mensagem);
      toast.error("Não foi possível validar o cupom.");
    } finally {
      setValidandoCupom(false);
    }
  };

  const finalizarPedido = async (e: React.FormEvent) => {
    e.preventDefault();
    if (itens.length === 0) return;

    // Revalida na hora do envio (o banco também bloqueia, isto é só UX)
    const statusAtual = await buscarStatusLoja();
    setStatusLoja(statusAtual);
    const fechada = statusAtual !== null && !statusAtual.aberta;
    if (fechada && !agendadoPara) {
      toast.error(
        statusAtual?.motivo ||
          "A loja está fechada. Escolha um horário para agendar.",
      );
      return;
    }
    if (exigeAgendamento && !agendadoPara) {
      toast.error("Escolha um horário para o pedido.");
      return;
    }
    if (!diasAgendaveisOk && (temProdutoEncomenda || fechada)) {
      toast.error("Não há horários disponíveis para agendar.");
      return;
    }

    if (!telefoneDigitosCompleto(celularCliente)) {
      toast.error("Informe um celular válido com DDD para enviar o pedido.");
      return;
    }

    if (!nomeCliente.trim()) {
      toast.error("Informe seu nome para enviar o pedido.");
      return;
    }

    const modoSessao = lerTipoConsumo();
    if (!modoSessao) {
      toast.error("Escolha se é para comer na loja ou para levar.");
      navigate(urlBoasVindasCardapio());
      return;
    }

    const itensResolvidos = itens.map((i) => {
      if (i.modoEncomenda !== "pronto" && i.modoEncomenda !== "encomenda") {
        return i;
      }
      return {
        ...i,
        modoEncomenda: modoEncomendaPorAgendamento(agendadoPara, {
          estoquePronto: i.modoEncomenda === "pronto" ? i.quantidade : 0,
          quantidade: i.quantidade,
          forcarEncomenda: i.modoEncomenda === "encomenda",
        }),
      };
    });

    const itensEncomenda = itensResolvidos.filter(
      (i) => i.modoEncomenda === "encomenda",
    );
    if (itensEncomenda.length > 0) {
      const linhas = resumoItensEncomenda(itensEncomenda);
      const ok = window.confirm(
        linhas.length > 0
          ? `Seu pedido inclui produto(s) sob encomenda:\n\n${linhas.join("\n")}\n\nConfirmar envio?`
          : "Seu pedido inclui produto(s) sob encomenda. Confirmar envio?",
      );
      if (!ok) return;
    }

    try {
      setEnviando(true);

      const celularSalvo = normalizarTelefoneParaSalvar(celularCliente);
      const clienteId = await upsertCliente(nomeCliente, celularSalvo);

      if (!clienteId) {
        throw new Error(
          "Não foi possível vincular seu cadastro. Verifique nome e celular.",
        );
      }

      const subtotalPedido = obterSubtotal();
      const bfAtual = await calcularDescontoBlackFridayAtual(itensResolvidos);
      const escolhaFinal = escolherMaiorDesconto(
        bfAtual.valor,
        obterDescontoCupom(),
      );
      const desconto = escolhaFinal.valor;
      const totalPedido = Math.max(0, subtotalPedido - desconto);
      const cuponsPedido =
        escolhaFinal.origem === "cupom" ? cuponsAplicados : [];
      const { origem, identificador } = montarOrigemIdentificadorPedido({
        mesa,
        modo: modoSessao,
      });

      // Tudo (pedido + itens + adicionais + combos + estoque + cupom) é
      // criado numa única transação no banco. Falhou, nada fica gravado.
      const pedido = await criarPedidoCompleto({
        cliente_nome: nomeCliente.trim(),
        cliente_celular: celularSalvo,
        cliente_id: clienteId,
        cupom_id: cuponsPedido[0]?.id || null,
        desconto,
        origem,
        identificador,
        total: totalPedido,
        valor_total: subtotalPedido,
        agendado_para: agendadoPara,
        itens: itensResolvidos.map((item) => ({
          produto_id: item.produtoId,
          quantidade: item.quantidade,
          preco_unitario: item.precoBase,
          observacoes: item.observacoes?.trim() || null,
          modo_consumo: modoSessao,
          modo_encomenda: item.modoEncomenda ?? null,
          adicionais: (item.adicionais ?? []).map((adc) => ({
            adicional_id: adc.id,
            preco_aplicado: adc.preco,
          })),
          combo_escolhas: (item.escolhasCombo ?? []).map((escolha) => ({
            grupo_id: escolha.grupoId,
            produto_escolhido_id: escolha.produtoId,
            nome_grupo: escolha.grupoNome,
            nome_produto: escolha.produtoNome,
            delta_preco: escolha.deltaPreco,
          })),
        })),
      });

      // totem é aparelho compartilhado: guardar mostraria o pedido ao próximo cliente
      if (origem !== "totem") guardarPedidoLocal(pedido.pedido_id);

      if (cuponsPedido.length > 0) {
        await anexarCuponsPedido(pedido.pedido_id, cuponsPedido);
      }

      lembrarClienteAnalytics(clienteId);
      track("order_created", {
        pedidoId: pedido.pedido_id,
        clienteId,
        props: {
          sequencia: pedido.sequencia_pedido,
          origem,
          total: totalPedido,
        },
      });

      limparCarrinho();
      setCodigoCupom("");
      setEtapaMobile("itens");
      aoFechar();

      localStorage.setItem("cliente_nome", nomeCliente.trim());
      salvarCelularLocalStorage(celularCliente);

      navigate(urlCardapio("pedido-enviado", window.location.search), {
        state: {
          nomeCliente: nomeCliente.trim(),
          sequenciaPedido: pedido.sequencia_pedido,
        },
      });
    } catch (erro: unknown) {
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      console.error("[ERRO CRÍTICO - CHECKOUT]", mensagem);
      toast.error(mensagemToastCliente(erro));
    } finally {
      setEnviando(false);
    }
  };

  const renderResumoFinanceiro = (
    tamanhoTotal: "normal" | "grande" = "normal",
  ) => (
    <div className="space-y-3">
      {lojaFechada && (
        <div className="rounded-xl bg-cookie-primary/10 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm font-semibold text-red-700 dark:text-red-300">
          Estamos fechados no momento
          {statusLoja?.motivo ? ` — ${statusLoja.motivo}` : ""}. Você pode
          agendar um horário abaixo.
        </div>
      )}
      {economiaPromocional > 0 && (
        <>
          <div className="flex justify-between text-gray-600 dark:text-gray-300 text-sm font-medium">
            <span>Subtotal (sem descontos)</span>
            <span>R$ {totalOriginal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-green-600 font-bold text-sm">
            <span>Economia Promocional</span>
            <span>- R$ {economiaPromocional.toFixed(2)}</span>
          </div>
        </>
      )}

      {descontoPedido > 0 && (
        <div className="flex justify-between text-green-600 font-bold text-sm">
          <span>
            {escolhaDesconto.origem === "black_friday"
              ? "Black Friday (50% no mais barato)"
              : cuponsAplicados.length > 1
                ? `Cupom (${cuponsAplicados.map((c) => c.codigo).join(" + ")})`
                : `Cupom ${cuponsAplicados[0]?.codigo ?? ""}`}
          </span>
          <span>- R$ {descontoPedido.toFixed(2)}</span>
        </div>
      )}
      {escolhaDesconto.origem === "black_friday" && descontoCupom > 0 && (
        <p className="text-[11px] text-zinc-500">
          O cupom ficou de fora: a Black Friday é maior e os dois não somam.
        </p>
      )}
      {escolhaDesconto.origem === "cupom" && infoBlackFriday.valor > 0 && (
        <p className="text-[11px] text-zinc-500">
          A Black Friday ficou de fora: o cupom é maior e os dois não somam.
        </p>
      )}

      <div className="flex justify-between items-end border-t border-gray-200 dark:border-[#2a2c30] pt-3">
        <span className="text-base font-bold text-gray-950 dark:text-white">
          Total a pagar
        </span>
        <span
          className={`font-black text-[#6b1d2a] ${tamanhoTotal === "grande" ? "text-3xl" : "text-2xl"}`}
        >
          R$ {totalFinal.toFixed(2)}
        </span>
      </div>
    </div>
  );

  const resumoCuponsDisponiveis = (() => {
    if (carregandoCuponsCliente) {
      return {
        titulo: "Buscando seus cupons…",
        detalhe: "Conferindo benefícios vinculados a este celular.",
      };
    }
    if (!clienteIdReconhecido) return null;
    if (cuponsCliente.length === 0) {
      return {
        titulo: "Nenhum cupom exclusivo agora",
        detalhe:
          "Este celular não tem cupom pessoal ativo. Você ainda pode digitar um código abaixo.",
      };
    }
    const qtd = cuponsCliente.length;
    const destaque = cuponsCliente[0];
    const outros = qtd > 1 ? ` e mais ${qtd - 1}` : "";
    return {
      titulo:
        qtd === 1
          ? "Você tem 1 cupom disponível"
          : `Você tem ${qtd} cupons disponíveis`,
      detalhe: `${destaque.codigo} — ${rotuloCupomResumo(destaque)}${outros}. Toque para ver e escolher.`,
    };
  })();

  const renderCampoCupom = () => (
    <div className="space-y-2">
      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">
        Cupom de desconto
      </label>

      {clienteIdReconhecido && resumoCuponsDisponiveis && (
        <button
          type="button"
          onClick={() => setMostrarCuponsCliente((v) => !v)}
          className={`w-full text-left rounded-xl border px-3.5 py-3 transition active:scale-[0.99] ${
            cuponsCliente.length > 0
              ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/30"
              : "border-gray-200 bg-gray-50 dark:border-[#323438] dark:bg-[#121212]"
          }`}
        >
          <div className="flex items-start gap-2.5">
            <span
              className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                cuponsCliente.length > 0
                  ? "bg-emerald-600 text-white"
                  : "bg-zinc-200 text-zinc-500 dark:bg-zinc-700 dark:text-zinc-300"
              }`}
            >
              <Ticket size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={`text-sm font-bold leading-snug ${
                  cuponsCliente.length > 0
                    ? "text-emerald-900 dark:text-emerald-200"
                    : "text-zinc-700 dark:text-zinc-200"
                }`}
              >
                {resumoCuponsDisponiveis.titulo}
              </p>
              <p
                className={`text-xs mt-0.5 leading-snug ${
                  cuponsCliente.length > 0
                    ? "text-emerald-800/80 dark:text-emerald-300/80"
                    : "text-zinc-500"
                }`}
              >
                {resumoCuponsDisponiveis.detalhe}
              </p>
              {cuponsCliente.length > 0 && (
                <p className="text-[11px] font-bold text-cookie-primary mt-1.5">
                  {mostrarCuponsCliente
                    ? "Ocultar lista ▲"
                    : "Ver cupons e escolher ▼"}
                </p>
              )}
            </div>
          </div>
        </button>
      )}

      {mostrarCuponsCliente && clienteIdReconhecido && (
        <div className="rounded-xl border border-gray-200 dark:border-[#323438] bg-gray-50 dark:bg-[#121212] p-3 space-y-2">
          {carregandoCuponsCliente ? (
            <p className="text-xs text-zinc-500">Buscando cupons…</p>
          ) : cuponsCliente.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Nenhum cupom exclusivo disponível neste celular.
            </p>
          ) : (
            cuponsCliente.map((c) => {
              const jaAplicado = cuponsAplicados.some((a) => a.id === c.id);
              const usosRestantes =
                c.limite_uso != null
                  ? Math.max(c.limite_uso - c.usos, 0)
                  : null;
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-[#1c1c1e] border border-gray-200 dark:border-[#323438] px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="font-mono font-black text-sm tracking-wide">
                      {c.codigo}
                    </p>
                    <p className="text-[11px] text-zinc-500 leading-snug">
                      {rotuloCupomResumo(c)}
                      {c.acumulativo ? " · acumulativo" : ""}
                      {c.valor_minimo
                        ? ` · mín. R$ ${c.valor_minimo.toFixed(2).replace(".", ",")}`
                        : ""}
                      {c.validade
                        ? ` · válido até ${new Date(c.validade).toLocaleDateString("pt-BR")}`
                        : ""}
                      {usosRestantes != null
                        ? ` · ${usosRestantes} uso(s) restante(s)`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={validandoCupom || jaAplicado}
                    onClick={() => void handleAplicarCupom(c.codigo)}
                    className="shrink-0 h-9 px-3 rounded-lg bg-cookie-primary hover:bg-cookie-primary-hover text-white text-xs font-bold disabled:opacity-50"
                  >
                    {jaAplicado ? "Aplicado" : "Usar"}
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {cuponsAplicados.length > 0 ? (
        <div className="space-y-2">
          {cuponsAplicados.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between gap-2 p-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800"
            >
              <div className="flex items-center gap-2 text-green-700 dark:text-green-400 font-bold text-sm">
                <Ticket size={16} />
                {c.codigo}
                {c.acumulativo && (
                  <span className="text-[10px] font-semibold uppercase tracking-wide opacity-70">
                    acumulativo
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  removerCupom(c.id);
                  setCodigoCupom("");
                }}
                className="text-xs font-bold text-cookie-primary hover:text-red-700"
              >
                Remover
              </button>
            </div>
          ))}
          {(cuponsAplicados.length === 0 ||
            cuponsAplicados.every((c) => c.acumulativo)) && (
            <p className="text-[11px] text-zinc-500">
              Cupons acumulativos podem ser combinados. Demais códigos
              substituem o atual.
            </p>
          )}
          {cuponsAplicados.every((c) => c.acumulativo) && (
            <div className="flex gap-2 pt-1">
              <InputTelaCheia
                modo="cupom"
                value={codigoCupom}
                onValorChange={setCodigoCupom}
                placeholder="Outro cupom acumulativo"
                className="flex-1 px-4 py-3 rounded-xl border border-gray-200 dark:border-[#323438] bg-gray-50 dark:bg-[#121212] text-gray-950 dark:text-white uppercase outline-none focus:ring-2 focus:ring-[#6b1d2a]"
              />
              <button
                type="button"
                disabled={validandoCupom || !codigoCupom.trim()}
                onClick={() => void handleAplicarCupom()}
                className="px-4 py-3 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-bold text-sm disabled:opacity-50"
              >
                +
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex gap-2">
          <InputTelaCheia
            modo="cupom"
            value={codigoCupom}
            onValorChange={setCodigoCupom}
            placeholder="Código promocional"
            className="flex-1 px-4 py-3 rounded-xl border border-gray-200 dark:border-[#323438] bg-gray-50 dark:bg-[#121212] text-gray-950 dark:text-white uppercase outline-none focus:ring-2 focus:ring-[#6b1d2a]"
          />
          <button
            type="button"
            onClick={() => void handleAplicarCupom()}
            disabled={!codigoCupom.trim() || validandoCupom}
            className="px-4 py-3 rounded-xl bg-gray-900 dark:bg-white text-white dark:text-gray-900 font-bold text-sm disabled:opacity-50"
          >
            {validandoCupom ? "..." : "Aplicar"}
          </button>
        </div>
      )}
    </div>
  );

  const renderCamposIdentificacao = () => (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
          Celular / WhatsApp *
        </label>
        <InputTelaCheia
          modo="tel"
          required
          autoComplete="tel"
          maxLength={15}
          placeholder="(00) 00000-0000"
          value={celularCliente}
          onValorChange={handleCelularChange}
          className="w-full px-4 py-3.5 text-base rounded-xl border border-gray-200 dark:border-[#323438] bg-gray-50 dark:bg-[#121212] text-gray-950 dark:text-white focus:ring-2 focus:ring-[#6b1d2a] focus:border-transparent transition-all outline-none"
        />
        {buscandoCliente && (
          <p className="text-xs text-gray-500 mt-1">Buscando cadastro...</p>
        )}
      </div>

      <div>
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1.5">
          Seu Nome *
        </label>
        <InputTelaCheia
          modo="texto"
          required
          placeholder="Como devemos te chamar?"
          value={nomeCliente}
          onValorChange={setNomeCliente}
          className="w-full px-4 py-3.5 text-base rounded-xl border border-gray-200 dark:border-[#323438] bg-gray-50 dark:bg-[#121212] text-gray-950 dark:text-white focus:ring-2 focus:ring-[#6b1d2a] focus:border-transparent transition-all outline-none"
          autoComplete="off"
        />
      </div>

      {renderCampoCupom()}

      {mostrarSeletorHorario && (
        <SeletorHorarioPedido
          titulo="Horário do pedido"
          naoAntesDe={minRetirada}
          pisoProducao={pisoProducao}
          exigirHorario={exigeAgendamento}
          permitirQuantoAntes={!lojaFechada && !carrinhoExigeAgendamentoEncomenda(itens)}
          value={agendadoPara}
          onChange={setAgendadoPara}
          onStatusLoja={setStatusLoja}
          onDiasCarregados={(n) => setDiasAgendaveisOk(n > 0)}
        />
      )}
    </div>
  );

  const renderListaItens = () =>
    itens.length === 0 ? (
      <div className="h-full flex flex-col items-center justify-center text-gray-400 dark:text-gray-600">
        <ShoppingBag size={64} className="mb-4 opacity-20" />
        <p className="text-lg font-medium">Seu carrinho está vazio.</p>
      </div>
    ) : (
      itens.map((item) => {
        const precoCheio = item.originalPrice || item.precoBase;
        const temDesconto = precoCheio > item.precoBase;
        const totalAdicionais =
          item.adicionais?.reduce((acc, a) => acc + a.preco, 0) || 0;
        const totalDeltas = somarDeltasCombo(item.escolhasCombo || []);
        const valorExibicaoFinal =
          (item.precoBase + totalAdicionais + totalDeltas) * item.quantidade;
        const valorExibicaoOriginal =
          (precoCheio + totalAdicionais + totalDeltas) * item.quantidade;

        return (
          <div
            key={item.idUnico}
            className="bg-white dark:bg-[#1c1c1e] p-4 md:landscape:p-5 rounded-2xl flex gap-4 md:landscape:gap-5 shadow-sm border border-gray-200 dark:border-[#2a2c30]"
          >
            <div className="w-20 h-20 md:landscape:w-28 md:landscape:h-28 rounded-xl overflow-hidden bg-gray-100 dark:bg-[#121212] shrink-0 relative">
              <img
                src={item.imagem || "/placeholder.jpg"}
                alt={item.nome}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex-1 flex flex-col min-w-0">
              <div className="flex justify-between items-start mb-1 gap-2">
                <div className="min-w-0">
                  <h3 className="font-extrabold text-gray-950 dark:text-white text-sm md:landscape:text-lg leading-tight">
                    {item.nome}
                  </h3>
                  {item.descricao && (
                    <p className="mt-1 text-xs md:landscape:text-sm text-gray-600 dark:text-gray-400 leading-snug line-clamp-2 whitespace-pre-line">
                      {formatarDescricaoComQuebras(item.descricao)}
                    </p>
                  )}
                  {item.ehBrinde && (
                    <span className="inline-flex items-center gap-1 mt-1 text-[0.625rem] md:landscape:text-xs font-black uppercase tracking-wide text-green-700 dark:text-green-400 bg-green-100 dark:bg-green-900/30 px-2 py-0.5 rounded-full">
                      <Gift size={10} /> Brinde
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removerItem(item.idUnico)}
                  className="text-gray-400 hover:text-red-500 transition-colors p-1 shrink-0"
                  title="Remover Item"
                >
                  <Trash2 size={18} className="md:landscape:w-5 md:landscape:h-5" />
                </button>
              </div>

              {item.escolhasCombo && item.escolhasCombo.length > 0 && (
                <div className="text-xs md:landscape:text-sm text-gray-700 dark:text-gray-300 mb-2 space-y-0.5 font-medium">
                  {item.escolhasCombo.map((escolha, idx) => (
                    <p key={`${escolha.grupoId}-${escolha.opcaoId}-${idx}`}>
                      {escolha.grupoNome}: {escolha.produtoNome}
                      {escolha.deltaPreco > 0 && (
                        <span className="opacity-80">
                          {" "}
                          (+R$ {escolha.deltaPreco.toFixed(2)})
                        </span>
                      )}
                    </p>
                  ))}
                </div>
              )}

              {item.adicionais && item.adicionais.length > 0 && (
                <div className="text-xs md:landscape:text-sm text-gray-700 dark:text-gray-300 mb-2 space-y-0.5 font-medium">
                  {item.adicionais.map((adc) => (
                    <p key={adc.id}>
                      + {adc.nome}{" "}
                      <span className="opacity-80">
                        (R$ {adc.preco.toFixed(2)})
                      </span>
                    </p>
                  ))}
                </div>
              )}

              <div className="mt-auto flex items-center justify-between gap-2">
                <div className="flex items-center bg-gray-50 dark:bg-[#2a2c30] rounded-lg border border-gray-200 dark:border-transparent">
                  <button
                    type="button"
                    onClick={() =>
                      alterarQuantidadeItem(item.idUnico, item.quantidade - 1)
                    }
                    className="p-1.5 md:landscape:p-2 text-gray-600 dark:text-gray-300 active:scale-95"
                  >
                    <Minus size={14} className="md:landscape:w-4 md:landscape:h-4" />
                  </button>
                  <span className="w-6 md:landscape:w-8 text-center text-sm md:landscape:text-base font-bold text-gray-950 dark:text-white">
                    {item.quantidade}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      alterarQuantidadeItem(item.idUnico, item.quantidade + 1)
                    }
                    disabled={(() => {
                      if (
                        item.modoEncomenda !== "pronto" &&
                        item.modoEncomenda !== "encomenda"
                      ) {
                        return false;
                      }
                      const max = maxLinhaCarrinho(item);
                      return max != null && item.quantidade >= max;
                    })()}
                    className="p-1.5 md:landscape:p-2 text-gray-600 dark:text-gray-300 active:scale-95 disabled:opacity-40"
                  >
                    <Plus size={14} className="md:landscape:w-4 md:landscape:h-4" />
                  </button>
                </div>

                <div className="text-right flex items-center gap-2">
                  {temDesconto && (
                    <span className="text-xs md:landscape:text-sm font-medium text-gray-400 line-through hidden sm:inline">
                      R$ {valorExibicaoOriginal.toFixed(2)}
                    </span>
                  )}
                  <span className="font-black text-gray-950 dark:text-white md:landscape:text-lg">
                    R$ {valorExibicaoFinal.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })
    );

  const layoutCompacto = !layoutSplit;
  const mostrarLista = layoutCompacto ? etapaMobile === "itens" : true;
  const mostrarIdentificacaoCompacta =
    layoutCompacto && etapaMobile === "identificacao";

  return (
    <AnimatePresence>
      {aberto && (
        <motion.div
          initial={
            layoutSplit
              ? { opacity: 0, x: "100%" }
              : { opacity: 0, y: "100%" }
          }
          animate={{ opacity: 1, x: 0, y: 0 }}
          exit={
            layoutSplit
              ? { opacity: 0, x: "100%" }
              : { opacity: 0, y: "100%" }
          }
          transition={{ type: "spring", damping: 25, stiffness: 200 }}
          className={cn(
            "fixed inset-0 z-50 bg-gray-50 dark:bg-[#121212] flex overflow-hidden transition-colors duration-300",
            layoutSplit ? "flex-row" : "flex-col",
          )}
        >
          {mostrarLista && (
            <div
              className={cn(
                "flex flex-col flex-1 min-h-0 min-w-0 bg-gray-50 dark:bg-[#121212] border-gray-200 dark:border-[#2a2c30]",
                layoutSplit
                  ? "w-[52%] lg:w-[58%] h-full border-b-0 border-r"
                  : "border-b",
              )}
            >
              <div className="flex items-center justify-between p-4 md:landscape:p-6 lg:landscape:p-8 bg-white dark:bg-[#181a1b] shadow-sm z-10 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={aoFechar}
                    className="p-2 bg-gray-100 dark:bg-[#2a2c30] rounded-full text-gray-900 dark:text-white hover:bg-gray-200 dark:hover:bg-[#323438] active:scale-95 transition-all shrink-0"
                  >
                    <X size={20} />
                  </button>
                  <div className="min-w-0">
                    <h2 className="text-lg md:landscape:text-2xl font-extrabold text-gray-950 dark:text-white flex items-center gap-2">
                      <ShoppingBag className="text-[#6b1d2a] shrink-0" /> Meu
                      Pedido
                    </h2>
                    <p className="text-xs text-gray-600 dark:text-gray-300 font-medium truncate">
                      {textoDestinoCarrinho}
                    </p>
                  </div>
                </div>
                <div className="bg-gray-100 dark:bg-[#2a2c30] px-3 py-1.5 rounded-lg text-sm font-bold text-gray-700 dark:text-gray-200 shrink-0">
                  {itens.length} {itens.length === 1 ? "Item" : "Itens"}
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 md:landscape:p-6 lg:landscape:p-8 space-y-4 hide-scrollbar">
                {renderListaItens()}
              </div>

              {!layoutSplit && (
              <div className="shrink-0 border-t border-gray-200 dark:border-[#2a2c30] bg-white dark:bg-[#181a1b] p-4 shadow-[0_-8px_24px_rgba(0,0,0,0.08)]">
                {renderResumoFinanceiro()}
                <button
                  type="button"
                  onClick={() => setEtapaMobile("identificacao")}
                  disabled={itens.length === 0}
                  className="w-full mt-4 bg-[#6b1d2a] hover:bg-[#541622] disabled:bg-gray-300 dark:disabled:bg-[#2a2c30] disabled:text-gray-500 text-white font-bold py-4 px-6 rounded-2xl flex items-center justify-center gap-3 active:scale-[0.98] transition-all shadow-lg shadow-[#6b1d2a]/20"
                >
                  <span>Enviar pedido</span>
                  <ArrowRight size={20} />
                </button>
              </div>
              )}
            </div>
          )}

          {mostrarIdentificacaoCompacta && (
            <div className="flex flex-col flex-1 min-h-0 min-w-0 bg-white dark:bg-[#181a1b]">
              <div className="flex items-center gap-3 p-4 border-b border-gray-200 dark:border-[#2a2c30] shrink-0">
                <button
                  type="button"
                  onClick={() => setEtapaMobile("itens")}
                  className="p-2 bg-gray-100 dark:bg-[#2a2c30] rounded-full text-gray-900 dark:text-white active:scale-95 transition-all"
                >
                  <ArrowLeft size={20} />
                </button>
                <div>
                  <h2 className="text-lg font-extrabold text-gray-950 dark:text-white">
                    Identificação
                  </h2>
                  <p className="text-xs text-gray-600 dark:text-gray-300 font-medium">
                    Celular primeiro — cupom e cadastro usam ele como
                    identificador
                    {mesa ? ` · ${destinoExibicao}` : ""}
                  </p>
                </div>
              </div>

              <form
                onSubmit={finalizarPedido}
                className="flex flex-col flex-1 min-h-0"
              >
                <div className="flex-1 overflow-y-auto p-4 space-y-6 hide-scrollbar">
                  {renderCamposIdentificacao()}

                  {economia > 0 && (
                    <div className="bg-green-50 dark:bg-green-900/10 border border-green-100 dark:border-green-900/30 rounded-xl p-4 flex items-start gap-3">
                      <Tag
                        className="text-green-600 dark:text-green-500 mt-0.5"
                        size={18}
                      />
                      <div>
                        <h4 className="text-sm font-bold text-green-800 dark:text-green-400">
                          Descontos Aplicados
                        </h4>
                        <p className="text-xs text-green-700 dark:text-green-500/80 mt-1">
                          Você está economizando R$ {economia.toFixed(2)} neste
                          pedido.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="shrink-0 p-4 border-t border-gray-200 dark:border-[#2a2c30] bg-white dark:bg-[#181a1b]">
                  {renderResumoFinanceiro("grande")}
                  <button
                    type="submit"
                    disabled={
                      itens.length === 0 ||
                      enviando ||
                      (lojaFechada && !agendadoPara)
                    }
                    className="w-full mt-4 bg-[#6b1d2a] hover:bg-[#541622] disabled:bg-gray-300 dark:disabled:bg-[#2a2c30] disabled:text-gray-500 text-white font-bold py-4 px-6 rounded-2xl flex items-center justify-center gap-3 active:scale-[0.98] transition-all shadow-lg shadow-[#6b1d2a]/20"
                  >
                    {enviando ? (
                      <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>Enviar para Cozinha</span>
                        <ArrowRight size={20} />
                      </>
                    )}
                  </button>
                  <div className="mt-3 flex items-center justify-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                    <ShieldCheck size={14} /> {textoPagamento}
                  </div>
                </div>
              </form>
            </div>
          )}

          <div
            className={cn(
              "min-w-0 flex-col bg-white dark:bg-[#181a1b] shadow-2xl z-20",
              layoutSplit
                ? "flex w-[48%] lg:w-[42%] h-full"
                : "hidden",
            )}
          >
            <form
              onSubmit={finalizarPedido}
              className="flex flex-col flex-1 min-h-0"
            >
              <div className="flex-1 min-h-0 overflow-y-auto p-5 md:landscape:p-6 lg:landscape:p-8 space-y-5 hide-scrollbar">
                <div>
                  <h3 className="text-lg font-extrabold text-gray-950 dark:text-white mb-1">
                    Identificação
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-300 mb-4 font-medium">
                    Informe o celular (identificador) e o nome. Cupom exige os
                    dois.
                    {mesa ? ` Pedido vinculado à ${destinoExibicao}.` : ""}
                  </p>
                  {renderCamposIdentificacao()}
                </div>

                {economia > 0 && (
                  <div className="bg-green-50 dark:bg-green-900/10 border border-green-100 dark:border-green-900/30 rounded-xl p-4 flex items-start gap-3">
                    <Tag
                      className="text-green-600 dark:text-green-500 mt-0.5"
                      size={18}
                    />
                    <div>
                      <h4 className="text-sm font-bold text-green-800 dark:text-green-400">
                        Descontos Aplicados
                      </h4>
                      <p className="text-xs text-green-700 dark:text-green-500/80 mt-1">
                        Você está economizando R$ {economia.toFixed(2)} neste
                        pedido.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="shrink-0 p-5 md:landscape:p-6 lg:landscape:p-8 border-t border-gray-100 dark:border-[#2a2c30] bg-white dark:bg-[#181a1b]">
                {renderResumoFinanceiro("grande")}
                <button
                  type="submit"
                  disabled={
                    itens.length === 0 ||
                    enviando ||
                    (lojaFechada && !agendadoPara)
                  }
                  className="w-full mt-4 md:landscape:mt-5 bg-[#6b1d2a] hover:bg-[#541622] disabled:bg-gray-300 dark:disabled:bg-[#2a2c30] disabled:text-gray-500 text-white font-bold py-4 px-6 rounded-2xl flex items-center justify-center gap-3 active:scale-[0.98] transition-all shadow-lg shadow-[#6b1d2a]/20"
                >
                  {enviando ? (
                    <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <span className="text-sm lg:landscape:text-base">
                        Enviar Pedido para Cozinha
                      </span>
                      <ArrowRight size={20} className="shrink-0" />
                    </>
                  )}
                </button>
                <div className="mt-3 md:landscape:mt-4 flex items-center justify-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                  <ShieldCheck size={14} /> {textoPagamento}.
                </div>
              </div>
            </form>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
