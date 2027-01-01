/**
 * How Song Cards play their song, chosen separately for previews and the live site.
 *
 *   testing   Suno's own player and link. Nothing is downloaded or imported.
 *   hosted    the checked MP3 an admin accepted, from private storage. A card
 *             without one still uses Suno's player.
 *
 * With nothing stored, or anything unexpected, the mode is testing. The mode only
 * decides how a card is approved next. An approved card and its link keep what
 * they were approved with. It has nothing to do with publishing the site.
 */
import { getStore } from '@netlify/blobs'
import { storageReady } from './audio-store.js'
import { CARD } from './card.js'
import { isPreview } from './runtime.js'

export const MODE = { TESTING: 'testing', HOSTED: 'hosted' }

const store = () => getStore({ name: isPreview() ? 'site-settings-preview' : 'site-settings', consistency: 'strong' })

/** @returns {Promise<{mode: string, changedAt: string | null, etag?: string}>} */
export async function readMode() {
  const entry = await store().getWithMetadata('audio-mode', { type: 'json' })
  return { mode: entry?.data?.mode === MODE.HOSTED ? MODE.HOSTED : MODE.TESTING, changedAt: entry?.data?.changedAt ?? null, etag: entry?.etag }
}

/** False if someone else changed it first. */
export async function saveMode(mode, by, { etag }) {
  const { modified } = await store().setJSON('audio-mode', { mode, by, changedAt: new Date().toISOString() }, etag ? { onlyIfMatch: etag } : { onlyIfNew: true })
  return modified || (await readMode()).mode === mode
}

/** What approving this card now would give the recipient: 'hosted' or 'suno'. */
export const nextDelivery = (card, mode) => (mode === MODE.HOSTED && card.audio?.takeId === card.source.takeId && storageReady() ? 'hosted' : 'suno')

/** What this card gives the recipient. Fixed by approval until it is approved again. */
export function deliveryOf(card, mode) {
  if (card.status !== CARD.APPROVED) return nextDelivery(card, mode)
  // Cards approved before there were modes played their MP3 if they had one
  return card.delivery ?? (card.audio ? 'hosted' : 'suno')
}
