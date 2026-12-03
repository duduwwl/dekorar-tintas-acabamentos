-- E-mail e CPF do cliente no pedido (checkout pede os dois).
-- O site só ESCREVE estas colunas; ler, só a equipe (policy orders_admin_read). Pode rodar de novo.

alter table public.orders add column if not exists customer_email text;
alter table public.orders add column if not exists customer_cpf text;

do $$ begin
  alter table public.orders add constraint orders_cpf_formato check (customer_cpf is null or customer_cpf ~ '^\d{11}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.orders add constraint orders_email_tamanho check (customer_email is null or length(customer_email) <= 120);
exception when duplicate_object then null; end $$;

grant insert (customer_email, customer_cpf) on public.orders to anon, authenticated;   -- pedido "pagar ao receber"
grant select (customer_email, customer_cpf) on public.orders to authenticated;         -- painel (RLS: só admin)
