const FUSO = "America/Sao_Paulo";

/** ISO (UTC) -> valor de <input type="datetime-local"> no horário de Brasília. */
export function isoParaInputSp(iso: string | null | undefined): string {
  if (!iso) return "";
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(data);
  const p = (tipo: string) => partes.find((x) => x.type === tipo)?.value ?? "";
  return `${p("year")}-${p("month")}-${p("day")}T${p("hour")}:${p("minute")}`;
}

/** Valor de <input type="datetime-local"> (Brasília, UTC-3 fixo) -> ISO UTC; vazio = null. */
export function inputSpParaIso(valor: string): string | null {
  const v = valor.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const data = new Date(`${v}:00-03:00`);
  if (Number.isNaN(data.getTime())) return null;
  return data.toISOString();
}

type ColecaoDoFormulario = { canal: boolean; colecao: string };

/** Caixa de evento não tem peso; produto de Natal e produto normal guardam a medida. */
export function mostrarCampoMedida(evento: ColecaoDoFormulario): boolean {
  return !evento.canal || evento.colecao === "natal";
}

/** Medida gravada no produto: zerada só na caixa de evento (o Natal mostra o peso em /natal). */
export function medidaParaPayload<U extends string>(
  evento: ColecaoDoFormulario,
  valor: number | null,
  unidade: U | null,
): { medida_valor: number | null; medida_unidade: U | null } {
  if (!mostrarCampoMedida(evento)) return { medida_valor: null, medida_unidade: null };
  return { medida_valor: valor, medida_unidade: unidade };
}
