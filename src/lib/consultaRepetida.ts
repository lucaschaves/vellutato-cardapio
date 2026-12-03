type Aba = Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;

/**
 * Substitui o tempo real nas telas públicas: consulta já e repete a cada `ms`.
 * Pausa com a aba escondida, nunca sobrepõe consultas e sobrevive a falhas.
 * Devolve a função que encerra.
 */
export function iniciarConsultaRepetida(
  buscar: () => Promise<void>,
  ms: number,
  aba: Aba = document,
): () => void {
  let emAndamento = false;

  const consultar = async () => {
    if (emAndamento) return;
    emAndamento = true;
    try {
      await buscar();
    } catch (erro) {
      console.warn("[CONSULTA REPETIDA]", erro);
    } finally {
      emAndamento = false;
    }
  };
  const consultarSeVisivel = () => {
    if (aba.visibilityState !== "hidden") void consultar();
  };

  void consultar(); // a primeira carga vale mesmo com a aba escondida
  const intervalo = setInterval(consultarSeVisivel, ms);
  aba.addEventListener("visibilitychange", consultarSeVisivel);

  return () => {
    clearInterval(intervalo);
    aba.removeEventListener("visibilitychange", consultarSeVisivel);
  };
}
