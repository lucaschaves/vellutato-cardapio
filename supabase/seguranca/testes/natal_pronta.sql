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

-- pronta entrega: hoje + 1 configurado, com 2h de antecedência, só para a categoria escolhida
delete from public.loja_datas_fechadas;
update public.loja_horarios set aberto = true, abre = '00:00', fecha = '23:59';
insert into public.natal_categorias (id, nome) values ('70000000-0000-4000-8000-0000000000c1', 'Pronta N');
update public.produtos set natal_categoria_id = '70000000-0000-4000-8000-0000000000c1' where id = '70000000-0000-4000-8000-000000000002';
update public.natal_config set retirada_ate = now() + interval '20 days', limites_dia = '{}', horarios_dia = '{}',
  corte_hora = '00:00', hora_minima = '14:30',
  pronta_entrega = jsonb_build_object('datas', jsonb_build_array(to_char((select hoje + 1 from d), 'YYYY-MM-DD')),
    'antecedencia_horas', 2, 'categorias', jsonb_build_array('70000000-0000-4000-8000-0000000000c1'));

select pg_temp.confere(pg_temp.erro($c$select pg_temp.natal((select hoje + 1 from d), '10:00', p_itens => '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":1}]'::jsonb)$c$) is null, 'produto de pronta entrega: amanhã, antes das 14:30 e depois do corte');
-- a lembrança (fora da categoria) segue a regra normal
select pg_temp.recusa($c$select pg_temp.natal((select hoje + 1 from d), '15:00', p_itens => '[{"produto_id":"70000000-0000-4000-8000-000000000003","quantidade":1}]'::jsonb)$c$, 'PRAZO_INVALIDO', 'outra categoria não entra na pronta entrega');
-- antecedência: com 48h exigidas, amanhã não dá
update public.natal_config set pronta_entrega = pronta_entrega || '{"antecedencia_horas": 48}';
select pg_temp.recusa($c$select pg_temp.natal((select hoje + 1 from d), '10:00', p_itens => '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":1}]'::jsonb)$c$, 'PRAZO_INVALIDO', 'sem a antecedência mínima não passa');
select 'natal_pronta: ok';
rollback;
