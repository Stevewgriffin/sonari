/**
 * Paid orders, from "saved but unpaid" to "paid, start the work".
 *
 * The brief is stored before anyone pays and never changes afterwards. A customer
 * reaches their own order only through a random token made here. Whatever a browser
 * says about payment is ignored: only what Stripe answers can mark an order paid,
 * and that happens once.
 */
import { createHash, randomBytes } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import { startAttempt } from './generate-order.js'
import { STATUS, createOrder, normalizeOrderNumber, readOrder, updateOrder } from './order-store.js'
import { chargeFacts, newPayment, openSession, orderOf, paymentBlock, paymentMode, paymentState, readDispute, readIntent, readSession } from './payments.js'
import { isPreview } from './runtime.js'
import { SONG, songState } from './song-order.js'
import { finishOrder } from './submit-order.js'

const TOKEN = /^[A-Za-z0-9_-]{43}$/
// Longer than one request to Stripe can take
const ATTEMPT_MS = 5 * 60_000

const links = () => getStore({ name: isPreview() ? 'order-links-preview' : 'order-links', consistency: 'strong' })
const hash = (text) => createHash('sha256').update(text).digest('hex')

/** An answer that is safe to show a customer. */
export class CheckoutError extends Error {
  constructor(message, status = 409) {
    super(message)
    this.status = status
  }
}

/**
 * Save an unpaid order. Sending the same submission again gives back the same one.
 * @returns {Promise<string>} the customer's token
 */
export async function savePendingOrder({ submissionId, formData, mode }) {
  // Only this browser knows its submission ID. The order number is always ours.
  const key = `submission/${hash(submissionId ?? crypto.randomUUID())}`
  const fresh = { orderNumber: crypto.randomUUID(), token: randomBytes(32).toString('base64url') }
  const { modified } = await links().setJSON(key, fresh, { onlyIfNew: true })
  const { orderNumber, token } = (modified ? fresh : await links().get(key, { type: 'json' })) ?? {}
  if (!token) throw new Error('Submission record is missing')

  await links().setJSON(`token/${hash(token)}`, { orderNumber })
  // Keeps the first copy if an earlier try got this far
  await createOrder({
    orderNumber, formData, lyrics: '', style: '', title: '', attempts: 0, createdAt: new Date().toISOString(),
    status: STATUS.UNPAID, generationError: null, payment: newPayment(mode, hash(token)),
  })
  return token
}

export async function orderForToken(token) {
  if (typeof token !== 'string' || !TOKEN.test(token)) return null
  const link = await links().get(`token/${hash(token)}`, { type: 'json' })
  const stored = link && await readOrder(link.orderNumber)
  return stored?.record.payment?.tokenHash === hash(token) ? stored.record : null
}

function stage(record) {
  if (record.card?.status === 'approved') return 'finishing'
  return songState(record).songStatus === SONG.COMPLETE ? 'reviewing' : 'creating'
}

/** What the customer sees. Their own answers are only shown until they have paid. */
export function customerView(record) {
  const { payment, formData, createdAt } = record
  const state = paymentState(payment)
  const paid = Boolean(payment.paidAt)
  return {
    state, paid, mode: payment.mode, amount: payment.amount, createdAt, paidAt: payment.paidAt,
    reference: paid ? record.reference ?? null : null,
    recipientName: formData.recipientName, occasion: formData.occasion,
    ...(paid ? { stage: paymentBlock(record) ? null : stage(record) } : { answers: formData }),
  }
}

/**
 * Take the customer to Stripe. An order has at most one open payment page: a new
 * one is only made once Stripe says the last can no longer be paid.
 * @returns {Promise<{url?: string, processing?: boolean, record: object}>}
 */
export async function startPayment(record, returnTo, context) {
  const { orderNumber } = record
  if (paymentMode() !== record.payment.mode) throw new CheckoutError('Payment is not available right now. Your order is saved.', 503)

  let replacing = null
  if (record.payment.session) {
    const session = await readSession(record.payment.session.id)
    if (session.status === 'open') return { url: session.url, record }
    if (session.status === 'complete') {
      record = await settle(session, context) ?? record
      if (paymentState(record.payment) !== 'failed') return { processing: true, record }
    }
    replacing = session.id
  }
  const settled = () => { throw new CheckoutError('This order has already been paid.') }
  if (paymentState(record.payment) !== 'pending' && paymentState(record.payment) !== 'failed') settled()

  // Everyone pressing the button at once joins the same attempt, so gets the same page.
  const claimed = await updateOrder(orderNumber, (current) => {
    const { payment } = current
    if (payment.paidAt || payment.refunded) settled()
    if ((payment.session?.id ?? null) !== replacing) return null
    if (!replacing && payment.attemptAt && Date.now() - Date.parse(payment.attemptAt) < ATTEMPT_MS) return null
    return { ...current, payment: { ...payment, attempt: payment.attempt + 1, attemptAt: new Date().toISOString(), session: null } }
  })
  if (claimed.payment.session) return { url: claimed.payment.session.url, record: claimed }

  const session = await openSession(claimed, returnTo).catch((err) => {
    // Stripe is stricter about addresses. It asks for one itself when none is given.
    if (err.param !== 'customer_email') throw err
    return openSession(claimed, returnTo, false)
  })
  // Saved before the customer sees it, so every payment can be matched to its order
  const saved = await updateOrder(orderNumber, (current) => {
    const { payment } = current
    if (payment.attempt !== claimed.payment.attempt || payment.session || payment.paidAt) return null
    return { ...current, payment: { ...payment, failedAt: null, session: { id: session.id, url: session.url }, sessions: [...payment.sessions, session.id] } }
  })
  if (saved.payment.session?.id !== session.id) throw new CheckoutError('This payment page was replaced. Please try again.')
  return { url: session.url, record: saved }
}

const idOf = (value) => (typeof value === 'object' ? value?.id : value) ?? null

function mismatch(record, session) {
  const { payment } = record
  if (session.livemode !== (payment.mode === 'live')) return 'It came from the wrong Stripe mode.'
  if (!payment.sessions.includes(session.id)) return 'Its payment page was not made for this order.'
  if (session.client_reference_id !== record.orderNumber || session.mode !== 'payment') return 'It does not belong to this order.'
  if (session.currency !== payment.currency || session.amount_total !== payment.amount) return 'The amount or currency is not the price of this order.'
  return null
}

/**
 * Record a session read from Stripe. The first call that finds it paid starts the
 * work; every later or simultaneous one changes nothing.
 * @returns {Promise<object | null>} the order, or null if this isn't one of ours
 */
export async function settle(session, context) {
  const orderNumber = normalizeOrderNumber(orderOf(session))
  if (!orderNumber || !(await readOrder(orderNumber))?.record.payment) return null
  if (session.payment_status !== 'paid') return (await readOrder(orderNumber)).record

  const intent = session.payment_intent
  let won = false
  const record = await updateOrder(orderNumber, (current) => {
    won = false
    if (current.payment.paidAt) {
      const again = idOf(intent) && current.payment.intent && idOf(intent) !== current.payment.intent
      const problem = 'Stripe shows a second payment for this order. Check it in Stripe and refund one.'
      return again && current.payment.problem !== problem ? { ...current, payment: { ...current.payment, problem } } : null
    }
    const problem = mismatch(current, session)
    if (problem) {
      const text = `A payment was not accepted. ${problem} Check it in Stripe.`
      return current.payment.problem === text ? null : { ...current, payment: { ...current.payment, problem: text } }
    }
    const payment = {
      ...current.payment, ...chargeFacts(intent), paidAt: new Date().toISOString(), failedAt: null, problem: null,
      intent: idOf(intent),
    }
    // A refund or dispute can be known before the payment is
    won = !paymentBlock({ payment })
    return won ? startAttempt({ ...current, payment }) : { ...current, payment }
  })
  if (record.payment.problem) console.error('Payment not accepted:', orderNumber)
  if (won) {
    console.log('Order paid:', orderNumber)
    const stored = await readOrder(orderNumber)
    const work = finishOrder(stored.record, stored.etag)
    if (context?.waitUntil) context.waitUntil(work)
    else await work
  }
  return record
}

/** The customer came back, or an event said something changed: ask Stripe. */
export const refresh = async (sessionId, context) => settle(await readSession(sessionId), context)

/** A payment by one of our sessions failed after the customer left Stripe. */
async function recordFailure(sessionId) {
  const session = await readSession(sessionId)
  const orderNumber = normalizeOrderNumber(orderOf(session))
  if (!orderNumber || session.payment_status === 'paid') return
  await updateOrder(orderNumber, (current) =>
    current.payment?.session?.id === sessionId && !current.payment.paidAt && !current.payment.failedAt
      ? { ...current, payment: { ...current.payment, failedAt: new Date().toISOString() } } : null)
}

/** Copy refunds and disputes from Stripe. Never starts work and never moves money. */
async function reconcile(intentId, disputeId) {
  if (typeof intentId !== 'string') return
  const intent = await readIntent(intentId)
  const orderNumber = normalizeOrderNumber(orderOf(intent))
  const known = orderNumber && (await readOrder(orderNumber))?.record.payment
  if (!known || intent.livemode !== (known.mode === 'live') || intent.amount !== known.amount || intent.currency !== known.currency) return
  const found = disputeId && await readDispute(disputeId)
  const facts = { ...chargeFacts(intent), ...(found && { dispute: { id: found.id, status: found.status, amount: found.amount } }) }
  await updateOrder(orderNumber, (current) => {
    if (current.payment.intent && current.payment.intent !== intentId) return null
    const payment = { ...current.payment, ...facts }
    return JSON.stringify(payment) === JSON.stringify(current.payment) ? null : { ...current, payment }
  })
}

/**
 * Act on a verified event. Only IDs are taken from it; everything else is read
 * again from Stripe, so late, repeated and out-of-order events end the same way.
 */
export async function handleEvent({ type, data: { object } }, context) {
  switch (type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      return orderOf(object) && refresh(object.id, context)
    case 'checkout.session.async_payment_failed':
      return orderOf(object) && recordFailure(object.id)
    case 'charge.refunded':
    case 'refund.updated':
    case 'refund.failed':
      return reconcile(idOf(object.payment_intent))
    case 'charge.dispute.created':
    case 'charge.dispute.updated':
    case 'charge.dispute.closed':
      return reconcile(idOf(object.payment_intent), object.id)
  }
}

