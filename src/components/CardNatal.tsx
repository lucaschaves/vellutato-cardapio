import { Gift, TreePine } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useNatalConfig } from "../hooks/useNatalConfig";
import { chamadaPrazoNatal } from "../lib/natal";
import { supabase } from "../lib/supabase";
import { urlDelivery } from "../lib/urlDelivery";

type Vitrine = {
  capa: { nome: string; imagem: string } | null;
  menorPreco: number | null;
};

function moeda(valor: number): string {
  return valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatarDia(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(iso));
}

const LUZES = ["#f4c65b", "#e5484d", "#6cc08b", "#fff1d6"];

/** Varal de luzes no alto do banner. Decorativo. */
function VaralDeLuzes() {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-7 w-full"
    >
      <defs>
        <pattern id="varal-natal" width="88" height="28" patternUnits="userSpaceOnUse">
          <path d="M0 3 Q22 17 44 3 T88 3" fill="none" stroke="#2f6b4f" strokeWidth="1.5" />
        </pattern>
      </defs>
      <rect width="100%" height="28" fill="url(#varal-natal)" />
      {Array.from({ length: 18 }, (_, i) => (
        <g key={i} transform={`translate(${22 + i * 44} ${i % 2 ? 0 : 7})`}>
          <rect x="-2" y="3" width="4" height="4" rx="1" fill="#2f6b4f" />
          <ellipse
            cx="0"
            cy="12"
            rx="3.5"
            ry="5.5"
            fill={LUZES[i % LUZES.length]}
            className="motion-safe:animate-pulse"
            style={{ animationDelay: `${(i % 4) * 0.45}s` }}
          />
        </g>
      ))}
    </svg>
  );
}

const NEVE = ["right-[30%] top-8 text-xs", "right-2 top-[44%] text-lg", "right-8 top-[56%] text-xs"];

/** Banner da campanha de Natal, no topo da home do delivery. */
export function CardNatal() {
  const { config, visivel } = useNatalConfig();
  const [vitrine, setVitrine] = useState<Vitrine>({ capa: null, menorPreco: null });

  useEffect(() => {
    if (!visivel) return;
    let ativo = true;
    void supabase
      .from("produtos")
      .select("nome, imagem_url, preco")
      .eq("colecao_evento", "natal")
      .eq("ativo", true)
      .order("ordem")
      .then(({ data }) => {
        if (!ativo || !data) return;
        const comFoto = data.find((p) => p.imagem_url);
        const precos = data.map((p) => Number(p.preco)).filter((p) => p > 0);
        setVitrine({
          capa: comFoto ? { nome: comFoto.nome, imagem: comFoto.imagem_url } : null,
          menorPreco: precos.length ? Math.min(...precos) : null,
        });
      });
    return () => {
      ativo = false;
    };
  }, [visivel]);

  if (!visivel) return null;

  const prazo = chamadaPrazoNatal(new Date(), config?.encerra_em ?? null);

  return (
    <Link
      to={urlDelivery("/natal")}
      className="group relative block overflow-hidden rounded-3xl bg-[radial-gradient(120%_100%_at_85%_20%,#8e2a3c_0%,#6b1d2a_45%,#43101b_100%)] text-[#fff6e5] shadow-lg ring-1 ring-inset ring-[#e7c36a]/60 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#2f6b4f]"
    >
      <VaralDeLuzes />
      {NEVE.map((posicao) => (
        <span
          key={posicao}
          aria-hidden="true"
          className={`pointer-events-none absolute select-none text-white/25 ${posicao}`}
        >
          ❄
        </span>
      ))}

      <div className="relative px-4 pb-4 pt-9 sm:px-6 sm:pb-5">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="font-marca-cursiva text-[2.1rem] leading-none text-[#f1d488] sm:text-5xl">
              Natal Vellutato
            </p>
            <p className="font-marca mt-2 text-[1.3rem] font-bold text-balance leading-[1.1] sm:text-3xl">
              O presente que todo mundo quer abrir primeiro
            </p>
            <p className="mt-1.5 text-[13px] leading-snug text-[#fff6e5]/85">
              Cookietones, panelas de cookie e lembrancinhas feitas para a ceia.
            </p>
          </div>

          {/* A foto vira uma bola de árvore; sem foto, um presente ocupa o lugar. */}
          <div aria-hidden="true" className="flex shrink-0 flex-col items-center">
            <span className="h-2.5 w-5 rounded-t-sm bg-[#e7c36a]" />
            <span className="flex size-[5.25rem] items-center justify-center overflow-hidden rounded-full border-[3px] border-[#e7c36a] bg-[#2f6b4f] shadow-xl transition-transform motion-safe:group-hover:rotate-6 sm:size-36">
              {vitrine.capa ? (
                <img src={vitrine.capa.imagem} alt="" className="size-full object-cover" />
              ) : (
                <Gift className="size-11 text-[#f1d488] sm:size-16" strokeWidth={1.5} />
              )}
            </span>
          </div>
        </div>

        <ul className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold min-[360px]:text-xs">
          {prazo && (
            <li className="rounded-full bg-[#fff6e5] px-2.5 py-1 text-[#6b1d2a]">{prazo}</li>
          )}
          {vitrine.menorPreco != null && (
            <li className="rounded-full bg-[#2f6b4f] px-2.5 py-1">
              A partir de {moeda(vitrine.menorPreco)}
            </li>
          )}
          <li className="rounded-full border border-[#e7c36a]/70 px-2.5 py-1">
            Reserve com 50% de entrada
          </li>
        </ul>

        <span className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#f1d488] px-4 text-base font-extrabold text-[#43101b] shadow-md transition-colors group-hover:bg-[#f8e2a3]">
          <TreePine className="size-5" aria-hidden="true" />
          Garantir meu Natal
        </span>

        {config?.retirada_ate && (
          <p className="mt-2 text-center text-xs text-[#fff6e5]/80">
            Retirada na loja até {formatarDia(config.retirada_ate)}
            {config.encerra_em ? `. Encomendas até ${formatarDia(config.encerra_em)}.` : "."}
          </p>
        )}
      </div>
    </Link>
  );
}
