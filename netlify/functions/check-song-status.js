/**
 * GET /api/check-song-status?orderNumber=...
 *
 * Asks Suno about a song it accepted, and saves the answer. Never creates or
 * downloads anything.
 */
import { adminOnly } from '../lib/admin-auth.js'
import { normalizeOrderNumber, readOrder } from '../lib/order-store.js'
import { json } from '../lib/runtime.js'
import { SONG, refreshSong, songState } from '../lib/song-order.js'

const MESSAGES = {
  [SONG.SUBMITTING]: 'This order is being sent to Suno.',
  [SONG.GENERATING]: 'Suno is making this song.',
  [SONG.COMPLETE]: 'The song is ready.',
}

export default adminOnly(async (req) => {
  if (req.method !== 'GET') return new Response('Method not allowed', { status: 405 })

  const orderNumber = normalizeOrderNumber(new URL(req.url, 'http://localhost').searchParams.get('orderNumber'))
  if (!orderNumber) return json({ error: 'A valid order number is required.' }, 400)

  try {
    const stored = await readOrder(orderNumber)
    if (!stored) return json({ error: 'Order not found' }, 404)
    const { record, notice } = await refreshSong(orderNumber, stored.record)
    const state = songState(record)
    return json({
      orderNumber,
      status: state.songStatus ?? 'not-submitted',
      message: MESSAGES[state.songStatus] ?? state.songError ?? 'This order has not been sent to Suno.',
      ...state,
      notice,
    })
  } catch (err) {
    console.error('check-song-status failed:', err.name)
    return json({ error: 'Order storage is unavailable. Please try again.' }, 500)
  }
})

export const config = { path: '/api/check-song-status' }
