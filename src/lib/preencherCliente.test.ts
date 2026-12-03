import { describe, expect, it } from "vitest";
import { dadosParaCheckout, emailDoCliente, preferirConta } from "./preencherCliente";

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

describe("preferirConta", () => {
  it("a conta vence o que veio do aparelho, mas não o que a pessoa digitou", () => {
    expect(preferirConta("", "", "Maria Conta")).toBe("Maria Conta");
    expect(preferirConta("Maria Aparelho", "Maria Aparelho", "Maria Conta")).toBe("Maria Conta");
    expect(preferirConta("Digitado", "Maria Aparelho", "Maria Conta")).toBe("Digitado");
  });
  it("conta sem o dado não apaga o campo", () => {
    expect(preferirConta("Maria Aparelho", "Maria Aparelho", "")).toBe("Maria Aparelho");
  });
});

describe("e-mail do acesso por celular", () => {
  it("o endereço interno nunca aparece como e-mail do cliente", () => {
    expect(emailDoCliente("acesso-123@acesso.vellutato.invalid")).toBe("");
    expect(emailDoCliente("m@example.com")).toBe("m@example.com");
    expect(dadosParaCheckout({ nome: "Ana" }, "acesso-123@acesso.vellutato.invalid").email).toBe("");
  });
});
