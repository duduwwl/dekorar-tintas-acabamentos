/* Dekorar — ponte com o Mercado Pago (Checkout Pro).
   O navegador manda só o que o cliente escolheu; preço e total são calculados no servidor
   (api/mp/preference.js). Sem as credenciais configuradas na Vercel, a API responde 503
   e o checkout segue no fluxo atual (resumo pelo WhatsApp). */
(() => {
  'use strict';

  // devolve a URL do Mercado Pago, ou null quando o pagamento online está desligado
  async function iniciar(order) {
    const items = (order.items || []).map(it => ({ id: it.id, qty: it.qty, color_name: it.color_name || null, color_hex: it.color_hex || null }));
    if (!items.length) return null;
    try {
      const r = await fetch('/api/mp/preference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items,
          customer: { name: order.customer?.name, phone: order.customer?.phone, email: order.customer?.email, cpf: order.customer?.cpf, city: order.customer?.city },
          delivery: order.delivery,
          address: order.address,
          payment_method: { pix: 'pix', boleto: 'boleto' }[order.payMethod] || 'cartao'
        })
      });
      if (!r.ok) return null;             // 503 (desligado), 409 (sem preço), 502 (erro): mantém o fluxo antigo
      const j = await r.json();
      return typeof j.url === 'string' && /^https:\/\/(www\.)?mercadopago\./.test(j.url) ? j : null;
    } catch {
      return null;
    }
  }

  window.DekorarPagamento = { iniciar };
})();
