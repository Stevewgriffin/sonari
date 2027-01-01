import { adminOnly } from '../lib/admin-auth.js'

export default adminOnly(async (req) => {
  return new Response(JSON.stringify({
    apiKeySet: !!process.env.ANTHROPIC_API_KEY,
    keyLength: process.env.ANTHROPIC_API_KEY?.length || 0,
  }), { status: 200, headers: { 'Content-Type': 'application/json' } })
})
export const config = { path: '/api/check-key' }
