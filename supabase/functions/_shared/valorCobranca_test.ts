// Rodar: cd supabase/functions && deno test --no-config --no-lock _shared/valorCobranca_test.ts
import { assertEquals } from "jsr:@std/assert@1";
import { valorCobrancaEvento } from "./valorCobranca.ts";

const ev = (total: number, pct: number, entrada?: number | string) => ({
  origem: "evento",
  valor_total: total,
  evento_json: { percentual_entrada: pct, ...(entrada === undefined ? {} : { valor_entrada: entrada }) },
});

Deno.test("50% usa valor_entrada do banco (16.01 -> 8.01)", () => {
  assertEquals(valorCobrancaEvento(ev(16.01, 50, 8.01)), 8.01);
});
Deno.test("50% sem valor_entrada: centavos inteiros meio para cima", () => {
  assertEquals(valorCobrancaEvento(ev(16.01, 50)), 8.01);
  assertEquals(valorCobrancaEvento(ev(0.01, 50)), 0.01);
  assertEquals(valorCobrancaEvento(ev(100, 50)), 50);
  assertEquals(valorCobrancaEvento(ev(1.15, 50)), 0.58);
});
Deno.test("valor_entrada como string", () => {
  assertEquals(valorCobrancaEvento(ev(16.01, 50, "8.01")), 8.01);
});
Deno.test("valor_entrada inválido cai para centavos", () => {
  assertEquals(valorCobrancaEvento(ev(16.01, 50, 0)), 8.01);
  assertEquals(valorCobrancaEvento(ev(16.01, 50, 20)), 8.01);
});
Deno.test("valor_entrada adulterado (minúsculo) é ignorado", () => {
  assertEquals(valorCobrancaEvento(ev(100, 50, 0.01)), 50);
  assertEquals(valorCobrancaEvento(ev(100, 50, 99)), 50);
});
Deno.test("100% cobra o total", () => {
  assertEquals(valorCobrancaEvento(ev(16.01, 100, 16.01)), 16.01);
  assertEquals(valorCobrancaEvento(ev(16.01, 100)), 16.01);
});
Deno.test("delivery cobra o total; usa total se valor_total faltar", () => {
  assertEquals(valorCobrancaEvento({ origem: "delivery", valor_total: 33.33 }), 33.33);
  assertEquals(valorCobrancaEvento({ origem: "delivery", valor_total: null, total: 12.5 }), 12.5);
});
