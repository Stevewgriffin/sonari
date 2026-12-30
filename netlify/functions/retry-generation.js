/**
 * Retry song generation for an existing order
 *
 * POST /api/retry-generation
 * Body: { orderNumber }
 *
 * Fetches the original form data from Supabase and re-runs Claude generation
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

  const { orderNumber } = body

  if (!orderNumber) {
    return new Response(JSON.stringify({ error: 'orderNumber required' }), { status: 400 })
  }

  try {
    // TODO: Remove hardcoded values once Netlify env vars work
    const supabaseUrl = process.env.supabaseurl || 'https://gpgsqzjvboueuwoklvyi.supabase.co'
    const supabaseKey = process.env.supabase_api || 'sb_secret_M2jVYM6z4MEFLZcvXbqLAw_aZ-I8ymt'

    if (!supabaseUrl || !supabaseKey) {
      return new Response(JSON.stringify({ error: 'Supabase not configured' }), { status: 500 })
    }

    // Fetch the order
    const res = await fetch(
      `${supabaseUrl}/rest/v1/orders?order_number=eq.${encodeURIComponent(orderNumber)}`,
      {
        headers: {
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
        },
      }
    )

    if (!res.ok) {
      return new Response(JSON.stringify({ error: 'Failed to fetch order' }), { status: 500 })
    }

    const data = await res.json()
    if (!data || data.length === 0) {
      return new Response(JSON.stringify({ error: 'Order not found' }), { status: 404 })
    }

    const order = data[0]
    let formData

    try {
      formData = JSON.parse(order.form_data || '{}')
    } catch {
      return new Response(JSON.stringify({ error: 'No form data stored for this order' }), { status: 400 })
    }

    // Call analyze-submission with the stored form data
    console.log('Retrying generation for order:', orderNumber)

    const siteUrl = process.env.URL || 'https://sonari-music-group.netlify.app'
    const analyzeRes = await fetch(`${siteUrl}/api/analyze-submission`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData),
    })

    console.log('analyze-submission response:', analyzeRes.status)

    if (!analyzeRes.ok) {
      const errText = await analyzeRes.text()
      console.error('analyze-submission error:', errText)
      return new Response(JSON.stringify({ error: `Generation failed: ${errText.substring(0, 500)}` }), { status: 500 })
    }

    const song = await analyzeRes.json()

    if (song?.error) {
      console.error('Claude error:', song.error)
      return new Response(JSON.stringify({ error: song.error }), { status: 500 })
    }

    if (!song?.lyrics || !song?.style) {
      console.error('Incomplete song:', song)
      return new Response(JSON.stringify({ error: 'Incomplete song data' }), { status: 500 })
    }

    // Update the order with new lyrics and style
    const updateRes = await fetch(
      `${supabaseUrl}/rest/v1/orders?order_number=eq.${encodeURIComponent(orderNumber)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
        },
        body: JSON.stringify({
          lyrics: song.lyrics,
          style: song.style,
          title: song.title || '',
          status: 'awaiting-approval',
        }),
      }
    )

    if (!updateRes.ok) {
      const err = await updateRes.text()
      console.error('Supabase update error:', err)
      return new Response(JSON.stringify({ error: 'Failed to update order' }), { status: 500 })
    }

    console.log('Order regenerated:', orderNumber)

    return new Response(JSON.stringify({
      success: true,
      orderNumber,
      title: song.title,
      message: 'Generation successful. Order updated.',
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })

  } catch (err) {
    console.error('retry-generation error:', err.message)
    return new Response(JSON.stringify({ error: `Server error: ${err.message}` }), { status: 500 })
  }
}

export const config = { path: '/api/retry-generation' }
