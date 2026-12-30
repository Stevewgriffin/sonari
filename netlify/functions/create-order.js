/**
 * Create a new order with auto-incrementing number
 *
 * Called after form submission.
 * - Generates order number
 * - Runs Claude to generate lyrics
 * - Stores order data
 * - Returns order for dashboard
 */

export default async (req, context) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  let order
  try {
    order = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400 })
  }

  try {
    // Step 1: Generate order number (simple counter for now)
    // TODO: Replace with proper storage system
    const orderNumber = Math.floor(Date.now() / 1000) % 10000; // Simple ID, improve later

    // Step 2: Call analyze-submission to get lyrics
    const siteUrl = process.env.URL || 'https://sonari-music-group.netlify.app'
    const analyzeRes = await fetch(`${siteUrl}/api/analyze-submission`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order),
    })

    if (!analyzeRes.ok) {
      console.error('analyze-submission failed:', analyzeRes.status)
      return new Response(JSON.stringify({ error: 'Lyric generation failed' }), { status: 500 })
    }

    const { lyrics, title, style } = await analyzeRes.json()

    // Step 3: Create order object
    const orderData = {
      orderNumber,
      status: 'awaiting-approval',
      createdAt: new Date().toISOString(),
      recipientName: order.recipientName,
      relationship: order.relationship,
      occasion: order.occasion,
      senderName: order.senderName,
      senderEmail: order.email,
      formData: order,
      lyrics,
      title,
      sunoPrompt: style,
      sunoSongId: null,
      sunoDownloadUrl: null,
      downloadedAt: null,
    }

    // Step 4: Store order (TODO: implement storage)
    console.log('Order created:', {
      orderNumber,
      recipient: order.recipientName,
      status: 'awaiting-approval'
    })

    // Step 5: Return order
    return new Response(JSON.stringify({
      success: true,
      orderNumber,
      order: orderData,
      message: `Order #${orderNumber} created. Awaiting approval.`
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })

  } catch (err) {
    console.error('create-order error:', err)
    return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 })
  }
}

export const config = { path: '/api/create-order' }
