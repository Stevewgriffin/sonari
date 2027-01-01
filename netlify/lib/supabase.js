/** Supabase `orders` table access, server-side credentials only. */
import { isPreview } from './runtime.js'

const TIMEOUT_MS = 5_000

function credentials() {
  const url = process.env.supabaseurl
  const key = process.env.supabase_api
  return url && key ? { url: url.replace(/\/+$/, ''), key } : null
}

async function request(path, init = {}) {
  const { url, key } = credentials()
  const res = await fetch(`${url}/rest/v1/orders${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`Supabase HTTP ${res.status}`)
  return res
}

const byNumber = (orderNumber) => `?order_number=eq.${encodeURIComponent(orderNumber)}`

export const supabaseConfigured = () => credentials() !== null

export async function findSupabaseOrder(orderNumber) {
  const rows = await (await request(byNumber(orderNumber))).json()
  return rows[0] || null
}

/**
 * Copy an order record into Supabase. Safe to repeat: it never adds a second row
 * and never replaces lyrics that are already there.
 * @returns {Promise<'saved' | 'failed' | 'not-configured' | 'skipped-preview'>}
 */
export async function syncToSupabase(record) {
  if (isPreview()) return 'skipped-preview'
  if (!supabaseConfigured()) {
    console.error('Supabase credentials not set; order kept in Netlify storage only')
    return 'not-configured'
  }
  const song = {
    lyrics: record.lyrics,
    style: record.style,
    title: record.title,
    status: record.status,
  }
  try {
    const existing = await findSupabaseOrder(record.orderNumber)
    if (!existing) {
      const { recipientName, occasion, gender, vocalStyle, genre, tempo } = record.formData
      await request('', {
        method: 'POST',
        body: JSON.stringify({
          order_number: record.orderNumber,
          recipient_name: recipientName,
          occasion,
          gender,
          vocal_style: vocalStyle,
          genre,
          tempo,
          ...song,
        }),
      })
    } else if (!existing.lyrics) {
      await request(byNumber(record.orderNumber), { method: 'PATCH', body: JSON.stringify(song) })
    }
    return 'saved'
  } catch (err) {
    console.error('Supabase sync failed:', err.message)
    return 'failed'
  }
}
