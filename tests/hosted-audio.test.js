/** Hosted MP3s. Synthetic orders and silent files only. Storage is a fake and any other host fails. */
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, test } from 'node:test'
import { BlobsServer } from '@netlify/blobs/server'
import { KEY, ORIGIN, fakeSupabase, silentMp3 } from './fake-supabase.js'

const realFetch = globalThis.fetch
const blobs = new BlobsServer({ directory: await mkdtemp(join(tmpdir(), 'sonari-mp3-')), token: 'test' })
const { port } = await blobs.start()
test.after(() => blobs.stop())
process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({
  edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}`, token: 'test', siteID: 'test-site', primaryRegion: 'us-east-2',
})).toString('base64')

let queue, storage
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input?.url ?? input)
  if (url.hostname === 'localhost') {
    const run = queue.then(() => realFetch(input, init))
    queue = run.catch(() => {})
    return run
  }
  if (url.hostname === 'studio-api-prod.suno.com') return Response.json({ iframe_url: `https://suno.com/embed/${url.searchParams.get('url').split('/').at(-1)}` })
  return storage.fetch(input, init)
}

const { default: card } = await import('../netlify/functions/card.js')
const { default: preview } = await import('../netlify/functions/card-preview.js')
const { default: open } = await import('../netlify/functions/song-card.js')
const { default: mode } = await import('../netlify/functions/audio-mode.js')
const { default: orders } = await import('../netlify/functions/orders.js')
const { default: select } = await import('../netlify/functions/select-take.js')
const { getStore } = await import('@netlify/blobs')
const { createOrder, readOrder } = await import('../netlify/lib/order-store.js')
const { readCard, updateCard } = await import('../netlify/lib/card-store.js')
const { fileName, songPath } = await import('../netlify/lib/audio-store.js')
const { checkMp3 } = await import('../netlify/lib/mp3.js')

const context = (name) => { globalThis.Netlify = { context: { deploy: { context: name, id: 'a'.repeat(24) } } } }
// Most tests here are about hosted audio. The ones about modes start from Testing Mode.
beforeEach(async () => {
  queue = Promise.resolve()
  storage = fakeSupabase()
  process.env.SONARI_STORAGE_URL = ORIGIN
  process.env.SONARI_STORAGE_SECRET_KEY = KEY
  delete process.env.supabaseurl
  delete process.env.supabase_api
  context('deploy-preview')
  await getStore({ name: 'site-settings-preview' }).setJSON('audio-mode', { mode: 'hosted' })
})

const ONE = '11111111-1111-4111-8111-111111111111', TWO = '22222222-2222-4222-8222-222222222222'
const ADMIN = { user: { id: 'admin-1' } }
async function order() {
  const orderNumber = crypto.randomUUID()
  const takes = [ONE, TWO].map((id) => ({ id, status: 'complete', url: `https://suno.com/song/${id}`, model: 'v6.1', error: null, warning: null }))
  await createOrder({
    orderNumber, reference: 'SC-20261231-0042', formData: { recipientName: 'Robin', senderName: 'Sam', occasion: 'Birthday', email: 'private@example.test' },
    lyrics: '[Verse 1]\nLa', style: 'S', title: 'Dog’s “Café” / Song', attempts: 1, createdAt: '2026-12-31T18:00:00.000Z', status: 'awaiting-approval', generationError: null,
    song: { status: 'complete', lyrics: '[Verse 1]\nLa', title: 'Dog’s “Café” / Song', key: 'k', submittedAt: '2026-12-31T18:01:00.000Z', takes },
    selectedTake: { id: ONE, url: takes[0].url, selectedAt: '2026-12-31T19:00:00.000Z' },
  })
  return orderNumber
}
const post = async (handler, body, { who = ADMIN, origin = 'https://x.test' } = {}) => {
  const res = await handler(new Request('https://x.test/', { method: 'POST', headers: { origin }, body: JSON.stringify(body) }), who)
  return { http: res.status, ...(await res.json()) }
}
const act = (orderNumber, action, more, options) => post(card, { orderNumber, action, ...more }, options)
const load = async (id) => (await card(new Request(`https://x.test/api/card?orderNumber=${id}`), ADMIN)).json()
const song = silentMp3(30)
const CONFIRMED = { type: 'audio/mpeg', rightVersion: true, rights: true }
const start = (id, bytes = song, more) => act(id, 'audio-start', { size: bytes.length, ...CONFIRMED, ...more })
const put = (url, bytes, type = 'audio/mpeg') => fetch(url, { method: 'PUT', headers: { 'content-type': type }, body: bytes })
async function send(id, bytes = song) {
  const { upload, ...rest } = await start(id, bytes)
  assert.ok(upload, rest.error)
  assert.equal((await put(upload.url, bytes)).status, 200)
  return { id: upload.id, ...(await act(id, 'audio-finish', { id: upload.id })) }
}
async function withCard() {
  const id = await order()
  const { card: made } = await act(id, 'create')
  await act(id, 'save', { revision: 1, greeting: { ...made.greeting, message: 'Hello.' }, design: made.design })
  return id
}
/** A shared, approved card playing its own MP3. */
async function shared() {
  const id = await withCard()
  const { id: mp3 } = await send(id)
  await act(id, 'audio-use', { id: mp3, revision: 2 })
  await act(id, 'approve', { revision: 3 })
  const { link } = await act(id, 'share', { revision: 3 })
  return { id, mp3, path: new URL(link).pathname }
}
const visit = (path) => open(new Request(`https://x.test${path}`))
const file = (location, headers) => fetch(location, { headers })

test('a file goes straight to private storage, is checked, and is used only when accepted', async () => {
  const id = await withCard()
  const before = await readOrder(id)
  const { upload, card: waiting } = await start(id)
  assert.equal(new URL(upload.url).origin, ORIGIN)
  assert.match(new URL(upload.url).pathname, new RegExp(`/sonari-songs-preview/preview/${id}/${ONE}/${upload.id}\\.mp3$`))
  assert.deepEqual([waiting.uploads[0].status, waiting.audio, waiting.revision], ['pending', null, 2])
  assert.equal((await act(id, 'audio-finish', { id: upload.id })).code, 'not_arrived')
  await put(upload.url, song)
  const { card: ready } = await act(id, 'audio-finish', { id: upload.id })
  assert.deepEqual([ready.uploads[0].status, ready.uploads[0].seconds, ready.audio, ready.revision], ['ready', 30, null, 2])
  assert.equal((await readOrder(id)).etag, before.etag)
  // The same address can't replace a file that is already there
  assert.equal((await put(upload.url, silentMp3(40))).status, 409)

  const { card: used } = await act(id, 'audio-use', { id: upload.id, revision: 2 })
  assert.deepEqual([used.audio.id, used.revision, used.status], [upload.id, 3, 'draft'])
  assert.equal((await readOrder(id)).record.card.mp3, true)
  const shown = JSON.stringify([ready, used, await load(id)])
  for (const secret of [KEY, 'token=', '.mp3', 'preview/', 'confirmed']) assert.ok(!shown.includes(secret), secret)
})

test('without its own settings, storage is off and nothing falls back to the older Supabase key', async () => {
  const id = await withCard()
  process.env.supabaseurl = ORIGIN
  process.env.supabase_api = KEY
  const cases = [[undefined, undefined], [ORIGIN, undefined], [ORIGIN, 'eyJhbGciOiJIUzI1NiJ9.legacy.service_role'], ['http://sonari-test.supabase.co', KEY], ['https://evil.test', KEY], ['https://sonari-test.supabase.co.evil.test', KEY]]
  for (const [url, key] of cases) {
    for (const [name, value] of [['SONARI_STORAGE_URL', url], ['SONARI_STORAGE_SECRET_KEY', key]]) if (value) process.env[name] = value; else delete process.env[name]
    assert.equal((await load(id)).storage.ready, false)
    const data = await start(id)
    assert.deepEqual([data.http, data.code], [503, 'storage_not_configured'])
  }
  assert.deepEqual(storage.log, [])
  assert.deepEqual((await load(id)).card.uploads, [])
})

test('a missing, public or loosely limited bucket is refused before anything is sent', async () => {
  const id = await withCard()
  const good = storage.buckets['sonari-songs-preview']
  for (const bucket of [undefined, { ...good, public: true }, { ...good, file_size_limit: null }, { ...good, file_size_limit: 1e9 }, { ...good, allowed_mime_types: null }, { ...good, allowed_mime_types: ['audio/*'] }]) {
    storage.buckets['sonari-songs-preview'] = bucket
    assert.equal((await start(id)).http, 503)
  }
  assert.ok(storage.log.every((line) => line.startsWith('GET bucket/')))
  assert.deepEqual((await load(id)).card.uploads, [])
})

test('starting needs both confirmations, a sensible MP3, and a card for the current version', async () => {
  const id = await withCard()
  for (const more of [{ rights: false }, { rightVersion: 'yes' }, { type: 'text/html' }, { size: 10 }, { size: 31 * 1024 * 1024 }, { size: '99999' }, { size: 30_000.5 }]) {
    assert.equal((await start(id, song, more)).http, 400, JSON.stringify(more))
  }
  assert.equal((await start(await order())).http, 404)
  await post(select, { orderNumber: id, takeId: TWO, current: ONE })
  assert.equal((await start(id)).code, 'stale')
  assert.deepEqual(storage.log, [])
})

test('files that are not whole MP3s are refused, deleted, and never usable', async () => {
  const id = await withCard()
  const cut = silentMp3(60, { xing: true })
  const bad = [
    Buffer.alloc(200_000, '<script>alert(1)</script>'), Buffer.concat([Buffer.from('ID3\x03\0\0\x7f\x7f\x7f\x7f', 'latin1'), Buffer.alloc(50_000)]),
    cut.subarray(0, cut.length / 2), Buffer.concat([silentMp3(8), Buffer.alloc(900_000, 65)]), silentMp3(2), Buffer.alloc(60_000, 0xff),
  ]
  for (const [i, bytes] of bad.entries()) {
    const data = await send(id, bytes)
    assert.ok(data.error, `file ${i}`)
    const item = data.card.uploads.find((upload) => upload.id === data.id)
    assert.equal(item.status, 'rejected')
    assert.equal((await act(id, 'audio-use', { id: data.id, revision: 2 })).http, 400)
    assert.equal((await preview(new Request(`https://x.test/api/card-audio?orderNumber=${id}&id=${data.id}`), ADMIN)).status, 404)
  }
  assert.equal(storage.files.size, 0)

  // Not the size that was announced
  const { upload } = await start(id, song)
  await put(upload.url, silentMp3(31))
  assert.match((await act(id, 'audio-finish', { id: upload.id })).error, /not the size/)
})

test('real-world MP3 layouts are measured correctly', async () => {
  const seconds = async (bytes) => (await checkMp3(bytes.length, async (a, b) => bytes.subarray(a, b))).seconds
  assert.equal(await seconds(silentMp3(200)), 200)
  assert.equal(await seconds(silentMp3(200, { xing: true, tag: 300_000 })), 200)
})

test('a storage outage during the check keeps the upload so it can be checked again', async () => {
  const id = await withCard()
  const { upload } = await start(id)
  await put(upload.url, song)
  storage.down = true
  assert.equal((await act(id, 'audio-finish', { id: upload.id })).http, 503)
  storage.down = false
  assert.equal((await act(id, 'audio-finish', { id: upload.id })).card.uploads[0].status, 'ready')
})

test('a replacement leaves the earlier MP3 playing until it is accepted, and used files cannot be deleted', async () => {
  const { id, mp3, path } = await shared()
  const next = await send(id, silentMp3(45))
  assert.deepEqual([next.card.audio.id, next.card.status, next.card.revision], [mp3, 'approved', 3])
  assert.equal((await act(id, 'audio-remove', { id: mp3 })).http, 409)

  const { card: changed } = await act(id, 'audio-use', { id: next.id, revision: 3 })
  assert.deepEqual([changed.status, changed.revision], ['draft', 4])
  // The link still plays exactly what was approved
  assert.match((await visit(`${path}/audio`)).headers.get('location'), new RegExp(mp3))
  assert.match((await act(id, 'audio-remove', { id: mp3 })).error, /private link still plays/)
  await act(id, 'revoke')
  assert.equal((await act(id, 'audio-remove', { id: mp3 })).http, 200)
  assert.deepEqual([...storage.files.keys()].map((key) => key.includes(next.id)), [true])
})

test('unfinished uploads are given up one at a time and cleaned away for good', async () => {
  const id = await withCard()
  const first = await start(id)
  const second = await start(id)
  assert.deepEqual(second.card.uploads.map((u) => u.id), [second.upload.id])
  assert.equal((await act(id, 'audio-finish', { id: first.upload.id })).http, 404)
  // The old address brings its file back after the first clean-up
  await put(first.upload.url, song)
  assert.equal(storage.files.size, 1)
  await updateCard(id, (c) => ({ ...c, trash: c.trash.map((t) => ({ ...t, at: new Date(Date.now() - 4 * 3_600_000).toISOString() })) }))
  await act(id, 'audio-remove', { id: second.upload.id })
  assert.equal(storage.files.size, 0)
  assert.deepEqual((await readCard(id)).card.trash.map((t) => t.path.includes(second.upload.id)), [true])

  const third = await start(id)
  await updateCard(id, (c) => ({ ...c, uploads: c.uploads.map((u) => ({ ...u, startedAt: new Date(Date.now() - 3 * 3_600_000).toISOString() })) }))
  assert.match((await load(id)).card.uploads[0].error, /never finished/)
  assert.equal((await act(id, 'audio-finish', { id: third.upload.id })).http, 409)
})

test('two admins at once: one accepted file wins, and uploads are never lost', async () => {
  const id = await withCard()
  const a = await send(id, silentMp3(20))
  const b = await send(id, silentMp3(25))
  const results = await Promise.all([a, b].map((item) => act(id, 'audio-use', { id: item.id, revision: 2 })))
  assert.deepEqual(results.map((r) => r.http).sort(), [200, 409])
  const { upload } = await start(id)
  await put(upload.url, song)
  await Promise.all([1, 2, 3].map(() => act(id, 'audio-finish', { id: upload.id })))
  const { card: now } = await load(id)
  assert.deepEqual(now.uploads.map((u) => u.status), ['ready', 'ready', 'ready'])
  assert.equal(now.revision, 3)
})

test('changing the version drops its MP3 and needs review; the wrong version can never be used', async () => {
  const { id, mp3, path } = await shared()
  await post(select, { orderNumber: id, takeId: TWO, current: ONE })
  const list = async () => (await (await orders(new Request(`https://x.test/?search=${id}`), ADMIN)).json()).orders[0]
  assert.deepEqual([(await list()).state, (await list()).mp3], ['card-review', false])
  assert.equal((await act(id, 'share', { revision: 3 })).code, 'stale')
  const { card: fresh } = await act(id, 'refresh', { revision: 3 })
  assert.deepEqual([fresh.audio, fresh.status, fresh.source.takeId], [null, 'draft', TWO])
  assert.equal((await act(id, 'audio-use', { id: mp3, revision: 4 })).code, 'stale')
  assert.deepEqual([(await list()).state, (await list()).mp3], ['card-draft', false])
  // The link was approved for the earlier version and is not swapped
  assert.match(await (await visit(path)).text(), /Play Your Song/)
  assert.match((await visit(`${path}/audio`)).headers.get('location'), new RegExp(`${ONE}/${mp3}`))
})

test("a recipient gets Sonari's player with no Suno embed, no autoplay and no storage details", async () => {
  const { id, mp3, path } = await shared()
  const res = await visit(path)
  const html = await res.text()
  assert.match(html, /Play Your Song/)
  assert.match(html, /Download Your Song<\/a> <span>MP3, 0:30/)
  assert.match(html, new RegExp(`<audio id="song" controls [^>]*src="${path}/audio"`))
  for (const secret of ['<iframe', 'autoplay', 'supabase.co/', 'token=', KEY, id, mp3, 'sonari-songs', 'SC-2026', 'example.test']) assert.ok(!html.includes(secret), secret)
  const csp = res.headers.get('content-security-policy')
  assert.match(csp, /script-src 'sha256-[^']+' 'sha256-[^']+'; media-src 'self' https:\/\/sonari-test\.supabase\.co;/)
  assert.doesNotMatch(csp, /script-src[^;]*unsafe/)
  assert.equal(html.match(/<script>/g).length, 2)
})

test('song and download addresses are fresh, seekable, short-lived and cleanly named', async () => {
  const { path } = await shared()
  const play = await visit(`${path}/audio`), again = await visit(`${path}/audio`), download = await visit(`${path}/download`)
  for (const res of [play, download]) {
    assert.equal(res.status, 302)
    assert.match(res.headers.get('cache-control'), /no-store/)
    assert.match(res.headers.get('x-robots-tag'), /noindex/)
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
  }
  const at = play.headers.get('location')
  assert.notEqual(at, again.headers.get('location'))

  const part = await file(at, { range: 'bytes=1000-1999' })
  assert.deepEqual([part.status, part.headers.get('content-range'), part.headers.get('content-type')], [206, `bytes 1000-1999/${song.length}`, 'audio/mpeg'])
  assert.deepEqual(Buffer.from(await part.arrayBuffer()), song.subarray(1000, 2000))
  assert.equal(part.headers.get('content-disposition'), null)
  const saved = await file(download.headers.get('location'))
  assert.equal(saved.headers.get('content-disposition'), `attachment; filename="Dog's Cafe Song.mp3"`)

  storage.clock = 3 * 60_000
  assert.equal((await file(download.headers.get('location'))).status, 400)
  assert.equal((await file(at)).status, 200)
  storage.clock = 11 * 60_000
  assert.equal((await file(at)).status, 400)
  assert.equal((await file((await visit(`${path}/audio`)).headers.get('location'))).status, 200)
})

test('songs open only through an active link for that card', async () => {
  const { id, mp3, path } = await shared()
  const other = await withCard()
  const token = path.split('/').at(-1)
  for (const guess of [`/card/${'A'.repeat(43)}/audio`, `/card/${id}/audio`, `/card/${mp3}/download`, `${path}/audio/x`, `${path}/audio.mp3`, `/card/${token}A/audio`]) {
    assert.equal((await visit(guess)).status, 404, guess)
  }
  const admin = (order, file, who = ADMIN) => preview(new Request(`https://x.test/api/card-audio?orderNumber=${order}&id=${file}`), who)
  assert.equal((await admin(id, mp3)).status, 302)
  for (const [order, file] of [[other, mp3], [id, '../x'], [id, ''], [id, '__proto__']]) assert.equal((await admin(order, file)).status, 404)
  assert.equal((await admin(id, mp3, {})).status, 401)
  assert.equal((await act(other, 'audio-use', { id: mp3, revision: 2 })).http, 400)

  storage.log = []
  await act(id, 'revoke')
  for (const part of ['', '/audio', '/download']) assert.equal((await visit(path + part)).status, 404)
  assert.deepEqual(storage.log, [])
})

test("cards without a hosted MP3 keep Suno's player, clearly labelled, and offer no song or download", async () => {
  const id = await withCard()
  await act(id, 'approve', { revision: 2 })
  const { pathname } = new URL((await act(id, 'share', { revision: 2 })).link)
  const html = await (await visit(pathname)).text()
  assert.match(html, /This player is provided by Suno/)
  assert.doesNotMatch(html, /Download Your Song|Play Your Song|<audio|id="song"/)
  assert.equal((await visit(`${pathname}/audio`)).status, 404)
  // An uploaded file nobody accepted stays private
  await send(id)
  assert.equal((await visit(`${pathname}/audio`)).status, 404)
  assert.doesNotMatch(await (await visit(pathname)).text(), /Download Your Song/)
})

test('if storage settings disappear, a hosted card falls back to Suno instead of a dead player', async () => {
  const { path } = await shared()
  delete process.env.SONARI_STORAGE_SECRET_KEY
  const html = await (await visit(path)).text()
  assert.match(html, /provided by Suno/)
  assert.doesNotMatch(html, /Play Your Song/)
  assert.equal((await visit(`${path}/audio`)).status, 503)
})

test('preview and production never share a bucket, a path or a card', async () => {
  const { id, path } = await shared()
  const [key] = storage.files.keys()
  assert.match(key, /^sonari-songs-preview\/preview\//)
  context('production')
  assert.equal((await visit(`${path}/audio`)).status, 404)
  assert.equal((await start(id)).http, 404)
  assert.match(songPath(id, ONE, 'x'), /^production\//)
  for (const bad of ['../x', 'a/b', '', '.', 'a b', '%2e']) assert.throws(() => songPath(id, ONE, bad))
})

test('every MP3 action needs a signed-in admin on our own pages, and uploads have a daily limit', async () => {
  const id = await withCard()
  for (const action of ['audio-start', 'audio-finish', 'audio-use', 'audio-remove']) {
    assert.equal((await act(id, action, {}, { who: {} })).http, 401)
    assert.equal((await act(id, action, {}, { origin: 'https://evil.test' })).http, 403)
  }
  assert.deepEqual(storage.log, [])
  let last
  for (let i = 0; i < 11; i++) last = await start(id)
  assert.deepEqual([last.http, last.code], [429, 'limit'])
})

test('cards saved before MP3s existed open and save unchanged', async () => {
  const id = await withCard()
  await updateCard(id, ({ audio, uploads, trash, ...older }) => older)
  const before = await readCard(id)
  const note = (await readOrder(id)).etag
  const { card: opened } = await load(id)
  assert.deepEqual([opened.audio, opened.uploads], [null, []])
  assert.equal((await readCard(id)).etag, before.etag)
  assert.equal((await readOrder(id)).etag, note)
  assert.equal((await send(id)).card.uploads.length, 1)
})

// --- Testing Mode and Hosted Audio Mode ---

const setMode = (body, options) => post(mode, { action: 'set', ...body }, options)
const HOSTED = { mode: 'hosted', current: 'testing', confirm: 'HOSTED' }
const readSetting = async () => (await mode(new Request('https://x.test/api/audio-mode'), ADMIN)).json()
const testing = () => getStore({ name: 'site-settings-preview' }).delete('audio-mode')

test('every environment starts in Testing Mode, and an unreadable setting means Testing Mode', async () => {
  await testing()
  assert.deepEqual(await readSetting(), { mode: 'testing', changedAt: null, environment: 'preview', storage: { ready: true, bucket: 'sonari-songs-preview' } })
  for (const junk of [{}, { mode: 'HOSTED' }, { mode: true }, 'hosted']) {
    await getStore({ name: 'site-settings-preview' }).setJSON('audio-mode', junk)
    assert.equal((await readSetting()).mode, 'testing')
  }
  assert.deepEqual(storage.log, [])
})

test('hosted mode needs a typed confirmation, the current mode, and storage that really answers', async () => {
  await testing()
  for (const more of [{ confirm: undefined }, { confirm: true }, { confirm: 'hosted' }]) assert.equal((await setMode({ ...HOSTED, ...more })).http, 400)
  assert.equal((await setMode({ ...HOSTED, current: 'hosted' })).http, 409)
  assert.equal((await setMode({ ...HOSTED, mode: 'constructor' })).http, 400)
  assert.deepEqual(storage.log, [])

  const good = storage.buckets['sonari-songs-preview']
  for (const bucket of [undefined, { ...good, public: true }]) {
    storage.buckets['sonari-songs-preview'] = bucket
    assert.equal((await setMode(HOSTED)).http, 503)
  }
  storage.buckets['sonari-songs-preview'] = good
  storage.down = true
  assert.equal((await setMode(HOSTED)).http, 503)
  storage.down = false
  delete process.env.SONARI_STORAGE_SECRET_KEY
  assert.equal((await setMode(HOSTED)).code, 'storage_not_configured')
  process.env.SONARI_STORAGE_SECRET_KEY = KEY
  assert.equal((await readSetting()).mode, 'testing')

  assert.equal((await post(mode, { action: 'check' })).checked, true)
  assert.equal((await readSetting()).mode, 'testing')
  const on = await setMode(HOSTED)
  assert.deepEqual([on.http, on.mode], [200, 'hosted'])
  assert.ok(!JSON.stringify(on).includes(KEY) && !JSON.stringify(on).includes('admin-1'))
  assert.equal((await setMode({ mode: 'testing', current: 'hosted' })).mode, 'testing')
  assert.ok(storage.log.every((line) => line.startsWith('GET bucket/')))
})

test('the mode needs a signed-in admin on our own pages, and is separate for the live site', async () => {
  await testing()
  assert.equal((await setMode(HOSTED, { who: {} })).http, 401)
  assert.equal((await mode(new Request('https://x.test/api/audio-mode'), {})).status, 401)
  assert.equal((await setMode(HOSTED, { origin: 'https://evil.test' })).http, 403)
  assert.equal((await setMode(HOSTED)).mode, 'hosted')
  context('production')
  assert.deepEqual([(await readSetting()).mode, (await readSetting()).environment], ['testing', 'production'])
})

test("in Testing Mode an accepted MP3 stays private and everyone gets Suno's player", async () => {
  await testing()
  const { id, path } = await shared()
  const { card: now, storage: { mode: shown } } = await load(id)
  assert.deepEqual([shown, now.delivery, now.nextDelivery, now.share.hosted], ['testing', 'suno', 'suno', false])
  const saved = await preview(new Request(`https://x.test/api/card-preview?orderNumber=${id}`), ADMIN)
  for (const html of [await (await visit(path)).text(), await saved.text(), (await act(id, 'preview', now)).html]) {
    assert.match(html, /This player is provided by Suno/)
    assert.doesNotMatch(html, /<audio|Download Your Song/)
    assert.match(html, /need an internet connection/)
  }
  for (const part of ['audio', 'download']) assert.equal((await visit(`${path}/${part}`)).status, 404)
})

test('changing the mode never changes an approved card or its link until it is approved again', async () => {
  await testing()
  const { id, path } = await shared()
  const before = await readCard(id)
  await setMode(HOSTED)
  assert.match(await (await visit(path)).text(), /provided by Suno/)
  assert.equal((await visit(`${path}/audio`)).status, 404)
  assert.equal((await readCard(id)).etag, before.etag)
  const { card: open1 } = await load(id)
  assert.deepEqual([open1.delivery, open1.nextDelivery], ['suno', 'hosted'])
  assert.match((await act(id, 'preview', open1)).html, /provided by Suno/)
  // What would happen has to be what the admin agreed to
  assert.equal((await act(id, 'approve', { revision: 3, delivery: 'suno' })).http, 409)

  const { card: again } = await act(id, 'approve', { revision: 3, delivery: 'hosted' })
  assert.deepEqual([again.status, again.revision, again.delivery], ['approved', 4, 'hosted'])
  assert.equal((await act(id, 'approve', { revision: 4, delivery: 'hosted' })).card.revision, 4)
  // The first link still shows what it was made with
  assert.match(await (await visit(path)).text(), /provided by Suno/)
  const next = new URL((await act(id, 'share', { revision: 4 })).link).pathname
  assert.match(await (await visit(next)).text(), /Play Your Song/)

  await setMode({ mode: 'testing', current: 'hosted' })
  assert.match(await (await visit(next)).text(), /Download Your Song/)
  assert.equal((await visit(`${next}/audio`)).status, 302)
  const { card: kept } = await load(id)
  assert.deepEqual([kept.delivery, kept.nextDelivery, kept.status], ['hosted', 'suno', 'approved'])
  // Even a new link follows the approval, not the mode
  const third = new URL((await act(id, 'share', { revision: 4 })).link).pathname
  assert.equal((await visit(`${third}/audio`)).status, 302)
})

test('a card approved before modes existed keeps the audio it was approved with', async () => {
  const { id, path } = await shared()
  await updateCard(id, ({ delivery, ...older }) => older)
  await testing()
  assert.equal((await load(id)).card.delivery, 'hosted')
  assert.equal((await visit(`${path}/audio`)).status, 302)
})

test('download names are safe on any system', () => {
  assert.equal(fileName('Dog Gone It, Dad'), 'Dog Gone It, Dad.mp3')
  assert.equal(fileName('../../etc\\pass:wd"\r\nX'), 'etc pass wd X.mp3')
  assert.equal(fileName('ありがとう'), 'Your Song.mp3')
})
