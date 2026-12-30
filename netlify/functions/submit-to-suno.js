/**
 * Submit song to Suno for generation
 *
 * POST /api/submit-to-suno
 * Body: { orderNumber, lyrics, title, sunoPrompt }
 *
 * This is called when admin clicks CREATE button.
 * Submits to Suno (no credit cost yet).
 * Returns song ID for tracking.
 */

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  let body
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400 })
  }

  const { orderNumber, lyrics, title, sunoPrompt } = body

  if (!orderNumber || !lyrics || !title || !sunoPrompt) {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400 })
  }

  // Check if we have Suno token
  const sunoToken = process.env.SUNO_REFRESH_TOKEN
  if (!sunoToken) {
    return new Response(JSON.stringify({
      error: 'Not authorized with Suno',
      message: 'Admin must authenticate with Suno first. Go to /api/suno-oauth-init'
    }), { status: 401 })
  }

  try {
    // Submit to Suno API
    // This is the actual API call that generates the song
    const sunoRes = await fetch('https://api.suno.ai/api/generate/v2', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${sunoToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt: lyrics,
        title,
        style: sunoPrompt,
        make_instrumental: false,
        // No callback_url — admin will manually check status and download
      }),
    })

    if (!sunoRes.ok) {
      const err = await sunoRes.text()
      console.error('Suno API error:', sunoRes.status, err)

      // If token expired, tell admin to re-authenticate
      if (sunoRes.status === 401) {
        return new Response(JSON.stringify({
          error: 'Suno token expired',
          message: 'Please authenticate again at /api/suno-oauth-init'
        }), { status: 401 })
      }

      return new Response(JSON.stringify({
        error: 'Suno submission failed',
        status: sunoRes.status,
        details: err
      }), { status: 500 })
    }

    const sunoPayload = await sunoRes.json()
    const songId = sunoPayload?.id || sunoPayload?.song_id

    if (!songId) {
      console.error('No song ID in Suno response:', sunoPayload)
      return new Response(JSON.stringify({
        error: 'Invalid Suno response',
        payload: sunoPayload
      }), { status: 500 })
    }

    console.log('Submitted to Suno:', {
      orderNumber,
      songId,
      title,
      recipient: body.recipientName || 'unknown'
    })

    return new Response(JSON.stringify({
      success: true,
      orderNumber,
      songId,
      status: 'generating',
      message: `Order #${orderNumber} submitted to Suno. Song ID: ${songId}`
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })

  } catch (err) {
    console.error('submit-to-suno error:', err)
    return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 })
  }
}

export const config = { path: '/api/submit-to-suno' }
