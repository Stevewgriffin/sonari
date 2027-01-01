/** An owner-only Stripe sandbox demonstration, independent of Sonari orders. */
import { adminOnly } from '../lib/admin-auth.js'
import { AMOUNT, CURRENCY, stripe } from '../lib/payments.js'
import { deployContext, json, trustedOrigin } from '../lib/runtime.js'

export default adminOnly(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)
  if (!['deploy-preview', 'branch-deploy'].includes(deployContext())) {
    return json({ error: 'This demonstration is available on the testing site only.' }, 403)
  }
  const origin = trustedOrigin(req)
  if (!origin) return json({ error: 'Open the Netlify testing address to use this demonstration.' }, 403)
  if (!/^(sk|rk)_test_\w+$/.test(process.env.STRIPE_SECRET_KEY || '')) {
    return json({ error: 'Connect a Stripe sandbox test key in Netlify first. You can still review the example order.' }, 503)
  }
  try {
    // Deliberately no Sonari order metadata, customer email or order ID.
    // Even a successful sandbox payment cannot start order fulfillment.
    const session = await stripe().checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: [{
        quantity: 1,
        price_data: {
          currency: CURRENCY, unit_amount: AMOUNT,
          product_data: { name: 'Sonari Song Card', description: 'One original personalized song and its digital Song Card.' },
        },
      }],
      adaptive_pricing: { enabled: false },
      success_url: origin + '/admin?checkoutPreview=returned',
      cancel_url: origin + '/admin?checkoutPreview=canceled',
    })
    const url = new URL(session.url)
    if (session.livemode !== false || session.amount_total !== AMOUNT || session.currency !== CURRENCY ||
        url.origin !== 'https://checkout.stripe.com' || url.username || url.password) {
      return json({ error: 'Stripe did not return a valid test checkout. Nothing was sent to Sonari.' }, 502)
    }
    return json({ url: url.href })
  } catch (err) {
    console.error('checkout preview failed:', err.type ?? err.name, err.code ?? '')
    return json({ error: 'Could not open Stripe test checkout. Check the sandbox key and its Checkout Sessions permission.' }, 502)
  }
})

export const config = { path: '/api/checkout-preview', rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] } }
