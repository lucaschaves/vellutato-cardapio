/**
 * Login PROVISÓRIO por celular + CPF. Confere no banco (com limite de tentativas) e devolve um token de uso
 * único que o site troca por uma sessão. Cada cadastro tem um acesso próprio, com e-mail aleatório: nunca
 * se reaproveita conta existente, e ninguém consegue criar a conta antes.
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsBrowser, respostaOpcoes } from "../_shared/cors.ts";
import { ehChamadaDoApp } from "../_shared/jwt.ts";

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsBrowser(req), "Content-Type": "application/json" },
  });
}

// mesma resposta para celular sem cadastro, CPF errado e excesso de tentativas
const RECUSA = {
  ok: false,
  erro: "Não foi possível entrar. Confira o celular e o CPF ou tente mais tarde.",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return respostaOpcoes(req);
  if (req.method !== "POST") return json(req, { ok: false, erro: "Método não permitido" }, 405);
  if (!ehChamadaDoApp(req)) return json(req, { ok: false, erro: "Não autorizado" }, 401);

  try {
    const corpo = await req.json().catch(() => ({}));
    const celular = String(corpo?.celular ?? "").slice(0, 30);
    const cpf = String(corpo?.cpf ?? "").slice(0, 30);
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const conferido = await admin.rpc("acesso_conferir", { p_celular: celular, p_cpf: cpf, p_ip: ip });
    if (conferido.error) throw conferido.error;
    const clienteId = conferido.data as string | null;
    if (!clienteId) return json(req, RECUSA);

    const vinculo = await admin
      .from("acesso_vinculos")
      .select("auth_user_id")
      .eq("cliente_id", clienteId)
      .maybeSingle();
    if (vinculo.error) throw vinculo.error;

    let email: string | undefined;
    if (vinculo.data) {
      const atual = await admin.auth.admin.getUserById(vinculo.data.auth_user_id);
      email = atual.data.user?.email;
    }
    if (!email) {
      email = `acesso-${crypto.randomUUID()}@acesso.vellutato.invalid`;
      const novo = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        app_metadata: { origem: "celular_cpf" },
      });
      if (novo.error || !novo.data.user) throw novo.error ?? new Error("usuário não criado");
      const ligado = await admin.rpc("acesso_vincular", { p_auth_user: novo.data.user.id, p_cliente: clienteId });
      if (ligado.error) throw ligado.error;
    }

    const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (link.error) throw link.error;
    if (link.data.user?.app_metadata?.role === "admin") return json(req, RECUSA);

    return json(req, { ok: true, token_hash: link.data.properties.hashed_token });
  } catch (e) {
    console.error("[ENTRAR CELULAR]", e instanceof Error ? e.message : e);
    return json(req, { ok: false, erro: "Não foi possível entrar agora. Tente novamente." }, 500);
  }
});
