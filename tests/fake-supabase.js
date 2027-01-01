/** A stand-in for the parts of Supabase Storage this project uses, and silent MP3s made here. */
import assert from 'node:assert/strict'

export const ORIGIN = 'https://sonari-test.supabase.co'
export const KEY = 'sb_secret_synthetic_for_tests'
const LIMIT = 30 * 1024 * 1024

export function fakeSupabase() {
  const bucket = () => ({ public: false, file_size_limit: LIMIT, allowed_mime_types: ['audio/mpeg'] })
  const fake = {
    buckets: { 'sonari-songs-preview': bucket(), 'sonari-songs': bucket() },
    files: new Map(), tokens: new Map(), log: [], down: false, clock: 0,
    now: () => Date.now() + fake.clock,
  }
  const token = (value) => { const id = crypto.randomUUID(); fake.tokens.set(id, value); return id }
  const fail = (status, message) => Response.json({ statusCode: String(status), error: message, message }, { status })

  /** Bytes to a browser: ranges, expiry and download names, as Storage serves them. */
  function serve(url, key, headers) {
    const grant = fake.tokens.get(url.searchParams.get('token'))
    if (grant?.read !== key || grant.until < fake.now()) return fail(400, 'InvalidJWT')
    const file = fake.files.get(key)
    if (!file) return fail(404, 'not_found')
    const out = { 'Content-Type': file.type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' }
    if (url.searchParams.has('download')) out['Content-Disposition'] = `attachment; filename="${url.searchParams.get('download')}"`
    const range = /^bytes=(\d+)-(\d*)$/.exec(headers.get('range') ?? '')
    if (!range) return new Response(file.bytes, { headers: { ...out, 'Content-Length': String(file.bytes.length) } })
    const start = Number(range[1]), end = Math.min(range[2] ? Number(range[2]) : Infinity, file.bytes.length - 1)
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${file.bytes.length}` } })
    return new Response(file.bytes.subarray(start, end + 1), { status: 206, headers: { ...out, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${file.bytes.length}` } })
  }

  fake.fetch = async (input, init = {}) => {
    const req = new Request(input, init)
    const url = new URL(req.url)
    assert.equal(url.origin, ORIGIN)
    const [, , , ...parts] = url.pathname.split('/')
    const path = decodeURIComponent(parts.join('/'))
    fake.log.push(`${req.method} ${path}`)
    if (fake.down) throw new TypeError('down')
    const [kind, action] = parts
    if (kind === 'object' && action === 'upload' && req.method === 'PUT') {
      const key = path.slice('object/upload/sign/'.length)
      const grant = fake.tokens.get(url.searchParams.get('token'))
      const type = req.headers.get('content-type')
      const bytes = Buffer.from(await req.arrayBuffer())
      if (grant?.write !== key || grant.until < fake.now()) return fail(400, 'InvalidJWT')
      if (fake.files.has(key)) return fail(409, 'Duplicate')
      if (type !== 'audio/mpeg') return fail(415, 'invalid_mime_type')
      if (bytes.length > LIMIT) return fail(413, 'Payload too large')
      fake.files.set(key, { bytes, type })
      return Response.json({ Key: key })
    }
    if (kind === 'object' && action === 'sign' && req.method === 'GET') return serve(url, path.slice('object/sign/'.length), req.headers)

    // Everything else is for the server's key only
    if (req.headers.get('apikey') !== KEY) return fail(403, 'Unauthorized')
    if (kind === 'bucket') return fake.buckets[action] ? Response.json({ id: action, name: action, ...fake.buckets[action] }) : fail(404, 'Bucket not found')
    if (kind === 'object' && action === 'upload') {
      const key = path.slice('object/upload/sign/'.length)
      return Response.json({ url: `/object/upload/sign/${key}?token=${token({ write: key, until: fake.now() + 7_200_000 })}` })
    }
    if (kind === 'object' && action === 'sign') {
      const key = path.slice('object/sign/'.length)
      const { expiresIn } = await req.json()
      if (!fake.files.has(key)) return fail(404, 'not_found')
      return Response.json({ signedURL: `/object/sign/${key}?token=${token({ read: key, until: fake.now() + expiresIn * 1000 })}` })
    }
    if (kind === 'object' && action === 'info') {
      const file = fake.files.get(path.slice('object/info/'.length))
      return file ? Response.json({ id: 'f', name: 'f', size: file.bytes.length, content_type: file.type }) : fail(404, 'not_found')
    }
    if (kind === 'object' && req.method === 'DELETE') {
      const { prefixes } = await req.json()
      for (const name of prefixes) fake.files.delete(`${action}/${name}`)
      return Response.json([])
    }
    throw new Error(`Unexpected storage request: ${req.method} ${path}`)
  }
  return fake
}

/** Silence: valid empty 128 kbps frames, 44.1 kHz. Not a recording of anything. */
export function silentMp3(seconds, { tag = 0, xing = false } = {}) {
  const count = Math.round(seconds * 44100 / 1152)
  const frame = Buffer.alloc(417)
  frame.set([0xff, 0xfb, 0x90, 0x00])
  const audio = Buffer.concat(Array(count).fill(frame))
  if (xing) {
    audio.write('Xing', 36, 'latin1')
    audio.writeUInt32BE(3, 40)
    audio.writeUInt32BE(count, 44)
    audio.writeUInt32BE(audio.length, 48)
  }
  if (!tag) return audio
  const head = Buffer.alloc(10 + tag)
  head.write('ID3', 'latin1')
  head[3] = 3
  head.set([(tag >> 21) & 127, (tag >> 14) & 127, (tag >> 7) & 127, tag & 127], 6)
  return Buffer.concat([head, audio])
}
