/**
 * A card's hosted MP3. `card.uploads` lists files an admin has sent for this order,
 * and `card.audio` is the one the card plays, or null for Suno's own player.
 *
 * An upload is never used until it has been checked and an admin accepts it, which
 * makes a new card revision that needs approving again.
 */
import { AudioError, MAX_BYTES, removeSongs, requirePrivateBucket, songPath, songReader, storedSong, uploadUrl, MIME } from './audio-store.js'
import { CardError, requireCurrent, requireRevision, revise } from './card.js'
import { LIMITS, takeAllowance } from './card-store.js'
import { Mp3Error, checkMp3 } from './mp3.js'

// Supabase ends an upload address after two hours.
const UPLOAD_MS = 2 * 60 * 60_000
// After this, an abandoned address can no longer bring its file back.
const SWEEP_MS = 3 * 60 * 60_000
const MAX_TRASH = 20

const now = () => new Date().toISOString()
const age = (time) => Date.now() - Date.parse(time)
const uploadsOf = (card) => card.uploads ?? []
const pathOf = (card, { takeId, id }) => songPath(card.orderNumber, takeId, id)
const toTrash = (card, items) => [...(card.trash ?? []), ...items.map((item) => ({ path: pathOf(card, item), at: now() }))]

/** What the dashboard sees. Storage paths stay on the server. */
export const uploadsView = (card) => uploadsOf(card).map((item) => {
  const { id, takeId, status, bytes, seconds = null, startedAt, error = null } = item
  const expired = status === 'pending' && age(startedAt) > UPLOAD_MS
  return {
    id, takeId, bytes, seconds, startedAt,
    status: expired ? 'rejected' : status,
    error: expired ? 'This upload was never finished. Upload the file again.' : error,
  }
})

/** A file this card may play to an admin: checked, and sent for this order. */
export function readyUpload(card, id) {
  const item = uploadsOf(card).find((upload) => upload.id === id && upload.status === 'ready')
  return item ? { ...item, path: pathOf(card, item) } : null
}

/** Delete abandoned files. Failures are kept and tried again next time. */
async function sweep(card, change) {
  const trash = card.trash ?? []
  if (!trash.length || !(await removeSongs(trash.map(({ path }) => path)).catch(() => false))) return card
  const done = new Set(trash.filter(({ at }) => age(at) > SWEEP_MS).map(({ path }) => path))
  return done.size ? change((current) => ({ ...current, trash: current.trash.filter(({ path }) => !done.has(path)) })) : card
}

/** Allow one file to be sent straight to storage. The two confirmations are required. */
export async function startUpload({ body, order, admin, card, change }) {
  const { size, type, rightVersion, rights } = body
  if (rightVersion !== true || rights !== true) throw new CardError('Confirm that this is the selected version and that you may host and share it.', 400)
  if (type !== MIME) throw new CardError('Choose an MP3 file.', 400)
  if (!Number.isInteger(size) || size < 20_000) throw new CardError('This file is too small to be a song.', 400)
  if (size > MAX_BYTES) throw new CardError(`This file is too large. The most is ${MAX_BYTES / 1024 / 1024} MB.`, 400)
  requireCurrent(card, order)
  if ((card.trash ?? []).length >= MAX_TRASH) throw new CardError('Earlier uploads could not be cleaned up in storage. Nothing was uploaded. Try again later.')
  await requirePrivateBucket()
  if (!(await takeAllowance(card.orderNumber, 'audio'))) throw new CardError(`The daily upload limit is used up (${LIMITS.audio.card} for one card, ${LIMITS.audio.total} in all).`, 429, 'limit')

  const item = { id: crypto.randomUUID(), takeId: card.source.takeId, status: 'pending', bytes: size, startedAt: now(), confirmed: { by: admin, at: now() } }
  const address = await uploadUrl(pathOf(card, item))
  const saved = await change((current) => {
    requireCurrent(current, order)
    if (current.source.takeId !== item.takeId) throw new CardError('The selected version changed. Nothing was uploaded.', 409, 'stale')
    // One upload at a time. An older unfinished or refused one is given up.
    const kept = uploadsOf(current).filter(({ status }) => status === 'ready')
    const dropped = uploadsOf(current).filter(({ status }) => status === 'pending')
    return { ...current, uploads: [...kept, item], trash: toTrash(current, dropped) }
  })
  return { card: await sweep(saved, change), upload: { id: item.id, url: address, type: MIME } }
}

/** Look at what really arrived. Safe to repeat. */
export async function finishUpload({ body, card, change }) {
  const item = uploadsOf(card).find(({ id }) => id === body.id)
  if (!item) throw new CardError('This upload was replaced by a newer one or removed.', 404)
  if (item.status !== 'pending') return { card }
  if (age(item.startedAt) > UPLOAD_MS) throw new CardError('This upload was never finished. Upload the file again.')

  const path = pathOf(card, item)
  let result
  try {
    const stored = await storedSong(path)
    if (!stored) throw new CardError('The file has not arrived in storage. Upload it again.', 409, 'not_arrived')
    if (stored.size !== item.bytes) throw new Mp3Error('The file that arrived is not the size of the one you chose. Upload it again.')
    if (stored.contentType !== MIME || stored.size > MAX_BYTES) throw new Mp3Error('Storage did not receive an MP3 file.')
    result = { status: 'ready', ...(await checkMp3(stored.size, await songReader(path))) }
  } catch (err) {
    // Anything else may be a passing problem, so the upload can be checked again.
    if (!(err instanceof Mp3Error)) throw err
    result = { status: 'rejected', error: err.message }
  }
  const saved = await change((current) => {
    if (!uploadsOf(current).some(({ id, status }) => id === item.id && status === 'pending')) return null
    return {
      ...current,
      uploads: uploadsOf(current).map((upload) => (upload.id === item.id ? { ...upload, ...result } : upload)),
      ...(result.status === 'rejected' && { trash: toTrash(current, [item]) }),
    }
  })
  return { card: await sweep(saved, change), ...(result.error && { error: result.error }) }
}

/** The admin's decision: play this checked file, or null for Suno's player. */
export async function useUpload({ body, order, change }) {
  return {
    card: await change((current) => {
      if ((current.audio?.id ?? null) === body.id) return null
      requireRevision(current, body.revision)
      if (body.id === null) return revise(current, { audio: null })
      requireCurrent(current, order)
      const item = readyUpload(current, body.id)
      if (!item) throw new CardError('That MP3 is not ready to use.', 400)
      if (item.takeId !== current.source.takeId) throw new CardError('That MP3 is for a different version of the song.', 409, 'stale')
      return revise(current, { audio: { id: item.id, takeId: item.takeId, seconds: item.seconds, bytes: item.bytes } })
    }),
  }
}

/** Delete an upload that neither the card nor its private link plays. */
export async function removeUpload({ body, change }) {
  const saved = await change((current) => {
    const item = uploadsOf(current).find(({ id }) => id === body.id)
    if (!item) return null
    if (current.audio?.id === item.id) throw new CardError('This card uses that MP3. Choose another player first.')
    if (current.share?.audioId === item.id) throw new CardError('The private link still plays that MP3. Turn the link off or replace it first.')
    return { ...current, uploads: uploadsOf(current).filter(({ id }) => id !== item.id), trash: item.status === 'rejected' ? current.trash : toTrash(current, [item]) }
  })
  return { card: await sweep(saved, change) }
}

export { AudioError }
