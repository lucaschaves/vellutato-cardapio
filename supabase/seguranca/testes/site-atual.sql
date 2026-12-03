\i apoio
-- Depois do passo "somar", o que o site ATUAL faz sem login continua funcionando (as regras abertas ficam até o fechamento).

select pg_temp.como('visitante');
do $$
declare cli uuid; conversa uuid; n int;
begin
  insert into public.clientes (nome, celular, auth_user_id) values ('Guest', '11922220001', null) returning id into cli;
  update public.clientes set nome = 'Guest 2', email = 'g@exemplo.test', celular = '11922220001' where id = cli;
  perform pg_temp.confere((select nome from public.clientes where celular = '11922220001') = 'Guest 2', 'checkout atual lê e atualiza o cadastro');
  insert into public.cliente_enderecos (cliente_id, cep, rua, numero, bairro, cidade, uf) values (cli, '0', 'R', '1', 'B', 'C', 'SP');
  update public.cliente_enderecos set padrao = true where cliente_id = cli;
  delete from public.cliente_enderecos where cliente_id = cli;
  insert into public.conversas (cliente_id, status) values (cli, 'aberta') returning id into conversa;
  insert into public.mensagens (conversa_id, autor, corpo) values (conversa, 'cliente', 'oi');
  update public.conversas set ultimo_mensagem_em = now() where id = conversa;
  select count(*) into n from public.mensagens where conversa_id = conversa;
  perform pg_temp.confere(n = 1, 'chat atual funciona');
  perform count(*) from public.pedidos;
  perform count(*) from public.cupons;
  perform count(*) from public.cliente_pontos;
  perform count(*) from public.pedido_cupons;
end $$;

-- DECISÃO REGISTRADA: o vínculo de conta feito pelo site atual (login Google/SMS) deixa de funcionar já neste passo,
-- porque permitia tomar o cadastro de outra pessoa só com o celular. Volta no plano 2B, com confirmação da loja.
select pg_temp.dono();
insert into auth.users (id, email) values ('50000000-0000-4000-9000-00000000000a', 's@exemplo.test');
insert into public.clientes (celular, nome) values ('11922220002', 'Antigo');
select pg_temp.como('50000000-0000-4000-9000-00000000000a');
select pg_temp.confere(pg_temp.falha($c$update public.clientes set auth_user_id = '50000000-0000-4000-9000-00000000000a' where celular = '11922220002'$c$, '42501'), 'login não toma cadastro pelo celular');
select pg_temp.confere(pg_temp.falha($c$insert into public.clientes (celular, nome, auth_user_id) values ('11922220003', 'Novo', '50000000-0000-4000-9000-00000000000a')$c$, '42501'), 'login não cria cadastro vinculado');

select pg_temp.dono();
select 'site atual: ok';
rollback;
