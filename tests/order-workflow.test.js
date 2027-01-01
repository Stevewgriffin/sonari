/**
 * Order workflow tests. Every network call goes to an in-memory fake; an
 * unexpected host fails the test. Nothing real is stored, emailed or generated.
 */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { BlobsServer } from '@netlify/blobs/server'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fakeStripe, forgetStripe, useStripe } from './fake-stripe.js'

const realFetch = globalThis.fetch
const blobs = new BlobsServer({ directory: await mkdtemp(join(tmpdir(), 'sonari-')), token: 'test' })
const { port } = await blobs.start()
test.after(() => blobs.stop())

const CONTEXT = {
  edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}`,
  token: 'test', siteID: 'test-site', deployID: 'a'.repeat(24), primaryRegion: 'us-east-2',
}
Object.assign(process.env, {
  NETLIFY_BLOBS_CONTEXT: Buffer.from(JSON.stringify(CONTEXT)).toString('base64'),
  // An unreachable site URL: any self-call would be caught by the fake below.
  URL: 'https://custom-domain.invalid',
  ANTHROPIC_API_KEY: 'fake-claude-key', ANTHROPIC_BASE_URL: 'https://gateway.test/ai',
  RESEND_API_KEY: 'fake-resend-key', NOTIFY_EMAIL: 'admin@example.test',
})

const { default: intake } = await import('../netlify/functions/submit-order.js')
const { default: checkout } = await import('../netlify/functions/checkout.js')
const { default: webhook } = await import('../netlify/functions/stripe-webhook.js')
const { default: aliasIntake } = await import('../netlify/functions/create-order.js')
const { default: retry } = await import('../netlify/functions/retry-generation.js')
const { default: getOrder } = await import('../netlify/functions/get-order.js')
const { default: analyze } = await import('../netlify/functions/analyze-submission.js')
const { readOrder, replaceOrder } = await import('../netlify/lib/order-store.js')

// The live site does all of this only after payment, so an order here is also paid.
const paidThrough = (handler) => async (req, context) => {
  const res = await handler(req, context)
  if (globalThis.Netlify || res.status !== 200) return res
  const token = (await res.json()).next.split('/').at(-1)
  await checkout(new Request('https://x.test/', { method: 'POST', body: JSON.stringify({ token, action: 'pay' }) }), context)
  const { session } = stripe.created.at(-1)
  assert.equal((await webhook(stripe.event('checkout.session.completed', stripe.pay(session.id)), context)).status, 200)
  return Response.json({ ok: true, orderNumber: session.metadata.sonari_order })
}
const submit = paidThrough(intake), createAlias = paidThrough(aliasIntake)

const SONG = { lyrics: '[Verse 1]\nSynthetic <line>', title: 'Test Title', style: 'indie pop, warm' }
const BRIEF = {
  recipientName: 'Test & Recipient', relationship: 'Friend', gender: 'f', birthDecade: '1990s', occasion: 'Birthday',
  atBest: 'teaching', driver: 'approval', signature: 'a laugh', memory: 'the balcony', gratitude: 'showing up',
  vocalStyle: 'Pop Clarity & Brightness', vocalGender: 'f', genre: 'indie pop', tempo: 'Warm and tender',
  feeling: 'Loved and held', senderName: 'Tester', email: 'customer@example.test',
}

let stripe, calls, claude, emailStatus, supabase, blobsDown, loseNextWrite
const claudeSong = (input = SONG, stop_reason = 'tool_use') =>
  Response.json({ content: [{ type: 'tool_use', id: 't', name: 'write_song', input }], stop_reason })
const claudeError = (status) => Response.json(
  { error: { type: 'x', message: 'secret-detail fake-claude-key' } }, { status, headers: { 'x-should-retry': 'false' } })

// The local server checks a write's condition and then writes in two steps. The
// hosted service does both atomically, so requests run one at a time here.
let queue = Promise.resolve()
function blobRequest(input, init, method) {
  const result = queue.then(async () => {
    const res = await realFetch(input, init)
    if (method.toUpperCase() !== 'PUT' || !loseNextWrite) return res
    loseNextWrite = false
    return realFetch(input, init)
  })
  queue = result.catch(() => {})
  return result
}

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input?.url ?? input)
  const method = init.method ?? input?.method ?? 'GET'
  if (url.hostname === 'localhost') {
    // 401 rather than a network error: the client waits 25s retrying those.
    if (blobsDown) return new Response(null, { status: 401 })
    return blobRequest(input, init, method)
  }
  if (url.hostname === 'api.stripe.com') return stripe.fetch(input, init)
  const body = init.body ? JSON.parse(init.body) : null
  calls.push({ host: url.hostname, path: url.pathname, method, body })
  if (url.hostname === 'gateway.test') return claude()
  if (url.hostname === 'api.resend.com') return Response.json({}, { status: emailStatus })
  if (url.hostname === 'db.test') {
    if (supabase.down) return new Response('secret-detail', { status: 500 })
    const id = url.searchParams.get('order_number')?.slice(3)
    if (method === 'GET') return Response.json(supabase.rows.filter((r) => r.order_number === id))
    if (method === 'POST') supabase.rows.push(body)
    if (method === 'PATCH') Object.assign(supabase.rows.find((r) => r.order_number === id), body)
    return new Response(null, { status: 201 })
  }
  throw new Error(`Unexpected request to ${url.hostname}`)
}

beforeEach(() => {
  useStripe('live')
  stripe = fakeStripe({ live: true })
  calls = []
  claude = () => claudeSong()
  emailStatus = 200
  supabase = { rows: [], down: false }
  blobsDown = false
  loseNextWrite = false
  delete globalThis.Netlify
  process.env.supabaseurl = 'https://db.test'
  process.env.supabase_api = 'fake-db-key'
})

const ADMIN = { user: { id: 'admin-1' } }
const post = (handler, body, context) =>
  handler(new Request('https://x.test/', { method: 'POST', headers: { origin: 'https://x.test' }, body: JSON.stringify(body) }), { ...ADMIN, ...context })
const load = async (id) => (await getOrder(new Request(`https://x.test/?orderNumber=${id}`), ADMIN)).json()
const emails = () => calls.filter((c) => c.host === 'api.resend.com').map((c) => c.body)
const adminEmail = () => emails().find((e) => e.to === 'admin@example.test')
const claudeCalls = () => calls.filter((c) => c.host === 'gateway.test')

async function failedOrder() {
  claude = () => claudeError(500)
  const { orderNumber } = await (await post(submit, BRIEF)).json()
  calls = []
  claude = () => claudeSong()
  return orderNumber
}

test('success: stores, generates in-process and marks ready', async () => {
  const res = await post(submit, BRIEF)
  const { ok, orderNumber } = await res.json()
  assert.equal(res.status, 200)
  assert.ok(ok)
  assert.deepEqual([...new Set(calls.map((c) => c.host))].sort(), ['api.resend.com', 'db.test', 'gateway.test'])

  const order = await load(orderNumber)
  assert.equal(order.status, 'awaiting-approval')
  assert.equal(order.lyrics, SONG.lyrics)
  assert.equal(order.canRetry, false)
  assert.equal(supabase.rows.length, 1)
  assert.equal(supabase.rows[0].title, SONG.title)

  const mail = adminEmail()
  assert.match(mail.subject, /Order Ready/)
  assert.match(mail.html, /Ready for Approval/)
  assert.match(mail.html, /Test Title/)
  assert.match(mail.html, /Synthetic &lt;line&gt;/)
  assert.equal(emails().length, 2)
})

test('sends the original model, prompts and brief to Claude', async () => {
  await post(submit, { ...BRIEF, pronunciation: 'RO-bin', secondaryDriver: 'appetite', pressureResponse: 'Find a next step', recognition: 'Life is richer because of you.', personalMessage: 'You made our days brighter.' })
  const { body, path } = claudeCalls()[0]
  assert.equal(path, '/ai/v1/messages')
  assert.equal(body.model, 'claude-opus-5-6')
  assert.match(body.system[0].text, /REQUIRED STRUCTURE/)
  assert.equal(body.tools[0].name, 'write_song')
  assert.match(body.messages[0].content, /the balcony/)
  assert.match(body.messages[0].content, /clear bright soprano/)
  assert.match(body.messages[0].content, /RO-bin/)
  assert.match(body.messages[0].content, /Secondary driver:.*Appetite/)
  assert.match(body.messages[0].content, /Find a next step/)
  assert.match(body.messages[0].content, /Life is richer because of you/)
  assert.match(body.messages[0].content, /You made our days brighter/)
  assert.doesNotMatch(body.messages[0].content, /customer@example/)
})

test('failure: order is kept, never marked ready, and errors are redacted', async () => {
  for (const failure of [
    () => claudeError(401), () => claudeError(429), () => claudeError(500),
    () => claudeSong(SONG, 'max_tokens'), () => claudeSong({ lyrics: 'only' }),
    () => Response.json({ content: [], stop_reason: 'refusal' }),
  ]) {
    calls = []
    claude = failure
    const res = await post(submit, BRIEF)
    assert.equal(res.status, 200)
    const { orderNumber } = await res.json()
    const order = await load(orderNumber)
    assert.equal(order.status, 'generation-failed')
    assert.equal(order.canRetry, true)
    assert.equal(supabase.rows.at(-1).status, 'generation-failed')

    const mail = adminEmail()
    assert.match(mail.subject, /Needs Retry/)
    assert.match(mail.html, /NOT READY FOR APPROVAL/)
    assert.doesNotMatch(mail.html + mail.subject, /Ready for Approval|Order Ready|to be determined/)
    assert.doesNotMatch(JSON.stringify([order, mail]), /secret-detail|fake-claude-key/)
  }
})

test('responds once stored, before generation finishes', async () => {
  let release
  claude = () => new Promise((resolve) => { release = () => resolve(claudeSong()) })
  let background
  const res = await post(submit, BRIEF, { waitUntil: (p) => { background = p } })
  const { orderNumber } = await res.json()
  assert.equal((await load(orderNumber)).status, 'generating')
  while (!release) await new Promise((r) => setTimeout(r, 5))
  assert.equal((await post(retry, { orderNumber })).status, 409)
  release()
  await background
  assert.equal((await load(orderNumber)).status, 'awaiting-approval')
  assert.equal(claudeCalls().length, 1)
})

test('storage failure is reported and nothing else happens', async () => {
  blobsDown = true
  const res = await post(submit, BRIEF)
  assert.equal(res.status, 503)
  assert.equal((await res.json()).ok, undefined)
  assert.equal(calls.length, 0)
})

test('a lost storage response does not strand the order', async () => {
  loseNextWrite = true
  const { orderNumber, duplicate } = await (await post(submit, BRIEF)).json()
  assert.equal(duplicate, undefined)
  assert.equal((await load(orderNumber)).status, 'awaiting-approval')
  assert.equal(claudeCalls().length, 1)
})

test('sending the same submission twice, even at once, makes one order', async () => {
  const body = { ...BRIEF, submissionId: crypto.randomUUID() }
  const replies = await Promise.all([post(submit, body), post(submit, body)])
  const again = await post(submit, body)
  const ids = await Promise.all([...replies, again].map(async (r) => (await r.json()).orderNumber))
  assert.equal(new Set(ids).size, 1)
  assert.equal(claudeCalls().length, 1)
  assert.equal(emails().length, 2)
  assert.equal(supabase.rows.length, 1)
})

test('retry: same order becomes ready with no new order and no email', async () => {
  const orderNumber = await failedOrder()
  const res = await post(retry, { orderNumber })
  assert.equal(res.status, 200)
  assert.equal((await load(orderNumber)).lyrics, SONG.lyrics)
  assert.equal(supabase.rows.length, 1)
  assert.equal(supabase.rows[0].status, 'awaiting-approval')
  assert.equal(emails().length, 0)

  const repeat = await (await post(retry, { orderNumber })).json()
  assert.equal(repeat.alreadyGenerated, true)
  assert.equal(claudeCalls().length, 1)
})

test('retry: two at once run generation once', async () => {
  const orderNumber = await failedOrder()
  const statuses = (await Promise.all([post(retry, { orderNumber }), post(retry, { orderNumber })])).map((r) => r.status)
  assert.ok(statuses.includes(200))
  assert.equal(claudeCalls().length, 1)
})

test('retry: a failed retry stays failed and attempts are capped', async () => {
  const orderNumber = await failedOrder()
  claude = () => claudeError(500)
  for (let i = 0; i < 9; i++) assert.equal((await post(retry, { orderNumber })).status, 502)
  assert.equal((await post(retry, { orderNumber })).status, 429)
  assert.equal(claudeCalls().length, 9)
  assert.equal((await load(orderNumber)).status, 'generation-failed')
})

test('retry: an interrupted attempt can be retried', async () => {
  const orderNumber = await failedOrder()
  const { record, etag } = await readOrder(orderNumber)
  await replaceOrder({ ...record, status: 'generating', attemptStartedAt: new Date(Date.now() - 120_000).toISOString() }, etag)
  assert.equal((await load(orderNumber)).status, 'generation-failed')
  assert.equal((await post(retry, { orderNumber })).status, 200)
})

test('retry: unknown and malformed order numbers are refused', async () => {
  assert.equal((await post(retry, { orderNumber: crypto.randomUUID() })).status, 404)
  assert.equal((await post(retry, { orderNumber: '../x' })).status, 400)
  assert.equal((await post(retry, null)).status, 400)
  assert.equal(calls.length, 0)
})

test('retry never replaces lyrics already in Supabase', async () => {
  const orderNumber = await failedOrder()
  supabase.rows[0].lyrics = 'Written by hand'
  await post(retry, { orderNumber })
  assert.equal(supabase.rows[0].lyrics, 'Written by hand')
})

test('Supabase down or not configured: order is still stored and the email says so', async () => {
  supabase.down = true
  const first = await (await post(submit, BRIEF)).json()
  assert.equal((await load(first.orderNumber)).status, 'awaiting-approval')
  assert.match(adminEmail().html, /Supabase copy failed/)

  calls = []
  delete process.env.supabase_api
  await post(submit, BRIEF)
  assert.match(adminEmail().html, /Supabase is not configured/)
})

test('previews never write to Supabase and label the email', async () => {
  globalThis.Netlify = { context: { deploy: { context: 'deploy-preview' } } }
  forgetStripe()
  const { orderNumber } = await (await post(submit, BRIEF)).json()
  assert.equal(calls.filter((c) => c.host === 'db.test').length, 0)
  assert.match(adminEmail().subject, /^\[Preview\]/)
  assert.equal((await load(orderNumber)).status, 'awaiting-approval')
  // A later deploy of the preview still finds the order; production does not.
  globalThis.Netlify = { context: { deploy: { context: 'deploy-preview', id: 'b'.repeat(24) } } }
  assert.equal((await load(orderNumber)).status, 'awaiting-approval')
  delete globalThis.Netlify
  assert.equal(await readOrder(orderNumber), null)
})

test('older Supabase-only rows without lyrics are not shown as ready', async () => {
  supabase.rows.push({ order_number: 'old', recipient_name: 'A', lyrics: '', style: '', status: 'awaiting-approval' })
  const order = await load('old')
  assert.equal(order.status, 'generation-failed')
  assert.equal(order.canRetry, false)
  supabase.down = true
  assert.doesNotMatch(JSON.stringify(await load('old')), /secret-detail/)
})

test('email failure does not lose the order', async () => {
  emailStatus = 500
  const res = await post(submit, BRIEF)
  assert.equal(res.status, 200)
  assert.equal((await load((await res.json()).orderNumber)).status, 'awaiting-approval')
})

test('invalid input is refused before anything is stored', async () => {
  for (const body of [null, [], {}, { recipientName: 'A' }, { ...BRIEF, extras: 'x'.repeat(100_001) }]) {
    assert.ok([400, 413].includes((await post(submit, body)).status))
  }
  assert.equal(calls.length, 0)
})

test('create-order stores for real; analyze-submission keeps its response shape', async () => {
  const { orderNumber } = await (await post(createAlias, BRIEF)).json()
  assert.ok(await readOrder(orderNumber))
  assert.deepEqual(await (await post(analyze, BRIEF)).json(), SONG)
  claude = () => claudeError(401)
  const bad = await post(analyze, BRIEF)
  assert.equal(bad.status, 500)
  assert.doesNotMatch(await bad.text(), /secret-detail/)
})

test('a new order gets its reference straight away, and it survives a retry', async () => {
  claude = () => claudeError(400)
  const { orderNumber } = await (await submit(new Request('https://x.test/', { method: 'POST', body: JSON.stringify(BRIEF) }))).json()
  const { reference } = (await readOrder(orderNumber)).record
  assert.match(reference, /^SC-\d{8}-\d{4}$/)
  claude = () => claudeSong()
  await retry(new Request('https://x.test/', { method: 'POST', headers: { origin: 'https://x.test' }, body: JSON.stringify({ orderNumber }) }), { user: { id: 'a' } })
  const { record } = await readOrder(orderNumber)
  assert.deepEqual([record.reference, record.status, record.title], [reference, 'awaiting-approval', SONG.title])
})
