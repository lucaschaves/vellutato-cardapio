import { useEffect } from "react";
import { iniciarConsultaRepetida } from "../lib/consultaRepetida";

/** `buscar` deve vir de `useCallback`: quando muda, a consulta recomeça na hora. */
export function useConsultaRepetida(buscar: () => Promise<void>, ms: number, ativo: boolean): void {
  useEffect(() => {
    if (!ativo) return;
    return iniciarConsultaRepetida(buscar, ms);
  }, [buscar, ms, ativo]);
}
