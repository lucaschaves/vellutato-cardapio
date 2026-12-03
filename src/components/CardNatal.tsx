import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { useNatalConfig } from "../hooks/useNatalConfig";
import { supabase } from "../lib/supabase";
import { urlDelivery } from "../lib/urlDelivery";

function formatarEncerramento(iso: string): string {
  const d = new Date(iso);
  const data = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
  }).format(d);
  const hora = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
  return `${data} às ${hora}`;
}

/** Card de destaque da campanha de Natal, no topo da home do delivery. */
export function CardNatal() {
  const { config, visivel } = useNatalConfig();
  const [capa, setCapa] = useState<{ nome: string; imagem: string | null } | null>(
    null,
  );

  useEffect(() => {
    if (!visivel) return;
    let ativo = true;
    void supabase
      .from("produtos")
      .select("nome, imagem_url")
      .eq("colecao_evento", "natal")
      .eq("ativo", true)
      .order("ordem")
      .limit(1)
      .then(({ data }) => {
        const row = data?.[0];
        if (ativo && row) setCapa({ nome: row.nome, imagem: row.imagem_url });
      });
    return () => {
      ativo = false;
    };
  }, [visivel]);

  if (!visivel) return null;

  return (
    <Link
      to={urlDelivery("/natal")}
      className="flex items-stretch overflow-hidden rounded-2xl bg-red-700 text-white shadow-sm"
      aria-label="Natal Vellutato — ver encomendas de Natal"
    >
      {capa?.imagem && (
        <img
          src={capa.imagem}
          alt={capa.nome}
          className="h-auto w-28 shrink-0 object-cover sm:w-40"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 border-l-4 border-green-700 px-4 py-4">
        <p className="text-lg font-extrabold leading-tight">Natal Vellutato</p>
        <p className="text-sm font-semibold leading-snug">
          Encomende cookietones, cookies e panelas
        </p>
        {config?.encerra_em && (
          <p className="text-xs font-bold text-green-100">
            Encomendas até {formatarEncerramento(config.encerra_em)}
          </p>
        )}
      </div>
    </Link>
  );
}
