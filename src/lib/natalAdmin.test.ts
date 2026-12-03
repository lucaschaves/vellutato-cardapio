import { describe, expect, it } from "vitest";
import {
  inputSpParaIso,
  isoParaInputSp,
  medidaParaPayload,
  mostrarCampoMedida,
} from "./natalAdmin";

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

describe("medida no admin de produtos de evento", () => {
  const natal = { canal: true, colecao: "natal" as const };
  const caixa = { canal: true, colecao: "evento" as const };
  const normal = { canal: false, colecao: "evento" as const };

  it("produto de Natal mantém o peso", () => {
    expect(medidaParaPayload(natal, 300, "g")).toEqual({ medida_valor: 300, medida_unidade: "g" });
  });

  it("caixa de evento continua sem medida", () => {
    expect(medidaParaPayload(caixa, 300, "g")).toEqual({ medida_valor: null, medida_unidade: null });
  });

  it("produto normal mantém a medida", () => {
    expect(medidaParaPayload(normal, 1.6, "kg")).toEqual({ medida_valor: 1.6, medida_unidade: "kg" });
  });

  it("campo de medida aparece no Natal e no normal, não na caixa de evento", () => {
    expect(mostrarCampoMedida(natal)).toBe(true);
    expect(mostrarCampoMedida(normal)).toBe(true);
    expect(mostrarCampoMedida(caixa)).toBe(false);
  });
});
