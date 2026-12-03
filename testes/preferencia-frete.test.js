// preferência: frete por cidade cobrado no servidor e cada forma de pagamento abre só ela
process.env.MP_ACCESS_TOKEN = 'APP_USR-x';
process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'k';
const assert = require('assert');
const CPF = '529.982.247-25';  // CPF de teste válido (dígitos conferem)

let mpCorpo = null, pedido = null;
global.fetch = async (url, op = {}) => {
  url = String(url);
  if (url.includes('/rest/v1/products')) return { ok: true, json: async () => [{ id: 'p1', name: 'Produto', price: 100, active: true }] };
  if (url.endsWith('/rest/v1/orders') && op.method === 'POST') { pedido = JSON.parse(op.body); return { ok: true }; }
  if (url.includes('/checkout/preferences')) { mpCorpo = JSON.parse(op.body); return { ok: true, json: async () => ({ id: 'pref', init_point: 'https://www.mercadopago.com.br/x' }) }; }
  return { ok: true, json: async () => ({}) };
};
const handler = require('../api/mp/preference.js');
const res = () => { const o = { code: 0, body: null, setHeader() {}, status(c) { o.code = c; return o; }, json(b) { o.body = b; return o; }, end() { return o; } }; return o; };
const chamar = async corpo => { const r = res(); await handler({ method: 'POST', body: corpo }, r); return r; };

(async () => {
  // entrega em Varginha: R$ 39,90 de frete entra no Mercado Pago e no total do pedido
  let r = await chamar({ items: [{ id: 'p1', qty: 1 }], delivery: 'Entrega Dekorar', customer: { cpf: CPF, city: 'Varginha' }, payment_method: 'pix' });
  assert.strictEqual(r.code, 200);
  assert.strictEqual(r.body.total, 139.9);
  assert.ok(mpCorpo.items.some(i => i.id === 'frete' && i.unit_price === 39.9));
  assert.strictEqual(pedido.total, 139.9);
  assert.ok(!mpCorpo.items.some(i => i.id === 'desconto-pix'), 'desconto Pix voltou');

  // retirada: sem frete
  r = await chamar({ items: [{ id: 'p1', qty: 2 }], delivery: 'Retirada na loja (Lavras)', customer: { cpf: CPF, city: 'Lavras' }, payment_method: 'cartao' });
  assert.strictEqual(r.body.total, 200);
  assert.deepStrictEqual(mpCorpo.payment_methods.excluded_payment_types.map(t => t.id), ['ticket', 'bank_transfer']);
  assert.strictEqual(mpCorpo.payment_methods.installments, 6);

  // boleto abre só boleto
  r = await chamar({ items: [{ id: 'p1', qty: 1 }], delivery: 'Retirada na loja (Lavras)', customer: { cpf: CPF, city: 'Lavras' }, payment_method: 'boleto' });
  assert.strictEqual(r.code, 200);
  assert.deepStrictEqual(mpCorpo.payment_methods.excluded_payment_types.map(t => t.id), ['credit_card', 'debit_card', 'bank_transfer']);
  assert.strictEqual(pedido.payment, 'Boleto (Mercado Pago)');

  // entrega para cidade sem tabela não é cobrada errado
  r = await chamar({ items: [{ id: 'p1', qty: 1 }], delivery: 'Entrega Dekorar', customer: { cpf: CPF, city: 'São Paulo' }, payment_method: 'pix' });
  assert.strictEqual(r.code, 400);

  // CPF obrigatório e conferido no servidor; vai para o pedido e para o Mercado Pago
  r = await chamar({ items: [{ id: 'p1', qty: 1 }], delivery: 'Retirada na loja (Lavras)', customer: { cpf: '111.111.111-11', city: 'Lavras' }, payment_method: 'pix' });
  assert.deepStrictEqual([r.code, r.body.erro], [400, 'cpf']);
  r = await chamar({ items: [{ id: 'p1', qty: 1 }], delivery: 'Retirada na loja (Lavras)', customer: { cpf: CPF, city: 'Lavras', email: 'a@b.com' }, payment_method: 'pix' });
  assert.strictEqual(pedido.customer_cpf, '52998224725');
  assert.strictEqual(pedido.customer_email, 'a@b.com');
  assert.deepStrictEqual(mpCorpo.payer.identification, { type: 'CPF', number: '52998224725' });
  console.log('ok: frete por cidade, sem desconto Pix, formas de pagamento separadas');
})();
