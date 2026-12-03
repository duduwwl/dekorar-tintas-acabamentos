-- Permissões do servidor (Vercel Functions api/mp/*, chave secreta = papel service_role).
-- Este projeto do Supabase não dá GRANT automático ao service_role: sem isto o
-- pagamento responde 502 "catalogo" (permission denied for table products).
-- Só o que as funções usam. Pode rodar de novo.

grant usage on schema public to service_role;
grant select on public.products to service_role;                      -- preço de verdade
grant select, insert, update on public.orders to service_role;        -- cria o pedido e o webhook atualiza
grant insert on public.order_items to service_role;                   -- itens do pedido
grant select, insert, update on public.payments to service_role;      -- registro do pagamento (upsert)
