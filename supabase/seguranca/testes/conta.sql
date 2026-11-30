\i apoio

-- usuários logados A e B (sem papel), com um registro de cada coisa
insert into public.categorias (id, nome, slug) values ('20000000-0000-4000-8000-000000000001', 'T', 't-conta');
insert into public.produtos (id, categoria_id, nome, preco) values ('20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'Item T', 10);
insert into public.adicionais (id, nome, preco) values ('20000000-0000-4000-8000-000000000003', 'Extra T', 1);
insert into auth.users (id, email) values ('20000000-0000-4000-9000-00000000000a', 'a@exemplo.test'), ('20000000-0000-4000-9000-00000000000b', 'b@exemplo.test');

create temp table quem (letra text, usuario uuid, cliente uuid, celular text) on commit drop;
insert into quem values ('a', '20000000-0000-4000-9000-00000000000a', '20000000-0000-4000-8000-0000000000aa', '11944440001'),
                        ('b', '20000000-0000-4000-9000-00000000000b', '20000000-0000-4000-8000-0000000000bb', '11944440002');

do $$
declare q record; pedido uuid; item uuid; conversa uuid; cupom uuid;
begin
  for q in select * from quem loop
    insert into public.clientes (id, celular, nome, auth_user_id) values (q.cliente, q.celular, 'Cliente ' || q.letra, q.usuario);
    insert into public.cliente_enderecos (cliente_id, cep, rua, numero, bairro, cidade, uf) values (q.cliente, '00000000', 'R', '1', 'B', 'C', 'SP');
    insert into public.pedidos (origem, identificador, cliente_id, cliente_nome) values ('delivery', 'DELIVERY', q.cliente, 'X') returning id into pedido;
    insert into public.pedido_itens (pedido_id, produto_id, quantidade, preco_unitario) values (pedido, '20000000-0000-4000-8000-000000000002', 1, 10) returning id into item;
    insert into public.pedido_item_adicionais (pedido_item_id, adicional_id, preco_aplicado) values (item, '20000000-0000-4000-8000-000000000003', 1);
    insert into public.pedido_item_combo_escolhas (pedido_item_id, nome_grupo, nome_produto, delta_preco, grupo_id, produto_escolhido_id)
      select item, 'G', 'P', 0, null, null;
    insert into public.cupons (codigo, tipo, valor, cliente_id) values ('CUPOM-' || q.letra, 'fixo', 1, q.cliente) returning id into cupom;
    insert into public.pedido_cupons (pedido_id, cupom_id, desconto) values (pedido, cupom, 1);
    insert into public.cliente_pontos (cliente_id, saldo) values (q.cliente, 10);
    insert into public.pontos_extrato (cliente_id, pontos, tipo) values (q.cliente, 10, 'credito');
    insert into public.conversas (cliente_id) values (q.cliente) returning id into conversa;
    insert into public.mensagens (conversa_id, autor, corpo) values (conversa, 'cliente', 'oi');
  end loop;
end $$;

-- 1) registrar cliente do pedido: função INTERNA (devolve o id do cadastro, que o site nunca pode receber)
select pg_temp.como('visitante');
select pg_temp.confere(pg_temp.falha($c$select public.registrar_cliente_pedido('X', '11944440001')$c$, '42501'), 'visitante não obtém id pelo celular');
select pg_temp.como('20000000-0000-4000-9000-00000000000a');
select pg_temp.confere(pg_temp.falha($c$select public.registrar_cliente_pedido('X', '11944440002')$c$, '42501'), 'logado não obtém id pelo celular');
select pg_temp.dono();
do $$
declare novo uuid; repetido uuid;
begin
  novo := public.registrar_cliente_pedido('  Davi Novo ', '11944440099', ' davi@exemplo.test ');
  perform pg_temp.confere(novo is not null, 'cria cadastro');
  repetido := public.registrar_cliente_pedido('Outro Nome', '11944440001', 'invasor@exemplo.test');
  perform pg_temp.confere(repetido = '20000000-0000-4000-8000-0000000000aa', 'celular existente devolve o id');
  perform pg_temp.confere(public.registrar_cliente_pedido('Davi', '11944440099') = novo, 'sem e-mail também funciona');
  perform pg_temp.confere(pg_temp.falha($c$select public.registrar_cliente_pedido('X', '123')$c$, '22023'), 'celular curto');
  perform pg_temp.confere(pg_temp.falha($c$select public.registrar_cliente_pedido('X', '119444400ab')$c$, '22023'), 'celular com letra');
  perform pg_temp.confere(pg_temp.falha($c$select public.registrar_cliente_pedido('   ', '11944440098')$c$, '22023'), 'nome vazio');
  perform pg_temp.confere(pg_temp.falha($c$select public.registrar_cliente_pedido(repeat('n', 81), '11944440098')$c$, '22023'), 'nome longo');
  perform pg_temp.confere(pg_temp.falha($c$select public.registrar_cliente_pedido('X', '11944440098', repeat('e', 121))$c$, '22023'), 'e-mail longo');
  perform pg_temp.confere(pg_temp.falha($c$select public.registrar_cliente_pedido(null, null)$c$, '22023'), 'nulos');
end $$;

select pg_temp.como('visitante');
do $$
begin
  -- 2) vínculo e celular protegidos contra visitante
  perform pg_temp.confere(pg_temp.falha($c$update public.clientes set auth_user_id = '20000000-0000-4000-9000-00000000000b' where id = '20000000-0000-4000-8000-0000000000aa'$c$, '42501'), 'visitante não troca vínculo');
  perform pg_temp.confere(pg_temp.falha($c$update public.clientes set celular = '11944440077' where id = '20000000-0000-4000-8000-0000000000aa'$c$, '42501'), 'visitante não troca celular');
  perform pg_temp.confere(pg_temp.falha($c$insert into public.clientes (celular, nome, auth_user_id) values ('11944440076', 'X', '20000000-0000-4000-9000-00000000000b')$c$, '42501'), 'visitante não cria já vinculado');
  -- o site atual continua funcionando: atualiza nome mantendo o mesmo celular
  update public.clientes set nome = 'Cliente a', celular = '11944440001' where id = '20000000-0000-4000-8000-0000000000aa';
end $$;

select pg_temp.dono();
select pg_temp.confere((select nome = 'Cliente a' and email is null from public.clientes where celular = '11944440001'), 'registrar não alterou o cadastro existente');
select pg_temp.confere((select nome = 'Davi Novo' and email = 'davi@exemplo.test' and auth_user_id is null from public.clientes where celular = '11944440099'), 'cadastro novo limpo e sem vínculo');

-- 3) simula o fechamento (só dentro desta transação): sem as regras abertas, sobra dono e admin
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies
            where schemaname = 'public' and coalesce(qual, with_check) = 'true'
              and tablename in ('clientes','cliente_enderecos','pedidos','pedido_itens','pedido_item_adicionais','pedido_item_combo_escolhas',
                                'pedido_cupons','cupons','conversas','mensagens','cliente_pontos','pontos_extrato')
  loop execute format('drop policy %I on public.%I', r.policyname, r.tablename); end loop;
end $$;

create temp table tabelas (nome text) on commit drop;
insert into tabelas values ('clientes'),('cliente_enderecos'),('pedidos'),('pedido_itens'),('pedido_item_adicionais'),
  ('pedido_item_combo_escolhas'),('pedido_cupons'),('cupons'),('conversas'),('mensagens'),('cliente_pontos'),('pontos_extrato');
-- quantas linhas de teste existem em cada tabela, para comparar com o que cada papel enxerga
create temp table total (nome text, n bigint) on commit drop;
do $$ declare t record; n bigint;
begin for t in select nome from tabelas loop execute format('select count(*) from public.%I', t.nome) into n; insert into total values (t.nome, n); end loop; end $$;
grant select on tabelas, total, quem to anon, authenticated;

select pg_temp.como('20000000-0000-4000-9000-00000000000a');
do $$
declare t record; n bigint;
begin
  for t in select nome from tabelas loop
    execute format('select count(*) from public.%I', t.nome) into n;
    perform pg_temp.confere(n = 1, 'logado A vê exatamente o seu em ' || t.nome || ' (viu ' || n || ')');
  end loop;
  perform pg_temp.confere((select nome from public.clientes) = 'Cliente a', 'e é o cadastro de A');
  update public.clientes set nome = 'A editado';
  update public.clientes set nome = 'invadido' where id = '20000000-0000-4000-8000-0000000000bb';
  update public.cliente_enderecos set rua = 'Nova';
  perform pg_temp.confere(pg_temp.falha($c$insert into public.cliente_enderecos (cliente_id, cep, rua, numero, bairro, cidade, uf) values ('20000000-0000-4000-8000-0000000000bb','0','R','1','B','C','SP')$c$, '42501'), 'A não cria endereço para B');
  perform pg_temp.confere(pg_temp.falha($c$update public.clientes set auth_user_id = '20000000-0000-4000-9000-00000000000b'$c$, '42501'), 'logado não muda o vínculo');
  perform pg_temp.confere(pg_temp.falha($c$update public.clientes set celular = '11944440055'$c$, '42501'), 'logado não troca o celular');
  update public.pedidos set status = 'entregue';
  update public.cliente_pontos set saldo = 999;
end $$;

select pg_temp.dono();
select pg_temp.confere((select nome from public.clientes where id = '20000000-0000-4000-8000-0000000000bb') = 'Cliente b', 'B intacto');
select pg_temp.confere(not exists (select 1 from public.pedidos where status = 'entregue' and cliente_id in (select cliente from quem)), 'logado não altera pedido');
select pg_temp.confere(not exists (select 1 from public.cliente_pontos where saldo = 999), 'logado não altera pontos');

select pg_temp.como('visitante');
do $$
declare t record; n bigint;
begin
  for t in select nome from tabelas loop
    execute format('select count(*) from public.%I', t.nome) into n;
    perform pg_temp.confere(n = 0, 'sem as regras abertas, visitante não vê ' || t.nome);
  end loop;
  perform pg_temp.confere(pg_temp.falha('select public.meus_cliente_ids()', '42501'), 'visitante não executa meus_cliente_ids');
end $$;

select pg_temp.como('admin');
do $$
declare t record; n bigint;
begin
  for t in select * from total loop
    execute format('select count(*) from public.%I', t.nome) into n;
    perform pg_temp.confere(n = t.n, 'admin continua vendo tudo em ' || t.nome || ' (' || n || ' de ' || t.n || ')');
  end loop;
  update public.clientes set celular = '11944440066' where id = '20000000-0000-4000-8000-0000000000bb';
  insert into public.mensagens (conversa_id, autor, corpo) select id, 'admin', 'resposta' from public.conversas where cliente_id = '20000000-0000-4000-8000-0000000000bb';
  update public.conversas set status = 'fechada' where cliente_id = '20000000-0000-4000-8000-0000000000bb';
end $$;

select pg_temp.dono();
select 'conta: ok';
rollback;
