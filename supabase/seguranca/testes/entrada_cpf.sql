\i apoio
-- Rodar com o fechamento aplicado (30-fechar.sql): sem ele as regras antigas, abertas, deixam ver tudo.
insert into auth.users (id, email) values
  ('00000000-0000-4000-9000-0000000000a1', 'acesso-a1@acesso.invalid'),
  ('00000000-0000-4000-9000-0000000000a2', 'outro@x.invalid');
insert into auth.users (id, email, raw_app_meta_data) values
  ('00000000-0000-4000-9000-0000000000ad', 'chefe@x.invalid', '{"role":"admin"}');
insert into public.clientes (id, nome, celular, cpf, email) values
  ('00000000-0000-4000-9000-0000000000e1', 'Ana Paga', '11911110001', '', 'ana@example.com'),
  ('00000000-0000-4000-9000-0000000000e2', 'Bia SemPago', '11911110002', '52998224725', null),
  ('00000000-0000-4000-9000-0000000000e3', 'Cid DoisCpf', '11911110003', null, null);
insert into public.pedidos (cliente_id, cliente_nome, identificador, origem, status, status_pagamento, total, valor_total, cpf_nota) values
  ('00000000-0000-4000-9000-0000000000e1', 'Ana', 'T', 'delivery', 'entregue', 'pago', 10, 10, '529.982.247-25'),
  ('00000000-0000-4000-9000-0000000000e2', 'Bia', 'T', 'delivery', 'aguardando_pagamento', 'aguardando', 10, 10, '52998224725'),
  ('00000000-0000-4000-9000-0000000000e3', 'Cid', 'T', 'delivery', 'entregue', 'pago', 10, 10, '52998224725'),
  ('00000000-0000-4000-9000-0000000000e3', 'Cid', 'T', 'delivery', 'entregue', 'pago', 10, 10, '11144477735');
insert into public.cliente_pontos (cliente_id, saldo) values ('00000000-0000-4000-9000-0000000000e1', 12)
  on conflict (cliente_id) do update set saldo = 12;
delete from public.acesso_tentativas;

-- conferência (servidor)
select pg_temp.confere(public.acesso_conferir('(11) 91111-0001', '529.982.247-25') = '00000000-0000-4000-9000-0000000000e1', 'CPF de pedido pago entra');
select pg_temp.confere(public.acesso_conferir('11911110002', '52998224725') is null, 'CPF só no cadastro não entra');
select pg_temp.confere(public.acesso_conferir('11911110003', '52998224725') is null, 'dois CPFs pagos: ninguém entra');
select pg_temp.confere(public.acesso_conferir('11911110001', '11144477735') is null, 'CPF errado');
select public.acesso_conferir('11911110001', '11144477735') from generate_series(1, 5);
select pg_temp.confere(public.acesso_conferir('11911110001', '52998224725') is null, 'bloqueia depois de 5 erros');
select pg_temp.confere(pg_temp.falha($c$ select public.acesso_vincular('00000000-0000-4000-9000-0000000000ad', '00000000-0000-4000-9000-0000000000e1') $c$, '42501'), 'conta admin não vincula');
select public.acesso_vincular('00000000-0000-4000-9000-0000000000a1', '00000000-0000-4000-9000-0000000000e1');

-- visitante não alcança nada disso
select pg_temp.como('visitante');
select pg_temp.confere(pg_temp.falha($c$ select public.acesso_conferir('11911110001', '52998224725') $c$, '42501'), 'visitante não confere');
select pg_temp.confere(pg_temp.falha($c$ select public.acesso_vincular('00000000-0000-4000-9000-0000000000a2', '00000000-0000-4000-9000-0000000000e1') $c$, '42501'), 'visitante não vincula');

-- logado pelo acesso: só o próprio cadastro, com endereço editável e pontos
select pg_temp.dono();
select pg_temp.como('00000000-0000-4000-9000-0000000000a1');
select pg_temp.confere(pg_temp.falha('select * from public.acesso_vinculos', '42501'), 'logado não lê vínculos');
select pg_temp.confere(pg_temp.falha($c$ select public.acesso_vincular('00000000-0000-4000-9000-0000000000a1', '00000000-0000-4000-9000-0000000000e2') $c$, '42501'), 'logado não se vincula a outro');
select pg_temp.confere((select count(*) = 1 and min(nome) = 'Ana Paga' from public.clientes), 'vê só o próprio cadastro');
select pg_temp.confere((select saldo = 12 from public.cliente_pontos), 'vê os pontos');
select pg_temp.confere((select count(*) = 1 from public.pedidos), 'vê só os próprios pedidos');
insert into public.cliente_enderecos (cliente_id, cep, rua, numero, bairro, cidade, uf)
  values ('00000000-0000-4000-9000-0000000000e1', '13000000', 'Rua A', '1', 'Centro', 'Campinas', 'SP');
update public.cliente_enderecos set numero = '2';
select pg_temp.confere((select numero = '2' from public.cliente_enderecos), 'edita o endereço');
select pg_temp.confere(pg_temp.falha($c$ insert into public.cliente_enderecos (cliente_id, cep, rua, numero, bairro, cidade, uf)
  values ('00000000-0000-4000-9000-0000000000e2', '13000000', 'Rua B', '1', 'Centro', 'Campinas', 'SP') $c$, '42501'), 'não grava endereço de outro');
select pg_temp.confere(pg_temp.falha($c$ update public.clientes set celular = '11999999999' $c$, '42501'), 'não troca o celular');

-- outro usuário logado não vê nada
select pg_temp.dono();
select pg_temp.como('00000000-0000-4000-9000-0000000000a2');
select pg_temp.confere((select count(*) = 0 from public.clientes), 'outro logado não vê cadastros');
select pg_temp.dono();
select pg_temp.confere(to_regprocedure('public.entrar_celular_cpf(text,text)') is null, 'acesso público antigo removido');
select 'entrada_cpf: ok';
rollback;
