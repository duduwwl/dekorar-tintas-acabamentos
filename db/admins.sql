-- Conta da equipe que pode ver e editar pedidos na gerencia.html.
-- Sem uma linha aqui, is_admin() é falso e o RLS esconde todos os pedidos (a tela fica vazia).
insert into public.admins (email) values ('dekorar.acabamentos@gmail.com') on conflict do nothing;
