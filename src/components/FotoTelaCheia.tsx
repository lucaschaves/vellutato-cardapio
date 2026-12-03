import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useState } from "react";

type Props = {
  fotos: string[];
  nome: string;
  /** Foto aberta primeiro; null = fechado. */
  inicial: number | null;
  onFechar: () => void;
};

/** A foto inteira, sem corte, sobre fundo escuro. Com várias, passa com o dedo. */
export function FotoTelaCheia({ fotos, nome, inicial, onFechar }: Props) {
  return (
    <Dialog.Root open={inicial !== null} onOpenChange={(aberto) => !aberto && onFechar()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/95" />
        <Dialog.Content aria-describedby={undefined} className="fixed inset-0 z-[70] outline-none">
          <Dialog.Title className="sr-only">{`Fotos de ${nome}`}</Dialog.Title>
          {inicial !== null && <Trilho fotos={fotos} nome={nome} inicial={inicial} />}
          <Dialog.Close
            aria-label="Fechar foto"
            className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] rounded-full bg-white/90 p-3 text-zinc-900 shadow-lg"
          >
            <X size={22} />
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Trilho({ fotos, nome, inicial }: { fotos: string[]; nome: string; inicial: number }) {
  const [atual, setAtual] = useState(inicial);
  const [posicionar] = useState(() => (el: HTMLDivElement | null) => {
    if (el) el.scrollLeft = inicial * el.clientWidth;
  });

  return (
    <>
      <div
        ref={posicionar}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.clientWidth) setAtual(Math.round(el.scrollLeft / el.clientWidth));
        }}
        className="flex h-full w-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {fotos.map((foto, i) => (
          <div key={foto} className="flex h-full w-full shrink-0 snap-center items-center justify-center p-2">
            <img
              src={foto}
              alt={fotos.length > 1 ? `${nome} (foto ${i + 1} de ${fotos.length})` : nome}
              className="max-h-full max-w-full object-contain"
            />
          </div>
        ))}
      </div>
      {fotos.length > 1 && (
        <p className="pointer-events-none absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] text-center text-sm font-bold text-white tabular-nums">
          {atual + 1}/{fotos.length}
        </p>
      )}
    </>
  );
}
