import { Gift, TreePine } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useNatalConfig } from "../hooks/useNatalConfig";
import { supabase } from "../lib/supabase";
import { urlDelivery } from "../lib/urlDelivery";

type Anunciado = { id: string; nome: string; preco: number; imagem_url: string | null };

/**
 * Anúncio no meio do cardápio do delivery. O produto é escolhido em Admin → Natal.
 * Visual de Natal e sem botão de sacola: é encomenda, não item do delivery.
 */
export function AnuncioNatal() {
  const { config, visivel } = useNatalConfig();
  const produtoId = visivel ? (config?.anuncio_produto_id ?? null) : null;
  const [produto, setProduto] = useState<Anunciado | null>(null);

  useEffect(() => {
    if (!produtoId) return;
    let ativo = true;
    void supabase
      .from("produtos")
      .select("id, nome, preco, imagem_url")
      .eq("id", produtoId)
      .eq("colecao_evento", "natal")
      .eq("ativo", true)
      .maybeSingle()
      .then(({ data }) => {
        if (ativo) setProduto((data as Anunciado | null) ?? null);
      });
    return () => {
      ativo = false;
    };
  }, [produtoId]);

  if (!produtoId || produto?.id !== produtoId) return null;

  return (
    <Link
      to={urlDelivery(`/natal/item/${produto.id}`)}
      aria-label={`Encomenda de Natal: ${produto.nome}. Ver no cardápio de Natal`}
      className="group relative block overflow-hidden rounded-2xl border-2 border-dashed border-[#e7c36a] bg-[#5a1724] p-3 text-[#fff6e5] shadow-md focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#2f6b4f]"
    >
      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#f1d488]">
        <TreePine className="size-4 shrink-0" aria-hidden="true" />
        Encomenda de Natal · retirada na loja
      </p>
      <div className="flex items-center gap-3">
        <span className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#2f6b4f] ring-2 ring-[#e7c36a]">
          {produto.imagem_url ? (
            <img src={produto.imagem_url} alt="" loading="lazy" className="size-full object-cover" />
          ) : (
            <Gift className="size-10 text-[#f1d488]" aria-hidden="true" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="font-marca block text-lg font-bold leading-tight">{produto.nome}</span>
          <span className="mt-0.5 block text-sm font-bold text-[#f1d488]">
            {Number(produto.preco).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
          </span>
          <span className="mt-2 inline-block rounded-full bg-[#f1d488] px-3 py-1.5 text-xs font-extrabold text-[#43101b] group-hover:bg-[#f8e2a3]">
            Ver cardápio de Natal
          </span>
        </span>
      </div>
    </Link>
  );
}
