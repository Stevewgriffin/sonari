/**
 * Read-only checks against a running site; creates nothing.
 * SITE_URL=https://your-preview.netlify.app npm run test:deployed
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'

const base = process.env.SITE_URL
const get = (path, init) => fetch(new URL(path, base), { redirect: 'manual', ...init })

test('SITE_URL is set', () => assert.ok(base))

for (const path of ['/admin', '/admin?utm_source=chatgpt.com', '/admin/', '/api/admin', '/api/suno-callback?code=x&state=y']) {
  test(`${path} asks a signed-out visitor to sign in`, async () => {
    const res = await get(path)
    const text = await res.text()
    // Neither the dashboard nor the customer app's blank page
    assert.doesNotMatch(text, /Sonari Admin|id="root"/)
    assert.notEqual(res.status, 404)
    assert.ok(res.status < 500)
  })
}

for (const path of [
  'get-order?orderNumber=00000000-0000-4000-8000-000000000000', 'orders', 'take-players', 'select-take', 'check-song-status', 'check-key', 'suno-connection',
  'retry-generation', 'submit-to-suno', 'create-song', 'download-song', 'test-email', 'analyze-submission',
  'card', 'audio-mode', 'payments', 'checkout-preview', 'card-preview', 'card-art?orderNumber=00000000-0000-4000-8000-000000000000&id=x', 'card-audio?orderNumber=00000000-0000-4000-8000-000000000000&id=x',
]) {
  test(`/api/${path} refuses a signed-out visitor`, async () => {
    assert.equal((await get(`/api/${path}`)).status, 401)
    assert.equal((await get(`/api/${path}`, { method: 'POST', body: '{}' })).status, 401)
  })
}

test('an unknown Song Card link shows nothing and is not indexed or cached', async () => {
  for (const path of ['/card/x', `/card/${'A'.repeat(43)}`, `/card/${'A'.repeat(43)}/art`, `/card/${'A'.repeat(43)}/audio`, `/card/${'A'.repeat(43)}/download`]) {
    const res = await get(path)
    assert.equal(res.status, 404)
    assert.match(res.headers.get('x-robots-tag'), /noindex/)
    assert.match(res.headers.get('cache-control'), /no-store/)
    assert.match(await res.text(), /isn't available/)
  }
})

test('customer pages still come from the app', async () => {
  for (const path of ['/', '/commission', '/order/example', '/samples/remembrance', '/samples/anniversary', '/samples/recognition', '/samples/valentine']) assert.match(await (await get(path)).text(), /id="root"/)
})

test('orders and Stripe events need their own proof', async () => {
  assert.ok(['beta', 'test', 'live', 'closed'].includes((await (await get('/api/checkout')).json()).mode))
  assert.equal((await get('/api/checkout', { method: 'POST', body: JSON.stringify({ token: 'A'.repeat(43), action: 'pay' }) })).status, 404)
  assert.ok([400, 503].includes((await get('/api/stripe-webhook', { method: 'POST', body: '{}' })).status))
})

test('the logo files are served', async () => {
  for (const file of ['sonari-wordmark', 'sonari-icon']) assert.match((await get(`/brand/${file}.webp`)).headers.get('content-type'), /image\/webp/)
})

test('order submission stays public and checks its input', async () => {
  assert.equal((await get('/api/submit-order', { method: 'POST', body: '{}' })).status, 400)
})
