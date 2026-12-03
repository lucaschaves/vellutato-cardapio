-- Devolve ao KDS as encomendas de Natal/Eventos com retirada futura que o fechamento antigo marcou como "pago".
-- Rode UMA VEZ, depois da migration 20261203150000. O resultado lista o que voltou.
update public.pedidos
   set status = case
         when status_pagamento::text in ('pago', 'sinal') then 'pendente'::text
         else 'aguardando_pagamento'
       end::public.tipo_status_pedido
 where origem::text = 'evento'
   and status::text = 'pago'
   and agendado_para > now()
returning sequencia_pedido, cliente_nome, agendado_para, status, status_pagamento, total;
