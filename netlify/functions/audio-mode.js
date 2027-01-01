/**
 * How Song Cards play their song, for signed-in admins.
 *
 * GET  /api/audio-mode   the mode of this environment, and whether storage has settings
 * POST /api/audio-mode   { action: 'check' }                          look at the bucket; changes nothing
 *                        { action: 'set', mode, current, confirm }    `confirm: 'HOSTED'` to turn hosted audio on
 *
 * Changes no card, link, file, environment variable or deploy.
 */
import { adminOnly } from '../lib/admin-auth.js'
import { MODE, readMode, saveMode } from '../lib/audio-mode.js'
import { AudioError, bucketName, requirePrivateBucket, storageReady } from '../lib/audio-store.js'
import { isPreview, json } from '../lib/runtime.js'

const status = ({ mode, changedAt }) => ({ mode, changedAt, environment: isPreview() ? 'preview' : 'production', storage: { ready: storageReady(), bucket: bucketName() } })

export default adminOnly(async (req, context) => {
  if (!['GET', 'POST'].includes(req.method)) return new Response('Method not allowed', { status: 405 })
  try {
    const now = await readMode()
    if (req.method === 'GET') return json(status(now))
    const body = await req.json().catch(() => null)
    if (body?.action === 'check') {
      await requirePrivateBucket()
      return json({ ...status(now), checked: true })
    }
    if (body?.action !== 'set' || !Object.values(MODE).includes(body.mode)) return json({ error: 'Unknown action.' }, 400)
    if (body.current !== now.mode) return json({ error: 'The mode was changed somewhere else. Nothing was changed. Reload to see it.' }, 409)
    if (body.mode === now.mode) return json(status(now))
    if (body.mode === MODE.HOSTED) {
      if (body.confirm !== 'HOSTED') return json({ error: 'Type HOSTED to confirm. Nothing was changed.' }, 400)
      // Settings alone prove nothing, so storage itself has to answer first.
      await requirePrivateBucket()
    }
    if (!(await saveMode(body.mode, context.user.id, now))) return json({ error: 'The mode was changed somewhere else. Nothing was changed. Reload to see it.' }, 409)
    return json(status(await readMode()))
  } catch (err) {
    if (err instanceof AudioError) return json({ error: `${err.message} The mode was not changed.`, code: err.code }, 503)
    console.error('audio-mode failed:', err.name)
    return json({ error: 'The audio mode could not be read or saved. Reload to see what is stored.' }, 500)
  }
})

export const config = { path: '/api/audio-mode' }
