/**
 * Test email - super simple
 * Just send email to verify Resend is working
 */

import { adminOnly } from '../lib/admin-auth.js'

export default adminOnly(async (req) => {
  console.log('test-email called')

  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  const { email = 'test@example.com', name = 'Test User' } = await req.json().catch(() => ({}))

  console.log('Sending test email to:', email)
  console.log('API Key set:', !!process.env.RESEND_API_KEY)

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Sonari <onboarding@resend.dev>',
        to: email,
        subject: `Test Email for ${name}`,
        text: `Hello ${name}, this is a test email from Sonari to verify Resend is working.`,
      }),
    })

    console.log('Resend response:', res.status)
    const data = await res.json()
    console.log('Response:', data)

    return new Response(JSON.stringify({
      status: res.status,
      success: res.ok,
      data
    }), { status: res.status })

  } catch (err) {
    console.error('Error:', err.message)
    return new Response(JSON.stringify({ error: err.message }), { status: 500 })
  }
})

export const config = { path: '/api/test-email' }
