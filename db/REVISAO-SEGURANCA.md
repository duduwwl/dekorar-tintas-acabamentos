# Revisão do banco e das proteções — dezembro/2026

Revisão completa do banco (Supabase/Postgres), das chaves usadas no navegador, das
políticas RLS, dos cabeçalhos da Vercel e do caminho novo de pagamento.

Observação: o banco do site **não é da Locaweb**. A Locaweb é só o registrador do
domínio `lojadekorar.com.br`. O banco é o projeto Supabase `thigiczpwmyugwlynfwy`.

## O que estava certo

- RLS ligado nas sete tabelas; `grant` por coluna, não por tabela inteira.
- Painel só para quem está em `public.admins` com e-mail confirmado (`public.is_admin()`),
  e a tabela `admins` sem nenhuma permissão para `anon`/`authenticated`.
- Visitante só cria pedido `'Novo'`, sem rastreio nem previsão; `created_at` dentro de ±5 min.
- Limites de tamanho e de valor em todo campo preenchido pelo visitante.
- Limite por IP (5 envios / 10 min) com hash do IP, teto de 300/hora, 60 itens por pedido.
- `security definer` sempre com `set search_path = ''` (bloqueia sequestro de schema).
- Nenhum `delete` liberado para a chave pública. Nenhuma chave secreta no repositório.
- Cabeçalhos da Vercel: HSTS com preload, CSP sem `unsafe-eval`, `frame-ancestors 'none'`,
  `X-Frame-Options: DENY`, Permissions-Policy fechada, `gerencia.html` com `noindex` e `no-store`.
- `db.js` e `cms.js` só aceitam imagem de caminho do próprio site: uma linha adulterada
  no banco não carrega arquivo de fora.

## Falhas encontradas e corrigidas (`db/pagamentos.sql`)

1. **Textos, cores e fotos da home abertos a qualquer conta logada.** A política
   `site_settings_write` era `to authenticated using (true)`: se o cadastro por e-mail
   estiver aberto no Supabase, um estranho criava uma conta e reescrevia a home inteira
   (inclusive trocando fotos por URLs externas). Agora exige `public.is_admin()`.
2. **`site_settings` sem teto de tamanho:** a linha `home` servia de depósito.
   Agora `pg_column_size(data) < 400 kB`.
3. **Pedido com dados de pagamento vindos do navegador.** Com o Mercado Pago entrando,
   a chave pública podia gravar `payment_id`, `payment_status` e `paid_at`. Essas colunas
   saíram do `grant insert` da chave pública e a política de insert exige que fiquem nulas:
   só o servidor marca pedido como pago.

## Riscos que continuam (decisão sua, não bug)

- **Preço de `order_items` vem do navegador** no fluxo antigo (pedido via WhatsApp).
  Serve para conferência manual, e a equipe confirma o valor. No fluxo do Mercado Pago
  o preço vem do banco, calculado no servidor — o navegador não manda valor nenhum.
- **Estoque (`inventory`) é de leitura pública.** Quem souber da API vê o estoque das
  duas lojas. Se incomodar, trocar por uma view que só mostra "disponível / sem estoque".
- **Login do painel sem segundo fator.** O Supabase permite MFA; ativar quando quiser.
- **Cadastro aberto no Supabase Auth:** não dá acesso a nada (tudo passa por `is_admin()`),
  mas o ideal é desligar "Enable email signups" no painel do Supabase, já que só a equipe loga.
- **Token do admin em `sessionStorage`:** XSS roubaria a sessão. A CSP é estreita e não
  há script de terceiros, então o risco é baixo.

## Checagem depois de rodar o SQL

```sql
select tablename, policyname, roles, cmd from pg_policies where schemaname = 'public' order by tablename;
select grantee, table_name, privilege_type, column_name
  from information_schema.column_privileges
 where table_schema = 'public' and grantee in ('anon','authenticated') order by table_name, grantee;
```

Esperado: nenhuma política `using (true)` para `authenticated` fora das de leitura pública,
e nenhum `insert` de `anon` em coluna de pagamento.
