\i apoio
-- Cupom de retorno vale pelo código (ao portador), com código longo. Outro cupom exclusivo exige o login do dono.
insert into public.clientes (id, celular, nome) values ('70000000-0000-4000-8000-0000000000aa', '11977770001', 'Mara Dona');
insert into auth.users (id, email) values ('70000000-0000-4000-9000-00000000000a', 'm@exemplo.test');
insert into public.clientes (id, celular, nome, auth_user_id) values ('70000000-0000-4000-8000-0000000000bb', '11977770002', 'Nilo Logado', '70000000-0000-4000-9000-00000000000a');

-- o gatilho de entrega gera o código novo
insert into public.pedidos (id, origem, identificador, cliente_id, cliente_nome, status)
  values ('70000000-0000-4000-8000-0000000000b1', 'delivery', 'DELIVERY', '70000000-0000-4000-8000-0000000000aa', 'Mara', 'pronto');
update public.pedidos set status = 'entregue' where id = '70000000-0000-4000-8000-0000000000b1';
select pg_temp.confere((select codigo ~ '^VOLTA[0-9A-F]{10}$' and length(codigo) = 15 and limite_uso = 1
    and cliente_id = '70000000-0000-4000-8000-0000000000aa' from public.cupons where pedido_origem_id = '70000000-0000-4000-8000-0000000000b1'),
  'código longo, que cabe no campo do site (15), uso único, e o dono continua registrado');

insert into public.cupons (codigo, tipo, valor, ativo, limite_uso, limite_por_cliente, cliente_id, pedido_origem_id) values
  ('VOLTAABC123', 'fixo', 2, true, 1, 1, '70000000-0000-4000-8000-0000000000aa', '70000000-0000-4000-8000-0000000000b1');
insert into public.cupons (codigo, tipo, valor, ativo, limite_uso, cliente_id) values
  ('EXCLUSIVO-M', 'fixo', 2, true, null, '70000000-0000-4000-8000-0000000000aa'),
  ('EXCLUSIVO-N', 'fixo', 2, true, null, '70000000-0000-4000-8000-0000000000bb'),
  ('VOLTA0123456789', 'fixo', 2, true, 1, '70000000-0000-4000-8000-0000000000aa'); -- formato longo, mas não nasceu de pedido

create temp table nomes on commit drop as
  select codigo from public.cupons where pedido_origem_id = '70000000-0000-4000-8000-0000000000b1' and length(codigo) = 15;
grant select on nomes to anon, authenticated;

select pg_temp.como('visitante');
do $$
declare novo text := (select codigo from nomes); base jsonb; celular text;
begin
  base := public.validar_cupom_publico(novo, 100);
  perform pg_temp.confere((base ->> 'ok')::boolean, 'retorno vale sem telefone');
  foreach celular in array array['11977770001', '11977770002', '11900009999'] loop
    perform pg_temp.confere(public.validar_cupom_publico(novo, 100, celular) = base, 'a resposta não depende do telefone: ' || celular);
  end loop;
  -- antes do fechamento o site atual ainda chama a função antiga; depois ela é negada (testes/fechado.sql)
  -- a condição é o estado do banco, não a permissão: se alguém a retirar por engano antes da hora, o teste falha
  if to_regnamespace('fechamento_backup') is null then
    perform pg_temp.confere((public.validar_cupom(novo, 100) ->> 'ok')::boolean, 'a função atual também aceita pelo código');
  end if;
  perform pg_temp.confere(base::text not like '%70000000-0000-4000-8000-0000000000aa%', 'sem id do dono');

  -- exclusivos que não são ao portador: para visitante, a MESMA resposta com o telefone certo ou errado
  foreach celular in array array['VOLTAABC123', 'EXCLUSIVO-M', 'VOLTA0123456789'] loop
    base := public.validar_cupom_publico(celular, 100, '11977770001');
    perform pg_temp.confere(not (base ->> 'ok')::boolean and base = public.validar_cupom_publico(celular, 100, '11900009999')
      and base = public.validar_cupom_publico(celular, 100), 'sem sim/não pelo telefone: ' || celular);
  end loop;
  perform pg_temp.confere(pg_temp.falha('select public.validar_cupom_regra(''EXCLUSIVO-M'', 100, null)', '42501'), 'regra interna negada');
end $$;

select pg_temp.como('70000000-0000-4000-9000-00000000000a');
select pg_temp.confere((public.validar_cupom_publico('EXCLUSIVO-N', 100) ->> 'ok')::boolean, 'dono logado usa o seu exclusivo');
select pg_temp.confere(not (public.validar_cupom_publico('EXCLUSIVO-M', 100, '11977770001') ->> 'ok')::boolean, 'logado não usa o de outro, mesmo com o telefone');

select pg_temp.dono();
update public.cupons set usos = 1 where codigo = (select codigo from nomes);
select pg_temp.como('visitante');
select pg_temp.confere(not (public.validar_cupom_publico((select codigo from nomes), 100) ->> 'ok')::boolean, 'uso único');

select pg_temp.dono();
select 'cupons: ok';
rollback;
