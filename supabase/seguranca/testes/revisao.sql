\i apoio
-- Pontos levantados pela revisão independente.

-- índices que as funções públicas e as regras de dono usam
do $$
declare alvo record;
begin
  for alvo in select * from (values ('pedido_itens', 'pedido_id'), ('pedido_item_adicionais', 'pedido_item_id'), ('pedidos', 'cliente_id')) v (tabela, coluna) loop
    perform pg_temp.confere(exists (
      select 1 from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
       where i.indrelid = format('public.%I', alvo.tabela)::regclass and a.attname = alvo.coluna and i.indpred is null),
      'falta índice em ' || alvo.tabela || '(' || alvo.coluna || ')');
  end loop;
end $$;

-- a conferência de administrador é avaliada uma vez por consulta, não por linha
select pg_temp.confere(
  (select count(*) = 7 and bool_and(qual ~* 'select eh_admin' and with_check ~* 'select eh_admin') from pg_policies where policyname = 'etapa2_admin'),
  'regras etapa2_admin usam (select eh_admin())');

-- quem executa o quê, e funções com poderes elevados com search_path fixo
do $$
declare f record;
begin
  for f in select * from (values
    ('montar_pedido_publico(public.pedidos)', false, false), ('etapa2_proteger_vinculo()', false, false), ('meus_cliente_ids()', false, true),
    ('obter_pedido_publico(uuid)', true, true), ('listar_pedidos_publicos(uuid[])', true, true), ('cupom_retorno_do_pedido(uuid)', true, true),
    ('registrar_cliente_pedido(text,text,text)', false, false), ('abrir_conversa_publica(uuid)', true, true),
    ('listar_mensagens_publicas(uuid,timestamptz)', true, true), ('enviar_mensagem_publica(uuid,text)', true, true),
    ('resumo_conversa_publica(uuid)', true, true)) v (nome, visitante, logado)
  loop
    perform pg_temp.confere(has_function_privilege('anon', 'public.' || f.nome, 'execute') = f.visitante, 'visitante: ' || f.nome);
    perform pg_temp.confere(has_function_privilege('authenticated', 'public.' || f.nome, 'execute') = f.logado, 'logado: ' || f.nome);
    perform pg_temp.confere((select not prosecdef or array_to_string(proconfig, ',') like '%search_path=public%'
      from pg_proc where oid = ('public.' || f.nome)::regprocedure), 'search_path fixo: ' || f.nome);
  end loop;
end $$;

-- totais e marca de teste: só o banco (funções internas) e a loja mudam
insert into auth.users (id, email) values ('40000000-0000-4000-9000-00000000000a', 'r@exemplo.test');
insert into public.clientes (id, celular, nome, auth_user_id)
  values ('40000000-0000-4000-8000-0000000000aa', '11911110001', 'Rui', '40000000-0000-4000-9000-00000000000a');
-- imita atualizar_stats_cliente_pedido: função com poderes elevados chamada durante o pedido de um visitante
create function public.zz_teste_stats() returns void language sql security definer set search_path = public as $$
  update public.clientes set total_pedidos = total_pedidos + 1, valor_gasto = valor_gasto + 10, ultimo_pedido = now()
   where id = '40000000-0000-4000-8000-0000000000aa' $$;
grant execute on function public.zz_teste_stats() to anon, authenticated;

select pg_temp.como('visitante');
select public.zz_teste_stats();
select pg_temp.como('40000000-0000-4000-9000-00000000000a');
select public.zz_teste_stats();
do $$
declare coluna text;
begin
  foreach coluna in array array['total_pedidos = 999', 'valor_gasto = 999', 'ultimo_pedido = now() + interval ''1 day''', 'eh_teste = true'] loop
    perform pg_temp.confere(pg_temp.falha('update public.clientes set ' || coluna, '42501'), 'dono não altera ' || coluna);
  end loop;
end $$;
select pg_temp.como('visitante');
select pg_temp.confere(pg_temp.falha($c$update public.clientes set total_pedidos = 999 where id = '40000000-0000-4000-8000-0000000000aa'$c$, '42501'), 'visitante não altera totais');
select pg_temp.confere(pg_temp.falha($c$insert into public.clientes (celular, nome, valor_gasto) values ('11911110009', 'X', 999)$c$, '42501'), 'visitante não cria com totais');
select pg_temp.como('admin');
update public.clientes set eh_teste = true where id = '40000000-0000-4000-8000-0000000000aa';
select pg_temp.dono();
select pg_temp.confere((select total_pedidos = 2 and valor_gasto = 20 and eh_teste from public.clientes where id = '40000000-0000-4000-8000-0000000000aa'), 'funções internas e loja continuam alterando');

select 'revisão: ok';
rollback;
