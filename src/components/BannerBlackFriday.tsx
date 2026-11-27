import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { useBlackFriday } from "../hooks/useBlackFriday";
import { cn } from "../lib/utils";

const BANNER_KEY = "vellutato.banner-black-friday";
const BANNER_INTERVALO_MS = 5 * 60 * 1000;

function msAteReabrirBanner(agora = Date.now()): number {
  try {
    const fechadoEm = Number(localStorage.getItem(BANNER_KEY));
    if (!Number.isFinite(fechadoEm) || fechadoEm <= 0) return 0;
    return Math.max(0, BANNER_INTERVALO_MS - (agora - fechadoEm));
  } catch {
    return 0;
  }
}

function marcarBannerFechado() {
  try {
    localStorage.setItem(BANNER_KEY, String(Date.now()));
  } catch {
    /* storage indisponível */
  }
}

/** Faixa no topo do cardápio, abaixo do aviso de loja fechada. */
export function FaixaBlackFriday({ className }: { className?: string }) {
  const { pronto, vigente } = useBlackFriday();
  if (!pronto || !vigente) return null;

  return (
    <figure className={cn("overflow-hidden bg-black text-white", className)}>
      <img
        src="/black-friday-faixa.png"
        alt=""
        className="w-full max-h-44 object-cover object-center sm:max-h-56"
      />
      <figcaption className="px-4 py-3 text-center text-sm font-semibold leading-snug">
        50% em uma unidade do cookie, cookie salgado ou brownie mais barato.
        Bebidas e combos não entram na conta.
      </figcaption>
    </figure>
  );
}

/** Ao abrir o cardápio. Depois de fechar, volta a aparecer em 5 minutos. */
export function BannerBlackFriday() {
  const { pronto, vigente } = useBlackFriday();
  const [aberto, setAberto] = useState(() => msAteReabrirBanner() === 0);

  useEffect(() => {
    if (!pronto || !vigente || aberto) return;
    const espera = msAteReabrirBanner();
    if (espera === 0) {
      setAberto(true);
      return;
    }
    const timer = window.setTimeout(() => setAberto(true), espera);
    return () => window.clearTimeout(timer);
  }, [pronto, vigente, aberto]);

  const fechar = () => {
    marcarBannerFechado();
    setAberto(false);
  };

  if (!pronto || !vigente || !aberto) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/80">
      <div
        role="dialog"
        aria-labelledby="banner-black-friday-titulo"
        className="w-full max-w-md overflow-hidden rounded-3xl bg-black text-white shadow-2xl ring-4 ring-red-600"
      >
        <div className="relative bg-black">
          <img
            src="/black-friday.png"
            alt=""
            className="h-56 w-full object-contain sm:h-64"
          />
          <button
            type="button"
            onClick={fechar}
            className="absolute top-3 right-3 p-2 rounded-full bg-white text-black shadow"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>
        <div className="px-5 pb-5 space-y-4 text-center">
          <h2
            id="banner-black-friday-titulo"
            className="text-2xl font-black leading-tight"
          >
            50% no cookie ou brownie mais barato
          </h2>
          <p className="text-base text-zinc-300">
            Bebidas e combos não entram na conta. Uma unidade. Não soma com
            cupom.
          </p>
          <button
            type="button"
            onClick={fechar}
            className="w-full h-12 rounded-xl bg-red-600 text-base font-black text-white hover:bg-red-500"
          >
            Ver cardápio
          </button>
        </div>
      </div>
    </div>
  );
}
