/** What the dashboard's order list shows, and keeping the index complete. */
import { STATUS, listOrders, readOrder, replaceOrder } from './order-store.js'
import { effectiveState } from './generate-order.js'
import { inBatches, indexOrders, readIndex } from './order-index.js'
import { PAYMENT_STATES, paymentState } from './payments.js'
import { SONG, songState } from './song-order.js'

export const PAGE_SIZE = 25
const SYNC_LIMIT = 200

export const STATES = [
  'unpaid', 'received', 'lyrics-failed', 'awaiting-approval', 'submitting', 'generating', 'ready', 'selected', 'card-draft', 'card-approved', 'card-review', 'failed', 'uncertain',
]
const SONG_STATES = {
  [SONG.SUBMITTING]: 'submitting',
  [SONG.GENERATING]: 'generating',
  [SONG.COMPLETE]: 'ready',
  [SONG.TAKES_FAILED]: 'failed',
  [SONG.FAILED]: 'failed',
  [SONG.UNKNOWN]: 'uncertain',
}

/** One state per order, from what is stored. Interrupted work is not shown as running. */
export function orderState(order) {
  const { songStatus } = songState(order)
  if (songStatus === SONG.COMPLETE && order.selectedTake) {
    if (!order.card) return 'selected'
    // The list keeps only the chosen take's ID; the order keeps the whole choice.
    const chosen = order.selectedTake.id ?? order.selectedTake
    return order.card.takeId === chosen ? `card-${order.card.status}` : 'card-review'
  }
  if (songStatus) return SONG_STATES[songStatus]
  const { status } = effectiveState(order)
  return { [STATUS.UNPAID]: 'unpaid', [STATUS.GENERATING]: 'received', [STATUS.FAILED]: 'lyrics-failed' }[status] ?? 'awaiting-approval'
}

const fold = (text) => text.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").toLowerCase()

export async function findOrders({ search, state, payment, from, to, page }) {
  const words = fold(search).split(/\s+/).filter(Boolean)
  const matches = (await readIndex({ from, to }))
    .filter((order) => {
      const text = fold([order.reference, order.title, order.recipient, order.orderNumber].join('\n'))
      return words.every((word) => text.includes(word))
    })
    .map((order) => ({ ...order, state: orderState(order), paid: paymentState(order.payment) }))

  // Each list counts what choosing it would show, given the other one
  const byState = matches.filter((order) => !state || order.state === state)
  const byPayment = matches.filter((order) => !payment || order.paid === payment)
  const tally = (names, orders, field) => orders.reduce((counts, order) => ({ ...counts, [order[field]]: counts[order[field]] + 1 }), Object.fromEntries(names.map((name) => [name, 0])))
  const counts = tally(STATES, byPayment, 'state')
  const payments = tally(PAYMENT_STATES, byState, 'paid')
  const shown = byState.filter((order) => !payment || order.paid === payment)
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const current = Math.min(page, pages)
  return {
    orders: shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
      .map(({ reference, orderNumber, createdAt, title, recipient, state, card, paid, payment: money }) => ({ reference, orderNumber, createdAt, title, recipient, state, mp3: Boolean(card?.mp3) && state !== 'card-review', payment: paid, ...(money?.mode === 'test' && { test: true }) })),
    page: current, pages, total: shown.length, all: byPayment.length, counts, payments, allPayments: byState.length,
  }
}

// Lyrics or a song are being made and will be saved under the version last read.
const busy = (record) => ['received', 'submitting'].includes(orderState(record))

/**
 * Add orders the list is missing, such as those from before it existed, and
 * refresh any whose last change was missed. Changes nothing else about an order.
 */
export async function syncIndex() {
  const [versions, index] = await Promise.all([listOrders(), readIndex()])
  const known = new Map(index.map((entry) => [entry.orderNumber, entry.etag]))
  const outdated = versions.filter(({ orderNumber, etag }) => known.get(orderNumber) !== etag)

  const read = (await inBatches(outdated.slice(0, SYNC_LIMIT), 20, ({ orderNumber }) => readOrder(orderNumber))).filter(Boolean)
  const orders = read.filter(({ record }) => !Number.isNaN(Date.parse(record.createdAt)))
  if (orders.length < read.length) console.error('Orders without a usable date:', read.length - orders.length)

  const references = await indexOrders(orders)
  const saved = await inBatches(orders.filter(({ record }) => !record.reference && !busy(record)), 20, async ({ record, etag }) => {
    const next = { ...record, reference: references.get(record.orderNumber) }
    const newEtag = await replaceOrder(next, etag, { index: false })
    return newEtag && { record: next, etag: newEtag }
  })
  await indexOrders(saved.filter(Boolean))
  return { added: orders.filter(({ record }) => !known.has(record.orderNumber)).length, remaining: Math.max(0, outdated.length - SYNC_LIMIT) }
}
