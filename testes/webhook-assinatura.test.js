// confere sÃ³ a validaÃ§Ã£o de assinatura do webhook
const crypto = require('crypto');
process.env.MP_ACCESS_TOKEN = 'TEST-x';
process.env.MP_WEBHOOK_SECRET = 'segredo';
process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'k';
const handler = require('../api/mp/webhook.js');

const assert = require('assert');
function req(sig, reqId = 'r1') {
  return { method: 'POST', url: '/api/mp/webhook', headers: { 'x-signature': sig, 'x-request-id': reqId }, body: { type: 'payment', data: { id: '123' } } };
}
function res() {
  const o = { code: 0, setHeader() {}, status(c) { o.code = c; return o; }, end() { return o; }, json() { return o; } };
  return o;
}
const ts = Date.now();
const v1 = crypto.createHmac('sha256', 'segredo').update(`id:123;request-id:r1;ts:${ts};`).digest('hex');

(async () => {
  let r = res();
  await handler(req(`ts=${ts},v1=${v1}`), r);
  assert.notStrictEqual(r.code, 401, 'assinatura boa foi recusada');
  console.log('assinatura valida passou (codigo', r.code, '= tentou buscar o pagamento)');

  r = res();
  await handler(req(`ts=${ts},v1=${'0'.repeat(64)}`), r);
  assert.strictEqual(r.code, 401, 'assinatura errada passou!');

  r = res();
  const velho = ts - 10 * 60 * 1000;
  const v1velho = crypto.createHmac('sha256', 'segredo').update(`id:123;request-id:r1;ts:${velho};`).digest('hex');
  await handler(req(`ts=${velho},v1=${v1velho}`), r);
  assert.strictEqual(r.code, 401, 'aviso velho passou!');

  console.log('ok: assinatura errada e aviso velho recusados com 401');
})();

