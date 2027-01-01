/** Paid orders. Stripe, Claude and email are fakes; any other host fails the test. */
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, test } from 'node:test'
import { BlobsServer } from '@netlify/blobs/server'
import { SECRET, fakeStripe, forgetStripe, useStripe } from './fake-stripe.js'

const realFetch = globalThis.fetch
const blobs = new BlobsServer({ directory: await mkdtemp(join(tmpdir(), 'sonari-pay-')), token: 'test' })
const { port } = await blobs.start()
test.after(() => blobs.stop())
Object.assign(process.env, {
  NETLIFY_BLOBS_CONTEXT: Buffer.from(JSON.stringify({ edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}`, token: 'test', siteID: 'test-site', primaryRegion: 'us-east-2' })).toString('base64'),
  ANTHROPIC_API_KEY: 'fake', ANTHROPIC_BASE_URL: 'https://gateway.test/ai', RESEND_API_KEY: 'fake', NOTIFY_EMAIL: 'admin@example.test',
})

let queue, stripe, claude, mail
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input?.url ?? input)
  if (url.hostname === 'localhost') {
    const run = queue.then(() => realFetch(input, init))
    queue = run.catch(() => {})
    return run
  }
  if (url.hostname === 'api.stripe.com') return stripe.fetch(input, init)
  if (url.hostname === 'gateway.test') { claude++; return Response.json({ content: [{ type: 'tool_use', id: 't', name: 'write_song', input: { lyrics: 'La', title: 'T', style: 'S' } }], stop_reason: 'tool_use' }) }
  if (url.hostname === 'api.resend.com') { mail.push(JSON.parse(init.body)); return Response.json({}) }
  throw new Error(`Unexpected request to ${url.hostname}`)
}

const load = async (name) => (await import(`../netlify/functions/${name}.js`)).default
const submit = await load('submit-order'), alias = await load('create-order'), checkout = await load('checkout'), webhook = await load('stripe-webhook')
const checkoutPreview = await load('checkout-preview')
const orders = await load('orders'), getOrder = await load('get-order'), retry = await load('retry-generation'), create = await load('submit-to-suno'), totals = await load('payments')
const { readOrder, listOrders, updateOrder } = await import('../netlify/lib/order-store.js')
const { AMOUNT, paymentMode } = await import('../netlify/lib/payments.js')
const { PRICE } = await import('../src/data/offer.js')

const context = (name) => { globalThis.Netlify = { context: { deploy: { context: name, id: 'a'.repeat(24) } } } }
const live = () => { context('production'); useStripe('live'); stripe = fakeStripe({ live: true }) }
beforeEach(() => {
  queue = Promise.resolve()
  claude = 0
  mail = []
  context('deploy-preview')
  useStripe('test')
  stripe = fakeStripe()
})

const BRIEF = { recipientName: 'Robin <b>', occasion: 'Birthday', memory: '  The lake,\nat dawn ', senderName: 'Anna, Ben & Chris', email: 'buyer@example.test', submittedAt: '2026-12-31T00:00:00.000Z' }
const ADMIN = { user: { id: 'admin' } }
const post = async (handler, body, who) => {
  const res = await handler(new Request('https://x.test/', { method: 'POST', headers: { origin: 'https://x.test' }, body: JSON.stringify(body) }), who)
  return { http: res.status, ...(await res.json()) }
}
const adminGet = async (handler, query = '') => (await handler(new Request(`https://x.test/${query}`), ADMIN)).json()
const ask = (token, action, more) => post(checkout, { token, action, ...more })
async function pending(brief = BRIEF, submissionId = crypto.randomUUID()) {
  const { next } = await post(submit, { ...brief, submissionId })
  return { token: next.split('/').at(-1), submissionId }
}
async function atStripe() {
  const { token } = await pending()
  const { url } = await ask(token, 'pay')
  const { session } = stripe.created.at(-1)
  return { token, url, id: session.id, orderNumber: session.metadata.sonari_order }
}
const send = async (...event) => (await webhook(stripe.event(...event))).status
const record = async (orderNumber) => (await readOrder(orderNumber)).record
async function paid() {
  const order = await atStripe()
  const session = stripe.pay(order.id)
  assert.equal(await send('checkout.session.completed', session), 200)
  return { ...order, session, intent: `pi_${order.id}` }
}

test('previews are a free beta unless set to test, and the live site is closed unless fully set up', async () => {
  const mode = (name, env) => { context(name); forgetStripe(); Object.assign(process.env, env); return paymentMode() }
  const keys = (kind) => ({ STRIPE_SECRET_KEY: `sk_${kind}_abc`, STRIPE_WEBHOOK_SECRET: 'whsec_abc' })
  assert.equal(mode('deploy-preview', {}), 'beta')
  assert.equal(mode('deploy-preview', { SONARI_PAYMENTS: 'test', ...keys('test') }), 'test')
  for (const env of [{ SONARI_PAYMENTS: 'live', ...keys('live') }, { SONARI_PAYMENTS: 'test', ...keys('live') }, { SONARI_PAYMENTS: 'test' }]) assert.equal(mode('deploy-preview', env), 'closed')
  assert.equal(mode('production', { SONARI_PAYMENTS: 'live', ...keys('live') }), 'live')
  for (const env of [{}, { SONARI_PAYMENTS: 'beta' }, { SONARI_PAYMENTS: 'live' }, { SONARI_PAYMENTS: 'live', ...keys('test') }, { SONARI_PAYMENTS: 'test', ...keys('test') }, keys('live'), { SONARI_PAYMENTS: 'live', STRIPE_SECRET_KEY: keys('live').STRIPE_SECRET_KEY }]) {
    assert.equal(mode('production', env), 'closed', JSON.stringify(Object.keys(env)))
    for (const handler of [submit, alias]) assert.deepEqual([(await post(handler, BRIEF)).http, claude, mail.length], [503, 0, 0])
  }
  assert.deepEqual(await listOrders(), [])
  // An unknown environment counts as the live site
  delete globalThis.Netlify
  assert.equal(paymentMode(), 'closed')
})

test('the free beta still works in a preview without Stripe', async () => {
  forgetStripe()
  const { ok, orderNumber, next } = await post(submit, BRIEF)
  assert.deepEqual([ok, next, claude, mail.length], [true, undefined, 1, 2])
  assert.equal((await record(orderNumber)).payment, undefined)
  assert.equal((await adminGet(getOrder, `?orderNumber=${orderNumber}`)).payment.state, 'beta')
  assert.deepEqual(stripe.created, [])
})

test('an order is saved exactly as written, unpaid, and nothing is made or sent', async () => {
  const { token } = await pending()
  const { order } = await ask(token, 'view')
  assert.deepEqual([order.state, order.paid, order.amount], ['pending', false, 1999])
  assert.deepEqual(order.answers, BRIEF)
  // Opening the dashboard adds what the list is missing
  await post(orders, {}, ADMIN)
  const [listed] = (await adminGet(orders, '?payment=pending&state=unpaid')).orders
  assert.deepEqual([listed.state, listed.payment, listed.test], ['unpaid', 'pending', true])
  assert.deepEqual((await record(listed.orderNumber)).formData, BRIEF)
  assert.deepEqual([claude, mail, stripe.created], [0, [], []])
  assert.ok(!JSON.stringify(await record(listed.orderNumber)).includes(token))
})

test('no route starts work on an unpaid, refunded or disputed order', async () => {
  const { orderNumber } = await atStripe()
  const blocked = async () => {
    for (const handler of [retry, create]) assert.equal((await post(handler, { orderNumber, lyrics: 'L', title: 'T', sunoPrompt: 'S' }, ADMIN)).http, 402)
  }
  await blocked()
  // Even if its lyrics somehow existed
  await updateOrder(orderNumber, (r) => ({ ...r, status: 'awaiting-approval', lyrics: 'L' }))
  await blocked()
  for (const change of [{ paidAt: 'x', refunded: 1999 }, { paidAt: 'x', refunded: 0, dispute: { status: 'needs_response' } }]) {
    await updateOrder(orderNumber, (r) => ({ ...r, payment: { ...r.payment, ...change } }))
    await blocked()
  }
  assert.equal(claude, 0)
})

test("Stripe is asked for exactly $19.99 on the server's terms, with no story details", async () => {
  const { token } = await pending()
  await ask(token, 'pay', { amount: 1, currency: 'jpy', orderNumber: crypto.randomUUID(), success_url: 'https://evil.test' })
  const [{ body, session }] = stripe.created
  assert.equal(AMOUNT, Math.round(Number(PRICE.slice(1)) * 100))
  assert.deepEqual([body['line_items[0][price_data][unit_amount]'], body['line_items[0][price_data][currency]'], body['line_items[0][quantity]'], body.mode], ['1999', 'usd', '1', 'payment'])
  assert.equal(body.client_reference_id, session.metadata.sonari_order)
  assert.equal(body.success_url, `https://x.test/order/${token}?payment=returned`)
  assert.doesNotMatch(JSON.stringify(body), /Robin|lake|Anna/)
})

test('pressing pay many times gives one payment page', async () => {
  const { token } = await pending()
  const answers = await Promise.all(Array.from({ length: 5 }, () => ask(token, 'pay')))
  assert.equal(new Set(answers.map(({ url }) => url)).size, 1)
  assert.ok(answers[0].url)
  await ask(token, 'pay')
  assert.equal(stripe.created.length, 1)
})

test('sending the same form again gives the same order; other orders stay out of reach', async () => {
  const id = crypto.randomUUID()
  const [a, b] = await Promise.all([pending(BRIEF, id), pending(BRIEF, id)])
  const other = await pending()
  assert.equal(a.token, b.token)
  assert.notEqual(a.token, other.token)
  assert.match(a.token, /^[\w-]{43}$/)
  for (const guess of [id, '', null, {}, a.token.slice(1), `${a.token}x`, 'A'.repeat(43), '../x']) {
    for (const action of ['view', 'pay']) assert.equal((await ask(guess, action)).http, 404)
  }
  assert.deepEqual(stripe.created, [])
})

test('coming back from Stripe proves nothing by itself', async () => {
  const { token, orderNumber } = await atStripe()
  const { order } = await ask(token, 'view', { returned: true, paid: true, payment_status: 'paid' })
  assert.deepEqual([order.state, order.paid], ['pending', false])
  assert.equal((await record(orderNumber)).status, 'awaiting-payment')
  assert.equal(claude, 0)
})

test('a verified payment starts the work and one confirmation, once, however often it is reported', async () => {
  const { token, id, orderNumber } = await atStripe()
  const session = stripe.pay(id)
  const statuses = await Promise.all([send('checkout.session.completed', session), send('checkout.session.completed', session), send('checkout.session.async_payment_succeeded', session)])
  await ask(token, 'view', { returned: true })
  await send('checkout.session.completed', session)
  assert.deepEqual(statuses, [200, 200, 200])
  assert.deepEqual([claude, mail.length], [1, 2])
  assert.match(mail.find(({ to }) => to === BRIEF.email).text, /Payment received: \$19\.99 \(test payment/)

  const stored = await record(orderNumber)
  assert.deepEqual([stored.status, stored.payment.fee, stored.payment.intent, stored.attempts], ['awaiting-approval', 88, `pi_${id}`, 1])
  assert.deepEqual(stored.formData, BRIEF)
  // Suno still waits for an admin
  assert.equal(stored.song, undefined)
  const { order } = await ask(token, 'view')
  assert.deepEqual([order.state, order.stage, order.answers], ['paid', 'creating', undefined])
  assert.match(order.reference, /^SC-/)
  assert.equal((await ask(token, 'pay')).url, null)
  assert.equal(stripe.created.length, 1)
})

test('if the event is late, the returning customer is confirmed by asking Stripe', async () => {
  const { token, id } = await atStripe()
  stripe.down = true
  assert.equal((await ask(token, 'view', { returned: true })).order.state, 'pending')
  stripe.down = false
  stripe.pay(id)
  assert.equal((await ask(token, 'view', { returned: true })).order.state, 'paid')
  assert.equal(claude, 1)
})

test('unsigned, altered, old, foreign and wrong-mode events are refused', async () => {
  const { id, orderNumber } = await atStripe()
  const session = stripe.pay(id)
  for (const how of [{ secret: 'whsec_other' }, { tamper: (text) => text.replace('evt_', 'evt-') }, { timestamp: Math.floor(Date.now() / 1000) - 600 }, { livemode: true }]) {
    assert.equal(await send('checkout.session.completed', session, how), 400, JSON.stringify(how))
  }
  assert.equal((await webhook(new Request('https://x.test/', { method: 'POST', body: '{}' }))).status, 400)
  assert.equal((await webhook(new Request('https://x.test/'))).status, 405)
  forgetStripe()
  assert.equal(await send('checkout.session.completed', session), 503)
  assert.equal((await record(orderNumber)).payment.paidAt, null)
  assert.equal(claude, 0)
})

test('a payment with the wrong amount, currency, kind, mode or order is flagged and starts nothing', async () => {
  const other = await atStripe()
  for (const change of [{ amount_total: 1 }, { amount_total: 1998 }, { currency: 'jpy' }, { mode: 'setup' }, { livemode: true }, { client_reference_id: other.orderNumber }, { payment_status: 'unpaid' }, { payment_status: 'no_payment_required' }]) {
    const { id, orderNumber } = await atStripe()
    const session = stripe.pay(id, change)
    assert.equal(await send('checkout.session.completed', session), 200)
    const { payment, status } = await record(orderNumber)
    assert.deepEqual([payment.paidAt, status], [null, 'awaiting-payment'], JSON.stringify(change))
    assert.equal(Boolean(payment.problem), !change.payment_status)
  }
  // A real, paid session of another kind naming this order
  const copy = { ...stripe.pay(other.id), id: 'cs_test_made_elsewhere' }
  stripe.sessions.set(copy.id, copy)
  await send('checkout.session.completed', copy)
  assert.equal((await record(other.orderNumber)).payment.paidAt, null)
  assert.deepEqual([claude, mail.length], [0, 0])
})

test('events about anything else on the Stripe account are left alone', async () => {
  const strange = { id: 'cs_test_strange', metadata: {}, payment_status: 'paid' }
  for (const type of ['checkout.session.completed', 'customer.created', 'constructor']) assert.equal(await send(type, strange), 200)
  stripe.sessions.set('cs_test_x', { ...strange, id: 'cs_test_x', metadata: { sonari_order: crypto.randomUUID() } })
  assert.equal(await send('checkout.session.completed', stripe.sessions.get('cs_test_x')), 200)
  assert.equal(claude, 0)
})

test('an expired or failed payment can be tried again on the same order', async () => {
  const { token, id, orderNumber } = await atStripe()
  stripe.sessions.get(id).status = 'expired'
  const urls = await Promise.all([ask(token, 'pay'), ask(token, 'pay')])
  assert.equal(stripe.created.length, 2)
  assert.equal(urls[0].url, urls[1].url)

  const second = stripe.created[1].session
  Object.assign(stripe.sessions.get(second.id), { status: 'complete', payment_status: 'unpaid' })
  // Still being decided by the bank: no second payment page
  assert.equal((await ask(token, 'pay')).processing, true)
  await send('checkout.session.async_payment_failed', second)
  assert.equal((await ask(token, 'view')).order.state, 'failed')
  assert.ok((await ask(token, 'pay')).url)
  assert.equal(stripe.created.length, 3)
  const third = stripe.created[2].session
  await send('checkout.session.completed', stripe.pay(third.id))
  // A late failure changes nothing
  await send('checkout.session.async_payment_failed', second)
  assert.equal((await record(orderNumber)).payment.failedAt, null)
  assert.equal((await ask(token, 'view')).order.state, 'paid')
  assert.equal((await listOrders()).filter(({ orderNumber: n }) => n === orderNumber).length, 1)
  assert.equal(claude, 1)
})

test('refunds and disputes are copied from Stripe, in any order, and never start work', async () => {
  const { orderNumber, intent, token } = await paid()
  const charge = stripe.intents.get(intent).latest_charge
  const state = async () => (await adminGet(getOrder, `?orderNumber=${orderNumber}`)).payment.state
  charge.amount_refunded = 500
  await send('charge.refunded', { id: charge.id, payment_intent: intent })
  assert.equal(await state(), 'part-refunded')
  charge.amount_refunded = 1999
  await send('charge.refunded', { id: charge.id, payment_intent: intent, amount_refunded: 500 })
  assert.equal(await state(), 'refunded')
  assert.equal((await ask(token, 'view')).order.stage, null)
  // The refund failed afterwards
  charge.amount_refunded = 0
  await send('refund.failed', { id: 're_1', payment_intent: intent })
  assert.equal(await state(), 'paid')

  stripe.disputes.set('dp_1', { id: 'dp_1', status: 'needs_response', amount: 1999 })
  await send('charge.dispute.created', { id: 'dp_1', payment_intent: intent })
  assert.equal(await state(), 'disputed')
  stripe.disputes.get('dp_1').status = 'won'
  await send('charge.dispute.closed', { id: 'dp_1', payment_intent: intent })
  await send('charge.dispute.created', { id: 'dp_1', payment_intent: intent })
  assert.equal(await state(), 'paid')
  assert.equal(claude, 1)

  // A refund that arrives before the payment does
  const early = await atStripe()
  const session = stripe.pay(early.id)
  stripe.intents.get(`pi_${early.id}`).latest_charge.amount_refunded = 1999
  await send('charge.refunded', { payment_intent: `pi_${early.id}` })
  await send('checkout.session.completed', session)
  assert.equal((await record(early.orderNumber)).status, 'awaiting-payment')
  assert.equal(claude, 1)
})

test('Stripe being down loses nothing, repeats nothing and gives nothing away', async () => {
  const { token } = await pending()
  stripe.down = true
  const failed = await ask(token, 'pay')
  assert.deepEqual([failed.http, failed.url], [502, undefined])
  assert.doesNotMatch(JSON.stringify(failed), /secret-detail|sk_|whsec/)
  stripe.down = false
  assert.ok((await ask(token, 'pay')).url)
  assert.equal(stripe.created.length, 1)

  const { id, orderNumber } = await atStripe()
  const session = stripe.pay(id)
  stripe.down = true
  assert.equal(await send('checkout.session.completed', session), 500)
  stripe.down = false
  assert.equal(await send('checkout.session.completed', session), 200)
  assert.ok((await record(orderNumber)).payment.paidAt)

  stripe.refuseEmail = true
  const { token: odd } = await pending({ ...BRIEF, email: 'odd@example.invalid' })
  assert.ok((await ask(odd, 'pay')).url)
  assert.equal(stripe.created.at(-1).body.customer_email, undefined)
})

test('live orders use live mode only, and test and live money are never mixed', async () => {
  const testOrder = await paid()
  live()
  assert.equal((await ask(testOrder.token, 'view')).http, 404)
  const { orderNumber, intent } = await paid()
  assert.match(mail.at(-1).subject + mail.at(-2).subject, /^(?!.*Test)/)
  const money = await adminGet(totals)
  assert.deepEqual([money.mode, money.live.orders, money.live.received, money.live.fees, money.test.orders], ['live', 1, 1999, 88, 0])
  const { payment } = await adminGet(getOrder, `?orderNumber=${orderNumber}`)
  assert.equal(payment.link, `https://dashboard.stripe.com/payments/${intent}`)

  context('deploy-preview')
  useStripe('test')
  const preview = await adminGet(totals)
  assert.equal(preview.live.orders, 0)
  assert.ok(preview.test.orders >= 1)
  assert.ok(preview.estimate.cents >= 0)
})

test('an order from one mode cannot be paid in another', async () => {
  const { token } = await pending()
  forgetStripe()
  assert.equal((await ask(token, 'pay')).http, 503)
  assert.deepEqual(stripe.created, [])
})

test('no key, secret or Stripe library reaches the browser code', async () => {
  const files = (await readdir(new URL('../src/', import.meta.url), { recursive: true, withFileTypes: true })).filter((f) => f.isFile())
  for (const f of files) assert.doesNotMatch(await readFile(join(f.parentPath, f.name), 'utf8'), /STRIPE_|SONARI_PAYMENTS|sk_(test|live)|whsec|from 'stripe'|card.?number"/i, f.name)
  assert.ok(SECRET)
})

test('standalone Stripe checkout preview cannot create a Sonari order or spend real money', async () => {
  const url = 'https://deploy-preview-1--sonari.netlify.app/api/checkout-preview'
  globalThis.Netlify.context.site = { name: 'sonari' }
  const request = (who = ADMIN, origin = new URL(url).origin, method = 'POST') =>
    checkoutPreview(new Request(url, { method, headers: { origin } }), who)
  const before = (await listOrders()).length
  assert.equal((await request(null)).status, 401)
  assert.equal((await request(ADMIN, 'https://other.test')).status, 403)
  assert.equal((await request(ADMIN, new URL(url).origin, 'GET')).status, 405)
  process.env.STRIPE_SECRET_KEY = 'sk_live_fake'
  assert.equal((await request()).status, 503)
  useStripe('test')
  globalThis.Netlify.context.deploy.context = 'production'
  assert.equal((await request()).status, 403)
  globalThis.Netlify.context.deploy.context = 'deploy-preview'
  assert.equal(stripe.created.length, 0)
  // The owner can test the checkout even with the customer checkout disabled.
  delete process.env.SONARI_PAYMENTS
  const response = await request()
  assert.equal(response.status, 200)
  assert.match((await response.json()).url, /^https:\/\/checkout\.stripe\.com\//)
  const { body, session } = stripe.created[0]
  assert.equal(session.amount_total, AMOUNT)
  assert.equal(body.client_reference_id, undefined)
  assert.equal(body['metadata[sonari_order]'], undefined)
  assert.equal(body['payment_intent_data[metadata][sonari_order]'], undefined)
  assert.equal(body.customer_email, undefined)
  useStripe('test')
  assert.equal(await send('checkout.session.completed', stripe.pay(session.id)), 200)
  assert.equal((await listOrders()).length, before)
  assert.equal(claude, 0)
  assert.equal(mail.length, 0)
})
