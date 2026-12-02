-- Natal: pré-venda com retirada até 24/12. Estrutura, configuração e prazo de retirada.

-- Categorias próprias do cardápio de Natal
create table if not exists public.natal_categorias (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  ordem int not null default 0
);

insert into public.natal_categorias (nome, ordem)
select v.nome, v.ordem
from (values ('Cookietones', 1), ('Cookies', 2), ('Panelas', 3)) as v(nome, ordem)
where not exists (select 1 from public.natal_categorias);

-- Configuração (linha única)
create table if not exists public.natal_config (
  id boolean primary key default true check (id),
  ativo boolean not null default false,
  encerra_em timestamptz,
  retirada_ate timestamptz not null default '2026-12-24 17:00:00-03',
  dias_uteis_prazo int not null default 2
);

insert into public.natal_config (id) values (true)
on conflict (id) do nothing;

-- Produtos: a que coleção pertencem e, no Natal, a categoria
alter table public.produtos
  add column if not exists colecao_evento text not null default 'evento';
alter table public.produtos
  add column if not exists natal_categoria_id uuid references public.natal_categorias(id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'produtos_colecao_evento_check' and conrelid = 'public.produtos'::regclass) then
    alter table public.produtos
      add constraint produtos_colecao_evento_check check (colecao_evento in ('evento', 'natal'));
  end if;
end $$;

-- RLS: leitura pública, escrita só do admin (mesmo padrão de loja_horarios)
alter table public.natal_categorias enable row level security;
alter table public.natal_config enable row level security;

drop policy if exists "natal_categorias_select_todos" on public.natal_categorias;
create policy "natal_categorias_select_todos"
  on public.natal_categorias for select to anon, authenticated using (true);
drop policy if exists "natal_categorias_escrita_admin" on public.natal_categorias;
create policy "natal_categorias_escrita_admin"
  on public.natal_categorias for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

drop policy if exists "natal_config_select_todos" on public.natal_config;
create policy "natal_config_select_todos"
  on public.natal_config for select to anon, authenticated using (true);
drop policy if exists "natal_config_escrita_admin" on public.natal_config;
create policy "natal_config_escrita_admin"
  on public.natal_config for all to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- Primeiro dia de retirada: depois do dia da compra (fuso de São Paulo), conta p_dias dias em que a loja abre.
create or replace function public.proximo_dia_retirada(p_a_partir_de timestamptz, p_dias int)
returns date
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_dia date := (p_a_partir_de at time zone 'America/Sao_Paulo')::date;
  v_contados int := 0;
  v_voltas int := 0;
begin
  if p_a_partir_de is null then
    raise exception 'PRAZO_INVALIDO: Informe a data da compra.';
  end if;
  while v_contados < greatest(p_dias, 1) loop
    v_dia := v_dia + 1;
    v_voltas := v_voltas + 1;
    if v_voltas > 60 then
      raise exception 'PRAZO_INVALIDO: A loja não tem dias abertos no período.';
    end if;
    if exists (select 1 from public.loja_horarios where dia_semana = extract(dow from v_dia)::smallint and aberto) then
      v_contados := v_contados + 1;
    end if;
  end loop;
  return v_dia;
end $$;

grant execute on function public.proximo_dia_retirada(timestamptz, int) to anon, authenticated;
