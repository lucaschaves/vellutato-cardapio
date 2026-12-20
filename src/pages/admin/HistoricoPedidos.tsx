import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, History, Loader2, Search } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AdminPageShell } from "../../components/AdminPageShell";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "../../components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";
import {
  formatarDataHora,
  formatarMoeda,
  obterClasseStatus,
  obterInicioPeriodo,
  obterValorPedido,
  STATUS_PEDIDO_LABEL,
  type PeriodoRelatorio,
} from "../../lib/pedidosAdmin";
import { rotuloDiaHoraAgendada, situacaoPagamentoEvento } from "../../lib/encomenda";
import { cobrancaPendenteEvento, rotuloQuantoPago } from "../../lib/pedidoEvento";
import { registrarRestanteRecebido } from "../../lib/restanteEvento";
import { supabase } from "../../lib/supabase";

interface ItemHistorico {
  id: string;
  quantidade: number;
  preco_unitario: number;
  observacoes: string | null;
  produtos: { nome: string } | null;
  pedido_item_adicionais: Array<{
    preco_aplicado: number;
    adicionais: { nome: string } | null;
  }>;
}

interface PedidoHistorico {
  id: string;
  sequencia_pedido: number;
  cliente_nome: string;
  cliente_celular: string | null;
  cliente_id: string | null;
  identificador: string;
  origem: string;
  status: string;
  total: number | null;
  valor_total: number | null;
  desconto_aplicado: number | null;
  taxa_entrega: number | null;
  desconto_frete: number | null;
  acrescimo_clima: number | null;
  subtotal_itens: number | null;
  criado_em: string;
  status_pagamento: string | null;
  agendado_para: string | null;
  observacao_pedido?: string | null;
  evento_json: {
    colecao?: string | null;
    percentual_entrada?: number;
    valor_entrada?: number;
    valor_restante?: number;
    restante_recebido_em?: string;
  } | null;
  cupons: { codigo: string; tipo: string; valor: number } | null;
  pedido_itens: ItemHistorico[];
}

const PERIODOS: { id: PeriodoRelatorio; label: string }[] = [
  { id: "hoje", label: "Hoje" },
  { id: "7dias", label: "7 dias" },
  { id: "30dias", label: "30 dias" },
  { id: "todos", label: "Todos" },
];

const FILTROS_STATUS = [
  { id: "todos", label: "Todos os status" },
  { id: "pendente", label: "Pendente" },
  { id: "em_producao", label: "Em produção" },
  { id: "pronto", label: "Pronto" },
  { id: "entregue", label: "Entregue" },
  { id: "pago", label: "Pago" },
  { id: "cancelado", label: "Cancelado" },
];

const FILTROS_ENCOMENDA = [
  { id: "todas", label: "Todos os pedidos" },
  { id: "natal", label: "Natal" },
  { id: "eventos", label: "Eventos" },
  { id: "falta", label: "Falta receber o restante" },
];

const ITENS_POR_PAGINA = 10;

function gerarPaginasVisiveis(
  paginaAtual: number,
  totalPaginas: number,
): Array<number | "ellipsis"> {
  if (totalPaginas <= 7) {
    return Array.from({ length: totalPaginas }, (_, i) => i + 1);
  }

  const paginas: Array<number | "ellipsis"> = [1];

  if (paginaAtual > 3) paginas.push("ellipsis");

  const inicio = Math.max(2, paginaAtual - 1);
  const fim = Math.min(totalPaginas - 1, paginaAtual + 1);
  for (let p = inicio; p <= fim; p++) paginas.push(p);

  if (paginaAtual < totalPaginas - 2) paginas.push("ellipsis");

  paginas.push(totalPaginas);
  return paginas;
}

export function HistoricoPedidos() {
  const [pedidos, setPedidos] = useState<PedidoHistorico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [termoBusca, setTermoBusca] = useState("");
  const [periodo, setPeriodo] = useState<PeriodoRelatorio>("hoje");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [filtroEncomenda, setFiltroEncomenda] = useState("todas");
  const [recebendo, setRecebendo] = useState<string | null>(null);
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const [pagina, setPagina] = useState(1);

  const carregarHistorico = useCallback(async () => {
    try {
      setCarregando(true);

      let query = supabase
        .from("pedidos")
        .select(
          `
          id, sequencia_pedido, cliente_nome, cliente_celular, cliente_id,
          identificador, origem, status, total, valor_total, desconto_aplicado,
          taxa_entrega, desconto_frete, acrescimo_clima, subtotal_itens, criado_em,
          status_pagamento, agendado_para, evento_json, observacao_pedido,
          cupons!cupom_id ( codigo, tipo, valor ),
          pedido_itens (
            id, quantidade, preco_unitario, observacoes,
            produtos ( nome ),
            pedido_item_adicionais (
              preco_aplicado,
              adicionais ( nome )
            )
          )
        `,
        )
        .order("criado_em", { ascending: false })
        .limit(500);

      // Encomendas são feitas dias antes: ao filtrar por elas, o período não corta.
      const inicio = filtroEncomenda === "todas" ? obterInicioPeriodo(periodo) : null;
      if (filtroEncomenda !== "todas") query = query.eq("origem", "evento");
      if (filtroEncomenda === "falta") query = query.eq("status_pagamento", "sinal");
      if (filtroEncomenda === "natal") query = query.eq("evento_json->>colecao", "natal");
      if (filtroEncomenda === "eventos") query = query.is("evento_json->>colecao", null);
      if (inicio) {
        query = query.gte("criado_em", inicio);
      }

      if (filtroStatus !== "todos") {
        query = query.eq("status", filtroStatus);
      }

      const { data, error } = await query;
      if (error) throw error;

      setPedidos(
        ((data as unknown as PedidoHistorico[]) || []).map((p) => ({
          ...p,
          pedido_itens: p.pedido_itens || [],
        })),
      );
    } catch (erro: unknown) {
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      console.error("[ERRO - HISTÓRICO]", mensagem);
      toast.error("Falha ao carregar o histórico de pedidos.");
    } finally {
      setCarregando(false);
    }
  }, [filtroStatus, periodo, filtroEncomenda]);

  useEffect(() => {
    void carregarHistorico();
  }, [carregarHistorico]);

  useEffect(() => {
    setPagina(1);
    setExpandidoId(null);
  }, [termoBusca, periodo, filtroStatus, filtroEncomenda]);

  const pedidosFiltrados = useMemo(() => {
    const termo = termoBusca.trim().toLowerCase();
    // Já vem do banco do mais recente para o mais antigo
    if (!termo) return pedidos;

    return pedidos.filter((pedido) => {
      const campos = [
        pedido.cliente_nome,
        pedido.cliente_celular || "",
        pedido.identificador,
        String(pedido.sequencia_pedido),
        pedido.cupons?.codigo || "",
        pedido.pedido_itens.map((item) => item.produtos?.nome || "").join(" "),
      ];

      return campos.some((campo) => campo.toLowerCase().includes(termo));
    });
  }, [pedidos, termoBusca]);

  const totalPaginas = Math.max(
    1,
    Math.ceil(pedidosFiltrados.length / ITENS_POR_PAGINA),
  );

  useEffect(() => {
    if (pagina > totalPaginas) setPagina(totalPaginas);
  }, [pagina, totalPaginas]);

  const pedidosPagina = useMemo(() => {
    const inicio = (pagina - 1) * ITENS_POR_PAGINA;
    return pedidosFiltrados.slice(inicio, inicio + ITENS_POR_PAGINA);
  }, [pedidosFiltrados, pagina]);

  const paginasVisiveis = useMemo(
    () => gerarPaginasVisiveis(pagina, totalPaginas),
    [pagina, totalPaginas],
  );

  const receberRestante = async (pedido: PedidoHistorico) => {
    const valor = formatarMoeda(cobrancaPendenteEvento(pedido)?.restante ?? 0);
    if (!window.confirm(`Confirma que recebeu ${valor} do pedido #${pedido.sequencia_pedido}?`)) return;
    setRecebendo(pedido.id);
    const erro = await registrarRestanteRecebido(pedido);
    setRecebendo(null);
    if (erro) toast.error(erro);
    else toast.success("Restante registrado como recebido.");
    void carregarHistorico();
  };

  const irParaPagina = (nova: number) => {
    setPagina(Math.min(totalPaginas, Math.max(1, nova)));
    setExpandidoId(null);
  };

  return (
    <AdminPageShell
      title={
        <h1 className="flex items-center gap-2">
          <History size={28} className="text-cookie-primary" />
          Histórico de Pedidos
        </h1>
      }
      description="Consulte pedidos finalizados, pagos e em andamento — do mais recente ao mais antigo."
      actions={
        <>
          <div className="relative w-full sm:w-80">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              size={16}
            />
            <Input
              placeholder="Buscar cliente, mesa ou produto..."
              value={termoBusca}
              onChange={(evento) => setTermoBusca(evento.target.value)}
              className="pl-9 dark:bg-[#1a1815]"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {PERIODOS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPeriodo(item.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                  periodo === item.id
                    ? "bg-cookie-primary text-white border-cookie-primary"
                    : "bg-white dark:bg-surface-dark border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <select
            aria-label="Tipo de pedido"
            value={filtroEncomenda}
            onChange={(e) => setFiltroEncomenda(e.target.value)}
            className="h-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1a1815] px-3 text-sm text-gray-900 dark:text-white"
          >
            {FILTROS_ENCOMENDA.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
          <select
            value={filtroStatus}
            onChange={(evento) => setFiltroStatus(evento.target.value)}
            className="h-10 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#1a1815] px-3 text-sm text-gray-900 dark:text-white"
          >
            {FILTROS_STATUS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </>
      }
      contentClassName="space-y-6"
    >
      {carregando ? (
        <div className="flex justify-center py-20">
          <Loader2 className="animate-spin text-cookie-primary" size={40} />
        </div>
      ) : pedidosFiltrados.length === 0 ? (
        <div className="text-center py-20 text-gray-500 bg-white dark:bg-surface-dark rounded-xl border border-dashed dark:border-gray-800">
          <History size={48} className="mx-auto mb-3 opacity-20" />
          <p className="text-lg font-medium">Nenhum pedido encontrado.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="border rounded-xl dark:border-gray-800 bg-white dark:bg-surface-dark shadow-sm overflow-hidden">
            <Table>
              <TableHeader className="bg-gray-50/80 dark:bg-gray-900/40">
                <TableRow>
                  <TableHead className="w-10" />
                  <TableHead>Pedido</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead className="text-right">Itens</TableHead>
                  <TableHead className="text-right pr-4">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pedidosPagina.map((pedido) => {
                  const expandido = expandidoId === pedido.id;
                  const totalItens = pedido.pedido_itens.reduce(
                    (acc, item) => acc + item.quantidade,
                    0,
                  );
                  const somaProdutosCalculada = pedido.pedido_itens.reduce(
                    (acc, item) => {
                      const adicionais = (
                        item.pedido_item_adicionais || []
                      ).reduce((s, a) => s + Number(a.preco_aplicado || 0), 0);
                      return (
                        acc +
                        Number(item.preco_unitario || 0) * item.quantidade +
                        adicionais
                      );
                    },
                    0,
                  );
                  const subtotalProdutos =
                    pedido.subtotal_itens != null
                      ? Number(pedido.subtotal_itens)
                      : somaProdutosCalculada;
                  const taxaEntrega = Number(pedido.taxa_entrega || 0);
                  const descontoFrete = Number(pedido.desconto_frete || 0);
                  const acrescimoClima = Number(pedido.acrescimo_clima || 0);
                  const desconto = Number(pedido.desconto_aplicado || 0);

                  return (
                    <Fragment key={pedido.id}>
                      <TableRow
                        className="cursor-pointer"
                        onClick={() =>
                          setExpandidoId(expandido ? null : pedido.id)
                        }
                      >
                        <TableCell className="w-10 text-gray-400">
                          {expandido ? (
                            <ChevronUp size={16} />
                          ) : (
                            <ChevronDown size={16} />
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <span className="font-black text-gray-900 dark:text-white">
                              #{pedido.sequencia_pedido}
                            </span>
                            <div className="flex flex-wrap gap-1">
                              <Badge variant="outline" className="text-[10px]">
                                {pedido.identificador}
                              </Badge>
                              {pedido.origem === "evento" && (
                                <Badge className="bg-amber-100 text-amber-900 border-0 text-[10px]">
                                  {pedido.evento_json?.colecao === "natal" ? "Natal" : "Evento"}
                                </Badge>
                              )}
                              {rotuloQuantoPago(pedido) && (
                                <Badge
                                  className={`text-white border-0 text-[10px] ${
                                    rotuloQuantoPago(pedido)?.parcial ? "bg-red-600" : "bg-emerald-600"
                                  }`}
                                >
                                  {rotuloQuantoPago(pedido)?.texto}
                                </Badge>
                              )}
                              {pedido.cupons && (
                                <Badge className="bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300 border-0 text-[10px]">
                                  {pedido.cupons.codigo}
                                </Badge>
                              )}
                              {desconto > 0 && (
                                <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 border-0 text-[10px]">
                                  Desconto -{formatarMoeda(desconto)}
                                </Badge>
                              )}
                              {descontoFrete > 0 && (
                                <Badge className="bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-300 border-0 text-[10px]">
                                  Frete -{formatarMoeda(descontoFrete)}
                                </Badge>
                              )}
                              {acrescimoClima > 0 && (
                                <Badge className="bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300 border-0 text-[10px]">
                                  Chuva +{formatarMoeda(acrescimoClima)}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900 dark:text-white truncate max-w-[180px]">
                              {pedido.cliente_id ? (
                                <Link
                                  to={`/admin/clientes/${pedido.cliente_id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="underline decoration-dotted underline-offset-4 hover:text-cookie-primary"
                                  title="Abrir cadastro do cliente"
                                >
                                  {pedido.cliente_nome}
                                </Link>
                              ) : (
                                pedido.cliente_nome
                              )}
                            </p>
                            {pedido.cliente_celular && (
                              <p className="text-xs text-gray-500">
                                {pedido.cliente_celular}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${obterClasseStatus(pedido.status)}`}
                          >
                            {STATUS_PEDIDO_LABEL[pedido.status] ||
                              pedido.status}
                          </span>
                        </TableCell>
                        <TableCell className="capitalize text-gray-600 dark:text-gray-300">
                          {pedido.origem}
                        </TableCell>
                        <TableCell className="text-gray-600 dark:text-gray-300 whitespace-nowrap">
                          {formatarDataHora(pedido.criado_em)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-gray-600 dark:text-gray-300">
                          {totalItens}
                        </TableCell>
                        <TableCell className="text-right pr-4 font-black text-cookie-accent tabular-nums whitespace-nowrap">
                          {formatarMoeda(obterValorPedido(pedido))}
                        </TableCell>
                      </TableRow>

                      {expandido && (
                        <TableRow className="hover:bg-transparent">
                          <TableCell
                            colSpan={8}
                            className="bg-gray-50/80 dark:bg-[#1a1815] p-4"
                          >
                            <div className="space-y-3">
                              {pedido.observacao_pedido && (
                                <p className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-700">
                                  Obs. do pedido: {pedido.observacao_pedido}
                                </p>
                              )}
                              {situacaoPagamentoEvento(pedido) && (
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                                  <div>
                                    {pedido.agendado_para && (
                                      <p className="font-bold">
                                        Retirada: {rotuloDiaHoraAgendada(pedido.agendado_para)}
                                      </p>
                                    )}
                                    <p>{situacaoPagamentoEvento(pedido)?.texto}</p>
                                  </div>
                                  {situacaoPagamentoEvento(pedido)?.pendente && pedido.status !== "cancelado" && (
                                    <button
                                      type="button"
                                      disabled={recebendo === pedido.id}
                                      onClick={() => void receberRestante(pedido)}
                                      className="rounded-lg bg-red-700 px-4 py-2 font-bold text-white disabled:opacity-50"
                                    >
                                      Recebi o restante
                                    </button>
                                  )}
                                </div>
                              )}
                              <div className="text-sm text-gray-600 dark:text-gray-400 space-y-1 rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-surface-dark p-3">
                                <p className="flex justify-between gap-4">
                                  <span>Produtos</span>
                                  <span className="tabular-nums font-medium text-gray-900 dark:text-white">
                                    {formatarMoeda(subtotalProdutos)}
                                  </span>
                                </p>
                                {(taxaEntrega > 0 ||
                                  descontoFrete > 0 ||
                                  acrescimoClima > 0) && (
                                  <>
                                    <p className="flex justify-between gap-4">
                                      <span>Frete cobrado</span>
                                      <span className="tabular-nums font-medium text-gray-900 dark:text-white">
                                        {formatarMoeda(taxaEntrega)}
                                      </span>
                                    </p>
                                    {acrescimoClima > 0 && (
                                      <p className="flex justify-between gap-4 text-sky-700 dark:text-sky-400 pl-2 text-xs">
                                        <span>Acréscimo chuva</span>
                                        <span className="tabular-nums">
                                          +{formatarMoeda(acrescimoClima)}
                                        </span>
                                      </p>
                                    )}
                                    {descontoFrete > 0 && (
                                      <p className="flex justify-between gap-4 text-emerald-600 dark:text-emerald-400 pl-2 text-xs">
                                        <span>Desconto no frete</span>
                                        <span className="tabular-nums">
                                          -{formatarMoeda(descontoFrete)}
                                        </span>
                                      </p>
                                    )}
                                  </>
                                )}
                                {desconto > 0 && (
                                  <p className="flex justify-between gap-4 text-green-600 dark:text-green-400 font-medium">
                                    <span>
                                      Desconto cupom
                                      {pedido.cupons
                                        ? ` (${pedido.cupons.codigo})`
                                        : ""}
                                    </span>
                                    <span className="tabular-nums">
                                      -{formatarMoeda(desconto)}
                                    </span>
                                  </p>
                                )}
                                <p className="flex justify-between gap-4 border-t border-gray-200 dark:border-gray-700 pt-1.5 font-bold text-gray-900 dark:text-white">
                                  <span>Total</span>
                                  <span className="tabular-nums">
                                    {formatarMoeda(obterValorPedido(pedido))}
                                  </span>
                                </p>
                              </div>

                              {pedido.pedido_itens.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex justify-between gap-4 text-sm rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-surface-dark p-3"
                                >
                                  <div>
                                    <p className="font-semibold text-gray-900 dark:text-white">
                                      {item.quantidade}x{" "}
                                      {item.produtos?.nome || "Produto"}
                                    </p>
                                    {item.observacoes && (
                                      <p className="text-xs text-gray-500 mt-1">
                                        Obs: {item.observacoes}
                                      </p>
                                    )}
                                    {(item.pedido_item_adicionais || []).length >
                                      0 && (
                                      <div className="text-xs text-gray-500 mt-1 space-y-0.5">
                                        {(item.pedido_item_adicionais || []).map(
                                          (adicional, idx) => (
                                            <p key={idx}>
                                              + {adicional.adicionais?.nome} (
                                              {formatarMoeda(
                                                adicional.preco_aplicado,
                                              )}
                                              )
                                            </p>
                                          ),
                                        )}
                                      </div>
                                    )}
                                  </div>
                                  <span className="font-bold text-gray-900 dark:text-white shrink-0">
                                    {formatarMoeda(
                                      item.preco_unitario * item.quantidade,
                                    )}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-sm text-gray-500 text-center sm:text-left">
              {pedidosFiltrados.length}{" "}
              {pedidosFiltrados.length === 1 ? "pedido" : "pedidos"} · página{" "}
              {pagina} de {totalPaginas}
            </p>

            {totalPaginas > 1 && (
              <Pagination className="mx-0 w-auto justify-center sm:justify-end">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      text="Anterior"
                      href="#"
                      aria-disabled={pagina <= 1}
                      className={
                        pagina <= 1 ? "pointer-events-none opacity-50" : ""
                      }
                      onClick={(e) => {
                        e.preventDefault();
                        irParaPagina(pagina - 1);
                      }}
                    />
                  </PaginationItem>

                  {paginasVisiveis.map((item, idx) =>
                    item === "ellipsis" ? (
                      <PaginationItem key={`e-${idx}`}>
                        <PaginationEllipsis />
                      </PaginationItem>
                    ) : (
                      <PaginationItem key={item}>
                        <PaginationLink
                          href="#"
                          isActive={item === pagina}
                          onClick={(e) => {
                            e.preventDefault();
                            irParaPagina(item);
                          }}
                        >
                          {item}
                        </PaginationLink>
                      </PaginationItem>
                    ),
                  )}

                  <PaginationItem>
                    <PaginationNext
                      text="Próxima"
                      href="#"
                      aria-disabled={pagina >= totalPaginas}
                      className={
                        pagina >= totalPaginas
                          ? "pointer-events-none opacity-50"
                          : ""
                      }
                      onClick={(e) => {
                        e.preventDefault();
                        irParaPagina(pagina + 1);
                      }}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            )}
          </div>
        </div>
      )}
    </AdminPageShell>
  );
}
