/** Order references and the admin order list. Synthetic orders only; any request outside local storage fails. */
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, test } from 'node:test'
import { BlobsServer } from '@netlify/blobs/server'

const realFetch = globalThis.fetch
const blobs = new BlobsServer({ directory: await mkdtemp(join(tmpdir(), 'sonari-list-')), token: 'test' })
const { port } = await blobs.start()
test.after(() => blobs.stop())

let failIndex, requests
// The hosted store checks and writes in one step (measured with 20 simultaneous
// writers). The local one does not, so each key's writes take turns here.
const turns = new Map()
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input?.url ?? input)
  assert.equal(url.hostname, 'localhost', `Unexpected request to ${url.hostname}`)
  requests++
  if (failIndex && url.pathname.includes('order-index')) return new Response(null, { status: 401 })
  if ((init.method ?? 'GET').toUpperCase() !== 'PUT') return realFetch(input, init)
  const run = (turns.get(url.pathname) ?? Promise.resolve()).then(() => realFetch(input, init))
  turns.set(url.pathname, run.catch(() => {}))
  return run
}

const { default: orders } = await import('../netlify/functions/orders.js')
const { default: getOrder } = await import('../netlify/functions/get-order.js')
const { createOrder, readOrder, replaceOrder, withReference } = await import('../netlify/lib/order-store.js')
const { businessDate } = await import('../netlify/lib/order-index.js')

const context = (name) => { globalThis.Netlify = { context: { deploy: { context: name } } } }
let site = 0
beforeEach(() => {
  failIndex = false
  requests = 0
  context('deploy-preview')
  // Every test gets its own empty storage.
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({
    edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}`, token: 'test', siteID: `site-${++site}`, primaryRegion: 'us-east-2',
  })).toString('base64')
})

const ADMIN = { user: { id: 'admin-1' } }
const call = (query = '', { method = 'GET', who = ADMIN, origin = 'https://x.test' } = {}) =>
  orders(new Request(`https://x.test/api/orders${query}`, { method, headers: { origin } }), who)
const list = async (query) => (await call(query)).json()
const sync = async () => (await call('', { method: 'POST' })).json()

const make = (fields = {}) => ({
  orderNumber: crypto.randomUUID(),
  formData: { recipientName: 'Synthetic Person', email: 'private@example.test', memory: 'private memory' },
  lyrics: 'private lyrics', style: 'folk', title: 'Test Song', attempts: 1,
  createdAt: '2026-12-31T18:00:00.000Z', status: 'awaiting-approval', generationError: null, ...fields,
})
async function add(fields) {
  const record = make(fields)
  await createOrder(record)
  return record.orderNumber
}
const minute = (n) => new Date(Date.parse('2026-12-31T15:00:00Z') + n * 60_000).toISOString()

test('only a signed-in admin on our own pages can use the list', async () => {
  for (const who of [null, {}]) {
    assert.equal((await call('', { who })).status, 401)
    assert.equal((await call('', { who, method: 'POST' })).status, 401)
  }
  assert.equal((await call('', { method: 'POST', origin: 'https://evil.test' })).status, 403)
  assert.equal(requests, 0)
})

test('130 existing orders are added once, numbered oldest first, and paged', async () => {
  const ids = []
  await Promise.all(Array.from({ length: 130 }, async (_, i) => { ids[i] = await add({ createdAt: minute(i), title: `Song ${i}` }) }))
  assert.equal((await list()).total, 0)

  // Two dashboards opening together must not number anything twice.
  await Promise.all([sync(), sync()])
  const seen = []
  for (let page = 1; page <= 6; page++) {
    const data = await list(`?page=${page}`)
    assert.deepEqual([data.total, data.pages, data.orders.length], [130, 6, page < 6 ? 25 : 5])
    seen.push(...data.orders)
  }
  assert.deepEqual(seen.map((o) => o.orderNumber), ids.toReversed())
  assert.deepEqual(seen.map((o) => o.reference).toReversed(), ids.map((_, i) => `SC-20261231-${String(i + 1).padStart(4, '0')}`))
  assert.equal((await list('?page=99')).page, 6)
  assert.equal((await readOrder(ids[41])).record.reference, 'SC-20261231-0042')

  assert.deepEqual(await sync(), { ok: true, added: 0, remaining: 0 })
  assert.equal((await list()).orders[0].reference, 'SC-20261231-0130')
})

test('a large backlog is added in steps', async () => {
  await Promise.all(Array.from({ length: 230 }, (_, i) => add({ createdAt: minute(i) })))
  assert.deepEqual(await sync(), { ok: true, added: 200, remaining: 30 })
  assert.deepEqual(await sync(), { ok: true, added: 30, remaining: 0 })
  assert.equal((await list()).total, 230)
})

test('orders arriving at the same moment each get their own number, for good', async () => {
  const stored = await Promise.all(Array.from({ length: 30 }, async () => readOrder(await add())))
  const results = await Promise.all(stored.map(withReference))
  const references = results.map((r) => r.record.reference)
  assert.equal(new Set(references).size, 30)
  assert.deepEqual(references.toSorted().at(-1), 'SC-20261231-0030')

  const again = await Promise.all(stored.map(withReference))
  assert.deepEqual(again.map((r) => r.record.reference), references)
})

test('the date is the US Central business day, in winter and summer', async () => {
  assert.equal(businessDate('2027-01-01T05:59:59Z'), '2026-12-31')
  assert.equal(businessDate('2027-01-01T06:00:00Z'), '2027-01-01')
  assert.equal(businessDate('2026-07-02T04:59:59Z'), '2026-07-01')
  await add({ createdAt: '2027-01-01T05:59:59.000Z' })
  await add({ createdAt: '2027-01-01T06:00:00.000Z' })
  await sync()
  assert.deepEqual((await list()).orders.map((o) => o.reference), ['SC-20270101-0001', 'SC-20261231-0001'])
  assert.equal((await list('?from=2027-01-01')).total, 1)
  assert.equal((await list('?to=2026-12-31')).total, 1)
  assert.equal((await list('?from=2026-12-30&to=2026-12-30')).total, 0)
})

test('an order already generated before references keeps its song exactly', async () => {
  const song = {
    status: 'complete', lyrics: 'private lyrics', title: 'Test Song', style: 'folk', key: 'sonari-original', model: 'v6.1',
    submittedAt: minute(5), firstSentAt: minute(5), creditsBefore: 8000,
    takes: [{ id: 'take-1', status: 'complete', url: 'https://suno.com/song/take-1' }, { id: 'take-2', status: 'complete', url: 'https://suno.com/song/take-2' }],
  }
  const id = await add({ song })
  const before = (await readOrder(id)).record
  await sync()
  const { record } = await readOrder(id)
  const { reference, writeId, ...rest } = record
  const { writeId: _, ...original } = before
  assert.equal(reference, 'SC-20261231-0001')
  assert.deepEqual(rest, original)
  assert.equal((await list()).orders[0].state, 'ready')
  const shown = await (await getOrder(new Request(`https://x.test/?orderNumber=${id}`), ADMIN)).json()
  assert.deepEqual([shown.reference, shown.sunoTitle, shown.takes.length], [reference, 'Test Song', 2])
})

test('an order being worked on is listed but not touched', async () => {
  const now = new Date().toISOString()
  const writing = await add({ status: 'generating', attemptStartedAt: now })
  const sending = await add({ song: { status: 'submitting', submittedAt: now } })
  const versions = [(await readOrder(writing)).etag, (await readOrder(sending)).etag]
  await sync()
  assert.deepEqual([(await readOrder(writing)).etag, (await readOrder(sending)).etag], versions)
  assert.equal((await list()).total, 2)
})

test('states come from what is stored; interrupted work is not shown as running', async () => {
  const old = '2026-12-31T18:00:00.000Z'
  const now = new Date().toISOString()
  const cases = {
    received: [{ status: 'generating', attemptStartedAt: now }],
    'lyrics-failed': [{ status: 'generation-failed' }, { status: 'generating', attemptStartedAt: '2020-01-01T00:00:00Z' }],
    'awaiting-approval': [{}],
    submitting: [{ song: { status: 'submitting', submittedAt: now } }],
    generating: [{ song: { status: 'generating', submittedAt: old } }],
    ready: [{ song: { status: 'complete', submittedAt: old } }],
    failed: [{ song: { status: 'failed', submittedAt: old } }, { song: { status: 'takes-failed', submittedAt: old } }],
    uncertain: [{ song: { status: 'unknown', submittedAt: old } }, { song: { status: 'submitting', submittedAt: '2020-01-01T00:00:00Z' } }],
  }
  for (const [state, records] of Object.entries(cases)) for (const record of records) await add({ ...record, title: state })
  await sync()
  const { counts, all } = await list()
  assert.equal(all, 11)
  for (const [state, records] of Object.entries(cases)) {
    assert.equal(counts[state], records.length, state)
    const data = await list(`?state=${state}`)
    assert.equal(data.total, records.length)
    assert.ok(data.orders.every((o) => o.state === state && o.title === state))
    assert.equal(data.all, 11)
  }
})

test('search finds reference, title, recipient and order ID, ignoring accents and quote style', async () => {
  const id = await add({ title: 'Dad’s Café Song', formData: { recipientName: 'Zoë', email: 'private@example.test' } })
  await add({ title: 'Other' })
  await sync()
  const { reference } = (await readOrder(id)).record
  for (const text of [reference, reference.toLowerCase(), "dad's cafe", 'zoe', id, id.toUpperCase(), 'zoe song']) {
    const data = await list(`?search=${encodeURIComponent(text)}`)
    assert.deepEqual(data.orders.map((o) => o.orderNumber), [id], text)
  }
  assert.equal((await list('?search=private@example.test')).total, 0)
  assert.equal((await list('?search=nothing-like-this')).total, 0)
})

test('the list carries no private order details', async () => {
  await add()
  await sync()
  const text = await (await call()).text()
  assert.doesNotMatch(text, /private|etag|writeId/)
  assert.deepEqual(Object.keys(JSON.parse(text).orders[0]).sort(), ['createdAt', 'mp3', 'orderNumber', 'payment', 'recipient', 'reference', 'state', 'title'])
})

test('changes appear in the list, and a missed one is repaired', async () => {
  const id = await add()
  await sync()
  const { record, etag } = await readOrder(id)
  const newer = await replaceOrder({ ...record, status: 'generation-failed' }, etag)
  assert.equal((await list()).orders[0].state, 'lyrics-failed')

  // The order must still be saved when the list can't be.
  failIndex = true
  assert.ok(await replaceOrder({ ...record, song: { status: 'complete', submittedAt: minute(1) } }, newer))
  failIndex = false
  assert.equal((await list()).orders[0].state, 'lyrics-failed')
  await sync()
  assert.equal((await list()).orders[0].state, 'ready')
})

test('preview and production are separate, and nothing is numbered twice after a lost list', async () => {
  const id = await add()
  await sync()
  context('production')
  assert.equal((await list()).total, 0)
  await sync()
  assert.equal((await list()).total, 0)

  context('deploy-preview')
  const { getStore } = await import('@netlify/blobs')
  await getStore('order-index-preview').delete('2026-12-31')
  const later = await add({ createdAt: minute(-60) })
  await sync()
  assert.equal((await readOrder(id)).record.reference, 'SC-20261231-0001')
  assert.equal((await readOrder(later)).record.reference, 'SC-20261231-0002')
})

test('bad filters are refused and a storage failure is not shown as an empty list', async () => {
  for (const query of ['?state=delivered', '?from=yesterday', '?from=2026-13-45', '?from=2027-01-01&to=2026-01-01', '?page=0', '?page=x', `?search=${'x'.repeat(201)}`]) {
    assert.equal((await call(query)).status, 400, query)
  }
  failIndex = true
  assert.equal((await call()).status, 500)
})
