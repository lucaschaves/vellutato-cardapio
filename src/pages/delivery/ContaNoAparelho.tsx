import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { EntradaCelularCpf } from "../../components/EntradaCelularCpf";
import {
  apagarDadosDeliveryLocal,
  lerEnderecoDeliveryLocal,
  lerGuestDeliveryLocal,
} from "../../lib/deliveryGuestStorage";
import { sairDaEntrada } from "../../lib/entradaCelular";
import { limparRascunhoEndereco } from "./DeliveryEndereco";

function temDadosNoAparelho(): boolean {
  return Boolean(lerGuestDeliveryLocal() || lerEnderecoDeliveryLocal());
}

/** "Minha conta" sem login completo: entrar ou cadastrar. */
export function ContaNoAparelho() {
  const [temDados, setTemDados] = useState(temDadosNoAparelho);
  const [versao, setVersao] = useState(0);

  const apagarTudo = () => {
    sairDaEntrada();
    apagarDadosDeliveryLocal();
    limparRascunhoEndereco();
    setTemDados(false);
    setVersao((v) => v + 1);
    toast.success("Seus dados foram apagados deste aparelho");
  };

  return (
    <div className="max-w-md mx-auto space-y-4 py-4">
      <h1 className="text-xl font-bold tracking-tight text-zinc-900">Minha conta</h1>

      <EntradaCelularCpf key={versao} onMudar={() => setTemDados(temDadosNoAparelho())} />

      <div className="flex flex-col items-center gap-2">
        <Link to="/pedidos" className="text-sm font-semibold text-cookie-primary">
          Ver meus pedidos
        </Link>
        {/* quem comprou sem entrar também deixa dados aqui: precisa poder apagar */}
        {temDados && (
          <button type="button" className="text-xs text-zinc-500 underline" onClick={apagarTudo}>
            Apagar meus dados deste aparelho
          </button>
        )}
      </div>
    </div>
  );
}
