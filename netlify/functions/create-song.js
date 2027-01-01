/** Older alias for /api/submit-to-suno, so it gets the same duplicate protection. */
import { adminOnly } from '../lib/admin-auth.js'
import { handleCreateSong } from '../lib/song-order.js'

export default adminOnly(handleCreateSong)

export const config = { path: '/api/create-song' }
