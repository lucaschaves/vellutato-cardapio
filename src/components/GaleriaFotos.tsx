import { Maximize2 } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { FotoTelaCheia } from "./FotoTelaCheia";

type Props = {
  fotos: string[];
  nome: string;
  /** Fundo enquanto não há foto. */
  className?: string;
  /** Sobreposição fixa (ex.: etiqueta de peso). */
  children?: ReactNode;
};

/** Foto do produto. Com mais de uma, o cliente passa com o dedo ou toca na miniatura. Tocar abre a foto inteira. */
export function GaleriaFotos({ fotos, nome, className = "bg-zinc-100", children }: Props) {
  const [atual, setAtual] = useState(0);
  const trilho = useRef<HTMLDivElement>(null);
  const varias = fotos.length > 1;
  const [ampliada, setAmpliada] = useState<number | null>(null);

  const irPara = (i: number) => {
    const el = trilho.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
    setAtual(i);
  };

  return (
    <div className="space-y-2">
      <div className={`relative rounded-3xl overflow-hidden aspect-[4/3] ${className}`}>
        <div
          ref={trilho}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (el.clientWidth) setAtual(Math.round(el.scrollLeft / el.clientWidth));
          }}
          className="flex h-full w-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {fotos.map((foto, i) => (
            <button
              key={foto}
              type="button"
              onClick={() => setAmpliada(i)}
              aria-label={`Ampliar foto ${i + 1} de ${nome}`}
              className="h-full w-full shrink-0 snap-center cursor-zoom-in"
            >
              <img
                src={foto}
                alt={varias ? `${nome} (foto ${i + 1} de ${fotos.length})` : nome}
                loading={i === 0 ? "eager" : "lazy"}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
        {children}
        {fotos.length > 0 && (
          <button
            type="button"
            onClick={() => setAmpliada(atual)}
            className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold text-white"
          >
            <Maximize2 size={14} aria-hidden="true" />
            Ver foto inteira
          </button>
        )}
        {varias && (
          <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-white tabular-nums">
            {atual + 1}/{fotos.length}
          </span>
        )}
      </div>

      {varias && (
        <div className="flex gap-2">
          {fotos.map((foto, i) => (
            <button
              key={foto}
              type="button"
              onClick={() => irPara(i)}
              aria-label={`Ver foto ${i + 1}`}
              aria-current={i === atual}
              className={`size-16 overflow-hidden rounded-xl border-2 ${
                i === atual ? "border-cookie-primary" : "border-transparent opacity-70"
              }`}
            >
              <img src={foto} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
      <FotoTelaCheia fotos={fotos} nome={nome} inicial={ampliada} onFechar={() => setAmpliada(null)} />
    </div>
  );
}
