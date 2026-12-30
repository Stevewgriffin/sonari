export default async (req) => {
  const url = new URL(req.url, 'https://example.com')
  const orderNumber = url.searchParams.get('orderNumber')

  if (!orderNumber) {
    return new Response(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Retry Generation</title>
        <style>
          body { font-family: Georgia, serif; background: #ded7c7; color: #1a1510; padding: 40px; }
          .container { max-width: 600px; margin: 0 auto; }
          input { width: 100%; padding: 12px; margin: 20px 0; font-size: 16px; }
          button { background: #5a421a; color: #fff; padding: 12px 24px; border: none; cursor: pointer; font-size: 16px; }
          .result { margin-top: 20px; padding: 16px; background: #fff; border: 1px solid #ccc; }
          .success { color: green; }
          .error { color: red; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>Retry Song Generation</h1>
          <p>Paste your order number from the email:</p>
          <input type="text" id="orderNumber" placeholder="Your order number (UUID)">
          <button onclick="retry()">Retry Generation</button>
          <div id="result"></div>
        </div>
        <script>
          function retry() {
            const orderNumber = document.getElementById('orderNumber').value
            if (!orderNumber) {
              document.getElementById('result').innerHTML = '<div class="error">Please enter order number</div>'
              return
            }
            document.getElementById('result').innerHTML = '<div>Retrying...</div>'
            fetch('/api/retry-generation', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ orderNumber })
            })
              .then(r => r.json())
              .then(d => {
                const cls = d.success ? 'success' : 'error'
                document.getElementById('result').innerHTML = '<div class="' + cls + '">' + JSON.stringify(d, null, 2) + '</div>'
              })
              .catch(e => {
                document.getElementById('result').innerHTML = '<div class="error">' + e.message + '</div>'
              })
          }
        </script>
      </body>
      </html>
    `, {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    })
  }

  // If orderNumber provided in URL, do the retry
  try {
    console.log('=== RETRY FUNCTION CALLED ===')
    console.log('All env keys:', Object.keys(process.env).length)
    console.log('Supabase related keys:', Object.keys(process.env).filter(k => k.toLowerCase().includes('supabase')))

    const supabaseUrl = process.env.supabaseurl
    const supabaseKey = process.env.supabase_api

    console.log('supabaseUrl:', supabaseUrl ? `${supabaseUrl.substring(0,30)}...` : 'EMPTY/NULL')
    console.log('supabaseKey:', supabaseKey ? `${supabaseKey.substring(0,30)}...` : 'EMPTY/NULL')
    console.log('supabaseUrl length:', supabaseUrl?.length || 0)
    console.log('supabaseKey length:', supabaseKey?.length || 0)

    if (!supabaseUrl || !supabaseKey) {
      const allKeys = Object.keys(process.env)
      const supabaseKeys = allKeys.filter(k => k.toLowerCase().includes('supabase'))
      console.log('ERROR: Supabase not configured')
      console.log('All available env keys:', allKeys)
      console.log('Supabase-related keys found:', supabaseKeys)

      return new Response(JSON.stringify({
        error: 'Supabase not configured',
        debug: {
          hasUrl: !!supabaseUrl,
          hasKey: !!supabaseKey,
          supabaseUrlNull: supabaseUrl === null,
          supabaseKeyNull: supabaseKey === null,
          supabaseUrlUndefined: supabaseUrl === undefined,
          supabaseKeyUndefined: supabaseKey === undefined,
          envKeys: supabaseKeys,
          allEnvCount: allKeys.length
        }
      }), { status: 500 })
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
      message: 'Generation successful. Order updated. Go to /api/admin to submit to Suno.',
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })

  } catch (err) {
    console.error('retry error:', err.message)
    return new Response(JSON.stringify({ error: `Server error: ${err.message}` }), { status: 500 })
  }
}

export const config = { path: '/api/retry' }
