import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { useBlackFriday } from "../hooks/useBlackFriday";
import { ArteDiaDoCookie } from "./ArteDiaDoCookie";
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
    <figure className={cn("overflow-hidden bg-[#3a0f18] text-[#fff6e5]", className)}>
      <ArteDiaDoCookie variante="faixa" />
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
        className="w-full max-w-md max-h-full overflow-y-auto rounded-3xl bg-[#3a0f18] text-[#fff6e5] shadow-2xl ring-4 ring-[#e7c36a]"
      >
        <div className="relative">
          <ArteDiaDoCookie variante="abertura" />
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
          <p className="text-base text-[#fff6e5]/85">
            Bebidas e combos não entram na conta. Uma unidade. Não soma com
            cupom.
          </p>
          <button
            type="button"
            onClick={fechar}
            className="w-full h-12 rounded-xl bg-[#f1d488] text-base font-black text-[#3a0f18] hover:bg-[#f8e2a3]"
          >
            Ver cardápio
          </button>
        </div>
      </div>
    </div>
  );
}
