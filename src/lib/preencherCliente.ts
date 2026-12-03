import { formatarCpf } from "./deliveryCliente";
import { formatarTelefoneBr } from "./telefone";

type Cadastro = {
  nome?: string | null;
  celular?: string | null;
  cpf?: string | null;
  email?: string | null;
};

/** E-mail da conta, sem o endereço interno criado para o acesso por celular e CPF. */
export function emailDoCliente(email: string | null | undefined): string {
  const limpo = email?.trim() ?? "";
  return limpo.endsWith(".invalid") ? "" : limpo;
}

/** Campos do checkout a partir da conta logada; vazio onde a conta não tem o dado. */
export function dadosParaCheckout(
  cliente: Cadastro | null | undefined,
  emailLogin: string | null | undefined,
) {
  return {
    nome: cliente?.nome?.trim() || "",
    telefone: cliente?.celular ? formatarTelefoneBr(cliente.celular) : "",
    cpf: cliente?.cpf ? formatarCpf(cliente.cpf) : "",
    email: cliente?.email?.trim() || emailDoCliente(emailLogin),
  };
}

/** Valor do campo quando a conta chega: ela troca o que veio do aparelho, nunca o que a pessoa digitou. */
export function preferirConta(atual: string, doAparelho: string, daConta: string): string {
  return daConta && (atual === "" || atual === doAparelho) ? daConta : atual;
}
