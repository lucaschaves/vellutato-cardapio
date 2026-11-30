-- SÓ LEITURA. Cadastros ligados a uma conta de login, para conferir se o vínculo é legítimo: ele podia ser
-- feito sem prova, e a tabela esteve aberta a alterações.
-- E-mail igual NÃO prova nada: o próprio vínculo antigo copiava o e-mail da conta para o cadastro.
-- Só é prova o celular CONFIRMADO na conta (código por SMS) e igual por inteiro ao do cadastro.
-- A SAÍDA TEM DADOS PESSOAIS: não cole em chat, e-mail ou repositório.
select c.id as cadastro,
       c.nome, c.celular, c.email as email_no_cadastro, c.created_at as cadastro_criado_em,
       u.email as email_da_conta, u.phone as celular_da_conta, u.created_at as conta_criada_em,
       (select count(*) from public.pedidos p where p.cliente_id = c.id and p.criado_em < u.created_at) as pedidos_antes_da_conta,
       case
         when u.id is null then 'CONFERIR: a conta não existe mais'
         when u.phone_confirmed_at is not null
              and regexp_replace(coalesce(u.phone, ''), '\D', '', 'g') in (c.celular, '55' || c.celular)
           then 'celular confirmado por código'
         else 'CONFERIR'
       end as situacao
  from public.clientes c
  left join auth.users u on u.id = c.auth_user_id
 where c.auth_user_id is not null
 order by situacao, pedidos_antes_da_conta desc, c.nome;
