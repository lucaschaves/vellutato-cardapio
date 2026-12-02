import { describe, expect, it } from "vitest";
import { valorCobrancaEvento } from "../../supabase/functions/_shared/valorCobranca";

const ev = (total: number, pct: number, entrada?: number | string) => ({
  origem: "evento",
  valor_total: total,
  evento_json: { percentual_entrada: pct, ...(entrada === undefined ? {} : { valor_entrada: entrada }) },
});

describe("valorCobrancaEvento (Asaas x banco)", () => {
  it("50% usa valor_entrada do banco: 16,01 -> 8,01", () => {
    expect(valorCobrancaEvento(ev(16.01, 50, 8.01))).toBe(8.01);
  });
  it("sem valor_entrada usa centavos inteiros meio para cima", () => {
    expect(valorCobrancaEvento(ev(16.01, 50))).toBe(8.01);
    expect(valorCobrancaEvento(ev(0.01, 50))).toBe(0.01);
    expect(valorCobrancaEvento(ev(100, 50))).toBe(50);
    expect(valorCobrancaEvento(ev(1.15, 50))).toBe(0.58);
  });
  it("aceita valor_entrada em string e ignora valor inválido", () => {
    expect(valorCobrancaEvento(ev(16.01, 50, "8.01"))).toBe(8.01);
    expect(valorCobrancaEvento(ev(16.01, 50, 0))).toBe(8.01);
    expect(valorCobrancaEvento(ev(16.01, 50, 20))).toBe(8.01);
  });
  it("valor_entrada adulterado (minúsculo) é ignorado", () => {
    expect(valorCobrancaEvento(ev(100, 50, 0.01))).toBe(50);
    expect(valorCobrancaEvento(ev(100, 50, 99))).toBe(50);
  });
  it("100% cobra o total", () => {
    expect(valorCobrancaEvento(ev(16.01, 100, 16.01))).toBe(16.01);
    expect(valorCobrancaEvento(ev(16.01, 100))).toBe(16.01);
  });
  it("delivery cobra o total", () => {
    expect(valorCobrancaEvento({ origem: "delivery", valor_total: 33.33 })).toBe(33.33);
  });
});
