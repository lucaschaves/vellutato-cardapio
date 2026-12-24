import { maxAdicionaisProduto } from "./adicionaisProduto";
import { hojeLoja, somarDiasIso } from "./eventos";

export type HorarioLoja = {
  dia_semana: number; // 0 = domingo
  aberto: boolean;
  abre: string;
  fecha: string;
};

export type ProdutoNatal = {
  id: string;
  nome: string;
  descricao: string | null;
  imagem_url: string | null;
  preco: number;
  medida_valor: number | null;
  medida_unidade: string | null;
  categoria_id: string | null;
  adicionais: { id: string; nome: string; preco: number }[];
  adicional_obrigatorio?: boolean;
  adicional_maximo?: number | null;
  /** Quantas unidades ainda podem ser vendidas; null = sem controle de estoque. */
  estoque?: number | null;
};

export type CategoriaNatal = { id: string; nome: string; ordem: number };

function diaSemanaIso(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Primeira data de retirada: conta `diasPrazo` dias abertos a partir do dia
 * seguinte à compra. Null se não houver dia aberto em 60 dias.
 */
export function proximaRetiradaNatal(
  agora: Date,
  horarios: HorarioLoja[],
  diasPrazo = 2,
  fechadas: string[] = [],
): string | null {
  const abertos = new Set(
    horarios.filter((h) => h.aberto).map((h) => h.dia_semana),
  );
  let data = hojeLoja(agora);
  let contados = 0;
  for (let i = 0; i < 60; i++) {
    data = somarDiasIso(data, 1);
    if (abertos.has(diaSemanaIso(data)) && !fechadas.includes(data)) {
      contados++;
      if (contados >= diasPrazo) return data;
    }
  }
  return null;
}

export function encomendasEncerradas(
  agora: Date,
  encerraEm: string | null,
): boolean {
  if (!encerraEm) return false;
  return agora.getTime() > new Date(encerraEm).getTime();
}

/** Horário máximo (HH:MM) aceito para retirada na data informada. */
export function limiteRetiradaNatal(
  dataIso: string,
  retiradaAte: string,
  horarios: HorarioLoja[],
): string {
  const ate = new Date(retiradaAte);
  if (hojeLoja(ate) === dataIso) {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(ate);
  }
  const h = horarios.find((x) => x.dia_semana === diaSemanaIso(dataIso));
  return (h?.fecha ?? "").slice(0, 5);
}

export function agruparPorCategoria(
  produtos: ProdutoNatal[],
  categorias: CategoriaNatal[],
): { categoria: CategoriaNatal; produtos: ProdutoNatal[] }[] {
  return [...categorias]
    .sort((a, b) => a.ordem - b.ordem)
    .map((categoria) => ({
      categoria,
      produtos: produtos.filter((p) => p.categoria_id === categoria.id),
    }))
    .filter((g) => g.produtos.length > 0);
}

/** Tira o prefixo `CODIGO: ` das mensagens do banco para mostrar ao cliente. */
export function mensagemErroNatal(erro: unknown): string {
  if (!(erro instanceof Error) || !erro.message) {
    return "Não foi possível encomendar.";
  }
  return erro.message.replace(/^[A-Z][A-Z0-9_]*:\s*/, "");
}

/** Natal aparece (card, botão) só com a campanha ativa e dentro do prazo. */
export function natalVisivel(
  config: { ativo: boolean; encerra_em: string | null } | null,
  agora: Date,
): boolean {
  if (!config || !config.ativo) return false;
  return !encomendasEncerradas(agora, config.encerra_em);
}

/**
 * Produto do canal de eventos não é pedido pela página do item (o checkout normal não confere encerramento,
 * prazo nem a data limite). Devolve a página certa, ou null para produto comum.
 */
export function destinoProdutoEvento(produto: {
  id?: string | null;
  canal_evento?: boolean | null;
  colecao_evento?: string | null;
}): string | null {
  if (produto.colecao_evento === "natal") {
    return produto.id ? `/natal/item/${produto.id}` : "/natal";
  }
  return produto.canal_evento ? "/eventos" : null;
}

/** Chamada de urgência do banner, contada em dias do calendário da loja. Sem data ou encerrado: null. */
export function chamadaPrazoNatal(agora: Date, encerraEm: string | null): string | null {
  if (!encerraEm || encomendasEncerradas(agora, encerraEm)) return null;
  const dias = Math.round(
    (Date.parse(hojeLoja(new Date(encerraEm))) - Date.parse(hojeLoja(agora))) / 86_400_000,
  );
  if (dias <= 0) return "Hoje é o último dia para encomendar";
  if (dias === 1) return "Encomendas terminam amanhã";
  return `Faltam ${dias} dias para encomendar`;
}

/** Colunas do produto de Natal, usadas na lista e na página do produto. */
export const COLUNAS_PRODUTO_NATAL =
  "id, nome, descricao, imagem_url, preco, medida_valor, medida_unidade, natal_categoria_id, adicional_obrigatorio, adicional_maximo, controlar_estoque, quantidade_estoque, produto_adicionais ( adicionais ( id, nome, preco, disponivel ) )";

export function mapProdutoNatal(row: Record<string, unknown>): ProdutoNatal {
  const rel = (row.produto_adicionais as { adicionais: unknown }[] | null) ?? [];
  const adicionais = rel
    .map((r) => r.adicionais as Record<string, unknown> | null)
    .filter((a): a is Record<string, unknown> => Boolean(a) && a?.disponivel !== false)
    .map((a) => ({ id: String(a.id), nome: String(a.nome ?? "").trim(), preco: Number(a.preco) || 0 }));
  return {
    id: String(row.id),
    nome: String(row.nome ?? ""),
    descricao: row.descricao ? String(row.descricao) : null,
    imagem_url: row.imagem_url ? String(row.imagem_url) : null,
    preco: Number(row.preco) || 0,
    estoque: row.controlar_estoque ? Math.max(0, Number(row.quantidade_estoque) || 0) : null,
    medida_valor: row.medida_valor == null ? null : Number(row.medida_valor),
    medida_unidade: row.medida_unidade ? String(row.medida_unidade) : null,
    categoria_id: row.natal_categoria_id ? String(row.natal_categoria_id) : null,
    adicionais,
    adicional_obrigatorio: Boolean(row.adicional_obrigatorio),
    adicional_maximo: row.adicional_maximo == null ? null : Number(row.adicional_maximo),
  };
}

/** Toque num recheio: respeita o máximo do produto (com máximo 1, troca a escolha). */
export function alternarAdicionalNatal(
  marcados: string[],
  id: string,
  maximo: number | null | undefined,
): string[] {
  if (marcados.includes(id)) return marcados.filter((x) => x !== id);
  const max = maxAdicionaisProduto(maximo);
  if (max === 1) return [id];
  if (max != null && marcados.length >= max) return marcados;
  return [...marcados, id];
}

export function erroAdicionaisNatal(
  produto: Pick<ProdutoNatal, "adicionais" | "adicional_obrigatorio" | "adicional_maximo">,
  marcados: string[],
): string | null {
  if (produto.adicional_obrigatorio && produto.adicionais.length > 0 && marcados.length === 0) {
    return "Escolha pelo menos um recheio para continuar.";
  }
  const max = maxAdicionaisProduto(produto.adicional_maximo);
  if (max != null && marcados.length > max) return `Escolha no máximo ${max} recheio(s).`;
  return null;
}

export type RegrasRetiradaNatal = {
  dias_uteis_prazo: number;
  corte_hora?: string | null;
  hora_minima?: string | null;
  limites_dia?: Record<string, string> | null;
  horarios_dia?: Record<string, { abre: string; fecha: string }> | null;
};

/** Primeira data de retirada. Com horário de corte: até ele, o próximo dia aberto; depois, um dia mais tarde. */
export function primeiraRetiradaNatal(
  agora: Date,
  horarios: HorarioLoja[],
  regras: RegrasRetiradaNatal,
  fechadas: string[] = [],
): string | null {
  let dias = regras.dias_uteis_prazo;
  if (regras.corte_hora) {
    const hora = agora.toLocaleTimeString("en-GB", { timeZone: "America/Sao_Paulo", hourCycle: "h23" });
    dias = hora > `${regras.corte_hora.slice(0, 5)}:00` ? 2 : 1;
  }
  return proximaRetiradaNatal(agora, horarios, dias, fechadas);
}

/**
 * Horários oferecidos numa data. `daLoja` são os do horário semanal; uma data com horário especial os substitui.
 * `minData` (só o site) é o primeiro dia possível, que começa em `hora_minima`.
 */
export function horasRetiradaNatal(
  data: string,
  daLoja: string[],
  regras: RegrasRetiradaNatal,
  minData: string | null = null,
): string[] {
  const especial = regras.horarios_dia?.[data];
  let horas = daLoja;
  if (especial) {
    const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
    horas = [];
    for (let m = minutos(especial.abre); m <= minutos(especial.fecha); m += 15) {
      horas.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
    }
  } else if (minData === data && regras.hora_minima) {
    const piso = regras.hora_minima.slice(0, 5);
    horas = horas.filter((h) => h >= piso);
  }
  const limite = regras.limites_dia?.[data];
  return limite ? horas.filter((h) => h <= limite) : horas;
}

export type ProntaEntrega = { datas?: string[]; antecedencia_horas?: number; categorias?: string[] };

/** Datas de pronta entrega que valem para o carrinho: só quando todos os itens são de categorias liberadas. */
export function datasProntaEntrega(
  agora: Date,
  regras: ProntaEntrega | null | undefined,
  categoriasDosItens: (string | null | undefined)[],
): string[] {
  const liberadas = regras?.categorias ?? [];
  if (!categoriasDosItens.length || !categoriasDosItens.every((c) => c && liberadas.includes(c))) return [];
  const hoje = hojeLoja(agora);
  return (regras?.datas ?? []).filter((d) => d >= hoje).sort();
}

/** Na pronta entrega só valem os horários com a antecedência mínima. */
export function horasProntaEntrega(agora: Date, data: string, horas: string[], antecedenciaHoras = 2): string[] {
  const minimo = agora.getTime() + antecedenciaHoras * 3_600_000;
  return horas.filter((h) => Date.parse(`${data}T${h}:00-03:00`) >= minimo);
}
