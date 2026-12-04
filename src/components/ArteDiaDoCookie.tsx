import { cn } from "../lib/utils";

/** Gotas de chocolate: posição, raio e giro. */
const GOTAS: [number, number, number, number][] = [
  [78, 62, 11, -20],
  [122, 50, 8, 15],
  [150, 88, 12, 35],
  [96, 104, 9, 5],
  [58, 112, 8, -35],
  [118, 142, 12, -10],
  [70, 154, 7, 25],
  [160, 134, 8, -25],
];

const FARELOS: [number, number, number][] = [
  [196, 154, 5],
  [210, 138, 3],
  [188, 176, 3.5],
  [12, 44, 4],
  [24, 28, 2.5],
];

/** Cookie com uma mordida, desenhado em SVG. Decorativo. */
function Cookie({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 200" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id="massa-cookie" cx="38%" cy="32%" r="75%">
          <stop offset="0%" stopColor="#f2c57c" />
          <stop offset="60%" stopColor="#d99a4e" />
          <stop offset="100%" stopColor="#a8672c" />
        </radialGradient>
        <mask id="mordida-cookie">
          <rect width="220" height="200" fill="#fff" />
          <circle cx="183" cy="48" r="27" fill="#000" />
          <circle cx="164" cy="24" r="17" fill="#000" />
          <circle cx="193" cy="82" r="15" fill="#000" />
        </mask>
      </defs>
      <ellipse cx="108" cy="186" rx="72" ry="9" fill="#000" opacity="0.28" />
      <g mask="url(#mordida-cookie)">
        <path
          d="M108 12c19-3 34 9 49 17 17 9 29 22 33 41 3 17 4 34-5 50-8 15-14 32-32 42-16 9-34 15-53 12-17-3-37-2-50-16-12-13-27-24-28-43-1-17-4-36 6-51 9-14 16-31 33-39 15-7 31-10 47-13z"
          fill="url(#massa-cookie)"
        />
        {GOTAS.map(([x, y, r, giro]) => (
          <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${giro})`}>
            <ellipse rx={r} ry={r * 0.78} fill="#4a2415" />
            <ellipse cx={-r * 0.3} cy={-r * 0.28} rx={r * 0.34} ry={r * 0.2} fill="#8a4a2c" />
          </g>
        ))}
      </g>
      {FARELOS.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill="#d99a4e" />
      ))}
    </svg>
  );
}

/** Arte do Dia Mundial do Cookie: usada no banner de abertura e na faixa do cardápio. */
export function ArteDiaDoCookie({ variante }: { variante: "abertura" | "faixa" }) {
  const faixa = variante === "faixa";
  return (
    <div
      className={cn(
        "relative flex items-center justify-center overflow-hidden bg-[radial-gradient(110%_120%_at_80%_20%,#8e2a3c_0%,#6b1d2a_45%,#3a0f18_100%)] text-[#fff6e5]",
        // na abertura, o fundo da arte se funde com o do banner
        faixa
          ? "gap-2 px-4 py-4"
          : "flex-col gap-1 px-5 pb-3 pt-6 after:absolute after:inset-x-0 after:bottom-0 after:h-24 after:bg-gradient-to-b after:from-transparent after:to-[#3a0f18]",
      )}
    >
      <Cookie
        className={cn(
          "shrink-0 drop-shadow-xl",
          faixa ? "order-last h-28 w-32 sm:h-36 sm:w-40" : "h-40 w-44 sm:h-44 sm:w-48",
        )}
      />
      <p className={cn("relative z-10 min-w-0", faixa ? "flex-1 text-left" : "text-center")}>
        <span
          className={cn(
            "font-marca block font-bold leading-none",
            faixa ? "text-2xl sm:text-3xl" : "text-3xl",
          )}
        >
          Dia Mundial do
        </span>
        <span
          className={cn(
            "font-marca-cursiva block leading-[1.15] text-[#f1d488]",
            faixa ? "text-6xl sm:text-7xl" : "text-7xl",
          )}
        >
          Cookie
        </span>
      </p>
    </div>
  );
}
