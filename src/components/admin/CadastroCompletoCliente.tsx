import { Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { listarEnderecos, type EnderecoCliente } from "../../lib/deliveryCliente";
import { supabase } from "../../lib/supabase";
import { textoCadastro, textoEndereco } from "../../lib/textoCadastro";
import { Button } from "../ui/button";

interface Props {
  cliente: {
    id: string;
    nome: string;
    celular: string;
    email: string | null;
    cpf: string | null;
    created_at: string | null;
  };
}

async function copiar(texto: string, oQue: string) {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success(`${oQue} copiado`);
  } catch {
    toast.error("Não foi possível copiar");
  }
}

/** Endereços cadastrados e cópia dos dados do cliente. */
export function CadastroCompletoCliente({ cliente }: Props) {
  const [enderecos, setEnderecos] = useState<EnderecoCliente[] | null>(null);
  const [cpfDoPedido, setCpfDoPedido] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    void listarEnderecos(cliente.id)
      .then((lista) => ativo && setEnderecos(lista))
      .catch((e) => {
        console.error("[ERRO - ENDEREÇOS DO CLIENTE]", e);
        toast.error("Falha ao carregar os endereços.");
      });
    // muita gente só informa o CPF no pedido; o cadastro fica sem
    if (!cliente.cpf) {
      void supabase
        .from("pedidos")
        .select("cpf_nota")
        .eq("cliente_id", cliente.id)
        .not("cpf_nota", "is", null)
        .order("criado_em", { ascending: false })
        .limit(1)
        .maybeSingle()
        .then(({ data }) => ativo && setCpfDoPedido((data as { cpf_nota?: string } | null)?.cpf_nota ?? null));
    }
    return () => {
      ativo = false;
    };
  }, [cliente.id, cliente.cpf]);

  return (
    <div className="bg-white dark:bg-surface-dark border border-gray-200 dark:border-gray-800 rounded-2xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">Endereços</h2>
        <Button
          type="button"
          variant="outline"
          onClick={() => void copiar(textoCadastro({ ...cliente, cpf: cliente.cpf || cpfDoPedido }, enderecos ?? []), "Cadastro")}
        >
          <Copy size={16} />
          Copiar todos os dados
        </Button>
      </div>

      {!cliente.cpf && cpfDoPedido && (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          CPF informado no último pedido: <strong>{cpfDoPedido}</strong>
        </p>
      )}

      {enderecos === null ? (
        <p className="text-sm text-gray-500">Carregando…</p>
      ) : enderecos.length === 0 ? (
        <p className="text-sm text-gray-500">Nenhum endereço cadastrado.</p>
      ) : (
        <ul className="space-y-2">
          {enderecos.map((e) => (
            <li key={e.id} className="flex items-start justify-between gap-3 rounded-xl border border-gray-200 dark:border-gray-800 p-3">
              <p className="text-sm text-gray-700 dark:text-gray-200">
                <span className="block text-xs font-bold text-gray-500">
                  {e.rotulo || "Endereço"}
                  {e.padrao ? " · principal" : ""}
                </span>
                {textoEndereco(e)}
              </p>
              <Button type="button" variant="outline" size="sm" onClick={() => void copiar(textoEndereco(e), "Endereço")}>
                <Copy size={14} />
                Copiar
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
