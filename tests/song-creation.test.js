/**
 * Song creation tests through the real endpoints and MCP client. Suno and storage
 * are fakes, and a request to any other host fails the test. No real song is
 * ever requested.
 */
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, test } from 'node:test'
import { BlobsServer } from '@netlify/blobs/server'
import { TOOLS, answer, mcp, refusal, usage } from './fake-suno-mcp.js'

const realFetch = globalThis.fetch
const blobs = new BlobsServer({ directory: await mkdtemp(join(tmpdir(), 'sonari-song-')), token: 'test' })
const { port } = await blobs.start()
test.after(() => blobs.stop())

Object.assign(process.env, {
  NETLIFY_BLOBS_CONTEXT: Buffer.from(JSON.stringify({
    edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}`,
    token: 'test', siteID: 'test-site', deployID: 'a'.repeat(24), primaryRegion: 'us-east-2',
  })).toString('base64'),
  SUNO_TOKEN_KEY: 'k'.repeat(40),
})

const { default: create } = await import('../netlify/functions/submit-to-suno.js')
const { default: olderCreate } = await import('../netlify/functions/create-song.js')
const { default: status } = await import('../netlify/functions/check-song-status.js')
const { default: download } = await import('../netlify/functions/download-song.js')
const { createOrder, readOrder, updateOrder } = await import('../netlify/lib/order-store.js')
const { readSecret, writeSecret } = await import('../netlify/lib/suno-store.js')

let suno, failWrites, queue
const created = () => suno.calls.filter(([name]) => name === 'audio-create').map(([, args]) => args)

// Remembers keys the way Suno describes, so a repeat is only charged once.
function call(name, args) {
  suno.calls.push([name, args])
  if (name === 'account-usage') return answer(suno.usage)
  if (name === 'audio-retrieve') return suno.clip(args.id)
  assert.equal(name, 'audio-create', 'no other tool may be called')
  if (suno.remembered.has(args.idempotency_key)) return suno.remembered.get(args.idempotency_key)
  return suno.create(args)
}
const make = (args) => {
  suno.charged++
  const reply = answer({ id: 'take-1', clip_ids: ['take-1', 'take-2'], status: 'submitted' })
  suno.remembered.set(args.idempotency_key, reply)
  return reply
}
const clip = (id, state, extra) => answer({ id, status: state, title: 'x', song_url: `https://suno.com/song/${id}`, metadata: { model: 'v6.1' }, ...extra })

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input?.url ?? input)
  if (url.hostname === 'localhost') {
    // Conditional writes are atomic in the hosted store; the local one needs a queue.
    const run = queue.then(() =>
      failWrites && (init.method ?? '').toUpperCase() === 'PUT' ? new Response(null, { status: 401 }) : realFetch(input, init))
    queue = run.catch(() => {})
    return run
  }
  if (url.href !== 'https://api.suno.com/mcp') throw new Error(`Unexpected request to ${url.hostname}`)
  assert.equal(init.redirect, 'error')
  if (suno.offline) throw new TypeError('secret-detail')
  if (suno.signedOut) return new Response('', { status: 401 })
  return mcp(init, { tools: suno.tools, call })
}

const preview = (id) => { globalThis.Netlify = { context: { site: { name: 'sonari-test' }, deploy: { context: 'deploy-preview', id } } } }

beforeEach(async () => {
  suno = { calls: [], charged: 0, remembered: new Map(), usage: usage(), tools: TOOLS, create: make, clip: (id) => clip(id, 'submitted') }
  failWrites = false
  queue = Promise.resolve()
  preview('a'.repeat(24))
  const connection = { accessToken: 'secret-token', refreshToken: null, expiresAt: null, lockedUntil: null, needsReconnect: false, connectedAt: new Date().toISOString() }
  await writeSecret('connection', connection, (await readSecret('connection'))?.etag)
})

// The same fields as orders stored before song creation was tracked.
const LYRICS = '[Verse 1]\nIt’s  “quoted” — ünïcode 🎵\n\n[Chorus]\nLast line \n'
const STYLE = 'indie pop, warm vocals, no autotune'
async function order(fields = {}) {
  const orderNumber = crypto.randomUUID()
  await createOrder({
    orderNumber, formData: { recipientName: 'Test <b>', email: 'customer@example.test' },
    lyrics: LYRICS, style: STYLE, title: 'Dad’s Song', attempts: 1,
    createdAt: new Date().toISOString(), status: 'awaiting-approval', generationError: null, ...fields,
  })
  return orderNumber
}
const ADMIN = { user: { id: 'admin-1' } }
const post = (handler, body, context = ADMIN) => handler(new Request('https://x.test/', {
  method: 'POST', headers: { origin: 'https://x.test' }, body: JSON.stringify(body),
}), context)
const approve = (orderNumber, extra) =>
  post(create, { orderNumber, lyrics: LYRICS, title: 'Dad’s Song', sunoPrompt: STYLE, ...extra })
const statusOf = async (id) => (await status(new Request(`https://x.test/?orderNumber=${id}`), ADMIN)).json()
const songOf = async (id) => (await readOrder(id)).record.song
const age = (id, hours) => updateOrder(id, (r) => ({ ...r, song: { ...r.song, firstSentAt: new Date(Date.now() - hours * 3600_000).toISOString() } }))

test('one click sends the exact approved text once, on v6.1, and keeps both takes', async () => {
  const id = await order()
  const data = await (await approve(id)).json()
  assert.equal(data.songStatus, 'generating')
  assert.deepEqual(data.takes.map((t) => t.id), ['take-1', 'take-2'])
  assert.equal(data.creditsBefore, 8000)

  const [args] = created()
  const { idempotency_key: key, ...rest } = args
  const { record } = await readOrder(id)
  assert.match(record.reference, /^SC-\d{8}-\d{4}$/)
  assert.deepEqual(rest, { lyrics: LYRICS, title: `Dad’s Song [${record.reference}]`, style: STYLE, model: 'v6.1' })
  assert.match(key, /^sonari-[0-9a-f-]{36}$/)
  assert.equal(created().length, 1)

  assert.equal(record.song.title, 'Dad’s Song')
  assert.deepEqual([record.lyrics, record.style, record.title], [LYRICS, STYLE, 'Dad’s Song'])
  assert.deepEqual([record.song.lyrics, record.song.key], [LYRICS, key])
  assert.doesNotMatch(JSON.stringify(data), /sonari-|secret-token/)
})

test('status follows both takes, links to Suno, and stops asking once finished', async () => {
  const id = await order()
  await approve(id)
  assert.equal((await statusOf(id)).songStatus, 'generating')
  assert.equal((await post(download, { orderNumber: id })).status, 409)

  suno.clip = (take) => clip(take, take === 'take-1' ? 'streaming' : 'submitted')
  let data = await statusOf(id)
  assert.equal(data.songStatus, 'generating')
  assert.equal(data.takes[0].url, 'https://suno.com/song/take-1')

  suno.clip = (take) => clip(take, 'complete')
  data = await statusOf(id)
  assert.equal(data.songStatus, 'complete')
  assert.deepEqual(data.takes.map((t) => [t.url, t.model]), [['https://suno.com/song/take-1', 'v6.1'], ['https://suno.com/song/take-2', 'v6.1']])
  assert.equal((await (await post(download, { orderNumber: id })).json()).takes.length, 2)

  const before = suno.calls.length
  assert.equal((await statusOf(id)).songStatus, 'complete')
  assert.equal((await (await approve(id, { repeat: true, checkedSuno: true })).json()).alreadySubmitted, true)
  assert.equal(suno.calls.length, before)
  assert.equal(created().length, 1)
})

test('status never invents progress when Suno is unclear, silent or signed out', async () => {
  const id = await order()
  await approve(id)
  const unclear = [() => refusal('not_found'), () => answer('not json'), (take) => clip(`other-${take}`, 'complete'), () => answer({ id: 'take-1' })]
  for (const reply of unclear) {
    suno.clip = reply
    const data = await statusOf(id)
    assert.equal(data.songStatus, 'generating')
    assert.match(data.notice, /Check again/)
  }
  suno.offline = true
  assert.match((await statusOf(id)).notice, /did not answer.*last known/)
  suno.offline = false
  suno.signedOut = true
  const data = await statusOf(id)
  assert.match(data.notice, /Connect the account again/)
  assert.deepEqual(data.takes.map((t) => t.id), ['take-1', 'take-2'])
})

test('links that are not on suno.com are dropped; failed takes are reported', async () => {
  const id = await order()
  await approve(id)
  suno.clip = (take) => (take === 'take-1' ? clip(take, 'complete', { song_url: 'javascript:alert(1)' }) : clip(take, 'error', { metadata: { error_message: 'Failed' } }))
  const data = await statusOf(id)
  assert.equal(data.songStatus, 'complete')
  assert.equal(data.takes[0].url, null)
  assert.equal(data.takes[1].error, 'Failed')

  const other = await order()
  await approve(other)
  suno.clip = (take) => clip(take, 'error')
  assert.equal((await statusOf(other)).songStatus, 'takes-failed')
  assert.equal((await (await approve(other)).json()).alreadySubmitted, true)
  assert.equal(created().length, 2)
})

test('nothing is sent when the account or the song tool is not as expected', async () => {
  const createTool = TOOLS.find((t) => t.name === 'audio-create')
  const changed = { ...createTool, inputSchema: { ...createTool.inputSchema, required: ['idempotency_key', 'something_new'] } }
  const cases = {
    insufficient_credits: { usage: usage({ credits_remaining: 0 }) },
    model_unavailable: { usage: usage({}, ['v6-mini']) },
    account_unreadable: { usage: { something: 'else' } },
    contract_changed: { tools: TOOLS.map((t) => (t === createTool ? changed : t)) },
    check_failed: { offline: true },
    reconnect: { signedOut: true },
  }
  for (const [code, change] of Object.entries(cases)) {
    const before = suno
    suno = { ...suno, ...change }
    const id = await order()
    const res = await approve(id)
    const data = await res.json()
    assert.equal(data.code, code)
    assert.match(data.error, /Nothing was sent and no credits were used/)
    assert.doesNotMatch(data.error, /secret-/)
    assert.equal(await songOf(id), undefined)
    suno = before
  }
  assert.equal(created().length, 0)
})

test('text over a Suno limit is refused, not shortened', async () => {
  for (const [field, max] of [['lyrics', 5000], ['title', 256 - ' [SC-20261231-0042]'.length], ['sunoPrompt', 1000]]) {
    const res = await approve(await order(), { [field]: '🎵'.repeat(max + 1) })
    assert.equal(res.status, 400)
    assert.match((await res.json()).error, new RegExp(`${max + 1} characters.*(at most|most Suno accepts is) ${max}`))
    assert.equal((await approve(await order(), { [field]: '🎵'.repeat(max) })).status, 200, field)
  }
})

test("a refusal Suno documents starts nothing and allows another click with a new key", async () => {
  for (const code of ['insufficient_credits', 'invalid_request', 'rate_limited', 'feature_not_on_plan']) {
    suno.calls = []
    const id = await order()
    suno.create = () => refusal(code, 'reason from Suno')
    const data = await (await approve(id)).json()
    assert.equal(data.code, code)
    assert.equal(data.songStatus, 'failed')
    assert.match(data.error, /reason from Suno.*No song was started/)
    suno.create = make
    assert.equal((await approve(id)).status, 200)
    const [first, second] = created()
    assert.notEqual(first.idempotency_key, second.idempotency_key)
  }
  const id = await order()
  suno.create = () => ({ rpcError: { code: -32602, message: 'bad' } })
  assert.equal((await (await approve(id)).json()).songStatus, 'failed')
})

const AMBIGUOUS = {
  'server error': () => new Response('secret-detail', { status: 502 }),
  'connection lost': () => { throw new TypeError('secret-detail') },
  'unknown error code': () => refusal('something_new'),
  'still working on this key': () => refusal('idempotency_in_progress'),
  'error without a code': () => ({ isError: true, ...answer('oops') }),
  'not JSON': () => answer('Your songs are on the way!'),
  'no IDs': () => answer({ status: 'submitted' }),
  'empty IDs': () => answer({ clip_ids: [] }),
  'unusable IDs': () => answer({ clip_ids: ['take-1', { id: 2 }] }),
}
for (const [name, reply] of Object.entries(AMBIGUOUS)) {
  test(`uncertain result (${name}): only the identical request can be repeated, charged once`, async () => {
    const id = await order()
    // Suno made the song, but we never got a usable answer.
    suno.create = (args) => { make(args); return reply() }
    const res = await approve(id)
    const text = await res.text()
    assert.match(text, /may or may not have started/)
    assert.doesNotMatch(text, /secret-detail/)
    assert.equal(JSON.parse(text).recovery, 'repeat')

    assert.equal((await approve(id)).status, 409)
    assert.equal((await approve(id, { checkedSuno: true })).status, 409)
    assert.equal(created().length, 1)

    const repeated = await (await post(create, { orderNumber: id, repeat: true, lyrics: 'different', title: 'different', sunoPrompt: 'different' })).json()
    assert.deepEqual(repeated.takes.map((t) => t.id), ['take-1', 'take-2'])
    assert.deepEqual(created()[1], created()[0])
    assert.equal(suno.charged, 1)
  })
}

test('a refused repeat stays uncertain, because the first request may have worked', async () => {
  const id = await order()
  suno.create = () => new Response('', { status: 502 })
  await approve(id)
  suno.create = () => refusal('insufficient_credits')
  assert.equal((await (await post(create, { orderNumber: id, repeat: true })).json()).songStatus, 'unknown')
  assert.equal((await approve(id)).status, 409)
})

test('once Suno has forgotten the key, a repeat is refused and the library must be checked', async () => {
  const id = await order()
  suno.create = () => new Response('', { status: 502 })
  await approve(id)
  await age(id, 23.5)
  assert.equal((await statusOf(id)).recovery, 'check-library')
  assert.equal((await post(create, { orderNumber: id, repeat: true })).status, 409)
  assert.equal(created().length, 1)
  suno.create = make
  assert.equal((await approve(id, { checkedSuno: true })).status, 200)
  assert.notEqual(created()[1].idempotency_key, created()[0].idempotency_key)
})

test('duplicates: simultaneous clicks on either address send one song', async () => {
  // None of these orders has a reference yet, so every click also tries to assign it.
  for (let round = 1; round <= 15; round++) {
    const body = { orderNumber: await order(), lyrics: LYRICS, title: 'T', sunoPrompt: STYLE }
    const results = await Promise.all([post(create, body), post(create, body), post(olderCreate, body), post(create, body)])
    const replies = await Promise.all(results.map((r) => r.json()))
    assert.equal(replies.filter((r) => r.ok && !r.alreadySubmitted).length, 1)
    assert.equal(created().length, round)
  }
  suno.charged = 0

  const unsure = await order()
  suno.create = (args) => { make(args); return new Response('', { status: 502 }) }
  await approve(unsure)
  await Promise.all([post(create, { orderNumber: unsure, repeat: true }), post(create, { orderNumber: unsure, repeat: true })])
  assert.equal(suno.charged, 1)
})

test('an interrupted submission is uncertain; a running one cannot be repeated', async () => {
  const song = { status: 'submitting', lyrics: LYRICS, title: 'T', style: STYLE, model: 'v6.1', key: 'sonari-x' }
  const at = new Date(Date.now() - 120_000).toISOString()
  const id = await order({ song: { ...song, submittedAt: at, firstSentAt: at } })
  assert.equal((await approve(id)).status, 409)
  assert.equal((await statusOf(id)).status, 'unknown')
  const now = new Date().toISOString()
  const fresh = await order({ song: { ...song, submittedAt: now, firstSentAt: now } })
  assert.equal((await approve(fresh, { repeat: true, checkedSuno: true })).status, 409)
  assert.equal(created().length, 0)
  assert.equal((await (await post(create, { orderNumber: id, repeat: true })).json()).songStatus, 'generating')
  // Sent before references existed: the frozen request is repeated exactly.
  assert.deepEqual(created()[0], { lyrics: LYRICS, title: 'T', style: STYLE, model: 'v6.1', idempotency_key: 'sonari-x' })
})

test('storage failures: nothing is sent before a claim, and an accepted song is reported', async () => {
  const id = await order()
  failWrites = true
  assert.match((await (await approve(id)).json()).error, /Nothing was sent/)
  assert.equal(created().length, 0)
  failWrites = false
  suno.create = (args) => { failWrites = true; return make(args) }
  assert.match((await (await approve(id)).json()).error, /take-1, take-2.*could not be saved/)
  failWrites = false
  assert.equal((await approve(id)).status, 409)
  assert.equal(created().length, 1)
})

test('orders that are missing, unfinished or invalid are never sent', async () => {
  assert.equal((await approve(crypto.randomUUID())).status, 404)
  assert.equal((await approve(await order({ status: 'generation-failed' }))).status, 409)
  assert.equal((await approve('../x')).status, 400)
  assert.equal((await approve(await order(), { lyrics: ' ' })).status, 400)
  assert.equal((await post(create, { orderNumber: await order() }, {})).status, 401)
  assert.equal(suno.calls.length, 0)
})

test('status contacts Suno only for an accepted song', async () => {
  assert.equal((await statusOf(await order())).status, 'not-submitted')
  assert.equal((await statusOf(crypto.randomUUID())).error, 'Order not found')
  assert.equal(suno.calls.length, 0)
})

test('orders, songs and the Suno connection carry over to the next preview', async () => {
  const id = await order()
  await approve(id)
  preview('b'.repeat(24))
  suno.clip = (take) => clip(take, 'complete')
  assert.equal((await statusOf(id)).songStatus, 'complete')
})

test('no code can call a Suno tool other than the three this app uses', async () => {
  const lib = new URL('../netlify/lib/', import.meta.url)
  for (const file of await readdir(lib)) {
    assert.doesNotMatch(await readFile(new URL(file, lib), 'utf8'), /['"]audio-(download|covers|full|exten|stems)/, file)
  }
})

test('updateOrder keeps both of two simultaneous changes', async () => {
  const id = await order()
  await Promise.all(['a', 'b'].map((k) => updateOrder(id, (r) => ({ ...r, [k]: 1 }))))
  const { record } = await readOrder(id)
  assert.deepEqual([record.a, record.b], [1, 1])
})
