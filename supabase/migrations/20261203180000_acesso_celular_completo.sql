-- Login PROVISÓRIO completo por celular + CPF (até o login definitivo). A conferência acontece só no servidor
-- (Edge Function entrar-celular-cpf), que abre uma sessão num acesso PRÓPRIO de cada cadastro. Nunca
-- reaproveita uma conta existente (um cadastro ligado a um administrador não vira porta para o painel).
-- Depois de logado valem as regras de dono da etapa 2: cadastro, endereços, pedidos, pontos e cupons.
-- Depende de 10 a 14 e de 20261203170000. Pode ser rodada de novo.

create table if not exists public.acesso_vinculos (
  auth_user_id uuid primary key references auth.users (id) on delete cascade,
  cliente_id uuid not null unique references public.clientes (id) on delete cascade,
  criado_em timestamptz not null default now()
);
alter table public.acesso_vinculos enable row level security; -- sem regra: ninguém de fora lê ou grava
revoke all on table public.acesso_vinculos from anon, authenticated;

-- A conferência deixa de ser pública: só o servidor chama. Mesmas regras e limites de antes.
create or replace function public.acesso_conferir(p_celular text, p_cpf text, p_ip text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_celular text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  v_ip text := nullif(btrim(coalesce(p_ip, '')), '');
  v_cliente public.clientes%rowtype;
  v_cpfs text[];
begin
  if v_celular !~ '^\d{10,11}$' or v_cpf !~ '^\d{11}$' then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtext('entrar:' || v_celular));
  delete from public.acesso_tentativas where em < now() - interval '30 days';

  if (select count(*) from public.acesso_tentativas where celular = v_celular and not ok and em > now() - interval '1 hour') >= 5
     or (v_ip is not null and (select count(*) from public.acesso_tentativas where ip = v_ip and not ok and em > now() - interval '1 hour') >= 10)
     or (select count(*) from public.acesso_tentativas where not ok and em > now() - interval '10 minutes') >= 60 then
    return null;
  end if;

  select * into v_cliente from public.clientes where celular = v_celular limit 1;
  if v_cliente.id is not null then
    -- só o CPF que é o ÚNICO nos pedidos pagos vale: clientes.cpf pode ser gravado por um estranho
    select array_agg(distinct regexp_replace(p.cpf_nota, '\D', '', 'g')) into v_cpfs
      from public.pedidos p
     where p.cliente_id = v_cliente.id
       and p.status_pagamento::text in ('pago', 'sinal')
       and regexp_replace(coalesce(p.cpf_nota, ''), '\D', '', 'g') ~ '^\d{11}$';
  end if;

  if v_cliente.id is null
     or v_cpfs is null or array_length(v_cpfs, 1) <> 1 or v_cpfs[1] <> v_cpf
     or regexp_replace(coalesce(v_cliente.cpf, ''), '\D', '', 'g') not in ('', v_cpf) then
    insert into public.acesso_tentativas (celular, ip, ok) values (v_celular, v_ip, false);
    return null;
  end if;

  insert into public.acesso_tentativas (celular, ip, ok) values (v_celular, v_ip, true);
  return v_cliente.id;
end $$;

create or replace function public.acesso_vincular(p_auth_user uuid, p_cliente uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from auth.users u where u.id = p_auth_user and u.raw_app_meta_data ->> 'role' = 'admin') then
    raise exception 'ACESSO_INVALIDO: Conta de administrador não pode ser usada.' using errcode = '42501';
  end if;
  insert into public.acesso_vinculos (auth_user_id, cliente_id) values (p_auth_user, p_cliente)
    on conflict (cliente_id) do update set auth_user_id = excluded.auth_user_id;
end $$;

revoke all on function public.acesso_conferir(text, text, text), public.acesso_vincular(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.acesso_conferir(text, text, text), public.acesso_vincular(uuid, uuid) to service_role;

-- quem é "o meu cadastro": o da conta ligada (Google) ou o do acesso por celular e CPF
create or replace function public.meus_cliente_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from public.clientes where auth_user_id = auth.uid()
  union
  select cliente_id from public.acesso_vinculos where auth_user_id = auth.uid()
$$;

create or replace function public.cadastro_logado() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select id from public.clientes where auth.uid() is not null and auth_user_id = auth.uid() limit 1),
    (select cliente_id from public.acesso_vinculos where auth.uid() is not null and auth_user_id = auth.uid())
  )
$$;

create or replace function public.cliente_do_checkout(p_nome text, p_celular text, p_email text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid := public.cadastro_logado();
begin
  if v_id is not null then return v_id; end if;
  return public.registrar_cliente_pedido(left(btrim(coalesce(p_nome, '')), 80),
    regexp_replace(coalesce(p_celular, ''), '\D', '', 'g'),
    case when char_length(btrim(coalesce(p_email, ''))) <= 120 then p_email end);
end $$;

drop policy if exists etapa2_dono_ler on public.clientes;
create policy etapa2_dono_ler on public.clientes for select to authenticated
  using (id in (select public.meus_cliente_ids()));
drop policy if exists etapa2_dono_alterar on public.clientes;
create policy etapa2_dono_alterar on public.clientes for update to authenticated
  using (id in (select public.meus_cliente_ids())) with check (id in (select public.meus_cliente_ids()));

-- o acesso público anterior (só consulta) deixa de existir
drop function if exists public.entrar_celular_cpf(text, text);

notify pgrst, 'reload schema';
