export default async (req) => {
  const orderNumber = req.url.searchParams.get('orderNumber')

  if (!orderNumber) {
    return new Response(JSON.stringify({ error: 'orderNumber required' }), { status: 400 })
  }

  try {
    const fs = await import('fs').then(m => m.promises)
    const path = await import('path').then(m => m.default)

    const orderFile = path.join(process.cwd(), 'netlify', 'orders', `order-${orderNumber}.json`)
    const data = await fs.readFile(orderFile, 'utf-8')
    const order = JSON.parse(data)

    return new Response(JSON.stringify(order), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('Error reading order:', err.message)
    return new Response(JSON.stringify({ error: 'Order not found: ' + err.message }), { status: 404 })
  }
}

export const config = { path: '/api/get-order' }
