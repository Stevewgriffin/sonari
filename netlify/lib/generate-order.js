/** Runs song generation for a stored order. Never contacts Suno. */
import { GenerationError, generateSong } from './generate-song.js'
import { STATUS, replaceOrder } from './order-store.js'
import { syncToSupabase } from './supabase.js'

export const MAX_ATTEMPTS = 10
// Longer than a function can run, so an older 'generating' record was interrupted.
const STALE_AFTER_MS = 90_000

export const isInterrupted = (record) =>
  record.status === STATUS.GENERATING && Date.now() - Date.parse(record.attemptStartedAt) > STALE_AFTER_MS

/** What an admin should see: an interrupted attempt counts as failed. */
export function effectiveState(record) {
  if (isInterrupted(record)) {
    return { status: STATUS.FAILED, generationError: 'Generation was interrupted before it finished.' }
  }
  return { status: record.status, generationError: record.generationError }
}

export const startAttempt = (record) => ({
  ...record,
  status: STATUS.GENERATING,
  generationError: null,
  attempts: record.attempts + 1,
  attemptStartedAt: new Date().toISOString(),
})

/**
 * Generate the song for a record already saved as 'generating' under `etag`.
 * @returns {Promise<object>} the final record, saved as ready or failed
 */
export async function generateForOrder(record, etag) {
  let result
  try {
    const song = await generateSong(record.formData)
    result = { ...record, ...song, status: STATUS.READY, generationError: null }
  } catch (err) {
    const message = err instanceof GenerationError ? err.message : 'Song generation hit an unexpected server error.'
    result = { ...record, status: STATUS.FAILED, generationError: message }
  }

  if (!(await replaceOrder(result, etag))) {
    throw new Error('Order changed while generating; result discarded')
  }
  return { ...result, supabase: await syncToSupabase(result) }
}
