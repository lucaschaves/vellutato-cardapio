import { describe, expect, it } from "vitest";
import { inputSpParaIso, isoParaInputSp } from "./natalAdmin";

describe("natalAdmin datas", () => {
  it("converte entre Brasília e UTC", () => {
    expect(inputSpParaIso("2026-12-20T23:30")).toBe("2026-12-21T02:30:00.000Z");
    expect(isoParaInputSp("2026-12-21T02:30:00.000Z")).toBe("2026-12-20T23:30");
  });

  it("vazio ou inválido vira null / string vazia", () => {
    expect(inputSpParaIso("")).toBeNull();
    expect(inputSpParaIso("abc")).toBeNull();
    expect(isoParaInputSp(null)).toBe("");
  });
});
