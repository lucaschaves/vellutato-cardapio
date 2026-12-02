\i apoio
-- Natal: estrutura, configuração e prazo de retirada. Só a segunda-feira (dia 1) fica fechada dentro da transação.
delete from public.loja_horarios;
insert into public.loja_horarios (dia_semana, aberto, abre, fecha) select d, d <> 1, '00:00', '23:59' from generate_series(0, 6) d;

-- prazo: conta dias abertos depois do dia da compra
select pg_temp.confere(public.proximo_dia_retirada('2026-12-05 12:00-03', 2) = date '2026-12-08', 'sábado + 2 = terça 08 (segunda fechada)');
select pg_temp.confere(public.proximo_dia_retirada('2026-12-06 12:00-03', 2) = date '2026-12-09', 'domingo + 2 = quarta 09 (pula segunda fechada)');
select pg_temp.confere(public.proximo_dia_retirada('2026-12-10 12:00-03', 2) = date '2026-12-12', 'quinta + 2 = sábado 12');

update public.loja_horarios set aberto = false;
select pg_temp.confere(pg_temp.falha($c$select public.proximo_dia_retirada('2026-12-05 12:00-03', 2)$c$, 'P0001'), 'todos fechados: PRAZO_INVALIDO');
do $$
begin
  begin
    perform public.proximo_dia_retirada('2026-12-05 12:00-03', 2);
  exception when others then
    perform pg_temp.confere(sqlerrm like 'PRAZO_INVALIDO: %', 'mensagem com prefixo: ' || sqlerrm);
  end;
end $$;

select pg_temp.confere(pg_temp.falha($c$select public.proximo_dia_retirada(null, 2)$c$, 'P0001'), 'data nula: PRAZO_INVALIDO');

-- categorias e config
select pg_temp.confere((select string_agg(nome, ',' order by ordem) = 'Cookietones,Cookies,Panelas' and count(*) = 3 from public.natal_categorias), 'três categorias na ordem');
select pg_temp.confere((select count(*) = 1 and not bool_or(ativo) and bool_and(dias_uteis_prazo = 2) and bool_and(retirada_ate = '2026-12-24 17:00:00-03') from public.natal_config), 'config única, desligada');

select pg_temp.como('visitante');
select pg_temp.confere((select count(*) = 3 from public.natal_categorias), 'visitante lê categorias');
select pg_temp.confere((select count(*) = 1 from public.natal_config), 'visitante lê config');
select pg_temp.confere(pg_temp.nao_altera($c$update public.natal_config set ativo = true$c$), 'visitante não altera config');
select pg_temp.confere(pg_temp.nao_altera($c$update public.natal_categorias set nome = 'X'$c$), 'visitante não altera categorias');
select pg_temp.como('admin');
select pg_temp.confere(not pg_temp.nao_altera($c$update public.natal_config set ativo = ativo$c$), 'admin altera config');
select pg_temp.dono();

-- produtos
insert into public.categorias (id, nome, slug) values ('60000000-0000-4000-8000-0000000000e1', 'N', 'n-natal');
insert into public.produtos (id, categoria_id, nome, preco) values ('60000000-0000-4000-8000-0000000000e2', '60000000-0000-4000-8000-0000000000e1', 'Item N', 10);
select pg_temp.confere((select colecao_evento = 'evento' and natal_categoria_id is null from public.produtos where id = '60000000-0000-4000-8000-0000000000e2'), 'padrão evento');
select pg_temp.confere(pg_temp.falha($c$update public.produtos set colecao_evento = 'xmas' where id = '60000000-0000-4000-8000-0000000000e2'$c$, '23514'), 'check de colecao_evento');

select 'natal_estrutura: ok';
rollback;
