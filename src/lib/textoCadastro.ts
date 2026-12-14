type Endereco = {
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  complemento?: string | null;
  referencia?: string | null;
};

type Cadastro = {
  nome: string;
  celular: string;
  email: string | null;
  cpf: string | null;
};

/** Endereço em uma linha, pronto para colar (mapa, motoboy, nota). */
export function textoEndereco(e: Endereco): string {
  const cep = e.cep.replace(/\D/g, "").replace(/^(\d{5})(\d{3})$/, "$1-$2");
  return [
    `${e.rua}, ${e.numero}`,
    e.complemento,
    e.bairro,
    `${e.cidade}/${e.uf}`,
    cep && `CEP ${cep}`,
    e.referencia && `Ref.: ${e.referencia}`,
  ]
    .filter((p) => p && String(p).trim())
    .join(", ");
}

export function textoCadastro(c: Cadastro, enderecos: Endereco[]): string {
  return [
    `Nome: ${c.nome}`,
    `Celular: ${c.celular}`,
    c.email && `E-mail: ${c.email}`,
    c.cpf && `CPF: ${c.cpf}`,
    ...enderecos.map((e) => `Endereço: ${textoEndereco(e)}`),
  ]
    .filter(Boolean)
    .join("\n");
}
