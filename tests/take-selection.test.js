/** Comparing and selecting takes. Synthetic orders only; Suno's player address service is a fake and any other host fails. */
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, test } from 'node:test'
import { BlobsServer } from '@netlify/blobs/server'

const realFetch = globalThis.fetch
const blobs = new BlobsServer({ directory: await mkdtemp(join(tmpdir(), 'sonari-take-')), token: 'test' })
const { port } = await blobs.start()
test.after(() => blobs.stop())
process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({
  edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}`, token: 'test', siteID: 'test-site', primaryRegion: 'us-east-2',
})).toString('base64')

let queue, player, asked, failWrites, beforeWrite
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input?.url ?? input)
  if (url.hostname === 'localhost') {
    const write = (init.method ?? 'GET').toUpperCase() === 'PUT'
    if (write && failWrites) return new Response(null, { status: 401 })
    if (write && beforeWrite) { const run = beforeWrite; beforeWrite = null; await run() }
    // Conditional writes are atomic in the hosted store; the local one needs a queue.
    const run = queue.then(() => realFetch(input, init))
    queue = run.catch(() => {})
    return run
  }
  assert.equal(url.origin + url.pathname, 'https://studio-api-prod.suno.com/api/oembed')
  assert.equal(init.redirect, 'error')
  assert.equal(init.headers, undefined, 'no sign-in is sent')
  asked.push(url.searchParams.get('url'))
  return player(url.searchParams.get('url').split('/').at(-1))
}

const { default: select } = await import('../netlify/functions/select-take.js')
const { default: players } = await import('../netlify/functions/take-players.js')
const { default: getOrder } = await import('../netlify/functions/get-order.js')
const { default: status } = await import('../netlify/functions/check-song-status.js')
const { default: create } = await import('../netlify/functions/submit-to-suno.js')
const { default: orders } = await import('../netlify/functions/orders.js')
const { createOrder, readOrder, updateOrder } = await import('../netlify/lib/order-store.js')

const context = (name, id = 'a'.repeat(24)) => { globalThis.Netlify = { context: { deploy: { context: name, id } } } }
beforeEach(() => {
  queue = Promise.resolve()
  asked = []
  failWrites = false
  beforeWrite = null
  player = (id) => Response.json({ iframe_url: `https://suno.com/embed/${id}` })
  context('deploy-preview')
})

const take = (id, state = 'complete') => ({ id, status: state, url: `https://suno.com/song/${id}`, model: 'v6.1', error: null, warning: null })
async function order(song = {}, fields = {}) {
  const orderNumber = crypto.randomUUID()
  await createOrder({
    orderNumber, reference: undefined, formData: { recipientName: 'Synthetic', email: 'private@example.test' },
    lyrics: 'L', style: 'S', title: 'T', attempts: 1, createdAt: '2026-12-31T18:00:00.000Z', status: 'awaiting-approval', generationError: null,
    song: { status: 'complete', lyrics: 'L', title: 'T', sunoTitle: 'T [x]', style: 'S', key: 'sonari-k', model: 'v6.1', submittedAt: '2026-12-31T18:01:00.000Z', firstSentAt: '2026-12-31T18:01:00.000Z', takes: [take('one'), take('two')], ...song },
    ...fields,
  })
  return orderNumber
}
const ADMIN = { user: { id: 'admin-1' } }
const post = (handler, body, { who = ADMIN, origin = 'https://x.test' } = {}) =>
  handler(new Request('https://x.test/', { method: 'POST', headers: { origin }, body: JSON.stringify(body) }), who)
const get = async (handler, query) => (await handler(new Request(`https://x.test/?${query}`), ADMIN)).json()
const choose = (orderNumber, takeId, current = null, options) => post(select, { orderNumber, takeId, current }, options)
const saved = async (id) => (await readOrder(id)).record.selectedTake

test('a saved choice changes only the selection, and survives reloading and the next preview', async () => {
  const id = await order()
  const { writeId: a, ...before } = (await readOrder(id)).record
  const data = await (await choose(id, 'two')).json()
  assert.equal(data.selectedTake.id, 'two')
  const { writeId: b, selectedTake, ...after } = (await readOrder(id)).record
  assert.deepEqual(after, before)
  assert.deepEqual([selectedTake.id, selectedTake.url], ['two', 'https://suno.com/song/two'])

  context('deploy-preview', 'b'.repeat(24))
  for (const handler of [getOrder, status]) {
    const shown = await get(handler, `orderNumber=${id}`)
    assert.deepEqual(shown.selectedTake, selectedTake)
    assert.equal(shown.songStatus, 'complete')
    assert.deepEqual(shown.takes.map((t) => t.id), ['one', 'two'])
  }
  assert.deepEqual(asked, [])
})

test('changing it needs the current choice; repeating the same click saves nothing new', async () => {
  const id = await order()
  await choose(id, 'one')
  const first = await readOrder(id)
  assert.equal((await choose(id, 'one')).status, 200)
  assert.equal((await readOrder(id)).etag, first.etag)

  const stale = await choose(id, 'two')
  assert.equal(stale.status, 409)
  const data = await stale.json()
  assert.deepEqual([data.code, data.selectedTake.id], ['changed', 'one'])
  assert.equal((await saved(id)).id, 'one')

  assert.equal((await choose(id, 'two', 'one')).status, 200)
  assert.equal((await saved(id)).id, 'two')
})

test('two admins choosing at once: one wins and the other is told', async () => {
  for (let round = 0; round < 10; round++) {
    const id = await order()
    const results = await Promise.all([choose(id, 'one'), choose(id, 'two')])
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
    const winner = await results.find((r) => r.status === 200).json()
    assert.equal((await saved(id)).id, winner.selectedTake.id)
  }
})

test('another change to the order while saving is kept', async () => {
  const id = await order()
  beforeWrite = () => updateOrder(id, (record) => ({ ...record, reference: 'SC-20261231-0777' }))
  assert.equal((await choose(id, 'one')).status, 200)
  const { record } = await readOrder(id)
  assert.deepEqual([record.reference, record.selectedTake.id], ['SC-20261231-0777', 'one'])
})

test('only a finished take of this finished order can be selected, and links are never taken from the request', async () => {
  const id = await order()
  assert.equal((await choose(id, 'someone-elses')).status, 400)
  assert.equal((await choose(id, '__proto__')).status, 400)
  for (const body of [{ orderNumber: id }, { orderNumber: id, takeId: 5, current: null }, { orderNumber: id, takeId: 'one' }, { orderNumber: '../x', takeId: 'one', current: null }]) {
    assert.equal((await post(select, body)).status, 400)
  }
  assert.equal((await choose(crypto.randomUUID(), 'one')).status, 404)
  assert.equal(await saved(id), undefined)

  const refused = [
    [{ takes: [take('one'), take('two', 'error')] }, 'two'],
    [{ takes: [take('one'), { ...take('two'), url: null }] }, 'two'],
    [{ status: 'generating', takes: [take('one'), take('two', 'streaming')] }, 'one'],
    [{ status: 'takes-failed', takes: [take('one', 'error'), take('two', 'error')] }, 'one'],
  ]
  for (const [song, takeId] of refused) {
    const other = await order(song)
    assert.equal((await choose(other, takeId)).status, 409)
    assert.equal(await saved(other), undefined)
  }
  assert.equal((await choose(await order(null, { song: null }), 'one')).status, 400)

  await post(select, { orderNumber: id, takeId: 'one', current: null, url: 'https://evil.test/x' })
  assert.equal((await saved(id)).url, 'https://suno.com/song/one')
})

test('both addresses need a signed-in admin on our own pages', async () => {
  const id = await order()
  for (const who of [null, {}]) {
    assert.equal((await choose(id, 'one', null, { who })).status, 401)
    assert.equal((await players(new Request(`https://x.test/?orderNumber=${id}`), who)).status, 401)
  }
  assert.equal((await choose(id, 'one', null, { origin: 'https://evil.test' })).status, 403)
  assert.equal(await saved(id), undefined)
  assert.deepEqual(asked, [])
})

test('a storage failure is reported and saves nothing', async () => {
  const id = await order()
  failWrites = true
  assert.equal((await choose(id, 'one')).status, 500)
  failWrites = false
  assert.equal(await saved(id), undefined)
})

test('a selected order still cannot be sent to Suno again', async () => {
  const id = await order()
  await choose(id, 'one')
  const data = await (await post(create, { orderNumber: id, lyrics: 'L', title: 'T', sunoPrompt: 'S', repeat: true, checkedSuno: true })).json()
  assert.equal(data.alreadySubmitted, true)
  const { record } = await readOrder(id)
  assert.deepEqual([record.song.key, record.selectedTake.id], ['sonari-k', 'one'])
})

test('the list separates ready from selected, and production sees none of it', async () => {
  const ready = await order({}, { title: 'Unique pair' })
  const chosen = await order({}, { title: 'Unique pair' })
  await post(orders, {})
  await choose(chosen, 'two')
  const data = await get(orders, 'search=unique+pair')
  assert.deepEqual([data.counts.ready, data.counts.selected], [1, 1])
  assert.deepEqual((await get(orders, 'search=unique+pair&state=selected')).orders.map((o) => o.orderNumber), [chosen])
  assert.deepEqual((await get(orders, 'search=unique+pair&state=ready')).orders.map((o) => o.orderNumber), [ready])

  context('production')
  assert.equal((await choose(chosen, 'one', 'two')).status, 404)
  assert.equal((await get(orders, '')).all, 0)
})

test("only this take's own player on suno.com is used", async () => {
  const id = await order({ takes: [take('one'), take('two'), take('three', 'error')] })
  assert.deepEqual((await get(players, `orderNumber=${id}`)).players, [
    { id: 'one', player: 'https://suno.com/embed/one' }, { id: 'two', player: 'https://suno.com/embed/two' },
  ])
  assert.deepEqual(asked, ['https://suno.com/song/one', 'https://suno.com/song/two'])

  const unusable = [
    () => Response.json({ iframe_url: 'https://evil.test/embed/one' }), () => Response.json({ iframe_url: 'https://suno.com/embed/other' }),
    () => Response.json({ iframe_url: 'https://suno.com/embed/one?autoplay=1' }), () => Response.json({}), () => new Response('no', { status: 404 }),
    () => new Response('not json'), () => { throw new TypeError('down') },
  ]
  for (const reply of unusable) {
    player = reply
    assert.deepEqual((await get(players, `orderNumber=${id}`)).players.map((p) => p.player), [null, null])
  }
})
