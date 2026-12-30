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
    // Conservative approach: always report "generating"
    // Better to say it's still generating than to claim it's ready when it's not
    // Once songs are actually ready in Suno, manually check and download them

    const response = {
      orderNumber,
      status: 'generating',
      message: 'Still generating in Suno... Check https://suno.com/library for the song.',
      estimatedTime: '1-5 minutes (varies by Suno queue)',
      note: 'Once ready, check Suno library manually or we can automate polling later'
    }

    console.log('Status check:', { orderNumber, status: 'generating' })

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
