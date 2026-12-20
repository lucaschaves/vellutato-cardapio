import { Gift, Loader2, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AdminPageShell } from "../../components/AdminPageShell";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { buscarClientePorCelular, upsertCliente } from "../../lib/clientes";
import { buscarDatasFechadas } from "../../lib/datasFechadas";
import { cpfValido, formatarCpf } from "../../lib/deliveryCliente";
import { hojeLoja } from "../../lib/eventos";
import { horariosRetiradaNoDia } from "../../lib/lojaAgendamento";
import { buscarHorariosLoja } from "../../lib/lojaStatus";
import {
  alternarAdicionalNatal,
  COLUNAS_PRODUTO_NATAL,
  erroAdicionaisNatal,
  mapProdutoNatal,
  mensagemErroNatal,
  horasRetiradaNatal,
  primeiraRetiradaNatal,
  type RegrasRetiradaNatal,
  type ProdutoNatal,
} from "../../lib/natal";
import { avisosPedidoLoja, totalPedidoLoja, type LinhaPedidoLoja } from "../../lib/natalLoja";
import { formatarValorBRL } from "../../lib/pedidoEvento";
import { supabase } from "../../lib/supabase";
import { formatarTelefoneBr, normalizarTelefoneParaSalvar, telefoneCelularValido } from "../../lib/telefone";

type Config = {
  ativo: boolean;
  encerra_em: string | null;
  retirada_ate: string;
  limites_dia?: Record<string, string> | null;
  horarios_dia?: RegrasRetiradaNatal["horarios_dia"];
  corte_hora?: string | null;
  dias_uteis_prazo: number;
};

const CAMPO = "block space-y-1 text-sm font-semibold";

/** Pedido de Natal feito no balcão/telefone, com o pagamento (50% ou 100%) já recebido na loja. */
export function AdminPedidoNatal() {
  const [produtos, setProdutos] = useState<ProdutoNatal[]>([]);
  const [config, setConfig] = useState<Config | null>(null);
  const [prazoMinimo, setPrazoMinimo] = useState<string | null>(null);
  const [fechadas, setFechadas] = useState<string[]>([]);
  const [carregando, setCarregando] = useState(true);

  const [celular, setCelular] = useState("");
  const [nome, setNome] = useState("");
  const [quemRetira, setQuemRetira] = useState("");
  const [cpf, setCpf] = useState("");
  const [linhas, setLinhas] = useState<LinhaPedidoLoja[]>([]);
  const [data, setData] = useState("");
  const [hora, setHora] = useState("");
  const [horas, setHoras] = useState<string[]>([]);
  const [avisoHora, setAvisoHora] = useState<string | null>(null);
  const [percentual, setPercentual] = useState<50 | 100>(50);
  const [enviando, setEnviando] = useState(false);
  const [registrado, setRegistrado] = useState<number | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [prodRes, cfgRes, datas] = await Promise.all([
          supabase.from("produtos").select(COLUNAS_PRODUTO_NATAL).eq("colecao_evento", "natal").eq("ativo", true).order("nome"),
          supabase.from("natal_config").select("*").maybeSingle(),
          buscarDatasFechadas(),
        ]);
        if (prodRes.error) throw new Error(prodRes.error.message);
        if (cfgRes.error) throw new Error(cfgRes.error.message);
        const cfg = cfgRes.data as unknown as Config;
        setProdutos(((prodRes.data ?? []) as unknown as Record<string, unknown>[]).map(mapProdutoNatal));
        setConfig(cfg);
        setFechadas(datas);
        // mesmo prazo que o banco aplica ao site; aqui só vira aviso
        const horarios = await buscarHorariosLoja();
        setPrazoMinimo(primeiraRetiradaNatal(new Date(), horarios, cfg, datas));
      } catch (e) {
        console.error("[ERRO - PEDIDO NATAL]", e);
        toast.error("Falha ao carregar o cardápio de Natal.");
      } finally {
        setCarregando(false);
      }
    })();
  }, []);

  const fechado = Boolean(data && fechadas.includes(data));

  useEffect(() => {
    if (!data || !config) return;
    let ativo = true;
    void horariosRetiradaNoDia(data).then((r) => {
      if (!ativo) return;
      const fim = new Date(config.retirada_ate);
      const ultimaHora = fim.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
      const limite = hojeLoja(fim) === data ? ultimaHora : null;
      const doDia = horasRetiradaNatal(data, r.opcoes, config);
      const opcoes = limite ? doDia.filter((o) => o <= limite) : doDia;
      setHoras(opcoes);
      setAvisoHora(r.aviso);
      setHora((h) => (opcoes.includes(h) ? h : ""));
    });
    return () => {
      ativo = false;
    };
  }, [data, config]);

  const buscarCliente = async () => {
    if (!telefoneCelularValido(celular)) return;
    try {
      const c = await buscarClientePorCelular(celular);
      if (!c) return;
      setNome((n) => n || c.nome);
      setQuemRetira((q) => q || c.nome);
      toast.success("Cliente encontrado");
    } catch (e) {
      console.warn("[pedido natal] busca de cliente:", e);
    }
  };

  const mudarLinha = (id: string, mudanca: Partial<LinhaPedidoLoja>) =>
    setLinhas((ls) => ls.map((l) => (l.id === id ? { ...l, ...mudanca } : l)));

  const adicionar = (produtoId: string) => {
    const produto = produtos.find((p) => p.id === produtoId);
    if (!produto) return;
    setLinhas((ls) => [...ls, { id: crypto.randomUUID(), produto, quantidade: 1, adicionais: [], observacoes: "" }]);
  };

  const total = totalPedidoLoja(linhas);
  const recebido = Number(((total * percentual) / 100).toFixed(2));
  const avisos = config
    ? avisosPedidoLoja({ agora: new Date(), ativo: config.ativo, encerraEm: config.encerra_em, data, prazoMinimo })
    : [];

  const limpar = () => {
    setCelular("");
    setNome("");
    setQuemRetira("");
    setCpf("");
    setLinhas([]);
    setData("");
    setHora("");
    setHoras([]);
    setAvisoHora(null);
    setPercentual(50);
  };

  const registrar = async () => {
    if (!nome.trim()) return toast.warning("Informe o nome do cliente.");
    if (!telefoneCelularValido(celular)) return toast.warning("Informe um celular com DDD.");
    if (cpf && !cpfValido(cpf)) return toast.warning("CPF inválido.");
    if (!linhas.length) return toast.warning("Adicione ao menos um produto.");
    for (const l of linhas) {
      const erro = erroAdicionaisNatal(l.produto, l.adicionais);
      if (erro) return toast.warning(`${l.produto.nome}: ${erro}`);
    }
    if (!data || fechado || !hora) return toast.warning("Escolha a data e o horário da retirada.");

    try {
      setEnviando(true);
      const clienteId = await upsertCliente(nome.trim(), celular);
      const { data: r, error } = await (supabase.rpc.bind(supabase) as unknown as (
        f: string,
        a: Record<string, unknown>,
      ) => PromiseLike<{ data: { sequencia_pedido: number } | null; error: { message: string } | null }>)(
        "criar_pedido_natal_loja",
        {
          p_cliente_nome: nome.trim(),
          p_cliente_celular: normalizarTelefoneParaSalvar(celular),
          p_cliente_id: clienteId,
          p_quem_retira: quemRetira.trim() || nome.trim(),
          p_cpf: cpf.replace(/\D/g, ""),
          p_data_retirada: data,
          p_horario: hora,
          p_percentual_entrada: percentual,
          p_itens: linhas.map((l) => ({
            produto_id: l.produto.id,
            quantidade: l.quantidade,
            adicionais: l.adicionais,
            observacoes: l.observacoes.trim(),
          })),
        },
      );
      if (error || !r) throw new Error(error?.message ?? "Sem resposta do banco.");
      setRegistrado(r.sequencia_pedido);
      toast.success(`Pedido #${r.sequencia_pedido} registrado`);
      limpar();
    } catch (e) {
      console.error("[ERRO - PEDIDO NATAL] registrar:", e);
      toast.error(mensagemErroNatal(e));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <AdminPageShell
      title={
        <span className="flex items-center gap-2">
          <Gift className="text-[#6b1d2a]" size={26} />
          Novo pedido de Natal
        </span>
      }
      description="Retirada na loja, com 50% ou 100% recebido no balcão."
    >
      {carregando ? (
        <Loader2 className="animate-spin text-cookie-primary" size={32} />
      ) : (
        <div className="max-w-2xl space-y-6">
          {registrado != null && (
            <p role="status" className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
              Pedido #{registrado} registrado.{" "}
              <Link to="/admin/historico" className="font-bold underline">
                Ver no histórico
              </Link>
            </p>
          )}

          <section className="space-y-3 rounded-lg border p-4">
            <h2 className="font-bold">Cliente</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={CAMPO}>
                Celular
                <Input
                  inputMode="tel"
                  value={celular}
                  onChange={(e) => setCelular(formatarTelefoneBr(e.target.value))}
                  onBlur={() => void buscarCliente()}
                />
              </label>
              <label className={CAMPO}>
                Nome
                <Input value={nome} onChange={(e) => setNome(e.target.value)} />
              </label>
              <label className={CAMPO}>
                Quem vai retirar
                <Input value={quemRetira} placeholder="O próprio cliente" onChange={(e) => setQuemRetira(e.target.value)} />
              </label>
              <label className={CAMPO}>
                CPF (opcional)
                <Input inputMode="numeric" value={cpf} onChange={(e) => setCpf(formatarCpf(e.target.value))} />
              </label>
            </div>
          </section>

          <section className="space-y-3 rounded-lg border p-4">
            <h2 className="font-bold">Produtos</h2>
            <label className={CAMPO}>
              <span className="flex items-center gap-1">
                <Plus size={14} /> Adicionar produto
              </span>
              <select
                className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-900"
                value=""
                onChange={(e) => adicionar(e.target.value)}
              >
                <option value="">Escolha…</option>
                {produtos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome} ({formatarValorBRL(p.preco)})
                  </option>
                ))}
              </select>
            </label>

            {linhas.map((l) => (
              <div key={l.id} className="space-y-2 rounded-md border p-3">
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 text-sm font-semibold">{l.produto.nome}</span>
                  <Input
                    type="number"
                    min={1}
                    aria-label={`Quantidade de ${l.produto.nome}`}
                    className="w-20"
                    value={l.quantidade}
                    onChange={(e) => mudarLinha(l.id, { quantidade: Math.max(1, Math.floor(Number(e.target.value)) || 1) })}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Remover ${l.produto.nome}`}
                    onClick={() => setLinhas((ls) => ls.filter((x) => x.id !== l.id))}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
                {l.produto.adicionais.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {l.produto.adicionais.map((a) => (
                      <Button
                        key={a.id}
                        type="button"
                        size="sm"
                        variant={l.adicionais.includes(a.id) ? "default" : "outline"}
                        aria-pressed={l.adicionais.includes(a.id)}
                        onClick={() =>
                          mudarLinha(l.id, {
                            adicionais: alternarAdicionalNatal(l.adicionais, a.id, l.produto.adicional_maximo),
                          })
                        }
                      >
                        {a.nome}
                        {a.preco > 0 ? ` + ${formatarValorBRL(a.preco)}` : ""}
                      </Button>
                    ))}
                  </div>
                )}
                <Input
                  placeholder="Observação"
                  value={l.observacoes}
                  onChange={(e) => mudarLinha(l.id, { observacoes: e.target.value })}
                />
              </div>
            ))}
          </section>

          <section className="space-y-3 rounded-lg border p-4">
            <h2 className="font-bold">Retirada</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={CAMPO}>
                Data
                <Input
                  type="date"
                  min={hojeLoja(new Date())}
                  max={config ? hojeLoja(new Date(config.retirada_ate)) : undefined}
                  value={data}
                  onChange={(e) => {
                    setData(e.target.value);
                    setHora("");
                    setHoras([]);
                    setAvisoHora(null);
                  }}
                />
              </label>
              <label className={CAMPO}>
                Horário
                <select
                  className="h-10 w-full rounded-md border border-zinc-200 bg-white px-3 text-sm font-normal text-zinc-900"
                  value={hora}
                  disabled={!horas.length}
                  onChange={(e) => setHora(e.target.value)}
                >
                  <option value="">Escolha…</option>
                  {horas.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {data && avisoHora && <p className="text-xs text-gray-500">{avisoHora}</p>}
            {avisos.map((a) => (
              <p key={a} className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
                {a}
              </p>
            ))}
          </section>

          <section className="space-y-3 rounded-lg border p-4">
            <h2 className="font-bold">Pagamento recebido na loja</h2>
            <div className="flex flex-wrap gap-2">
              {([50, 100] as const).map((p) => (
                <Button
                  key={p}
                  type="button"
                  variant={percentual === p ? "default" : "outline"}
                  aria-pressed={percentual === p}
                  onClick={() => setPercentual(p)}
                >
                  {p}%
                </Button>
              ))}
            </div>
            <p className="text-sm">
              Total <strong>{formatarValorBRL(total)}</strong> · Recebido agora <strong>{formatarValorBRL(recebido)}</strong>
              {percentual === 50 && (
                <>
                  {" "}
                  · Falta na retirada <strong>{formatarValorBRL(total - recebido)}</strong>
                </>
              )}
            </p>
            <Button
              type="button"
              disabled={enviando}
              onClick={() => void registrar()}
              className="bg-cookie-primary font-bold text-white"
            >
              {enviando && <Loader2 size={16} className="mr-2 animate-spin" />}
              Registrar pedido
            </Button>
          </section>
        </div>
      )}
    </AdminPageShell>
  );
}
