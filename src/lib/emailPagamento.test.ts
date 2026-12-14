import { describe, expect, it } from "vitest";
import { erroEmailPagamento } from "./emailPagamento";

describe("erroEmailPagamento", () => {
  it("aceita endereços comuns, com espaços e maiúsculas", () => {
    for (const e of ["ana@gmail.com", " Ana.Silva+x@Empresa.com.br "]) expect(erroEmailPagamento(e)).toBeNull();
  });
  it("recusa vazio, formato quebrado, acento e o e-mail interno do acesso por celular", () => {
    for (const e of ["", "ana", "ana@gmail", "ana @gmail.com", "ana..s@gmail.com", "joão@gmail.com", "ana@gmail,com", "acesso-1@acesso.vellutato.invalid"]) {
      expect(erroEmailPagamento(e)).not.toBeNull();
    }
  });
  it("aponta domínio digitado errado", () => {
    expect(erroEmailPagamento("ana@gmail.con")).toContain("@gmail.com");
    expect(erroEmailPagamento("ana@hotmial.com")).toContain("@hotmail.com");
  });
});
