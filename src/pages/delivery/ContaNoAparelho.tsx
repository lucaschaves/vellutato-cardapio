import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { EntradaCelularCpf } from "../../components/EntradaCelularCpf";
import { sairDaEntrada } from "../../lib/entradaCelular";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import {
  apagarDadosDeliveryLocal,
  lerEnderecoDeliveryLocal,
  lerGuestDeliveryLocal,
  removerEnderecoDeliveryLocal,
  salvarGuestDeliveryLocal,
} from "../../lib/deliveryGuestStorage";
import { formatarTelefoneBr, mensagemTelefoneInvalido } from "../../lib/telefone";
import { limparRascunhoEndereco } from "./DeliveryEndereco";

/** "Minha conta" sem login: só o que está guardado neste aparelho. Nada é buscado pelo celular. */
export function ContaNoAparelho() {
  const [dados, setDados] = useState(() => {
    const g = lerGuestDeliveryLocal();
    return { nome: g?.nome ?? "", telefone: g?.telefone ?? "", email: g?.email ?? "" };
  });
  const [endereco, setEndereco] = useState(() => lerEnderecoDeliveryLocal());
  const [versaoEntrada, setVersaoEntrada] = useState(0);

  const relerDoAparelho = () => {
    const g = lerGuestDeliveryLocal();
    setDados({ nome: g?.nome ?? "", telefone: g?.telefone ?? "", email: g?.email ?? "" });
    setEndereco(lerEnderecoDeliveryLocal());
  };

  const salvar = () => {
    const erro = dados.telefone ? mensagemTelefoneInvalido(dados.telefone) : null;
    if (erro) {
      toast.warning(erro);
      return;
    }
    salvarGuestDeliveryLocal(dados);
    toast.success("Dados guardados neste aparelho");
  };

  const removerEndereco = () => {
    removerEnderecoDeliveryLocal();
    limparRascunhoEndereco();
    setEndereco(null);
  };

  const apagarTudo = () => {
    sairDaEntrada();
    setVersaoEntrada((v) => v + 1);
    apagarDadosDeliveryLocal();
    limparRascunhoEndereco();
    setDados({ nome: "", telefone: "", email: "" });
    setEndereco(null);
    toast.success("Seus dados foram apagados deste aparelho");
  };

  const campo = (rotulo: string, chave: keyof typeof dados, extra: React.ComponentProps<typeof Input>) => (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{rotulo}</span>
      <Input
        {...extra}
        value={dados[chave]}
        onChange={(e) =>
          setDados((d) => ({
            ...d,
            [chave]: chave === "telefone" ? formatarTelefoneBr(e.target.value) : e.target.value,
          }))
        }
      />
    </label>
  );

  return (
    <div className="max-w-md mx-auto space-y-4 py-4">
      <div className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-zinc-900">Minha conta</h1>
        <p className="text-sm text-zinc-500">Dados guardados neste aparelho para agilizar o próximo pedido.</p>
      </div>

      <EntradaCelularCpf key={versaoEntrada} onMudar={relerDoAparelho} />

      <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-3 shadow-sm">
        {campo("Nome completo", "nome", { autoComplete: "name" })}
        {campo("Telefone / WhatsApp", "telefone", { inputMode: "tel", autoComplete: "tel", maxLength: 15 })}
        {campo("E-mail", "email", { type: "email", autoComplete: "email" })}
        <Button className="w-full h-11 bg-cookie-primary hover:bg-cookie-primary-hover" onClick={salvar}>
          Guardar neste aparelho
        </Button>
      </div>

      {endereco && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-2 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Último endereço</p>
          <p className="text-sm">
            {endereco.rua}, {endereco.numero} — {endereco.bairro}, {endereco.cidade}/{endereco.uf}
          </p>
          <button type="button" className="text-sm font-semibold text-cookie-primary" onClick={removerEndereco}>
            Remover deste aparelho
          </button>
        </div>
      )}

      <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
        Resgate de pontos e cupons exclusivos da conta estão temporariamente indisponíveis. Códigos de
        cupom continuam valendo na hora do pedido.
      </p>

      <div className="flex flex-col items-center gap-2">
        <Link to="/pedidos" className="text-sm font-semibold text-cookie-primary">
          Ver meus pedidos
        </Link>
        <button type="button" className="text-xs text-zinc-500 underline" onClick={apagarTudo}>
          Apagar meus dados deste aparelho
        </button>
      </div>
    </div>
  );
}
