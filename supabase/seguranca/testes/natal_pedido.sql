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

-- 1) pedido válido pelo caminho público (visitante), 50%
select pg_temp.como('visitante');
do $$
begin
  insert into feitos values ('valido', public.criar_pedido_natal_publico(
    p_cliente_nome => 'Bia Natal', p_cliente_celular => '(11) 97777-0002', p_quem_retira => 'Bia', p_cpf => '123.456.789-09',
    p_data_retirada => (select minimo from d), p_horario => '12:00', p_percentual_entrada => 50, p_itens => (select j from itens)));
end $$;
select pg_temp.dono();
create temp view pv as
  select f.nome, f.r, p.* from feitos f join public.pedidos p on p.id = (f.r ->> 'pedido_id')::uuid;
-- (59 + 7,50) x 2 + 16 = 149,00
select pg_temp.confere((select (r ->> 'total')::numeric = 149 and (r ->> 'valor_entrada')::numeric = 74.5
  and r ? 'sequencia_pedido' and not r ? 'cliente_id' from pv where nome = 'valido'), 'resposta com total e entrada recalculados');
select pg_temp.confere((select total = 149 and valor_total = 149 and subtotal_itens = 149 and origem::text = 'evento'
  and modalidade::text = 'retirada' and status::text = 'aguardando_pagamento' and status_pagamento::text = 'aguardando'
  and cliente_celular = '11977770002' and cpf_nota = '12345678909' and cliente_id is not null
  from pv where nome = 'valido'), 'pedido gravado com total do banco');
select pg_temp.confere((select evento_json ->> 'colecao' = 'natal' and (evento_json ->> 'percentual_entrada')::int = 50
  and evento_json ->> 'quem_retira' = 'Bia' and (evento_json ->> 'data_retirada')::date = (select minimo from d)
  and evento_json ->> 'horario' = '12:00' and (evento_json ->> 'valor_entrada')::numeric = 74.5
  and (evento_json ->> 'valor_restante')::numeric = 74.5
  and agendado_para = ((select minimo from d) + time '12:00') at time zone 'America/Sao_Paulo'
  from pv where nome = 'valido'), 'evento_json de Natal');
select pg_temp.confere((select count(*) = 2 and bool_and(i.modo_encomenda = 'encomenda' and i.modo_consumo = 'levar')
  and sum(i.preco_unitario * i.quantidade) = 134
  and bool_or(i.preco_unitario = 59 and i.quantidade = 2 and i.observacoes = 'sem nozes')
  and bool_or(i.preco_unitario = 16 and i.quantidade = 1 and i.observacoes is null)
  from public.pedido_itens i where i.pedido_id = (select id from pv where nome = 'valido')), 'itens com preço do banco');
select pg_temp.confere((select count(*) = 1 and bool_and(a.preco = 7.5 and a.preco_aplicado = 7.5 and a.adicional_id = '70000000-0000-4000-8000-0000000000a1')
  from public.pedido_item_adicionais a join public.pedido_itens i on i.id = a.pedido_item_id
  where i.pedido_id = (select id from pv where nome = 'valido')), 'adicional com preço do banco');

-- 100%: entrada = total; adicional repetido conta uma vez
insert into feitos values ('cem', pg_temp.natal((select minimo from d), '09:00', 100, jsonb_build_array(jsonb_build_object(
  'produto_id', '70000000-0000-4000-8000-000000000002', 'quantidade', 1,
  'adicionais', jsonb_build_array('70000000-0000-4000-8000-0000000000a1', '70000000-0000-4000-8000-0000000000a1')))));
select pg_temp.confere((select (r ->> 'total')::numeric = 66.5 and (r ->> 'valor_entrada')::numeric = 66.5
  and (evento_json ->> 'valor_restante')::numeric = 0 from pv where nome = 'cem'), '100%: entrada = total');

-- 2) prazo, horário e limite da retirada
select pg_temp.recusa($c$select pg_temp.natal((select minimo - 1 from d), '12:00')$c$, 'PRAZO_INVALIDO', 'antes do prazo mínimo');
select pg_temp.recusa($c$select pg_temp.natal((select hoje from d), '19:00')$c$, 'PRAZO_INVALIDO', 'hoje');
select pg_temp.recusa($c$select pg_temp.natal((select fechado from d), '12:00')$c$, 'FORA_HORARIO', 'dia em que a loja não abre');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '08:59')$c$, 'FORA_HORARIO', 'antes de abrir');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '20:00')$c$, 'FORA_HORARIO', 'na hora de fechar');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '25:00')$c$, 'FORA_HORARIO', 'horário inválido');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), null)$c$, 'FORA_HORARIO', 'sem horário');
select pg_temp.confere(pg_temp.natal((select ultimo from d), '17:00') ? 'pedido_id', 'último dia às 17:00 aceito');
select pg_temp.recusa($c$select pg_temp.natal((select ultimo from d), '17:01')$c$, 'PRAZO_INVALIDO', 'último dia às 17:01');
select pg_temp.recusa($c$select pg_temp.natal((select ultimo + 1 from d), '12:00')$c$, 'PRAZO_INVALIDO', 'dia seguinte ao último');

-- 3) percentual e itens
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 30)$c$, 'PAGAMENTO_INVALIDO', 'percentual 30');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 50, '[]')$c$, 'ITENS_VAZIOS', 'sem itens');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 50, '{"a":1}')$c$, 'ITENS_VAZIOS', 'itens não é lista');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 50,
  '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":0}]')$c$, 'QUANTIDADE_INVALIDA', 'quantidade zero');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 50,
  '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":-1}]')$c$, 'QUANTIDADE_INVALIDA', 'quantidade negativa');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 50,
  '[{"produto_id":"70000000-0000-4000-8000-000000000002"}]')$c$, 'QUANTIDADE_INVALIDA', 'sem quantidade');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 50,
  '[{"produto_id":"70000000-0000-4000-8000-000000000004","quantidade":1}]')$c$, 'PRODUTO_INVALIDO', 'produto da coleção evento');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 50,
  '[{"produto_id":"70000000-0000-4000-8000-000000000005","quantidade":1}]')$c$, 'PRODUTO_INVALIDO', 'produto de Natal inativo');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 50,
  '[{"produto_id":"x","quantidade":1}]')$c$, 'PRODUTO_INVALIDO', 'produto malformado');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 50,
  '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":1,"adicionais":["70000000-0000-4000-8000-0000000000a2"]}]')$c$,
  'ADICIONAL_INVALIDO', 'adicional de outro produto');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 50,
  '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":1,"adicionais":["70000000-0000-4000-8000-0000000000ff"]}]')$c$,
  'ADICIONAL_INVALIDO', 'adicional inexistente');
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00', 50,
  '[{"produto_id":"70000000-0000-4000-8000-000000000002","quantidade":1,"adicionais":[{"adicional_id":"70000000-0000-4000-8000-0000000000a1","preco_aplicado":0}]}]')$c$,
  'ADICIONAL_INVALIDO', 'adicional fora do formato');

-- 4) encerramento e Natal desligado
update public.natal_config set encerra_em = now() - interval '1 minute';
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00')$c$, 'ENCERRADO', 'depois do encerramento');
update public.natal_config set encerra_em = null, ativo = false;
select pg_temp.recusa($c$select pg_temp.natal((select minimo from d), '12:00')$c$, 'NATAL_INATIVO', 'Natal desligado');
update public.natal_config set ativo = true;
select pg_temp.confere(pg_temp.natal((select minimo from d), '12:00') ? 'pedido_id', 'sem data de encerramento: aceito');

-- 5) permissões: a interna é só do banco; a pública é do visitante e de quem tem login
select pg_temp.confere(not has_function_privilege('anon', 'public.criar_pedido_natal(text,text,uuid,text,text,date,text,integer,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.criar_pedido_natal(text,text,uuid,text,text,date,text,integer,jsonb)', 'execute'),
  'interna negada a visitante e logado');
select pg_temp.confere(has_function_privilege('anon', 'public.criar_pedido_natal_publico(text,text,text,text,date,text,integer,jsonb,text)', 'execute')
  and has_function_privilege('authenticated', 'public.criar_pedido_natal_publico(text,text,text,text,date,text,integer,jsonb,text)', 'execute'),
  'pública liberada');
select pg_temp.confere((select bool_and(p.prosecdef and array_to_string(p.proconfig, ',') like '%search_path=public%') and count(*) = 2
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('criar_pedido_natal', 'criar_pedido_natal_publico')),
  'security definer com search_path fixo');
select pg_temp.como('visitante');
select pg_temp.confere(pg_temp.falha($c$select pg_temp.natal((select minimo from d), '12:00')$c$, '42501'), 'visitante não chama a interna');
select pg_temp.dono();

select 'natal_pedido: ok';
rollback;
