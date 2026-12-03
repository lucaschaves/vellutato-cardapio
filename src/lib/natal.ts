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
): string | null {
  const abertos = new Set(
    horarios.filter((h) => h.aberto).map((h) => h.dia_semana),
  );
  let data = hojeLoja(agora);
  let contados = 0;
  for (let i = 0; i < 60; i++) {
    data = somarDiasIso(data, 1);
    if (abertos.has(diaSemanaIso(data))) {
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
  canal_evento?: boolean | null;
  colecao_evento?: string | null;
}): "/natal" | "/eventos" | null {
  if (produto.colecao_evento === "natal") return "/natal";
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
