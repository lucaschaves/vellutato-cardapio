import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iniciarConsultaRepetida } from "./consultaRepetida";

function abaFalsa() {
  const aba = Object.assign(new EventTarget(), { visibilityState: "visible" as DocumentVisibilityState });
  const mudar = (estado: DocumentVisibilityState) => {
    aba.visibilityState = estado;
    aba.dispatchEvent(new Event("visibilitychange"));
  };
  return { aba, mudar };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("iniciarConsultaRepetida", () => {
  it("consulta já e repete no intervalo, até parar", async () => {
    const buscar = vi.fn(async () => {});
    const parar = iniciarConsultaRepetida(buscar, 1000, abaFalsa().aba);
    expect(buscar).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(buscar).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2001);
    expect(buscar).toHaveBeenCalledTimes(4);
    parar();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(buscar).toHaveBeenCalledTimes(4);
  });

  it("pausa com a aba escondida e consulta na hora em que ela volta", async () => {
    const buscar = vi.fn(async () => {});
    const { aba, mudar } = abaFalsa();
    const parar = iniciarConsultaRepetida(buscar, 1000, aba);
    await vi.advanceTimersByTimeAsync(0);
    mudar("hidden");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(buscar).toHaveBeenCalledTimes(1);
    mudar("visible");
    expect(buscar).toHaveBeenCalledTimes(2);
    parar();
    mudar("visible");
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("não sobrepõe: com uma consulta em andamento, não começa outra", async () => {
    let terminar = () => {};
    const buscar = vi.fn(() => new Promise<void>((ok) => (terminar = ok)));
    const { aba, mudar } = abaFalsa();
    const parar = iniciarConsultaRepetida(buscar, 1000, aba);
    await vi.advanceTimersByTimeAsync(5000);
    mudar("visible");
    expect(buscar).toHaveBeenCalledTimes(1);
    terminar();
    await vi.advanceTimersByTimeAsync(1000);
    expect(buscar).toHaveBeenCalledTimes(2);
    parar();
  });

  it("uma falha não interrompe as próximas nem vira erro solto", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    const buscar = vi.fn(async () => {
      throw new Error("sem sinal");
    });
    const parar = iniciarConsultaRepetida(buscar, 1000, abaFalsa().aba);
    await vi.advanceTimersByTimeAsync(2000);
    expect(buscar).toHaveBeenCalledTimes(3);
    expect(aviso).toHaveBeenCalled();
    parar();
    aviso.mockRestore();
  });

  it("falha lançada antes da promessa também não trava as próximas", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    const buscar = vi.fn((): Promise<void> => {
      throw new Error("na hora");
    });
    const parar = iniciarConsultaRepetida(buscar, 1000, abaFalsa().aba);
    await vi.advanceTimersByTimeAsync(1000);
    expect(buscar).toHaveBeenCalledTimes(2);
    parar();
    aviso.mockRestore();
  });
});
