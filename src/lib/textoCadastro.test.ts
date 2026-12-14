import { describe, expect, it } from "vitest";
import { textoCadastro, textoEndereco } from "./textoCadastro";

const e = { rua: "Rua A", numero: "10", bairro: "Centro", cidade: "Joinville", uf: "SC", cep: "89200000", complemento: "", referencia: "Portão azul" };

describe("texto do cadastro", () => {
  it("monta o endereço em uma linha, sem campos vazios", () => {
    expect(textoEndereco(e)).toBe("Rua A, 10, Centro, Joinville/SC, CEP 89200-000, Ref.: Portão azul");
  });
  it("junta os dados e omite o que não existe", () => {
    expect(textoCadastro({ nome: "Ana", celular: "47999990000", email: null, cpf: null }, [])).toBe("Nome: Ana\nCelular: 47999990000");
  });
});
