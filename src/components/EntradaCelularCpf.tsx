import { useState } from "react";
import { Link } from "react-router-dom";
import { cpfValido, formatarCpf } from "../lib/deliveryCliente";
import {
  cadastrarNesteAparelho,
  entrarComCelularCpf,
  lerEntrada,
  sairDaEntrada,
} from "../lib/entradaCelular";
import { mensagemNomeIncompleto } from "../lib/nomePessoa";
import { formatarTelefoneBr, mensagemTelefoneInvalido } from "../lib/telefone";
import { urlDelivery } from "../lib/urlDelivery";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

/** Entrar com celular e CPF, ou cadastrar (provisório). `onMudar` avisa a tela para reler o aparelho. */
export function EntradaCelularCpf({ onMudar }: { onMudar: () => void }) {
  const [entrada, setEntrada] = useState(lerEntrada);
  const [modo, setModo] = useState<"entrar" | "cadastrar">("entrar");
  const [nome, setNome] = useState("");
  const [celular, setCelular] = useState("");
  const [cpf, setCpf] = useState("");
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const cadastrando = modo === "cadastrar";

  if (entrada) {
    return (
      <div className="rounded-2xl border border-cookie-primary/30 bg-white p-4 shadow-sm space-y-2">
        <p className="text-lg font-bold">Olá, {entrada.nome.split(" ")[0]}</p>
        <p className="text-sm text-zinc-600">
          {entrada.cadastroLocal ? (
            "Seus dados já preenchem os pedidos. Depois do primeiro pedido pago, você pode entrar em qualquer aparelho."
          ) : (
            <>
              Você tem <strong>{entrada.pontos}</strong> {entrada.pontos === 1 ? "ponto" : "pontos"}.
            </>
          )}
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
              setModo("entrar");
              onMudar();
            }}
          >
            Sair
          </button>
        </div>
      </div>
    );
  }

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalido =
      (cadastrando ? mensagemNomeIncompleto(nome) : null) ??
      mensagemTelefoneInvalido(celular) ??
      (cpfValido(cpf) ? null : "Informe um CPF válido.") ??
      (cadastrando && email && !email.includes("@") ? "Informe um e-mail válido." : null);
    if (invalido) {
      setErro(invalido);
      return;
    }
    setEnviando(true);
    const falha = cadastrando
      ? cadastrarNesteAparelho({ nome, celular, cpf, email })
      : await entrarComCelularCpf(celular, cpf);
    setEnviando(false);
    setErro(falha);
    if (!falha) {
      setEntrada(lerEntrada());
      onMudar();
    }
  };

  const campo = (rotulo: string, props: React.ComponentProps<typeof Input>) => (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{rotulo}</span>
      <Input {...props} />
    </label>
  );

  return (
    <form onSubmit={(e) => void enviar(e)} className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3">
      <div>
        <p className="text-lg font-bold">{cadastrando ? "Cadastrar" : "Entrar"}</p>
        <p className="text-sm text-zinc-500">
          {cadastrando
            ? "Preencha uma vez e seus pedidos já saem preenchidos."
            : "Use o seu celular e CPF."}
        </p>
      </div>
      {cadastrando &&
        campo("Nome completo", { autoComplete: "name", value: nome, onChange: (e) => setNome(e.target.value) })}
      {campo("Celular", {
        inputMode: "tel",
        autoComplete: "tel",
        maxLength: 15,
        value: celular,
        onChange: (e) => setCelular(formatarTelefoneBr(e.target.value)),
      })}
      {campo("CPF", {
        inputMode: "numeric",
        maxLength: 14,
        value: cpf,
        onChange: (e) => setCpf(formatarCpf(e.target.value)),
      })}
      {cadastrando &&
        campo("E-mail", { type: "email", autoComplete: "email", value: email, onChange: (e) => setEmail(e.target.value) })}
      {erro && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {erro}
          {!cadastrando && " Se você ainda não tem um pedido pago, toque em Cadastrar."}
        </p>
      )}
      <Button type="submit" disabled={enviando} className="w-full h-11 bg-cookie-primary hover:bg-cookie-primary-hover">
        {cadastrando ? "Cadastrar" : enviando ? "Entrando…" : "Entrar"}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="w-full h-11 border-cookie-primary text-cookie-primary"
        onClick={() => {
          setModo(cadastrando ? "entrar" : "cadastrar");
          setErro(null);
        }}
      >
        {cadastrando ? "Já tenho cadastro: entrar" : "Cadastrar"}
      </Button>
    </form>
  );
}
