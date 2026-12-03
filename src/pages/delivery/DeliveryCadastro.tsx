import { Navigate, useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/button";
import { useDeliveryCliente } from "../../hooks/useDeliveryCliente";

/**
 * Ligar uma conta de login a um cadastro está suspenso: o site fazia isso só pelo celular digitado, o que
 * permitia assumir o cadastro de outra pessoa. Volta com a confirmação da loja (plano 2B).
 */
export function DeliveryCadastro() {
  const { usuario, carregando } = useDeliveryCliente();
  const navigate = useNavigate();

  if (!carregando && !usuario) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="max-w-md mx-auto space-y-4 py-4">
      <h1 className="text-2xl font-black">Sua conta</h1>
      <p className="text-sm text-zinc-600">
        Ligar a conta a um cadastro está temporariamente indisponível. Você pode fazer pedidos
        normalmente: basta informar nome e celular na hora de pagar.
      </p>
      <Button
        className="w-full bg-cookie-primary hover:bg-cookie-primary-hover"
        onClick={() => navigate("/", { replace: true })}
      >
        Voltar ao cardápio
      </Button>
    </div>
  );
}
