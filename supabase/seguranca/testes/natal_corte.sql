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

update public.natal_config set ativo = true, encerra_em = now() + interval '1 day', dias_uteis_prazo = 2,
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

-- corte, hora mínima e horário especial (datas relativas a hoje; o corte é ajustado em torno de agora)
insert into public.produtos (id, categoria_id, nome, preco, ativo, controlar_estoque) values ('70000000-0000-4000-8000-000000000006', '70000000-0000-4000-8000-000000000001', 'Cookie Obs', 10, true, false);
delete from public.loja_datas_fechadas;
update public.loja_horarios set aberto = true, abre = '00:00', fecha = '23:59';
update public.natal_config set retirada_ate = now() + interval '20 days', limites_dia = '{}', corte_hora = '23:59:59',
  hora_minima = '14:30', horarios_dia = jsonb_build_object(to_char((select hoje + 5 from d), 'YYYY-MM-DD'), '{"abre":"10:00","fecha":"14:00"}'::jsonb);

select pg_temp.confere(pg_temp.erro($c$select pg_temp.natal((select hoje + 1 from d), '14:30')$c$) is null, 'antes do corte: amanhã às 14:30');
select pg_temp.recusa($c$select pg_temp.natal((select hoje + 1 from d), '14:15')$c$, 'PRAZO_INVALIDO', 'primeiro dia não aceita antes das 14:30');
select pg_temp.confere(pg_temp.erro($c$select pg_temp.natal((select hoje + 2 from d), '09:00')$c$) is null, 'dias seguintes seguem o horário da loja');
update public.natal_config set corte_hora = '00:00';
select pg_temp.recusa($c$select pg_temp.natal((select hoje + 1 from d), '15:00')$c$, 'PRAZO_INVALIDO', 'depois do corte: amanhã não');
select pg_temp.confere(pg_temp.erro($c$select pg_temp.natal((select hoje + 2 from d), '14:30')$c$) is null, 'depois do corte: depois de amanhã');
select pg_temp.confere(pg_temp.erro($c$select pg_temp.natal((select hoje + 5 from d), '10:00')$c$) is null, 'dia especial: 10h');
select pg_temp.confere(pg_temp.erro($c$select pg_temp.natal((select hoje + 5 from d), '14:00')$c$) is null, 'dia especial: 14h vale');
select pg_temp.recusa($c$select pg_temp.natal((select hoje + 5 from d), '14:15')$c$, 'FORA_HORARIO', 'dia especial: depois das 14h não');

-- observação do pedido no delivery
select pg_temp.como('visitante');
insert into feitos values ('obs', public.criar_pedido_delivery_observado(jsonb_build_object(
  'p_cliente_nome', 'Rui Obs', 'p_cliente_celular', '11988887777', 'p_cupom_id', null, 'p_desconto', 0,
  'p_identificador', 'RETIRADA', 'p_total', 10, 'p_valor_total', 10, 'p_modalidade', 'retirada',
  'p_status_pagamento', 'na_loja', 'p_taxa_entrega', 0, 'p_subtotal_itens', 10, 'p_cpf_nota', null,
  'p_endereco_json', null, 'p_distancia_km', null, 'p_desconto_frete', 0, 'p_acrescimo_clima', 0,
  'p_agendado_para', null, 'p_email', null, 'p_cupons', null,
  'p_itens', jsonb_build_array(jsonb_build_object('produto_id', '70000000-0000-4000-8000-000000000006', 'quantidade', 1,
     'preco_unitario', 10, 'observacoes', null, 'modo_consumo', 'levar'))), '  sem lactose  '));
select pg_temp.dono();
select pg_temp.confere((select observacao_pedido = 'sem lactose' from public.pedidos where id = (select (r->>'pedido_id')::uuid from feitos where nome = 'obs')), 'observação gravada');
select 'natal_corte: ok';
rollback;
