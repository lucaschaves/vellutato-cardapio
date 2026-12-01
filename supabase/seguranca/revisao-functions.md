# Revisão das Edge Functions (etapa 2, tarefa 9) — 2026-12-01

Todas usam a **chave de serviço**, que ignora as regras do banco. Pergunta para cada uma: quem chama, o que
aceita, o que altera e o que devolve. Testes: `supabase/functions/_testes/etapa2_deno_test.ts` (roda a função real com
banco, Asaas, Meta e ViaCEP simulados):

    $env:DENO_NO_PACKAGE_JSON='1'
    cd supabase/functions
    deno test --no-config --no-lock --allow-env --allow-read --allow-sys _testes/etapa2_deno_test.ts

**Nada foi publicado.** Os testes não falam com Asaas, Meta nem com um banco de verdade.

| Função | Quem chama | Altera / devolve | Situação |
|---|---|---|---|
| `criar-checkout-asaas` | qualquer um com o id do pedido | cria cobrança; grava CPF (se faltava) e id do checkout; devolve o link | **Corrigida** (não lê cadastro nem endereços; ignora `cliente_id`). Ver "em aberto" 1 |
| `confirmar-pagamento-asaas` | qualquer um com o id do pedido | marca pago **só se o Asaas confirmar**; credita cupom e pontos | **Corrigida:** não devolve o id da cobrança |
| `notificar-status-pedido` | painel | envia push e WhatsApp ao cliente | **Corrigida:** push só para inscrições do pedido |
| `webhook-whatsapp` | qualquer um (endereço público) | grava sessão e envia mensagem pelo WhatsApp da loja | **Corrigida:** exige a assinatura da Meta (antes não conferia nada) |
| `webhook-asaas` | Asaas, com token | marca pedido pago | Sem mudança; sem o token é recusada (testado) |
| `webhook-voa` | VOA, com token na URL | muda status, rastreio | Sem mudança; sem o token é recusada (testado) |
| `ifood-poll-pedidos` | tarefa agendada, com segredo | cria e atualiza pedidos e clientes do iFood | Sem mudança; sem o segredo é recusada (testado) |
| `asaas-callback` | qualquer um | só redireciona para a loja ou localhost | Sem mudança |
| `send-sms` | Auth do Supabase, com assinatura | envia SMS | Sem mudança. Ver "em aberto" 4 |
| `ifood-admin`, `voa-enviar-pedido` | painel | integrações | Sem mudança. Ver "antes de publicar" 2 |

## Antes de publicar
1. **`WHATSAPP_APP_SECRET`**: cadastrar (variável da função ou `integracoes_config`) com o "App Secret" do app da
   Meta **antes** de publicar a `webhook-whatsapp`. Sem ele, ela recusa todas as mensagens recebidas.
2. **"Verify JWT" ligado** em `notificar-status-pedido`, `voa-enviar-pedido` e `ifood-admin`. O código identifica
   o administrador lendo o token **sem conferir a assinatura** (`_shared/jwt.ts`); quem confere é o Supabase,
   quando essa opção está ligada. Desligada, um token forjado passaria. `config.toml` pede ligada; **conferir no
   painel da produção, já agora**, porque isso vale para o que está publicado hoje.
3. Publicar com os mesmos valores de `verify_jwt` do `config.toml`.

## Em aberto
1. `criar-checkout-asaas` ainda monta a página de pagamento com **nome, CPF, telefone e endereço do próprio
   pedido**. Quem tiver o id de um pedido **aguardando pagamento** (expira em minutos) consegue abrir essa página.
   Fechar exige pedir de novo o CPF e conferir com o do pedido (muda o "pagar novamente"). Decidir.
2. A mesma função aceita cancelar e refazer a cobrança de um pedido alheio aguardando pagamento (com o id), e as
   funções devolvem o texto do erro interno ao chamador.
3. Tipos: `deno check` aponta 4 erros em `criar-checkout-asaas` que já existiam antes.
4. `send-sms` fala com o provedor por **HTTP sem criptografia**: usuário, token e código viajam abertos. Já
   existia; o SMS não é usado enquanto o cadastro estiver desligado. Conferir se o provedor oferece HTTPS.
5. Em `criar-checkout-asaas`, quem tem o id do pedido pode cancelar a cobrança ativa, gravar o CPF (se estiver vazio) e
   escolher o e-mail da cobrança. Já existia.
6. Funções novas com o site antigo no ar: "pagar de novo" sem e-mail guardado no aparelho passa a falhar, e
   inscrições de aviso ligadas só ao cadastro deixam de receber. Publicar o site novo logo em seguida.

O fechamento do banco (`30-fechar.sql`) **não cobre as Edge Functions**: publicá-las é parte obrigatória do roteiro
(Task 11 do plano).
