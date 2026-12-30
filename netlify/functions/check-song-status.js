/**
 * Check song generation status
 *
 * GET /api/check-song-status?songId=song_123&orderNumber=42
 *
 * Called by dashboard to check if Suno is done generating.
 * Returns: status (generating|complete), audioUrl, imageUrl, etc.
 */

export default async (req) => {
  if (req.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 })
  }

  const url = new URL(req.url, 'https://example.com')
  const songId = url.searchParams.get('songId')
  const orderNumber = url.searchParams.get('orderNumber')

  if (!songId) {
    return new Response(JSON.stringify({ error: 'songId required' }), { status: 400 })
  }

  // Check if we have Suno OAuth token
  const sunoToken = process.env.SUNO_OAUTH_TOKEN
  if (!sunoToken) {
    return new Response(JSON.stringify({ error: 'Not authorized with Suno' }), { status: 401 })
  }

  try {
    // Check status via Suno MCP server
    const sunoRes = await fetch(`https://api.suno.com/mcp/songs/${songId}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${sunoToken}`,
        'Content-Type': 'application/json',
      },
    })

    if (!sunoRes.ok) {
      const err = await sunoRes.text()
      console.error('Suno status check error:', sunoRes.status, err)

      if (sunoRes.status === 401) {
        return new Response(JSON.stringify({
          error: 'Suno token expired'
        }), { status: 401 })
      }

      return new Response(JSON.stringify({
        error: 'Status check failed',
        status: sunoRes.status
      }), { status: 500 })
    }

    const sunoData = await sunoRes.json()

    // Map Suno status to our status
    const status = sunoData.status === 'complete' ? 'complete' : 'generating'

    const response = {
      orderNumber,
      songId,
      status,
      title: sunoData.title,
      imageUrl: sunoData.image_url,
      audioUrl: sunoData.audio_url,
      videoUrl: sunoData.video_url,
      metadata: {
        duration: sunoData.duration,
        createdAt: sunoData.created_at,
      }
    }

    console.log('Status check:', { orderNumber, songId, status })

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })

  } catch (err) {
    console.error('check-song-status error:', err)
    return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 })
  }
}

export const config = { path: '/api/check-song-status' }
