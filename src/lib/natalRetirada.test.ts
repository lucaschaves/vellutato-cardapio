import { describe, expect, it } from "vitest";
import { horasRetiradaNatal, primeiraRetiradaNatal } from "./natal";

// segunda fechada, como na loja
const horarios = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ dia_semana: d, aberto: d !== 1, abre: "14:00", fecha: "21:00" }));
const regras = {
  dias_uteis_prazo: 2,
  corte_hora: "17:00:00",
  hora_minima: "14:30:00",
  horarios_dia: { "2026-12-31": { abre: "10:00", fecha: "14:00" } },
};

describe("retirada de Natal", () => {
  it("até as 17h sai no próximo dia aberto; depois, um dia mais tarde", () => {
    expect(primeiraRetiradaNatal(new Date("2026-12-22T17:00:00-03:00"), horarios, regras)).toBe("2026-12-23");
    expect(primeiraRetiradaNatal(new Date("2026-12-22T17:01:00-03:00"), horarios, regras)).toBe("2026-12-24");
    expect(primeiraRetiradaNatal(new Date("2026-12-20T10:00:00-03:00"), horarios, regras)).toBe("2026-12-22");
  });
  it("o primeiro dia começa às 14:30; os outros seguem a loja", () => {
    const loja = ["14:00", "14:15", "14:30", "15:00"];
    expect(horasRetiradaNatal("2026-12-23", loja, regras, "2026-12-23")).toEqual(["14:30", "15:00"]);
    expect(horasRetiradaNatal("2026-12-24", loja, regras, "2026-12-23")).toEqual(loja);
  });
  it("dia 31 vai das 10h às 14h, mesmo sendo o primeiro dia", () => {
    const horas = horasRetiradaNatal("2026-12-31", [], regras, "2026-12-31");
    expect(horas[0]).toBe("10:00");
    expect(horas.at(-1)).toBe("14:00");
  });
});
