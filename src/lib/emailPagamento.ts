/** Erros de digitação comuns no domínio do e-mail. O Asaas recusa o pagamento com endereço inexistente. */
const DOMINIOS_ERRADOS: Record<string, string> = {
  "gmail.con": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com",
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmil.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gmail.com.br": "gmail.com",
  "hotmail.con": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "hotmal.com": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "outlook.con": "outlook.com",
  "outlok.com": "outlook.com",
  "yahoo.con": "yahoo.com",
  "icloud.con": "icloud.com",
};

/** Mensagem para mostrar ao cliente, ou null se o e-mail serve para o pagamento. */
export function erroEmailPagamento(email: string): string | null {
  const limpo = email.trim().toLowerCase();
  if (!limpo) return "Informe um e-mail para o pagamento.";
  const formato = /^[a-z0-9._%+-]+@([a-z0-9-]+\.)+[a-z]{2,}$/;
  if (!formato.test(limpo) || limpo.includes("..") || limpo.includes(".@") || limpo.endsWith(".invalid")) {
    return "E-mail inválido. Confira se está escrito certo.";
  }
  const dominio = limpo.split("@")[1];
  const certo = DOMINIOS_ERRADOS[dominio];
  return certo ? `Confira o e-mail: você quis dizer @${certo}?` : null;
}
