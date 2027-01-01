/**
 * POST /api/download-song { orderNumber }
 * Returns the Suno page of each finished take. Downloads nothing: saving a file can
 * use one of the account's download credits, so that is left to the admin in Suno.
 */
import { adminOnly } from '../lib/admin-auth.js'
import { normalizeOrderNumber, readOrder } from '../lib/order-store.js'
import { json } from '../lib/runtime.js'
import { SONG, songState } from '../lib/song-order.js'

export default adminOnly(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  let orderNumber
  try { orderNumber = normalizeOrderNumber((await req.json())?.orderNumber) } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  if (!orderNumber) return json({ error: 'A valid order number is required.' }, 400)

  try {
    const stored = await readOrder(orderNumber)
    if (!stored) return json({ error: 'Order not found' }, 404)
    const { songStatus, takes } = songState(stored.record)
    if (songStatus !== SONG.COMPLETE) return json({ error: 'This song is not ready to download.' }, 409)
    return json({ ok: true, orderNumber, takes })
  } catch (err) {
    console.error('download-song failed:', err.name)
    return json({ error: 'Order storage is unavailable. Please try again.' }, 500)
  }
})

export const config = { path: '/api/download-song' }
