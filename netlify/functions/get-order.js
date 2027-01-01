import { adminOnly } from '../lib/admin-auth.js'
import { effectiveState } from '../lib/generate-order.js'
import { STATUS, normalizeOrderNumber, readOrder } from '../lib/order-store.js'
import { paymentView } from '../lib/payments.js'
import { json } from '../lib/runtime.js'
import { songState } from '../lib/song-order.js'
import { findSupabaseOrder, supabaseConfigured } from '../lib/supabase.js'

export default adminOnly(async (req) => {
  const orderNumber = new URL(req.url, 'http://localhost').searchParams.get('orderNumber')?.trim()
  if (!orderNumber) return json({ error: 'orderNumber required' }, 400)

  try {
    const id = normalizeOrderNumber(orderNumber)
    const stored = id && (await readOrder(id))
    if (stored) {
      const { record } = stored
      const { recipientName, occasion, gender, vocalStyle, genre, tempo } = record.formData
      const state = effectiveState(record)
      return json({
        orderNumber: id,
        recipientName, occasion, gender, vocalStyle, genre, tempo,
        lyrics: record.lyrics,
        style: record.style,
        title: record.title,
        ...state,
        canRetry: state.status === STATUS.FAILED,
        ...songState(record),
        reference: record.reference ?? null,
        createdAt: record.createdAt,
        payment: paymentView(record.payment),
      })
    }

    // Orders saved before Netlify storage was added live only in Supabase.
    if (!supabaseConfigured()) return json({ error: 'Order not found' }, 404)
    const row = await findSupabaseOrder(orderNumber)
    if (!row) return json({ error: 'Order not found' }, 404)

    // Those rows say 'awaiting-approval' even when generation failed.
    const failed = !row.lyrics || !row.style
    return json({
      orderNumber: row.order_number,
      recipientName: row.recipient_name,
      occasion: row.occasion,
      gender: row.gender,
      vocalStyle: row.vocal_style,
      genre: row.genre,
      tempo: row.tempo,
      lyrics: row.lyrics,
      style: row.style,
      title: row.title,
      status: failed ? STATUS.FAILED : row.status,
      generationError: failed ? 'No lyrics were generated, and the full brief was not stored for this older order.' : null,
      canRetry: false,
    })
  } catch (err) {
    console.error('Error reading order:', err.message)
    return json({ error: 'Order storage is unavailable. Please try again.' }, 500)
  }
})

export const config = { path: '/api/get-order' }
