import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guarda da etapa 2: o celular não prova identidade. Nenhuma tela do cliente pode ler ou alterar um cadastro
 * a partir dele, nem mandar o id do cadastro ao criar pedido. Só o painel (administrador) usa essas funções.
 */
const PROIBIDO =
  /\b(buscarClienteDeliveryPorCelular|buscarClientePorCelular|upsertCliente|upsertClienteAuth|resolverClienteAposAuth|garantirClienteCheckout|anexarCuponsPedido|criarPedidoDelivery|criarPedidoCompleto)\b|["'](criar_pedido_delivery|criar_pedido_completo|criar_pedido_evento|validar_cupom|anexar_cupons_pedido|buscar_meus_pedidos|salvar_push_subscription)["']|\bobterOuCriarConversa\b|from\(["'](conversas|mensagens)["']\)/;

// painel e as definições que o painel ainda usa
const FORA = [
  /^pages\/admin\//,
  /^components\/admin\//,
  /^lib\/(clientes|deliveryCliente|deliveryPedido|pedidos|deliveryChat)\.ts$/,
  /^context\/ChatAdminContext\.tsx$/,
  /^types\//,
  /\.test\.tsx?$/,
];

const raiz = join(__dirname, "..");

function arquivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? arquivos(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}

describe("telas públicas", () => {
  it("não usam cadastro a partir do celular nem as funções antigas de pedido e cupom", () => {
    const achados = arquivos(raiz).flatMap((caminho) => {
      const nome = relative(raiz, caminho).replace(/\\/g, "/");
      if (FORA.some((r) => r.test(nome))) return [];
      return readFileSync(caminho, "utf-8")
        .split("\n")
        .flatMap((linha, i) => (PROIBIDO.test(linha) ? [`${nome}:${i + 1} ${linha.trim()}`] : []));
    });
    expect(achados).toEqual([]);
  });

  it("o chat do cliente não usa tempo real nem as funções do painel", () => {
    for (const nome of ["lib/chatCliente.ts", "context/ChatClienteContext.tsx", "pages/delivery/DeliveryChat.tsx"]) {
      const fonte = readFileSync(join(raiz, nome), "utf-8");
      expect(fonte, nome).not.toMatch(/postgres_changes|\.channel\(|\b(listarMensagens|enviarMensagem|obterOuCriarConversa)\b/);
    }
  });

  it("o vínculo de conta pelo celular não existe mais", () => {
    const fonte = readFileSync(join(raiz, "lib/deliveryCliente.ts"), "utf-8");
    expect(fonte).not.toMatch(/upsertClienteAuth|resolverClienteAposAuth|garantirClienteCheckout|auth_user_id: opts/);
  });
});
