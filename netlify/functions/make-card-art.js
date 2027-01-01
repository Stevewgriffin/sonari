/**
 * POST /api/make-card-art { orderNumber, ticket }
 *
 * Makes one cover photo in the background, since that can take minutes. The ticket
 * comes from /api/card, only for a signed-in admin. It is random, works once and
 * expires in a minute. Using it is recorded before OpenAI is asked, so when
 * Netlify runs a failed background job again, it finds the ticket used and stops.
 */
import { CardAIError, makePhoto } from '../lib/card-ai.js'
import { jobRunning } from '../lib/card.js'
import { saveArt, updateCard } from '../lib/card-store.js'
import { normalizeOrderNumber } from '../lib/order-store.js'
import { json } from '../lib/runtime.js'

export default async (req) => {
  const refused = json({ error: 'This photo request is not valid.' }, 401)
  const body = req.method === 'POST' ? await req.json().catch(() => null) : null
  const orderNumber = normalizeOrderNumber(body?.orderNumber)
  const ticket = body?.ticket
  if (!orderNumber || typeof ticket !== 'string') return refused

  let job
  try {
    await updateCard(orderNumber, (card) => {
      job = null
      const waiting = card.jobs.art
      if (waiting?.status !== 'ticket' || waiting.id !== ticket || !jobRunning(card, 'art')) return null
      job = waiting
      return { ...card, jobs: { ...card.jobs, art: { ...waiting, status: 'running', startedAt: new Date().toISOString() } } }
    })
  } catch (err) {
    // Not certain the ticket was used up, so don't ask OpenAI.
    console.error('make-card-art not started:', orderNumber, err.name)
    return json({ error: 'The photo request could not be recorded.' }, 200)
  }
  if (!job) return refused

  const finish = (result, art) => updateCard(orderNumber, (card) => ({
    ...card,
    ...(art && { arts: [...card.arts, art] }),
    jobs: card.jobs.art?.id === ticket ? { ...card.jobs, art: { ...card.jobs.art, ...result } } : card.jobs,
  }))
  try {
    const bytes = await makePhoto(job)
    const id = crypto.randomUUID()
    await saveArt(orderNumber, id, bytes)
    await finish({ status: 'done' }, { id, kind: 'photo', createdAt: new Date().toISOString(), description: job.artDescription })
  } catch (err) {
    console.error('make-card-art failed:', orderNumber, err.name)
    const error = err instanceof CardAIError ? err.message : 'The photo was made but could not be saved. OpenAI may have charged for it.'
    await finish({ status: 'failed', error }).catch(() => {})
  }
  return json({ ok: true })
}

export const config = { path: '/api/make-card-art', background: true }
