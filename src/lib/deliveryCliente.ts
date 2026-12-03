import { sanitizarCoordsCep } from "./geocodeEndereco";
import { supabase } from "./supabase";
import { mensagemNomeIncompleto } from "./nomePessoa";
import { normalizarTelefoneParaSalvar } from "./telefone";

export interface ClienteDelivery {
  id: string;
  nome: string;
  celular: string | null;
  cpf: string | null;
  email: string | null;
  auth_user_id: string | null;
  total_pedidos: number;
  valor_gasto: number;
}

export interface EnderecoCliente {
  id: string;
  cliente_id: string;
  rotulo: string | null;
  cep: string;
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  complemento: string | null;
  referencia: string | null;
  latitude: number | null;
  longitude: number | null;
  padrao: boolean;
}

function soDigitosCpf(cpf: string): string {
  return cpf.replace(/\D/g, "").slice(0, 11);
}

export function formatarCpf(valor: string): string {
  const d = soDigitosCpf(valor);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9)
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** Máscara de CEP: 00000-000 (só dígitos, máx. 8). */
export function formatarCep(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 5) return d;
  return `${d.slice(0, 5)}-${d.slice(5)}`;
}

export function cpfValido(cpf: string): boolean {
  const d = soDigitosCpf(cpf);
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  let soma = 0;
  for (let i = 0; i < 9; i++) soma += Number(d[i]) * (10 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;
  if (resto !== Number(d[9])) return false;
  soma = 0;
  for (let i = 0; i < 10; i++) soma += Number(d[i]) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10) resto = 0;
  return resto === Number(d[10]);
}

function mapClienteDelivery(data: {
  id: string;
  nome: string;
  celular: string | null;
  cpf: string | null;
  email: string | null;
  auth_user_id: string | null;
  total_pedidos: number | null;
  valor_gasto: number | null;
}): ClienteDelivery {
  return {
    id: data.id,
    nome: data.nome,
    celular: data.celular,
    cpf: data.cpf,
    email: data.email,
    auth_user_id: data.auth_user_id,
    total_pedidos: Number(data.total_pedidos ?? 0),
    valor_gasto: Number(data.valor_gasto ?? 0),
  };
}

const SELECT_CLIENTE_DELIVERY =
  "id, nome, celular, cpf, email, auth_user_id, total_pedidos, valor_gasto";

export async function buscarClientePorAuthUserId(
  authUserId: string,
): Promise<ClienteDelivery | null> {
  const { data, error } = await supabase
    .from("clientes")
    .select(SELECT_CLIENTE_DELIVERY)
    .eq("auth_user_id", authUserId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (data) return mapClienteDelivery(data);

  // acesso por celular e CPF: o cadastro é ligado à sessão pelo banco, não por auth_user_id
  const meus = await supabase.rpc("meus_cliente_ids");
  const id = (meus.data as string[] | null)?.[0];
  if (meus.error || !id) return null;
  const porId = await supabase.from("clientes").select(SELECT_CLIENTE_DELIVERY).eq("id", id).maybeSingle();
  if (porId.error) throw new Error(porId.error.message);
  return porId.data ? mapClienteDelivery(porId.data) : null;
}

export async function buscarClienteDeliveryPorCelular(
  celular: string,
): Promise<ClienteDelivery | null> {
  const celularNormalizado = normalizarTelefoneParaSalvar(celular);
  if (celularNormalizado.length < 10) return null;

  const { data, error } = await supabase
    .from("clientes")
    .select(SELECT_CLIENTE_DELIVERY)
    .eq("celular", celularNormalizado)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  return mapClienteDelivery(data);
}

export function cadastroDeliveryCompleto(c: ClienteDelivery | null): boolean {
  if (!c) return false;
  return Boolean(
    c.nome?.trim() &&
      c.cpf &&
      soDigitosCpf(c.cpf).length === 11 &&
      c.celular &&
      normalizarTelefoneParaSalvar(c.celular).length >= 10,
  );
}

/** Quem tem login altera o próprio cadastro. O celular só a loja muda. */
export async function atualizarMeuCadastro(
  clienteId: string,
  dados: { nome: string; email: string | null },
): Promise<ClienteDelivery> {
  const nome = dados.nome.trim();
  const erroNome = mensagemNomeIncompleto(nome);
  if (erroNome) throw new Error(erroNome);

  const { data, error } = await supabase
    .from("clientes")
    .update({ nome, email: dados.email?.trim() || null })
    .eq("id", clienteId)
    .select(SELECT_CLIENTE_DELIVERY)
    .single();
  if (error) throw new Error(error.message);
  return mapClienteDelivery(data);
}

export async function listarEnderecos(
  clienteId: string,
): Promise<EnderecoCliente[]> {
  const { data, error } = await supabase
    .from("cliente_enderecos")
    .select("*")
    .eq("cliente_id", clienteId)
    .order("padrao", { ascending: false })
    .order("criado_em", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as EnderecoCliente[];
}

export async function salvarEndereco(
  endereco: Omit<EnderecoCliente, "id"> & { id?: string },
): Promise<EnderecoCliente> {
  if (endereco.padrao) {
    await supabase
      .from("cliente_enderecos")
      .update({ padrao: false })
      .eq("cliente_id", endereco.cliente_id);
  }

  const cepLimpo = endereco.cep.replace(/\D/g, "");
  const payload = {
    cliente_id: endereco.cliente_id,
    rotulo: endereco.rotulo,
    cep: cepLimpo,
    rua: endereco.rua,
    numero: endereco.numero,
    bairro: endereco.bairro,
    cidade: endereco.cidade,
    uf: endereco.uf,
    complemento: endereco.complemento,
    referencia: endereco.referencia,
    latitude: endereco.latitude,
    longitude: endereco.longitude,
    padrao: endereco.padrao,
    atualizado_em: new Date().toISOString(),
  };

  // Evita duplicar o mesmo CEP+número do cliente
  if (!endereco.id) {
    const { data: existente } = await supabase
      .from("cliente_enderecos")
      .select("id")
      .eq("cliente_id", endereco.cliente_id)
      .eq("cep", cepLimpo)
      .eq("numero", endereco.numero)
      .maybeSingle();
    if (existente?.id) {
      const { data, error } = await supabase
        .from("cliente_enderecos")
        .update(payload)
        .eq("id", existente.id)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return data as EnderecoCliente;
    }
  }

  if (endereco.id) {
    const { data, error } = await supabase
      .from("cliente_enderecos")
      .update(payload)
      .eq("id", endereco.id)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as EnderecoCliente;
  }

  const { data, error } = await supabase
    .from("cliente_enderecos")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as EnderecoCliente;
}

export async function excluirEndereco(id: string): Promise<void> {
  const { error } = await supabase
    .from("cliente_enderecos")
    .delete()
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export {
  geocodificarEndereco,
  coordsPorCepBrasilApi,
  formatarCepComHifen,
  nominatimHitAceitavel,
  sanitizarCoordsCep,
} from "./geocodeEndereco";

/** Busca endereço: BrasilAPI (com coords) → ViaCEP. */
export async function buscarCep(cep: string): Promise<{
  rua: string;
  bairro: string;
  cidade: string;
  uf: string;
  latitude: number | null;
  longitude: number | null;
} | null> {
  const limpo = cep.replace(/\D/g, "");
  if (limpo.length !== 8) return null;

  // 1) BrasilAPI v2 — texto + coordenadas do trecho
  try {
    const res = await fetch(`https://brasilapi.com.br/api/cep/v2/${limpo}`);
    if (res.ok) {
      const data = (await res.json()) as {
        street?: string;
        neighborhood?: string;
        city?: string;
        state?: string;
        location?: {
          coordinates?: { latitude?: string; longitude?: string };
        };
      };
      const lat = Number(data.location?.coordinates?.latitude);
      const lng = Number(data.location?.coordinates?.longitude);
      if (data.city || data.street || data.neighborhood) {
        const bairro = data.neighborhood || "";
        const coords = await sanitizarCoordsCep({
          latitude: Number.isFinite(lat) ? lat : null,
          longitude: Number.isFinite(lng) ? lng : null,
          bairro,
        });
        return {
          rua: data.street || "",
          bairro,
          cidade: data.city || "",
          uf: data.state || "",
          latitude: coords.latitude,
          longitude: coords.longitude,
        };
      }
    }
  } catch {
    // cai no ViaCEP
  }

  // 2) ViaCEP (sem coords)
  const res = await fetch(`https://viacep.com.br/ws/${limpo}/json/`);
  const data = await res.json();
  if (data.erro) return null;
  return {
    rua: data.logradouro || "",
    bairro: data.bairro || "",
    cidade: data.localidade || "",
    uf: data.uf || "",
    latitude: null,
    longitude: null,
  };
}
