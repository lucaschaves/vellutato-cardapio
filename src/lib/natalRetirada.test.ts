import { describe, expect, it } from "vitest";
import { datasProntaEntrega, horasProntaEntrega, horasRetiradaNatal, primeiraRetiradaNatal } from "./natal";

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

describe("pronta entrega", () => {
  const regrasPronta = { datas: ["2026-12-24"], antecedencia_horas: 2, categorias: ["tone", "panela"] };
  const agora = new Date("2026-12-23T21:00:00-03:00");
  it("vale só quando todos os itens são liberados e a data não passou", () => {
    expect(datasProntaEntrega(agora, regrasPronta, ["tone", "panela"])).toEqual(["2026-12-24"]);
    expect(datasProntaEntrega(agora, regrasPronta, ["tone", "cookies"])).toEqual([]);
    expect(datasProntaEntrega(agora, regrasPronta, [])).toEqual([]);
    expect(datasProntaEntrega(new Date("2026-12-25T10:00:00-03:00"), regrasPronta, ["tone"])).toEqual([]);
  });
  it("exige 2 horas de antecedência", () => {
    const horas = ["14:30", "15:45", "16:00", "17:00"];
    expect(horasProntaEntrega(new Date("2026-12-24T13:50:00-03:00"), "2026-12-24", horas)).toEqual(["16:00", "17:00"]);
  });
});
