-- Natal até 31/12, loja fechada em 25/12 e produto anunciado no cardápio. Pode rodar mais de uma vez.

create table if not exists public.loja_datas_fechadas (
  data date primary key,
  motivo text
);

alter table public.loja_datas_fechadas enable row level security;
drop policy if exists "loja_datas_fechadas_select_todos" on public.loja_datas_fechadas;
create policy "loja_datas_fechadas_select_todos"
  on public.loja_datas_fechadas for select to anon, authenticated using (true);
drop policy if exists "loja_datas_fechadas_escrita_admin" on public.loja_datas_fechadas;
create policy "loja_datas_fechadas_escrita_admin"
  on public.loja_datas_fechadas for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select on public.loja_datas_fechadas to anon, authenticated;
grant insert, update, delete on public.loja_datas_fechadas to authenticated;

insert into public.loja_datas_fechadas (data, motivo) values ('2026-12-25', 'Natal')
on conflict (data) do nothing;

-- limites_dia: horário máximo de retirada do Natal em datas específicas, ex.: {"2026-12-24": "17:00"}
alter table public.natal_config
  add column if not exists limites_dia jsonb not null default '{}'::jsonb;
alter table public.natal_config
  add column if not exists anuncio_produto_id uuid references public.produtos(id) on delete set null;

update public.natal_config
   set retirada_ate = '2026-12-31 17:00:00-03',
       limites_dia = limites_dia || '{"2026-12-24": "17:00"}'::jsonb
 where id;

-- Dias fechados não contam no prazo de retirada.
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
    if exists (select 1 from public.loja_horarios where dia_semana = extract(dow from v_dia)::smallint and aberto)
       and not exists (select 1 from public.loja_datas_fechadas where data = v_dia) then
      v_contados := v_contados + 1;
    end if;
  end loop;
  return v_dia;
end $$;

grant execute on function public.proximo_dia_retirada(timestamptz, int) to anon, authenticated;

-- Vale para todos os canais: nada é agendado para um dia fechado, e delivery imediato não entra nesse dia.
create or replace function public.recusar_pedido_em_data_fechada()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quando timestamp := new.agendado_para at time zone 'America/Sao_Paulo';
  v_dia date;
  v_limite text;
begin
  if tg_op = 'UPDATE' and new.agendado_para is not distinct from old.agendado_para then
    return new;
  end if;

  if v_quando is not null then
    v_dia := v_quando::date;
  elsif tg_op = 'INSERT' and new.origem = 'delivery' then
    v_dia := (now() at time zone 'America/Sao_Paulo')::date;
  else
    return new;
  end if;

  if exists (select 1 from public.loja_datas_fechadas where data = v_dia) then
    raise exception 'FORA_HORARIO: A loja estará fechada em %.', to_char(v_dia, 'DD/MM');
  end if;

  if tg_op = 'INSERT' and v_quando is not null and new.evento_json->>'colecao' = 'natal' then
    select limites_dia->>to_char(v_dia, 'YYYY-MM-DD') into v_limite from public.natal_config where id;
    if v_limite is not null and v_quando::time > v_limite::time then
      raise exception 'PRAZO_INVALIDO: Em % a retirada vai até %.', to_char(v_dia, 'DD/MM'), v_limite;
    end if;
  end if;

  return new;
end $$;

drop trigger if exists pedidos_recusar_data_fechada on public.pedidos;
create trigger pedidos_recusar_data_fechada
  before insert or update of agendado_para on public.pedidos
  for each row execute function public.recusar_pedido_em_data_fechada();

-- Em data fechada a loja aparece fechada (a abertura manual continua valendo).
create or replace function public.loja_aberta_agora()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_config public.loja_config%rowtype;
  v_horario public.loja_horarios%rowtype;
  v_agora timestamp;
  v_hora time;
  v_dia smallint;
  v_aberta boolean;
  v_motivo text;
  v_pausada boolean;
  v_abertura_forcada boolean;
begin
  update public.loja_config
  set
    pausado = false,
    pausado_ate = null,
    atualizado_em = now()
  where id = 1
    and pausado = true
    and pausado_ate is not null
    and pausado_ate <= now();

  update public.loja_config
  set
    abertura_temporaria = false,
    abertura_temporaria_ate = null,
    atualizado_em = now()
  where id = 1
    and abertura_temporaria = true
    and abertura_temporaria_ate is not null
    and abertura_temporaria_ate <= now();

  select * into v_config from public.loja_config where id = 1;

  v_pausada := v_config.pausado
    and (v_config.pausado_ate is null or v_config.pausado_ate > now());

  v_abertura_forcada := v_config.abertura_temporaria
    and (v_config.abertura_temporaria_ate is null
      or v_config.abertura_temporaria_ate > now());

  v_agora := (now() at time zone 'America/Sao_Paulo');
  v_hora := v_agora::time;
  v_dia := extract(dow from v_agora)::smallint;

  if v_pausada then
    return jsonb_build_object(
      'aberta', false,
      'motivo', coalesce(nullif(trim(v_config.mensagem_pausa), ''),
        'Estamos em pausa no momento. Voltamos já!'),
      'tempo_preparo_min', v_config.tempo_preparo_min,
      'atraso_primeiro_agendamento_min', v_config.atraso_primeiro_agendamento_min
    );
  end if;

  if v_config.fechado_manual then
    return jsonb_build_object(
      'aberta', false,
      'motivo', coalesce(nullif(trim(v_config.mensagem_fechamento), ''),
        'Estamos fechados no momento.'),
      'tempo_preparo_min', v_config.tempo_preparo_min,
      'atraso_primeiro_agendamento_min', v_config.atraso_primeiro_agendamento_min
    );
  end if;

  if v_abertura_forcada then
    return jsonb_build_object(
      'aberta', true,
      'motivo', null,
      'tempo_preparo_min', v_config.tempo_preparo_min,
      'atraso_primeiro_agendamento_min', v_config.atraso_primeiro_agendamento_min
    );
  end if;

  if exists (select 1 from public.loja_datas_fechadas where data = v_agora::date) then
    return jsonb_build_object(
      'aberta', false,
      'motivo', 'Estamos fechados hoje.',
      'tempo_preparo_min', v_config.tempo_preparo_min,
      'atraso_primeiro_agendamento_min', v_config.atraso_primeiro_agendamento_min
    );
  end if;

  select * into v_horario from public.loja_horarios where dia_semana = v_dia;

  if not found or not v_horario.aberto then
    v_aberta := false;
    v_motivo := 'Estamos fechados hoje.';
  elsif v_horario.abre < v_horario.fecha then
    v_aberta := v_hora >= v_horario.abre and v_hora < v_horario.fecha;
    v_motivo := 'Nosso horário hoje é das '
      || to_char(v_horario.abre, 'HH24:MI') || ' às '
      || to_char(v_horario.fecha, 'HH24:MI') || '.';
  else
    v_aberta := v_hora >= v_horario.abre or v_hora < v_horario.fecha;
    v_motivo := 'Nosso horário hoje é das '
      || to_char(v_horario.abre, 'HH24:MI') || ' às '
      || to_char(v_horario.fecha, 'HH24:MI') || '.';
  end if;

  return jsonb_build_object(
    'aberta', v_aberta,
    'motivo', case when v_aberta then null else v_motivo end,
    'tempo_preparo_min', v_config.tempo_preparo_min,
    'atraso_primeiro_agendamento_min', v_config.atraso_primeiro_agendamento_min
  );
end;
$$;
grant execute on function public.loja_aberta_agora() to anon, authenticated;
