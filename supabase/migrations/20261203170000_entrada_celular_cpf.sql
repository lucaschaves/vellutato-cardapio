-- Acesso PROVISÓRIO por celular + CPF (até o login completo). Só leitura de nome, e-mail, pontos e pedidos
-- recentes. O CPF só vale se for o ÚNICO que aparece nos pedidos JÁ PAGOS daquele cadastro: o campo
-- clientes.cpf pode ser preenchido por quem apenas usou o celular de outra pessoa num pedido, então ele
-- sozinho não prova nada. Tentativas são limitadas. Pode ser rodada de novo.

create table if not exists public.acesso_tentativas (
  id bigint generated always as identity primary key,
  celular text not null,
  ip text,
  ok boolean not null,
  em timestamptz not null default now()
);
create index if not exists acesso_tentativas_em_idx on public.acesso_tentativas (em);
create index if not exists acesso_tentativas_celular_idx on public.acesso_tentativas (celular, em);
alter table public.acesso_tentativas enable row level security; -- sem regra: ninguém de fora lê ou grava
revoke all on table public.acesso_tentativas from anon, authenticated;

create or replace function public.entrar_celular_cpf(p_celular text, p_cpf text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_celular text := regexp_replace(coalesce(p_celular, ''), '\D', '', 'g');
  v_cpf text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
  v_ip text;
  v_cliente public.clientes%rowtype;
  v_cpfs text[];
  v_recusa constant jsonb := jsonb_build_object('ok', false,
    'erro', 'Não foi possível entrar. Confira o celular e o CPF ou tente mais tarde.');
begin
  if v_celular !~ '^\d{10,11}$' or v_cpf !~ '^\d{11}$' then
    return v_recusa;
  end if;
  begin
    v_ip := nullif(btrim(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1)), '');
  exception when others then
    v_ip := null;
  end;

  -- uma tentativa por vez para o mesmo celular: pedidos em paralelo não furam o limite
  perform pg_advisory_xact_lock(hashtext('entrar:' || v_celular));
  delete from public.acesso_tentativas where em < now() - interval '30 days';

  if (select count(*) from public.acesso_tentativas where celular = v_celular and not ok and em > now() - interval '1 hour') >= 5
     or (v_ip is not null and (select count(*) from public.acesso_tentativas where ip = v_ip and not ok and em > now() - interval '1 hour') >= 10)
     or (select count(*) from public.acesso_tentativas where not ok and em > now() - interval '10 minutes') >= 60 then
    return v_recusa;
  end if;

  select * into v_cliente from public.clientes where celular = v_celular limit 1;
  if v_cliente.id is not null then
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
    return v_recusa; -- mesma resposta para celular sem cadastro e CPF errado
  end if;

  insert into public.acesso_tentativas (celular, ip, ok) values (v_celular, v_ip, true);

  return jsonb_build_object(
    'ok', true,
    'nome', v_cliente.nome,
    'email', v_cliente.email,
    'pontos', coalesce((select saldo from public.cliente_pontos where cliente_id = v_cliente.id), 0),
    'pedidos', coalesce((
      select jsonb_agg(x.id order by x.criado_em desc)
        from (select id, criado_em from public.pedidos
               where cliente_id = v_cliente.id and criado_em > now() - interval '90 days'
               order by criado_em desc limit 20) x), '[]'::jsonb)
  );
end $$;

revoke all on function public.entrar_celular_cpf(text, text) from public;
grant execute on function public.entrar_celular_cpf(text, text) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
