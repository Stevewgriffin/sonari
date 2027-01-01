/**
 * Suno sign-in, following the OAuth metadata Suno publishes for its official MCP
 * server: authorization code with PKCE, dynamic client registration and refresh
 * tokens. No addresses are assumed beyond the MCP server itself.
 */
import { randomBytes } from 'node:crypto'
import {
  discoverAuthorizationServerMetadata, discoverOAuthProtectedResourceMetadata, exchangeAuthorization,
  refreshAuthorization, registerClient, startAuthorization,
} from '@modelcontextprotocol/sdk/client/auth.js'
import { InvalidClientError, InvalidGrantError } from '@modelcontextprotocol/sdk/server/auth/errors.js'
import { deleteSecret, deleteTools, pendingName, readSecret, storageReady, writeSecret } from './suno-store.js'

export const MCP_URL = 'https://api.suno.com/mcp'
export const CALLBACK_PATH = '/api/suno-callback'

const CONNECTION = 'connection'
const SIGN_IN_MS = 10 * 60_000
const REFRESH_EARLY_MS = 60_000
const LOCK_MS = 30_000

/** An error whose message is safe to show an admin. */
export class SunoConnectionError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'SunoConnectionError'
    this.code = code
  }
}

const NOT_READY = () => new SunoConnectionError('no_key', 'SUNO_TOKEN_KEY is missing or shorter than 32 characters on this deploy, so a Suno sign-in could not be stored safely.')
const RECONNECT = () => new SunoConnectionError('reconnect', 'Suno no longer accepts this connection. Connect the account again.')

// Redirects are refused so codes and tokens only ever go to the address Suno published.
const sunoFetch = (url, init) => fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(10_000) })

const isSuno = (value) => {
  try {
    const { protocol, hostname } = new URL(value)
    return protocol === 'https:' && hostname.endsWith('.suno.com')
  } catch { return false }
}

async function discover() {
  const resource = await discoverOAuthProtectedResourceMetadata(MCP_URL, undefined, sunoFetch)
  const issuer = resource.authorization_servers?.[0]
  if (resource.resource !== MCP_URL || !isSuno(issuer)) throw new Error('unexpected resource metadata')

  const metadata = await discoverAuthorizationServerMetadata(issuer, { fetchFn: sunoFetch })
  const endpoints = [metadata?.authorization_endpoint, metadata?.token_endpoint, metadata?.registration_endpoint]
  const supported = metadata?.issuer === issuer && endpoints.every(isSuno)
    && metadata.code_challenge_methods_supported?.includes('S256')
    && metadata.grant_types_supported?.includes('refresh_token')
  if (!supported) throw new Error('unexpected authorization server metadata')
  return { issuer, metadata, scope: resource.scopes_supported?.join(' ') }
}

const clientExpired = ({ client_secret_expires_at: at }) => Boolean(at) && at * 1000 < Date.now()

/** Begin sign-in. Returns the Suno address to send the admin's browser to. */
export async function startConnection({ origin, userId }) {
  if (!storageReady()) throw NOT_READY()
  const redirectUri = origin + CALLBACK_PATH
  try {
    const { issuer, metadata, scope } = await discover()

    // Reuse this address's registration instead of adding one per attempt.
    const clientName = `client/${new URL(origin).hostname}`
    const saved = await readSecret(clientName)
    let client = saved?.value.issuer === issuer && !clientExpired(saved.value.client) ? saved.value.client : null
    if (!client) {
      client = await registerClient(issuer, {
        metadata,
        scope,
        fetchFn: sunoFetch,
        clientMetadata: {
          client_name: 'Sonari',
          redirect_uris: [redirectUri],
          grant_types: ['authorization_code', 'refresh_token'],
          response_types: ['code'],
          token_endpoint_auth_method: 'none',
        },
      })
      await writeSecret(clientName, { issuer, client }, saved?.etag)
    }

    const state = randomBytes(32).toString('base64url')
    const { authorizationUrl, codeVerifier } = await startAuthorization(issuer, {
      metadata, clientInformation: client, redirectUrl: redirectUri, scope, state, resource: MCP_URL,
    })
    const pending = { issuer, metadata, client, clientName, redirectUri, codeVerifier, userId, expiresAt: Date.now() + SIGN_IN_MS }
    if (!(await writeSecret(pendingName(state), pending, null))) throw new Error('state collision')
    return authorizationUrl.toString()
  } catch (err) {
    console.error('Suno sign-in could not start:', err.name)
    throw new SunoConnectionError('start_failed', 'Suno sign-in could not be started. Suno may have refused to register this app.')
  }
}

/** Finish sign-in from Suno's redirect. The state works once, for the admin who started it. */
export async function finishConnection({ params, userId }) {
  if (!storageReady()) throw NOT_READY()
  const state = params.get('state')
  const stored = state && (await readSecret(pendingName(state)))
  const invalid = () => new SunoConnectionError('invalid_state', 'This Suno sign-in is no longer valid. Start again.')
  if (!stored || stored.value.used || stored.value.userId !== userId || stored.value.expiresAt < Date.now()) throw invalid()

  const pending = stored.value
  // Claim before using the code, so two requests can't both exchange it.
  if (!(await writeSecret(pendingName(state), { used: true }, stored.etag))) throw invalid()
  await deleteSecret(pendingName(state))

  const issuer = params.get('iss')
  if (issuer && issuer !== pending.issuer) throw invalid()
  if (params.get('error') === 'access_denied') throw new SunoConnectionError('denied', 'Access was not approved in Suno.')
  if (params.get('error') || !params.get('code')) throw new SunoConnectionError('exchange_failed', 'Suno did not complete the sign-in.')

  try {
    const tokens = await exchangeAuthorization(pending.issuer, {
      metadata: pending.metadata,
      clientInformation: pending.client,
      authorizationCode: params.get('code'),
      codeVerifier: pending.codeVerifier,
      redirectUri: pending.redirectUri,
      resource: MCP_URL,
      fetchFn: sunoFetch,
    })
    const connection = {
      issuer: pending.issuer, metadata: pending.metadata, client: pending.client,
      connectedAt: new Date().toISOString(), ...tokenFields(tokens),
    }
    if (!(await saveOver(connection))) throw new Error('connection not saved')
  } catch (err) {
    if (err instanceof InvalidClientError) await deleteSecret(pending.clientName)
    console.error('Suno sign-in could not finish:', err.name)
    throw new SunoConnectionError('exchange_failed', 'Suno did not complete the sign-in.')
  }
}

const tokenFields = (tokens) => ({
  accessToken: tokens.access_token,
  refreshToken: tokens.refresh_token ?? null,
  scope: tokens.scope ?? null,
  expiresAt: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : null,
  lockedUntil: null,
  needsReconnect: false,
})

async function saveOver(connection) {
  for (let i = 0; i < 3; i++) {
    const current = await readSecret(CONNECTION).catch(() => null)
    if (await writeSecret(CONNECTION, connection, current?.etag)) return true
  }
  return false
}

/** What an admin may see. Never includes tokens or client details. */
export async function connectionStatus() {
  if (!storageReady()) return { connected: false, code: 'no_key', message: NOT_READY().message }
  const connection = (await readSecret(CONNECTION))?.value
  if (!connection) return { connected: false, code: 'not_connected', message: 'Suno is not connected.' }
  if (connection.needsReconnect) return { connected: false, code: 'reconnect', message: RECONNECT().message }
  return {
    connected: true,
    connectedAt: connection.connectedAt,
    scopes: connection.scope?.split(' ') ?? null,
    canRefresh: Boolean(connection.refreshToken),
  }
}

/**
 * A usable access token, refreshed when needed. Suno may replace the refresh
 * token each time, so only one request refreshes while others wait for it.
 * @param {string} [rejected] a token Suno just refused
 */
export async function getAccessToken(rejected) {
  if (!storageReady()) throw NOT_READY()
  for (let i = 0; i < 25; i++) {
    const stored = await readSecret(CONNECTION)
    if (!stored) throw new SunoConnectionError('not_connected', 'Suno is not connected.')
    const { value: connection, etag } = stored
    if (connection.needsReconnect) throw RECONNECT()

    const expiring = connection.expiresAt !== null && connection.expiresAt - REFRESH_EARLY_MS < Date.now()
    if (connection.accessToken !== rejected && !expiring) return connection.accessToken

    if (connection.lockedUntil > Date.now()) {
      await new Promise((resolve) => setTimeout(resolve, 500))
      continue
    }
    if (!connection.refreshToken) {
      await writeSecret(CONNECTION, { ...connection, needsReconnect: true }, etag)
      throw RECONNECT()
    }
    if (await writeSecret(CONNECTION, { ...connection, lockedUntil: Date.now() + LOCK_MS }, etag)) return refresh()
  }
  throw new SunoConnectionError('busy', 'Suno is still renewing the connection. Please try again.')
}

async function refresh() {
  const { value: connection, etag } = await readSecret(CONNECTION)
  let next, failure
  try {
    const tokens = await refreshAuthorization(connection.issuer, {
      metadata: connection.metadata,
      clientInformation: connection.client,
      refreshToken: connection.refreshToken,
      resource: MCP_URL,
      fetchFn: sunoFetch,
    })
    next = { ...connection, ...tokenFields(tokens), scope: tokens.scope ?? connection.scope }
  } catch (err) {
    console.error('Suno token refresh failed:', err.name)
    const refused = err instanceof InvalidGrantError || err instanceof InvalidClientError
    failure = refused ? RECONNECT() : new SunoConnectionError('refresh_failed', 'The Suno connection could not be renewed. Please try again.')
    next = { ...connection, lockedUntil: null, needsReconnect: refused }
  }
  // If this isn't saved, an admin reconnected or disconnected meanwhile.
  const saved = await writeSecret(CONNECTION, next, etag)
  if (failure) throw failure
  if (!saved) throw new SunoConnectionError('busy', 'The Suno connection changed. Please try again.')
  return next.accessToken
}

/** Forget the connection here and ask Suno to revoke it. Returns whether Suno confirmed. */
export async function disconnect() {
  const connection = await readSecret(CONNECTION).then((stored) => stored?.value, () => null)
  await Promise.all([deleteSecret(CONNECTION), deleteTools()])
  const endpoint = connection?.metadata.revocation_endpoint
  if (!connection || !isSuno(endpoint)) return false
  try {
    const res = await sunoFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        token: connection.refreshToken ?? connection.accessToken,
        client_id: connection.client.client_id,
        ...(connection.client.client_secret && { client_secret: connection.client.client_secret }),
      }),
    })
    return res.ok
  } catch { return false }
}
