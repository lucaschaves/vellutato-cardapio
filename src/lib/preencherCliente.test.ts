import { describe, expect, it } from "vitest";
import { dadosParaCheckout } from "./preencherCliente";

describe("dadosParaCheckout", () => {
  it("usa o cadastro, já formatado", () => {
    expect(
      dadosParaCheckout(
        { nome: " Maria Silva ", celular: "11999998888", cpf: "12345678909", email: "m@example.com" },
        "login@example.com",
      ),
    ).toEqual({ nome: "Maria Silva", telefone: "(11) 99999-8888", cpf: "123.456.789-09", email: "m@example.com" });
  });
  it("sem e-mail no cadastro usa o do login; o que falta fica vazio", () => {
    expect(dadosParaCheckout({ nome: "Maria Silva", celular: null }, "login@example.com")).toEqual({
      nome: "Maria Silva", telefone: "", cpf: "", email: "login@example.com",
    });
    expect(dadosParaCheckout(null, null)).toEqual({ nome: "", telefone: "", cpf: "", email: "" });
  });
});
