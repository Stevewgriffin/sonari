/** GET /api/take-players?orderNumber=... Suno's player address for each finished take. */
import { adminOnly } from '../lib/admin-auth.js'
import { normalizeOrderNumber, readOrder } from '../lib/order-store.js'
import { json } from '../lib/runtime.js'
import { songState } from '../lib/song-order.js'
import { findPlayer } from '../lib/suno-player.js'

export default adminOnly(async (req) => {
  if (req.method !== 'GET') return new Response('Method not allowed', { status: 405 })
  const orderNumber = normalizeOrderNumber(new URL(req.url).searchParams.get('orderNumber'))
  if (!orderNumber) return json({ error: 'A valid order number is required.' }, 400)
  try {
    const stored = await readOrder(orderNumber)
    if (!stored) return json({ error: 'Order not found' }, 404)
    const takes = songState(stored.record).takes.filter((take) => take.status === 'complete')
    const players = await Promise.all(takes.map(async (take) => ({ id: take.id, player: await findPlayer(take) })))
    return json({ orderNumber, players })
  } catch (err) {
    console.error('take-players failed:', err.name)
    return json({ error: 'Order storage is unavailable. Please try again.' }, 500)
  }
})

export const config = { path: '/api/take-players' }
