// Etapa 2: o que cada função aceita, altera e devolve usando a chave de serviço.
// Rodar: ver supabase/seguranca/revisao-functions.md (o nome _deno_test.ts evita que o Vitest do site o pegue)
import { assert, assertEquals } from "jsr:@std/assert@1";
import { ambiente, carregarFuncao, comRedeFalsa, type Resposta, tocou } from "./apoio.ts";

const PEDIDO = "11111111-1111-4111-8111-111111111111";
const CADASTRO = "22222222-2222-4222-8222-222222222222";
const doApp = (corpo: unknown) =>
  new Request("http://funcao.teste", {
    method: "POST",
    headers: { apikey: "chave-publica-inventada", "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
// só o PAINEL (a assinatura é conferida pelo Supabase antes da função: verify_jwt = true)
const doPainel = (corpo: unknown) => {
  const b64 = (v: unknown) => btoa(JSON.stringify(v));
  return new Request("http://funcao.teste", {
    method: "POST",
    headers: { Authorization: `Bearer ${b64({ alg: "x" })}.${b64({ role: "authenticated", app_metadata: { role: "admin" } })}.x` },
    body: JSON.stringify(corpo),
  });
};
const semIntegracoes: [string, Resposta] = ["GET banco.teste/rest/v1/integracoes_config", []];

// ---------------------------------------------------------------- criar-checkout-asaas
const pedidoAguardando = {
  id: PEDIDO, sequencia_pedido: 7, total: 20, valor_total: 20, status_pagamento: "aguardando", origem: "delivery",
  cliente_nome: "Ana Inventada", cliente_celular: "11900000001", cpf_nota: "52998224725", asaas_checkout_id: null,
  cliente_id: CADASTRO, modalidade: "entrega", evento_json: null,
  endereco_json: { cep: "88000000", rua: "Rua do Pedido", numero: "10", bairro: "Centro" },
  clientes: { email: "do-cadastro@exemplo.test" },
};
const rotasCheckout = (pedido: Record<string, unknown>): [string, Resposta][] => [
  semIntegracoes,
  ["GET banco.teste/rest/v1/pedidos", pedido],
  ["PATCH banco.teste/rest/v1/pedidos", {}],
  ["GET banco.teste/rest/v1/cliente_enderecos", { cep: "88000000", rua: "Rua do CADASTRO", numero: "99", bairro: "Centro" }],
  ["GET banco.teste/rest/v1/impressao_config", { config: { loja: { cep: "88000000", rua: "Rua da Loja", numero: "1", bairro: "Centro" } } }],
  ["GET viacep.com.br", { ibge: "4205407", logradouro: "R", bairro: "B", localidade: "C", uf: "SC" }],
  ["POST api-sandbox.asaas.com/v3/checkouts", { id: "chk_1", link: "https://pagamento.teste/chk_1" }],
];
ambiente({ ASAAS_API_KEY: "chave-asaas-inventada" });
const criarCheckout = await carregarFuncao("criar-checkout-asaas");

Deno.test("checkout: não lê cadastro nem endereços do cadastro", async () => {
  await comRedeFalsa(rotasCheckout(pedidoAguardando), async (chamadas) => {
    const r = await criarCheckout(doApp({ pedido_id: PEDIDO, email: "digitado@exemplo.test", cliente_id: "qualquer" }));
    assertEquals(r.status, 200);
    assertEquals(tocou(chamadas, "/rest/v1/cliente"), [], "tocou em clientes ou cliente_enderecos");
    assertEquals(tocou(chamadas, "clientes("), [], "pediu o cadastro junto do pedido");
    const enviado = JSON.parse(tocou(chamadas, "asaas.com/v3/checkouts")[0].corpo).customerData;
    assertEquals(enviado.email, "digitado@exemplo.test");
    assertEquals(enviado.address, "Rua do Pedido");
  });
});

Deno.test("checkout: sem e-mail informado não usa o do cadastro", async () => {
  await comRedeFalsa(rotasCheckout(pedidoAguardando), async (chamadas) => {
    const r = await criarCheckout(doApp({ pedido_id: PEDIDO }));
    assertEquals(r.status, 400);
    assert(String((await r.json()).erro).toLowerCase().includes("e-mail"));
    assertEquals(tocou(chamadas, "asaas.com"), []);
  });
});

Deno.test("checkout: retirada sem endereço no pedido usa o da loja, nunca o do cadastro", async () => {
  await comRedeFalsa(rotasCheckout({ ...pedidoAguardando, modalidade: "retirada", endereco_json: null }), async (chamadas) => {
    const r = await criarCheckout(doApp({ pedido_id: PEDIDO, email: "digitado@exemplo.test" }));
    assertEquals(r.status, 200);
    assertEquals(JSON.parse(tocou(chamadas, "asaas.com/v3/checkouts")[0].corpo).customerData.address, "Rua da Loja");
    assertEquals(tocou(chamadas, "cliente_enderecos"), []);
  });
});

// ---------------------------------------------------------------- confirmar-pagamento-asaas
const confirmar = await carregarFuncao("confirmar-pagamento-asaas");

Deno.test("confirmação: devolve só a situação do pagamento", async () => {
  await comRedeFalsa([
    semIntegracoes,
    ["GET banco.teste/rest/v1/pedidos", { id: PEDIDO, status_pagamento: "aguardando", origem: "delivery", evento_json: null }],
    ["PATCH banco.teste/rest/v1/pedidos", {}],
    ["POST banco.teste/rest/v1/rpc/", {}],
    ["GET api-sandbox.asaas.com/v3/payments", { data: [{ id: "pay_secreto", status: "CONFIRMED" }] }],
  ], async () => {
    const corpo = await (await confirmar(doApp({ pedido_id: PEDIDO }))).json();
    assertEquals(corpo, { ok: true, status_pagamento: "pago", sincronizado: true });
  });
});

// ---------------------------------------------------------------- notificar-status-pedido
const notificar = await carregarFuncao("notificar-status-pedido");

Deno.test("avisos: só inscrições do PEDIDO, nunca as ligadas apenas ao cadastro", async () => {
  ambiente({ VAPID_PUBLIC_KEY: "BNJxwzAsxKqRX_DM-2DVRpU6lEDSVDMAOQjUPmGpTqbS9WfD1pG9XHuaiCBHkDYEw8Ps8xnM2U9hh8zG3k9pcJ8", VAPID_PRIVATE_KEY: "3KzvKasA2SoCxsp0iIG_o9B0Ozvl1XDwI63JRKNIWBM" });
  await comRedeFalsa([
    semIntegracoes,
    ["GET banco.teste/rest/v1/pedidos", { id: PEDIDO, sequencia_pedido: 7, status: "pronto", cliente_id: CADASTRO, cliente_celular: "11900000001", cliente_nome: "Ana" }],
    ["GET banco.teste/rest/v1/push_subscriptions", []],
  ], async (chamadas) => {
    assertEquals((await notificar(doPainel({ pedido_id: PEDIDO, status: "pronto" }))).status, 200);
    const consulta = tocou(chamadas, "push_subscriptions")[0].url;
    assertEquals(consulta.searchParams.get("pedido_id"), `eq.${PEDIDO}`);
    assert(!decodeURIComponent(consulta.search).includes("cliente_id"), "ainda procura pelo cadastro");
  });
});

Deno.test("avisos: visitante é recusado sem tocar no banco", async () => {
  await comRedeFalsa([], async (chamadas) => {
    assertEquals((await notificar(doApp({ pedido_id: PEDIDO }))).status, 401);
    assertEquals(chamadas, []);
  });
});

// ---------------------------------------------------------------- webhook-whatsapp
const whatsapp = await carregarFuncao("webhook-whatsapp");
const SEGREDO_META = "segredo-do-app-inventado";
const mensagem = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ type: "text", from: "5511900000099", text: { body: "#7" } }] } }] }] });

async function assinar(corpo: string, segredo: string): Promise<string> {
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(corpo)));
  return "sha256=" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
const daMeta = (corpo: string, assinatura: string | null) =>
  new Request("http://funcao.teste", { method: "POST", body: corpo, headers: assinatura ? { "x-hub-signature-256": assinatura } : {} });
const rotasWhatsapp: [string, Resposta][] = [
  semIntegracoes,
  ["GET banco.teste/rest/v1/pedidos", { id: PEDIDO }],
  ["POST banco.teste/rest/v1/whatsapp_sessoes", {}],
  ["POST graph.facebook.com", {}],
];

for (const [caso, assinatura] of [
  ["sem assinatura", () => Promise.resolve(null)],
  ["assinatura de outro segredo", () => assinar(mensagem, "outro")],
  ["assinatura de outro corpo", () => assinar(mensagem + " ", SEGREDO_META)],
  ["assinatura malformada", () => Promise.resolve("sha256=zz")],
] as [string, () => Promise<string | null>][]) {
  Deno.test(`WhatsApp: ${caso} é recusada, sem gravar nem enviar`, async () => {
    ambiente({ WHATSAPP_APP_SECRET: SEGREDO_META, WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1" });
    await comRedeFalsa(rotasWhatsapp, async (chamadas) => {
      assertEquals((await whatsapp(daMeta(mensagem, await assinatura()))).status, 401);
      assertEquals(tocou(chamadas, "whatsapp_sessoes"), []);
      assertEquals(tocou(chamadas, "graph.facebook.com"), []);
    });
  });
}

Deno.test("WhatsApp: sem o segredo configurado, recusa tudo", async () => {
  ambiente({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1" });
  Deno.env.delete("WHATSAPP_APP_SECRET");
  await comRedeFalsa(rotasWhatsapp, async (chamadas) => {
    assertEquals((await whatsapp(daMeta(mensagem, await assinar(mensagem, "qualquer")))).status, 401);
    assertEquals(tocou(chamadas, "graph.facebook.com"), []);
  });
});

Deno.test("WhatsApp: assinatura correta continua funcionando", async () => {
  ambiente({ WHATSAPP_APP_SECRET: SEGREDO_META, WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1" });
  await comRedeFalsa(rotasWhatsapp, async (chamadas) => {
    assertEquals((await whatsapp(daMeta(mensagem, await assinar(mensagem, SEGREDO_META)))).status, 200);
    assertEquals(tocou(chamadas, "whatsapp_sessoes").length, 1);
    assertEquals(tocou(chamadas, "graph.facebook.com").length, 1);
  });
});

// ---------------------------------------------------------------- webhooks com token: sem token, nada
for (const nome of ["webhook-asaas", "webhook-voa", "ifood-poll-pedidos"]) {
  const funcao = await carregarFuncao(nome);
  Deno.test(`${nome}: sem o token é recusado sem alterar nada`, async () => {
    await comRedeFalsa([semIntegracoes], async (chamadas) => {
      assertEquals((await funcao(doApp({ event: "PAYMENT_CONFIRMED", payment: { externalReference: PEDIDO } }))).status, 401);
      assertEquals(chamadas.filter((c) => c.metodo !== "GET"), []);
    });
  });
}
