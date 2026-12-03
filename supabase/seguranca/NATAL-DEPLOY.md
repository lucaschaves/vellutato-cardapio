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

## Ordem recomendada (siga os números; se um passo der erro, **pare**)

> **Segurança da ordem:** o site agora é tolerante. Se for publicado **antes** das migrations do Natal, nada quebra:
> `/eventos` e o aviso de Eventos repetem a consulta sem a coluna nova, o admin salva produto normal sem enviar
> campos de Natal, e o Natal simplesmente **fica escondido**. Mesmo assim, a ordem abaixo é a recomendada.
> Já a **Etapa 2** (passo 1) continua obrigatória **antes** do site: o site novo faz os pedidos pelas funções dela, e
> sem os scripts 10 a 14 e as Edge Functions **todo checkout para de funcionar**.

0. **Antes de começar:** escolha um horário de pouco movimento; faça um **backup** (painel do Supabase → Database →
   Backups) e confira que terminou. A **etapa 1** (`01-contencao.sql`) já deve estar na produção (os scripts 10 a 13
   param com "Aplique antes a etapa 1" se não estiver).

1. **Etapa 2 primeiro** (o Natal foi feito em cima dela e a `main` ainda não a tem; juntar o Natal publica junto o site
   da Etapa 2).
   1. SQL Editor, **um arquivo por vez**: `supabase/seguranca/10-somar-pedidos.sql`, `11-somar-conta.sql`,
      `12-somar-chat.sql`, `13-somar-cupons.sql`, `14-somar-checkout.sql`. Só somam; o site atual continua
      funcionando. "já existem. Nada foi alterado" = já aplicado, siga.
   2. Edge Functions (Terminal; veja `supabase/seguranca/revisao-functions.md` e `supabase/functions/README.md`):
      cadastre antes o `WHATSAPP_APP_SECRET` (a `webhook-whatsapp` recusa tudo sem ele); confira no painel que
      "Verify JWT" está ligado em `notificar-status-pedido`, `voa-enviar-pedido` e `ifood-admin`; publique:

      ```bash
      npx supabase functions deploy confirmar-pagamento-asaas --project-ref uhaapfxdxivmwhvnuyie
      npx supabase functions deploy notificar-status-pedido --project-ref uhaapfxdxivmwhvnuyie
      npx supabase functions deploy webhook-whatsapp --project-ref uhaapfxdxivmwhvnuyie
      ```

      (a `criar-checkout-asaas` é republicada no passo 4, depois das migrations.)

2. **As 4 migrations do Natal, nesta ordem** (as quatro que existem em `supabase/migrations`):
   1. `20261203100000_natal_estrutura.sql` (categorias, configuração, prazo de retirada)
   2. `20261203110000_natal_pedido.sql` (criação do pedido de Natal; precisa do 1 e do `14-somar-checkout.sql`)
   3. `20261203120000_natal_somente_pelo_checkout.sql` (checkout normal e pedido de Eventos recusam produto de Natal)
   4. `20261203130000_pedido_publico_evento_financeiro.sql` (página pública do pedido mostra "entrada paga / falta
      pagar na retirada"; só recria `obter_pedido_publico` se ela já existir, por isso vem depois do passo 1)

   Como aplicar (um dos dois): **Terminal**: `npx supabase migration list`, confira que as pendentes são só essas
   quatro, então `npm run db` (`supabase db push`); se aparecer pendente que você não reconhece, **pare**.
   **SQL Editor**: cole e rode cada arquivo, na ordem (podem ser repetidas sem estragar nada).
   Em banco novo (db reset, branch, CI) aplique `seguranca` 10 a 14 **antes** das migrations.

3. **Conferir o banco:** no SQL Editor rode `supabase/seguranca/natal-conferir.sql` (só leitura). Antes do seed
   (passo 6) a linha "Produtos de Natal cadastrados" mostra **ATENCAO** (0 produtos): isso é esperado. Todas as
   outras linhas devem sair **OK**; qualquer **FALTA**: volte ao passo correspondente e não avance.

4. **Republicar a Edge Function `criar-checkout-asaas`** (alterada no Natal: cobra exatamente o `valor_entrada` do
   banco, 50%):

   ```bash
   npx supabase functions deploy criar-checkout-asaas --project-ref uhaapfxdxivmwhvnuyie
   ```

5. **Publicar o site** (o Render publica sozinho a cada commit na `main`): junte a branch `natal` na `main` (leva junto a Etapa 2) e publique como de costume.
   Faça um pedido normal de teste (delivery ou retirada): precisa chegar ao pagamento; se falhar, reveja os passos 1 e 4.
   Atualize **todos** os totens, tablets e PWAs da loja (recarregar / reabrir o app).

6. **Só depois do site no ar: preparar o Natal (uma vez só).** Não faça antes: no site antigo os produtos de Natal
   apareceriam dentro de Eventos, `/admin/natal` não existe e salvar o produto no admin antigo apaga o peso.
   1. **Seed:** no SQL Editor rode `supabase/seeds/natal_produtos.sql` (categoria "Natal" + 13 produtos com preço,
      descrição e peso). **Uma vez só**: rodar de novo depois de renomear um produto no admin recria o nome antigo.
      Rode o `natal-conferir.sql` de novo: agora **tudo OK** (13 produtos, 3 categorias).
   2. **Recheios dos cookies lembrança:** ligue os adicionais de recheio aos dois produtos "Cookie lembrança
      tradicional saquinho" e "Cookie lembrança tradicional caixa", pelo admin (`/admin/estoque`) ou pelo SQL Editor:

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

   3. **Fotos:** no admin abra cada um dos 13 produtos de Natal, envie a foto e salve (o admin exige foto). Confira que
      "Medida (peso / volume)" continua preenchida (300 g, 90 g, 1,6 kg).
   4. **Ligar:** em `/admin/natal` marque **ativo** e escolha **encerra_em**. De fábrica o Natal vem **desligado**.

7. **Conferência final:**
   - [ ] Na home do delivery aparece o card de Natal (e o botão "Natal" no cabeçalho).
   - [ ] `/natal` mostra os 13 produtos, nas 3 categorias, cada um com o peso.
   - [ ] Um pedido de teste de Natal com **50%** chega ao Asaas e, antes de pagar, aparece como
         **aguardando_pagamento** (`select status, status_pagamento, total from pedidos order by criado_em desc limit 1;`).
         Cancele/apague o pedido de teste depois, como nos outros testes.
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
- **Produto de Natal fora da página de Natal**: o banco recusa produto de Natal no checkout do delivery e no pedido
  de Eventos (`criar_pedido_evento`), que não conferem encerramento, prazo nem o limite de 24/12 e confiam no preço
  enviado. Balcão, mesa, totem e iFood seguem livres (a equipe pode vender a sobra no balcão no mesmo dia).
- **Totem/mesa pela internet**: `criar_pedido_completo_publico` com origem `totem` ou `mesa` confia no preço enviado
  pelo aparelho e não passa por essa trava. É a mesma brecha que essa função já tem para qualquer produto (anterior ao
  Natal, fica para a Etapa 2).
