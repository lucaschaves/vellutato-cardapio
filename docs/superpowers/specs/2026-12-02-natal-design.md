# Natal — catálogo de encomendas de fim de ano (design)

Data: 2026-12-02. Status: aguardando aprovação.

## Intenção
A Vellutato vai vender cookietones, cookies lembrança e panelas de cookie no Natal.
Tudo é encomenda com retirada. O cliente paga 50% ou 100% para confirmar.
Hoje só existe o módulo Eventos (caixas fechadas com sabores). O Natal precisa de uma
tela parecida, própria, com card de destaque na home.

## Objetivos
- Rota `/natal`: catálogo agrupado por categoria (Cookietones, Cookies, Panelas), com foto, peso,
  descrição e contador de quantidade.
- Card de destaque na home do delivery apontando para `/natal`, e botão "Natal" no cabeçalho.
- Checkout reaproveita o de Eventos: entrada de 50% ou 100%, Asaas, pedido só confirma
  depois do pagamento (`aguardando_pagamento` → `sinal`/`pago`).
- Prazo de retirada: 2 dias **abertos** depois da compra, contando só dias em que a loja abre
  (`loja_horarios`). Loja fecha na segunda. Sábado → terça; domingo → quarta; quinta → sábado.
- Data de encerramento das encomendas, escolhida no admin (para reservar produção para venda no dia).
- Retirada qualquer dia aberto depois do prazo, até **24/12/2026 às 17h**.
- Regras valem no banco, não só na tela.

## Fora do escopo
- Entrega (só retirada, como em Eventos).
- Mudar o módulo Eventos atual além do necessário para compartilhar código.
- Limite de unidades por dia (não pedido; fica como evolução).
- Custos/margens dos produtos (a lista trouxe custo e venda; só o preço de venda entra na vitrine).

## Anti-objetivos
- Produto de Natal aparecendo no cardápio normal, no popup de Eventos ou na tela de Eventos.
- Produto de Natal herdando desconto da Black Friday (que se baseia no nome da categoria "Cookies").
- Cliente conseguir pedir fora do prazo ou depois do encerramento alterando a tela.

## Abordagens consideradas
- **A) Catálogo próprio do Natal (escolhida).** Produtos em `produtos` com coleção `natal`;
  tela de lista com quantidade; checkout e função de pedido de Eventos generalizados.
- B) Encaixar tudo como "caixa de 1 unidade sem sabores" no modelo de Eventos. Descartada:
  tela torta e o limite de caixas por dia não faz sentido para panelas e cookies.
- C) Copiar o módulo Eventos inteiro. Descartada: dois módulos para manter, bugs duplicados.

## Design

### Banco (nova migration, no padrão de `supabase/seguranca`)
- `produtos.colecao_evento text not null default 'evento'` com check em (`evento`, `natal`).
  Produtos já marcados `canal_evento = true` seguem `evento`.
- Tabela `natal_categorias` (id, nome, ordem) com as 3 categorias iniciais e `produtos.natal_categoria_id`.
  Separada de `categorias` de propósito (ver anti-objetivos). Leitura pública, escrita admin (RLS).
- Tabela de configuração do Natal (uma linha): `encerra_em timestamptz` (editável no admin),
  `retirada_ate timestamptz` (24/12/2026 17:00 -03:00), `dias_uteis_prazo int default 2`, `ativo boolean`.
- Função `proximo_dia_retirada(p_a_partir_de timestamptz, p_dias int)`: conta N dias com
  `loja_horarios.aberto = true`, começando no dia seguinte à compra, e devolve a data mínima de retirada.
  Usada pela criação do pedido (autoridade) e exposta para a tela.
- A função de criação do pedido de Eventos é generalizada para a coleção `natal`: valida produto da
  coleção, `agora <= encerra_em`, data de retirada >= `proximo_dia_retirada`, retirada <= `retirada_ate`,
  dia aberto e horário dentro do funcionamento; no dia 24 o horário máximo é 17h. Grava `evento_json.colecao = 'natal'`.
  Itens com quantidade e preço normais (sem sabores). O pedido continua com `origem = 'evento'`.
- O caminho público do pedido (`criar_pedido_evento_publico`, `checkoutPublico.ts`) recebe a coleção.
  A função nova segue as travas da Etapa 2 (grants e testes em `supabase/seguranca`).

### Front
- Home (`DeliveryHome.tsx`): filtro de produtos passa a excluir qualquer `canal_evento`/`colecao_evento = 'natal'`.
  Card de Natal no topo da home, escondido quando o Natal está inativo ou encerrado.
- `DeliveryLayout.tsx`: botão "Natal" no cabeçalho; `AvisoEventos` só considera coleção `evento`.
- `DeliveryNatal.tsx` (nova): lista por categoria, contador de quantidade, aviso de encerramento,
  carrinho próprio (`useNatalCartStore`, persistido).
- `DeliveryNatalCheckout.tsx` (nova) ou o checkout de Eventos parametrizado por coleção: 50%/100%,
  datas válidas calculadas por `proximo_dia_retirada`, horários de `horariosRetiradaNoDia`, teto 24/12 17h.
- Admin: seletor "Evento / Natal" no formulário de produto e escolha da categoria de Natal; tela simples para
  a data de encerramento e para ligar/desligar o Natal. Pedidos de Natal aparecem no painel como Eventos,
  com marca "Natal".

### Dados iniciais (cadastro, por script ou admin)
Cookietones (300g): Pistache com frutas vermelhas R$59,00; CheeseCookie R$52,00; Buenotella R$54,00;
Ninho com Nutella R$49,00; Nutella R$54,00.
Cookies lembrança (90g): tradicional em saquinho R$16,00; tradicional em caixa R$20,00.
Panelas (1,6kg): CheeseCookie Red Velvet R$225,00; Pistache com frutas vermelhas R$249,00;
S'mores Tradicional R$205,00; Buenotella Tradicional R$210,00; Nutella Tradicional R$210,00;
Ninho com Nutella Tradicional R$190,00. Descrições e observações como na lista do cliente
("acompanha potinho de flor de sal", "mais de 500g de recheio").

## Chamadas minhas (a conferir)
- Cookie lembrança com recheio: o cliente disse que são os mesmos cookies da loja e que muda a
  embalagem. Modelo como 2 produtos (saquinho e caixa) e o recheio usa o mecanismo de adicionais
  existente (`produto_adicionais`), com os preços de recheio do cardápio atual (confirmado pelo cliente: vale o valor do cardápio).
- Sem quantidade mínima por produto por enquanto.
- Categorias em tabela própria, não em `categorias`.
- Sem feriado por data: `loja_horarios` é semanal. Como a retirada termina em 24/12, 25/12 não importa.
- Datas de 2026 fixas na configuração, editáveis (não no código).

## Para o construtor decidir
Nomes de arquivos/componentes, divisão entre checkout compartilhado ou separado, textos e visual
(vermelho/verde, coerente com a marca), testes (padrão de `supabase/seguranca/testes` e vitest para a regra de dias abertos).
