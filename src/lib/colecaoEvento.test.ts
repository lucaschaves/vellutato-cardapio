import { describe, expect, it, vi } from "vitest";
import {
  colunaColecaoAusente,
  consultarComFallbackColecao,
} from "./colecaoEvento";

describe("colunaColecaoAusente", () => {
  it("reconhece o codigo 42703 do Postgres", () => {
    expect(colunaColecaoAusente({ code: "42703", message: "x" })).toBe(true);
  });
  it("reconhece a mensagem do PostgREST citando colecao_evento", () => {
    expect(
      colunaColecaoAusente({
        code: "400",
        message: "column produtos.colecao_evento does not exist",
      }),
    ).toBe(true);
  });
  it("reconhece o schema cache do PostgREST (PGRST204)", () => {
    expect(
      colunaColecaoAusente({
        code: "PGRST204",
        message: "Could not find the 'colecao_evento' column of 'produtos'",
      }),
    ).toBe(true);
  });
  it("ignora outros erros e ausencia de erro", () => {
    expect(colunaColecaoAusente(null)).toBe(false);
    expect(colunaColecaoAusente(undefined)).toBe(false);
    expect(colunaColecaoAusente({ code: "42501", message: "permission denied" })).toBe(false);
    expect(colunaColecaoAusente({ message: "JWT expired" })).toBe(false);
    expect(colunaColecaoAusente({ code: "42703", message: "column foo.bar does not exist" })).toBe(true);
  });
});

describe("consultarComFallbackColecao", () => {
  it("nao repete quando a primeira consulta funciona", async () => {
    const fn = vi.fn().mockResolvedValue({ data: [1], error: null });
    const r = await consultarComFallbackColecao(fn);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(true);
    expect(r.data).toEqual([1]);
  });
  it("repete uma vez sem o filtro quando a coluna nao existe", async () => {
    const fn = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { code: "42703", message: "colecao_evento" } })
      .mockResolvedValueOnce({ data: [2], error: null });
    const r = await consultarComFallbackColecao(fn);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenLastCalledWith(false);
    expect(r.data).toEqual([2]);
  });
  it("outros erros nao disparam nova tentativa", async () => {
    const fn = vi.fn().mockResolvedValue({ data: null, error: { code: "500", message: "boom" } });
    const r = await consultarComFallbackColecao(fn);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(r.error).toBeTruthy();
  });
});
