import { adminOnly } from '../lib/admin-auth.js'
import { handleCreateSong } from '../lib/song-order.js'

export default adminOnly(handleCreateSong)

export const config = { path: '/api/submit-to-suno' }
