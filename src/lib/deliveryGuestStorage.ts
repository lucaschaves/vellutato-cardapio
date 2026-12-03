import { apagarConversaLocal } from "./meusIdsLocais";
import { formatarTelefoneBr } from "./telefone";
import { normalizarTelefoneParaSalvar } from "./telefone";

const KEY_GUEST = "delivery_guest_v1";
const KEY_ENDERECO = "delivery_endereco_ultimo_v1";

export interface DeliveryGuestLocal {
  nome: string;
  telefone: string;
  email: string;
}

export interface DeliveryEnderecoLocal {
  cep: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  complemento: string;
  referencia: string;
  latitude: number | null;
  longitude: number | null;
}

function lerJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function lerGuestDeliveryLocal(): DeliveryGuestLocal | null {
  const g = lerJson<DeliveryGuestLocal>(KEY_GUEST);
  if (!g?.telefone && !g?.nome) return null;
  return {
    nome: g.nome || "",
    telefone: g.telefone ? formatarTelefoneBr(g.telefone) : "",
    email: g.email || "",
  };
}

export function salvarGuestDeliveryLocal(dados: {
  nome: string;
  telefone: string;
  email?: string | null;
}): void {
  const telefone = normalizarTelefoneParaSalvar(dados.telefone);
  const payload: DeliveryGuestLocal = {
    nome: dados.nome.trim(),
    telefone,
    email: (dados.email || "").trim(),
  };
  localStorage.setItem(KEY_GUEST, JSON.stringify(payload));
}

export function removerEnderecoDeliveryLocal(): void {
  localStorage.removeItem(KEY_ENDERECO);
}

/** Nome, celular, e-mail e endereço guardados neste aparelho (os pedidos guardados continuam). */
export function apagarDadosDeliveryLocal(): void {
  localStorage.removeItem(KEY_GUEST);
  removerEnderecoDeliveryLocal();
  apagarConversaLocal();
}

export function lerEnderecoDeliveryLocal(): DeliveryEnderecoLocal | null {
  const e = lerJson<DeliveryEnderecoLocal>(KEY_ENDERECO);
  if (!e?.cep || !e?.rua) return null;
  return {
    cep: e.cep || "",
    rua: e.rua || "",
    numero: e.numero || "",
    bairro: e.bairro || "",
    cidade: e.cidade || "",
    uf: e.uf || "",
    complemento: e.complemento || "",
    referencia: e.referencia || "",
    latitude: e.latitude ?? null,
    longitude: e.longitude ?? null,
  };
}

export function salvarEnderecoDeliveryLocal(
  endereco: DeliveryEnderecoLocal,
): void {
  localStorage.setItem(
    KEY_ENDERECO,
    JSON.stringify({
      cep: endereco.cep.replace(/\D/g, ""),
      rua: endereco.rua.trim(),
      numero: endereco.numero.trim(),
      bairro: endereco.bairro.trim(),
      cidade: endereco.cidade.trim(),
      uf: endereco.uf.trim().toUpperCase().slice(0, 2),
      complemento: (endereco.complemento || "").trim(),
      referencia: (endereco.referencia || "").trim(),
      latitude: endereco.latitude,
      longitude: endereco.longitude,
    }),
  );
}
