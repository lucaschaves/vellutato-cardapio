import { describe, expect, it } from "vitest";
import { fotosExtrasParaPayload, listaFotos, MAX_FOTOS_EXTRAS } from "./fotosProduto";

describe("listaFotos", () => {
  it("capa primeiro, depois as extras, sem vazios nem repetidas, até 4", () => {
    expect(listaFotos("a", ["b", "", "a", "c", "d", "e"])).toEqual(["a", "b", "c", "d"]);
  });
  it("tolera coluna ausente e produto sem foto", () => {
    expect(listaFotos("a", undefined)).toEqual(["a"]);
    expect(listaFotos(null, null)).toEqual([]);
  });
});

describe("fotosExtrasParaPayload", () => {
  it("não envia a coluna quando nada mudou (salvar continua funcionando sem a migration)", () => {
    expect(fotosExtrasParaPayload([], [])).toEqual({});
    expect(fotosExtrasParaPayload(["x"], ["x"])).toEqual({});
  });
  it("envia quando adiciona ou remove, limitado a 3", () => {
    expect(fotosExtrasParaPayload([], ["x"])).toEqual({ fotos_extras: ["x"] });
    expect(fotosExtrasParaPayload(["x"], [])).toEqual({ fotos_extras: [] });
    expect(fotosExtrasParaPayload([], ["1", "2", "3", "4"]).fotos_extras).toHaveLength(MAX_FOTOS_EXTRAS);
  });
});
