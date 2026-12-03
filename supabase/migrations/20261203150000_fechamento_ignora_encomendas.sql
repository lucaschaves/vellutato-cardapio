-- Fechamento automático das 23:59: deixa de marcar como "pago" (o que some do KDS) as encomendas com
-- retirada futura, os pedidos sem pagamento e os de sinal com restante a receber. Pode ser rodada de novo.
create or replace function public.caixa_fechar_contas_automatico()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qtd integer;
  v_hora integer;
  v_minuto integer;
begin
  v_hora := extract(hour from timezone('America/Sao_Paulo', now()))::integer;
  v_minuto := extract(minute from timezone('America/Sao_Paulo', now()))::integer;

  -- Margem para drift do cron (UTC → SP): 23:59–00:02
  if not (
    (v_hora = 23 and v_minuto >= 59)
    or (v_hora = 0 and v_minuto <= 2)
  ) then
    return 0;
  end if;

  update public.pedidos
  set status = 'pago'
  where status::text not in ('pago', 'cancelado', 'aguardando_pagamento')
    and coalesce(status_pagamento::text, '') <> 'sinal'
    and (agendado_para is null or agendado_para <= now());

  get diagnostics v_qtd = row_count;
  return v_qtd;
end;
$$;
