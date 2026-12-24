import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useDadosComprador } from "../../hooks/useDadosComprador";
import { Button } from "../../components/ui/button";
import { criarPedidoNatalPublico } from "../../lib/checkoutPublico";
import { cpfValido, formatarCpf } from "../../lib/deliveryCliente";
import { iniciarCheckoutAsaas } from "../../lib/deliveryPedido";
import { hojeLoja } from "../../lib/eventos";
import { horariosRetiradaNoDia } from "../../lib/lojaAgendamento";
import { guardarPedidoLocal } from "../../lib/meusIdsLocais";
import {
  encomendasEncerradas,
  limiteRetiradaNatal,
  mensagemErroNatal,
  primeiraRetiradaNatal,
  horasRetiradaNatal,
  datasProntaEntrega,
  horasProntaEntrega,
  type ProntaEntrega,
  type RegrasRetiradaNatal,
  type HorarioLoja,
} from "../../lib/natal";
import { buscarDatasFechadas } from "../../lib/datasFechadas";
import { mensagemNomeIncompleto } from "../../lib/nomePessoa";
import { supabase } from "../../lib/supabase";
import { formatarTelefoneBr, telefoneDigitosCompleto } from "../../lib/telefone";
import { urlDelivery } from "../../lib/urlDelivery";
import {
  QTD_MAXIMA,
  totalNatal,
  useNatalCartStore,
  type ItemNatal,
} from "../../store/useNatalCartStore";
import { Input } from "../../components/ui/input";

type ConfigNatal = {
  ativo: boolean;
  encerra_em: string | null;
  retirada_ate: string | null;
  limites_dia?: Record<string, string> | null;
  dias_uteis_prazo: number;
  corte_hora?: string | null;
  hora_minima?: string | null;
  horarios_dia?: RegrasRetiradaNatal["horarios_dia"];
  pronta_entrega?: ProntaEntrega | null;
};

function moeda(valor: number) {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatarDataIso(iso: string) {
  return iso.split("-").reverse().join("/");
}

function linhaValida(i: ItemNatal): boolean {
  return (
    Boolean(i.produtoId) &&
    Number.isInteger(i.quantidade) &&
    i.quantidade >= 1 &&
    i.quantidade <= QTD_MAXIMA &&
    Array.isArray(i.adicionais)
  );
}

export function DeliveryNatalCheckout() {
  const navigate = useNavigate();
  const itens = useNatalCartStore((s) => s.itens);
  const limpar = useNatalCartStore((s) => s.limpar);
  const remover = useNatalCartStore((s) => s.remover);
  const [config, setConfig] = useState<ConfigNatal | null>(null);
  const [horarios, setHorarios] = useState<HorarioLoja[]>([]);
  const [fechadas, setFechadas] = useState<string[]>([]);

  useEffect(() => {
    void buscarDatasFechadas().then(setFechadas);
  }, []);
  const [carregando, setCarregando] = useState(true);
  const [erroCarga, setErroCarga] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const { nome, setNome, telefone, setTelefone, email, setEmail, cpf, setCpf, daConta, doAparelho, lembrar } =
    useDadosComprador();
  const [quemRetira, setQuemRetira] = useState("");
  const [categoriaPorProduto, setCategoriaPorProduto] = useState<Record<string, string | null>>({});
  const idsItens = [...new Set(itens.map((i) => i.produtoId))].sort().join(",");
  useEffect(() => {
    if (!idsItens) return;
    let ativo = true;
    void supabase
      .from("produtos")
      .select("id, natal_categoria_id")
      .in("id", idsItens.split(","))
      .then(({ data: linhas }) => {
        if (!ativo || !linhas) return;
        const lista = linhas as unknown as { id: string; natal_categoria_id: string | null }[];
        setCategoriaPorProduto(Object.fromEntries(lista.map((l) => [l.id, l.natal_categoria_id])));
      });
    return () => {
      ativo = false;
    };
  }, [idsItens]);
  const [data, setData] = useState("");
  const [hora, setHora] = useState("");
  const [avisoHoraApi, setAvisoHora] = useState<string | null>(null);
  const [opcoesApi, setOpcoesHora] = useState<string[]>([]);
  const [percentual, setPercentual] = useState<50 | 100>(50);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let ativo = true;
    void (async () => {
      setCarregando(true);
      try {
        const [cfgRes, horRes] = await Promise.all([
          supabase
            .from("natal_config")
            .select("*")
            .limit(1)
            .maybeSingle(),
          supabase.from("loja_horarios").select("dia_semana, aberto, abre, fecha"),
        ]);
        if (cfgRes.error) throw cfgRes.error;
        if (horRes.error) throw horRes.error;
        if (!ativo) return;
        setConfig((cfgRes.data as ConfigNatal | null) ?? null);
        setHorarios((horRes.data || []) as HorarioLoja[]);
        setErroCarga(false);
      } catch {
        if (!ativo) return;
        setErroCarga(true);
        toast.error("Não foi possível carregar os dados da encomenda de Natal.");
      } finally {
        if (ativo) setCarregando(false);
      }
    })();
    return () => {
      ativo = false;
    };
  }, [tentativa]);

  const encerrado =
    !erroCarga &&
    !carregando &&
    (!config?.ativo || encomendasEncerradas(new Date(), config.encerra_em));

  const prontas = datasProntaEntrega(
    new Date(),
    config?.pronta_entrega,
    itens.map((i) => categoriaPorProduto[i.produtoId]),
  );

  const minNormal = useMemo(
    () =>
      config
        ? primeiraRetiradaNatal(new Date(), horarios, config, fechadas)
        : null,
    [config, horarios, fechadas],
  );
  const minData = prontas[0] && (!minNormal || prontas[0] < minNormal) ? prontas[0] : minNormal;
  const ehPronta = prontas.includes(data);
  const maxData = config?.retirada_ate ? hojeLoja(new Date(config.retirada_ate)) : null;
  const semDataDisponivel = !carregando && !erroCarga && !encerrado && !minData;

  const avisoData =
    data && !ehPronta && minNormal && data < minNormal
      ? "Essa data é antes do prazo mínimo."
      : data && maxData && data > maxData
        ? "Essa data é depois do fim das retiradas de Natal."
        : fechadas.includes(data)
          ? "A loja estará fechada neste dia. Escolha outra data."
          : null;
  const dataOk = Boolean(data && minData && config && !avisoData);
  const opcoesHora = dataOk ? opcoesApi : [];
  const avisoHora = avisoData ?? (dataOk ? avisoHoraApi : null);

  useEffect(() => {
    if (!dataOk || !config) return;
    let ativo = true;
    void horariosRetiradaNoDia(data).then((r) => {
      if (!ativo) return;
      let opcoes = r.opcoes;
      if (config.retirada_ate) {
        const limite = limiteRetiradaNatal(data, config.retirada_ate, horarios);
        if (limite && hojeLoja(new Date(config.retirada_ate)) === data) {
          opcoes = opcoes.filter((o) => o <= limite);
        }
      }
      opcoes = horasRetiradaNatal(data, opcoes, config, ehPronta ? null : minNormal);
      if (ehPronta) {
        opcoes = horasProntaEntrega(new Date(), data, opcoes, config.pronta_entrega?.antecedencia_horas);
      }
      setOpcoesHora(opcoes);
      setAvisoHora(
        opcoes.length === 0 && !r.aviso
          ? "Sem horários disponíveis nessa data."
          : ehPronta
            ? `Pronta entrega: retirada a partir de ${config.pronta_entrega?.antecedencia_horas ?? 2}h depois do pedido.`
            : config.horarios_dia?.[data]
              ? "Horário especial de retirada neste dia."
            : r.aviso,
      );
      setHora((atual) => (opcoes.includes(atual) ? atual : ""));
    });
    return () => {
      ativo = false;
    };
  }, [data, dataOk, config, horarios, minNormal, ehPronta]);

  // Estimativa apenas para exibição; o banco recalcula o total.
  const total = totalNatal(itens);
  const entrada = Number(((total * percentual) / 100).toFixed(2));

  const enviar = async () => {
    if (!itens.length) {
      toast.error("Adicione ao menos um item.");
      return;
    }
    const invalidas = itens.filter((i) => !linhaValida(i));
    if (invalidas.length) {
      invalidas.forEach((i) => remover(i.idUnico));
      toast.error(
        `Removemos ${invalidas.length} item(ns) com quantidade inválida. Confira a encomenda e tente de novo.`,
      );
      return;
    }
    if (!config || encerrado) {
      toast.error("Encomendas de Natal encerradas");
      return;
    }
    const erroNome = mensagemNomeIncompleto(nome);
    if (erroNome) {
      toast.error(erroNome);
      return;
    }
    if (!telefoneDigitosCompleto(telefone)) {
      toast.error("Informe um telefone válido.");
      return;
    }
    if (!minData || !data || data < minData || (!ehPronta && minNormal && data < minNormal)) {
      toast.error(
        minData
          ? `A retirada precisa ser a partir de ${formatarDataIso(minNormal ?? minData)}.`
          : "Não há data de retirada disponível.",
      );
      return;
    }
    if (maxData && data > maxData) {
      toast.error(`A retirada precisa ser até ${formatarDataIso(maxData)}.`);
      return;
    }
    if (!hora || !opcoesHora.includes(hora)) {
      toast.error(
        avisoHora && opcoesHora.length === 0
          ? avisoHora
          : "Escolha um horário dentro do funcionamento da loja.",
      );
      return;
    }
    if (!cpfValido(cpf)) {
      toast.error("Informe um CPF válido para o pagamento.");
      return;
    }
    if (!email.includes("@")) {
      toast.error("Informe um e-mail para o pagamento.");
      return;
    }
    try {
      setEnviando(true);
      const payload = await criarPedidoNatalPublico({
        p_cliente_nome: nome.trim(),
        p_cliente_celular: telefone,
        p_email: email.trim(),
        p_quem_retira: (quemRetira || nome).trim(),
        p_cpf: cpf,
        p_data_retirada: data,
        p_horario: hora,
        p_percentual_entrada: percentual,
        p_itens: itens.map((i) => ({
          produto_id: i.produtoId,
          quantidade: i.quantidade,
          observacoes: i.observacao || "",
          adicionais: i.adicionais.map((a) => a.id),
        })),
      });
      const pedidoId = payload?.pedido_id;
      if (!pedidoId) throw new Error("Pedido não retornado.");
      guardarPedidoLocal(pedidoId);
      lembrar();
      limpar();
      if (
        typeof payload.total === "number" &&
        Math.abs(payload.total - total) >= 0.01
      ) {
        toast.info(
          `O valor final do pedido é ${moeda(payload.total)}. Redirecionando para o pagamento.`,
        );
      }
      let checkoutUrl: string;
      try {
        const checkout = await iniciarCheckoutAsaas(pedidoId, {
          email,
          cpf,
          forcarNovo: true,
        });
        checkoutUrl = checkout.checkout_url;
      } catch {
        // o pedido já existe (e o carrinho foi limpo): leva à tela do pedido, onde dá para pagar de novo
        toast.error(
          "Sua encomenda foi registrada, mas não conseguimos abrir o pagamento. Tente pagar pela tela do pedido.",
        );
        navigate(urlDelivery(`/pedido/${pedidoId}`), { replace: true });
        return;
      }
      window.location.href = checkoutUrl;
    } catch (e: unknown) {
      toast.error(mensagemErroNatal(e));
    } finally {
      setEnviando(false);
    }
  };

  if (!itens.length) {
    return (
      <div className="space-y-3">
        <p>Nenhum item na encomenda de Natal.</p>
        <Button onClick={() => navigate(urlDelivery("/natal"))}>
          Ver cardápio de Natal
        </Button>
      </div>
    );
  }

  if (carregando) {
    return <p className="text-sm text-zinc-500">Carregando…</p>;
  }

  if (erroCarga) {
    return (
      <div className="space-y-3" role="alert">
        <p className="text-sm font-bold text-red-700">
          Não foi possível carregar os dados da encomenda de Natal.
        </p>
        <Button
          variant="outline"
          className="border-red-700 text-red-700"
          onClick={() => setTentativa((t) => t + 1)}
        >
          Tentar novamente
        </Button>
      </div>
    );
  }

  if (encerrado) {
    return (
      <div className="space-y-3">
        <p className="text-sm font-bold text-red-700">
          Encomendas de Natal encerradas
        </p>
        <Button onClick={() => navigate(urlDelivery("/natal"))}>Voltar</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-lg">
      <h1 className="text-2xl font-black text-red-800">Encomenda de Natal</h1>
      <p className="text-sm text-zinc-500">
        Retirada na loja. O sinal ({percentual}%) é pago agora; o restante, na
        retirada.
      </p>

      <div className="bg-white rounded-2xl border p-4 space-y-2 text-sm">
        {itens.map((i) => (
          <p key={i.idUnico}>
            <span className="font-semibold">
              {i.quantidade}x {i.nome}
            </span>
            {i.adicionais.length > 0 &&
              ` — ${i.adicionais.map((a) => a.nome).join(", ")}`}
            {i.observacao && ` · Obs: ${i.observacao}`}
          </p>
        ))}
        <p className="pt-2 font-bold flex justify-between">
          <span>Total (estimativa)</span>
          <span>{moeda(total)}</span>
        </p>
        <p className="text-xs text-zinc-500">
          A pagar agora: {moeda(entrada)}
          {percentual === 50 ? ` · na retirada: ${moeda(total - entrada)}` : ""}
        </p>
        <p className="text-[11px] text-zinc-500">
          Estimativa — o valor final é confirmado ao fechar o pedido.
        </p>
      </div>

      <div className="space-y-3 bg-white rounded-2xl border p-4">
        <p className="text-xs text-zinc-500">
          Campos com <span className="text-red-700 font-bold">*</span> são
          obrigatórios.
        </p>
        {(daConta || doAparelho) && (
          <p className="text-xs font-semibold text-emerald-800">
            {daConta
              ? "Preenchemos com os dados da sua conta. Confira antes de pagar."
              : "Preenchemos com os dados guardados neste aparelho. Confira antes de pagar."}
          </p>
        )}
        <Campo label="Nome completo" obrigatorio>
          <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome e sobrenome" />
        </Campo>
        <Campo label="Quem vai retirar">
          <Input
            value={quemRetira}
            onChange={(e) => setQuemRetira(e.target.value)}
            placeholder="Se for outra pessoa"
          />
        </Campo>
        <Campo label="Telefone" obrigatorio>
          <Input
            value={telefone}
            onChange={(e) => setTelefone(formatarTelefoneBr(e.target.value))}
            inputMode="tel"
          />
        </Campo>
        <Campo label="E-mail" obrigatorio>
          <Input value={email} onChange={(e) => setEmail(e.target.value)} type="email" />
        </Campo>
        <Campo label="CPF" obrigatorio>
          <Input
            value={cpf}
            onChange={(e) => setCpf(formatarCpf(e.target.value))}
            inputMode="numeric"
          />
        </Campo>
        <Campo label="Data da retirada" obrigatorio>
          <Input
            type="date"
            min={minData ?? undefined}
            max={maxData ?? undefined}
            value={data}
            disabled={!minData}
            onChange={(e) => setData(e.target.value)}
          />
          {minData && (
            <p className="text-[11px] text-zinc-500">
              A partir de {formatarDataIso(minData)}
              {maxData ? ` até ${formatarDataIso(maxData)}` : ""}.
            </p>
          )}
          {semDataDisponivel && (
            <p className="text-[11px] text-red-700">
              Não há data de retirada disponível no momento.
            </p>
          )}
        </Campo>
        <Campo label="Horário da retirada" obrigatorio>
          <select
            className="w-full h-10 rounded-md border border-zinc-200 bg-white px-3 text-sm"
            value={hora}
            disabled={!data || opcoesHora.length === 0}
            onChange={(e) => setHora(e.target.value)}
          >
            <option value="">
              {data ? "Selecione o horário" : "Escolha a data primeiro"}
            </option>
            {opcoesHora.map((opcao) => (
              <option key={opcao} value={opcao}>
                {opcao}
              </option>
            ))}
          </select>
          {avisoHora && <p className="text-[11px] text-zinc-500">{avisoHora}</p>}
        </Campo>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={`rounded-xl border p-3 text-sm font-semibold ${percentual === 50 ? "border-red-700 bg-red-50" : ""}`}
            onClick={() => setPercentual(50)}
          >
            50% agora + 50% na retirada
          </button>
          <button
            type="button"
            className={`rounded-xl border p-3 text-sm font-semibold ${percentual === 100 ? "border-red-700 bg-red-50" : ""}`}
            onClick={() => setPercentual(100)}
          >
            100% agora
          </button>
        </div>
      </div>

      <Button
        className="w-full bg-red-700 hover:bg-red-800 text-white"
        disabled={enviando || !minData}
        onClick={() => void enviar()}
      >
        {enviando ? "Enviando…" : `Pagar ${moeda(entrada)} e reservar`}
      </Button>
    </div>
  );
}

function Campo({
  label,
  obrigatorio = false,
  children,
}: {
  label: string;
  obrigatorio?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-zinc-500">
        {label}
        {obrigatorio && <span className="text-red-700"> *</span>}
      </span>
      {children}
    </label>
  );
}
