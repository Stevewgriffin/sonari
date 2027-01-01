/**
 * A customer's own unpaid or paid order. Public, but only with that order's token.
 *
 * GET  /api/checkout                         how this site takes orders right now
 * POST /api/checkout { token, action }
 *   view    the order; `returned: true` also asks Stripe whether it was paid
 *   pay     the address of Stripe's payment page
 *
 * Nothing sent here can mark an order paid or change its price.
 */
import { CheckoutError, customerView, orderForToken, refresh, startPayment } from '../lib/checkout.js'
import { paymentMode, paymentState } from '../lib/payments.js'
import { json } from '../lib/runtime.js'

export default async (req, context) => {
  if (req.method === 'GET') return json({ mode: paymentMode() })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  let body
  try { body = await req.json() } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  try {
    let record = await orderForToken(body?.token)
    if (!record) return json({ error: 'We could not find this order. Check that the link is complete.' }, 404)

    if (body.action === 'pay') {
      const result = await startPayment(record, `${new URL(req.url).origin}/order/${body.token}`, context)
      return json({ url: result.url ?? null, processing: Boolean(result.processing), order: customerView(result.record) })
    }
    if (body.action !== 'view') return json({ error: 'Unknown action.' }, 400)
    if (body.returned === true && paymentState(record.payment) === 'pending' && record.payment.session && paymentMode() === record.payment.mode) {
      // The page still opens if Stripe is slow; the webhook settles it anyway.
      record = await refresh(record.payment.session.id, context).catch(() => null) ?? record
    }
    return json({ order: customerView(record) })
  } catch (err) {
    if (err instanceof CheckoutError) return json({ error: err.message }, err.status)
    // Stripe's messages can repeat what was sent, so only the kind is logged
    console.error('checkout failed:', err.type ?? err.name, err.code ?? '')
    return json({ error: 'We could not reach the payment page. Your order is saved and this attempt was not completed. Please try again.' }, 502)
  }
}

export const config = { path: '/api/checkout', rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } }
