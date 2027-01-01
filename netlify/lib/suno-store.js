/**
 * Server-side storage for the Suno connection. Tokens and pending sign-ins are
 * encrypted with AES-256-GCM; the key lives only in SUNO_TOKEN_KEY.
 */
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import { isPreview } from './runtime.js'

const MIN_KEY_LENGTH = 32

export const storageReady = () => (process.env.SUNO_TOKEN_KEY || '').length >= MIN_KEY_LENGTH

const encryptionKey = () =>
  Buffer.from(hkdfSync('sha256', process.env.SUNO_TOKEN_KEY, 'sonari', 'suno-connection-v1', 32))

// The blob's name is authenticated too, so one record can't be swapped for another.
function encrypt(name, value) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv).setAAD(Buffer.from(name))
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')
}

function decrypt(name, text) {
  const raw = Buffer.from(text, 'base64')
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), raw.subarray(0, 12), { authTagLength: 16 })
    .setAAD(Buffer.from(name))
    .setAuthTag(raw.subarray(12, 28))
  return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8'))
}

const store = () => getStore({ name: isPreview() ? 'suno-connection-preview' : 'suno-connection', consistency: 'strong' })

/** @returns {Promise<{value: object, etag: string} | null>} */
export async function readSecret(name) {
  const entry = await store().getWithMetadata(name, { type: 'text' })
  return entry ? { value: decrypt(name, entry.data), etag: entry.etag } : null
}

/** Save if unchanged since `etag` (null: must not exist yet). Returns whether it was saved. */
export async function writeSecret(name, value, etag) {
  const text = encrypt(name, value)
  const { modified } = await store().set(name, text, etag ? { onlyIfMatch: etag } : { onlyIfNew: true })
  // A retried write can look like a conflict with itself. Each ciphertext is unique.
  return modified || (await store().get(name, { type: 'text' })) === text
}

export const deleteSecret = (name) => store().delete(name)

/** Name for a pending sign-in, so the state value itself is never stored. */
export const pendingName = (state) => `pending/${createHash('sha256').update(state).digest('hex')}`

// Suno's tool descriptions are not secret.
export const readTools = () => store().get('tools', { type: 'json' })
export const writeTools = (tools) => store().setJSON('tools', { savedAt: new Date().toISOString(), tools })
export const deleteTools = () => store().delete('tools')
