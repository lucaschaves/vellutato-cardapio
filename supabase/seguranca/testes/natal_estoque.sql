\i apoio
-- Natal: criação do pedido. now() não pode ser congelado: as datas são calculadas a partir de hoje (fuso de São Paulo)
-- e a configuração (retirada_ate, encerra_em) é ajustada em relação a now() dentro desta transação.

-- loja: aberta das 09:00 às 20:00, fechada só no dia da semana de hoje + 5 (fica depois do prazo mínimo)
delete from public.loja_horarios;
insert into public.loja_horarios (dia_semana, aberto, abre, fecha)
  select d, d <> extract(dow from (now() at time zone 'America/Sao_Paulo')::date + 5)::int, '09:00', '20:00' from generate_series(0, 6) d;

delete from public.loja_datas_fechadas;
-- datas do teste: hoje, prazo mínimo (2 dias abertos depois de hoje = hoje + 2), dia fechado e limite de retirada
create temp table d on commit drop as
  select (now() at time zone 'America/Sao_Paulo')::date as hoje,
         public.proximo_dia_retirada(now(), 2) as minimo,
         (now() at time zone 'America/Sao_Paulo')::date + 5 as fechado,
         (now() at time zone 'America/Sao_Paulo')::date + 10 as ultimo;
grant select on d to anon, authenticated;
select pg_temp.confere((select minimo = hoje + 2 from d), 'prazo mínimo = hoje + 2 (dias seguintes abertos)');

update public.natal_config set ativo = true, corte_hora = null, hora_minima = null, encerra_em = now() + interval '1 day', dias_uteis_prazo = 2,
  retirada_ate = ((select ultimo from d) + time '17:00') at time zone 'America/Sao_Paulo';

-- cardápio
insert into public.categorias (id, nome, slug) values ('70000000-0000-4000-8000-000000000001', 'N', 'n-natal-pedido');
insert into public.produtos (id, categoria_id, nome, preco, ativo, controlar_estoque, colecao_evento) values
  ('70000000-0000-4000-8000-000000000002', '70000000-0000-4000-8000-000000000001', 'Cookietone N', 59, true, false, 'natal'),
  ('70000000-0000-4000-8000-000000000003', '70000000-0000-4000-8000-000000000001', 'Lembrança N', 16, true, false, 'natal'),
  ('70000000-0000-4000-8000-000000000004', '70000000-0000-4000-8000-000000000001', 'Caixa Evento', 10, true, false, 'evento'),
  ('70000000-0000-4000-8000-000000000005', '70000000-0000-4000-8000-000000000001', 'Natal Inativo', 10, false, false, 'natal');
insert into public.adicionais (id, nome, preco) values
  ('70000000-0000-4000-8000-0000000000a1', 'Recheio N', 7.5),
  ('70000000-0000-4000-8000-0000000000a2', 'Recheio de outro', 3);
insert into public.produto_adicionais (produto_id, adicional_id) values
  ('70000000-0000-4000-8000-000000000002', '70000000-0000-4000-8000-0000000000a1'),
  ('70000000-0000-4000-8000-000000000003', '70000000-0000-4000-8000-0000000000a2');

-- itens: preço e total "adulterados" pelo cliente devem ser ignorados
create temp table itens on commit drop as select jsonb_build_array(
  jsonb_build_object('produto_id', '70000000-0000-4000-8000-000000000002', 'quantidade', 2, 'preco_unitario', 1, 'preco', 1,
                     'total', 1, 'observacoes', 'sem nozes', 'adicionais', jsonb_build_array('70000000-0000-4000-8000-0000000000a1')),
  jsonb_build_object('produto_id', '70000000-0000-4000-8000-000000000003', 'quantidade', 1, 'preco_unitario', 0.01)) as j;
grant select on itens to anon, authenticated;
create temp table feitos (nome text primary key, r jsonb) on commit drop;
grant select, insert on feitos to anon, authenticated;

-- mensagem do erro (nula se não houve erro)
create function pg_temp.erro(comando text) returns text language plpgsql as $$
begin
  execute comando;
  return null;
exception when others then
  return sqlerrm;
end $$;
-- pedido pela função interna, com data (dias depois de hoje), horário, percentual e itens
create function pg_temp.natal(p_data date, p_horario text, p_percentual int default 50, p_itens jsonb default null) returns jsonb
language sql as $$
  select public.criar_pedido_natal('Ana Natal', '11977770001', null, 'Ana', '', p_data, p_horario, p_percentual,
    coalesce(p_itens, (select j from itens))) $$;
create function pg_temp.recusa(comando text, prefixo text, mensagem text) returns void language plpgsql as $$
declare v text := pg_temp.erro(comando);
begin
  perform pg_temp.confere(v like prefixo || ': %', mensagem || ' (veio: ' || coalesce(v, 'sem erro') || ')');
end $$;

-- estoque do Natal
update public.loja_horarios set aberto = true, abre = '09:00', fecha = '20:00';
update public.produtos set controlar_estoque = true, quantidade_estoque = 3 where id = '70000000-0000-4000-8000-000000000002';

insert into feitos select 'a', pg_temp.natal((select minimo from d), '15:00', p_itens => '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":2}]'::jsonb);
select pg_temp.confere((select quantidade_estoque = 1 from public.produtos where id = '70000000-0000-4000-8000-000000000002'), 'pedido baixa o estoque');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '15:00', p_itens => '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":2}]'::jsonb)$c$, 'ESGOTADO', 'não vende mais do que resta');
select pg_temp.confere((select quantidade_estoque = 1 from public.produtos where id = '70000000-0000-4000-8000-000000000002'), 'recusa não mexe no estoque');
insert into feitos select 'b', pg_temp.natal((select minimo from d), '15:00', p_itens => '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":1}]'::jsonb);
select pg_temp.confere((select quantidade_estoque = 0 from public.produtos where id = '70000000-0000-4000-8000-000000000002'), 'última unidade');
select pg_temp.confere((select ativo from public.produtos where id = '70000000-0000-4000-8000-000000000002'), 'esgotado continua no cardápio');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '15:00', p_itens => '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":1}]'::jsonb)$c$, 'ESGOTADO', 'esgotado não vende');

select public.cancelar_pedido_com_estoque_interno((select (r->>'pedido_id')::uuid from feitos where nome = 'a'));
select pg_temp.confere((select quantidade_estoque = 2 from public.produtos where id = '70000000-0000-4000-8000-000000000002'), 'cancelamento devolve uma vez só');
update public.pedidos set status = 'cancelado' where id = (select (r->>'pedido_id')::uuid from feitos where nome = 'b');
select pg_temp.confere((select quantidade_estoque = 3 from public.produtos where id = '70000000-0000-4000-8000-000000000002'), 'status cancelado direto também devolve');
update public.pedidos set status = 'pendente' where id = (select (r->>'pedido_id')::uuid from feitos where nome = 'b');
select pg_temp.confere((select quantidade_estoque = 2 from public.produtos where id = '70000000-0000-4000-8000-000000000002'), 'pedido reativado baixa de novo');

-- pedido feito sem controle não devolve nada depois que o controle é ligado
update public.produtos set controlar_estoque = false where id = '70000000-0000-4000-8000-000000000002';
insert into feitos select 'c', pg_temp.natal((select minimo from d), '15:00', p_itens => '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":5}]'::jsonb);
update public.produtos set controlar_estoque = true where id = '70000000-0000-4000-8000-000000000002';
select public.cancelar_pedido_com_estoque_interno((select (r->>'pedido_id')::uuid from feitos where nome = 'c'));
select pg_temp.confere((select quantidade_estoque = 2 from public.produtos where id = '70000000-0000-4000-8000-000000000002'), 'cancelar pedido antigo não cria estoque');
select 'natal_estoque: ok';
rollback;
