// sem MP_WEBHOOK_SECRET: o aviso é aceito sem assinatura, mas o pagamento é sempre buscado na API
process.env.MP_ACCESS_TOKEN = 'APP_USR-x';
delete process.env.MP_WEBHOOK_SECRET;
process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'k';
const assert = require('assert');

const chamadas = [];
global.fetch = async (url, op = {}) => {
  chamadas.push([String(url), op.method || 'GET']);
  if (String(url).startsWith('https://api.mercadopago.com/v1/payments/')) {
    return { ok: true, json: async () => ({ id: 987, status: 'approved', external_reference: '11111111-2222-4333-8444-555555555555', transaction_amount: 100, payment_method_id: 'pix' }) };
  }
  if ((op.method || 'GET') === 'GET') return { ok: true, json: async () => [{ total: 100, status: 'Aguardando pagamento' }] };
  return { ok: true, json: async () => ({}) };
};
const handler = require('../api/mp/webhook.js');
const res = () => { const o = { code: 0, setHeader() {}, status(c) { o.code = c; return o; }, end() { return o; } }; return o; };

(async () => {
  // formato antigo da notification_url: ?topic=payment&id=987, sem x-signature
  let r = res();
  await handler({ method: 'POST', url: '/api/mp/webhook?topic=payment&id=987', headers: {}, body: {} }, r);
  assert.strictEqual(r.code, 200);
  assert.ok(chamadas.some(([u]) => u.endsWith('/v1/payments/987')), 'não buscou o pagamento na API');
  const patch = chamadas.find(([u, m]) => m === 'PATCH');
  assert.ok(patch && patch[0].includes('11111111-2222-4333-8444-555555555555'), 'não atualizou o pedido');

  // id que não é de pagamento não chega a chamar a API
  chamadas.length = 0;
  r = res();
  await handler({ method: 'POST', url: '/api/mp/webhook', headers: {}, body: { type: 'payment', data: { id: '../x' } } }, r);
  assert.strictEqual(r.code, 200);
  assert.strictEqual(chamadas.length, 0);
  console.log('ok: sem segredo, aviso confere o pagamento na API e atualiza o pedido');
})();
