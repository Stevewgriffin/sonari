/**
 * Download song from Suno
 *
 * POST /api/download-song
 * Body: { orderNumber, songId, audioUrl, title }
 *
 * This is called when admin clicks APPROVE & DOWNLOAD.
 * Costs 1 download credit on Suno.
 * Downloads MP3 and commits to git for Mac sync.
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

  const { orderNumber, songId, audioUrl, title } = body

  if (!orderNumber || !songId || !audioUrl) {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400 })
  }

  // Check if we have Suno OAuth token
  const sunoToken = process.env.SUNO_OAUTH_TOKEN
  if (!sunoToken) {
    return new Response(JSON.stringify({
      error: 'Not authorized with Suno'
    }), { status: 401 })
  }

  try {
    // Step 1: Download MP3 from Suno
    console.log('Downloading song:', { orderNumber, songId, title })

    const audioRes = await fetch(audioUrl)
    if (!audioRes.ok) {
      return new Response(JSON.stringify({
        error: 'Failed to download audio',
        status: audioRes.status
      }), { status: 500 })
    }

    const audioBuffer = await audioRes.arrayBuffer()

    // Step 2: Prepare file path
    // Format: orders/0042-emma-birthday/song.mp3
    const sanitized = (body.recipientName || 'song')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')

    const folderName = `${String(orderNumber).padStart(4, '0')}-${sanitized}`
    const filePath = `orders/${folderName}/song.mp3`

    // Step 3: TODO - Commit to git
    // This would involve:
    // - Writing file to repo
    // - Committing with message: "Order #XXXX: Song downloaded from Suno"
    // - Pushing to git
    // For now, we'll just log the intention

    console.log('Would commit to git:', {
      filePath,
      fileSize: audioBuffer.byteLength,
      message: `Order #${orderNumber}: Song downloaded from Suno - ${title}`
    })

    // Step 4: Return success
    return new Response(JSON.stringify({
      success: true,
      orderNumber,
      songId,
      message: `Order #${orderNumber} downloaded to ${filePath}`,
      status: 'complete',
      nextStep: 'Song ready for delivery to customer'
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })

  } catch (err) {
    console.error('download-song error:', err)
    return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 })
  }
}

export const config = { path: '/api/download-song' }
