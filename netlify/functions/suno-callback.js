/** Suno sends the admin's browser here after sign-in. Always ends at /admin. */
import { adminPage } from '../lib/admin-auth.js'
import { SunoConnectionError, finishConnection } from '../lib/suno-auth.js'

export default adminPage(async (req, context) => {
  let outcome = 'connected'
  try {
    await finishConnection({ params: new URL(req.url).searchParams, userId: context.user.id })
  } catch (err) {
    outcome = err instanceof SunoConnectionError ? err.code : 'exchange_failed'
    console.error('Suno callback failed:', outcome)
  }
  return new Response(null, {
    status: 303,
    headers: { Location: `/admin?suno=${outcome}`, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  })
})

export const config = { path: '/api/suno-callback', method: 'GET' }
