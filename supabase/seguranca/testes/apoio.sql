-- Incluído no começo de cada teste. Tudo roda numa transação desfeita no fim (o teste termina com rollback).
begin;

create function pg_temp.confere(condicao boolean, mensagem text) returns void language plpgsql as $$
begin
  if condicao is distinct from true then raise exception 'FALHOU: %', mensagem; end if;
end $$;

-- p_quem: 'visitante', 'admin' ou o uuid de um usuário logado sem papel
create function pg_temp.como(p_quem text) returns void language plpgsql as $$
declare dados jsonb;
begin
  dados := case p_quem
    when 'visitante' then jsonb_build_object('role', 'anon')
    when 'admin' then jsonb_build_object('role', 'authenticated', 'sub', '00000000-0000-4000-9000-00000000ad00',
                                         'app_metadata', jsonb_build_object('role', 'admin'))
    else jsonb_build_object('role', 'authenticated', 'sub', p_quem) end;
  perform set_config('request.jwt.claims', dados::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(dados ->> 'sub', ''), true);
  perform set_config('request.jwt.claim.role', dados ->> 'role', true);
  perform set_config('role', dados ->> 'role', true);
end $$;

create function pg_temp.dono() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
end $$;

-- verdadeiro se nada for alterado: recusado (42501) OU nenhuma linha alcançada (depois do fechamento a regra
-- por linha esconde o registro e o comando "passa" sem fazer nada)
create function pg_temp.nao_altera(comando text) returns boolean language plpgsql as $$
declare n bigint;
begin
  execute comando;
  get diagnostics n = row_count;
  return n = 0;
exception when sqlstate '42501' then
  return true;
end $$;

-- verdadeiro se o comando falhar com o código esperado (sqlstate)
create function pg_temp.falha(comando text, codigo text) returns boolean language plpgsql as $$
begin
  execute comando;
  return false;
exception when others then
  if sqlstate <> codigo then raise notice 'erro diferente: % %', sqlstate, sqlerrm; end if;
  return sqlstate = codigo;
end $$;
