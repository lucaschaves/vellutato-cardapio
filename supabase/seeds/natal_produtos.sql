-- Natal: cadastro inicial dos 13 produtos. Idempotente: só insere o que ainda não existe (nome + coleção natal)
-- e nunca sobrescreve edições feitas depois no admin. NÃO é migração; rodar uma vez onde for preciso.

-- produtos.categoria_id é obrigatório, então os produtos de Natal ficam numa categoria comum "Natal".
-- Ela não aparece no cardápio: a home só lista categorias com produtos fora do canal de eventos.
insert into public.categorias (nome, slug, ordem)
select 'Natal', 'natal', 99
where not exists (select 1 from public.categorias where slug = 'natal' or nome = 'Natal');

with novos (nome, preco, descricao, medida_valor, medida_unidade, categoria_natal, ordem) as (
  values
  ('Cookietone pistache com frutas vermelhas', 59.00, 'Massa red com gotas de chocolate nobre branco, recheado com creme de pistache e geleia artesanal de frutas vermelhas.', 300, 'g', 'Cookietones', 1),
  ('Cookietone CheeseCookie', 52.00, 'Massa red com gotas de chocolate nobre branco, recheado com brigadeiro de cream cheese e geleia artesanal de frutas vermelhas.', 300, 'g', 'Cookietones', 2),
  ('Cookietone Buenotella', 54.00, 'Massa tradicional com gotas de chocolate nobre Blend, recheado com creme Bueno crocante e Nutella.', 300, 'g', 'Cookietones', 3),
  ('Cookietone Ninho com Nutella', 49.00, 'Massa tradicional com gotas de chocolate nobre Blend, recheado com brigadeiro de ninho e Nutella.', 300, 'g', 'Cookietones', 4),
  ('Cookietone Nutella', 54.00, 'Massa tradicional com gotas de chocolate nobre Blend, recheado com Nutella.', 300, 'g', 'Cookietones', 5),
  ('Cookie lembrança tradicional saquinho', 16.00, 'Cookie tradicional de 90g em saquinho (ou caixa). Para cookies recheados, acrescenta-se o valor do recheio.', 90, 'g', 'Cookies', 6),
  ('Cookie lembrança tradicional caixa', 20.00, 'Cookie tradicional de 90g em saquinho (ou caixa). Para cookies recheados, acrescenta-se o valor do recheio.', 90, 'g', 'Cookies', 7),
  ('Panela CheeseCookie Red Velvet', 225.00, 'Massa red com gotas de chocolate nobre branco, recheado com brigadeiro de cream cheese e geleia artesanal de frutas vermelhas. Acompanha um potinho de flor de sal. Tem mais de 500g de recheio.', 1.6, 'kg', 'Panelas', 8),
  ('Panela Pistache com frutas vermelhas', 249.00, 'Massa red com gotas de chocolate nobre branco, recheado com uma leve camada de brigadeiro branco, creme de pistache e geleia artesanal de frutas vermelhas. Acompanha um potinho de flor de sal. Tem mais de 500g de recheio.', 1.6, 'kg', 'Panelas', 9),
  ('Panela S''mores Tradicional', 205.00, 'Massa tradicional com gotas de chocolate nobre Blend, recheado com Nutella e Marshmallow. Acompanha um potinho de flor de sal. Tem mais de 500g de recheio.', 1.6, 'kg', 'Panelas', 10),
  ('Panela Buenotella Tradicional', 210.00, 'Massa tradicional com gotas de chocolate nobre Blend, recheado com creme Bueno crocante e Nutella. Acompanha um potinho de flor de sal. Tem mais de 500g de recheio.', 1.6, 'kg', 'Panelas', 11),
  ('Panela Nutella Tradicional', 210.00, 'Massa tradicional com gotas de chocolate nobre Blend, recheado com Nutella. Acompanha um potinho de flor de sal. Tem mais de 500g de recheio.', 1.6, 'kg', 'Panelas', 12),
  ('Panela Ninho com Nutella Tradicional', 190.00, 'Massa tradicional com gotas de chocolate nobre Blend, recheado com brigadeiro de Ninho e Nutella. Acompanha um potinho de flor de sal. Tem mais de 500g de recheio.', 1.6, 'kg', 'Panelas', 13)
)
insert into public.produtos (
  categoria_id, nome, descricao, preco, medida_valor, medida_unidade, ativo, tipo, disponibilidade,
  controlar_estoque, canal_evento, colecao_evento, natal_categoria_id, ordem
)
select
  (select id from public.categorias where slug = 'natal' or nome = 'Natal' order by (slug = 'natal') desc limit 1),
  n.nome, n.descricao, n.preco, n.medida_valor, n.medida_unidade::public.unidade_medida_produto, true, 'simples', 'levar',
  false, true, 'natal', (select id from public.natal_categorias where nome = n.categoria_natal), n.ordem
from novos n
where not exists (
  select 1 from public.produtos p where p.nome = n.nome and p.colecao_evento = 'natal'
);

-- Recheios dos cookies lembrança: ligar aqui os adicionais de recheio JÁ cadastrados no cardápio (produto_adicionais),
-- com os preços atuais da tabela adicionais. Nenhum adicional é criado por este script.
