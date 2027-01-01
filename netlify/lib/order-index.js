/**
 * The order list: one record per US Central business day, holding that day's
 * reference counter and a short summary of each order. The order itself stays the
 * source of truth.
 *
 * Every change is conditional on the version it read, so a number and the order it
 * belongs to are saved together and no number is ever given out twice.
 */
import { getStore } from '@netlify/blobs'
import { paymentSummary } from './payments.js'
import { isPreview } from './runtime.js'

const MAX_TRIES = 40
export const REFERENCE = /^SC-(\d{4})(\d{2})(\d{2})-(\d{4,})$/

const store = () => getStore({ name: isPreview() ? 'order-index-preview' : 'order-index', consistency: 'strong' })

const central = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' })
/** The US Central calendar date of a moment, as YYYY-MM-DD. */
export const businessDate = (time) => central.format(new Date(time))

const summary = ({ record, etag }, reference) => ({
  reference,
  orderNumber: record.orderNumber,
  createdAt: record.createdAt,
  title: record.title || '',
  recipient: record.formData?.recipientName || '',
  status: record.status,
  attemptStartedAt: record.attemptStartedAt ?? null,
  song: record.song ? { status: record.song.status, submittedAt: record.song.submittedAt } : null,
  // Left out until a version is chosen
  selectedTake: record.selectedTake?.id,
  // Left out until the order has a Song Card
  card: record.card,
  // Left out for orders from the free beta
  payment: record.payment && paymentSummary(record.payment),
  // The order's version when summarised, so a missed update can be found later
  etag,
})

/**
 * Add or update stored orders. An order keeps its first reference for good.
 * @param {Array<{record: object, etag: string}>} orders
 * @returns {Promise<Map<string, string>>} order number to reference
 */
export async function indexOrders(orders) {
  const days = Map.groupBy(orders, ({ record }) => businessDate(record.createdAt))
  const references = new Map()
  for (const [date, group] of days) {
    for (const entry of await indexDay(date, group)) references.set(entry.orderNumber, entry.reference)
  }
  return references
}

async function indexDay(date, orders) {
  // Orders that already have a reference go first, then the oldest gets the lowest number.
  const sorted = orders.toSorted((a, b) =>
    Boolean(b.record.reference) - Boolean(a.record.reference) || a.record.createdAt.localeCompare(b.record.createdAt))
  for (let i = 0; i < MAX_TRIES; i++) {
    const stored = await store().getWithMetadata(date, { type: 'json' })
    const entries = new Map(stored?.data.orders.map((entry) => [entry.orderNumber, entry]))
    let next = stored?.data.next ?? 1
    const changed = []
    for (const order of sorted) {
      const { orderNumber, reference: known } = order.record
      let reference = entries.get(orderNumber)?.reference ?? known
      if (reference) next = Math.max(next, Number(REFERENCE.exec(reference)[4]) + 1)
      else reference = `SC-${date.replaceAll('-', '')}-${String(next++).padStart(4, '0')}`
      const entry = summary(order, reference)
      entries.set(orderNumber, entry)
      changed.push(entry)
    }
    const day = { next, orders: [...entries.values()] }
    if (stored && JSON.stringify(day) === JSON.stringify(stored.data)) return changed
    const { modified } = await store().setJSON(date, day, stored ? { onlyIfMatch: stored.etag } : { onlyIfNew: true })
    if (modified) return changed
    // Another order changed this day first. Wait a little and use the new version.
    await new Promise((resolve) => setTimeout(resolve, Math.random() * Math.min(50 * (i + 1), 500)))
  }
  throw new Error('Order list kept changing')
}

/** Every summary, optionally only for business days from `from` to `to`, newest first. */
export async function readIndex({ from, to } = {}) {
  const { blobs } = await store().list()
  // A day's first order can take a moment to appear in the listing.
  const dates = new Set([...blobs.map((blob) => blob.key), businessDate(Date.now()), businessDate(Date.now() - 86_400_000)])
  const wanted = [...dates].filter((date) => (!from || date >= from) && (!to || date <= to))
  const days = await inBatches(wanted, 25, (date) => store().get(date, { type: 'json' }))
  return days.flatMap((day) => day?.orders ?? []).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt) || b.reference.localeCompare(a.reference))
}

/** Run `work` on every item, at most `size` at a time, keeping their order. */
export async function inBatches(items, size, work) {
  const results = []
  for (let i = 0; i < items.length; i += size) results.push(...await Promise.all(items.slice(i, i + size).map(work)))
  return results
}
