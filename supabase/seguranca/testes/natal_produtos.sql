\i apoio
-- Natal: cadastro dos 13 produtos (rodar depois de aplicar supabase/seeds/natal_produtos.sql no banco local)
select pg_temp.confere((select count(*) = 13 from public.produtos where colecao_evento = 'natal'), '13 produtos de Natal');
select pg_temp.confere((select bool_and(ativo and canal_evento and disponibilidade = 'levar' and tipo = 'simples' and not controlar_estoque and natal_categoria_id is not null) from public.produtos where colecao_evento = 'natal'), 'flags e categoria preenchidas');

create temp table esperado (nome text, preco numeric, valor numeric, unidade text, cat text) on commit drop;
insert into esperado values
 ('Cookietone pistache com frutas vermelhas', 59, 300, 'g', 'Cookietones'),
 ('Cookietone CheeseCookie', 52, 300, 'g', 'Cookietones'),
 ('Cookietone Buenotella', 54, 300, 'g', 'Cookietones'),
 ('Cookietone Ninho com Nutella', 49, 300, 'g', 'Cookietones'),
 ('Cookietone Nutella', 54, 300, 'g', 'Cookietones'),
 ('Cookie lembrança tradicional saquinho', 16, 90, 'g', 'Cookies'),
 ('Cookie lembrança tradicional caixa', 20, 90, 'g', 'Cookies'),
 ('Panela CheeseCookie Red Velvet', 225, 1.6, 'kg', 'Panelas'),
 ('Panela Pistache com frutas vermelhas', 249, 1.6, 'kg', 'Panelas'),
 ('Panela S''mores Tradicional', 205, 1.6, 'kg', 'Panelas'),
 ('Panela Buenotella Tradicional', 210, 1.6, 'kg', 'Panelas'),
 ('Panela Nutella Tradicional', 210, 1.6, 'kg', 'Panelas'),
 ('Panela Ninho com Nutella Tradicional', 190, 1.6, 'kg', 'Panelas');

select pg_temp.confere((select count(*) = 13 from esperado e join public.produtos p on p.nome = e.nome and p.colecao_evento = 'natal'
  and p.preco = e.preco and p.medida_valor = e.valor and p.medida_unidade::text = e.unidade
  join public.natal_categorias c on c.id = p.natal_categoria_id and c.nome = e.cat), 'preço, peso e categoria de cada produto');
select pg_temp.confere((select count(*) = 6 from public.produtos where colecao_evento = 'natal' and nome like 'Panela%'
  and descricao like '% Acompanha um potinho de flor de sal. Tem mais de 500g de recheio.'), 'panelas terminam com a nota da flor de sal');
select pg_temp.confere((select count(*) = 7 from public.produtos where colecao_evento = 'natal' and nome not like 'Panela%'
  and descricao not like '%flor de sal%'), 'demais sem a nota');
select pg_temp.confere((select count(*) = 2 from public.produtos where colecao_evento = 'natal' and nome like 'Cookie lembrança%'
  and descricao = 'Cookie tradicional de 90g em saquinho (ou caixa). Para cookies recheados, acrescenta-se o valor do recheio.'), 'descrição das lembranças');
select pg_temp.confere((select count(*) = 0 from public.produtos where colecao_evento = 'natal' and not canal_evento), 'todos fora da home');
rollback;
