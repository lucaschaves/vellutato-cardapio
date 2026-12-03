\i apoio
insert into public.clientes (id, nome, celular, cpf, email) values
  ('00000000-0000-4000-9000-0000000000e1', 'Ana Paga', '11911110001', '', 'ana@example.com'),
  ('00000000-0000-4000-9000-0000000000e2', 'Bia SemPago', '11911110002', '52998224725', null),
  ('00000000-0000-4000-9000-0000000000e3', 'Cid DoisCpf', '11911110003', null, null);
insert into public.pedidos (cliente_id, cliente_nome, identificador, origem, status, status_pagamento, total, valor_total, cpf_nota) values
  ('00000000-0000-4000-9000-0000000000e1', 'Ana', 'T', 'delivery', 'entregue', 'pago', 10, 10, '529.982.247-25'),
  ('00000000-0000-4000-9000-0000000000e2', 'Bia', 'T', 'delivery', 'aguardando_pagamento', 'aguardando', 10, 10, '52998224725'),
  ('00000000-0000-4000-9000-0000000000e3', 'Cid', 'T', 'delivery', 'entregue', 'pago', 10, 10, '52998224725'),
  ('00000000-0000-4000-9000-0000000000e3', 'Cid', 'T', 'delivery', 'entregue', 'pago', 10, 10, '11144477735');
delete from public.acesso_tentativas;

select pg_temp.como('visitante');
select pg_temp.confere((public.entrar_celular_cpf('(11) 91111-0001', '529.982.247-25') ->> 'ok')::boolean, 'entra com CPF de pedido pago');
select pg_temp.confere(public.entrar_celular_cpf('11911110001', '52998224725') ->> 'nome' = 'Ana Paga', 'devolve o nome');
select pg_temp.confere(jsonb_array_length(public.entrar_celular_cpf('11911110001', '52998224725') -> 'pedidos') = 1, 'devolve os pedidos');
select pg_temp.confere(not public.entrar_celular_cpf('11911110001', '52998224725') ? 'endereco', 'sem endereço');
select pg_temp.confere(not (public.entrar_celular_cpf('11911110002', '52998224725') ->> 'ok')::boolean, 'CPF só no cadastro, sem pedido pago, não entra');
select pg_temp.confere(not (public.entrar_celular_cpf('11911110003', '52998224725') ->> 'ok')::boolean, 'dois CPFs pagos: ninguém entra');
select pg_temp.confere(public.entrar_celular_cpf('11900000000', '52998224725') = public.entrar_celular_cpf('11911110001', '11144477735'), 'mesma resposta para celular inexistente e CPF errado');
-- limite: depois de 5 erros no mesmo celular, nem o CPF certo entra
select public.entrar_celular_cpf('11911110001', '11144477735') from generate_series(1, 5);
select pg_temp.confere(not (public.entrar_celular_cpf('11911110001', '52998224725') ->> 'ok')::boolean, 'bloqueia depois de 5 erros');
select pg_temp.confere(pg_temp.falha('select * from public.acesso_tentativas', '42501'), 'visitante não lê as tentativas');
select pg_temp.dono();
select 'entrada_cpf: ok';
rollback;
