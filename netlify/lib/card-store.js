/**
 * Song Cards, kept apart from orders so designing a card never rewrites an order.
 *
 *   cards        one record per order number, plus `usage/<date>` AI counters
 *   card-art     generated artwork, `<orderNumber>/<artId>`
 *   card-shares  what a recipient may see, under the hash of the link's token
 *
 * Previews have their own stores. Every update is conditional on the version read.
 */
import { createHash, randomBytes } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import { businessDate, inBatches } from './order-index.js'
import { isPreview } from './runtime.js'

const store = (name) => getStore({ name: isPreview() ? `${name}-preview` : name, consistency: 'strong' })

export async function readCard(orderNumber) {
  const entry = await store('cards').getWithMetadata(orderNumber, { type: 'json' })
  return entry ? { card: entry.data, etag: entry.etag } : null
}

async function writeCard(card, condition) {
  const writeId = crypto.randomUUID()
  const { modified } = await store('cards').setJSON(card.orderNumber, { ...card, writeId }, condition)
  // The storage client retries by itself, so our own write can look like a conflict.
  return modified || (await readCard(card.orderNumber))?.card.writeId === writeId
}

/** False if this order already has a card. */
export const createCard = (card) => writeCard(card, { onlyIfNew: true })

/**
 * Apply `change` to the latest card, again if another request got in first.
 * `change` returns the new card or null to leave it alone, and may throw to refuse.
 */
export async function updateCard(orderNumber, change) {
  for (let i = 0; i < 8; i++) {
    const stored = await readCard(orderNumber)
    if (!stored) return null
    const next = change(stored.card)
    if (!next) return stored.card
    if (await writeCard(next, { onlyIfMatch: stored.etag })) return next
  }
  throw new Error('Card kept changing')
}

// --- Daily allowance: a ceiling on paid requests and uploads, whoever clicks ---

export const LIMITS = {
  text: { card: 10, total: 60 },
  art: { card: 6, total: 30 },
  audio: { card: 10, total: 60 },
}

/** Count one paid request or upload for today. Returns false when the allowance is used up. */
export async function takeAllowance(orderNumber, kind) {
  const key = `usage/${businessDate(Date.now())}`
  for (let i = 0; i < 20; i++) {
    const stored = await store('cards').getWithMetadata(key, { type: 'json' })
    const usage = stored?.data ?? { text: {}, art: {} }
    const used = usage[kind] ?? {}
    const total = Object.values(used).reduce((sum, n) => sum + n, 0)
    if ((used[orderNumber] ?? 0) >= LIMITS[kind].card || total >= LIMITS[kind].total) return false
    const next = { ...usage, [kind]: { ...used, [orderNumber]: (used[orderNumber] ?? 0) + 1 } }
    const { modified } = await store('cards').setJSON(key, next, stored ? { onlyIfMatch: stored.etag } : { onlyIfNew: true })
    if (modified) return true
    await new Promise((resolve) => setTimeout(resolve, Math.random() * 100))
  }
  throw new Error('AI allowance kept changing')
}

/** How many paid text and photo requests were counted here so far. */
export async function readUsage() {
  const { blobs } = await store('cards').list({ prefix: 'usage/' })
  const days = await inBatches(blobs, 25, ({ key }) => store('cards').get(key, { type: 'json' }))
  const count = (kind) => days.flatMap((day) => Object.values(day?.[kind] ?? {})).reduce((sum, n) => sum + n, 0)
  return { text: count('text'), art: count('art') }
}

// --- Artwork ---

export const ART_ID = /^[0-9a-f-]{36}$/
export const saveArt = (orderNumber, artId, bytes) =>
  store('card-art').set(`${orderNumber}/${artId}`, new Blob([bytes], { type: 'image/webp' }))
export const readArt = (orderNumber, artId) =>
  ART_ID.test(artId) ? store('card-art').get(`${orderNumber}/${artId}`, { type: 'arrayBuffer' }) : null

// --- Private links ---

const TOKEN = /^[A-Za-z0-9_-]{43}$/
export const newToken = () => randomBytes(32).toString('base64url')
// Only the hash is stored, so stored data can't be turned back into a working link.
export const tokenHash = (token) => createHash('sha256').update(token).digest('hex')

export const saveShare = (hash, share) => store('card-shares').setJSON(hash, share, { onlyIfNew: true })
export const deleteShare = (hash) => store('card-shares').delete(hash)

/** What a link shows, or null. The card decides whether its link is still on. */
export async function readShare(token) {
  if (!TOKEN.test(token)) return null
  const hash = tokenHash(token)
  const share = await store('card-shares').get(hash, { type: 'json' })
  if (!share) return null
  const stored = await readCard(share.orderNumber)
  return stored?.card.share?.hash === hash ? share : null
}
