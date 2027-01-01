/**
 * Private Supabase Storage for finished songs, reached only from the server.
 *
 * It has its own URL and key. The older Supabase settings used for orders are never
 * read here, and an old-style key is refused, because one of those was exposed.
 * Previews and production use different buckets, chosen here and not by settings.
 */
import { createClient } from '@supabase/supabase-js'
import { isPreview } from './runtime.js'

export const MAX_BYTES = 30 * 1024 * 1024
export const MIME = 'audio/mpeg'
// Long enough to start a song; the player asks for a new one after that.
const PLAY_SECONDS = 10 * 60
const DOWNLOAD_SECONDS = 2 * 60
const TIMEOUT_MS = 12_000

/** An error whose message is safe to show. */
export class AudioError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'AudioError'
    this.code = code
  }
}

const environment = () => (isPreview() ? 'preview' : 'production')
export const bucketName = () => (isPreview() ? 'sonari-songs-preview' : 'sonari-songs')

function settings() {
  let origin = null
  try {
    const url = new URL(process.env.SONARI_STORAGE_URL)
    if (url.protocol === 'https:' && /^[a-z0-9-]+\.supabase\.co$/.test(url.host)) origin = url.origin
  } catch { /* not set, or not an address */ }
  const key = process.env.SONARI_STORAGE_SECRET_KEY || ''
  return origin && key.startsWith('sb_secret_') ? { origin, key } : null
}

/** Whether the settings are there. Says nothing about whether they work. */
export const storageReady = () => settings() !== null
/** The address songs are played from, for the page's security rules. */
export const storageOrigin = () => settings()?.origin ?? null

function client() {
  const found = settings()
  if (!found) throw new AudioError('storage_not_configured', 'MP3 storage is not configured on this version of the site.')
  return createClient(found.origin, found.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init) => fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) }) },
  }).storage
}

// Provider messages can hold addresses, so only the kind of failure is logged.
function answer(what, { data, error }) {
  if (!error && data) return data
  console.error(`Song storage ${what} failed:`, error?.status ?? '', error?.name ?? '')
  const status = Number(error?.status ?? error?.statusCode)
  if (status === 401 || status === 403) throw new AudioError('storage_refused', 'Song storage refused the server key. Check that it is current.')
  throw new AudioError('storage_unavailable', 'Song storage did not answer properly. Please try again.')
}

/** Never store a song anywhere that isn't private and limited as expected. */
export async function requirePrivateBucket() {
  const { data, error } = await client().getBucket(bucketName())
  if (error && [400, 404].includes(Number(error.status))) {
    throw new AudioError('storage_not_configured', `The private storage bucket "${bucketName()}" has not been created yet.`)
  }
  const bucket = answer('check', { data, error })
  const types = bucket.allowed_mime_types
  if (bucket.public !== false) throw new AudioError('storage_not_private', `The storage bucket "${bucketName()}" is not private, so nothing was uploaded.`)
  if (!(bucket.file_size_limit > 0 && bucket.file_size_limit <= MAX_BYTES) || types?.length !== 1 || types[0] !== MIME) {
    throw new AudioError('storage_not_configured', `The storage bucket "${bucketName()}" must allow only ${MIME} files of up to ${MAX_BYTES / 1024 / 1024} MB.`)
  }
}

/** Every path is made here from checked values. A path is used once and never written over. */
export function songPath(orderNumber, takeId, assetId) {
  if (![orderNumber, takeId, assetId].every((part) => /^[\w-]{1,100}$/.test(part))) throw new Error('Unusable storage path')
  return `${environment()}/${orderNumber}/${takeId}/${assetId}.mp3`
}

// A path saved by one environment must never be opened by the other.
function own(path) {
  if (!path.startsWith(`${environment()}/`)) throw new AudioError('storage_unavailable', 'This song belongs to another version of the site.')
  return path
}

function ownUrl(value) {
  const url = new URL(value)
  if (url.origin !== storageOrigin()) throw new AudioError('storage_unavailable', 'Song storage did not answer properly. Please try again.')
  return url.href
}

/** Where a browser may send this one file, once. Supabase ends it after two hours. */
export async function uploadUrl(path) {
  const { signedUrl } = answer('upload address', await client().from(bucketName()).createSignedUploadUrl(own(path)))
  return ownUrl(signedUrl)
}

/** A name that is safe on every system, made from the song's title only. */
export function fileName(title) {
  const name = title.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").replace(/[^A-Za-z0-9 ',&()!-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).trim()
  return `${name || 'Your Song'}.mp3`
}

/** A fresh address that stops working by itself. Give `title` for a download. */
export async function songUrl(path, { title } = {}) {
  const { signedUrl } = answer('play address', await client().from(bucketName())
    .createSignedUrl(own(path), title === undefined ? PLAY_SECONDS : DOWNLOAD_SECONDS, title === undefined ? undefined : { download: fileName(title) }))
  return ownUrl(signedUrl)
}

/** What was really stored, or null when nothing is there. */
export async function storedSong(path) {
  const { data, error } = await client().from(bucketName()).info(own(path))
  if (error && [400, 404].includes(Number(error.status))) return null
  const { size, contentType } = answer('file check', { data, error })
  return { size, contentType }
}

/** Read part of a stored file, without fetching all of it. */
export async function songReader(path) {
  const url = await songUrl(path)
  return async (start, end) => {
    const res = await fetch(url, { headers: { Range: `bytes=${start}-${end - 1}` }, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) })
      .catch(() => null)
    if (res?.status !== 206) {
      await res?.body?.cancel()
      throw new AudioError('storage_unavailable', 'The uploaded file could not be read back. Please try the check again.')
    }
    return Buffer.from(await res.arrayBuffer())
  }
}

/** Whether the files are gone. Asking again for one that is already gone is fine. */
export async function removeSongs(paths) {
  const { error } = await client().from(bucketName()).remove(paths.map(own))
  if (error) console.error('Song storage clean-up failed:', error.status ?? '', error.name)
  return !error
}
