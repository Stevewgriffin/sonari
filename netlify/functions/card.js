/**
 * The Song Card designer's address, for signed-in admins.
 *
 * GET  /api/card?orderNumber=   the card, or null before one is made
 * POST /api/card { orderNumber, action, ... }
 *   create            start a card from the saved version; no AI
 *   write             (`last`) one paid ChatGPT request for a greeting, look and photo idea
 *   idea              (`last`) one paid ChatGPT request for a photo idea only
 *   art-ticket        (`last`) allow one paid photo request (see make-card-art.js)
 *   audio-start, audio-finish, audio-remove   send an MP3 to private storage, check it, delete it
 *   audio-use         (`revision`) play a checked MP3 on this card, or null for Suno's player
 *   save, approve, refresh   need the `revision` on screen. Approving fixes how the song plays.
 *   preview           the page for unsaved edits; stores nothing
 *   share, revoke     turn the private link on or off; never happens by itself
 *
 * None of these emails anyone or contacts the customer, and the order's own text,
 * song and chosen version are never changed.
 */
import { adminOnly } from '../lib/admin-auth.js'
import { deliveryOf, nextDelivery, readMode } from '../lib/audio-mode.js'
import { bucketName, songPath, storageReady } from '../lib/audio-store.js'
import { AudioError, finishUpload, removeUpload, startUpload, uploadsView, useUpload } from '../lib/card-audio.js'
import { CardAIError, IMAGE_MODEL, TEXT_MODEL, suggestPhoto, writeGreeting } from '../lib/card-ai.js'
import { LETTERINGS, PALETTES, SCENES } from '../lib/card-design.js'
import { adminUrls, cardPage } from '../lib/card-page.js'
import {
  CARD, CardError, cardView, chosenTake, cleanDesign, cleanGreeting, jobRunning, newCard, noteOnOrder, recipientView, requireCurrent, requireRevision, revise, sameContent, snapshot,
} from '../lib/card.js'
import { LIMITS, createCard, deleteShare, newToken, readCard, saveShare, takeAllowance, tokenHash, updateCard } from '../lib/card-store.js'
import { normalizeOrderNumber, readOrder } from '../lib/order-store.js'
import { json } from '../lib/runtime.js'

const labels = (options) => Object.entries(options).map(([id, { label }]) => ({ id, label }))
const OPTIONS = { scenes: labels(SCENES), palettes: labels(PALETTES), letterings: labels(LETTERINGS), models: { text: TEXT_MODEL, art: IMAGE_MODEL } }

// Read on every request: settings can differ between versions of the site.
async function answer(card, order) {
  const { mode } = await readMode()
  return {
    options: OPTIONS, storage: { ready: storageReady(), bucket: bucketName(), mode },
    ...(card !== undefined && { card: card && { ...cardView(card, order), uploads: uploadsView(card), delivery: deliveryOf(card, mode), nextDelivery: nextDelivery(card, mode) } }),
  }
}
// The page a recipient of this card gets
const shownTo = (card, mode) => recipientView({ ...card, audio: deliveryOf(card, mode) === 'hosted' ? card.audio : null })

export default adminOnly(async (req, context) => {
  if (!['GET', 'POST'].includes(req.method)) return new Response('Method not allowed', { status: 405 })
  let body
  try {
    body = req.method === 'POST' ? await req.json() : { orderNumber: new URL(req.url).searchParams.get('orderNumber') }
  } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  const orderNumber = normalizeOrderNumber(body?.orderNumber)
  if (!orderNumber) return json({ error: 'A valid order number is required.' }, 400)

  try {
    const order = (await readOrder(orderNumber))?.record
    if (!order) return json({ error: 'Order not found' }, 404)
    if (req.method === 'GET') {
      const stored = await readCard(orderNumber)
      if (stored) await noteOnOrder(stored.card)
      return json(await answer(stored?.card ?? null, order))
    }

    const action = Object.hasOwn(ACTIONS, body.action) ? ACTIONS[body.action] : null
    if (!action) return json({ error: 'Unknown action.' }, 400)
    const { card, ...more } = await action({ body, order, orderNumber, req, admin: context.user.id })
    return json({ ...(await answer(card, order)), ...more })
  } catch (err) {
    if (err instanceof CardError) return json({ error: err.message, code: err.code }, err.status)
    if (err instanceof AudioError) return json({ error: err.message, code: err.code }, 503)
    console.error('card failed:', orderNumber, err.name)
    return json({ error: 'The card could not be saved or read. Load the order again to see what is stored.' }, 500)
  }
})

const change = async (orderNumber, apply) => {
  const card = await updateCard(orderNumber, apply)
  if (!card) throw new CardError('This order has no card yet.', 404)
  return card
}
const existing = async (orderNumber) => (await readCard(orderNumber))?.card ?? change(orderNumber)

/**
 * Count and record a paid job before it starts. `last` is when the previous one
 * was asked for, as the admin's page showed it, so a repeated click never pays
 * again, even if the first has already finished.
 */
async function claimJob(orderNumber, order, kind, last, job) {
  const check = (card) => {
    requireCurrent(card, order)
    if (jobRunning(card, kind)) throw new CardError('This is already being made. Nothing more was requested.', 409, 'running')
    if ((card.jobs[kind]?.at ?? null) !== (last ?? null)) throw new CardError('This was already requested, here or in another window. Nothing more was requested. Load the order again to see the result.', 409, 'changed')
  }
  check(await existing(orderNumber))
  if (!(await takeAllowance(orderNumber, kind))) {
    throw new CardError(`The daily limit for this is used up (${LIMITS[kind].card} for one card, ${LIMITS[kind].total} in all). Nothing was requested. You can keep editing by hand.`, 429, 'limit')
  }
  return change(orderNumber, (card) => {
    check(card)
    const now = new Date().toISOString()
    return { ...card, jobs: { ...card.jobs, [kind]: { ...job, at: now, startedAt: now } } }
  })
}

/** One paid text request. `apply` puts a good answer on the latest card. */
async function askChatGPT(orderNumber, order, last, request, apply) {
  const id = crypto.randomUUID()
  const claimed = await claimJob(orderNumber, order, 'text', last, { id, status: 'running' })
  const finish = (card, result) => (card.jobs.text?.id === id ? { ...card, jobs: { ...card.jobs, text: { ...card.jobs.text, ...result } } } : card)
  let answer
  try {
    answer = await request(claimed)
  } catch (err) {
    const error = err instanceof CardAIError ? err.message : 'The card request hit an unexpected server error.'
    return { card: await change(orderNumber, (current) => finish(current, { status: 'failed', error })), error, code: err.code }
  }
  return { card: await change(orderNumber, (current) => apply(finish(current, { status: 'done' }), answer, new Date().toISOString())) }
}

const audio = async (work, all) =>
  work({ ...all, card: await existing(all.orderNumber), change: (apply) => change(all.orderNumber, apply) })

const ACTIONS = {
  async create({ order, orderNumber }) {
    if (!chosenTake(order)) throw new CardError('Select and save a finished version of the song first.')
    await createCard(newCard(orderNumber, await snapshot(order)))
    // Also covers a second click: the first card is kept as it is.
    const card = await existing(orderNumber)
    await noteOnOrder(card)
    return { card }
  },

  // A greeting, a look and a photo idea
  write: ({ body, order, orderNumber }) => askChatGPT(orderNumber, order, body.last, ({ source, greeting }) => writeGreeting(order, source, greeting.signature),
    (current, { photoIdea, ...answer }, createdAt) => {
      const next = { ...current, suggestion: { ...answer, createdAt }, photoIdea: { ...photoIdea, createdAt } }
      // Only an untouched new card is filled in. Later answers wait to be reviewed and saved.
      return current.revision === 1 && !current.greeting.message
        ? revise(next, { greeting: answer.greeting, design: { ...answer.design, art: null } }) : next
    }),

  // Only an idea. The saved greeting, look and pictures stay as they are.
  idea: ({ body, order, orderNumber }) => askChatGPT(orderNumber, order, body.last, ({ source, arts }) => suggestPhoto(order, source, arts),
    (current, photoIdea, createdAt) => ({ ...current, photoIdea: { ...photoIdea, createdAt } })),

  async 'art-ticket'({ body, order, orderNumber }) {
    // Checked here so a refusal costs nothing
    const { arts, source } = await existing(orderNumber)
    const { artDirection, artDescription, palette } = cleanDesign({ ...body.design, art: null }, arts)
    if (!artDirection) throw new CardError('Describe the photo you want first.', 400)
    const ticket = crypto.randomUUID()
    const card = await claimJob(orderNumber, order, 'art', body.last, { id: ticket, status: 'ticket', artDirection, artDescription, palette, occasion: source.occasion })
    return { card, ticket }
  },

  async save({ body, orderNumber }) {
    const card = await change(orderNumber, (current) => {
      const next = { greeting: cleanGreeting(body.greeting), design: cleanDesign(body.design, current.arts) }
      // Also covers a repeated click whose first answer was lost
      if (sameContent(current, next)) return null
      requireRevision(current, body.revision)
      return revise(current, next)
    })
    await noteOnOrder(card)
    return { card }
  },

  // Approving again is only for a card that would now play its song differently.
  async approve({ body, order, orderNumber }) {
    const { mode } = await readMode()
    const card = await change(orderNumber, (current) => {
      requireRevision(current, body.revision)
      requireCurrent(current, order)
      if (current.audio && current.audio.takeId !== current.source.takeId) throw new CardError('The MP3 is for a different version of the song.', 409, 'stale')
      if (!current.greeting.message) throw new CardError('Write a greeting before approving this card.')
      const delivery = nextDelivery(current, mode)
      if (body.delivery !== undefined && body.delivery !== delivery) throw new CardError('How this card plays its song changed since you opened it. Load the order again and check it before approving.', 409, 'changed')
      const approved = current.status === CARD.APPROVED
      if (approved && deliveryOf(current, mode) === delivery) return null
      return { ...(approved ? revise(current) : current), status: CARD.APPROVED, approvedAt: new Date().toISOString(), delivery }
    })
    await noteOnOrder(card)
    return { card }
  },

  // Take the order's current title, lyrics and chosen version. The greeting and look stay.
  async refresh({ body, order, orderNumber }) {
    if (!chosenTake(order)) throw new CardError('Select and save a finished version of the song first.')
    const source = await snapshot(order)
    const card = await change(orderNumber, (current) => {
      requireRevision(current, body.revision)
      // An MP3 belongs to one version. A different one needs its own.
      return revise(current, { source, audio: current.audio?.takeId === source.takeId ? current.audio : null })
    })
    await noteOnOrder(card)
    return { card }
  },

  'audio-start': (all) => audio(startUpload, all),
  'audio-finish': (all) => audio(finishUpload, all),
  'audio-remove': (all) => audio(removeUpload, all),
  async 'audio-use'(all) {
    if (all.body.id !== null && typeof all.body.id !== 'string') throw new CardError('Choose an MP3 first.', 400)
    const result = await audio(useUpload, all)
    await noteOnOrder(result.card)
    return result
  },

  async preview({ body, orderNumber }) {
    const card = await existing(orderNumber)
    const edits = { greeting: cleanGreeting(body.greeting), design: cleanDesign(body.design, card.arts) }
    const { mode } = await readMode()
    // Unsaved edits would need approving again, so they follow the current mode
    const view = shownTo(sameContent(card, edits) ? card : { ...card, ...edits, status: CARD.DRAFT }, mode)
    return { html: cardPage(view, adminUrls(orderNumber, view.design.art, card.audio?.id)) }
  },

  async share({ body, order, orderNumber, req }) {
    const token = newToken()
    const hash = tokenHash(token)
    const ready = (current) => {
      requireRevision(current, body.revision)
      requireCurrent(current, order)
      if (current.status !== CARD.APPROVED) throw new CardError('Approve this card before making its private link.')
    }
    const before = await existing(orderNumber)
    ready(before)
    const { source } = before
    const audio = deliveryOf(before) === 'hosted' ? before.audio : null
    await saveShare(hash, {
      orderNumber, view: shownTo(before),
      // Kept apart from what the page shows. Exactly the file that was approved.
      ...(audio && { songPath: songPath(orderNumber, source.takeId, audio.id) }),
    })
    let old
    let card
    try {
      card = await change(orderNumber, (current) => {
        ready(current)
        old = current.share?.hash
        return { ...current, share: { hash, createdAt: new Date().toISOString(), revision: current.revision, audioId: audio?.id ?? null } }
      })
    } catch (err) {
      await deleteShare(hash).catch(() => {})
      throw err
    }
    // The old link already stopped working when the card changed.
    if (old) await deleteShare(old).catch(() => {})
    // Shown once: only its hash is stored.
    return { card, link: `${new URL(req.url).origin}/card/${token}` }
  },

  async revoke({ orderNumber }) {
    let old
    const card = await change(orderNumber, (current) => {
      old = current.share?.hash
      return current.share ? { ...current, share: null } : null
    })
    if (old) await deleteShare(old).catch(() => {})
    return { card }
  },
}

export const config = { path: '/api/card' }
