/**
 * Admin control of the Suno connection. Never creates songs.
 * GET                          current status
 * POST { action: 'connect' }   returns the Suno sign-in address
 * POST { action: 'check' }     looks up the account and Suno's tools
 * POST { action: 'disconnect' }
 */
import { adminOnly } from '../lib/admin-auth.js'
import { json, trustedOrigin } from '../lib/runtime.js'
import { SunoConnectionError, connectionStatus, disconnect, startConnection } from '../lib/suno-auth.js'
import { checkConnection } from '../lib/suno-mcp.js'

export default adminOnly(async (req, context) => {
  try {
    if (req.method === 'GET') return json(await connectionStatus())
    if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

    const { action } = (await req.json().catch(() => null)) || {}
    if (action === 'connect') {
      const origin = trustedOrigin(req)
      if (!origin) return json({ code: 'wrong_address', error: 'Open the dashboard at its netlify.app address to connect Suno.' }, 400)
      return json({ url: await startConnection({ origin, userId: context.user.id }) })
    }
    if (action === 'check') return json({ ok: true, ...(await checkConnection()) })
    if (action === 'disconnect') return json({ ok: true, revoked: await disconnect() })
    return json({ error: 'Unknown action' }, 400)
  } catch (err) {
    if (err instanceof SunoConnectionError) return json({ code: err.code, error: err.message }, 502)
    console.error('suno-connection failed:', err.name)
    return json({ error: 'The Suno connection could not be read. If SUNO_TOKEN_KEY changed, disconnect and connect again.' }, 500)
  }
})

export const config = { path: '/api/suno-connection' }
