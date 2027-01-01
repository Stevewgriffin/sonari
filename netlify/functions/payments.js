/** GET /api/payments: money totals for the dashboard. Admins only; changes nothing. */
import { adminOnly } from '../lib/admin-auth.js'
import { readUsage } from '../lib/card-store.js'
import { readIndex } from '../lib/order-index.js'
import { PAYMENT_STATES, paymentMode, paymentState } from '../lib/payments.js'
import { isPreview, json } from '../lib/runtime.js'

// OpenAI list prices, rounded. Not what was billed.
const ESTIMATED_CENTS = { text: 2, art: 4 }

/** Actual figures come from Stripe and are only for the mode this site can take. */
function totals(orders, mode) {
  const paid = orders.filter(({ payment }) => payment?.mode === mode && payment.paidAt)
  const sum = (name) => paid.reduce((total, { payment }) => total + (payment[name] ?? 0), 0)
  return { orders: paid.length, received: sum('amount'), refunded: sum('refunded'), fees: sum('fee'), feesMissing: paid.filter(({ payment }) => payment.fee == null).length }
}

export default adminOnly(async (req) => {
  if (req.method !== 'GET') return new Response('Method not allowed', { status: 405 })
  try {
    const [orders, usage] = await Promise.all([readIndex(), readUsage()])
    const counts = Object.fromEntries(PAYMENT_STATES.map((name) => [name, 0]))
    for (const { payment } of orders) counts[paymentState(payment)]++
    return json({
      mode: paymentMode(), environment: isPreview() ? 'preview' : 'production', counts,
      live: totals(orders, 'live'), test: totals(orders, 'test'),
      estimate: { ...usage, cents: usage.text * ESTIMATED_CENTS.text + usage.art * ESTIMATED_CENTS.art },
    })
  } catch (err) {
    console.error('payments failed:', err.name)
    return json({ error: 'Payment totals are unavailable. Please try again.' }, 500)
  }
})

export const config = { path: '/api/payments' }
