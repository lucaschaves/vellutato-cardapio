/**
 * Confere o cabeçalho `x-hub-signature-256` da Meta: HMAC-SHA256 do corpo BRUTO com o "App Secret".
 * Sem segredo configurado, nada é aceito.
 */
export async function assinaturaMetaValida(
  corpoBruto: string,
  cabecalho: string | null,
  segredo: string | undefined,
): Promise<boolean> {
  const hex = /^sha256=([0-9a-f]{64})$/i.exec(cabecalho ?? "")?.[1];
  if (!segredo || !hex) return false;
  const bytes = Uint8Array.from(hex.match(/../g)!, (par) => parseInt(par, 16));
  const codificar = (texto: string) => new TextEncoder().encode(texto);
  const chave = await crypto.subtle.importKey(
    "raw",
    codificar(segredo),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  // verify compara em tempo constante
  return crypto.subtle.verify("HMAC", chave, bytes, codificar(corpoBruto));
}
