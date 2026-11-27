-- Black Friday só com mais de 2 itens no carrinho, e só nas categorias
-- Cookies, Cookie Salgado e Brownies. Bebidas e combos não entram.

update public.categorias
set black_friday = false
where black_friday = true
  and lower(trim(nome)) not in (
    'cookies',
    'cookie salgado',
    'cookies salgados',
    'brownies'
  )
  and lower(trim(replace(coalesce(slug, ''), '-', ' '))) not in (
    'cookies',
    'cookie salgado',
    'cookies salgados',
    'brownies'
  );

create or replace function public.desconto_black_friday(p_itens jsonb)
returns numeric
language plpgsql
stable
set search_path = public
as $$
declare
  v_ini date;
  v_fim date;
  v_hoje date;
  v_qtd integer;
  v_min numeric;
begin
  select black_friday_inicio, black_friday_fim
    into v_ini, v_fim
  from public.loja_config
  where id = 1;

  v_hoje := (now() at time zone 'America/Sao_Paulo')::date;
  if v_ini is null or v_fim is null or v_hoje < v_ini or v_hoje > v_fim then
    return 0;
  end if;

  select coalesce(sum(greatest(coalesce((item->>'quantidade')::integer, 1), 0)), 0)
    into v_qtd
  from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) item
  where coalesce((item->>'preco_unitario')::numeric, 0) > 0;

  if v_qtd <= 2 then
    return 0;
  end if;

  select min((item->>'preco_unitario')::numeric)
    into v_min
  from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) item
  join public.produtos p on p.id = (item->>'produto_id')::uuid
  join public.categorias c on c.id = p.categoria_id
  where c.black_friday
    and (
      lower(trim(c.nome)) in (
        'cookies', 'cookie salgado', 'cookies salgados', 'brownies'
      )
      or lower(trim(replace(coalesce(c.slug, ''), '-', ' '))) in (
        'cookies', 'cookie salgado', 'cookies salgados', 'brownies'
      )
    )
    and coalesce((item->>'preco_unitario')::numeric, 0) > 0
    and greatest(coalesce((item->>'quantidade')::integer, 1), 1) >= 1;

  if v_min is null or v_min <= 0 then
    return 0;
  end if;

  return round(v_min / 2, 2);
end;
$$;

comment on function public.desconto_black_friday(jsonb) is
  '50% de uma unidade do cookie ou brownie mais barato, só com mais de 2 itens. Bebidas e combos não entram.';
