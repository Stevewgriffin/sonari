import { adminOnly } from '../lib/admin-auth.js'
import { generateSong } from '../lib/generate-song.js'
import { json } from '../lib/runtime.js'

export default adminOnly(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  let order
  try { order = await req.json() } catch {
    return json({ error: 'Invalid JSON' }, 400)
  }
  if (!order || typeof order !== 'object') return json({ error: 'Invalid order' }, 400)

  try {
    return json(await generateSong(order))
  } catch (err) {
    return json({ error: err.message }, 500)
  }
})

export const config = { path: '/api/analyze-submission' }
