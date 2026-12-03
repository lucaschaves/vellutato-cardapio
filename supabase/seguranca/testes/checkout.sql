\i apoio
-- Checkout sem id de cadastro. A loja é "aberta" só dentro desta transação, para o teste não depender do horário.
create or replace function public.loja_aberta_agora() returns jsonb language sql stable as $$ select '{"aberta": true}'::jsonb $$;

insert into public.categorias (id, nome, slug) values ('60000000-0000-4000-8000-000000000001', 'T', 't-checkout');
insert into public.produtos (id, categoria_id, nome, preco, canal_evento, evento_dias_antecedencia)
  values ('60000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', 'Item T', 10, false, 2),
         ('60000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000001', 'Caixa T', 10, true, 0);
update public.produtos set controlar_estoque = false, ativo = true where categoria_id = '60000000-0000-4000-8000-000000000001';
delete from public.loja_horarios;
insert into public.loja_horarios (dia_semana, aberto, abre, fecha) select d, true, '00:00', '23:59' from generate_series(0, 6) d;
insert into public.clientes (id, celular, nome, email) values ('60000000-0000-4000-8000-0000000000aa', '11966660001', 'Gina Antiga', 'gina@exemplo.test');
insert into auth.users (id, email) values ('60000000-0000-4000-9000-00000000000a', 'h@exemplo.test');
insert into public.clientes (id, celular, nome, auth_user_id) values ('60000000-0000-4000-8000-0000000000bb', '11966660002', 'Hugo Logado', '60000000-0000-4000-9000-00000000000a');
insert into public.cupons (codigo, tipo, valor, ativo, cliente_id) values ('SO-DA-GINA', 'fixo', 2, true, '60000000-0000-4000-8000-0000000000aa');

-- o que o site mandaria
create temp table itens on commit drop as select jsonb_build_array(jsonb_build_object(
  'produto_id', '60000000-0000-4000-8000-000000000002', 'quantidade', 1, 'preco_unitario', 10, 'modo_consumo', 'levar')) as j;
create temp table feitos (nome text primary key, r jsonb) on commit drop;
grant select on itens to anon, authenticated;
grant select, insert on feitos to anon, authenticated;

create function pg_temp.delivery(p_nome text, p_celular text, p_pagamento text default 'na_loja') returns jsonb language sql as $$
  select public.criar_pedido_delivery_publico(p_cliente_nome => p_nome, p_cliente_celular => p_celular, p_cupom_id => null,
    p_desconto => 0, p_identificador => 'RETIRADA', p_total => 10, p_valor_total => 10, p_itens => (select j from itens),
    p_modalidade => 'retirada', p_status_pagamento => p_pagamento, p_taxa_entrega => 0, p_subtotal_itens => 10,
    p_cpf_nota => null, p_endereco_json => null, p_distancia_km => null) $$;
create function pg_temp.mesa(p_nome text, p_celular text) returns jsonb language sql as $$
  select public.criar_pedido_completo_publico(p_cliente_nome => p_nome, p_cliente_celular => p_celular, p_cupom_id => null,
    p_desconto => 0, p_origem => 'mesa', p_identificador => 'Mesa 1', p_total => 10, p_valor_total => 10, p_itens => (select j from itens)) $$;

select pg_temp.como('visitante');
do $$
declare r jsonb;
begin
  r := pg_temp.delivery('Gina Outra', '11966660001');
  insert into feitos values ('delivery', r);
  r := pg_temp.delivery('Ivo Novo', '(11) 96666-0003');
  insert into feitos values ('delivery_novo', r);
  insert into feitos values ('mesa', pg_temp.mesa('Julia Mesa', '11966660004'));
  insert into feitos values ('mesa_sem_celular', pg_temp.mesa('Sem Celular', null));
  insert into feitos values ('mesa_celular_vazio', pg_temp.mesa('Sem Celular 2', ''));
  insert into feitos values ('evento', public.criar_pedido_evento_publico(
    p_cliente_nome => 'Karina Evento', p_cliente_celular => '11966660005', p_quem_retira => 'Karina', p_cpf => '',
    p_data_retirada => ((now() at time zone 'America/Sao_Paulo')::date + 3), p_horario => '12:00', p_percentual_entrada => 50,
    p_identificador => 'Evento',
    p_itens => jsonb_build_array(jsonb_build_object('produto_id', '60000000-0000-4000-8000-000000000003', 'quantidade', 1, 'preco_unitario', 10)),
    p_desconto => 0, p_subtotal => 10, p_total => 10));
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.delivery('X Y', '11966660001', 'pago')$c$, '42501'), 'etapa 1 continua: visitante não cria pedido pago');
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.delivery('X Y', '123')$c$, '22023'), 'delivery exige telefone válido');
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.delivery('X Y', null)$c$, '22023'), 'delivery exige telefone');
  perform pg_temp.confere(pg_temp.falha($c$select public.cliente_do_checkout('X', '11966660001', null)$c$, '42501'), 'busca do cadastro é interna');
end $$;

select pg_temp.dono();
-- nenhuma resposta traz id de cadastro
select pg_temp.confere(count(*) = 6 and not exists (select 1 from feitos f, public.clientes c where f.r::text like '%' || c.id || '%'),
  'respostas sem id de cadastro') from feitos;
create temp view pedido_de as
  select f.nome, p.cliente_id, p.status_pagamento::text as pagamento, p.origem::text as origem, c.celular
    from feitos f join public.pedidos p on p.id = (f.r ->> 'pedido_id')::uuid left join public.clientes c on c.id = p.cliente_id;
select pg_temp.confere((select cliente_id = '60000000-0000-4000-8000-0000000000aa' from pedido_de where nome = 'delivery'), 'liga ao cadastro do telefone');
select pg_temp.confere((select nome = 'Gina Antiga' and email = 'gina@exemplo.test' from public.clientes where celular = '11966660001'), 'sem alterar o cadastro existente');
select pg_temp.confere((select celular = '11966660003' from pedido_de where nome = 'delivery_novo'), 'cria cadastro com o telefone só em dígitos');
select pg_temp.confere((select celular = '11966660004' and origem = 'mesa' from pedido_de where nome = 'mesa'), 'mesa com telefone');
select pg_temp.confere((select count(*) = 2 and count(cliente_id) = 0 from pedido_de where nome like 'mesa\_%'), 'sem telefone: pedido sem cadastro');
select pg_temp.confere((select celular = '11966660005' and origem = 'evento' from pedido_de where nome = 'evento'), 'evento');

-- logado: sempre o próprio cadastro, mesmo digitando o telefone de outra pessoa
select pg_temp.como('60000000-0000-4000-9000-00000000000a');
insert into feitos values ('logado', pg_temp.delivery('Hugo Logado', '11966660001'));
select pg_temp.dono();
select pg_temp.confere((select cliente_id = '60000000-0000-4000-8000-0000000000bb' from pedido_de where nome = 'logado'), 'logado usa o próprio cadastro');

-- cupom exclusivo (não é o de retorno): visitante não usa, nem com o telefone da dona; conferir não cria cadastro
select pg_temp.como('visitante');
do $$
declare r jsonb;
begin
  r := public.validar_cupom_publico('SO-DA-GINA', 10, '(11) 96666-0001');
  perform pg_temp.confere(not (r ->> 'ok')::boolean and r = public.validar_cupom_publico('SO-DA-GINA', 10, '11966660003'), 'mesma resposta com qualquer telefone');
  perform public.validar_cupom_publico('SO-DA-GINA', 10, '11966660077');
end $$;
select pg_temp.dono();
select pg_temp.confere(not exists (select 1 from public.clientes where celular = '11966660077'), 'conferir cupom não cria cadastro');

-- cupons no próprio pedido: conferidos e anexados na mesma operação
insert into public.cupons (id, codigo, tipo, valor, ativo, acumulativo, limite_uso, cliente_id) values
  ('60000000-0000-4000-8000-0000000000c1', 'SOMA-1', 'fixo', 1, true, true, 50, null),
  ('60000000-0000-4000-8000-0000000000c2', 'SOMA-2', 'fixo', 1, true, true, 50, null),
  ('60000000-0000-4000-8000-0000000000c3', 'SOZINHO', 'fixo', 1, true, false, 50, null),
  ('60000000-0000-4000-8000-0000000000c4', 'ALHEIO', 'fixo', 1, true, true, 1, '60000000-0000-4000-8000-0000000000aa'),
  ('60000000-0000-4000-8000-0000000000c5', 'DO-HUGO', 'fixo', 1, true, true, 5, '60000000-0000-4000-8000-0000000000bb');
create function pg_temp.com_cupons(p_cupom uuid, p_cupons jsonb, p_desconto numeric, p_celular text default '11966660001') returns jsonb language sql as $$
  select public.criar_pedido_completo_publico(p_cliente_nome => 'Gina Mesa', p_cliente_celular => p_celular, p_cupom_id => p_cupom,
    p_desconto => p_desconto, p_origem => 'mesa', p_identificador => 'Mesa 2', p_total => 10 - p_desconto,
    p_valor_total => 10 - p_desconto, p_itens => (select j from itens), p_cupons => p_cupons) $$;
create function pg_temp.lista(variadic ids text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('cupom_id', '60000000-0000-4000-8000-0000000000' || id, 'desconto', 1) order by o)
    from unnest(ids) with ordinality u(id, o) $$;

select pg_temp.como('visitante');
do $$
declare dois jsonb := pg_temp.lista('c1', 'c2');
begin
  insert into feitos values ('empilhado', pg_temp.com_cupons('60000000-0000-4000-8000-0000000000c1', dois, 2));
  -- cupom exclusivo alheio: nem como principal, nem como extra, com qualquer telefone
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.com_cupons('60000000-0000-4000-8000-0000000000c4', pg_temp.lista('c4'), 1)$c$, 'P0001'), 'exclusivo como principal');
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.com_cupons('60000000-0000-4000-8000-0000000000c1', pg_temp.lista('c1', 'c4'), 2)$c$, 'P0001'), 'exclusivo como extra');
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.com_cupons('60000000-0000-4000-8000-0000000000c1', pg_temp.lista('c1', 'c4'), 2, '11966660099')$c$, 'P0001'), 'exclusivo com outro telefone');
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.com_cupons('60000000-0000-4000-8000-0000000000c1', pg_temp.lista('c1', 'c3'), 2)$c$, 'P0001'), 'não acumulativo não combina');
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.com_cupons('60000000-0000-4000-8000-0000000000c1', pg_temp.lista('c1', 'c1'), 2)$c$, 'P0001'), 'repetido');
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.com_cupons('60000000-0000-4000-8000-0000000000c1', pg_temp.lista('c2'), 1)$c$, 'P0001'), 'principal fora da lista');
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.com_cupons(null, pg_temp.lista('c1'), 0)$c$, 'P0001'), 'lista sem cupom principal');
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.com_cupons('60000000-0000-4000-8000-0000000000c1',
    jsonb_set(pg_temp.lista('c1', 'c2'), '{1,desconto}', '99'), 2)$c$, 'P0001'), 'desconto anotado maior que o do cupom');
  perform pg_temp.confere(pg_temp.falha($c$select pg_temp.com_cupons('60000000-0000-4000-8000-0000000000c3', '{"a":1}'::jsonb, 1)$c$, 'P0001'), 'lista malformada');
end $$;
select pg_temp.como('60000000-0000-4000-9000-00000000000a');
insert into feitos values ('logado_cupom', pg_temp.com_cupons('60000000-0000-4000-8000-0000000000c5', pg_temp.lista('c5'), 1, '11966660002'));
select pg_temp.dono();
select pg_temp.confere((select count(*) = 2 from public.pedido_cupons where pedido_id = (select (r ->> 'pedido_id')::uuid from feitos where nome = 'empilhado')), 'anexa os dois');
select pg_temp.confere((select bool_and(usos = 1) from public.cupons where codigo in ('SOMA-1', 'SOMA-2')), 'cada cupom conta um uso');
select pg_temp.confere((select usos = 0 from public.cupons where codigo = 'ALHEIO'), 'tentativas recusadas não gastam o cupom alheio');
select pg_temp.confere((select usos = 1 from public.cupons where codigo = 'DO-HUGO'), 'dono logado usa o exclusivo no pedido');

-- cupom com limite por cliente: celular novo é cliente com zero usos (hoje o site cria o cadastro antes de conferir)
insert into public.cupons (codigo, tipo, valor, ativo, limite_por_cliente) values ('PRIMEIRA-T', 'fixo', 1, true, 1);
select pg_temp.como('visitante');
do $$
declare r jsonb;
begin
  r := public.validar_cupom_publico('PRIMEIRA-T', 10, '11966660088');
  perform pg_temp.confere((r ->> 'ok')::boolean, 'celular sem cadastro usa cupom de primeira compra');
  perform pg_temp.confere(r = public.validar_cupom_publico('PRIMEIRA-T', 10, '11966660003'), 'resposta não diz se o celular já é cliente');
  perform pg_temp.confere(not (public.validar_cupom_publico('PRIMEIRA-T', 10, '123') ->> 'ok')::boolean, 'celular inválido não conta como cliente novo');
  perform pg_temp.confere(not (public.validar_cupom_publico('PRIMEIRA-T', 10) ->> 'ok')::boolean, 'sem celular continua pedindo cadastro');

  -- só os canais da própria loja
  perform pg_temp.confere(pg_temp.falha(format($c$select public.criar_pedido_completo_publico('A B', null, null, 0, %L, 'x', 10, 10, (select j from itens))$c$, o), '22023'), 'origem recusada: ' || o)
    from unnest(array['ifood', 'delivery', 'evento']) o;
  perform public.criar_pedido_completo_publico('A B', null, null, 0, 'totem', 'Totem', 10, 10, (select j from itens));
  perform public.criar_pedido_completo_publico('A B', null, null, 0, 'balcao', 'Balcão', 10, 10, (select j from itens));

  -- e-mail ruim não derruba o pedido; erro de cadastro chega como erro de negócio
  perform pg_temp.confere(public.criar_pedido_delivery_publico('Lia Longa', '11966660089', null, 0, 'RETIRADA', 10, 10, (select j from itens),
    'retirada', 'na_loja', 0, 10, null, null, null, p_email => repeat('e', 130)) ? 'pedido_id', 'e-mail longo é ignorado');
  begin
    perform pg_temp.delivery('X Y', '123');
  exception when others then
    perform pg_temp.confere(sqlerrm like 'CADASTRO_INVALIDO: %', 'prefixo de negócio: ' || sqlerrm);
  end;
end $$;
select pg_temp.dono();
select pg_temp.confere((select email is null from public.clientes where celular = '11966660089'), 'e-mail longo não é gravado');

-- aviso (push) ligado só ao pedido
select pg_temp.como('visitante');
select public.salvar_push_pedido_publico('https://push.exemplo.test/abc', 'chave', 'segredo', (select (r ->> 'pedido_id')::uuid from feitos where nome = 'delivery'));
select pg_temp.confere(pg_temp.falha($c$select public.salvar_push_pedido_publico('https://push.exemplo.test/x', 'c', 's', null)$c$, 'P0001'), 'push exige pedido');
select pg_temp.dono();
select pg_temp.confere((select cliente_id is null and pedido_id is not null from public.push_subscriptions where endpoint = 'https://push.exemplo.test/abc'), 'push sem cadastro');

-- nenhuma função nova de visitante recebe id de cadastro
select pg_temp.confere(not exists (
  select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname ~ '(_publico|_publica|_publicas|_publicos)$|cupom_retorno_do_pedido'
     and has_function_privilege('anon', p.oid, 'execute') and pg_get_function_identity_arguments(p.oid) ~ 'cliente_id'),
  'funções novas não recebem id de cadastro');
select pg_temp.confere((select count(*) = 6 from pg_proc p where p.pronamespace = 'public'::regnamespace
  and p.proname in ('criar_pedido_delivery_publico','criar_pedido_completo_publico','criar_pedido_evento_publico','criar_pedido_natal_publico',
                    'validar_cupom_publico','salvar_push_pedido_publico')
  and p.prosecdef and array_to_string(p.proconfig, ',') like '%search_path=public%' and has_function_privilege('anon', p.oid, 'execute')),
  'as seis funções de checkout são públicas e com search_path fixo');
select pg_temp.confere(not has_function_privilege('anon', 'public.cliente_do_checkout(text,text,text)', 'execute')
  and not has_function_privilege('authenticated', 'public.cliente_do_checkout(text,text,text)', 'execute'), 'interna negada');

select 'checkout: ok';
rollback;
