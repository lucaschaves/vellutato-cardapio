import { useEffect, useState } from "react";
import { buscarFotosExtras } from "../lib/fotosProduto";

/** Fotos adicionais de um produto; lista vazia enquanto carrega ou se não houver. */
export function useFotosExtras(produtoId: string | undefined): string[] {
  const [estado, setEstado] = useState<{ id: string; fotos: string[] } | null>(null);

  useEffect(() => {
    if (!produtoId) return;
    let ativo = true;
    void buscarFotosExtras(produtoId).then((fotos) => {
      if (ativo) setEstado({ id: produtoId, fotos });
    });
    return () => {
      ativo = false;
    };
  }, [produtoId]);

  return estado && estado.id === produtoId ? estado.fotos : [];
}
