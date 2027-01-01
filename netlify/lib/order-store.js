/**
 * Durable order records, one per order number, holding the full customer brief,
 * the generated song and the generation status. The brief is what makes a retry
 * possible without asking the customer to submit again.
 *
 * Every update is conditional on the version it read, so two requests can never
 * both create an order or both run generation for it.
 */
import { getStore } from '@netlify/blobs'
import { indexOrders } from './order-index.js'
import { isPreview } from './runtime.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export const STATUS = {
  UNPAID: 'awaiting-payment',
  GENERATING: 'generating',
  READY: 'awaiting-approval',
  FAILED: 'generation-failed',
}

/** Lower-cased order number if it is a UUID, otherwise null. */
export function normalizeOrderNumber(value) {
  const id = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return UUID.test(id) ? id : null
}

// Previews share their own store, so test orders never mix with real ones and
// are still there after the preview is deployed again.
function store() {
  return getStore({ name: isPreview() ? 'orders-preview' : 'orders', consistency: 'strong' })
}

/** @returns {Promise<{record: object, etag: string} | null>} */
export async function readOrder(orderNumber) {
  const entry = await store().getWithMetadata(orderNumber, { type: 'json' })
  return entry ? { record: entry.data, etag: entry.etag } : null
}

// The storage client retries on its own. If a write landed but its response was
// lost, that retry looks like a conflict, so check whether the winner is us.
async function etagIfOurs(orderNumber, writeId) {
  const stored = await readOrder(orderNumber)
  if (!stored) throw new Error('Order is missing after a write conflict')
  return stored.record.writeId === writeId ? stored.etag : null
}

async function write(record, condition) {
  const writeId = crypto.randomUUID()
  const { modified, etag } = await store().setJSON(record.orderNumber, { ...record, writeId }, condition)
  return modified && etag ? etag : etagIfOurs(record.orderNumber, writeId)
}

/** Create the record. Returns its etag, or null if the order already exists. */
export const createOrder = (record) => write(record, { onlyIfNew: true })

/** Replace the record if nobody changed it since `etag`. Returns the new etag or null. */
export async function replaceOrder(record, etag, { index = true } = {}) {
  const saved = await write(record, { onlyIfMatch: etag })
  // The order is already safe, so a missed list update must not fail it. The
  // dashboard finds and repairs those when it opens.
  if (saved && index) {
    await indexOrders([{ record, etag: saved }]).catch((err) => console.error('Order list not updated:', record.orderNumber, err.name))
  }
  return saved
}

/** The number and version of every stored order, without reading the orders. */
export async function listOrders() {
  const { blobs } = await store().list()
  return blobs.filter(({ key }) => normalizeOrderNumber(key) === key).map(({ key, etag }) => ({ orderNumber: key, etag }))
}

/**
 * Apply `change` to the latest record, again if another request got in first.
 * `change` returns the new record, or null to leave it alone.
 */
export async function updateOrder(orderNumber, change) {
  for (let i = 0; i < 5; i++) {
    const stored = await readOrder(orderNumber)
    if (!stored) throw new Error('Order not found')
    const next = change(stored.record)
    if (!next) return stored.record
    if (await replaceOrder(next, stored.etag)) return next
  }
  throw new Error('Order kept changing')
}

/**
 * Give an order its reference and save it on the order.
 * @returns {Promise<{record: object, etag: string}>} the order as now stored
 */
export async function withReference(stored) {
  for (let i = 0; i < 3; i++) {
    if (stored.record.reference) return stored
    const reference = (await indexOrders([stored])).get(stored.record.orderNumber)
    const record = { ...stored.record, reference }
    const etag = await replaceOrder(record, stored.etag)
    if (etag) return { record, etag }
    stored = await readOrder(record.orderNumber)
  }
  throw new Error('Order kept changing')
}
