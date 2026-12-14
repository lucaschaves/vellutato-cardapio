import { useEffect, useState } from "react";
import { natalVisivel } from "../lib/natal";
import { supabase } from "../lib/supabase";

export type NatalConfigPublica = {
  ativo: boolean;
  encerra_em: string | null;
  retirada_ate: string | null;
  anuncio_produto_id?: string | null;
};

/** Config da campanha de Natal. `pronto` só depois da carga (sucesso ou erro). */
export function useNatalConfig() {
  const [config, setConfig] = useState<NatalConfigPublica | null>(null);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    let ativo = true;
    void supabase
      .from("natal_config")
      .select("*")
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!ativo) return;
        setConfig(error ? null : ((data as NatalConfigPublica | null) ?? null));
        setPronto(true);
      });
    return () => {
      ativo = false;
    };
  }, []);

  return { config, pronto, visivel: pronto && natalVisivel(config, new Date()) };
}
