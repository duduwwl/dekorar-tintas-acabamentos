/* Mercado Pago — webhook de notificações.
   Confere a assinatura (x-signature), busca o pagamento na API do Mercado Pago
   (nunca confia no corpo do aviso) e atualiza o pedido no banco.

   Variáveis necessárias:
     MP_ACCESS_TOKEN        token privado da aplicação
     MP_WEBHOOK_SECRET      "chave secreta" do webhook (Mercado Pago → Suas integrações → Webhooks)
     SUPABASE_URL
     SUPABASE_SERVICE_KEY
*/
'use strict';

const crypto = require('crypto');

const STATUS_PEDIDO = {
  approved: 'Separação',
  pending: 'Aguardando pagamento',
  in_process: 'Aguardando pagamento',
  authorized: 'Aguardando pagamento',
  in_mediation: 'Aguardando pagamento',
  rejected: 'Cancelado',
  cancelled: 'Cancelado',
  refunded: 'Cancelado',
  charged_back: 'Cancelado'
};

function config() {
  const { MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET, SUPABASE_URL, SUPABASE_SERVICE_KEY } = process.env;
  if (!MP_ACCESS_TOKEN || !SUPABASE_URL || !SUPABASE_SERVICE_KEY) return null;
  // sem MP_WEBHOOK_SECRET (webhook não cadastrado no painel) a assinatura não é conferida;
  // continua seguro porque o pagamento é sempre buscado na API com o nosso token
  return { token: MP_ACCESS_TOKEN, secret: MP_WEBHOOK_SECRET || null, supa: SUPABASE_URL.replace(/\/$/, ''), key: SUPABASE_SERVICE_KEY };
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

// manifesto do Mercado Pago: id:<data.id>;request-id:<x-request-id>;ts:<ts>;
function assinaturaOk(req, idRecurso, secret) {
  const bruto = String(req.headers['x-signature'] || '');
  const requestId = String(req.headers['x-request-id'] || '');
  const partes = Object.fromEntries(bruto.split(',').map(p => {
    const i = p.indexOf('=');
    return i < 0 ? ['', ''] : [p.slice(0, i).trim(), p.slice(i + 1).trim()];
  }));
  const ts = partes.ts, v1 = partes.v1;
  if (!ts || !v1 || !idRecurso) return false;
  // aviso velho (mais de 5 min) não vale: evita reenvio de uma notificação capturada
  const quando = Number(ts) > 1e12 ? Number(ts) : Number(ts) * 1000;
  if (!Number.isFinite(quando) || Math.abs(Date.now() - quando) > 5 * 60 * 1000) return false;

  const manifesto = `id:${String(idRecurso).toLowerCase()};${requestId ? `request-id:${requestId};` : ''}ts:${ts};`;
  const esperado = crypto.createHmac('sha256', secret).update(manifesto).digest('hex');
  const a = Buffer.from(esperado, 'utf8'), b = Buffer.from(v1, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }

  const c = config();
  if (!c) return res.status(503).end();

  let corpo;
  try { corpo = await lerCorpo(req); } catch { return res.status(400).end(); }

  // aviso pela notification_url da preferência pode vir no formato antigo (?topic=payment&id=…)
  const q = new URL(req.url, 'http://x').searchParams;
  const idPagamento = String((corpo.data && corpo.data.id) || corpo.id || q.get('data.id') || q.get('id') || '');
  const tipo = String(corpo.type || corpo.topic || q.get('type') || q.get('topic') || '');
  if (!/^\d{1,30}$/.test(idPagamento)) return res.status(200).end();  // id de pagamento é numérico

  if (c.secret && !assinaturaOk(req, idPagamento, c.secret)) return res.status(401).end();
  // só pagamento interessa; o resto é aceito para o Mercado Pago não reenviar
  if (!/payment/i.test(tipo)) return res.status(200).end();

  let pg;
  try {
    const r = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(idPagamento)}`, {
      headers: { Authorization: `Bearer ${c.token}` }
    });
    if (!r.ok) throw new Error(`payment ${r.status}`);
    pg = await r.json();
  } catch {
    return res.status(502).end();   // o Mercado Pago tenta de novo
  }

  const ref = String(pg.external_reference || '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref)) return res.status(200).end();

  const headers = { apikey: c.key, Authorization: `Bearer ${c.key}`, 'Content-Type': 'application/json' };
  const aprovado = pg.status === 'approved';

  // registro do pagamento (uma linha por pagamento; repetição não duplica)
  await fetch(`${c.supa}/rest/v1/payments`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      provider: 'mercadopago',
      payment_id: String(pg.id),
      order_id: ref,
      status: String(pg.status || '').slice(0, 40),
      status_detail: String(pg.status_detail || '').slice(0, 80),
      method: String(pg.payment_method_id || '').slice(0, 40),
      amount: Number(pg.transaction_amount) || 0,
      raw: { id: pg.id, status: pg.status, status_detail: pg.status_detail, date_approved: pg.date_approved || null, payment_type_id: pg.payment_type_id || null }
    })
  }).catch(() => { /* o pedido ainda é atualizado abaixo */ });

  // conferência de valor: pagamento menor que o pedido não libera a separação
  let pedido = null;
  try {
    const r = await fetch(`${c.supa}/rest/v1/orders?id=eq.${ref}&select=total,status`, { headers });
    if (r.ok) pedido = (await r.json())[0] || null;
  } catch { /* segue com o que veio do Mercado Pago */ }

  const valorBate = !pedido || Number(pg.transaction_amount) + 0.01 >= Number(pedido.total);
  const status = aprovado && !valorBate ? 'Aguardando pagamento' : (STATUS_PEDIDO[pg.status] || 'Aguardando pagamento');

  const r = await fetch(`${c.supa}/rest/v1/orders?id=eq.${ref}`, {
    method: 'PATCH', headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify({
      status,
      payment_provider: 'mercadopago',
      payment_id: String(pg.id),
      payment_status: String(pg.status || '').slice(0, 40),
      payment_method: String(pg.payment_method_id || '').slice(0, 40),
      paid_at: aprovado && valorBate ? (pg.date_approved || new Date().toISOString()) : null
    })
  });
  if (!r.ok) return res.status(502).end();

  return res.status(200).end();
};
