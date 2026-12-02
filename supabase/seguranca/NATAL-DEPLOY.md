# Natal — roteiro para colocar no ar

Este roteiro diz **o que rodar, onde e em que ordem** para publicar o Natal. Siga os passos na ordem. Se um passo
der erro, **pare** e não siga para o próximo.

Onde as coisas rodam:

- **SQL Editor**: painel do Supabase da produção → SQL Editor → cole o conteúdo inteiro do arquivo → Run.
- **Terminal**: na pasta do projeto no seu computador.
- **Admin**: o painel da loja no site (`/admin/...`).

> Os arquivos de `supabase/seguranca` (10 a 14, 30, 19, 39) rodam numa transação: se der erro, **nada muda**. Leia a
> mensagem, corrija a causa e rode o mesmo arquivo de novo.

---

## Por que a ordem importa

1. **O Natal foi feito em cima da Etapa 2 de segurança (`seguranca/etapa2`), que ainda não está na `main`.**
   Juntar o Natal na `main` publica junto o site novo da Etapa 2. Esse site faz os pedidos pelas funções novas
   (`criar_pedido_delivery_publico`, `criar_pedido_completo_publico`, `criar_pedido_evento_publico`...). Se o site
   for ao ar **antes** dos scripts 10 a 14 e das Edge Functions, **todo checkout para de funcionar**.
2. O pedido de Natal pela internet (`criar_pedido_natal_publico`) usa `cliente_do_checkout`, que só existe depois do
   `14-somar-checkout.sql`. Por isso as migrations do Natal vêm **depois** do 14.
3. As migrations do Natal precisam estar no banco **antes** do site novo: a tela `/eventos` passa a filtrar pela
   coluna `colecao_evento`; sem ela, `/eventos` dá erro 400.

---

## Passo 0 — Antes de começar

1. Escolha um horário com a loja fechada ou com pouco movimento.
2. Faça um **backup** do banco (painel do Supabase → Database → Backups) e confira que ele terminou.
3. A **etapa 1** de segurança (`01-contencao.sql`) já deve estar na produção. Os scripts 10 a 13 conferem isso
   sozinhos e param com a mensagem "Aplique antes a etapa 1" se não estiver.

## Passo 1 — Etapa 2, parte "somar" (SQL Editor)

Rode **um arquivo por vez, nesta ordem**:

1. `supabase/seguranca/10-somar-pedidos.sql`
2. `supabase/seguranca/11-somar-conta.sql`
3. `supabase/seguranca/12-somar-chat.sql`
4. `supabase/seguranca/13-somar-cupons.sql`
5. `supabase/seguranca/14-somar-checkout.sql`

Esses arquivos **só somam** (não tiram nada). O site atual continua funcionando depois deles.
Se algum disser "já existem. Nada foi alterado", aquele já tinha sido aplicado: siga para o próximo.

## Passo 2 — Migrations do Natal

São quatro, nesta ordem:

1. `supabase/migrations/20261203100000_natal_estrutura.sql` (categorias, configuração, prazo de retirada)
2. `supabase/migrations/20261203110000_natal_pedido.sql` (criação do pedido de Natal; precisa do passo 1)
3. `supabase/migrations/20261203120000_natal_somente_pelo_checkout.sql` (impede pedir produto de Natal pelo
   checkout normal do delivery e pelo pedido de Eventos; só a página de Natal grava esses produtos pela internet)
4. `supabase/migrations/20261203130000_pedido_publico_evento_financeiro.sql` (a página pública do pedido passa a mostrar
   "entrada paga / falta pagar na retirada"; só recria `obter_pedido_publico` se ela já existir, depois do passo 1).
   O mesmo corpo já está no `10-somar-pedidos.sql`: se o `19-desfazer-somar.sql` um dia for rodado e o 10 reaplicado,
   nada extra é preciso. Em banco novo (db reset, branch, CI) aplique `seguranca` 10 a 14 **antes** das migrations.

Como aplicar (escolha um):

- **Terminal**: `npx supabase migration list` e confira que as pendentes são só essas quatro. Então `npm run db`
  (que é `supabase db push`). Se aparecerem outras pendentes que você não reconhece, **pare** e não rode o push.
- **SQL Editor**: cole e rode cada arquivo, na ordem acima. (Elas podem ser rodadas de novo sem estragar nada.)

Confira no SQL Editor:

```sql
select to_regprocedure('public.criar_pedido_natal_publico(text,text,text,text,date,text,integer,jsonb,text)') is not null as natal_ok,
       (select count(*) from public.natal_categorias) as categorias,  -- 3
       (select ativo from public.natal_config) as ativo;               -- false (ainda desligado)
```

## Passo 3 — Edge Functions (Terminal)

Veja `supabase/seguranca/revisao-functions.md` ("Antes de publicar") e `supabase/functions/README.md`.

1. **Antes** de publicar a `webhook-whatsapp`: cadastre o `WHATSAPP_APP_SECRET` (o "App Secret" do app da Meta).
   Sem ele, ela recusa todas as mensagens recebidas.
2. No painel do Supabase, confira que **"Verify JWT" está ligado** em `notificar-status-pedido`,
   `voa-enviar-pedido` e `ifood-admin` (como no `supabase/config.toml`).
3. Publique as funções alteradas pela Etapa 2 (com os mesmos `verify_jwt` do `config.toml`):

   ```bash
   npx supabase functions deploy criar-checkout-asaas --project-ref uhaapfxdxivmwhvnuyie   # alterada no Natal: cobra exatamente o valor_entrada do banco (50%); precisa ser republicada
   npx supabase functions deploy confirmar-pagamento-asaas --project-ref uhaapfxdxivmwhvnuyie
   npx supabase functions deploy notificar-status-pedido --project-ref uhaapfxdxivmwhvnuyie
   npx supabase functions deploy webhook-whatsapp --project-ref uhaapfxdxivmwhvnuyie
   ```

4. Publique o site (passo 4) **logo em seguida**: com as funções novas e o site antigo, o "pagar de novo" sem e-mail
   guardado no aparelho falha.

## Passo 4 — Site

1. Junte a branch `natal` na `main` (isso leva junto a Etapa 2) e publique o site como você já faz.
2. Abra o site no celular e no computador e faça um pedido normal de teste (delivery ou retirada): ele precisa
   chegar até o pagamento. Se o checkout falhar, confira se os passos 1 e 3 foram feitos.
3. Atualize **todos** os totens, tablets e PWAs da loja (recarregar a página / reabrir o app).

## Passo 5 — Preparar o Natal

1. **Produtos (uma vez só)**: no SQL Editor, rode `supabase/seeds/natal_produtos.sql`. Ele cria a categoria "Natal"
   e os 13 produtos com preço, descrição e peso. **Rode uma vez só**: se depois você renomear um produto no admin e
   rodar de novo, ele cria o produto com o nome antigo outra vez.
2. **Recheios dos cookies lembrança**: ligue os adicionais de recheio que já existem aos dois produtos
   "Cookie lembrança tradicional saquinho" e "Cookie lembrança tradicional caixa". Pelo admin
   (`/admin/estoque`, adicionais do produto) ou pelo SQL Editor:

   ```sql
   -- 1) veja os ids dos recheios
   select id, nome, preco, disponivel from public.adicionais order by nome;
   -- 2) troque os ids abaixo pelos recheios escolhidos e rode
   insert into public.produto_adicionais (produto_id, adicional_id)
   select p.id, a.id
     from public.produtos p
     join public.adicionais a on a.id in ('ID-DO-RECHEIO-1', 'ID-DO-RECHEIO-2')
    where p.colecao_evento = 'natal' and p.nome like 'Cookie lembrança%'
      and not exists (select 1 from public.produto_adicionais x where x.produto_id = p.id and x.adicional_id = a.id);
   ```

3. **Fotos**: no admin, abra cada um dos 13 produtos de Natal, envie a foto e salve. O admin exige foto para salvar.
   Confira que o campo "Medida (peso / volume)" continua preenchido (300 g, 90 g, 1,6 kg).
4. **Ligar**: em `/admin/natal`, marque **ativo** e escolha a data de **encerramento** (`encerra_em`). O Natal vem
   **desligado** de fábrica.

## Passo 6 — Conferência

- [ ] Na home do delivery aparece o card de Natal (e o botão "Natal" no cabeçalho).
- [ ] `/natal` mostra os 13 produtos, nas 3 categorias, cada um com o peso.
- [ ] Um pedido de teste de Natal com **50%** chega ao Asaas e, antes de pagar, aparece como
      **aguardando_pagamento** (no admin ou no SQL Editor: `select status, status_pagamento, total from pedidos order by criado_em desc limit 1;`).
      Cancele/apague o pedido de teste depois, como você faz com outros testes.
- [ ] Abrir `/item/<id de um produto de Natal>` leva para `/natal` (não dá para pedir pelo checkout normal).
- [ ] `/eventos` abre normalmente e **não** mostra produtos de Natal.
- [ ] Ao passar da data de encerramento (ou desmarcar **ativo**), o card e o botão de Natal somem.

---

## Depois: fechamento da Etapa 2 (`30-fechar.sql`)

O fechamento **não faz parte** do lançamento do Natal. Siga as instruções no topo do próprio `30-fechar.sql`
(só depois do site novo conferido em todos os totens, tablets e PWAs, com backup e o `39-desfazer-fechar.sql` à mão).

- O `30-fechar.sql` **recusa rodar** se `criar_pedido_natal` não existir: ele só pode ir **depois** do passo 2.
- Se algo parar depois do fechamento: rode `39-desfazer-fechar.sql`.

## Se precisar desfazer a Etapa 2 (`19-desfazer-somar.sql`)

- Só funciona com o fechamento desfeito (rode antes o `39-desfazer-fechar.sql`, se o 30 foi aplicado), e **não**
  deve ser rodado com o site novo no ar.
- O 19 **apaga** `criar_pedido_natal_publico` (ela depende de `cliente_do_checkout`). O histórico de migrations não
  vai reaplicá-la sozinho. Depois de reaplicar os scripts 10 a 14, rode **à mão** no SQL Editor:
  `supabase/migrations/20261203110000_natal_pedido.sql`.

---

## Itens conhecidos (não impedem o lançamento)

- **Vários recheios por cookie**: o cliente pode escolher mais de um recheio no mesmo cookie lembrança. Se quiser
  no máximo 1, é preciso ajustar.
- **Data de retirada**: se a primeira data possível já for depois de 24/12, o campo de data fica sem mensagem
  explicando.
- **Telas muito estreitas (320px)**: o nome da loja no cabeçalho aparece cortado.
- **Produto de Natal fora da página de Natal**: o banco recusa produto de Natal no checkout do delivery e no pedido
  de Eventos (`criar_pedido_evento`), que não conferem encerramento, prazo nem o limite de 24/12 e confiam no preço
  enviado. Balcão, mesa, totem e iFood seguem livres (a equipe pode vender a sobra no balcão no mesmo dia).
- **Totem/mesa pela internet**: `criar_pedido_completo_publico` com origem `totem` ou `mesa` confia no preço enviado
  pelo aparelho e não passa por essa trava. É a mesma brecha que essa função já tem para qualquer produto (anterior ao
  Natal, fica para a Etapa 2).
