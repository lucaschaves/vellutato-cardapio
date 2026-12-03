// Roda uma Edge Function REAL sem rede: captura o handler do Deno.serve e simula todas as chamadas de fora.
export interface Chamada {
  metodo: string;
  url: URL;
  corpo: string;
}

export type Resposta = unknown | ((c: Chamada) => unknown);

const SEGREDOS_BASE: Record<string, string> = {
  SUPABASE_URL: "http://banco.teste",
  SUPABASE_SERVICE_ROLE_KEY: "chave-de-servico-inventada",
  SUPABASE_ANON_KEY: "chave-publica-inventada",
};

export async function carregarFuncao(nome: string): Promise<(r: Request) => Promise<Response>> {
  let handler: ((r: Request) => Promise<Response>) | null = null;
  const original = Deno.serve;
  // deno-lint-ignore no-explicit-any
  (Deno as any).serve = (h: (r: Request) => Promise<Response>) => {
    handler = h;
  };
  try {
    await import(`../${nome}/index.ts`);
  } finally {
    // deno-lint-ignore no-explicit-any
    (Deno as any).serve = original;
  }
  if (!handler) throw new Error(`${nome} não chamou Deno.serve`);
  return handler;
}

export function ambiente(extra: Record<string, string> = {}): void {
  for (const [chave, valor] of Object.entries({ ...SEGREDOS_BASE, ...extra })) Deno.env.set(chave, valor);
}

/**
 * `rotas`: trecho de "MÉTODO host/caminho" -> resposta JSON. Chamada sem rota quebra o teste.
 * Devolve a lista do que a função chamou.
 */
export async function comRedeFalsa(
  rotas: [string, Resposta][],
  usar: (chamadas: Chamada[]) => Promise<void>,
): Promise<void> {
  const chamadas: Chamada[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (entrada: string | URL | Request, opcoes?: RequestInit) => {
    const pedido = new Request(entrada, opcoes);
    const chamada = { metodo: pedido.method, url: new URL(pedido.url), corpo: await pedido.text() };
    chamadas.push(chamada);
    const chave = `${chamada.metodo} ${chamada.url.host}${chamada.url.pathname}`;
    const rota = rotas.find(([trecho]) => chave.includes(trecho));
    if (!rota) throw new Error(`chamada não prevista: ${chave}`);
    const dados = typeof rota[1] === "function" ? (rota[1] as (c: Chamada) => unknown)(chamada) : rota[1];
    return new Response(JSON.stringify(dados), { headers: { "Content-Type": "application/json" } });
  };
  try {
    await usar(chamadas);
  } finally {
    globalThis.fetch = original;
  }
}

export const tocou = (chamadas: Chamada[], trecho: string) =>
  chamadas.filter((c) => decodeURIComponent(c.url.href).includes(trecho));
