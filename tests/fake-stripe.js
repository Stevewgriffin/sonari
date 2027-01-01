/** Stripe's API and signed events, in memory. No network, no real key. */
import Stripe from 'stripe'

export const SECRET = ['whsec', 'fakefakefake'].join('_')
export const useStripe = (mode) => Object.assign(process.env, { SONARI_PAYMENTS: mode, STRIPE_SECRET_KEY: `sk_${mode}_fakefakefake`, STRIPE_WEBHOOK_SECRET: SECRET })
export const forgetStripe = () => { for (const name of ['SONARI_PAYMENTS', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']) delete process.env[name] }

export function fakeStripe({ live = false } = {}) {
  const sessions = new Map(), intents = new Map(), disputes = new Map(), byKey = new Map(), created = []
  const self = { sessions, intents, disputes, created, down: false, refuseEmail: false }
  const missing = () => Response.json({ error: { type: 'invalid_request_error', message: 'secret-detail' } }, { status: 404 })
  self.fetch = async (input, init = {}) => {
    const url = new URL(input?.url ?? input), headers = new Headers(init.headers)
    if (self.down) return Response.json({ error: { type: 'api_error', message: 'secret-detail' } }, { status: 500, headers: { 'stripe-should-retry': 'false' } })
    const [, , kind, sub, last] = url.pathname.split('/')
    if ((init.method ?? 'GET') === 'POST') {
      const body = Object.fromEntries(new URLSearchParams(init.body))
      const key = headers.get('idempotency-key')
      if (self.refuseEmail && body.customer_email) return Response.json({ error: { type: 'invalid_request_error', param: 'customer_email', message: 'secret-detail' } }, { status: 400 })
      const before = byKey.get(key)
      if (before) return before.body === String(init.body) ? Response.json(before.session) : Response.json({ error: { type: 'idempotency_error' } }, { status: 400 })
      const id = `cs_${live ? 'live' : 'test'}_${created.length + 1}${'x'.repeat(8)}`
      const session = {
        id, object: 'checkout.session', livemode: live, status: 'open', payment_status: 'unpaid', mode: body.mode, url: `https://checkout.stripe.com/c/pay/${id}`,
        currency: body['line_items[0][price_data][currency]'], amount_total: Number(body['line_items[0][price_data][unit_amount]']) * Number(body['line_items[0][quantity]']),
        client_reference_id: body.client_reference_id, metadata: { sonari_order: body['metadata[sonari_order]'] }, payment_intent: null,
      }
      created.push({ body, key, session })
      sessions.set(id, session)
      byKey.set(key, { body: String(init.body), session })
      return Response.json(session)
    }
    if (kind === 'checkout') return sessions.has(last) ? Response.json({ ...sessions.get(last), payment_intent: intents.get(sessions.get(last).payment_intent) ?? null }) : missing()
    if (kind === 'payment_intents') return intents.has(sub) ? Response.json(intents.get(sub)) : missing()
    if (kind === 'disputes') return disputes.has(sub) ? Response.json(disputes.get(sub)) : missing()
    return missing()
  }
  /** What Stripe does when a customer pays. */
  self.pay = (id, changes = {}) => {
    const session = sessions.get(id), intent = `pi_${id}`
    Object.assign(session, { status: 'complete', payment_status: 'paid', payment_intent: intent, ...changes })
    intents.set(intent, {
      id: intent, object: 'payment_intent', livemode: live, amount: 1999, currency: 'usd', metadata: { ...session.metadata },
      latest_charge: { id: `ch_${id}`, amount_refunded: 0, balance_transaction: { fee: 88, currency: 'usd' } },
    })
    return session
  }
  self.event = (type, object, { livemode = live, secret = SECRET, timestamp, tamper = (text) => text } = {}) => {
    const payload = JSON.stringify({ id: `evt_${crypto.randomUUID()}`, object: 'event', type, livemode, data: { object } })
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret, ...(timestamp && { timestamp }) })
    return new Request('https://x.test/api/stripe-webhook', { method: 'POST', headers: { 'stripe-signature': signature }, body: tamper(payload) })
  }
  return self
}
