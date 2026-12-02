\i apoio

insert into public.categorias (id, nome, slug) values ('10000000-0000-4000-8000-000000000001', 'T', 't-pedidos');
insert into public.produtos (id, categoria_id, nome, preco) values ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Item T', 12);
insert into public.adicionais (id, nome, preco) values ('10000000-0000-4000-8000-000000000003', 'Extra T', 2);
insert into public.clientes (id, celular, nome, email, cpf) values
  ('10000000-0000-4000-8000-000000000004', '11955550001', 'Carla Segredo', 'carla@exemplo.test', '12345678901');
insert into public.pedidos (id, origem, identificador, cliente_id, cliente_nome, cliente_celular, cpf_nota, modalidade, status,
    status_pagamento, total, endereco_json, criado_em)
select v.id::uuid, 'delivery', 'DELIVERY', '10000000-0000-4000-8000-000000000004', 'Carla Segredo', '11955550001', '12345678901',
       'entrega', 'pendente', 'pago', 14, '{"rua":"Rua Oculta","numero":"9"}', now() - v.idade
  from (values ('10000000-0000-4000-8000-0000000000b1', interval '2 hours'),
               ('10000000-0000-4000-8000-0000000000b2', interval '31 days')) v (id, idade);
insert into public.pedidos (id, origem, identificador, cliente_id, cliente_nome, cliente_celular, cpf_nota, modalidade, status,
    status_pagamento, total, evento_json, criado_em)
  values ('10000000-0000-4000-8000-0000000000b3', 'evento', 'EVENTO', '10000000-0000-4000-8000-000000000004', 'Carla Segredo',
    '11955550001', '12345678901', 'retirada', 'pendente', 'sinal', 1.15,
    '{"colecao":"natal","percentual_entrada":50,"quem_retira":"Pessoa Secreta","data_retirada":"2026-12-20","horario":"10:00","valor_entrada":0.58,"valor_restante":0.57}',
    now() - interval '1 hour');
insert into public.pedido_itens (id, pedido_id, produto_id, quantidade, preco_unitario)
  values ('10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-0000000000b1', '10000000-0000-4000-8000-000000000002', 1, 14);
insert into public.pedido_item_adicionais (pedido_item_id, adicional_id, preco_aplicado)
  values ('10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000003', 2);
insert into public.cupons (codigo, tipo, valor, ativo, limite_uso, usos, validade, pedido_origem_id)
  values ('RETORNO-T', 'fixo', 5, true, 1, 0, now() + interval '5 days', '10000000-0000-4000-8000-0000000000b1');

select pg_temp.como('visitante');

do $$
declare r jsonb; item jsonb; lista jsonb; texto text;
begin
  r := public.obter_pedido_publico('10000000-0000-4000-8000-0000000000b1');
  perform pg_temp.confere((select array_agg(k order by k) from jsonb_object_keys(r) k) = array[
    'agendado_para','cliente_celular_final','cliente_nome','criado_em','desconto_aplicado','endereco_json',
    'id','identificador','modalidade','origem','pedido_itens','sequencia_pedido','status','status_pagamento','subtotal_itens',
    'taxa_entrega','total','tracking_url','valor_total'], 'chaves exatas do pedido');
  perform pg_temp.confere(not r ? 'evento_financeiro', 'pedido que não é de evento não ganha chave nova');
  perform pg_temp.confere(r ->> 'cliente_nome' = 'Carla', 'só o primeiro nome');
  perform pg_temp.confere(r ->> 'cliente_celular_final' = '0001', 'só o final do celular');
  perform pg_temp.confere(r -> 'endereco_json' ->> 'rua' = 'Rua Oculta', 'endereço em pedido recente');
  texto := r::text;
  perform pg_temp.confere(texto !~ '(Segredo|12345678901|11955550001|carla@|cliente_id|cpf)', 'sem dados pessoais');
  item := r -> 'pedido_itens' -> 0;
  perform pg_temp.confere((select array_agg(k order by k) from jsonb_object_keys(item) k) = array[
    'id','modo_consumo','observacoes','pedido_item_adicionais','pedido_item_combo_escolhas','preco_unitario','produto_id','produtos','quantidade'],
    'chaves do item');
  perform pg_temp.confere(item -> 'produtos' ->> 'nome' = 'Item T', 'produto do item');
  perform pg_temp.confere(item -> 'pedido_item_adicionais' -> 0 -> 'adicionais' ->> 'nome' = 'Extra T', 'adicional do item');
  perform pg_temp.confere(item -> 'pedido_item_combo_escolhas' = '[]'::jsonb, 'combo vazio é lista');

  r := public.obter_pedido_publico('10000000-0000-4000-8000-0000000000b3');
  perform pg_temp.confere(r -> 'evento_financeiro' = '{"percentual_entrada":50,"valor_entrada":0.58,"valor_restante":0.57}'::jsonb,
    'evento mostra só os valores da entrada');
  perform pg_temp.confere(r::text !~ '(quem_retira|Pessoa Secreta|data_retirada|cpf|12345678901|11955550001|Segredo|carla@)',
    'evento sem quem retira, cpf nem dados pessoais');

  r := public.obter_pedido_publico('10000000-0000-4000-8000-0000000000b2');
  perform pg_temp.confere(r -> 'endereco_json' = 'null'::jsonb, 'pedido com mais de 30 dias não mostra endereço');
  perform pg_temp.confere(r -> 'pedido_itens' = '[]'::jsonb, 'pedido sem itens devolve lista vazia');
  perform pg_temp.confere(public.obter_pedido_publico(gen_random_uuid()) is null, 'id inventado devolve nulo');
  perform pg_temp.confere(public.obter_pedido_publico(null) is null, 'id nulo devolve nulo');

  lista := public.listar_pedidos_publicos(array['10000000-0000-4000-8000-0000000000b2',
    '10000000-0000-4000-8000-0000000000b1', gen_random_uuid()]::uuid[]);
  perform pg_temp.confere(jsonb_array_length(lista) = 2, 'ignora id inexistente');
  perform pg_temp.confere(lista -> 0 ->> 'id' = '10000000-0000-4000-8000-0000000000b1', 'mais novo primeiro');
  perform pg_temp.confere(not (lista -> 0) ? 'endereco_json', 'lista sem endereço');
  perform pg_temp.confere(lista::text !~ '(Segredo|12345678901|11955550001|carla@|Rua Oculta)', 'lista sem dados pessoais');
  perform pg_temp.confere(public.listar_pedidos_publicos('{}') = '[]'::jsonb, 'lista vazia');
  perform pg_temp.confere(public.listar_pedidos_publicos(null) = '[]'::jsonb, 'lista nula');
  perform pg_temp.confere(jsonb_array_length(public.listar_pedidos_publicos(
    array(select gen_random_uuid() from generate_series(1, 40)))) = 0, '40 ids são aceitos');
  perform pg_temp.confere(pg_temp.falha(
    'select public.listar_pedidos_publicos(array(select gen_random_uuid() from generate_series(1, 41)))', '22023'), '41 ids são recusados');

  r := public.cupom_retorno_do_pedido('10000000-0000-4000-8000-0000000000b1');
  perform pg_temp.confere((select array_agg(k order by k) from jsonb_object_keys(r) k) = array['ativo','codigo','validade'], 'chaves do cupom');
  perform pg_temp.confere(r ->> 'codigo' = 'RETORNO-T' and (r ->> 'ativo')::boolean, 'cupom de retorno ativo');
  perform pg_temp.confere(public.cupom_retorno_do_pedido('10000000-0000-4000-8000-0000000000b2') is null, 'sem cupom devolve nulo');
end $$;

select pg_temp.dono();
update public.cupons set usos = 1 where codigo = 'RETORNO-T';
select pg_temp.como('visitante');
select pg_temp.confere(not (public.cupom_retorno_do_pedido('10000000-0000-4000-8000-0000000000b1') ->> 'ativo')::boolean, 'cupom usado fica inativo');

select 'pedidos: ok';
rollback;
