import { useState } from "react";
import { cpfDaEntrada } from "../lib/entradaCelular";
import { lerGuestDeliveryLocal, salvarGuestDeliveryLocal } from "../lib/deliveryGuestStorage";
import { dadosParaCheckout, preferirConta } from "../lib/preencherCliente";
import { useDeliveryCliente } from "./useDeliveryCliente";

/**
 * Nome, telefone, e-mail e CPF de quem compra nas encomendas. Começam com o que este aparelho guardou
 * (nada é buscado pelo celular); com login, os dados da conta têm preferência.
 */
export function useDadosComprador() {
  const [aparelho] = useState(() => {
    const g = lerGuestDeliveryLocal();
    return { nome: g?.nome ?? "", telefone: g?.telefone ?? "", email: g?.email ?? "" };
  });
  const [nome, setNome] = useState(aparelho.nome);
  const [telefone, setTelefone] = useState(aparelho.telefone);
  const [email, setEmail] = useState(aparelho.email);
  const [cpf, setCpf] = useState(cpfDaEntrada);

  const { usuario, cliente } = useDeliveryCliente();
  const chaveConta = usuario ? `${usuario.id}:${cliente?.id ?? ""}` : null;
  const [contaAplicada, setContaAplicada] = useState<string | null>(null);
  if (chaveConta && chaveConta !== contaAplicada) {
    const conta = dadosParaCheckout(cliente, usuario?.email);
    setContaAplicada(chaveConta);
    setNome((v) => preferirConta(v, aparelho.nome, conta.nome));
    setTelefone((v) => preferirConta(v, aparelho.telefone, conta.telefone));
    setEmail((v) => preferirConta(v, aparelho.email, conta.email));
    setCpf((v) => preferirConta(v, cpfDaEntrada(), conta.cpf));
  }

  return {
    nome, setNome, telefone, setTelefone, email, setEmail, cpf, setCpf,
    /** Há uma conta com cadastro preenchendo os campos. */
    daConta: Boolean(cliente),
    /** Há dados guardados neste aparelho. */
    doAparelho: Boolean(aparelho.nome || aparelho.telefone),
    /** Guarda para o próximo pedido neste aparelho (o CPF não é guardado). */
    lembrar: () => salvarGuestDeliveryLocal({ nome, telefone, email }),
  };
}
