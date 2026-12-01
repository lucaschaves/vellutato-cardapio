-- Desfaz o 30-fechar.sql a partir da cópia em fechamento_backup. VOLTA A DEIXAR OS DADOS DOS CLIENTES
-- EXPOSTOS: usar só se a loja ou o painel pararem, e investigar em seguida. O passo "somar" permanece.
begin;
set local lock_timeout = '5s'; -- se aparecer "lock timeout", nada mudou: rode de novo

do $$
begin
  if to_regnamespace('fechamento_backup') is null then
    raise exception 'O fechamento não está aplicado. Nada foi alterado.';
  end if;
end $$;

drop trigger if exists etapa2_aviso_site_antigo on public.clientes;
drop trigger if exists etapa2_aviso_site_antigo on public.cliente_enderecos;
drop function if exists public.etapa2_aviso_site_antigo();

drop function public.criar_pedido_delivery(text, text, uuid, uuid, numeric, text, numeric, numeric, jsonb, text, text,
  numeric, numeric, text, jsonb, numeric, numeric, numeric, timestamptz);
drop function public.criar_pedido_completo(text, text, uuid, uuid, numeric, text, text, numeric, numeric, jsonb, timestamptz);
drop function public.resgatar_pontos(uuid);

do $$
declare r record;
begin
  -- nomes originais
  for r in select assinatura, nome from fechamento_backup.funcoes
            where nome in ('criar_pedido_delivery', 'criar_pedido_completo', 'resgatar_pontos') loop
    execute format('alter function %s rename to %I', replace(r.assinatura, r.nome || '(', r.nome || '_interno('), r.nome);
  end loop;
  -- permissões originais
  for r in select * from fechamento_backup.funcoes loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.assinatura);
    if r.publico then execute format('grant execute on function %s to public', r.assinatura); end if;
    if r.anon then execute format('grant execute on function %s to anon', r.assinatura); end if;
    if r.autenticado then execute format('grant execute on function %s to authenticated', r.assinatura); end if;
  end loop;
  -- checkout sem login volta a chamar as originais
  for r in select definicao from fechamento_backup.envelopes loop
    execute r.definicao;
  end loop;
  -- regras removidas
  for r in select * from fechamento_backup.politicas loop
    -- se alguém recriou a regra à mão para destravar a loja, ela volta à forma original em vez de derrubar o desfazer
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
    execute format('create policy %I on public.%I as %s for %s to %s%s%s',
      r.policyname, r.tablename, r.permissive, r.cmd,
      (select string_agg(case when x = 'public' then 'public' else quote_ident(x::text) end, ', ') from unnest(r.roles) x),
      case when r.qual is not null then ' using (' || r.qual || ')' else '' end,
      case when r.with_check is not null then ' with check (' || r.with_check || ')' else '' end);
  end loop;
  -- regras de administrador na forma anterior
  for r in select * from fechamento_backup.admin_por_linha loop
    execute format('alter policy %I on public.%I%s%s', r.policyname, r.tablename,
      case when r.qual = 'eh_admin()' then ' using (public.eh_admin())' else '' end,
      case when r.with_check = 'eh_admin()' then ' with check (public.eh_admin())' else '' end);
  end loop;
end $$;

drop schema fechamento_backup cascade;

notify pgrst, 'reload schema';
commit;
select 'fechamento desfeito' as resultado;
