/**
 * What a Song Card is, the rules for changing one, and what an admin sees.
 *
 * `source` is a snapshot of the order: title, lyrics and chosen take. It is only
 * ever copied from the order. If the order changes later the card is marked stale
 * and can't be approved until an admin takes a new snapshot.
 */
import { PALETTES, SCENES, LETTERINGS, defaultDesign } from './card-design.js'
import { updateOrder } from './order-store.js'
import { SONG, songState } from './song-order.js'
import { findPlayer } from './suno-player.js'

export const CARD = { DRAFT: 'draft', APPROVED: 'approved' }
export const TEXT_LIMITS = { heading: 80, message: 900, signature: 160, artDirection: 600, artDescription: 200 }

// Longer than either job can run, so an older one was interrupted.
const TEXT_STALE_MS = 90_000
const ART_STALE_MS = 6 * 60_000
// A claimed photo job that never started. Nothing was asked of OpenAI.
const TICKET_MS = 60_000

/** A refusal whose message is safe to show. */
export class CardError extends Error {
  constructor(message, status = 409, code) {
    super(message)
    this.status = status
    this.code = code
  }
}

/** Plain text only: no control or invisible direction-changing characters. */
export function cleanText(value, max, name) {
  if (typeof value !== 'string') throw new CardError(`${name} is missing.`, 400)
  const text = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').trim()
  if ([...text].length > max) throw new CardError(`${name} can have at most ${max} characters.`, 400)
  return text
}

export function cleanGreeting(value) {
  return {
    heading: cleanText(value?.heading, TEXT_LIMITS.heading, 'The greeting heading').replace(/\n+/g, ' '),
    message: cleanText(value?.message, TEXT_LIMITS.message, 'The greeting').replace(/\n{3,}/g, '\n\n'),
    signature: cleanText(value?.signature, TEXT_LIMITS.signature, 'The From line').replace(/\n+/g, ' '),
  }
}

export function cleanDesign(value, arts) {
  const pick = (options, choice, name) => {
    if (typeof choice !== 'string' || !Object.hasOwn(options, choice)) throw new CardError(`Choose one of the listed options for ${name}.`, 400)
    return choice
  }
  const art = value?.art ?? null
  if (art !== null && !arts.some(({ id }) => id === art)) throw new CardError('That picture does not belong to this card.', 400)
  return {
    scene: pick(SCENES, value?.scene, 'the picture'),
    palette: pick(PALETTES, value?.palette, 'the colors'),
    lettering: pick(LETTERINGS, value?.lettering, 'the lettering'),
    art,
    artDirection: cleanText(value?.artDirection, TEXT_LIMITS.artDirection, 'The photo idea'),
    artDescription: cleanText(value?.artDescription, TEXT_LIMITS.artDescription, 'The picture description').replace(/\n+/g, ' '),
  }
}

/** The finished, saved take of an order, or null. */
export function chosenTake(record) {
  const { songStatus, takes } = songState(record)
  if (songStatus !== SONG.COMPLETE) return null
  return takes.find(({ id, status, url }) => id === record.selectedTake?.id && status === 'complete' && url) ?? null
}

// The text Suno was sent is the text that was approved and is sung.
const approvedText = ({ song, lyrics, title }) => ({ lyrics: song?.lyrics ?? lyrics, title: song?.title ?? title })

export async function snapshot(record) {
  const take = chosenTake(record)
  const { recipientName, occasion, senderName } = record.formData
  return {
    ...approvedText(record),
    recipientName: recipientName || '',
    occasion: occasion || '',
    senderName: senderName || '',
    takeId: take.id,
    takeUrl: take.url,
    player: await findPlayer(take),
  }
}

export function newCard(orderNumber, source) {
  const now = new Date().toISOString()
  return {
    orderNumber, revision: 1, status: CARD.DRAFT, createdAt: now, updatedAt: now, source,
    greeting: { heading: `For ${source.recipientName}`.slice(0, TEXT_LIMITS.heading), message: '', signature: source.senderName && `From ${source.senderName}`.slice(0, TEXT_LIMITS.signature) },
    design: defaultDesign(source.occasion),
    arts: [], suggestion: null, photoIdea: null, jobs: {}, share: null,
    audio: null, uploads: [], trash: [],
  }
}

/** What no longer matches the order. */
export function staleParts(card, record) {
  const now = approvedText(record)
  return [
    chosenTake(record)?.id !== card.source.takeId && 'version',
    now.title !== card.source.title && 'title',
    now.lyrics !== card.source.lyrics && 'lyrics',
  ].filter(Boolean)
}

export function requireCurrent(card, record) {
  if (staleParts(card, record).length) throw new CardError('The order changed after this card was made. Review the change first.', 409, 'stale')
}

export function requireRevision(card, revision) {
  if (card.revision !== revision) throw new CardError('This card was changed somewhere else. Nothing was saved. Load the order again to see it.', 409, 'changed')
}

/** A content change: a new revision, which needs approving again. */
export const revise = (card, changes) => ({
  ...card, ...changes, revision: card.revision + 1, status: CARD.DRAFT, approvedAt: null, delivery: null, updatedAt: new Date().toISOString(),
})

/** The state of a paid job, treating an interrupted one as over. */
export function jobState(kind, job) {
  if (!job) return null
  const age = Date.now() - Date.parse(job.startedAt)
  const { status, error = null } = job
  if (status === 'ticket' && age > TICKET_MS) return { status: 'failed', error: 'The photo request never started. Nothing was charged. Try again.' }
  if (status === 'running' && age > (kind === 'text' ? TEXT_STALE_MS : ART_STALE_MS)) {
    return { status: 'failed', error: 'The last request was interrupted. OpenAI may still have charged for it.' }
  }
  return { status: status === 'ticket' ? 'running' : status, error, id: job.id }
}

export const jobRunning = (card, kind) => jobState(kind, card.jobs[kind])?.status === 'running'

/** Whether these edits are what the card already has. */
export const sameContent = (card, { greeting, design }) =>
  JSON.stringify({ greeting, design }) === JSON.stringify({ greeting: card.greeting, design: cleanDesign(card.design, card.arts) })

/** What the dashboard gets. Never the link's hash, a job's ticket or the order's private fields. */
export function cardView(card, record) {
  const { orderNumber, revision, status, updatedAt, approvedAt, source, greeting, design, arts, suggestion, photoIdea = null, jobs, share, audio = null } = card
  const job = (kind) => { const state = jobState(kind, jobs[kind]); return state && { status: state.status, error: state.error, at: jobs[kind].at } }
  return {
    orderNumber, revision, status, updatedAt, approvedAt: approvedAt ?? null, greeting, design, arts, suggestion, photoIdea,
    source: { title: source.title, takeId: source.takeId, hasPlayer: Boolean(source.player) },
    stale: staleParts(card, record),
    jobs: { text: job('text'), art: job('art') },
    share: share && { createdAt: share.createdAt, revision: share.revision, hosted: Boolean(share.audioId) },
    audio,
  }
}

/** Exactly what a recipient sees, and nothing else. */
export const recipientView = ({ source, greeting, design, arts, audio }) => ({
  title: source.title, lyrics: source.lyrics, recipientName: source.recipientName,
  takeUrl: source.takeUrl, player: source.player,
  // Only ever the MP3 of the version this card presents
  audio: audio && audio.takeId === source.takeId ? { seconds: audio.seconds } : null,
  greeting,
  design: {
    scene: design.scene, palette: design.palette, lettering: design.lettering, art: design.art, artDescription: design.artDescription,
    photo: arts.some(({ id, kind }) => id === design.art && kind === 'photo'),
  },
})

/** Copy the card's status onto the order, for the order list. Changes no other field. */
export async function noteOnOrder(card) {
  const note = { status: card.status, takeId: card.source.takeId, ...(card.audio && { mp3: true }) }
  try {
    await updateOrder(card.orderNumber, (record) =>
      record.card?.status === note.status && record.card.takeId === note.takeId && record.card.mp3 === note.mp3 ? null : { ...record, card: note })
  } catch (err) {
    // The card is safe. Opening it again repairs this.
    console.error('Card status not listed:', card.orderNumber, err.name)
  }
}
