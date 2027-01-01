/**
 * A stand-in for Suno's MCP server. Tool descriptions are the real ones, read from
 * the connected account. The account reply follows a real captured reply.
 * The creation reply is built from Suno's written description (`clip_ids`), because
 * a real one cannot be captured without using credits.
 */
import { readFile } from 'node:fs/promises'

export const { tools: TOOLS } = JSON.parse(await readFile(new URL('./fixtures/suno-tools.json', import.meta.url), 'utf8'))

export const usage = (account = {}, models = ['v6-mini', 'v6', 'v6-wild', 'v6.1', 'v6.1-wild']) => ({
  allowed_models: models,
  features: ['generate.custom', 'audio.download'],
  metered_features: {},
  suno_account: {
    cancel_on: null, credits_remaining: 8000, download_credits_remaining: 0, monthly_limit: 10000, monthly_usage: 2000,
    plan: { name: 'Example Plan', period: 'year' }, renews_on: '2030-01-01T00:00:00Z', visuals_credits_remaining: 600, ...account,
  },
})
export const answer = (value) => ({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }] })
export const refusal = (code, error = 'refused') => ({ isError: true, ...answer({ error, code }) })

/** Answer one MCP request. `call(name, args)` returns the tool's result, a JSON-RPC error or a Response. */
export async function mcp(init, { tools = TOOLS, call }) {
  if (init.method !== 'POST') return new Response(null, { status: 405 })
  const { id, method, params } = JSON.parse(init.body)
  if (id === undefined) return new Response(null, { status: 202 })
  if (method === 'initialize') {
    return Response.json({ jsonrpc: '2.0', id, result: { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'suno', version: '1' } } })
  }
  if (method === 'tools/list') return Response.json({ jsonrpc: '2.0', id, result: { tools } })
  const result = await call(params.name, params.arguments)
  if (result instanceof Response) return result
  return Response.json({ jsonrpc: '2.0', id, ...(result.rpcError ? { error: result.rpcError } : { result }) })
}
