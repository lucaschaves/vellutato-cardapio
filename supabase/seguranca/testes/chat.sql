\i apoio

insert into public.clientes (id, celular, nome) values
  ('30000000-0000-4000-8000-0000000000aa', '11933330001', 'Eva'), ('30000000-0000-4000-8000-0000000000bb', '11933330002', 'Fabio');
insert into public.pedidos (id, origem, identificador, cliente_id, cliente_nome) values
  ('30000000-0000-4000-8000-0000000000b1', 'delivery', 'DELIVERY', '30000000-0000-4000-8000-0000000000aa', 'Eva'),
  ('30000000-0000-4000-8000-0000000000b2', 'delivery', 'DELIVERY', '30000000-0000-4000-8000-0000000000bb', 'Fabio'),
  ('30000000-0000-4000-8000-0000000000b3', 'balcao', 'Balcão', null, 'Sem cadastro');
create temp table c (nome text primary key, id uuid) on commit drop;
grant select, insert on c to anon;

select pg_temp.como('visitante');
do $$
declare um uuid; dois uuid; outro uuid;
begin
  um := public.abrir_conversa_publica('30000000-0000-4000-8000-0000000000b1');
  dois := public.abrir_conversa_publica('30000000-0000-4000-8000-0000000000b1');
  perform pg_temp.confere(um is not null and dois is not null and um <> dois, 'abrir duas vezes gera dois ids');
  insert into c values ('um', um), ('dois', dois);
  perform pg_temp.confere(pg_temp.falha('select public.abrir_conversa_publica(gen_random_uuid())', 'P0002'), 'pedido inventado');
  perform pg_temp.confere(pg_temp.falha('select public.abrir_conversa_publica(null)', 'P0002'), 'sem pedido não há chat');
  perform pg_temp.confere(pg_temp.falha($c$select public.abrir_conversa_publica('30000000-0000-4000-8000-0000000000b3')$c$, 'P0002'), 'pedido sem cadastro');
  perform pg_temp.confere(pg_temp.falha($c$select public.abrir_conversa_publica('30000000-0000-4000-8000-0000000000aa')$c$, 'P0002'), 'id de cadastro não abre conversa');
  for i in 3..5 loop perform public.abrir_conversa_publica('30000000-0000-4000-8000-0000000000b1'); end loop;
  perform pg_temp.confere(pg_temp.falha($c$select public.abrir_conversa_publica('30000000-0000-4000-8000-0000000000b1')$c$, '54000'), '6ª conversa do pedido na hora é negada');
  outro := public.abrir_conversa_publica('30000000-0000-4000-8000-0000000000b2');
  perform pg_temp.confere(outro is not null, 'o limite é por pedido');
end $$;
select pg_temp.dono();
select pg_temp.confere((select cliente_id = '30000000-0000-4000-8000-0000000000aa' and pedido_id = '30000000-0000-4000-8000-0000000000b1' and status = 'aberta'
  from public.conversas where id = (select id from c where nome = 'um')), 'o cadastro vem do pedido');
update public.conversas set criado_em = now() - interval '61 minutes' where pedido_id = '30000000-0000-4000-8000-0000000000b1';
select pg_temp.como('visitante');
select pg_temp.confere(public.abrir_conversa_publica('30000000-0000-4000-8000-0000000000b1') is not null, 'depois de uma hora volta a abrir');

select pg_temp.como('visitante');
do $$
declare um uuid := (select id from c where nome = 'um'); r jsonb; msg uuid;
begin
  perform pg_temp.confere(public.listar_mensagens_publicas(um) = '[]'::jsonb, 'conversa vazia');
  msg := public.enviar_mensagem_publica(um, '  primeira  ');
  perform pg_temp.confere(msg is not null, 'envia');
  r := public.listar_mensagens_publicas(um);
  perform pg_temp.confere((select array_agg(k order by k) from jsonb_object_keys(r -> 0) k)
    = array['autor','conversa_id','corpo','criado_em','id','lida_admin','lida_cliente'], 'chaves da mensagem');
  perform pg_temp.confere(r -> 0 ->> 'autor' = 'cliente' and r -> 0 ->> 'corpo' = 'primeira', 'autor é sempre cliente, texto aparado');
  perform pg_temp.confere(public.listar_mensagens_publicas(gen_random_uuid()) = '[]'::jsonb, 'conversa inventada: lista vazia');
  perform pg_temp.confere(public.listar_mensagens_publicas(null) = '[]'::jsonb, 'conversa nula: lista vazia');
  perform pg_temp.confere(public.resumo_conversa_publica(gen_random_uuid()) is null, 'resumo de inventada: nulo');
  perform pg_temp.confere(pg_temp.falha(format('select public.enviar_mensagem_publica(%L, %L)', um, '   '), '22023'), 'texto vazio');
  perform pg_temp.confere(pg_temp.falha(format('select public.enviar_mensagem_publica(%L, repeat(%L, 1001))', um, 'a'), '22023'), '1001 letras');
  perform pg_temp.confere(pg_temp.falha(format('select public.enviar_mensagem_publica(%L, null)', um), '22023'), 'texto nulo');
  perform pg_temp.confere(pg_temp.falha('select public.enviar_mensagem_publica(gen_random_uuid(), ''oi'')', 'P0002'), 'conversa inventada não recebe');
  perform public.enviar_mensagem_publica((select id from c where nome = 'dois'), repeat('a', 1000));
  -- limite: 20 por minuto por conversa (já há 1)
  for i in 2..20 loop perform public.enviar_mensagem_publica(um, 'msg ' || i); end loop;
  perform pg_temp.confere(pg_temp.falha(format('select public.enviar_mensagem_publica(%L, %L)', um, 'a 21a'), '54000'), '21ª no minuto é negada');
end $$;

select pg_temp.dono();
select pg_temp.confere((select ultimo_mensagem_em is not null and nao_lidas_admin_count = 20 from public.conversas where id = (select id from c where nome = 'um')), 'a loja vê as não lidas');
-- envelhece as mensagens do cliente, cria 110 antigas da loja e duas respostas novas
update public.mensagens set criado_em = now() - interval '2 hours' where conversa_id = (select id from c where nome = 'um');
insert into public.mensagens (conversa_id, autor, corpo, criado_em)
  select (select id from c where nome = 'um'), 'admin', 'antiga ' || n, now() - interval '1 hour' + make_interval(secs => n) from generate_series(1, 110) n;

select pg_temp.como('visitante');
do $$
declare um uuid := (select id from c where nome = 'um'); r jsonb; resumo jsonb;
begin
  perform pg_temp.confere(public.enviar_mensagem_publica(um, 'depois de um minuto') is not null, 'o limite é por minuto');
  r := public.listar_mensagens_publicas(um);
  perform pg_temp.confere(jsonb_array_length(r) = 100, 'no máximo 100');
  perform pg_temp.confere(r -> 99 ->> 'corpo' = 'depois de um minuto' and r -> 0 ->> 'corpo' <> 'primeira', 'sem ponto de partida: as 100 mais novas, em ordem');
  r := public.listar_mensagens_publicas(um, now() - interval '1 hour');
  perform pg_temp.confere(jsonb_array_length(r) = 100 and r -> 0 ->> 'corpo' = 'antiga 1', 'com ponto de partida: as 100 seguintes');
  perform pg_temp.confere(public.listar_mensagens_publicas(um, now() + interval '1 minute') = '[]'::jsonb, 'nada depois de agora');
  resumo := public.resumo_conversa_publica(um);
  perform pg_temp.confere((select array_agg(k order by k) from jsonb_object_keys(resumo) k) = array['nao_lidas_cliente','pedido_id','status'], 'chaves do resumo');
  perform pg_temp.confere((resumo ->> 'nao_lidas_cliente')::int = 110 and resumo ->> 'status' = 'aberta', 'conta as não lidas do cliente');
  perform public.marcar_conversa_lida_cliente(um);
  perform pg_temp.confere((public.resumo_conversa_publica(um) ->> 'nao_lidas_cliente')::int = 0, 'marcar como lida continua público');
end $$;

select pg_temp.dono();
update public.conversas set status = 'fechada' where id = (select id from c where nome = 'um');
select pg_temp.como('visitante');
select pg_temp.confere(pg_temp.falha(format('select public.enviar_mensagem_publica(%L, %L)', (select id from c where nome = 'um'), 'oi'), 'P0002'), 'conversa fechada não recebe');

select pg_temp.dono();
select 'chat: ok';
rollback;
