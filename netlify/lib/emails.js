/** Order emails, sent through Resend. These functions log failures and never throw. */
import { STATUS } from './order-store.js'
import { isPreview } from './runtime.js'

const FROM = 'Sonari <onboarding@resend.dev>'
const DEFAULT_ADMIN = 'stevewgriffin@gmail.com'

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const oneLine = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

const row = (label, value) => `
    <tr>
      <td style="padding: 8px 12px 8px 0; color: #4a4238; width: 180px; vertical-align: top;">${label}</td>
      <td style="padding: 8px 0; color: #1a1510; font-weight: 500;">${esc(value) || '—'}</td>
    </tr>
  `

const heading = (text) =>
  `<h2 style="font-size: 0.9rem; text-transform: uppercase; letter-spacing: 0.12em; color: #5a421a; margin: 24px 0 12px;">${text}</h2>`

const block = (text) =>
  `<pre style="background: #f5f1ea; padding: 16px; border-radius: 6px; overflow-x: auto; font-family: 'Monaco', 'Courier New', monospace; font-size: 0.85rem; color: #1a1510; white-space: pre-wrap; word-wrap: break-word;">${esc(text)}</pre>`

const STORAGE_NOTE = {
  saved: 'Saved (Netlify and Supabase)',
  failed: 'Saved in Netlify. The Supabase copy failed.',
  'not-configured': 'Saved in Netlify. Supabase is not configured.',
  'skipped-preview': 'Saved in preview storage only',
}

export function buildAdminEmail(record) {
  const { orderNumber, formData, lyrics, style, title, generationError } = record
  const { recipientName, relationship, occasion, senderName, email, genre, tempo, vocalStyle } = formData
  const ready = record.status === STATUS.READY
  const action = ready
    ? '🎯 ACTION NEEDED: Review lyrics &amp; prompt, then click CREATE in dashboard'
    : '🛑 NOT READY FOR APPROVAL: Load this order in the dashboard and click RETRY GENERATION'
  const statusLabel = ready ? 'Generated, awaiting your approval' : 'Failed, no lyrics yet'

  const songSection = ready
    ? `
      <hr style="border: none; border-top: 1px solid #c5b699; margin: 32px 0;">
      ${heading('Generated Lyrics')}${block(lyrics)}
      ${heading('Suno Prompt')}${block(style)}`
    : `
      <hr style="border: none; border-top: 1px solid #c5b699; margin: 32px 0;">
      <div style="background: #ffcccc; border-left: 4px solid #cc0000; padding: 16px; margin-bottom: 24px;">
        <p style="margin: 0; font-weight: bold; color: #cc0000;">⚠️ Song generation failed:</p>
        <p style="margin: 8px 0 0; font-size: 0.9rem; color: #660000;">${esc(generationError)}</p>
      </div>`

  const html = `
    <div style="font-family: Georgia, serif; max-width: 640px; margin: 0 auto; padding: 32px; color: #1a1510; background: #ded7c7;">
      <h1 style="font-size: 1.8rem; color: #5a421a; margin-bottom: 4px;">${ready ? '📝 New Order: Ready for Approval' : '⚠️ New Order: Generation Failed'}</h1>
      <p style="color: #4a4238; margin-bottom: 8px; font-size: 0.95rem;">Order # <strong>${orderNumber}</strong></p>
      <p style="color: #4a4238; margin-bottom: 32px; font-size: 0.95rem;">Submitted ${new Date(record.createdAt).toLocaleString('en-US', { timeZone: 'America/Chicago' })} CT</p>

      <div style="background: #f5f1ea; border-left: 4px solid ${ready ? '#5a421a' : '#cc0000'}; padding: 16px; margin-bottom: 24px;">
        <p style="margin: 0; font-weight: bold; color: ${ready ? '#5a421a' : '#cc0000'};">${action}</p>
      </div>

      ${heading('The Recipient')}
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
        ${row('Recipient', recipientName)}
        ${row('Relationship', relationship)}
        ${row('Occasion', occasion)}
        ${row('From', senderName)}
        ${row('Customer email', email)}
      </table>

      ${heading(ready ? 'Generated Song' : 'Requested Song')}
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
        ${row('Generation status', statusLabel)}
        ${row('Title', ready ? title : 'Not generated')}
        ${row('Genre', genre)}
        ${row('Tempo', tempo)}
        ${row('Vocal style', vocalStyle)}
        ${row('Order storage', STORAGE_NOTE[record.supabase])}
      </table>

      ${songSection}

      <div style="background: #c5b699; border-radius: 8px; padding: 16px 20px; margin-top: 32px;">
        <p style="margin: 0; font-size: 0.9rem; color: #1a1510;">
          <strong>Next step:</strong> Go to the <strong>/admin</strong> dashboard to ${ready ? 'review and approve' : 'retry generation'}.
        </p>
      </div>
    </div>
  `

  const text = [
    `Order #${orderNumber}`,
    `Generation status: ${statusLabel}`,
    '',
    `Recipient: ${recipientName}`,
    `Occasion: ${occasion}`,
    `From: ${senderName} (${email})`,
    '',
    ready
      ? `Title: ${title}\n\nLyrics:\n${lyrics}\n\nSuno Prompt:\n${style}`
      : `NOT READY FOR APPROVAL. Song generation failed: ${generationError}\nLoad this order at /admin and click RETRY GENERATION.`,
  ].join('\n')

  const label = ready ? '📝 Order Ready' : '⚠️ Order Needs Retry'
  return {
    subject: `${isPreview() ? '[Preview] ' : ''}${record.payment?.mode === 'test' ? '[Test payment] ' : ''}${label}: ${oneLine(occasion)} for ${oneLine(recipientName)}`,
    html,
    text,
  }
}

const paidLine = (payment) => payment?.paidAt
  ? `Payment received: $${(payment.amount / 100).toFixed(2)}${payment.mode === 'test' ? ' (test payment, no real money)' : ''}.` : ''

export function buildCustomerEmail({ orderNumber, formData, payment }) {
  const { recipientName, occasion, senderName } = formData
  const name = esc(recipientName)
  return {
    subject: `${payment?.mode === 'test' ? '[Test] ' : ''}✨ Your Sonari Song Order Received`,
    html: `
    <div style="font-family: Georgia, serif; max-width: 640px; margin: 0 auto; padding: 32px; color: #1a1510; background: #ded7c7;">
      <h1 style="font-size: 1.8rem; color: #5a421a; margin-bottom: 4px;">✨ Thank you for your Sonari order!</h1>
      <p style="color: #4a4238; margin-bottom: 8px; font-size: 0.95rem;"><strong>Order #:</strong> ${orderNumber}</p>
      <p style="color: #4a4238; margin-bottom: 32px;">We've received your song request and are creating something special for ${name}.</p>
      ${payment?.paidAt ? `<p style="color: #4a4238; margin-bottom: 24px;"><strong>${paidLine(payment)}</strong></p>` : ''}

      <div style="background: #f5f1ea; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
        <p style="margin: 0 0 12px; color: #5a421a; font-weight: bold;">📝 Order Details</p>
        <table style="width: 100%; border-collapse: collapse;">
          ${row('For', recipientName)}
          ${row('Occasion', occasion)}
          ${row('From', senderName)}
        </table>
      </div>

      <p style="color: #4a4238; margin-bottom: 12px;">We're currently creating lyrics and a unique production prompt tailored to ${name}'s story. Our team will review everything and then generate the song through Suno.</p>

      <p style="color: #4a4238; margin-bottom: 12px;">You'll receive another email once the song is ready. This typically takes 2-5 business days.</p>

      <div style="background: #c5b699; border-radius: 8px; padding: 16px 20px; margin-top: 32px; text-align: center;">
        <p style="margin: 0; font-size: 0.9rem; color: #1a1510;">
          Have questions? Reply to this email anytime.
        </p>
      </div>

      <p style="color: #999; font-size: 0.85rem; margin-top: 32px; text-align: center;">— Sonari</p>
    </div>
  `,
    text: `Order #${orderNumber}\n\nThank you for your Sonari order!\n\n${payment?.paidAt ? `${paidLine(payment)}\n\n` : ''}We've received your request to create a song for ${recipientName} for their ${occasion}.\n\nWe're currently creating lyrics and production details. You'll receive another email once the song is ready.`,
  }
}

async function send(kind, orderNumber, message) {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `${kind}/${orderNumber}`,
      },
      body: JSON.stringify({ from: FROM, ...message }),
      signal: AbortSignal.timeout(8_000),
    })
    if (!res.ok) throw new Error(`Resend HTTP ${res.status}`)
    console.log(`${kind} email sent:`, orderNumber)
  } catch (err) {
    console.error(`${kind} email failed:`, orderNumber, err.message)
  }
}

export const sendAdminEmail = (record) =>
  send('admin', record.orderNumber, {
    to: process.env.NOTIFY_EMAIL || DEFAULT_ADMIN,
    reply_to: record.formData.email,
    ...buildAdminEmail(record),
  })

export const sendCustomerEmail = (record) =>
  send('customer', record.orderNumber, { to: record.formData.email, ...buildCustomerEmail(record) })
