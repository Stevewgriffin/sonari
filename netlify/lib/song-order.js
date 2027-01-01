/** Song creation state for a stored order, kept in `record.song`. */
import { STATUS, normalizeOrderNumber, readOrder, replaceOrder, updateOrder, withReference } from './order-store.js'
import { paymentBlock } from './payments.js'
import { json } from './runtime.js'
import { SunoConnectionError } from './suno-auth.js'
import { SongError, UNCERTAIN, createSong, prepareSong, readTakes } from './suno-mcp.js'

export const SONG = {
  SUBMITTING: 'submitting',
  GENERATING: 'generating',
  COMPLETE: 'complete',
  TAKES_FAILED: 'takes-failed', // Suno accepted the request but finished neither take
  FAILED: 'failed', // Suno definitely has no song for this order
  UNKNOWN: 'unknown', // Suno may have one
}

// Longer than the function can run, so an older 'submitting' was interrupted.
const STALE_AFTER_MS = 90_000
// Suno remembers a request's key for 24 hours. Stop repeating it a little earlier.
const REPEAT_FOR_MS = 23 * 60 * 60_000
// Suno's own limits. Text is refused, never shortened.
// The outgoing title also carries the order's reference.
const LIMITS = { lyrics: ['Lyrics', 5_000], title: ['Title', 256], style: ['Style prompt', 1_000] }

const repeatable = (song) => Boolean(song.key) && Date.now() - Date.parse(song.firstSentAt) < REPEAT_FOR_MS

/** What an admin may see. One Suno request normally makes two takes. */
export function songState({ song, selectedTake }) {
  if (!song) return { songStatus: null, takes: [], songError: null }
  const interrupted = song.status === SONG.SUBMITTING && Date.now() - Date.parse(song.submittedAt) > STALE_AFTER_MS
  const songStatus = interrupted ? SONG.UNKNOWN : song.status
  return {
    songStatus,
    takes: song.takes ?? [],
    selectedTake: selectedTake ?? null,
    songError: interrupted ? `The submission was interrupted. ${UNCERTAIN}` : (song.error ?? null),
    model: song.model ?? null,
    creditsBefore: song.creditsBefore ?? null,
    sunoTitle: song.sunoTitle ?? song.title ?? null,
    // How an uncertain request can be settled without paying twice
    ...(songStatus === SONG.UNKNOWN && { recovery: repeatable(song) ? 'repeat' : 'check-library' }),
  }
}

/** The title used in Suno's library only. The approved title stays clean. */
const titleWithReference = (title, reference) => `${title} [${reference}]`

function textProblem(text, reference) {
  for (const [name, [label, max]] of Object.entries(LIMITS)) {
    if (typeof text[name] !== 'string' || !text[name].trim()) return 'Lyrics, title and style prompt are required.'
    const length = [...text[name]].length
    const extra = name === 'title' ? titleWithReference('', reference).length : 0
    if (length + extra > max) return `${label} has ${length} characters. ${extra ? `With its order reference added, the most Suno accepts is ${max - extra}.` : `Suno accepts at most ${max}.`} Nothing was sent.`
  }
  return null
}

/**
 * POST { orderNumber, title, lyrics, sunoPrompt }  the admin's CREATE click
 * POST { orderNumber, repeat: true }               repeat an uncertain request
 *
 * An order is sent once. After an uncertain result the only way on is `repeat`,
 * which sends the identical request with its original key, so Suno returns the
 * first result instead of charging again. Once Suno has forgotten the key, a new
 * request needs `checkedSuno`: the admin confirms the song is not in Suno.
 */
export async function handleCreateSong(req) {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  let body
  try { body = await req.json() } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  const orderNumber = normalizeOrderNumber(body?.orderNumber)
  if (!orderNumber) return json({ error: 'A valid order number is required.' }, 400)

  let song, repeating
  try {
    const stored = await readOrder(orderNumber)
    if (!stored) return json({ error: 'This order is not in Netlify storage, so it cannot be sent safely.' }, 404)
    const blocked = paymentBlock(stored.record)
    if (blocked) return json({ code: 'not_paid', error: `${blocked} Nothing was sent.` }, 402)
    if (stored.record.status !== STATUS.READY) return json({ error: 'This order has no generated song to approve yet.' }, 409)

    // This can return a newer version, so it must come before the duplicate checks.
    const { record, etag } = await withReference(stored)
    const state = songState(record)
    if ([SONG.GENERATING, SONG.COMPLETE, SONG.TAKES_FAILED].includes(state.songStatus)) {
      return json({ ok: true, alreadySubmitted: true, orderNumber, ...state })
    }
    if (state.songStatus === SONG.SUBMITTING) {
      return json({ code: 'in_progress', error: 'This order is already being sent to Suno.', ...state }, 409)
    }
    repeating = state.recovery === 'repeat'
    if (state.songStatus === SONG.UNKNOWN && body[repeating ? 'repeat' : 'checkedSuno'] !== true) {
      return json({ code: 'uncertain', error: state.songError, ...state }, 409)
    }

    const submittedAt = new Date().toISOString()
    if (repeating) {
      song = { ...record.song, status: SONG.SUBMITTING, submittedAt, error: null }
    } else {
      const text = { lyrics: body.lyrics, title: body.title, style: body.sunoPrompt }
      const problem = textProblem(text, record.reference)
      if (problem) return json({ error: problem }, 400)

      const sunoTitle = titleWithReference(text.title, record.reference)
      let ready
      try {
        ready = await prepareSong({ ...text, title: sunoTitle })
      } catch (err) {
        if (!(err instanceof SongError)) throw err
        return json({ code: err.code, error: `${err.message} Nothing was sent and no credits were used.` }, 502)
      }
      // The approved text is kept with the song; the original lyrics stay unchanged.
      song = {
        ...text,
        sunoTitle,
        status: SONG.SUBMITTING,
        submittedAt,
        firstSentAt: submittedAt,
        key: `sonari-${crypto.randomUUID()}`,
        model: ready.model,
        creditsBefore: ready.credits,
      }
    }
    // Claimed under the version checked above, so only one request can get past here.
    // A refund arriving meanwhile changes the version too, and stops it.
    if (!(await replaceOrder({ ...record, song }, etag))) {
      return json({ code: 'in_progress', error: 'This order is already being sent to Suno.' }, 409)
    }
  } catch (err) {
    console.error('Song not sent, storage failed:', orderNumber, err.name)
    return json({ error: 'Order storage is unavailable. Nothing was sent to Suno.' }, 503)
  }

  let changes, failure
  try {
    // Requests from before references existed repeat with their original title.
    const ids = await createSong({ ...song, title: song.sunoTitle ?? song.title })
    changes = { status: SONG.GENERATING, takes: ids.map((id) => ({ id, status: null, url: null })) }
  } catch (err) {
    failure = err instanceof SongError ? err : new SongError('uncertain', null, `The request to Suno was interrupted. ${UNCERTAIN}`)
    // A refused repeat says nothing about the first request.
    const refused = failure.accepted === false && !repeating
    const error = refused ? `${failure.message} No song was started.`
      : failure.accepted === false ? `${failure.message} The first request is still unsettled. ${UNCERTAIN}` : failure.message
    changes = { status: refused ? SONG.FAILED : SONG.UNKNOWN, error }
    console.error('Suno submission failed:', orderNumber, failure.code)
  }

  try {
    const saved = await updateOrder(orderNumber, (record) => ({ ...record, song: { ...record.song, ...changes } }))
    const state = songState(saved)
    return failure ? json({ code: failure.code, error: changes.error, ...state }, 502) : json({ ok: true, orderNumber, ...state })
  } catch (err) {
    const ids = changes.takes?.map((take) => take.id).join(', ')
    console.error('Suno result not saved:', orderNumber, ids ?? failure.code, err.name)
    return json({
      code: 'not_recorded',
      error: ids ? `Suno accepted this song (${ids}), but that could not be saved. Load this order again in two minutes.` : changes.error,
    }, 502)
  }
}

/**
 * Ask Suno about an accepted song's takes and save what it says. Read-only at Suno.
 * @returns {Promise<{record: object, notice: string | null}>}
 */
export async function refreshSong(orderNumber, record) {
  if (record.song?.status !== SONG.GENERATING) return { record, notice: null }
  let found
  try {
    found = await readTakes(record.song.takes.map((take) => take.id))
  } catch (err) {
    console.error('Suno status check failed:', orderNumber, err.name)
    const reason = err instanceof SunoConnectionError ? err.message : 'Suno did not answer the status check.'
    return { record, notice: `${reason} Showing the last known status.` }
  }
  const takes = record.song.takes.map((take, i) => found[i] ?? take)
  const settled = takes.every((take) => ['complete', 'error'].includes(take.status))
  const status = !settled ? SONG.GENERATING : takes.some((take) => take.status === 'complete') ? SONG.COMPLETE : SONG.TAKES_FAILED
  const error = status === SONG.TAKES_FAILED ? 'Suno could not finish this song. Check your Suno library and credits before deciding what to do.' : null

  const saved = await updateOrder(orderNumber, (latest) =>
    latest.song?.status === SONG.GENERATING && latest.song.key === record.song.key
      && JSON.stringify([latest.song.takes, latest.song.status]) !== JSON.stringify([takes, status])
      ? { ...latest, song: { ...latest.song, takes, status, error } } : null)
  return { record: saved, notice: found.includes(null) ? 'Suno did not describe every take yet. Check again shortly.' : null }
}
