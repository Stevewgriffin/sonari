/**
 * Admin access and Suno connection tests. Suno is a fake that enforces the
 * published OAuth rules (PKCE, one-use codes, rotating refresh tokens). It shows
 * our side is correct, not that the real Suno accepts this app.
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, test } from 'node:test'
import { BlobsServer } from '@netlify/blobs/server'
import { TOOLS, answer, mcp, usage } from './fake-suno-mcp.js'

const realFetch = globalThis.fetch
const directory = await mkdtemp(join(tmpdir(), 'sonari-suno-'))
const blobs = new BlobsServer({ directory, token: 'test' })
const { port } = await blobs.start()
test.after(() => blobs.stop())
process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({
  edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}`, token: 'test', siteID: 'test-site', primaryRegion: 'us-east-2',
})).toString('base64')

const { default: connection } = await import('../netlify/functions/suno-connection.js')
const { default: callback } = await import('../netlify/functions/suno-callback.js')
const { disconnect, getAccessToken } = await import('../netlify/lib/suno-auth.js')
const { deleteSecret, readSecret, readTools, writeSecret } = await import('../netlify/lib/suno-store.js')

const ORIGIN = 'https://agent-1--sonari-test.netlify.app'
const ISSUER = 'https://auth.suno.com/oauth'
const ADMIN = { user: { id: 'admin-1' } }

let suno, queue
const oauthError = (error) => Response.json({ error }, { status: 400 })
const issue = (extra) => {
  suno.access = `access-${++suno.issued}`
  suno.refresh = `refresh-${suno.issued}`
  return Response.json({ access_token: suno.access, refresh_token: suno.refresh, token_type: 'Bearer', expires_in: suno.expiresIn, scope: 'profile:read offline_access', ...extra })
}

function fakeSuno(url, init) {
  const { pathname } = url
  if (pathname === '/.well-known/oauth-protected-resource/mcp') {
    return Response.json({ resource: 'https://api.suno.com/mcp', authorization_servers: [suno.issuer], scopes_supported: ['profile:read', 'offline_access'] })
  }
  if (pathname.startsWith('/.well-known/oauth-authorization-server')) {
    return Response.json({
      issuer: ISSUER, authorization_endpoint: `${ISSUER}/authorize`, token_endpoint: suno.tokenEndpoint,
      registration_endpoint: `${ISSUER}/register`, revocation_endpoint: `${ISSUER}/revoke`,
      response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: suno.pkce, token_endpoint_auth_methods_supported: ['none'],
    })
  }
  if (pathname === '/oauth/register') {
    if (suno.refuseRegistration) return oauthError('invalid_redirect_uri')
    suno.registrations.push(JSON.parse(init.body))
    return Response.json({ ...JSON.parse(init.body), client_id: 'client-1' }, { status: 201 })
  }
  if (pathname === '/oauth/token') {
    const form = new URLSearchParams(init.body)
    suno.tokenCalls.push(form)
    if (suno.tokenDown) return new Response('secret-detail', { status: 503 })
    if (form.get('grant_type') === 'refresh_token') {
      return form.get('refresh_token') === suno.refresh ? issue() : oauthError('invalid_grant')
    }
    const challenge = createHash('sha256').update(form.get('code_verifier')).digest('base64url')
    const valid = form.get('code') === 'code-1' && challenge === suno.challenge && form.get('redirect_uri') === `${ORIGIN}/api/suno-callback`
    suno.challenge = null
    return valid ? issue() : oauthError('invalid_grant')
  }
  if (pathname === '/oauth/revoke') { suno.revoked.push(new URLSearchParams(init.body).get('token')); return new Response() }
  if (url.href === 'https://api.suno.com/mcp') {
    if (new Headers(init.headers).get('authorization') !== `Bearer ${suno.access}`) return new Response('', { status: 401 })
    return mcp(init, { tools: suno.tools, call: (name) => { suno.called.push(name); return answer(suno.usage) } })
  }
  throw new Error(`Unexpected request to ${url}`)
}

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input?.url ?? input)
  if (url.hostname !== 'localhost') {
    assert.equal(init.redirect, 'error', 'Suno requests must not follow redirects')
    return fakeSuno(url, init)
  }
  // Conditional writes are atomic in the hosted store; the local one needs a queue.
  const run = queue.then(() => realFetch(input, init))
  queue = run.catch(() => {})
  return run
}

beforeEach(async () => {
  queue = Promise.resolve()
  suno = {
    issuer: ISSUER, tokenEndpoint: `${ISSUER}/token`, pkce: ['S256'], issued: 0, expiresIn: 3600, tools: TOOLS,
    registrations: [], tokenCalls: [], revoked: [], called: [], usage: usage({ user_email: 'private@example.test' }),
  }
  process.env.SUNO_TOKEN_KEY = 'k'.repeat(40)
  globalThis.Netlify = { context: { site: { name: 'sonari-test' }, deploy: { context: 'deploy-preview' } } }
  await Promise.all([deleteSecret('connection'), deleteSecret('client/agent-1--sonari-test.netlify.app')])
})

const act = (action, { origin = ORIGIN, context = ADMIN, from = origin } = {}) =>
  connection(new Request(`${origin}/api/suno-connection`, { method: 'POST', headers: { origin: from }, body: JSON.stringify({ action }) }), context)
const status = async () => (await connection(new Request(`${ORIGIN}/api/suno-connection`), ADMIN)).json()
const finish = async (query, context = ADMIN) => {
  const res = await callback(new Request(`${ORIGIN}/api/suno-callback?${new URLSearchParams(query)}`), context)
  return res.headers.get('location')
}
async function begin() {
  const { url } = await (await act('connect')).json()
  const params = new URL(url).searchParams
  suno.challenge = params.get('code_challenge')
  return { url, params, state: params.get('state') }
}
const connect = async () => assert.equal(await finish({ code: 'code-1', state: (await begin()).state }), '/admin?suno=connected')

test('every function except ordering, Stripe and private card links refuses signed-out visitors', async () => {
  const folder = new URL('../netlify/functions/', import.meta.url)
  const pages = ['admin.js', 'suno-callback.js']
  for (const file of await readdir(folder)) {
    if (['submit-order.js', 'create-order.js', 'song-card.js', 'checkout.js', 'stripe-webhook.js'].includes(file)) continue
    const { default: handler } = await import(new URL(file, folder))
    for (const context of [undefined, {}, { user: undefined }]) {
      const res = await handler(new Request(`${ORIGIN}/x?orderNumber=1`, { headers: { 'x-nf-user': 'admin' } }), context)
      if (pages.includes(file)) {
        assert.notEqual(res.status, 200, file)
        assert.doesNotMatch(await res.text(), /Order Number/, file)
      } else assert.equal(res.status, 401, file)
    }
  }
})

test('requests from another website are refused even when signed in', async () => {
  for (const from of ['https://evil.test', 'null']) assert.equal((await act('disconnect', { from })).status, 403)
})

test('sign-in uses PKCE, one-time state and a redirect on this project only', async () => {
  const { url, params, state } = await begin()
  assert.ok(url.startsWith(`${ISSUER}/authorize?`))
  assert.equal(params.get('code_challenge_method'), 'S256')
  assert.equal(params.get('redirect_uri'), `${ORIGIN}/api/suno-callback`)
  assert.equal(params.get('resource'), 'https://api.suno.com/mcp')
  assert.ok(state.length >= 40)
  assert.notEqual((await begin()).state, state)
  assert.equal(suno.registrations.length, 1)
  assert.equal(suno.registrations[0].token_endpoint_auth_method, 'none')

  for (const origin of ['https://evil.test', 'https://sonari-test.netlify.app.evil.test', 'https://sonarimusic.com', 'https://xsonari-test.netlify.app']) {
    assert.equal((await act('connect', { origin })).status, 400, origin)
  }
})

test('connecting stores tokens encrypted and shows none of them', async () => {
  await connect()
  const shown = await status()
  assert.equal(shown.connected, true)
  assert.equal(shown.canRefresh, true)
  assert.doesNotMatch(JSON.stringify(shown), /access-|refresh-|client-1/)

  const files = await readdir(directory, { recursive: true, withFileTypes: true })
  const text = (await Promise.all(files.filter((f) => f.isFile()).map((f) => readFile(join(f.parentPath, f.name), 'utf8')))).join()
  assert.doesNotMatch(text, /access-1|refresh-1|client-1/)

  process.env.SUNO_TOKEN_KEY = 'z'.repeat(40)
  await assert.rejects(readSecret('connection'))
})

test('a callback is refused when replayed, expired, forged or from another admin', async () => {
  assert.equal(await finish({ code: 'code-1' }), '/admin?suno=invalid_state')
  assert.equal(await finish({ code: 'code-1', state: 'made-up' }), '/admin?suno=invalid_state')

  const other = await begin()
  assert.equal(await finish({ code: 'code-1', state: other.state }, { user: { id: 'admin-2' } }), '/admin?suno=invalid_state')
  const wrongIssuer = await begin()
  assert.equal(await finish({ code: 'code-1', state: wrongIssuer.state, iss: 'https://evil.test' }), '/admin?suno=invalid_state')
  assert.equal(suno.tokenCalls.length, 0)

  const { state } = await begin()
  const results = await Promise.all([finish({ code: 'code-1', state }), finish({ code: 'code-1', state })])
  assert.equal(results.filter((r) => r === '/admin?suno=connected').length, 1)
  assert.equal(await finish({ code: 'code-1', state }), '/admin?suno=invalid_state')
  assert.equal(suno.tokenCalls.length, 1)
})

test('refusals and failures leave nothing connected and are reported plainly', async () => {
  assert.equal(await finish({ error: 'access_denied', state: (await begin()).state }), '/admin?suno=denied')
  assert.equal(await finish({ code: 'wrong', state: (await begin()).state }), '/admin?suno=exchange_failed')
  assert.equal((await status()).code, 'not_connected')

  await deleteSecret('client/agent-1--sonari-test.netlify.app')
  suno.refuseRegistration = true
  assert.match((await (await act('connect')).json()).error, /refused to register/)
})

test('metadata pointing away from Suno or without PKCE is refused', async () => {
  for (const change of [{ issuer: 'https://evil.test' }, { tokenEndpoint: 'https://evil.test/token' }, { pkce: ['plain'] }]) {
    Object.assign(suno, { issuer: ISSUER, tokenEndpoint: `${ISSUER}/token`, pkce: ['S256'] }, change)
    assert.equal((await act('connect')).status, 502)
  }
  assert.equal(suno.registrations.length, 0)
})

test('without an encryption key nothing is sent to Suno', async () => {
  for (const key of ['', 'short']) {
    process.env.SUNO_TOKEN_KEY = key
    assert.equal((await status()).code, 'no_key')
    assert.equal((await (await act('connect')).json()).code, 'no_key')
  }
  assert.equal(suno.registrations.length, 0)
})

test('the check shows the plan and credits, and never creates a song or shows personal data', async () => {
  await connect()
  const result = await (await act('check')).json()
  assert.deepEqual(result.tools, TOOLS.map((t) => t.name))
  assert.deepEqual(result.account, {
    plan: 'Example Plan', period: 'year', renewsOn: '2030-01-01T00:00:00Z', credits: 8000, monthlyLimit: 10000,
    downloadCredits: 0, visualsCredits: 600, models: ['v6-mini', 'v6', 'v6-wild', 'v6.1', 'v6.1-wild'],
  })
  assert.equal(result.songModel, 'v6.1')
  assert.equal(result.problem, null)
  assert.deepEqual(suno.called, ['account-usage'])
  assert.ok((await readTools()).tools.length)
})

test('the check says when the wrong account is connected or Suno replies differently', async () => {
  await connect()
  suno.usage = usage({ credits_remaining: 50 }, ['v6-mini'])
  assert.match((await (await act('check')).json()).problem, /cannot use model v6\.1/)
  suno.usage = { unexpected: true }
  const result = await (await act('check')).json()
  assert.equal(result.account, null)
  assert.match(result.problem, /could not be read/)
})

test('the check calls nothing if Suno marks the account tool as changing things', async () => {
  await connect()
  suno.tools = TOOLS.map((t) => (t.name === 'account-usage' ? { ...t, annotations: { readOnlyHint: false } } : t))
  assert.equal((await (await act('check')).json()).account, null)
  assert.deepEqual(suno.called, [])
})

test('an expired token is renewed once, even for simultaneous requests', async () => {
  suno.expiresIn = 1
  await connect()
  suno.expiresIn = 3600
  const tokens = await Promise.all([getAccessToken(), getAccessToken(), getAccessToken()])
  assert.deepEqual(new Set(tokens), new Set(['access-2']))
  assert.equal(suno.tokenCalls.filter((f) => f.get('grant_type') === 'refresh_token').length, 1)
  assert.equal((await readSecret('connection')).value.refreshToken, 'refresh-2')
})

test('a token Suno refuses early is renewed and the check still works', async () => {
  await connect()
  suno.access = 'rotated-elsewhere'
  assert.equal((await (await act('check')).json()).ok, true)
})

test('a temporary renewal failure keeps the connection; a refused one asks to reconnect', async () => {
  suno.expiresIn = 1
  await connect()
  suno.tokenDown = true
  const down = await (await act('check')).text()
  assert.match(down, /could not be renewed/)
  assert.doesNotMatch(down, /secret-detail/)
  assert.equal((await status()).connected, true)

  suno.tokenDown = false
  suno.refresh = 'revoked-by-user'
  assert.equal((await (await act('check')).json()).code, 'reconnect')
  assert.equal((await status()).connected, false)
  await connect()
})

test('disconnecting forgets the connection and revokes it at Suno', async () => {
  await connect()
  assert.equal(await disconnect(), true)
  assert.deepEqual(suno.revoked, ['refresh-1'])
  assert.equal((await status()).code, 'not_connected')
  await assert.rejects(getAccessToken(), { code: 'not_connected' })
})

test('previews and production never share a connection', async () => {
  await connect()
  globalThis.Netlify.context.deploy.context = 'production'
  assert.equal((await status()).code, 'not_connected')
})

test('a stored record cannot be passed off as another', async () => {
  await writeSecret('a', { x: 1 }, null)
  const [raw] = (await readdir(directory, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && f.name === 'a' && f.parentPath.includes('entries'))
  const text = await readFile(join(raw.parentPath, raw.name), 'utf8')
  const { getStore } = await import('@netlify/blobs')
  await getStore('suno-connection-preview').set('connection', text)
  await assert.rejects(readSecret('connection'))
})
