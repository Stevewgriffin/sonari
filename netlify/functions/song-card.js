/**
 * GET /card/<token>, and its /art, /audio and /download
 *
 * The only public part of Song Cards. It answers solely for a link an admin turned
 * on, with the snapshot taken then. Unknown, mistyped and turned-off links all get
 * the same page, and nothing is cached, so turning a link off works at once.
 *
 * Songs are sent by storage, not through here: each request gets a new address that
 * ends by itself within minutes. One already given out keeps working until then.
 */
import { songUrl } from '../lib/audio-store.js'
import { artHeaders, cardPage, missingPage, pageHeaders, toSong } from '../lib/card-page.js'
import { readArt, readShare } from '../lib/card-store.js'

export default async (req) => {
  const [, , token, part, ...rest] = new URL(req.url).pathname.split('/')
  const missing = () => new Response(missingPage(), { status: 404, headers: pageHeaders("'none'") })
  if (!['GET', 'HEAD'].includes(req.method)) return new Response('Method not allowed', { status: 405 })
  if ((part && !['art', 'audio', 'download'].includes(part)) || rest.length) return missing()
  try {
    const share = await readShare(token ?? '')
    if (!share) return missing()
    if (part === 'audio' || part === 'download') {
      if (!share.songPath) return missing()
      return toSong(await songUrl(share.songPath, part === 'download' ? { title: share.view.title } : {}))
    }
    const urls = { art: `/card/${token}/art`, audio: `/card/${token}/audio`, download: `/card/${token}/download` }
    if (!part) return new Response(cardPage(share.view, urls, true), { headers: pageHeaders("'none'", share.view, true) })
    const bytes = share.view.design.art && await readArt(share.orderNumber, share.view.design.art)
    return bytes ? new Response(bytes, { headers: artHeaders }) : missing()
  } catch (err) {
    console.error('song-card failed:', err.name)
    return new Response('This card could not be opened. Please try again in a moment.', { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
  }
}

export const config = {
  path: ['/card/:token', '/card/:token/art', '/card/:token/audio', '/card/:token/download'],
  rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ['ip', 'domain'] },
}
