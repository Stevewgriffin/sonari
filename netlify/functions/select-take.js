/**
 * POST /api/select-take { orderNumber, takeId, current }
 *
 * Saves which finished take is preferred. `current` is the selection the admin was
 * looking at (null for none), so a choice made meanwhile is never overwritten
 * unseen. The link comes from the order, never from the request. Contacts nobody
 * and changes nothing else about the order or in Suno.
 */
import { adminOnly } from '../lib/admin-auth.js'
import { normalizeOrderNumber, readOrder, replaceOrder } from '../lib/order-store.js'
import { json } from '../lib/runtime.js'
import { SONG, songState } from '../lib/song-order.js'

export default adminOnly(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  let body
  try { body = await req.json() } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  const { takeId, current } = body || {}
  const orderNumber = normalizeOrderNumber(body?.orderNumber)
  if (!orderNumber) return json({ error: 'A valid order number is required.' }, 400)
  if (typeof takeId !== 'string' || !(current === null || typeof current === 'string')) {
    return json({ error: 'Choose a take first.' }, 400)
  }

  try {
    for (let i = 0; i < 5; i++) {
      const stored = await readOrder(orderNumber)
      if (!stored) return json({ error: 'Order not found' }, 404)
      const { record, etag } = stored
      const state = songState(record)
      const take = state.takes.find(({ id }) => id === takeId)
      if (!take) return json({ error: 'That take does not belong to this order.', ...state }, 400)
      if (state.songStatus !== SONG.COMPLETE) return json({ error: 'A version can be selected once Suno has finished this song.', ...state }, 409)
      if (take.status !== 'complete' || !take.url) return json({ error: 'That take is not finished, so it cannot be selected.', ...state }, 409)

      // Also covers a repeated click whose first answer was lost
      if (record.selectedTake?.id === takeId) return json({ ok: true, orderNumber, ...state })
      if ((record.selectedTake?.id ?? null) !== current) {
        return json({ code: 'changed', error: 'The selection was changed somewhere else. Nothing was saved. Check it and choose again.', ...state }, 409)
      }
      const next = { ...record, selectedTake: { id: take.id, url: take.url, selectedAt: new Date().toISOString() } }
      if (await replaceOrder(next, etag)) return json({ ok: true, orderNumber, ...songState(next) })
    }
    return json({ error: 'The order kept changing. Nothing was saved. Please try again.' }, 409)
  } catch (err) {
    console.error('select-take failed:', orderNumber, err.name)
    return json({ error: 'The selection could not be saved. Load the order again to see what is stored.' }, 500)
  }
})

export const config = { path: '/api/select-take' }
