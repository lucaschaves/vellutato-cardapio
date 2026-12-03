import { Plus, X } from "lucide-react";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";
import { MAX_FOTOS_EXTRAS } from "../../lib/fotosProduto";

type Props = {
  /** Fotos já enviadas que continuam no produto. */
  urls: string[];
  /** Arquivos escolhidos, enviados ao salvar. */
  arquivos: File[];
  onChange: (urls: string[], arquivos: File[]) => void;
};

export function CamposFotosExtras({ urls, arquivos, onChange }: Props) {
  const previas = useMemo(() => arquivos.map((a) => URL.createObjectURL(a)), [arquivos]);
  useEffect(() => () => previas.forEach((p) => URL.revokeObjectURL(p)), [previas]);

  const vagas = MAX_FOTOS_EXTRAS - urls.length - arquivos.length;
  const miniatura = (src: string, i: number, remover: () => void) => (
    <div key={src} className="relative aspect-square overflow-hidden rounded-lg border border-gray-300 dark:border-gray-700">
      <img src={src} alt={`Foto extra ${i + 1}`} className="size-full object-cover" />
      <button
        type="button"
        onClick={remover}
        aria-label={`Remover foto extra ${i + 1}`}
        className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"
      >
        <X size={14} />
      </button>
    </div>
  );

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">
        Fotos extras ({urls.length + arquivos.length}/{MAX_FOTOS_EXTRAS})
      </p>
      <div className="grid grid-cols-3 gap-2">
        {urls.map((url, i) =>
          miniatura(url, i, () => onChange(urls.filter((u) => u !== url), arquivos)),
        )}
        {previas.map((src, i) =>
          miniatura(src, urls.length + i, () =>
            onChange(urls, arquivos.filter((_, j) => j !== i)),
          ),
        )}
        {vagas > 0 && (
          <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-300 text-xs text-gray-500 hover:border-cookie-primary focus-within:border-cookie-primary dark:border-gray-700">
            <Plus size={20} />
            Adicionar
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                const novos = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (novos.length > vagas) {
                  toast.warning(`São no máximo ${MAX_FOTOS_EXTRAS} fotos extras.`);
                }
                onChange(urls, [...arquivos, ...novos.slice(0, vagas)]);
              }}
            />
          </label>
        )}
      </div>
      <p className="text-xs text-gray-500">
        Aparecem na página do produto, depois da capa. Máx 5MB cada.
      </p>
    </div>
  );
}
