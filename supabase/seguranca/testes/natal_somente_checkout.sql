\i apoio
-- Natal: produto de Natal só pelo checkout de Natal. O delivery normal e o pedido de Eventos recusam;
-- Natal, a caixa normal de Eventos e o balcão seguem.
create or replace function public.loja_aberta_agora() returns jsonb language sql stable as $$ select '{"aberta": true}'::jsonb $$;
delete from public.loja_horarios;
insert into public.loja_horarios (dia_semana, aberto, abre, fecha) select d, true, '00:00', '23:59' from generate_series(0, 6) d;
update public.natal_config set ativo = true, encerra_em = now() + interval '1 day', dias_uteis_prazo = 2,
  retirada_ate = ((now() at time zone 'America/Sao_Paulo')::date + 10 + time '17:00') at time zone 'America/Sao_Paulo';

insert into public.categorias (id, nome, slug) values ('71000000-0000-4000-8000-000000000001', 'S', 's-natal-somente');
insert into public.produtos (id, categoria_id, nome, preco, ativo, controlar_estoque, canal_evento, colecao_evento) values
  ('71000000-0000-4000-8000-000000000002', '71000000-0000-4000-8000-000000000001', 'Cookietone S', 59, true, false, true, 'natal'),
  ('71000000-0000-4000-8000-000000000003', '71000000-0000-4000-8000-000000000001', 'Cookie Normal S', 10, true, false, false, 'evento'),
  ('71000000-0000-4000-8000-000000000004', '71000000-0000-4000-8000-000000000001', 'Caixa Evento S', 30, true, false, true, 'evento');

create function pg_temp.itens(p_produto text, p_preco numeric default 10) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('produto_id', p_produto, 'quantidade', 1, 'preco_unitario', p_preco, 'modo_consumo', 'levar')) $$;
create function pg_temp.delivery(p_produto text) returns jsonb language sql as $$
  select public.criar_pedido_delivery_publico(p_cliente_nome => 'Rui Somente', p_cliente_celular => '11955550001', p_cupom_id => null,
    p_desconto => 0, p_identificador => 'RETIRADA', p_total => 10, p_valor_total => 10, p_itens => pg_temp.itens(p_produto),
    p_modalidade => 'retirada', p_status_pagamento => 'na_loja', p_taxa_entrega => 0, p_subtotal_itens => 10,
    p_cpf_nota => null, p_endereco_json => null, p_distancia_km => null) $$;
create function pg_temp.evento(p_produto text) returns jsonb language sql as $$
  select public.criar_pedido_evento_publico(p_cliente_nome => 'Rui Somente', p_cliente_celular => '11955550001',
    p_quem_retira => 'Rui', p_cpf => '', p_data_retirada => ((now() at time zone 'America/Sao_Paulo')::date + 3),
    p_horario => '12:00', p_percentual_entrada => 50, p_identificador => 'Evento', p_itens => pg_temp.itens(p_produto, 1),
    p_desconto => 0, p_subtotal => 1, p_total => 1) $$;
create function pg_temp.erro(comando text) returns text language plpgsql as $$
begin
  execute comando;
  return null;
exception when others then
  return sqlerrm;
end $$;

-- 1) delivery com produto de Natal: recusado com prefixo de negócio
select pg_temp.como('visitante');
select pg_temp.confere(
  pg_temp.erro($c$select pg_temp.delivery('71000000-0000-4000-8000-000000000002')$c$)
    = 'PRODUTO_INVALIDO: Este produto de Natal só pode ser pedido pela página de Natal.',
  'delivery com produto de Natal é recusado');

-- 2) delivery com produto normal segue
select pg_temp.confere(pg_temp.delivery('71000000-0000-4000-8000-000000000003') ? 'pedido_id', 'delivery com produto normal segue');

-- 3) Natal pela página de Natal (origem evento) segue
select pg_temp.confere(public.criar_pedido_natal_publico(
    p_cliente_nome => 'Rui Somente', p_cliente_celular => '11955550001', p_quem_retira => 'Rui', p_cpf => '',
    p_data_retirada => public.proximo_dia_retirada(now(), 2), p_horario => '12:00', p_percentual_entrada => 100,
    p_itens => pg_temp.itens('71000000-0000-4000-8000-000000000002')) ? 'pedido_id', 'Natal pelo checkout de Natal segue');

-- 4) equipe (balcão) com produto de Natal não é recusada
select pg_temp.confere(public.criar_pedido_completo_publico('Rui Balcao', null, null, 0, 'balcao', 'Balcão', 59, 59,
    pg_temp.itens('71000000-0000-4000-8000-000000000002', 59)) ? 'pedido_id', 'balcão com produto de Natal segue');

-- 5) pedido de Eventos com produto de Natal (preço do cliente, sem encerramento nem prazo do Natal): recusado
select pg_temp.como('visitante');
select pg_temp.confere(
  pg_temp.erro($c$select pg_temp.evento('71000000-0000-4000-8000-000000000002')$c$)
    = 'PRODUTO_INVALIDO: Produto de Natal só pode ser pedido pela página de Natal.',
  'Eventos com produto de Natal é recusado');

-- 6) caixa normal de Eventos (colecao_evento 'evento') segue pelo pedido de Eventos
select pg_temp.confere(pg_temp.evento('71000000-0000-4000-8000-000000000004') ? 'pedido_id', 'Eventos com caixa normal segue');

-- 7) o gatilho: poderes elevados, search_path fixo e ninguém de fora executa
select pg_temp.dono();
-- 8) pedido 'evento' gravado direto, sem a marca de Natal: o item de Natal é recusado; com a marca, entra
create function pg_temp.evento_direto(p_json jsonb) returns void language plpgsql as $$
declare v_id uuid;
begin
  insert into public.pedidos (cliente_nome, identificador, origem, modalidade, status, status_pagamento,
      subtotal_itens, desconto_aplicado, taxa_entrega, total, valor_total, evento_json)
    values ('Rui', 'Evento', 'evento', 'retirada', 'aguardando_pagamento', 'aguardando', 1, 0, 0, 1, 1, p_json)
    returning id into v_id;
  insert into public.pedido_itens (pedido_id, produto_id, quantidade, preco_unitario, modo_consumo)
    values (v_id, '71000000-0000-4000-8000-000000000002', 1, 1, 'levar');
end $$;
select pg_temp.confere(pg_temp.erro($c$select pg_temp.evento_direto('{"percentual_entrada": 50}')$c$) like 'PRODUTO_INVALIDO:%',
  'pedido evento sem colecao recusa item de Natal');
select pg_temp.confere(pg_temp.erro($c$select pg_temp.evento_direto('{"colecao": "evento"}')$c$) like 'PRODUTO_INVALIDO:%',
  'pedido evento com outra colecao recusa item de Natal');
select pg_temp.confere(pg_temp.erro($c$select pg_temp.evento_direto('{"colecao": "natal"}')$c$) is null,
  'pedido evento com colecao natal aceita item de Natal');
select pg_temp.confere((select p.prosecdef and array_to_string(p.proconfig, ',') like '%search_path=public%'
    and not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')
  from pg_proc p where p.oid = 'public.natal_somente_pelo_checkout()'::regprocedure), 'função do gatilho fechada');
select pg_temp.confere(exists (select 1 from pg_trigger where tgname = 'natal_somente_pelo_checkout'
  and tgrelid = 'public.pedido_itens'::regclass), 'gatilho em pedido_itens');

select 'natal_somente_checkout: ok';
rollback;
