/**
 * Suno's own embeddable player. Suno's song pages publish this oEmbed address for
 * other sites to use. It takes the song's link and no sign-in, and returns where
 * the player is. Nothing is played, downloaded or changed by asking.
 */
const OEMBED = 'https://studio-api-prod.suno.com/api/oembed'

/** The player address for a take, or null when Suno doesn't offer one. */
export async function findPlayer({ id, url }) {
  if (!url) return null
  try {
    const res = await fetch(`${OEMBED}?url=${encodeURIComponent(url)}`, { redirect: 'error', signal: AbortSignal.timeout(8_000) })
    if (!res.ok) return null
    const { iframe_url: player } = await res.json()
    // Only ever this take's player on Suno's own site
    return player === `https://suno.com/embed/${id}` ? player : null
  } catch (err) {
    console.error('Suno player lookup failed:', err.name)
    return null
  }
}
