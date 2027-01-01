/**
 * Order intake: store first, confirm to the customer, then generate and notify.
 * Where payment is on, an order is only stored, and the rest waits for Stripe.
 */
import { savePendingOrder } from './checkout.js'
import { sendAdminEmail, sendCustomerEmail } from './emails.js'
import { generateForOrder, startAttempt } from './generate-order.js'
import { STATUS, createOrder, normalizeOrderNumber, readOrder, withReference } from './order-store.js'
import { paymentMode } from './payments.js'
import { json } from './runtime.js'

const MAX_BODY_CHARS = 100_000

export async function finishOrder(record, etag) {
  try {
    ({ record, etag } = await withReference({ record, etag }))
  } catch (err) {
    // The dashboard adds it later. Continue with whatever version is stored.
    console.error('Order reference not assigned yet:', record.orderNumber, err.name)
    const stored = await readOrder(record.orderNumber).catch(() => null)
    if (stored) ({ record, etag } = stored)
  }
  // Emails never throw, and one failing must not block the other.
  const customerEmail = sendCustomerEmail(record)
  let result
  try {
    result = await generateForOrder(record, etag)
  } catch (err) {
    console.error('Could not save generation result:', record.orderNumber, err.message)
    result = {
      ...record,
      status: STATUS.FAILED,
      generationError: 'The generation result could not be saved.',
      supabase: 'failed',
    }
  }
  await Promise.all([customerEmail, sendAdminEmail(result)])
}

export async function handleSubmitOrder(req, context) {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  let order
  try {
    const text = await req.text()
    if (text.length > MAX_BODY_CHARS) return json({ error: 'Order is too large' }, 413)
    order = JSON.parse(text)
  } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  const filled = (v) => typeof v === 'string' && v.trim()
  if (!order || typeof order !== 'object' || !filled(order.recipientName) || !filled(order.email)) {
    return json({ error: 'Recipient name and email are required' }, 400)
  }

  // The form sends the same submissionId when a customer tries again, so a lost
  // response can't turn into a second order.
  const { submissionId, ...formData } = order
  const mode = paymentMode()
  if (mode === 'closed') return json({ code: 'closed', error: 'We are not taking orders just yet. Your answers are saved in this browser, so you can come back to them.' }, 503)
  if (mode !== 'beta') {
    try {
      const token = await savePendingOrder({ submissionId: normalizeOrderNumber(submissionId), formData, mode })
      return json({ ok: true, next: `/order/${token}` })
    } catch (err) {
      console.error('Order could not be stored:', err.name)
      return json({ error: 'We could not save your order. Please try again.' }, 503)
    }
  }

  const orderNumber = normalizeOrderNumber(submissionId) || crypto.randomUUID()

  const record = startAttempt({
    orderNumber,
    formData,
    lyrics: '',
    style: '',
    title: '',
    attempts: 0,
    createdAt: new Date().toISOString(),
  })

  let etag
  try {
    etag = await createOrder(record)
  } catch (err) {
    console.error('Order could not be stored:', orderNumber, err.name)
    return json({ error: 'We could not save your order. Please try again.' }, 503)
  }
  if (!etag) return json({ ok: true, orderNumber, duplicate: true })

  console.log('Order stored:', orderNumber)
  const work = finishOrder(record, etag)
  if (context?.waitUntil) context.waitUntil(work)
  else await work
  return json({ ok: true, orderNumber })
}
