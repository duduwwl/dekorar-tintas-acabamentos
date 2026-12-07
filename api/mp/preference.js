/* Mercado Pago — cria a preferência de pagamento (Checkout Pro).
   Roda no servidor (Vercel Function). O navegador manda só id, quantidade e cor:
   preço, frete, desconto e total são calculados aqui, a partir do banco.
   Sem as variáveis de ambiente configuradas, responde 503 e o site segue no fluxo do WhatsApp.

   Variáveis necessárias (Vercel → Settings → Environment Variables):
     MP_ACCESS_TOKEN        token privado da aplicação no Mercado Pago (APP_USR-…)
     SUPABASE_URL           https://<projeto>.supabase.co
     SUPABASE_SERVICE_KEY   service role key (nunca vai para o front)
     SITE_URL               https://lojadekorar.com.br
*/
'use strict';

const LIMITE_ITENS = 60;
const LIMITE_QTD = 999;
const TETO_TOTAL = 100000;      // mesmo teto do banco (orders_limites)
// taxa de entrega por cidade: os mesmos valores de FEES em assets/shop.js (mude nos dois)
const FRETE_CIDADE = { 'Lavras': 15, 'Três Corações': 15, 'Varginha': 39.9, 'Outra cidade': 59.9 };
const MEIOS = { pix: 'Pix (Mercado Pago)', cartao: 'Cartão (Mercado Pago)', boleto: 'Boleto (Mercado Pago)' };
const DESCONTO_PIX = 0;  // desconto Pix desligado (era 0.05)

// CPF com dígitos verificadores válidos; devolve só os 11 dígitos, ou null
function cpfValido(v) {
  const d = String(v || '').replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return null;
  for (let t = 9; t < 11; t++) {
    let s = 0;
    for (let i = 0; i < t; i++) s += d[i] * (t + 1 - i);
    if ((s * 10 % 11) % 10 !== Number(d[t])) return null;
  }
  return d;
}

const texto = (v, n) => (v == null ? null : String(v).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n) || null);

function config() {
  const { MP_ACCESS_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_KEY, SITE_URL } = process.env;
  if (!MP_ACCESS_TOKEN || !SUPABASE_URL || !SUPABASE_SERVICE_KEY) return null;
  return {
    token: MP_ACCESS_TOKEN,
    supa: SUPABASE_URL.replace(/\/$/, ''),
    key: SUPABASE_SERVICE_KEY,
    site: (SITE_URL || 'https://lojadekorar.com.br').replace(/\/$/, '')
  };
}

const supaHeaders = (c, extra) => ({
  apikey: c.key,
  Authorization: `Bearer ${c.key}`,
  'Content-Type': 'application/json',
  ...(c.ip ? { 'X-Forwarded-For': c.ip } : null),
  ...extra
});

// IP de quem está comprando, só o primeiro da cadeia e só se for um IP de verdade.
// Vai no X-Forwarded-For das chamadas ao Supabase para o limite por IP do banco
// (public.limita_envios) contar por visitante, e não por servidor da Vercel.
function ipDoCliente(req) {
  const h = req.headers || {};
  const bruto = String(h['x-real-ip'] || h['x-forwarded-for'] || '').split(',')[0].trim();
  if (/^[0-9.]{7,15}$/.test(bruto) || /^[0-9a-fA-F:]{3,45}$/.test(bruto)) return bruto;
  return null;
}

async function lerCorpo(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  let bruto = '';
  for await (const parte of req) {
    bruto += parte;
    if (bruto.length > 100000) throw new Error('corpo grande');
  }
  return bruto ? JSON.parse(bruto) : {};
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ erro: 'metodo' });
  }

  const c = config();
  if (!c) return res.status(503).json({ erro: 'pagamento-desligado' });
  c.ip = ipDoCliente(req);

  let corpo;
  try { corpo = await lerCorpo(req); } catch { return res.status(400).json({ erro: 'corpo' }); }

  const pedidos = Array.isArray(corpo.items) ? corpo.items.slice(0, LIMITE_ITENS) : [];
  if (!pedidos.length) return res.status(400).json({ erro: 'carrinho-vazio' });

  // o cliente só diz O QUE quer; quanto custa é do banco
  const linhas = [];
  for (const it of pedidos) {
    const id = texto(it && it.id, 80);
    const qty = Math.floor(Number(it && it.qty));
    if (!id || !Number.isFinite(qty) || qty < 1 || qty > LIMITE_QTD) return res.status(400).json({ erro: 'item-invalido' });
    linhas.push({ id, qty, color_name: texto(it.color_name, 60), color_hex: /^#[0-9A-Fa-f]{6}$/.test(String(it.color_hex || '')) ? it.color_hex : null });
  }

  const ids = [...new Set(linhas.map(l => l.id))];
  let produtos;
  try {
    const url = `${c.supa}/rest/v1/products?select=id,name,price,active&id=in.(${ids.map(encodeURIComponent).join(',')})`;
    const r = await fetch(url, { headers: supaHeaders(c) });
    if (!r.ok) throw new Error(`products ${r.status} ${(await r.text()).slice(0, 200)}`);
    produtos = new Map((await r.json()).map(p => [p.id, p]));
  } catch (e) {
    console.error('mp/preference catalogo:', e.message);  // status e resposta do Supabase, nunca a chave
    return res.status(502).json({ erro: 'catalogo' });
  }

  const itensMP = [];
  let subtotal = 0;
  for (const l of linhas) {
    const p = produtos.get(l.id);
    // produto fora do banco, desativado ou sem preço público não pode ser cobrado
    if (!p || p.active !== true) return res.status(409).json({ erro: 'produto-indisponivel', id: l.id });
    const preco = Number(p.price);
    if (!Number.isFinite(preco) || preco <= 0) return res.status(409).json({ erro: 'produto-sem-preco', id: l.id });
    subtotal += preco * l.qty;
    itensMP.push({
      id: l.id,
      title: String(p.name).slice(0, 160) + (l.color_name ? ` — ${l.color_name}` : ''),
      quantity: l.qty,
      unit_price: Number(preco.toFixed(2)),
      currency_id: 'BRL'
    });
    l.name = p.name;
    l.price = preco;
  }

  const cliente = corpo.customer || {};
  const cpf = cpfValido(cliente.cpf);
  if (!cpf) return res.status(400).json({ erro: 'cpf' });
  const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(cliente.email || '')) ? String(cliente.email).slice(0, 120) : null;
  const retirada = String(corpo.delivery || '').toLowerCase().includes('retirada');
  const frete = retirada ? 0 : FRETE_CIDADE[texto(cliente.city, 60)];
  if (frete === undefined) return res.status(400).json({ erro: 'cidade-entrega' });
  const pedido = String(corpo.payment_method || '').toLowerCase();
  const meio = MEIOS[pedido] ? pedido : 'cartao';
  const desconto = meio === 'pix' ? (subtotal + frete) * DESCONTO_PIX : 0;
  const total = Number((subtotal + frete - desconto).toFixed(2));
  if (!(total > 0) || total > TETO_TOTAL) return res.status(409).json({ erro: 'total-invalido' });

  if (frete > 0) itensMP.push({ id: 'frete', title: 'Entrega Dekorar', quantity: 1, unit_price: Number(frete.toFixed(2)), currency_id: 'BRL' });
  if (desconto > 0) itensMP.push({ id: 'desconto-pix', title: 'Desconto Pix (5%)', quantity: 1, unit_price: -Number(desconto.toFixed(2)), currency_id: 'BRL' });

  const numero =`DK${Date.now().toString().slice(-6)}`;
  const idPedido = (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : require('crypto').randomUUID();

  // 1) grava o pedido aguardando pagamento (fonte de verdade do valor)
  try {
    const r = await fetch(`${c.supa}/rest/v1/orders`, {
      method: 'POST', headers: supaHeaders(c, { Prefer: 'return=minimal' }),
      body: JSON.stringify({
        id: idPedido,
        order_number: numero,
        customer_name: texto(cliente.name, 80) || 'Cliente da loja online',
        customer_phone: texto(cliente.phone, 20),
        customer_email: email,
        customer_cpf: cpf,
        customer_city: texto(cliente.city, 60),
        delivery: texto(corpo.delivery, 60),
        payment: MEIOS[meio],
        total,
        status: 'Aguardando pagamento',
        payment_provider: 'mercadopago',
        payment_status: 'pending',
        shipping_carrier: retirada ? 'Retirada na Loja' : 'Caminhonete Dekorar',
        shipping_notes: texto(corpo.address, 300)
      })
    });
    if (!r.ok) throw new Error(`orders ${r.status}`);

    const itens = linhas.map(l => ({
      order_id: idPedido,
      product_id: l.id,
      product_name: String(l.name).slice(0, 160),
      qty: l.qty,
      unit_price: l.price,
      color_name: l.color_name,
      color_hex: l.color_hex
    }));
    const ri = await fetch(`${c.supa}/rest/v1/order_items`, {
      method: 'POST', headers: supaHeaders(c, { Prefer: 'return=minimal' }), body: JSON.stringify(itens)
    });
    if (!ri.ok) throw new Error(`order_items ${ri.status}`);
  } catch (e) {
    console.error('mp/preference pedido:', e.message);
    return res.status(502).json({ erro: 'pedido' });
  }

  // 2) cria a preferência no Mercado Pago
  try {
    const r = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${c.token}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': idPedido
      },
      body: JSON.stringify({
        items: itensMP,
        external_reference: idPedido,
        statement_descriptor: 'DEKORAR',
        payer: {
          name: texto(cliente.name, 80) || undefined,
          email: email || undefined,
          identification: { type: 'CPF', number: cpf }
        },
        // cada forma abre o Mercado Pago só com ela (bank_transfer = Pix, ticket = boleto)
        payment_methods: {
          pix: { excluded_payment_types: [{ id: 'credit_card' }, { id: 'debit_card' }, { id: 'ticket' }], installments: 1 },
          boleto: { excluded_payment_types: [{ id: 'credit_card' }, { id: 'debit_card' }, { id: 'bank_transfer' }], installments: 1 },
          cartao: { excluded_payment_types: [{ id: 'ticket' }, { id: 'bank_transfer' }], installments: 6 }
        }[meio],
        back_urls: {
          success: `${c.site}/produtos.html?pagamento=sucesso&pedido=${numero}`,
          pending: `${c.site}/produtos.html?pagamento=pendente&pedido=${numero}`,
          failure: `${c.site}/produtos.html?pagamento=falha&pedido=${numero}`
        },
        auto_return: 'approved',
        notification_url: `${c.site}/api/mp/webhook`
      })
    });
    const j = await r.json();
    const url = j.init_point || j.sandbox_init_point;
    if (!r.ok || !url) throw new Error(j.message || `preference ${r.status}`);

    await fetch(`${c.supa}/rest/v1/orders?id=eq.${idPedido}`, {
      method: 'PATCH', headers: supaHeaders(c, { Prefer: 'return=minimal' }),
      body: JSON.stringify({ payment_preference_id: texto(j.id, 80) })
    }).catch(() => { /* a preferência existe; o webhook reconcilia pelo external_reference */ });

    return res.status(200).json({ url, pedido: numero, total });
  } catch (e) {
    console.error('mp/preference mercadopago:', e.message);
    return res.status(502).json({ erro: 'mercadopago' });
  }
};
