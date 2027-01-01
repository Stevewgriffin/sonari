/**
 * Retry lyric generation for a stored order whose generation failed.
 *
 * POST /api/retry-generation { orderNumber }
 *
 * Reuses the stored brief and the same order number. Sends no email and never
 * contacts Suno; the song still needs approval in the dashboard afterwards.
 */
import { adminOnly } from '../lib/admin-auth.js'
import { MAX_ATTEMPTS, effectiveState, generateForOrder, startAttempt } from '../lib/generate-order.js'
import { STATUS, normalizeOrderNumber, readOrder, replaceOrder } from '../lib/order-store.js'
import { paymentBlock } from '../lib/payments.js'
import { json } from '../lib/runtime.js'

export default adminOnly(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  let orderNumber
  try { orderNumber = normalizeOrderNumber((await req.json())?.orderNumber) } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  if (!orderNumber) return json({ error: 'A valid orderNumber is required' }, 400)

  try {
    const stored = await readOrder(orderNumber)
    if (!stored) {
      return json({ error: 'No stored brief for this order, so it cannot be retried. Orders from before this feature need to be submitted again.' }, 404)
    }

    const blocked = paymentBlock(stored.record)
    if (blocked) return json({ error: blocked, code: 'not_paid' }, 402)

    const { status } = effectiveState(stored.record)
    if (status === STATUS.READY) return json({ ok: true, orderNumber, status, alreadyGenerated: true })
    if (status === STATUS.GENERATING) return json({ error: 'Generation is already running for this order.', status }, 409)
    if (stored.record.attempts >= MAX_ATTEMPTS) {
      return json({ error: `This order reached the limit of ${MAX_ATTEMPTS} generation attempts.`, status }, 429)
    }

    // Only one request can move the order to 'generating'.
    const claimed = startAttempt(stored.record)
    const etag = await replaceOrder(claimed, stored.etag)
    if (!etag) return json({ error: 'Generation is already running for this order.', status: STATUS.GENERATING }, 409)

    const result = await generateForOrder(claimed, etag)
    if (result.status !== STATUS.READY) {
      return json({ error: result.generationError, orderNumber, status: result.status }, 502)
    }
    return json({ ok: true, orderNumber, status: result.status, title: result.title, supabase: result.supabase })
  } catch (err) {
    console.error('retry-generation failed:', orderNumber, err.message)
    return json({ error: 'The retry could not be completed. Please try again.' }, 500)
  }
})

export const config = { path: '/api/retry-generation' }
