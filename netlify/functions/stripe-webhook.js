/**
 * POST /api/stripe-webhook, called by Stripe. Public, but every request must carry
 * Stripe's signature over the exact bytes received, from the last five minutes.
 *
 * Any answer but 2xx makes Stripe send the event again later.
 */
import Stripe from 'stripe'
import { handleEvent } from '../lib/checkout.js'
import { paymentMode, webhookSecret } from '../lib/payments.js'

const answer = (text, status) => new Response(text, { status, headers: { 'Cache-Control': 'no-store' } })

export default async (req, context) => {
  if (req.method !== 'POST') return answer('Method not allowed', 405)
  const mode = paymentMode()
  if (!['test', 'live'].includes(mode)) return answer('Payments are not on for this site', 503)

  let event
  try {
    event = Stripe.webhooks.constructEvent(await req.text(), req.headers.get('stripe-signature') ?? '', webhookSecret())
  } catch {
    return answer('Invalid signature', 400)
  }
  if (event.livemode !== (mode === 'live')) return answer('Wrong Stripe mode', 400)
  try {
    await handleEvent(event, context)
    return answer('ok', 200)
  } catch (err) {
    console.error('stripe-webhook failed:', event.type, err.type ?? err.name)
    return answer('Try again', 500)
  }
}

export const config = { path: '/api/stripe-webhook' }
