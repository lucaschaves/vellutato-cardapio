import { useState } from "react";
import { Link } from "react-router-dom";
import { formatarCpf, cpfValido } from "../lib/deliveryCliente";
import { entrarComCelularCpf, lerEntrada, sairDaEntrada } from "../lib/entradaCelular";
import { formatarTelefoneBr, mensagemTelefoneInvalido } from "../lib/telefone";
import { urlDelivery } from "../lib/urlDelivery";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

/** Entrar com celular e CPF (provisório). `onMudar` avisa a tela para reler os dados do aparelho. */
export function EntradaCelularCpf({ onMudar }: { onMudar: () => void }) {
  const [entrada, setEntrada] = useState(lerEntrada);
  const [celular, setCelular] = useState("");
  const [cpf, setCpf] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (entrada) {
    return (
      <div className="rounded-2xl border border-cookie-primary/30 bg-white p-4 shadow-sm space-y-2">
        <p className="text-lg font-bold">Olá, {entrada.nome.split(" ")[0]}</p>
        <p className="text-sm text-zinc-600">
          Você tem <strong>{entrada.pontos}</strong> {entrada.pontos === 1 ? "ponto" : "pontos"}.
        </p>
        <div className="flex items-center justify-between gap-3">
          <Link to={urlDelivery("/pedidos")} className="text-sm font-semibold text-cookie-primary">
            Ver meus pedidos
          </Link>
          <button
            type="button"
            className="text-xs text-zinc-500 underline"
            onClick={() => {
              sairDaEntrada();
              setEntrada(null);
              onMudar();
            }}
          >
            Sair
          </button>
        </div>
      </div>
    );
  }

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalido = mensagemTelefoneInvalido(celular) ?? (cpfValido(cpf) ? null : "Informe um CPF válido.");
    if (invalido) {
      setErro(invalido);
      return;
    }
    setEnviando(true);
    const falha = await entrarComCelularCpf(celular, cpf);
    setEnviando(false);
    setErro(falha);
    if (!falha) {
      setEntrada(lerEntrada());
      onMudar();
    }
  };

  return (
    <form onSubmit={(e) => void entrar(e)} className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3">
      <div>
        <p className="text-lg font-bold">Entrar</p>
        <p className="text-sm text-zinc-500">Use o celular e o CPF dos seus pedidos já pagos.</p>
      </div>
      <label className="block space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Celular</span>
        <Input inputMode="tel" autoComplete="tel" maxLength={15} value={celular} onChange={(e) => setCelular(formatarTelefoneBr(e.target.value))} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">CPF</span>
        <Input inputMode="numeric" maxLength={14} value={cpf} onChange={(e) => setCpf(formatarCpf(e.target.value))} />
      </label>
      {erro && <p role="alert" className="text-sm font-medium text-red-700">{erro}</p>}
      <Button type="submit" disabled={enviando} className="w-full h-11 bg-cookie-primary hover:bg-cookie-primary-hover">
        {enviando ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
