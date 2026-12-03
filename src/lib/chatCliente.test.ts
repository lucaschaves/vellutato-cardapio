import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const banco = vi.hoisted(() => ({ rpc: vi.fn() }));
const estado = vi.hoisted(() => ({ totem: false, pedidos: [] as string[], conversa: null as string | null }));
const lista = vi.hoisted(() => vi.fn(async () => [] as { id: string }[]));

vi.mock("./supabase", () => ({ supabase: { rpc: banco.rpc } }));
vi.mock("./modoCardapio", () => ({ emModoToten: () => estado.totem }));
vi.mock("./listaPedidosDelivery", () => ({ buscarPedidosDelivery: lista }));
vi.mock("./meusIdsLocais", () => ({
  listarPedidosLocais: () => estado.pedidos,
  lerConversaLocal: () => estado.conversa,
  guardarConversaLocal: (id: string) => {
    estado.conversa = id;
  },
}));

import {
  enviarMensagemCliente,
  juntarMensagens,
  listarMensagensCliente,
  obterConversaCliente,
  pontoDeBusca,
  resumoConversaGuardada,
} from "./chatCliente";
import type { MensagemChat } from "./deliveryChat";

type Resposta = { data: unknown; error: { message: string; code?: string } | null };
const respostas = (mapa: Record<string, (args: Record<string, unknown>) => Resposta>) =>
  banco.rpc.mockImplementation(async (f: string, a: Record<string, unknown>) => {
    if (!mapa[f]) throw new Error(`chamada inesperada: ${f}`);
    return mapa[f](a);
  });
const ok = (data: unknown): Resposta => ({ data, error: null });
const falha = (code: string, message = "x"): Resposta => ({ data: null, error: { code, message } });
const chamadas = () => banco.rpc.mock.calls.map((c) => c[0] as string);

beforeEach(() => {
  estado.totem = false;
  estado.pedidos = [];
  estado.conversa = null;
  lista.mockResolvedValue([]);
});
afterEach(() => vi.clearAllMocks());

describe("abrir a conversa", () => {
  it("sem nenhum pedido não há chat, e nada é criado", async () => {
    expect(await obterConversaCliente()).toBeNull();
    expect(banco.rpc).not.toHaveBeenCalled();
  });

  it("usa o pedido da tela e guarda a conversa no aparelho", async () => {
    estado.pedidos = ["p-antigo"];
    respostas({ abrir_conversa_publica: (a) => ok(`conversa-de-${a.p_pedido_id}`) });
    expect(await obterConversaCliente("p-tela")).toBe("conversa-de-p-tela");
    expect(estado.conversa).toBe("conversa-de-p-tela");
  });

  it("sem pedido na tela usa o mais recente do aparelho", async () => {
    estado.pedidos = ["p-novo", "p-antigo"];
    respostas({ abrir_conversa_publica: (a) => ok(`c-${a.p_pedido_id}`) });
    expect(await obterConversaCliente()).toBe("c-p-novo");
  });

  it("reaproveita a conversa guardada enquanto estiver aberta", async () => {
    estado.conversa = "guardada";
    respostas({ resumo_conversa_publica: () => ok({ status: "aberta", pedido_id: "p1", nao_lidas_cliente: 0 }) });
    expect(await obterConversaCliente("p2")).toBe("guardada");
    expect(chamadas()).toEqual(["resumo_conversa_publica"]);
  });

  it.each([ok({ status: "fechada", pedido_id: "p1", nao_lidas_cliente: 0 }), ok(null)])(
    "conversa fechada ou inexistente dá lugar a uma nova",
    async (resumo) => {
      estado.conversa = "velha";
      estado.pedidos = ["p1"];
      respostas({ resumo_conversa_publica: () => resumo, abrir_conversa_publica: () => ok("nova") });
      expect(await obterConversaCliente()).toBe("nova");
    },
  );

  it("falha de rede ao conferir não cria conversa nova", async () => {
    estado.conversa = "guardada";
    estado.pedidos = ["p1"];
    respostas({ resumo_conversa_publica: () => falha("", "sem sinal") });
    await expect(obterConversaCliente()).rejects.toThrow("sem sinal");
    expect(estado.conversa).toBe("guardada");
  });

  it("pula pedido sem cadastro (mesa sem celular) e tenta o seguinte", async () => {
    estado.pedidos = ["sem-cadastro", "com-cadastro"];
    respostas({
      abrir_conversa_publica: (a) => (a.p_pedido_id === "sem-cadastro" ? falha("P0002") : ok("c")),
    });
    expect(await obterConversaCliente()).toBe("c");
  });

  it("se nenhum pedido permite chat, devolve nulo", async () => {
    estado.pedidos = ["a", "b", "c", "d", "e"];
    respostas({ abrir_conversa_publica: () => falha("P0002") });
    expect(await obterConversaCliente()).toBeNull();
    expect(chamadas()).toHaveLength(3);
  });

  it("limite de conversas e outros erros são lançados", async () => {
    estado.pedidos = ["a", "b"];
    respostas({ abrir_conversa_publica: () => falha("54000", "Muitas conversas abertas") });
    await expect(obterConversaCliente()).rejects.toThrow("Muitas conversas");
    expect(chamadas()).toHaveLength(1);
  });

  it("quem tem login e nada no aparelho usa o pedido mais recente da conta", async () => {
    lista.mockResolvedValue([{ id: "da-conta" }]);
    respostas({ abrir_conversa_publica: (a) => ok(`c-${a.p_pedido_id}`) });
    expect(await obterConversaCliente()).toBe("c-da-conta");
  });

  it("no totem não há chat, nem com conversa guardada", async () => {
    estado.totem = true;
    estado.conversa = "de-outro-cliente";
    estado.pedidos = ["p"];
    expect(await obterConversaCliente("p")).toBeNull();
    expect(await resumoConversaGuardada()).toBeNull();
    expect(banco.rpc).not.toHaveBeenCalled();
  });
});

describe("mensagens", () => {
  const msg = (id: string, segundo: number): MensagemChat => ({
    id, conversa_id: "c", autor: "admin", corpo: id,
    criado_em: new Date(Date.UTC(2026, 10, 30, 12, 0, segundo)).toISOString(),
  });

  it("junta sem repetir e em ordem de horário", () => {
    const juntas = juntarMensagens([msg("a", 1), msg("c", 30)], [msg("b", 20), msg("c", 30)]);
    expect(juntas.map((m) => m.id)).toEqual(["a", "b", "c"]);
  });

  it("sem novidade devolve a mesma lista (não redesenha a tela)", () => {
    const atuais = [msg("a", 1)];
    expect(juntarMensagens(atuais, [msg("a", 1)])).toBe(atuais);
  });

  it("busca com 30 segundos de folga, para não perder mensagem gravada fora de ordem", () => {
    expect(pontoDeBusca([msg("a", 5), msg("b", 40)])).toBe("2026-11-30T12:00:10.000Z");
    expect(pontoDeBusca([])).toBeNull();
  });

  it("lista pela função pública", async () => {
    respostas({ listar_mensagens_publicas: () => ok([msg("a", 1)]) });
    expect(await listarMensagensCliente("c", null)).toHaveLength(1);
    expect(banco.rpc).toHaveBeenCalledWith("listar_mensagens_publicas", { p_conversa_id: "c", p_depois: null });
  });

  it("envia e devolve a conversa usada", async () => {
    respostas({ enviar_mensagem_publica: () => ok("m1") });
    expect(await enviarMensagemCliente("c", "  oi  ")).toBe("c");
    expect(banco.rpc).toHaveBeenCalledWith("enviar_mensagem_publica", { p_conversa_id: "c", p_texto: "oi" });
  });

  it("texto vazio não envia", async () => {
    await enviarMensagemCliente("c", "   ");
    expect(banco.rpc).not.toHaveBeenCalled();
  });

  it("se a loja fechou a conversa, abre outra e envia nela", async () => {
    estado.conversa = "fechada";
    estado.pedidos = ["p"];
    respostas({
      enviar_mensagem_publica: (a) => (a.p_conversa_id === "fechada" ? falha("P0002") : ok("m")),
      resumo_conversa_publica: () => ok({ status: "fechada", pedido_id: "p", nao_lidas_cliente: 0 }),
      abrir_conversa_publica: () => ok("nova"),
    });
    expect(await enviarMensagemCliente("fechada", "oi")).toBe("nova");
    expect(estado.conversa).toBe("nova");
  });

  it("conversa encerrada e nenhum pedido guardado: a nova sai do pedido da encerrada", async () => {
    estado.conversa = "fechada";
    estado.pedidos = []; // entrou no chat por um link com o pedido
    respostas({
      enviar_mensagem_publica: (a) => (a.p_conversa_id === "fechada" ? falha("P0002") : ok("m")),
      resumo_conversa_publica: () => ok({ status: "fechada", pedido_id: "da-encerrada", nao_lidas_cliente: 0 }),
      abrir_conversa_publica: (a) => ok(`nova-de-${a.p_pedido_id}`),
    });
    expect(await enviarMensagemCliente("fechada", "oi")).toBe("nova-de-da-encerrada");
    expect(banco.rpc).toHaveBeenLastCalledWith("enviar_mensagem_publica", {
      p_conversa_id: "nova-de-da-encerrada",
      p_texto: "oi",
    });
  });

  it("o pedido da conversa encerrada vem antes dos guardados, sem repetir", async () => {
    estado.conversa = "fechada";
    estado.pedidos = ["outro", "da-encerrada"];
    respostas({
      resumo_conversa_publica: () => ok({ status: "fechada", pedido_id: "da-encerrada", nao_lidas_cliente: 0 }),
      abrir_conversa_publica: () => falha("P0002"),
    });
    expect(await obterConversaCliente()).toBeNull();
    const tentados = banco.rpc.mock.calls.filter((c) => c[0] === "abrir_conversa_publica").map((c) => c[1].p_pedido_id);
    expect(tentados).toEqual(["da-encerrada", "outro"]);
  });

  it("excesso de mensagens é lançado com o aviso do banco", async () => {
    respostas({ enviar_mensagem_publica: () => falha("54000", "Muitas mensagens em sequência.") });
    await expect(enviarMensagemCliente("c", "oi")).rejects.toThrow("Muitas mensagens");
  });
});
