/**
 * Everything this project asks of Suno's official MCP server. Reading goes through
 * `readOnly`, which refuses any tool not on its list. The only call that uses
 * credits is `createSong`, reached only from an admin's CREATE click. Nothing
 * here downloads a song.
 */
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv-provider.js'
import { MCP_URL, SunoConnectionError, getAccessToken } from './suno-auth.js'
import { writeTools } from './suno-store.js'

export const SONG_MODEL = 'v6.1'
const READ_ONLY_TOOLS = ['account-usage', 'audio-retrieve']
const CREATE_TOOL = 'audio-create'

export const UNCERTAIN = 'Suno may or may not have started this song.'

/** `accepted` is false when Suno definitely has no song, or null when we can't tell. */
export class SongError extends Error {
  constructor(code, accepted, message) {
    super(message)
    this.name = 'SongError'
    this.code = code
    this.accepted = accepted
  }
}

/** Run `use(client, options)` within `budget` ms, renewing the sign-in once if Suno refuses it. */
async function withClient(budget, use) {
  let token = await getAccessToken()
  const options = { timeout: budget, signal: AbortSignal.timeout(budget) }
  for (let attempt = 0; ; attempt++) {
    let unauthorized = false
    const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), {
      fetch: async (url, init) => {
        const headers = new Headers(init?.headers)
        headers.set('Authorization', `Bearer ${token}`)
        const res = await fetch(url, { ...init, headers, redirect: 'error' })
        unauthorized ||= res.status === 401
        return res
      },
    })
    const client = new Client({ name: 'sonari', version: '1.0.0' })
    try {
      await client.connect(transport, options)
      return await use(client, options)
    } catch (err) {
      if (!unauthorized || attempt > 0) throw err
      token = await getAccessToken(token)
    } finally {
      await client.close().catch(() => {})
    }
  }
}

async function listTools(client, options) {
  const tools = []
  let cursor
  for (let page = 0; page < 20; page++) {
    const result = await client.listTools(cursor ? { cursor } : undefined, options)
    tools.push(...result.tools)
    cursor = result.nextCursor
    if (!cursor) break
  }
  return tools
}

/** The JSON object in a tool's answer, or null. */
function replyObject(result) {
  const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value)
  if (isObject(result?.structuredContent)) return result.structuredContent
  for (const part of result?.content ?? []) {
    try {
      const value = JSON.parse(part.text)
      if (isObject(value)) return value
    } catch { /* not JSON */ }
  }
  return null
}

function readOnly(client, name, args, options) {
  if (!READ_ONLY_TOOLS.includes(name)) throw new Error('Tool is not on the read-only list')
  return client.callTool({ name, arguments: args }, undefined, options)
}

const number = (value) => (Number.isFinite(value) ? value : null)
const string = (value, max = 200) => (typeof value === 'string' && value ? value.slice(0, max) : null)

/** The parts of `account-usage` an admin needs. Anything Suno leaves out is null. */
function readAccount(result) {
  const reply = result.isError ? null : replyObject(result)
  const account = reply?.suno_account
  if (!account) return null
  return {
    plan: string(account.plan?.name),
    period: string(account.plan?.period),
    renewsOn: string(account.renews_on),
    credits: number(account.credits_remaining),
    monthlyLimit: number(account.monthly_limit),
    downloadCredits: number(account.download_credits_remaining),
    visualsCredits: number(account.visuals_credits_remaining),
    models: Array.isArray(reply.allowed_models) ? reply.allowed_models.filter((m) => typeof m === 'string').slice(0, 30) : [],
  }
}

/** Why this account can't make a song right now, or null. */
function accountProblem(account) {
  if (!account || account.credits === null) return ['account_unreadable', "Suno's account details could not be read."]
  if (!account.models.includes(SONG_MODEL)) {
    return ['model_unavailable', `The connected Suno account cannot use model ${SONG_MODEL}. Check that the right account is connected.`]
  }
  if (account.credits <= 0) return ['insufficient_credits', 'The connected Suno account has no credits left.']
  return null
}

/** Why these arguments don't fit the tool as Suno describes it today, or null. */
function contractProblem(tools, args) {
  const tool = tools.find((t) => t.name === CREATE_TOOL)
  if (tool && new AjvJsonSchemaValidator().getValidator(tool.inputSchema)(args).valid) return null
  return ['contract_changed', "Suno's song tool no longer accepts what this app sends, so the app needs an update."]
}

const createArguments = ({ lyrics, title, style, model, key }) =>
  ({ lyrics, title, style, model, idempotency_key: key })

async function readTools(client, options) {
  const tools = await listTools(client, options)
  const usage = tools.find((t) => t.name === 'account-usage' && t.annotations?.readOnlyHint !== false)
  const account = usage ? readAccount(await readOnly(client, usage.name, {}, options)) : null
  return { tools, account }
}

/**
 * Prove the connection works and save Suno's tool descriptions.
 * `problem` says why a song can't be created, or is null when it can.
 */
export async function checkConnection() {
  try {
    return await withClient(25_000, async (client, options) => {
      const { tools, account } = await readTools(client, options)
      await writeTools(tools)
      const sample = createArguments({ lyrics: 'x', title: 'x', style: 'x', model: SONG_MODEL, key: 'x' })
      const problem = accountProblem(account) ?? contractProblem(tools, sample)
      return { tools: tools.map((t) => t.name), account, songModel: SONG_MODEL, problem: problem?.[1] ?? null }
    })
  } catch (err) {
    if (err instanceof SunoConnectionError) throw err
    console.error('Suno connection check failed:', err.name, err.code ?? '')
    throw new SunoConnectionError('check_failed', 'Suno did not answer the connection check. Please try again.')
  }
}

/**
 * Read-only check just before sending: the account, its credits and model, and
 * the song tool's current description. Throws SongError if anything is wrong.
 */
export async function prepareSong(song) {
  let found
  try {
    found = await withClient(20_000, readTools)
  } catch (err) {
    if (err instanceof SunoConnectionError) throw new SongError(err.code, false, err.message)
    console.error('Suno check before creating failed:', err.name)
    throw new SongError('check_failed', false, 'Suno did not answer.')
  }
  const problem = accountProblem(found.account)
    ?? contractProblem(found.tools, createArguments({ ...song, model: SONG_MODEL, key: 'x' }))
  if (problem) throw new SongError(problem[0], false, problem[1])
  return { model: SONG_MODEL, credits: found.account.credits }
}

// Refusals Suno documents, or answers before doing any work.
const REFUSALS = {
  insufficient_credits: 'Suno says there are not enough credits.',
  feature_not_on_plan: "Suno says this account's plan does not allow it.",
  forbidden: 'Suno says this account is not allowed to do that.',
  invalid_request: 'Suno did not accept the lyrics, title, style or settings.',
  rate_limited: 'Suno is receiving too many requests. Wait a minute first.',
  quota_exceeded: "Suno says this account reached a limit.",
  concurrency_limit_exceeded: 'Suno says too many songs are being made at once.',
}

const validId = (id) => typeof id === 'string' && /^[\w-]{1,100}$/.test(id)

/**
 * USES CREDITS. Ask Suno for one song, which it normally makes in two takes.
 * The same `key` with the same text returns the first result again, for 24 hours.
 * @returns {Promise<string[]>} the takes' IDs
 */
export async function createSong(song) {
  let sent = false
  let result
  try {
    result = await withClient(25_000, (client, options) => {
      sent = true
      return client.callTool({ name: CREATE_TOOL, arguments: createArguments(song) }, undefined, options)
    })
  } catch (err) {
    console.error('Suno creation request failed:', err.name, err.code ?? '')
    if (!sent) {
      throw new SongError('not_sent', false, err instanceof SunoConnectionError ? err.message : 'Suno could not be reached.')
    }
    if (err instanceof McpError && [ErrorCode.InvalidParams, ErrorCode.MethodNotFound].includes(err.code)) {
      throw new SongError('invalid_request', false, REFUSALS.invalid_request)
    }
    throw new SongError('uncertain', null, `The request to Suno was interrupted. ${UNCERTAIN}`)
  }

  const reply = replyObject(result)
  // Field names only, never their contents.
  console.log('Suno creation reply fields:', result.isError ? 'error' : 'ok', Object.keys(reply ?? {}).join(','))
  if (result.isError) {
    if (Object.hasOwn(REFUSALS, reply?.code)) {
      const detail = string(reply.error, 300)
      throw new SongError(reply.code, false, REFUSALS[reply.code] + (detail ? ` (${detail})` : ''))
    }
    throw new SongError('uncertain', null, `Suno answered with an error this app does not know. ${UNCERTAIN}`)
  }
  const ids = Array.isArray(reply?.clip_ids) ? reply.clip_ids : [reply?.id]
  if (!ids.length || !ids.every(validId)) {
    throw new SongError('malformed', null, `Suno answered without usable song IDs. ${UNCERTAIN}`)
  }
  return [...new Set(ids)]
}

const songLink = (value) => {
  try {
    const { protocol, hostname, href } = new URL(value)
    return protocol === 'https:' && (hostname === 'suno.com' || hostname.endsWith('.suno.com')) ? href : null
  } catch { return null }
}

/**
 * Read-only: what Suno says about each take now. A take that couldn't be read is null.
 * @returns {Promise<Array<object | null>>}
 */
export function readTakes(ids) {
  return withClient(20_000, (client, options) => Promise.all(ids.map(async (id) => {
    const result = await readOnly(client, 'audio-retrieve', { id }, options)
    const clip = result.isError ? null : replyObject(result)
    if (clip?.id !== id || !string(clip.status)) return null
    return {
      id,
      status: string(clip.status, 40),
      url: songLink(clip.song_url),
      model: string(clip.metadata?.model, 40),
      error: string(clip.metadata?.error_message),
      warning: string(clip.moderation_warning, 500),
    }
  })))
}
