\i apoio
-- Dias fechados e limite de horário do Natal. Datas relativas a hoje (fuso de São Paulo).
delete from public.loja_horarios;
insert into public.loja_horarios (dia_semana, aberto, abre, fecha)
  select d, true, '00:00', '23:59' from generate_series(0, 6) d;
delete from public.loja_datas_fechadas;
create temp table d on commit drop as
  select (now() at time zone 'America/Sao_Paulo')::date as hoje;
insert into public.loja_datas_fechadas (data) select hoje + 1 from d;

select pg_temp.confere(public.proximo_dia_retirada(now(), 2) = (select hoje + 3 from d), 'dia fechado não conta no prazo');

update public.natal_config set limites_dia = jsonb_build_object(to_char((select hoje + 4 from d), 'YYYY-MM-DD'), '17:00');

create function pg_temp.erro(comando text) returns text language plpgsql as $$
begin
  execute comando;
  return null;
exception when others then
  return sqlerrm;
end $$;
create function pg_temp.pedido(p_origem text, p_quando timestamptz, p_evento jsonb default null) returns text language sql as $$
  select pg_temp.erro(format(
    'insert into public.pedidos (cliente_nome, identificador, origem, modalidade, status, status_pagamento, total, valor_total, agendado_para, evento_json) values (%L, %L, %L, %L, %L, %L, 1, 1, %L, %L)',
    'T', 'T', p_origem, 'retirada', 'aguardando_pagamento', 'aguardando', p_quando, p_evento)) $$;
create function pg_temp.em(p_dias int, p_hora time) returns timestamptz language sql as $$
  select ((select hoje from d) + p_dias + p_hora) at time zone 'America/Sao_Paulo' $$;

select pg_temp.confere(pg_temp.pedido('delivery', pg_temp.em(1, '12:00')) like 'FORA_HORARIO%', 'delivery agendado em dia fechado é recusado');
select pg_temp.confere(pg_temp.pedido('evento', pg_temp.em(1, '12:00')) like 'FORA_HORARIO%', 'evento em dia fechado é recusado');
select pg_temp.confere(pg_temp.pedido('delivery', pg_temp.em(2, '12:00')) is null, 'dia aberto é aceito');
select pg_temp.confere(pg_temp.pedido('evento', pg_temp.em(4, '17:00'), '{"colecao":"natal"}') is null, 'Natal até o limite é aceito');
select pg_temp.confere(pg_temp.pedido('evento', pg_temp.em(4, '17:30'), '{"colecao":"natal"}') like 'PRAZO_INVALIDO%', 'Natal depois do limite é recusado');

delete from public.loja_datas_fechadas;
insert into public.loja_datas_fechadas (data) select hoje from d;
select pg_temp.confere(pg_temp.pedido('delivery', null) like 'FORA_HORARIO%', 'delivery imediato em dia fechado é recusado');
select pg_temp.confere(pg_temp.pedido('balcao', null) is null, 'balcão imediato não é bloqueado');
select pg_temp.confere(not (public.loja_aberta_agora()->>'aberta')::boolean or (select abertura_temporaria from public.loja_config where id = 1), 'loja aparece fechada no dia fechado');
rollback;
\echo natal_fechado: ok
