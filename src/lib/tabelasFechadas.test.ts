import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Guarda da etapa 2: no fechamento, a chave pública deixa de ler estas tabelas. Só podem acessá-las direto
 * arquivos usados pelo painel ou por quem está LOGADO (a regra por linha entrega só o que é dele).
 */
const FECHADAS =
  "clientes|cliente_enderecos|pedidos|pedido_itens|pedido_item_adicionais|pedido_item_combo_escolhas|pedido_cupons|cupons|conversas|mensagens|cliente_pontos|pontos_extrato|precificacao_config";
const ACESSO = new RegExp(`\\.from\\(\\s*["'\`](${FECHADAS})["'\`]\\s*\\)`);

/** Tem cálculos usados na loja; o acesso à tabela é conferido no teste das margens, abaixo. */
const CALCULO_E_PAINEL = ["lib/precificacao.ts"];
/** Só são chamados com um cadastro vindo do login (conferido em cada tela) ou pelo painel. */
const COM_LOGIN = ["lib/deliveryCliente.ts", "lib/clientes.ts", "lib/deliveryPontos.ts", "lib/listaPedidosDelivery.ts"];
/** Só o painel pode importar. */
const SO_PAINEL = ["lib/analyticsAdmin.ts", "lib/deliveryChat.ts", "hooks/useAlertaNovoPedido.tsx", "hooks/useImpressaoAutomatica.ts", "lib/restanteEvento.ts"];
const PAINEL = /^(pages|components)\/admin\/|^components\/Admin|^context\/(ChatAdmin|PedidosRealtime|AlertaNovoPedido|ImpressaoAdmin)Context\.tsx$/;

const raiz = join(__dirname, "..");
function arquivos(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? arquivos(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );
}
const fontes = arquivos(raiz)
  .map((caminho) => ({ nome: relative(raiz, caminho).replace(/\\/g, "/"), texto: readFileSync(caminho, "utf-8") }))
  .filter((f) => !/^types\/|\.test\.tsx?$/.test(f.nome));

describe("tabelas que serão fechadas", () => {
  it("nenhum outro arquivo as acessa direto", () => {
    const achados = fontes
      .filter((f) => !PAINEL.test(f.nome) && ![...COM_LOGIN, ...SO_PAINEL, ...CALCULO_E_PAINEL].includes(f.nome))
      .filter((f) => ACESSO.test(f.texto))
      .map((f) => f.nome);
    expect(achados).toEqual([]);
  });

  it("o que é só do painel não é importado por tela de cliente (tipos podem)", () => {
    const achados = SO_PAINEL.flatMap((alvo) => {
      const base = alvo.replace(/\.tsx?$/, "").split("/").pop()!;
      const importa = new RegExp(`^import(?!\\s+type\\b)[^;]*?from\\s+["'][^"']*/${base}["']`, "ms");
      return fontes
        .filter((f) => !PAINEL.test(f.nome) && !SO_PAINEL.includes(f.nome))
        .filter((f) => {
          const trecho = f.texto.match(importa)?.[0];
          // importação só de tipos (`{ type X }`) não leva código para a tela
          return trecho !== undefined && !/\{\s*(type\s+\w+\s*,?\s*)+\}/.test(trecho);
        })
        .map((f) => `${f.nome} -> ${alvo}`);
    });
    expect(achados).toEqual([]);
  });

  it("margens da loja: só o painel lê ou grava a configuração de precificação", () => {
    // lib/precificacao.ts também tem cálculos usados na loja; o que acessa a tabela não pode sair do painel
    const achados = fontes
      .filter((f) => !PAINEL.test(f.nome) && f.nome !== "lib/precificacao.ts")
      .filter((f) => /\b(buscar|salvar)PrecificacaoConfig\b/.test(f.texto))
      .map((f) => f.nome);
    expect(achados).toEqual([]);
  });

  it("quem tem login: cada tela só consulta com um cadastro vindo da sessão", () => {
    const ler = (nome: string) => fontes.find((f) => f.nome === nome)!.texto;
    expect(ler("pages/delivery/DeliveryCheckout.tsx")).toMatch(/if \(!cliente\?\.id\) \{\s*setCuponsCliente\(\[\]\)/);
    expect(ler("pages/delivery/DeliveryCheckout.tsx")).toMatch(/if \(cliente\?\.id\) carregarEnderecosCliente\(cliente\.id\)/);
    expect(ler("pages/delivery/DeliveryConta.tsx")).toMatch(/const cliente = clienteAuth;/);
    expect(ler("hooks/useClienteDeliverySessao.ts")).toMatch(/const \{ cliente, carregando, sair \} = useDeliveryCliente\(\)/);
    expect(ler("hooks/useDeliveryCliente.ts")).toMatch(/buscarClientePorAuthUserId\(usuario\.id\)/);
  });
});
