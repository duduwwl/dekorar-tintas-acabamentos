-- Pagamentos (Mercado Pago) + correções de segurança.
-- Rodar no SQL Editor do Supabase DEPOIS de schema.sql, permissoes.sql, seguranca.sql
-- e site_settings.sql. Pode rodar de novo sem estragar nada.

begin;

-- ---------- 1. Colunas de pagamento no pedido ----------

alter table public.orders add column if not exists payment_provider      text;
alter table public.orders add column if not exists payment_preference_id text;
alter table public.orders add column if not exists payment_id            text;
alter table public.orders add column if not exists payment_status        text;
alter table public.orders add column if not exists payment_method        text;
alter table public.orders add column if not exists paid_at               timestamptz;

create index if not exists idx_orders_payment_id on public.orders(payment_id);

-- 'Aguardando pagamento' e 'Pago' entram na lista de status permitidos
alter table public.orders drop constraint if exists orders_limites;
alter table public.orders add constraint orders_limites check (
  char_length(customer_name) between 2 and 80
  and char_length(coalesce(order_number, '')) <= 20
  and char_length(coalesce(customer_phone, '')) <= 20
  and char_length(coalesce(customer_city, '')) <= 60
  and char_length(coalesce(delivery, '')) <= 60
  and char_length(coalesce(payment, '')) <= 60
  and char_length(coalesce(shipping_carrier, '')) <= 40
  and char_length(coalesce(shipping_tracking, '')) <= 60
  and char_length(coalesce(shipping_notes, '')) <= 300
  and char_length(coalesce(payment_provider, '')) <= 20
  and char_length(coalesce(payment_preference_id, '')) <= 80
  and char_length(coalesce(payment_id, '')) <= 40
  and char_length(coalesce(payment_status, '')) <= 40
  and char_length(coalesce(payment_method, '')) <= 40
  and total between 0 and 100000
  and status in ('Novo', 'Aguardando pagamento', 'Pago', 'Separação', 'Pronto', 'Enviado', 'Entregue', 'Cancelado')
) not valid;

-- ---------- 2. Registro dos pagamentos ----------
-- Só o servidor (service role) grava aqui. O painel (authenticated + admin) lê.

create table if not exists public.payments (
  provider      text not null default 'mercadopago',
  payment_id    text not null,
  order_id      uuid references public.orders(id) on delete set null,
  status        text,
  status_detail text,
  method        text,
  amount        numeric(10,2) not null default 0,
  raw           jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (provider, payment_id)
);

create index if not exists idx_payments_order on public.payments(order_id);

alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

drop policy if exists payments_admin_read on public.payments;
create policy payments_admin_read on public.payments
  for select to authenticated using (public.is_admin());

-- o visitante nunca escreve nem lê: quem grava é a Vercel Function com a service key,
-- que passa por cima do RLS por ser service_role.

-- ---------- 3. O visitante não cria mais pedido pago por conta própria ----------
-- Pedido do site (WhatsApp) continua 'Novo'; pedido com pagamento nasce no servidor.

drop policy if exists "orders_insert" on public.orders;
create policy "orders_insert" on public.orders for insert to anon, authenticated with check (
  status = 'Novo'
  and payment_id is null
  and payment_status is null
  and paid_at is null
  and shipping_tracking is null
  and shipping_estimate is null
  and created_at between now() - interval '5 minutes' and now() + interval '5 minutes'
);

-- as colunas de pagamento ficam fora do GRANT de insert da chave pública
revoke insert on public.orders from anon, authenticated;
grant insert (id, order_number, customer_name, customer_phone, customer_city, delivery, payment, total, shipping_carrier, shipping_notes)
  on public.orders to anon, authenticated;

-- ---------- 4. Correção: textos e cores do site só para admin ----------
-- Antes, QUALQUER conta logada no Supabase (inclusive uma criada por um estranho)
-- podia reescrever os textos, as cores e as fotos da home.

drop policy if exists site_settings_write on public.site_settings;
create policy site_settings_write on public.site_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

revoke update on public.site_settings from anon;

-- teto de tamanho: a linha "home" não serve de depósito de dados
alter table public.site_settings drop constraint if exists site_settings_tamanho;
alter table public.site_settings add constraint site_settings_tamanho check (
  pg_column_size(data) < 400000
) not valid;

commit;

-- Depois de rodar, confirme:
--   select tablename, policyname, roles, cmd from pg_policies where schemaname = 'public' order by tablename;
