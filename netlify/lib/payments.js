/**
 * What a payment is, which mode this site is in, and talking to Stripe.
 *
 *   beta     no payment. Previews only, and what they do unless told otherwise.
 *   test     Stripe's test mode. Previews only; no real money.
 *   live     real payments. The live site only.
 *   closed   orders are refused. Anything incomplete or contradictory ends here,
 *            so the live site can never take an order for free by mistake.
 *
 * Card details are typed on Stripe's own page and never reach Sonari.
 */
import Stripe from 'stripe'
import { isPreview } from './runtime.js'

/** The price, in US cents. A test keeps it equal to the one shown on the site. */
export const AMOUNT = 1999
export const CURRENCY = 'usd'
const PRODUCT = { name: 'Sonari Song Card', description: 'One original personalized song and its digital Song Card.' }
// Stripe allows 30 minutes to 24 hours.
const SESSION_SECONDS = 60 * 60

const key = () => process.env.STRIPE_SECRET_KEY || ''
export const webhookSecret = () => process.env.STRIPE_WEBHOOK_SECRET || ''

export function paymentMode() {
  const wanted = (process.env.SONARI_PAYMENTS || '').trim().toLowerCase()
  const preview = isPreview()
  if (preview && (!wanted || wanted === 'beta')) return 'beta'
  const allowed = preview ? 'test' : 'live'
  const configured = new RegExp(`^(sk|rk)_${allowed}_\\w+$`).test(key()) && /^whsec_\w+/.test(webhookSecret())
  return wanted === allowed && configured ? allowed : 'closed'
}

export const stripe = () => new Stripe(key(), { httpClient: Stripe.createFetchHttpClient(), maxNetworkRetries: 1, timeout: 12_000 })

export const newPayment = (mode, tokenHash) => ({
  mode, amount: AMOUNT, currency: CURRENCY, tokenHash, attempt: 0, attemptAt: null, session: null, sessions: [],
  paidAt: null, failedAt: null, refunded: 0, dispute: null, intent: null, fee: null, problem: null,
})

const disputeOver = (dispute) => !dispute || ['won', 'warning_closed', 'prevented'].includes(dispute.status)

/** One word for where the money is. Kept apart from how far the song is. */
export function paymentState(payment) {
  if (!payment) return 'beta'
  if (!disputeOver(payment.dispute)) return 'disputed'
  if (payment.refunded >= payment.amount) return 'refunded'
  if (payment.refunded > 0) return 'part-refunded'
  if (payment.paidAt) return 'paid'
  return payment.failedAt ? 'failed' : 'pending'
}
export const PAYMENT_STATES = ['beta', 'pending', 'paid', 'failed', 'part-refunded', 'refunded', 'disputed']

/** Why no work may be done on this order, or null. Orders from the free beta have no payment. */
export function paymentBlock({ payment }) {
  if (!payment || (payment.paidAt && ['paid', 'part-refunded'].includes(paymentState(payment)))) return null
  return {
    refunded: 'This order was refunded, so no work can be started on it.',
    disputed: 'The payment for this order is disputed, so no work can be started on it.',
  }[paymentState(payment)] ?? 'This order has not been paid, so no work can be started on it.'
}

/** What the order list keeps. */
export const paymentSummary = ({ mode, amount, refunded, fee, paidAt, dispute, failedAt, problem }) => ({
  mode, amount, refunded, fee, paidAt, failedAt, dispute: dispute && { status: dispute.status }, ...(problem && { problem: true }),
})

/** What an admin sees on an order. */
export function paymentView(payment) {
  if (!payment) return { state: 'beta' }
  const base = `https://dashboard.stripe.com/${payment.mode === 'test' ? 'test/' : ''}`
  return {
    state: paymentState(payment), blocked: Boolean(paymentBlock({ payment })), mode: payment.mode, amount: payment.amount, refunded: payment.refunded, fee: payment.fee,
    paidAt: payment.paidAt, failedAt: payment.failedAt, problem: payment.problem, disputeStatus: payment.dispute?.status ?? null,
    reference: payment.intent ?? payment.session?.id ?? null,
    link: payment.intent ? `${base}payments/${encodeURIComponent(payment.intent)}` : null,
  }
}

const METADATA = 'sonari_order'
export const orderOf = (object) => object?.metadata?.[METADATA] ?? null

/**
 * Open Stripe's page for one attempt. Repeating the same attempt gives back the
 * same page, because everything sent depends only on what is stored.
 */
export const openSession = ({ orderNumber, payment, formData }, returnTo, withEmail = true) => {
  const metadata = { [METADATA]: orderNumber }
  const email = String(formData.email).trim()
  return stripe().checkout.sessions.create({
    mode: 'payment',
    line_items: [{ quantity: 1, price_data: { currency: payment.currency, unit_amount: payment.amount, product_data: PRODUCT } }],
    client_reference_id: orderNumber,
    metadata,
    payment_intent_data: { metadata, description: PRODUCT.name },
    // Always charged as shown, in US dollars
    adaptive_pricing: { enabled: false },
    ...(withEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && { customer_email: email }),
    success_url: `${returnTo}?payment=returned`,
    cancel_url: `${returnTo}?payment=canceled`,
    expires_at: Math.floor(Date.parse(payment.attemptAt) / 1000) + SESSION_SECONDS,
  }, { idempotencyKey: `sonari-${orderNumber}-${payment.attempt}${withEmail ? '' : '-no-email'}` })
}

/** The session as Stripe has it now, with its payment and what Stripe charged for it. */
export const readSession = (id) => stripe().checkout.sessions.retrieve(id, { expand: ['payment_intent.latest_charge.balance_transaction'] })
export const readIntent = (id) => stripe().paymentIntents.retrieve(id, { expand: ['latest_charge.balance_transaction'] })
export const readDispute = (id) => stripe().disputes.retrieve(id)

/** Facts Stripe can still change after payment. */
export function chargeFacts(intent) {
  const charge = typeof intent?.latest_charge === 'object' ? intent.latest_charge : null
  const cost = typeof charge?.balance_transaction === 'object' ? charge.balance_transaction : null
  return {
    ...(charge && { refunded: charge.amount_refunded }),
    ...(cost?.currency === CURRENCY && { fee: cost.fee }),
  }
}
