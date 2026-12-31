export default async (req) => {
  const url = new URL(req.url || `http://localhost${req.path || ''}`, process.env.URL || 'http://localhost')
  const orderNumber = url.searchParams.get('orderNumber')

  if (!orderNumber) {
    return new Response(JSON.stringify({ error: 'orderNumber required' }), { status: 400 })
  }

  try {
    // TODO: Remove hardcoded values once Netlify env vars work
    const supabaseUrl = process.env.supabaseurl || 'https://gpgsqzjvboueuwoklvyi.supabase.co'
    const supabaseKey = process.env.supabase_api || 'sb_secret_M2jVYM6z4MEFLZcvXbqLAw_aZ-I8ymt'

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
      const errorText = await res.text()
      console.error('Supabase error:', res.status, errorText)
      return new Response(JSON.stringify({ error: `Supabase error: ${res.status} - ${errorText}` }), { status: 500 })
    }

    const data = await res.json()

    if (!data || data.length === 0) {
      return new Response(JSON.stringify({ error: 'Order not found' }), { status: 404 })
    }

    const order = data[0]

    // Map Supabase columns to expected format
    return new Response(JSON.stringify({
      orderNumber: order.order_number,
      recipientName: order.recipient_name,
      occasion: order.occasion,
      gender: order.gender,
      vocalStyle: order.vocal_style,
      genre: order.genre,
      tempo: order.tempo,
      lyrics: order.lyrics,
      style: order.style,
      title: order.title,
      status: order.status,
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('Error reading order:', err.message)
    return new Response(JSON.stringify({ error: 'Order not found: ' + err.message }), { status: 404 })
  }
}

export const config = { path: '/api/get-order' }
