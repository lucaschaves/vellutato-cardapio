import { describe, expect, it } from "vitest";
import {
  FORM_EVENTO_VAZIO,
  formEventoDeProduto,
  formEventoParaPayload,
} from "./CamposProdutoEvento";

describe("formEventoParaPayload", () => {
  it("produto de Natal grava colecao, categoria e canal_evento true", () => {
    const payload = formEventoParaPayload({
      ...FORM_EVENTO_VAZIO,
      canal: true,
      colecao: "natal",
      categoriaNatalId: "cat-1",
    });
    expect(payload.colecao_evento).toBe("natal");
    expect(payload.natal_categoria_id).toBe("cat-1");
    expect(payload.canal_evento).toBe(true);
  });

  it("Natal garante canal_evento mesmo com o canal desmarcado no form", () => {
    const payload = formEventoParaPayload({
      ...FORM_EVENTO_VAZIO,
      canal: false,
      colecao: "natal",
      categoriaNatalId: "cat-1",
    });
    expect(payload.canal_evento).toBe(true);
  });

  it("produto de evento nao envia as colunas de Natal", () => {
    const payload = formEventoParaPayload({
      ...FORM_EVENTO_VAZIO,
      canal: true,
      colecao: "evento",
      categoriaNatalId: "cat-1",
    });
    expect("colecao_evento" in payload).toBe(false);
    expect("natal_categoria_id" in payload).toBe(false);
    expect(payload.canal_evento).toBe(true);
  });
});

describe("formEventoParaPayload sem Natal (banco ainda sem as colunas)", () => {
  it("produto comum nao envia colecao_evento nem natal_categoria_id", () => {
    const payload = formEventoParaPayload(FORM_EVENTO_VAZIO);
    expect("colecao_evento" in payload).toBe(false);
    expect("natal_categoria_id" in payload).toBe(false);
    expect(payload.canal_evento).toBe(false);
  });

  it("produto de Eventos tambem nao envia as chaves", () => {
    const payload = formEventoParaPayload({
      ...FORM_EVENTO_VAZIO,
      canal: true,
      colecao: "evento",
      sabores: "A, B",
    });
    expect("colecao_evento" in payload).toBe(false);
    expect("natal_categoria_id" in payload).toBe(false);
    expect(payload.canal_evento).toBe(true);
  });

  it("produto que era de Natal e sai do Natal envia as chaves para limpar", () => {
    const payload = formEventoParaPayload(
      { ...FORM_EVENTO_VAZIO, canal: true, colecao: "evento", categoriaNatalId: "c" },
      { eraNatal: true },
    );
    expect(payload).toMatchObject({
      colecao_evento: "evento",
      natal_categoria_id: null,
    });
  });

  it("produto que era de Natal e deixa de ser evento tambem limpa as chaves", () => {
    const payload = formEventoParaPayload(FORM_EVENTO_VAZIO, { eraNatal: true });
    expect(payload).toMatchObject({
      colecao_evento: "evento",
      natal_categoria_id: null,
      canal_evento: false,
    });
  });
});

describe("formEventoDeProduto", () => {
  it("lê colecao e categoria de Natal do produto", () => {
    const form = formEventoDeProduto({
      canal_evento: true,
      colecao_evento: "natal",
      natal_categoria_id: "cat-9",
    });
    expect(form.colecao).toBe("natal");
    expect(form.categoriaNatalId).toBe("cat-9");
  });

  it("assume evento quando a coluna é nula ou desconhecida", () => {
    const form = formEventoDeProduto({ canal_evento: true });
    expect(form.colecao).toBe("evento");
    expect(form.categoriaNatalId).toBe("");
  });
});
