import { erroEmailPagamento } from "../lib/emailPagamento";
import { cpfValido, formatarCpf } from "../lib/deliveryCliente";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { Input } from "./ui/input";

interface Props {
  aberto: boolean;
  email: string;
  onEmail: (v: string) => void;
  /** Ausente quando o pedido já tem o CPF gravado. */
  cpf?: string;
  onCpf?: (v: string) => void;
  onConfirmar: () => void;
  onCancelar: () => void;
}

/** Última conferência de e-mail e CPF antes de abrir o pagamento: o Asaas recusa a cobrança sem eles. */
export function ConfirmarDadosPagamento({ aberto, email, onEmail, cpf, onCpf, onConfirmar, onCancelar }: Props) {
  const erroEmail = erroEmailPagamento(email);
  const pedeCpf = cpf !== undefined;
  const erroCpf = pedeCpf && !cpfValido(cpf) ? "Informe um CPF válido." : null;

  return (
    <AlertDialog open={aberto} onOpenChange={(open) => !open && onCancelar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confira antes de pagar</AlertDialogTitle>
          <AlertDialogDescription>
            O pagamento só é aceito com {pedeCpf ? "e-mail e CPF corretos" : "um e-mail correto"}.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-3">
          <label className="block space-y-1 text-sm font-semibold text-zinc-800">
            E-mail
            <Input type="email" autoComplete="email" value={email} onChange={(e) => onEmail(e.target.value)} />
            {erroEmail && <span className="block text-xs font-normal text-red-600">{erroEmail}</span>}
          </label>
          {pedeCpf && (
            <label className="block space-y-1 text-sm font-semibold text-zinc-800">
              CPF
              <Input inputMode="numeric" value={cpf} onChange={(e) => onCpf?.(formatarCpf(e.target.value))} />
              {erroCpf && <span className="block text-xs font-normal text-red-600">{erroCpf}</span>}
            </label>
          )}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Voltar</AlertDialogCancel>
          <AlertDialogAction
            variant="default"
            disabled={Boolean(erroEmail || erroCpf)}
            onClick={(e) => {
              e.preventDefault();
              onConfirmar();
            }}
          >
            Está certo, pagar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
