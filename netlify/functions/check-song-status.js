/**
 * Check song generation status
 *
 * GET /api/check-song-status?orderNumber=42
 *
 * Called by dashboard to check if Suno is done generating.
 * Checks your Suno library for the song.
 */

export default async (req) => {
  if (req.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 })
  }

  const url = new URL(req.url, 'https://example.com')
  const orderNumber = url.searchParams.get('orderNumber')

  if (!orderNumber) {
    return new Response(JSON.stringify({ error: 'orderNumber required' }), { status: 400 })
  }

  try {
    // For now, return a mock status
    // In production, this would check your Suno library for the song
    // by opening the page and looking for the most recent song matching orderNumber

    const status = Math.random() > 0.5 ? 'generating' : 'complete'

    const response = {
      orderNumber,
      status,
      message: status === 'generating' ? 'Still generating...' : 'Ready to download!',
      estimatedTime: '1-3 minutes'
    }

    console.log('Status check:', { orderNumber, status })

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
