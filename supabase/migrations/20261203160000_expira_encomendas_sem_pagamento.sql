-- Eventos e Natal sem pagamento: cancelados depois de 60 minutos (o link do Asaas vale 10; sobra para o
-- "pagar novamente"). O pedido fica no histórico como cancelado e o estoque/limite do dia é liberado.
-- Se um pagamento atrasado chegar, o webhook do Asaas reativa o pedido. Pode ser rodada de novo.
create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.cancelar_encomendas_sem_pagamento(p_minutos integer default 60)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select p.id
    from public.pedidos p
    where p.origem::text = 'evento'
      and p.status::text = 'aguardando_pagamento'
      and coalesce(p.status_pagamento::text, 'aguardando') = 'aguardando'
      and p.criado_em < now() - make_interval(mins => greatest(coalesce(p_minutos, 60), 30))
  loop
    begin
      perform public.cancelar_pedido_com_estoque(v_id);
      v_count := v_count + 1;
    exception
      when others then
        raise warning 'encomenda % não cancelada: %', v_id, sqlerrm;
    end;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.cancelar_encomendas_sem_pagamento(integer) from public, anon, authenticated;
grant execute on function public.cancelar_encomendas_sem_pagamento(integer) to postgres, service_role;

do $$
declare
  jid bigint;
begin
  for jid in select jobid from cron.job where jobname = 'encomendas-sem-pagamento'
  loop
    perform cron.unschedule(jid);
  end loop;

  perform cron.schedule(
    'encomendas-sem-pagamento',
    '*/10 * * * *',
    $cron$ select public.cancelar_encomendas_sem_pagamento(60); $cron$
  );
end;
$$;

select jobname, schedule, active from cron.job where jobname = 'encomendas-sem-pagamento';
