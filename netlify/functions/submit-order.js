export default async (req) => {
  console.log('submit-order called')

  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  let order
  try {
    order = await req.json()
  } catch (e) {
    console.error('JSON parse error:', e)
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400 })
  }

  // Generate UUID as order number
  const orderNumber = crypto.randomUUID()
  console.log('Order received for:', order.recipientName, 'Order #:', orderNumber)

  const {
    recipientName, relationship, gender, birthDecade, birthDate, occasion,
    atBest, driver, hardTimes, signature,
    memory, hardSeason, gratitude,
    vocalStyle, vocalGender, genre, tempo,
    feeling, extras, senderName, email,
  } = order

  const effectiveVocalGender = vocalGender === 'f' || vocalGender === 'm' ? vocalGender : (gender === 'f' ? 'f' : 'm')
  const genderLabel = { m: 'Male', f: 'Female' }[gender] || '—'
  const vocalGenderLabel = { m: 'Male', f: 'Female' }[effectiveVocalGender] || '—'

  const driverLabel = {
    ambition: 'Ambition — driven by achieving things and moving toward their goals',
    approval: 'Approval — driven by people, belonging, being loved, being accepted',
    appetite: 'Appetite — driven by enjoying life, experiences, pleasures, the good things',
  }[driver] || driver || '—'

  const row = (label, value) => `
    <tr>
      <td style="padding: 8px 12px 8px 0; color: #4a4238; width: 180px; vertical-align: top;">${label}</td>
      <td style="padding: 8px 0; color: #1a1510; font-weight: 500;">${value || '—'}</td>
    </tr>
  `

  let songSection = ''
  let songText = ''
  let lyrics = ''
  let prompt = ''

  // Generate song lyrics and prompt via Claude
  const siteUrl = process.env.URL || 'https://sonari-music-group.netlify.app'
  let claudeError = null
  try {
    console.log('Calling analyze-submission...')
    const analyze = await fetch(`${siteUrl}/api/analyze-submission`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order),
    })

    console.log('analyze-submission response:', analyze.status)

    if (analyze.ok) {
      const song = await analyze.json()

      // Check if response contains an error (even though status is 200)
      if (song?.error) {
        claudeError = song.error
      } else if (song?.lyrics && song?.style) {
        lyrics = song.lyrics
        prompt = song.style
        songSection = `
          <hr style="border: none; border-top: 1px solid #c5b699; margin: 32px 0;">
          <h2 style="font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.12em; color: #5a421a; margin-bottom: 12px;">Generated Lyrics</h2>
          <pre style="background: #f5f1ea; padding: 16px; border-radius: 6px; overflow-x: auto; font-family: 'Monaco', 'Courier New', monospace; font-size: 0.85rem; color: #1a1510; white-space: pre-wrap; word-wrap: break-word;">${lyrics}</pre>

          <h2 style="font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.12em; color: #5a421a; margin: 24px 0 12px;">Suno Prompt</h2>
          <pre style="background: #f5f1ea; padding: 16px; border-radius: 6px; overflow-x: auto; font-family: 'Monaco', 'Courier New', monospace; font-size: 0.85rem; color: #1a1510; white-space: pre-wrap; word-wrap: break-word;">${prompt}</pre>
        `
        songText = `\n\n--- GENERATED LYRICS ---\n${lyrics}\n\n--- SUNO PROMPT ---\n${prompt}`
      } else {
        claudeError = 'Response missing lyrics or style'
      }
    } else {
      const errText = await analyze.text()
      claudeError = `API error ${analyze.status}: ${errText.substring(0, 200)}`
      console.error('analyze-submission error:', claudeError)
    }
  } catch (analyzeErr) {
    claudeError = analyzeErr.message
    console.error('Song generation failed:', claudeErr)
  }

  if (claudeError) {
    songSection = `
      <hr style="border: none; border-top: 1px solid #c5b699; margin: 32px 0;">
      <div style="background: #ffcccc; border-left: 4px solid #cc0000; padding: 16px; margin-bottom: 24px;">
        <p style="margin: 0; font-weight: bold; color: #cc0000;">⚠️ Claude generation failed:</p>
        <p style="margin: 8px 0 0; font-family: monospace; font-size: 0.85rem; color: #660000;">${claudeError}</p>
      </div>
    `
    songText = `\n\n⚠️ CLAUDE GENERATION FAILED: ${claudeError}`
  }

  // Save order data to file for retrieval
  const orderData = {
    orderNumber,
    recipientName: order.recipientName,
    occasion: order.occasion,
    gender: order.gender,
    vocalStyle: order.vocalStyle,
    genre: order.genre,
    tempo: order.tempo,
    lyrics: lyrics || '',
    style: prompt || '',
    title: '',
    createdAt: new Date().toISOString(),
    status: 'awaiting-approval',
    // Store original form data for retries
    formData: JSON.stringify(order)
  }

  // Save to Supabase
  try {
    // TODO: Remove hardcoded values once Netlify env vars work
    const supabaseUrl = process.env.supabaseurl || 'https://gpgsqzjvboueuwoklvyi.supabase.co'
    const supabaseKey = process.env.supabase_api || 'sb_secret_M2jVYM6z4MEFLZcvXbqLAw_aZ-I8ymt'

    if (supabaseUrl && supabaseKey) {
      const res = await fetch(`${supabaseUrl}/rest/v1/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
        },
        body: JSON.stringify({
          order_number: orderNumber,
          recipient_name: orderData.recipientName,
          occasion: orderData.occasion,
          gender: orderData.gender,
          vocal_style: orderData.vocalStyle,
          genre: orderData.genre,
          tempo: orderData.tempo,
          lyrics: orderData.lyrics,
          style: orderData.style,
          title: orderData.title,
          status: 'awaiting-approval'
        })
      })

    if (res.ok) {
      console.log('Order saved to Supabase:', orderNumber)
    } else {
      const err = await res.text()
      console.error('Supabase save error:', res.status, err)
      }
    } else {
      console.error('Supabase credentials not set')
    }
  } catch (saveErr) {
    console.error('Failed to save order:', saveErr.message)
  }

  // Build admin notification email
  const adminHtml = `
    <div style="font-family: Georgia, serif; max-width: 640px; margin: 0 auto; padding: 32px; color: #1a1510; background: #ded7c7;">
      <h1 style="font-size: 1.8rem; color: #5a421a; margin-bottom: 4px;">📝 New Order: Ready for Approval</h1>
      <p style="color: #4a4238; margin-bottom: 8px; font-size: 0.95rem;">Order # <strong>${orderNumber}</strong></p>
      <p style="color: #4a4238; margin-bottom: 32px; font-size: 0.95rem;">Submitted ${new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' })} CT</p>

      <div style="background: #f5f1ea; border-left: 4px solid #5a421a; padding: 16px; margin-bottom: 24px;">
        <p style="margin: 0; font-weight: bold; color: #5a421a;">🎯 ACTION NEEDED: Review lyrics & prompt, then click CREATE in dashboard</p>
      </div>

      <h2 style="font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.12em; color: #5a421a; margin-bottom: 12px;">The Recipient</h2>
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
        ${row('Recipient', recipientName)}
        ${row('Relationship', relationship)}
        ${row('Occasion', occasion)}
        ${row('From', senderName)}
        ${row('Customer email', email)}
      </table>

      <h2 style="font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.12em; color: #5a421a; margin-bottom: 12px;">Generated Song</h2>
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
        ${row('Title', '(to be determined)')}
        ${row('Genre', genre)}
        ${row('Tempo', tempo)}
        ${row('Vocal style', vocalStyle)}
      </table>

      ${songSection}

      <div style="background: #c5b699; border-radius: 8px; padding: 16px 20px; margin-top: 32px;">
        <p style="margin: 0; font-size: 0.9rem; color: #1a1510;">
          <strong>Next step:</strong> Go to <strong>/admin</strong> dashboard to review and approve.
        </p>
      </div>
    </div>
  `

  // Build customer confirmation email
  const customerHtml = `
    <div style="font-family: Georgia, serif; max-width: 640px; margin: 0 auto; padding: 32px; color: #1a1510; background: #ded7c7;">
      <h1 style="font-size: 1.8rem; color: #5a421a; margin-bottom: 4px;">✨ Thank you for your Sonari order!</h1>
      <p style="color: #4a4238; margin-bottom: 8px; font-size: 0.95rem;"><strong>Order #:</strong> ${orderNumber}</p>
      <p style="color: #4a4238; margin-bottom: 32px;">We've received your song request and are creating something special for ${recipientName}.</p>

      <div style="background: #f5f1ea; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
        <p style="margin: 0 0 12px; color: #5a421a; font-weight: bold;">📝 Order Details</p>
        <table style="width: 100%; border-collapse: collapse;">
          ${row('For', recipientName)}
          ${row('Occasion', occasion)}
          ${row('From', senderName)}
        </table>
      </div>

      <p style="color: #4a4238; margin-bottom: 12px;">We're currently creating lyrics and a unique production prompt tailored to ${recipientName}'s story. Our team will review everything and then generate the song through Suno.</p>

      <p style="color: #4a4238; margin-bottom: 12px;">You'll receive another email once the song is ready. This typically takes 2-5 business days.</p>

      <div style="background: #c5b699; border-radius: 8px; padding: 16px 20px; margin-top: 32px; text-align: center;">
        <p style="margin: 0; font-size: 0.9rem; color: #1a1510;">
          Have questions? Reply to this email anytime.
        </p>
      </div>

      <p style="color: #999; font-size: 0.85rem; margin-top: 32px; text-align: center;">— Sonari</p>
    </div>
  `

  console.log('API Key set:', !!process.env.RESEND_API_KEY)
  console.log('Notify email:', process.env.NOTIFY_EMAIL || 'stevewgriffin@gmail.com')

  try {
    // Send admin notification
    console.log('Sending admin email...')
    const adminPayload = {
      from: 'Sonari <onboarding@resend.dev>',
      to: process.env.NOTIFY_EMAIL || 'stevewgriffin@gmail.com',
      reply_to: email,
      subject: `📝 Order Ready: ${occasion} for ${recipientName}`,
      html: adminHtml,
      text: `Order #${orderNumber}\n\nRecipient: ${recipientName}\nOccasion: ${occasion}\nFrom: ${senderName} (${email})\n\nLyrics:\n${lyrics}\n\nSuno Prompt:\n${prompt}`,
    }

    const adminRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(adminPayload),
    })

    console.log('Admin email response:', adminRes.status)
    if (!adminRes.ok) {
      const err = await adminRes.text()
      console.error('Admin email error:', err)
    } else {
      console.log('Admin email sent')
    }

    // Send customer confirmation
    console.log('Sending customer email...')
    const customerRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Sonari <onboarding@resend.dev>',
        to: email,
        subject: `✨ Your Sonari Song Order Received`,
        html: customerHtml,
        text: `Order #${orderNumber}\n\nThank you for your Sonari order!\n\nWe've received your request to create a song for ${recipientName} for their ${occasion}.\n\nWe're currently creating lyrics and production details. You'll receive another email once the song is ready.`,
      }),
    })

    console.log('Customer email response:', customerRes.status)
    if (!customerRes.ok) {
      const err = await customerRes.text()
      console.error('Customer email error:', err)
    } else {
      console.log('Customer email sent')
    }

    return new Response(JSON.stringify({ ok: true, orderNumber }), { status: 200 })
  } catch (err) {
    console.error('Submit order error:', err.message)
    return new Response(JSON.stringify({ error: 'Server error', message: err.message }), { status: 500 })
  }
}

export const config = { path: '/api/submit-order' }
