# Mercado Pago — o que falta para ligar

O código já está no ar junto com o site; ele só acorda quando as variáveis existem.
Sem elas, `/api/mp/preference` responde 503 e o checkout continua como hoje
(resumo pelo WhatsApp). Nada quebra no meio.

## 1. Banco

No SQL Editor do Supabase, rodar `db/pagamentos.sql` (depois de `schema.sql`,
`permissoes.sql`, `seguranca.sql` e `site_settings.sql`). Cria `public.payments`,
as colunas de pagamento em `orders` e fecha os buracos listados em `REVISAO-SEGURANCA.md`.
Depois, `db/servidor.sql`: este projeto não dá permissão automática ao `service_role`, e sem
ela o pagamento responde `502 catalogo` (permission denied for table products).

## 2. Preços de verdade no banco

O servidor **recusa cobrar** produto com `price = 0` ou `active = false`
(`409 produto-sem-preco`). Antes de ligar, ajustar os preços em `public.products`
pela área da equipe ou por SQL. Preço demonstrativo = pedido não vai para o checkout.

## 3. Variáveis na Vercel

Settings → Environment Variables (produção). Já criadas:

| Variável | Valor |
|---|---|
| `SUPABASE_URL` | `https://thigiczpwmyugwlynfwy.supabase.co` |
| `SITE_URL` | `https://lojadekorar.com.br` |

Faltam (marcar como **Sensitive**, nunca comitar):

| Variável | Onde pegar |
|---|---|
| `MP_ACCESS_TOKEN` | Mercado Pago → Suas integrações → sua aplicação → Credenciais de **produção** → Access token (`APP_USR-…`) |
| `MP_WEBHOOK_SECRET` | Opcional. Mesma tela → Webhooks → "Assinatura secreta". Sem ela, o aviso chega pela `notification_url` de cada compra e a assinatura não é conferida (o pagamento continua sendo buscado na API com o token). Coloque assim que cadastrar o webhook. |
| `SUPABASE_SERVICE_KEY` | Supabase → Project Settings → API Keys → `service_role` |

A `service_role` passa por cima do RLS: ela só existe dentro da função na Vercel.
Nunca colocar em arquivo do site nem em variável com prefixo público.

## 4. Webhook no Mercado Pago

URL: `https://lojadekorar.com.br/api/mp/webhook` — evento **Pagamentos**.
A função confere a assinatura `x-signature` (HMAC-SHA256 do manifesto
`id:…;request-id:…;ts:…;`), recusa aviso com mais de 5 minutos e **nunca** confia no
corpo do aviso: busca o pagamento em `api.mercadopago.com/v1/payments/<id>`.

## 5. Teste antes de abrir

1. Credenciais de **teste** primeiro (`TEST-…`): o código usa `sandbox_init_point` quando
   não há `init_point`.
2. Comprar um produto com preço real → deve abrir o Mercado Pago com o total certo.
3. Pagar aprovado → o pedido vira `Separação` com `paid_at` preenchido, e aparece uma
   linha em `public.payments`.
4. Conferir que um pagamento menor que o total **não** libera o pedido
   (fica em `Aguardando pagamento`).
5. Só então trocar para as credenciais de produção.

## Como o valor é protegido

- O navegador manda só `id`, `qty` e a cor. Preço, frete, desconto Pix e total são
  calculados em `api/mp/preference.js` com os preços lidos do banco.
- O pedido é gravado antes do checkout, com `status = 'Aguardando pagamento'`, e o
  `external_reference` da preferência é o `id` (uuid) desse pedido.
- `X-Idempotency-Key` = o mesmo uuid: dois cliques não criam duas preferências.
- O webhook compara `transaction_amount` com `orders.total` antes de liberar.
- A chave pública do site não tem permissão de escrever nenhuma coluna de pagamento.

## Nenhum dado de cartão passa pelo site

Checkout Pro: o cliente digita o cartão no domínio do Mercado Pago. O site nunca vê,
nem guarda, número de cartão, CVV ou CPF — por isso o escopo de PCI continua mínimo.
Se um dia quiser o formulário dentro do site (Payment Brick), a CSP precisa liberar
`https://sdk.mercadopago.com` e isso traz o PCI SAQ A-EP junto: não recomendo.
