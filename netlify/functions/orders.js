/**
 * The order list. Admins only.
 * GET  ?search=&state=&payment=&from=YYYY-MM-DD&to=YYYY-MM-DD&page=
 * POST adds orders the list is missing. Never contacts Suno or a customer.
 */
import { adminOnly } from '../lib/admin-auth.js'
import { STATES, findOrders, syncIndex } from '../lib/order-list.js'
import { PAYMENT_STATES } from '../lib/payments.js'
import { json } from '../lib/runtime.js'

const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

export default adminOnly(async (req) => {
  try {
    if (req.method === 'POST') return json({ ok: true, ...(await syncIndex()) })
    if (req.method !== 'GET') return new Response('Method not allowed', { status: 405 })

    const params = new URL(req.url).searchParams
    const { search = '', state = '', payment = '', from = '', to = '', page = '1' } = Object.fromEntries(params)
    if (search.length > 200) return json({ error: 'The search text is too long.' }, 400)
    if (state && !STATES.includes(state)) return json({ error: 'Unknown status.' }, 400)
    if (payment && !PAYMENT_STATES.includes(payment)) return json({ error: 'Unknown payment status.' }, 400)
    if ([from, to].some((date) => date && !isDate(date))) return json({ error: 'Use dates like 2026-12-31.' }, 400)
    if (from && to && from > to) return json({ error: 'The first date is after the last date.' }, 400)
    if (!/^[1-9]\d{0,5}$/.test(page)) return json({ error: 'Unknown page.' }, 400)
    return json(await findOrders({ search, state, payment, from, to, page: Number(page) }))
  } catch (err) {
    console.error('orders failed:', err.name, err.message)
    return json({ error: 'The order list is unavailable. Please try again.' }, 500)
  }
})

export const config = { path: '/api/orders' }
