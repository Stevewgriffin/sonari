/**
 * For signed-in admins:
 *   GET /api/card-preview?orderNumber=      the saved card, as a recipient would see it
 *   GET /api/card-art?orderNumber=&id=      one of that card's generated pictures
 *   GET /api/card-audio?orderNumber=&id=    sends the browser to one of its checked MP3s
 */
import { adminOnly } from '../lib/admin-auth.js'
import { deliveryOf, readMode } from '../lib/audio-mode.js'
import { songUrl } from '../lib/audio-store.js'
import { readyUpload } from '../lib/card-audio.js'
import { adminUrls, artHeaders, cardPage, missingPage, pageHeaders, toSong } from '../lib/card-page.js'
import { recipientView } from '../lib/card.js'
import { readArt, readCard } from '../lib/card-store.js'
import { normalizeOrderNumber } from '../lib/order-store.js'

export default adminOnly(async (req) => {
  if (req.method !== 'GET') return new Response('Method not allowed', { status: 405 })
  const { pathname, searchParams } = new URL(req.url)
  const orderNumber = normalizeOrderNumber(searchParams.get('orderNumber'))
  const missing = () => new Response(missingPage(), { status: 404, headers: pageHeaders("'none'") })
  try {
    if (!orderNumber) return missing()
    if (pathname.endsWith('/card-art')) {
      const bytes = await readArt(orderNumber, searchParams.get('id') ?? '')
      return bytes ? new Response(bytes, { headers: artHeaders }) : missing()
    }
    const stored = await readCard(orderNumber)
    if (!stored) return missing()
    if (pathname.endsWith('/card-audio')) {
      const song = readyUpload(stored.card, searchParams.get('id'))
      if (!song) return missing()
      return toSong(await songUrl(song.path, searchParams.has('download') ? { title: stored.card.source.title } : {}))
    }
    const hosted = deliveryOf(stored.card, (await readMode()).mode) === 'hosted'
    const view = recipientView({ ...stored.card, audio: hosted ? stored.card.audio : null })
    return new Response(cardPage(view, adminUrls(orderNumber, view.design.art, stored.card.audio?.id)), { headers: pageHeaders("'none'", view) })
  } catch (err) {
    console.error('card-preview failed:', orderNumber, err.name)
    return new Response('The card could not be read. Please try again.', { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
})

export const config = { path: ['/api/card-preview', '/api/card-art', '/api/card-audio'] }
