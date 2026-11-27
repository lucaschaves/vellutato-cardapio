import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { campanhaVigente } from "../../lib/blackFriday";
import { supabase } from "../../lib/supabase";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";

export function PainelBlackFriday() {
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    void (async () => {
      const { data, error } = await supabase
        .from("loja_config")
        .select("black_friday_inicio, black_friday_fim")
        .eq("id", 1)
        .maybeSingle();
      if (error) {
        console.error("[BLACK FRIDAY]", error.message);
        toast.error("Não foi possível carregar a Black Friday.");
      } else {
        setInicio(data?.black_friday_inicio ?? "");
        setFim(data?.black_friday_fim ?? "");
      }
      setCarregando(false);
    })();
  }, []);

  const salvar = async () => {
    if ((inicio && !fim) || (!inicio && fim)) {
      toast.warning("Informe o início e o fim, ou deixe os dois vazios.");
      return;
    }
    if (inicio && fim && fim < inicio) {
      toast.warning("A data final precisa ser igual ou posterior à inicial.");
      return;
    }
    setSalvando(true);
    const { error } = await supabase
      .from("loja_config")
      .update({
        black_friday_inicio: inicio || null,
        black_friday_fim: fim || null,
        atualizado_em: new Date().toISOString(),
      })
      .eq("id", 1);
    setSalvando(false);
    if (error) {
      console.error("[BLACK FRIDAY]", error.message);
      toast.error("Não foi possível salvar o período.");
      return;
    }
    toast.success(
      campanhaVigente(inicio || null, fim || null)
        ? "Black Friday ativa neste período."
        : "Período salvo. Fora dessas datas a promoção fica desligada.",
    );
  };

  const vigente = campanhaVigente(inicio || null, fim || null);

  return (
    <section className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-surface-dark p-4 space-y-3">
      <div>
        <h2 className="font-bold text-gray-900 dark:text-white">Black Friday</h2>
        <p className="text-sm text-gray-500">
          50% em uma unidade do cookie, cookie salgado ou brownie mais barato.
          Bebidas e combos não entram nessa conta. Não soma com cupom.
        </p>
      </div>
      {carregando ? (
        <Loader2 className="animate-spin text-cookie-primary" size={20} />
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="bf-inicio">Início</Label>
            <Input
              id="bf-inicio"
              type="date"
              value={inicio}
              onChange={(e) => setInicio(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bf-fim">Fim</Label>
            <Input
              id="bf-fim"
              type="date"
              value={fim}
              onChange={(e) => setFim(e.target.value)}
            />
          </div>
          <Button
            type="button"
            onClick={() => void salvar()}
            disabled={salvando}
            className="bg-cookie-primary text-white"
          >
            {salvando ? "Salvando…" : "Salvar período"}
          </Button>
          <p className="text-sm font-semibold text-gray-600 pb-2">
            {inicio && fim
              ? vigente
                ? "Ativa hoje"
                : "Fora do período"
              : "Desligada"}
          </p>
        </div>
      )}
    </section>
  );
}
