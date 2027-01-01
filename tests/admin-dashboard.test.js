/** Dashboard routing and its order-loading messages. No network. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import vm from 'node:vm'

const { default: admin, config } = await import('../netlify/functions/admin.js')

const ADMIN = { user: { id: 'admin-1' } }

test('the dashboard owns /admin as well as /api/admin', () => {
  for (const path of ['/admin', '/admin/', '/api/admin']) assert.ok(config.path.includes(path), path)
})

test('direct navigation returns the dashboard, with or without a query string', async () => {
  for (const url of ['/admin', '/admin?utm_source=chatgpt.com', '/admin/']) {
    const res = await admin(new Request(`https://x.test${url}`), ADMIN)
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type'), /text\/html/)
    assert.equal(res.headers.get('x-robots-tag'), 'noindex')
    assert.match(await res.text(), /Order Review/)
  }
})

// Runs the page's own script against stand-in elements.
async function loadOrder(orderNumber, response) {
  const html = await (await admin(new Request('https://x.test/admin'), ADMIN)).text()
  const elements = {}
  const element = (id) => (elements[id] ??= { value: '', style: {}, textContent: '', className: '', children: [], replaceChildren() {}, addEventListener() {}, removeAttribute() {} })
  const requested = []
  const page = vm.createContext({
    document: { getElementById: element, addEventListener() {} },
    window: { addEventListener() {} },
    fetch: async (url) => { requested.push(url); return response },
    setTimeout, clearTimeout,
  })
  vm.runInContext(html.match(/<script>([\s\S]*)<\/script>/)[1], page)
  element('orderNumber').value = orderNumber
  element('lyrics').value = 'from the previous order'
  await page.loadOrder()
  return { ...element('status'), createDisabled: element('create').disabled, requested, lyrics: element('lyrics').value, retry: element('retry').style.display }
}

test('a missing order says so and offers no retry', async () => {
  const page = await loadOrder('nope', Response.json({ error: 'Order not found' }, { status: 404 }))
  assert.equal(page.textContent, 'Order not found')
  assert.equal(page.className, 'status error')
  assert.equal(page.retry, 'none')
  assert.equal(page.lyrics, '')
  assert.deepEqual(page.requested, ['/api/get-order?orderNumber=nope'])
})

test('a storage outage is not reported as a missing order', async () => {
  const page = await loadOrder('any', Response.json({ error: 'x' }, { status: 500 }))
  assert.match(page.textContent, /Could not load the order/)
})

test('an empty order number asks for one without a request', async () => {
  const page = await loadOrder('')
  assert.equal(page.textContent, 'Please enter an order number')
  assert.equal(page.requested.length, 0)
})

test('an order that was never sent to Suno loads and can be created', async () => {
  const order = { lyrics: 'saved', style: 'folk', title: 'T', status: 'awaiting-approval' }
  // As stored now, and as older Supabase-only orders are returned
  for (const song of [{ songStatus: null, takes: [], songError: null }, {}]) {
    const page = await loadOrder('any', Response.json({ ...order, ...song }))
    assert.match(page.textContent, /awaiting your approval/)
    assert.equal(page.createDisabled, false)
    assert.equal(page.lyrics, 'saved')
  }
})
